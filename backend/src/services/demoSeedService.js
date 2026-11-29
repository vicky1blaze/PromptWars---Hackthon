import { addDaysToLocalDate, getShopLocalDate } from '../utils/dateUtils.js';
import { toMinorUnits } from '../utils/moneyUtils.js';
import { buildDemoProducts, DEMO_SHOP_ID } from '../data/demoCatalog.js';

export { DEMO_SHOP_ID };

/**
 * Builds default configurable thresholds for the demonstration grocery shop.
 */
export function buildDemoSettings() {
  return {
    shopId: DEMO_SHOP_ID,
    shopName: 'Annapurna Neighborhood Mart',
    category: 'Neighborhood Grocery',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    publicContactText: '42 Market Lane, Indiranagar • Open 7 AM – 10 PM',
    expiryCriticalDays: 2,
    expiryWarningDays: 7,
    velocityWindowDays: 14,
    deadStockDays: 30,
    slowMovingDailyThreshold: 0.5,
    excessCoverageDays: 30,
    replenishmentLeadDays: 3,
    safetyBufferDays: 2,
    defaultMinimumStock: 10,
    maxDiscountPercent: 50,
    updatedAt: new Date().toISOString()
  };
}

function buildDemoBatches(todayLocal, createdTimestamp) {
  const specs = [
    ['batch-bread-01', 'prod-bread-ww', 'BF-2611-A', -4, 1, 24, 14, 38],
    ['batch-yogurt-01', 'prod-yogurt-cup', 'MM-2611-C', -6, 0, 16, 9, 34],
    ['batch-paneer-01', 'prod-paneer-200', 'DC-2611-P', -3, 5, 18, 12, 70],
    ['batch-butter-exp', 'prod-butter-100', 'AM-OLD-01', -35, -2, 10, 4, 49],
    ['batch-butter-fresh', 'prod-butter-100', 'AM-NEW-02', -5, 45, 20, 14, 49],
    ['batch-milk-01', 'prod-milk-toned', 'ND-TODAY', -1, 2, 30, 5, 46],
    ['batch-biscuits-01', 'prod-biscuits-marie', 'CB-MAR-11', -15, 90, 170, 100, 42],
    ['batch-quinoa-01', 'prod-quinoa-organic', 'NH-Q-01', -60, 120, 20, 16, 165],
    ['batch-olive-01', 'prod-olive-oil', 'MD-OL-04', -55, 180, 10, 8, 450],
    ['batch-tea-01', 'prod-green-tea', 'LP-GT-08', -25, 150, 28, 24, 110],
    ['batch-juice-01', 'prod-mango-juice', 'OS-MJ-09', -16, 60, 81, 60, 84],
    ['batch-atta-01', 'prod-atta-5kg', 'AS-5K-19', -15, 75, 54, 12, 230],
    ['batch-oil-01', 'prod-oil-sunflower', 'SD-1L-22', -10, 140, 101, 45, 122],
    ['batch-dal-01', 'prod-toor-dal', 'FP-TD-15', -12, 160, 78, 36, 138],
    ['batch-rice-01', 'prod-rice-basmati', 'RG-BR-07', -15, null, 56, 28, 445],
    ['batch-turmeric-01', 'prod-turmeric-200', 'SR-TP-12', -14, 210, 41, 20, 50],
    ['batch-honey-01', 'prod-honey-raw', 'AP-RH-01', -3, 300, 12, 12, 210],
    ['batch-scrubber-01', 'prod-scrubber-pack', 'SH-SC-05', -20, null, 53, 25, 26],
    ['batch-jute-01', 'prod-jute-bag', 'EC-JB-01', -5, null, 15, 15, 70]
  ];

  return specs.map(([batchId, productId, lotCode, recvOffset, expOffset, receivedQty, remainingQty, unitCost]) => ({
    batchId,
    shopId: DEMO_SHOP_ID,
    productId,
    lotCode,
    receivedAt: addDaysToLocalDate(todayLocal, recvOffset),
    expiryDate: expOffset === null ? null : addDaysToLocalDate(todayLocal, expOffset),
    receivedQty,
    remainingQty,
    unitCostPaise: toMinorUnits(unitCost),
    status: 'ACTIVE',
    createdAt: createdTimestamp,
    updatedAt: createdTimestamp
  }));
}

function buildDemoSalesAndMovements(todayLocal, products, batches) {
  const productPriceMap = new Map(products.map((p) => [p.productId, p.sellingPricePaise]));
  const batchByProduct = new Map();
  for (const b of batches) {
    if (!batchByProduct.has(b.productId)) batchByProduct.set(b.productId, b.batchId);
  }

  const saleSpecs = [
    { id: 'sale-001', daysAgo: 1, lines: [['prod-bread-ww', 4], ['prod-milk-toned', 12], ['prod-oil-sunflower', 8]] },
    { id: 'sale-002', daysAgo: 2, lines: [['prod-bread-ww', 3], ['prod-yogurt-cup', 4], ['prod-biscuits-marie', 15]] },
    { id: 'sale-003', daysAgo: 3, lines: [['prod-bread-ww', 3], ['prod-milk-toned', 18], ['prod-atta-5kg', 9]] },
    { id: 'sale-004', daysAgo: 4, lines: [['prod-paneer-200', 6], ['prod-biscuits-marie', 15], ['prod-toor-dal', 10]] },
    { id: 'sale-005', daysAgo: 5, lines: [['prod-milk-toned', 18], ['prod-oil-sunflower', 14], ['prod-rice-basmati', 7]] },
    { id: 'sale-006', daysAgo: 6, lines: [['prod-yogurt-cup', 3], ['prod-biscuits-marie', 15], ['prod-atta-5kg', 12]] },
    { id: 'sale-007', daysAgo: 7, lines: [['prod-milk-toned', 18], ['prod-butter-100', 6], ['prod-turmeric-200', 7]] },
    { id: 'sale-008', daysAgo: 8, lines: [['prod-oil-sunflower', 14], ['prod-toor-dal', 14], ['prod-scrubber-pack', 10]] },
    { id: 'sale-009', daysAgo: 9, lines: [['prod-biscuits-marie', 10], ['prod-mango-juice', 11], ['prod-atta-5kg', 11]] },
    { id: 'sale-010', daysAgo: 10, lines: [['prod-milk-toned', 18], ['prod-rice-basmati', 11], ['prod-green-tea', 2]] },
    { id: 'sale-011', daysAgo: 11, lines: [['prod-oil-sunflower', 12], ['prod-toor-dal', 10], ['prod-scrubber-pack', 10]] },
    { id: 'sale-012', daysAgo: 12, lines: [['prod-biscuits-marie', 15], ['prod-mango-juice', 10], ['prod-turmeric-200', 8]] },
    { id: 'sale-013', daysAgo: 13, lines: [['prod-atta-5kg', 10], ['prod-rice-basmati', 10], ['prod-oil-sunflower', 8]] },
    { id: 'sale-014', daysAgo: 14, lines: [['prod-toor-dal', 8], ['prod-turmeric-200', 6], ['prod-scrubber-pack', 8]] },
    { id: 'sale-015', daysAgo: 35, lines: [['prod-olive-oil', 2]] },
    { id: 'sale-016', daysAgo: 38, lines: [['prod-quinoa-organic', 4]] }
  ];

  const stockMovements = batches.map((b) => ({
    movementId: `mov-open-${b.batchId}`,
    shopId: DEMO_SHOP_ID,
    productId: b.productId,
    batchId: b.batchId,
    type: 'RECEIPT',
    quantityDelta: b.receivedQty,
    occurredAt: `${b.receivedAt}T08:00:00+05:30`,
    reason: `Opening demo batch receipt (${b.lotCode})`,
    referenceId: b.batchId
  }));

  const sales = saleSpecs.map((spec) => {
    const soldAt = `${addDaysToLocalDate(todayLocal, -spec.daysAgo)}T11:30:00+05:30`;
    let totalPaise = 0;
    const lines = spec.lines.map(([productId, quantity], index) => {
      const unitSellingPricePaise = productPriceMap.get(productId) || 0;
      totalPaise += Math.round(unitSellingPricePaise * quantity);
      const batchId =
        productId === 'prod-butter-100' ? 'batch-butter-fresh' : batchByProduct.get(productId);

      stockMovements.push({
        movementId: `mov-${spec.id}-${index + 1}`,
        shopId: DEMO_SHOP_ID,
        productId,
        batchId,
        type: 'SALE',
        quantityDelta: -quantity,
        occurredAt: soldAt,
        reason: `Customer sale (${spec.id})`,
        referenceId: spec.id
      });

      return {
        lineId: `${spec.id}-line-${index + 1}`,
        saleId: spec.id,
        productId,
        quantity,
        unitSellingPricePaise,
        allocatedBatches: [{ batchId, quantity }]
      };
    });

    return {
      saleId: spec.id,
      shopId: DEMO_SHOP_ID,
      soldAt,
      totalPaise,
      status: 'COMPLETED',
      source: 'DEMO',
      notes: 'Seeded historical sale',
      lines
    };
  });

  return { sales, stockMovements };
}

/**
 * Generates a credible 18-product neighborhood grocery dataset anchored to today's
 * shop-local calendar date so all SRS classifications are demonstrably accurate.
 */
export function buildDemoDataset(now = new Date()) {
  const settings = buildDemoSettings();
  const todayLocal = getShopLocalDate(settings.timezone, now);
  const createdTimestamp = new Date(now.getTime() - 45 * 86400000).toISOString();

  const products = buildDemoProducts(createdTimestamp);
  const batches = buildDemoBatches(todayLocal, createdTimestamp);
  const { sales, stockMovements } = buildDemoSalesAndMovements(todayLocal, products, batches);

  const promotions = [
    {
      promotionId: 'promo-demo-biscuits',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-biscuits-marie',
      opportunityRef: 'EXCESS_STOCK',
      language: 'Hindi',
      tone: 'Friendly neighborhood offer',
      strategyLabel: 'Excess Stock Clearance Bundle',
      campaignTitle: 'चाय के साथ क्रिस्पी मारी बिस्किट स्पेशल!',
      messageBody:
        'अन्नपूर्णा नेबरहुड मार्ट में Butter Marie Biscuits (400g) पर 15% की ताज़ा बचत — अब केवल ₹55.25 में उपलब्ध। सीमित स्टॉक के लिए आज ही पधारें।',
      callToAction: 'आज ही स्टोर आएं या WhatsApp पर ऑर्डर बुक करें!',
      offerTerms: {
        discountPercent: 15,
        regularPricePaise: toMinorUnits(65),
        offerPricePaise: toMinorUnits(55.25),
        eligibleSellableQty: 100
      },
      validityText: `Valid until ${addDaysToLocalDate(todayLocal, 5)}`,
      factualClaimsUsed: [
        'Product: Butter Marie Biscuits (400g)',
        'Regular price: ₹65.00',
        'Offer price: ₹55.25 (15% off)',
        'Eligible stock: 100 pack'
      ],
      generationSource: 'DEMO_SEED',
      status: 'APPROVED',
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
      updatedAt: new Date(now.getTime() - 43200000).toISOString(),
      approvedAt: new Date(now.getTime() - 43200000).toISOString()
    }
  ];

  return {
    shop: settings,
    products,
    batches,
    sales,
    stockMovements,
    alerts: [],
    promotions
  };
}
