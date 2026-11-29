import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../backend/src/app.js';
import { loadEnv } from '../../backend/src/config/env.js';
import { InMemoryRepository } from '../../backend/src/repositories/inMemoryRepository.js';

function createTestServer({ geminiClient } = {}) {
  const env = loadEnv({ NODE_ENV: 'test', GEMINI_API_KEY: '' });
  const repository = new InMemoryRepository();
  const app = createApp({ env, repository, geminiClient });
  return { app, repository };
}

describe('ShopSense Backend API Integration Workflows', () => {
  it('serves populated demo dashboard and explainable alerts without login', async () => {
    const { app } = createTestServer();
    const dashRes = await request(app).get('/api/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.success).toBe(true);
    expect(dashRes.body.data.kpis.totalActiveProducts).toBe(18);
    expect(dashRes.body.data.priorityAlerts.length).toBeGreaterThan(0);
    expect(dashRes.body.data.promotionOpportunities.length).toBeGreaterThan(0);

    const alertsRes = await request(app).get('/api/alerts');
    expect(alertsRes.status).toBe(200);
    const deadAlert = alertsRes.body.data.items.find(
      (a) => a.conditionType === 'POTENTIAL_DEAD_STOCK'
    );
    expect(deadAlert).toBeDefined();
    expect(deadAlert.evidence).toContain('Last recorded sale');

    // No-sales-history item (Raw Honey) must not be classified as dead stock
    const honeyDead = alertsRes.body.data.items.find(
      (a) => a.productId === 'prod-honey-raw' && a.conditionType === 'POTENTIAL_DEAD_STOCK'
    );
    expect(honeyDead).toBeUndefined();
  });

  it('creates product & batch, rejects expiry earlier than receipt, and executes atomic FEFO sales', async () => {
    const { app } = createTestServer();

    const createProd = await request(app).post('/api/products').send({
      name: 'Test Almond Milk 1L',
      category: 'Dairy & Bakery',
      brand: 'NutriSip',
      unit: 'carton',
      expiryTracked: true,
      sellingPrice: 180,
      purchaseCostRef: 130,
      minimumSellingPrice: 140,
      maxDiscountPercent: 20,
      minimumStock: 5
    });
    expect(createProd.status).toBe(201);
    const productId = createProd.body.data.productId;

    // Reject expiry date earlier than receivedAt
    const invalidBatch = await request(app)
      .post(`/api/products/${productId}/batches`)
      .send({
        lotCode: 'BAD-DATE',
        receivedAt: '2026-11-29',
        expiryDate: '2026-11-20',
        receivedQty: 10
      });
    expect(invalidBatch.status).toBe(400);
    expect(invalidBatch.body.success).toBe(false);

    // Add two valid batches with different expiry dates
    const batchLater = await request(app)
      .post(`/api/products/${productId}/batches`)
      .send({
        lotCode: 'LOT-LATER',
        receivedAt: '2026-11-25',
        expiryDate: '2026-12-20',
        receivedQty: 6
      });
    expect(batchLater.status).toBe(201);

    const batchEarlier = await request(app)
      .post(`/api/products/${productId}/batches`)
      .send({
        lotCode: 'LOT-EARLY',
        receivedAt: '2026-11-26',
        expiryDate: '2026-12-05',
        receivedQty: 4
      });
    expect(batchEarlier.status).toBe(201);

    // Record sale of 5 units -> must allocate 4 from LOT-EARLY and 1 from LOT-LATER
    const saleRes = await request(app).post('/api/sales').send({
      lines: [{ productId, quantity: 5 }]
    });
    expect(saleRes.status).toBe(201);
    expect(saleRes.body.data.sale.total).toBe(900);
    expect(saleRes.body.data.sale.lines[0].allocatedBatches).toEqual([
      { batchId: batchEarlier.body.data.batch.batchId, quantity: 4 },
      { batchId: batchLater.body.data.batch.batchId, quantity: 1 }
    ]);

    // Oversell attempt (remaining is 5, request 7) -> 409 and zero partial write
    const oversellRes = await request(app).post('/api/sales').send({
      lines: [{ productId, quantity: 7 }]
    });
    expect(oversellRes.status).toBe(409);
    expect(oversellRes.body.error.code).toBe('INSUFFICIENT_SELLABLE_STOCK');

    const batchesAfter = await request(app).get(`/api/products/${productId}/batches`);
    const remainingTotal = batchesAfter.body.data.reduce((s, b) => s + b.remainingQty, 0);
    expect(remainingTotal).toBe(5);
  });

  it('supports stock adjustments and alert status lifecycle without falsifying inventory', async () => {
    const { app } = createTestServer();

    // Negative sign check: RESTOCK cannot have negative delta
    const badAdj = await request(app).post('/api/stock-movements/adjustments').send({
      productId: 'prod-butter-100',
      type: 'RESTOCK',
      quantityDelta: -2,
      reason: 'Invalid sign'
    });
    expect(badAdj.status).toBe(400);

    // Dispose expired butter batch
    const disposeRes = await request(app).post('/api/stock-movements/adjustments').send({
      productId: 'prod-butter-100',
      batchId: 'batch-butter-exp',
      type: 'EXPIRED_DISPOSAL',
      quantityDelta: -4,
      reason: 'Removed expired batch from cold shelf'
    });
    expect(disposeRes.status).toBe(201);
    expect(disposeRes.body.data.batch.remainingQty).toBe(0);
    expect(disposeRes.body.data.batch.status).toBe('DISPOSED');

    // Update alert workflow status
    const alertsRes = await request(app).get('/api/alerts');
    const targetAlert = alertsRes.body.data.items[0];
    const patchAlert = await request(app)
      .patch(`/api/alerts/${targetAlert.alertId}`)
      .send({ status: 'SNOOZED', statusNote: 'Reviewing tomorrow morning' });
    expect(patchAlert.status).toBe(200);
    expect(patchAlert.body.data.status).toBe('SNOOZED');
  });

  it('enforces promo safety, supports custom languages with Gemini, and falls back when Gemini fails', async () => {
    const mockGemini = {
      isConfigured: () => true,
      async generatePromotionJson(ctx) {
        return {
          language: ctx.requestedLanguage,
          campaignTitle: `${ctx.productName} Special Offer`,
          strategyLabel: 'Excess Clearance',
          messageBody: `${ctx.shopName} offers ${ctx.productName} at ₹${ctx.offerPriceINR} (${ctx.discountPercent}% off).`,
          callToAction: 'Visit our store today!',
          offerTerms: `${ctx.discountPercent}% off`,
          validityText: ctx.validityText,
          factualClaimsUsed: [`Price ₹${ctx.offerPriceINR}`, `Qty ${ctx.eligibleSellableQty}`]
        };
      }
    };

    const { app } = createTestServer({ geminiClient: mockGemini });

    // Generate in a custom language beyond English/Hindi/Marathi (e.g., Gujarati)
    const genRes = await request(app).post('/api/promotions/generate').send({
      productId: 'prod-biscuits-marie',
      language: 'Gujarati',
      discountPercent: 15,
      validityDays: 3
    });
    expect(genRes.status).toBe(200);
    expect(genRes.body.data.language).toBe('Gujarati');
    expect(genRes.body.data.generationSource).toBe('GEMINI');
    expect(genRes.body.data.offerTerms.offerPrice).toBe(55.25);

    // Block offer below merchant minimum price floor (biscuits floor is ₹45; 40% off ₹65 = ₹39)
    const unsafeRes = await request(app).post('/api/promotions/generate').send({
      productId: 'prod-biscuits-marie',
      language: 'English',
      discountPercent: 40
    });
    expect(unsafeRes.status).toBe(400);
    expect(unsafeRes.body.error.code).toBe('OFFER_CONSTRAINT_VIOLATION');

    // Reject expired-only product promotion
    const expProd = await request(app).post('/api/products').send({
      name: 'Expired Only Test Curd',
      category: 'Dairy & Bakery',
      unit: 'cup',
      expiryTracked: true,
      sellingPrice: 40,
      minimumStock: 5
    });
    await request(app)
      .post(`/api/products/${expProd.body.data.productId}/batches`)
      .send({
        lotCode: 'OLD',
        receivedAt: '2025-01-01',
        expiryDate: '2025-01-05',
        receivedQty: 5
      });
    const expPromo = await request(app).post('/api/promotions/generate').send({
      productId: expProd.body.data.productId,
      language: 'English',
      discountPercent: 10
    });
    expect(expPromo.status).toBe(409);
    expect(expPromo.body.error.code).toBe('EXPIRED_STOCK_EXCLUDED');

    // Save draft then approve
    const saveRes = await request(app).post('/api/promotions').send({
      productId: 'prod-biscuits-marie',
      language: 'Gujarati',
      strategyLabel: genRes.body.data.strategyLabel,
      campaignTitle: genRes.body.data.campaignTitle,
      messageBody: genRes.body.data.messageBody,
      callToAction: genRes.body.data.callToAction,
      discountPercent: 15,
      validityText: genRes.body.data.validityText,
      factualClaimsUsed: genRes.body.data.factualClaimsUsed,
      generationSource: 'GEMINI',
      status: 'APPROVED'
    });
    expect(saveRes.status).toBe(201);
    expect(saveRes.body.data.status).toBe('APPROVED');
    expect(saveRes.body.data.approvedAt).toBeTruthy();

    // Test Gemini failure fallback while inventory stays operational
    const failingGemini = {
      isConfigured: () => true,
      async generatePromotionJson() {
        throw new Error('Simulated Gemini outage');
      }
    };
    const { app: fallbackApp } = createTestServer({ geminiClient: failingGemini });
    const fbRes = await request(fallbackApp).post('/api/promotions/generate').send({
      productId: 'prod-biscuits-marie',
      language: 'Hindi',
      discountPercent: 10
    });
    expect(fbRes.status).toBe(200);
    expect(fbRes.body.data.aiFallbackUsed).toBe(true);
    expect(fbRes.body.data.generationSource).toBe('TEMPLATE_FALLBACK');

    const dashStillWorks = await request(fallbackApp).get('/api/dashboard');
    expect(dashStillWorks.status).toBe(200);
  });

  it('requires confirmation for demo reset and restores original dataset', async () => {
    const { app } = createTestServer();

    const unconfirmed = await request(app).post('/api/demo/reset').send({});
    expect(unconfirmed.status).toBe(400);

    await request(app).post('/api/products').send({
      name: 'Temporary Extra Product',
      category: 'General',
      unit: 'piece',
      expiryTracked: false,
      sellingPrice: 50,
      minimumStock: 2
    });

    const resetRes = await request(app).post('/api/demo/reset').send({ confirm: true });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.productCount).toBe(18);

    const listAfter = await request(app).get('/api/products');
    expect(listAfter.body.data.pagination.total).toBe(18);
  });
});
