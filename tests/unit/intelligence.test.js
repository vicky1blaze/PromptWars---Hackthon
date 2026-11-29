import { describe, expect, it } from 'vitest';
import {
  calculateDaysOfCover,
  calculateSalesVelocity,
  classifyBatchExpiry,
  evaluateProductIntelligence,
  highestPriority,
  validatePromotionOffer
} from '../../backend/src/services/intelligenceService.js';
import { computeFefoSaleAllocations, isBatchSellable } from '../../backend/src/services/fefoService.js';
import { validateAiPromotionResponse } from '../../backend/src/services/promotionService.js';
import { addDaysToLocalDate, diffLocalDays } from '../../backend/src/utils/dateUtils.js';
import { toMinorUnits } from '../../backend/src/utils/moneyUtils.js';

const baseShop = {
  shopId: 'shop-test',
  shopName: 'Test Mart',
  timezone: 'Asia/Kolkata',
  expiryCriticalDays: 2,
  expiryWarningDays: 7,
  velocityWindowDays: 14,
  deadStockDays: 30,
  slowMovingDailyThreshold: 0.5,
  excessCoverageDays: 30,
  replenishmentLeadDays: 3,
  safetyBufferDays: 2,
  defaultMinimumStock: 10,
  maxDiscountPercent: 50
};

describe('Deterministic Inventory Intelligence Unit Rules', () => {
  it('handles shop-local expiry dates accurately including due-today vs expired', () => {
    const today = '2026-11-29';
    const product = { productId: 'p1', expiryTracked: true };

    expect(diffLocalDays('2026-11-29', '2026-11-29')).toBe(0);
    expect(diffLocalDays('2026-11-28', '2026-11-29')).toBe(-1);

    const dueToday = classifyBatchExpiry({ expiryDate: today }, product, baseShop, today);
    expect(dueToday.status).toBe('EXPIRING_TODAY');
    expect(dueToday.daysUntilExpiry).toBe(0);
    expect(isBatchSellable({ status: 'ACTIVE', remainingQty: 5, expiryDate: today }, product, today)).toBe(true);

    const expired = classifyBatchExpiry({ expiryDate: '2026-11-28' }, product, baseShop, today);
    expect(expired.status).toBe('EXPIRED');
    expect(expired.priority).toBe('CRITICAL');
    expect(isBatchSellable({ status: 'ACTIVE', remainingQty: 5, expiryDate: '2026-11-28' }, product, today)).toBe(false);

    const nonTracked = classifyBatchExpiry(
      { expiryDate: null },
      { productId: 'p2', expiryTracked: false },
      baseShop,
      today
    );
    expect(nonTracked.status).toBe('NOT_TRACKED');
  });

  it('never fabricates velocity or dead-stock status when sales history is absent', () => {
    const today = '2026-11-29';
    const product = {
      productId: 'p-nosales',
      shopId: 'shop-test',
      name: 'New Honey',
      unit: 'jar',
      expiryTracked: true,
      sellingPricePaise: toMinorUnits(250),
      purchaseCostRefPaise: toMinorUnits(180),
      minimumSellingPricePaise: toMinorUnits(200),
      minimumStock: 4,
      targetCoverageDays: 20,
      maxStockThreshold: null,
      replenishmentLeadDays: 4,
      active: true
    };
    const batches = [
      {
        batchId: 'b1',
        productId: 'p-nosales',
        lotCode: 'L1',
        receivedAt: '2026-10-01',
        expiryDate: '2027-05-01',
        receivedQty: 15,
        remainingQty: 15,
        unitCostPaise: toMinorUnits(180),
        status: 'ACTIVE'
      }
    ];

    const insight = evaluateProductIntelligence({
      product,
      batches,
      sales: [],
      shop: baseShop,
      shopLocalToday: today
    });

    expect(insight.velocity.hasSalesHistory).toBe(false);
    expect(insight.velocity.avgDailySales).toBeNull();
    expect(insight.coverageDays).toBeNull();
    expect(insight.coverageDisplay).toBe('No sales basis');
    expect(insight.conditions.some((c) => c.conditionType === 'POTENTIAL_DEAD_STOCK')).toBe(false);
    expect(insight.conditions.some((c) => c.conditionType === 'SLOW_MOVING')).toBe(false);
    expect(insight.conditions.some((c) => c.conditionType === 'EXCESS_STOCK')).toBe(false);
  });

  it('detects potential dead stock only when prior sales exist outside dead-stock window', () => {
    const today = '2026-11-29';
    const oldSaleDate = addDaysToLocalDate(today, -35);
    const product = {
      productId: 'p-dead',
      shopId: 'shop-test',
      name: 'Organic Quinoa',
      unit: 'pack',
      expiryTracked: true,
      sellingPricePaise: toMinorUnits(240),
      purchaseCostRefPaise: toMinorUnits(165),
      minimumSellingPricePaise: toMinorUnits(175),
      minimumStock: 4,
      targetCoverageDays: 20,
      maxStockThreshold: null,
      replenishmentLeadDays: 5,
      active: true
    };
    const batches = [
      {
        batchId: 'b-dead',
        productId: 'p-dead',
        lotCode: 'Q1',
        receivedAt: '2026-09-01',
        expiryDate: '2027-03-01',
        receivedQty: 20,
        remainingQty: 16,
        unitCostPaise: toMinorUnits(165),
        status: 'ACTIVE'
      }
    ];
    const sales = [
      {
        saleId: 's-old',
        soldAt: `${oldSaleDate}T10:00:00+05:30`,
        status: 'COMPLETED',
        lines: [{ productId: 'p-dead', quantity: 4 }]
      }
    ];

    const insight = evaluateProductIntelligence({
      product,
      batches,
      sales,
      shop: baseShop,
      shopLocalToday: today
    });

    const deadCond = insight.conditions.find((c) => c.conditionType === 'POTENTIAL_DEAD_STOCK');
    expect(deadCond).toBeDefined();
    expect(deadCond.priority).toBe('HIGH');
    expect(deadCond.evidence).toContain(oldSaleDate);
    expect(calculateDaysOfCover(16, insight.velocity.avgDailySales)).toBeNull();
  });

  it('computes excess coverage, low stock, stockout risk, and preserves simultaneous conditions', () => {
    const today = '2026-11-29';
    const vel = calculateSalesVelocity({
      productId: 'p-biscuits',
      sales: [
        {
          saleId: 's1',
          soldAt: `${addDaysToLocalDate(today, -1)}T11:00:00+05:30`,
          status: 'COMPLETED',
          lines: [{ productId: 'p-biscuits', quantity: 70 }]
        }
      ],
      timeZone: baseShop.timezone,
      shopLocalToday: today,
      velocityWindowDays: 14
    });

    expect(vel.avgDailySales).toBe(5);
    expect(calculateDaysOfCover(100, vel.avgDailySales)).toBe(20);

    // Near-expiry AND low-stock product preserves BOTH conditions
    const dualProduct = {
      productId: 'p-milk',
      shopId: 'shop-test',
      name: 'Fresh Milk',
      unit: 'pack',
      expiryTracked: true,
      sellingPricePaise: toMinorUnits(54),
      purchaseCostRefPaise: toMinorUnits(46),
      minimumSellingPricePaise: toMinorUnits(48),
      minimumStock: 10,
      targetCoverageDays: 4,
      maxStockThreshold: null,
      replenishmentLeadDays: 1,
      active: true
    };
    const dualInsight = evaluateProductIntelligence({
      product: dualProduct,
      batches: [
        {
          batchId: 'b-milk',
          productId: 'p-milk',
          lotCode: 'M1',
          receivedAt: addDaysToLocalDate(today, -1),
          expiryDate: addDaysToLocalDate(today, 1),
          receivedQty: 30,
          remainingQty: 5,
          unitCostPaise: toMinorUnits(46),
          status: 'ACTIVE'
        }
      ],
      sales: [
        {
          saleId: 's-milk',
          soldAt: `${addDaysToLocalDate(today, -1)}T11:00:00+05:30`,
          status: 'COMPLETED',
          lines: [{ productId: 'p-milk', quantity: 70 }]
        }
      ],
      shop: baseShop,
      shopLocalToday: today
    });

    const types = dualInsight.conditions.map((c) => c.conditionType);
    expect(types).toContain('EXPIRY_CRITICAL');
    expect(types).toContain('LOW_STOCK');
    expect(types).toContain('STOCKOUT_RISK');
    expect(highestPriority(dualInsight.conditions.map((c) => c.priority))).toBe('CRITICAL');
  });

  it('allocates sales via FEFO ignoring expired batches and rejects oversell atomically', () => {
    const today = '2026-11-29';
    const product = {
      productId: 'p-butter',
      name: 'Butter',
      unit: 'pack',
      expiryTracked: true,
      sellingPricePaise: toMinorUnits(60),
      active: true
    };
    const batches = [
      {
        batchId: 'b-expired',
        productId: 'p-butter',
        receivedAt: '2026-10-01',
        expiryDate: '2026-11-27',
        remainingQty: 10,
        status: 'ACTIVE'
      },
      {
        batchId: 'b-early',
        productId: 'p-butter',
        receivedAt: '2026-11-10',
        expiryDate: '2026-12-03',
        remainingQty: 4,
        status: 'ACTIVE'
      },
      {
        batchId: 'b-later',
        productId: 'p-butter',
        receivedAt: '2026-11-12',
        expiryDate: '2026-12-20',
        remainingQty: 8,
        status: 'ACTIVE'
      }
    ];

    const plan = computeFefoSaleAllocations({
      lines: [{ productId: 'p-butter', quantity: 6 }],
      productsById: new Map([['p-butter', product]]),
      batchesByProductId: new Map([['p-butter', batches]]),
      shopLocalToday: today
    });

    expect(plan.allocatedLines[0].allocatedBatches).toEqual([
      { batchId: 'b-early', quantity: 4 },
      { batchId: 'b-later', quantity: 2 }
    ]);
    expect(plan.batchUpdates.has('b-expired')).toBe(false);
    expect(plan.batchUpdates.get('b-early')).toBe(0);
    expect(plan.batchUpdates.get('b-later')).toBe(6);

    expect(() =>
      computeFefoSaleAllocations({
        lines: [{ productId: 'p-butter', quantity: 13 }],
        productsById: new Map([['p-butter', product]]),
        batchesByProductId: new Map([['p-butter', batches]]),
        shopLocalToday: today
      })
    ).toThrow(/Insufficient sellable stock/);
  });

  it('enforces pricing floor and max discount constraints deterministically', () => {
    const product = {
      sellingPricePaise: toMinorUnits(100),
      minimumSellingPricePaise: toMinorUnits(80),
      maxDiscountPercent: 25
    };

    const ok = validatePromotionOffer({ product, shop: baseShop, discountPercent: 15 });
    expect(ok.valid).toBe(true);
    expect(ok.offerPricePaise).toBe(8500);

    const belowFloor = validatePromotionOffer({ product, shop: baseShop, discountPercent: 25 });
    expect(belowFloor.valid).toBe(false);
    expect(belowFloor.reason).toContain('minimum price floor');

    const overMaxDiscount = validatePromotionOffer({ product, shop: baseShop, discountPercent: 30 });
    expect(overMaxDiscount.valid).toBe(false);
  });

  it('validates Gemini structured output and rejects hallucinated discounts or markup', () => {
    const valid = validateAiPromotionResponse(
      {
        language: 'Hindi',
        campaignTitle: 'ताज़ा मारी बिस्किट ऑफर',
        strategyLabel: 'Excess Stock Offer',
        messageBody: 'अब ₹55.25 में पाएं Butter Marie Biscuits।',
        callToAction: 'आज ही ऑर्डर करें',
        offerTerms: '15% छूट',
        validityText: 'Valid 3 days',
        factualClaimsUsed: ['Price ₹55.25']
      },
      { discountPercent: 15, offerPricePaise: 5525, regularPricePaise: 6500 }
    );
    expect(valid.valid).toBe(true);

    const inventedDiscount = validateAiPromotionResponse(
      {
        language: 'English',
        campaignTitle: 'Big Deal',
        strategyLabel: 'Promo',
        messageBody: 'Enjoy 40% off on biscuits today!',
        callToAction: 'Buy now',
        offerTerms: '40% off',
        validityText: 'Today',
        factualClaimsUsed: ['Biscuits']
      },
      { discountPercent: 0, offerPricePaise: 6500, regularPricePaise: 6500 }
    );
    expect(inventedDiscount.valid).toBe(false);

    const xssAttempt = validateAiPromotionResponse(
      {
        language: 'English',
        campaignTitle: 'Offer <script>alert(1)</script>',
        strategyLabel: 'Promo',
        messageBody: 'Fresh bread available now at store.',
        callToAction: 'Visit today',
        offerTerms: '',
        validityText: 'Today',
        factualClaimsUsed: ['Bread']
      },
      { discountPercent: 0, offerPricePaise: 5500, regularPricePaise: 5500 }
    );
    expect(xssAttempt.valid).toBe(false);
  });

  it('classifies slow-moving, zero-stock critical, and normal healthy inventory distinctly', () => {
    const today = '2026-11-29';
    const baseProd = {
      productId: 'p-norm',
      shopId: 'shop-test',
      name: 'Basmati Rice',
      unit: 'bag',
      expiryTracked: false,
      sellingPricePaise: toMinorUnits(500),
      purchaseCostRefPaise: toMinorUnits(400),
      minimumSellingPricePaise: toMinorUnits(430),
      minimumStock: 5,
      targetCoverageDays: 20,
      maxStockThreshold: null,
      replenishmentLeadDays: 3,
      active: true
    };

    const normalInsight = evaluateProductIntelligence({
      product: baseProd,
      batches: [
        {
          batchId: 'b1',
          productId: 'p-norm',
          lotCode: 'R1',
          receivedAt: addDaysToLocalDate(today, -15),
          expiryDate: null,
          receivedQty: 40,
          remainingQty: 20,
          unitCostPaise: toMinorUnits(400),
          status: 'ACTIVE'
        }
      ],
      sales: [
        {
          saleId: 's1',
          soldAt: `${addDaysToLocalDate(today, -2)}T11:00:00+05:30`,
          status: 'COMPLETED',
          lines: [{ productId: 'p-norm', quantity: 21 }] // 1.5/day => 13.33d cover (healthy)
        }
      ],
      shop: baseShop,
      shopLocalToday: today
    });
    expect(normalInsight.conditions).toHaveLength(0);
    expect(normalInsight.highestPriority).toBe('LOW');
    expect(normalInsight.classificationLabel).toBe('Normal Stock');

    const slowInsight = evaluateProductIntelligence({
      product: baseProd,
      batches: [
        {
          batchId: 'b2',
          productId: 'p-norm',
          lotCode: 'R2',
          receivedAt: addDaysToLocalDate(today, -20),
          expiryDate: null,
          receivedQty: 12,
          remainingQty: 8,
          unitCostPaise: toMinorUnits(400),
          status: 'ACTIVE'
        }
      ],
      sales: [
        {
          saleId: 's2',
          soldAt: `${addDaysToLocalDate(today, -3)}T11:00:00+05:30`,
          status: 'COMPLETED',
          lines: [{ productId: 'p-norm', quantity: 2 }] // 2/14 = 0.143/day < 0.5/day
        }
      ],
      shop: baseShop,
      shopLocalToday: today
    });
    expect(slowInsight.conditions.some((c) => c.conditionType === 'SLOW_MOVING')).toBe(true);

    const zeroStockInsight = evaluateProductIntelligence({
      product: baseProd,
      batches: [],
      sales: [],
      shop: baseShop,
      shopLocalToday: today
    });
    expect(zeroStockInsight.sellableStock).toBe(0);
    expect(zeroStockInsight.promoEligible).toBe(false);
    expect(zeroStockInsight.conditions[0].conditionType).toBe('LOW_STOCK');
    expect(zeroStockInsight.conditions[0].priority).toBe('CRITICAL');
  });
});
