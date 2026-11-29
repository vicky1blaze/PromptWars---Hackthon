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

  it('enforces security headers, payload size limit, product filters, and cumulative multi-line oversell rollback', async () => {
    const { app } = createTestServer();

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['content-security-policy']).toContain("script-src 'self'");
    expect(healthRes.headers['permissions-policy']).toContain('geolocation=()');

    // Reject payload > 100 KB
    const oversizedRes = await request(app)
      .post('/api/products')
      .send({ name: 'A'.repeat(120 * 1024) });
    expect(oversizedRes.status).toBe(413);
    expect(oversizedRes.body.error.code).toBe('PAYLOAD_TOO_LARGE');

    // Reject invalid price floor on create and update
    const invalidProd = await request(app).post('/api/products').send({
      name: 'Bad Floor Item',
      category: 'General',
      unit: 'pack',
      expiryTracked: false,
      sellingPrice: 50,
      minimumSellingPrice: 80,
      minimumStock: 2
    });
    expect(invalidProd.status).toBe(400);

    const invalidPatch = await request(app)
      .patch('/api/products/prod-biscuits-marie')
      .send({ minimumSellingPrice: 999 });
    expect(invalidPatch.status).toBe(400);

    // Search & filter verification
    const filtered = await request(app).get('/api/products?search=Quinoa&condition=POTENTIAL_DEAD_STOCK');
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.items.length).toBe(1);
    expect(filtered.body.data.items[0].productId).toBe('prod-quinoa-organic');

    // Cumulative multi-line oversell on same product (Milk has 5 sellable units; 3 + 3 = 6 > 5)
    const cumulativeOversell = await request(app).post('/api/sales').send({
      lines: [
        { productId: 'prod-milk-toned', quantity: 3 },
        { productId: 'prod-milk-toned', quantity: 3 }
      ]
    });
    expect(cumulativeOversell.status).toBe(409);

    const milkAfter = await request(app).get('/api/products/prod-milk-toned');
    expect(milkAfter.body.data.product.intelligence.sellableStock).toBe(5);
  });

  it('validates settings windows, blocks saving unsafe/expired promotions, and caches duplicate AI drafts', async () => {
    let geminiCalls = 0;
    const countingGemini = {
      isConfigured: () => true,
      async generatePromotionJson(ctx) {
        geminiCalls += 1;
        return {
          language: ctx.requestedLanguage,
          campaignTitle: 'Cached Offer Title',
          strategyLabel: 'Excess Clearance',
          messageBody: `${ctx.productName} available at ₹${ctx.offerPriceINR}.`,
          callToAction: 'Shop today!',
          offerTerms: `${ctx.discountPercent}% off`,
          validityText: ctx.validityText,
          factualClaimsUsed: [`Price ₹${ctx.offerPriceINR}`]
        };
      }
    };

    const { app } = createTestServer({ geminiClient: countingGemini });

    const badSettings = await request(app)
      .patch('/api/settings')
      .send({ expiryCriticalDays: 10, expiryWarningDays: 5 });
    expect(badSettings.status).toBe(400);

    // Duplicate unchanged generation must hit short-lived cache (1 Gemini call, not 2)
    await request(app).post('/api/promotions/generate').send({
      productId: 'prod-biscuits-marie',
      language: 'Marathi',
      discountPercent: 15,
      validityDays: 3
    });
    await request(app).post('/api/promotions/generate').send({
      productId: 'prod-biscuits-marie',
      language: 'Marathi',
      discountPercent: 15,
      validityDays: 3
    });
    expect(geminiCalls).toBe(1);

    // Server must block saving/approving a below-floor promotion even if client tampers payload
    const tamperedSave = await request(app).post('/api/promotions').send({
      productId: 'prod-biscuits-marie',
      language: 'English',
      strategyLabel: 'Manual',
      campaignTitle: 'Too Cheap Offer',
      messageBody: 'Attempted below-floor offer price.',
      callToAction: 'Buy now',
      discountPercent: 45,
      status: 'APPROVED'
    });
    expect(tamperedSave.status).toBe(400);
    expect(tamperedSave.body.error.code).toBe('OFFER_CONSTRAINT_VIOLATION');
  });

  it('blocks promoting zero-stock products, enforces rate limits, sets HSTS only on HTTPS, and sanitizes 500 errors', async () => {
    const { app } = createTestServer();

    // Sell all 5 remaining units of Milk -> sellableStock becomes 0 -> promotion rejected with 409 NO_SELLABLE_STOCK
    const depleteRes = await request(app).post('/api/sales').send({
      lines: [{ productId: 'prod-milk-toned', quantity: 5 }]
    });
    expect(depleteRes.status).toBe(201);

    const zeroPromo = await request(app).post('/api/promotions/generate').send({
      productId: 'prod-milk-toned',
      language: 'English',
      discountPercent: 5
    });
    expect(zeroPromo.status).toBe(409);
    expect(zeroPromo.body.error.code).toBe('NO_SELLABLE_STOCK');

    // Rate limit enforcement on /api/demo/reset (max 10 requests per window)
    let rateLimitedResponse = null;
    for (let i = 0; i < 12; i += 1) {
      const res = await request(app).post('/api/demo/reset').send({ confirm: true });
      if (res.status === 429) {
        rateLimitedResponse = res;
        break;
      }
    }
    expect(rateLimitedResponse).not.toBeNull();
    expect(rateLimitedResponse.body.error.code).toBe('RATE_LIMITED');

    // HSTS only on HTTPS in production & sanitized 500 error envelope
    const prodApp = createApp({
      env: loadEnv({ NODE_ENV: 'production', STORAGE_MODE: 'memory', GEMINI_API_KEY: '' }),
      repository: new InMemoryRepository(),
      registerRoutes(expressApp) {
        expressApp.get('/api/test-boom', () => {
          throw new Error('Sensitive internal DB password string');
        });
      }
    });

    const plainHttpRes = await request(prodApp).get('/api/health');
    expect(plainHttpRes.headers['strict-transport-security']).toBeUndefined();

    const httpsRes = await request(prodApp)
      .get('/api/health')
      .set('X-Forwarded-Proto', 'https');
    expect(httpsRes.headers['strict-transport-security']).toContain('max-age=31536000');

    const errRes = await request(prodApp).get('/api/test-boom');
    expect(errRes.status).toBe(500);
    expect(errRes.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(errRes.body)).not.toContain('Sensitive internal DB password');
  });
});
