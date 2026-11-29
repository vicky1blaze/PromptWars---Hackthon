import { addDaysToLocalDate, getShopLocalDate } from '../utils/dateUtils.js';
import { toMinorUnits } from '../utils/moneyUtils.js';

export const DEMO_SHOP_ID = 'demo-grocery-shop';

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

/**
 * Generates a credible 18-product neighborhood grocery dataset anchored to today's
 * shop-local calendar date so all SRS classifications are demonstrably accurate.
 */
export function buildDemoDataset(now = new Date()) {
  const settings = buildDemoSettings();
  const todayLocal = getShopLocalDate(settings.timezone, now);
  const createdTimestamp = new Date(now.getTime() - 45 * 86400000).toISOString();

  const productDefs = [
    {
      productId: 'prod-bread-ww',
      name: 'Whole Wheat Sandwich Bread (400g)',
      category: 'Dairy & Bakery',
      brand: 'BakeFresh',
      unit: 'loaf',
      expiryTracked: true,
      sellingPrice: 55,
      purchaseCostRef: 38,
      minimumSellingPrice: 40,
      maxDiscountPercent: 30,
      minimumStock: 8,
      targetCoverageDays: 5,
      maxStockThreshold: null,
      replenishmentLeadDays: 1
    },
    {
      productId: 'prod-yogurt-cup',
      name: 'Probiotic Curd Cup (400g)',
      category: 'Dairy & Bakery',
      brand: 'MilkyMist',
      unit: 'cup',
      expiryTracked: true,
      sellingPrice: 48,
      purchaseCostRef: 34,
      minimumSellingPrice: 36,
      maxDiscountPercent: 25,
      minimumStock: 6,
      targetCoverageDays: 7,
      maxStockThreshold: null,
      replenishmentLeadDays: 2
    },
    {
      productId: 'prod-paneer-200',
      name: 'Fresh Malai Paneer (200g)',
      category: 'Dairy & Bakery',
      brand: 'DairyCraft',
      unit: 'pack',
      expiryTracked: true,
      sellingPrice: 95,
      purchaseCostRef: 70,
      minimumSellingPrice: 74,
      maxDiscountPercent: 25,
      minimumStock: 8,
      targetCoverageDays: 7,
      maxStockThreshold: null,
      replenishmentLeadDays: 2
    },
    {
      productId: 'prod-milk-toned',
      name: 'Fresh Toned Milk (1L)',
      category: 'Dairy & Bakery',
      brand: 'Nandini',
      unit: 'pack',
      expiryTracked: true,
      sellingPrice: 54,
      purchaseCostRef: 46,
      minimumSellingPrice: 48,
      maxDiscountPercent: 15,
      minimumStock: 10,
      targetCoverageDays: 4,
      maxStockThreshold: null,
      replenishmentLeadDays: 1
    },
    {
      productId: 'prod-butter-100',
      name: 'Salted Table Butter (100g)',
      category: 'Dairy & Bakery',
      brand: 'Amul',
      unit: 'pack',
      expiryTracked: true,
      sellingPrice: 60,
      purchaseCostRef: 49,
      minimumSellingPrice: 51,
      maxDiscountPercent: 15,
      minimumStock: 8,
      targetCoverageDays: 14,
      maxStockThreshold: null,
      replenishmentLeadDays: 2
    },
    {
      productId: 'prod-biscuits-marie',
      name: 'Butter Marie Biscuits (400g)',
      category: 'Snacks & Beverages',
      brand: 'CrispBite',
      unit: 'pack',
      expiryTracked: true,
      sellingPrice: 65,
      purchaseCostRef: 42,
      minimumSellingPrice: 45,
      maxDiscountPercent: 35,
      minimumStock: 15,
      targetCoverageDays: 10,
      maxStockThreshold: null,
      replenishmentLeadDays: 3
    },
    {
      productId: 'prod-quinoa-organic',
      name: 'Organic White Quinoa (500g)',
      category: 'Staples & Grains',
      brand: 'NatureHarvest',
      unit: 'pack',
      expiryTracked: true,
      sellingPrice: 240,
      purchaseCostRef: 165,
      minimumSellingPrice: 175,
      maxDiscountPercent: 30,
      minimumStock: 4,
      targetCoverageDays: 20,
      maxStockThreshold: null,
      replenishmentLeadDays: 5
    },
    {
      productId: 'prod-olive-oil',
      name: 'Extra Virgin Olive Oil (500ml)',
      category: 'Spices & Condiments',
      brand: 'Mediterra',
      unit: 'bottle',
      expiryTracked: true,
      sellingPrice: 620,
      purchaseCostRef: 450,
      minimumSellingPrice: 470,
      maxDiscountPercent: 25,
      minimumStock: 3,
      targetCoverageDays: 25,
      maxStockThreshold: null,
      replenishmentLeadDays: 5
    },
    {
      productId: 'prod-green-tea',
      name: 'Tulsi Ginger Green Tea (25 bags)',
      category: 'Snacks & Beverages',
      brand: 'LeafPure',
      unit: 'box',
      expiryTracked: true,
      sellingPrice: 160,
      purchaseCostRef: 110,
      minimumSellingPrice: 120,
      maxDiscountPercent: 30,
      minimumStock: 5,
      targetCoverageDays: 20,
      maxStockThreshold: null,
      replenishmentLeadDays: 4
    },
    {
      productId: 'prod-mango-juice',
      name: 'Alphonso Mango Nectar (1L)',
      category: 'Snacks & Beverages',
      brand: 'OrchardSip',
      unit: 'carton',
      expiryTracked: true,
      sellingPrice: 125,
      purchaseCostRef: 84,
      minimumSellingPrice: 90,
      maxDiscountPercent: 30,
      minimumStock: 8,
      targetCoverageDays: 14,
      maxStockThreshold: null,
      replenishmentLeadDays: 3
    },
    {
      productId: 'prod-atta-5kg',
      name: 'Chakki Fresh Whole Wheat Atta (5kg)',
      category: 'Staples & Grains',
      brand: 'Aashirvaad',
      unit: 'bag',
      expiryTracked: true,
      sellingPrice: 275,
      purchaseCostRef: 230,
      minimumSellingPrice: 240,
      maxDiscountPercent: 15,
      minimumStock: 8,
      targetCoverageDays: 14,
      maxStockThreshold: null,
      replenishmentLeadDays: 3
    },
    {
      productId: 'prod-oil-sunflower',
      name: 'Refined Sunflower Cooking Oil (1L)',
      category: 'Staples & Grains',
      brand: 'SunDrop',
      unit: 'pouch',
      expiryTracked: true,
      sellingPrice: 145,
      purchaseCostRef: 122,
      minimumSellingPrice: 128,
      maxDiscountPercent: 12,
      minimumStock: 12,
      targetCoverageDays: 14,
      maxStockThreshold: null,
      replenishmentLeadDays: 2
    },
    {
      productId: 'prod-toor-dal',
      name: 'Unpolished Toor Dal (1kg)',
      category: 'Staples & Grains',
      brand: 'FarmPure',
      unit: 'pack',
      expiryTracked: true,
      sellingPrice: 168,
      purchaseCostRef: 138,
      minimumSellingPrice: 144,
      maxDiscountPercent: 15,
      minimumStock: 10,
      targetCoverageDays: 15,
      maxStockThreshold: null,
      replenishmentLeadDays: 3
    },
    {
      productId: 'prod-rice-basmati',
      name: 'Aged Basmati Rice (5kg)',
      category: 'Staples & Grains',
      brand: 'RoyalGrain',
      unit: 'bag',
      expiryTracked: false,
      sellingPrice: 540,
      purchaseCostRef: 445,
      minimumSellingPrice: 465,
      maxDiscountPercent: 15,
      minimumStock: 6,
      targetCoverageDays: 20,
      maxStockThreshold: null,
      replenishmentLeadDays: 3
    },
    {
      productId: 'prod-turmeric-200',
      name: 'Salem Turmeric Powder (200g)',
      category: 'Spices & Condiments',
      brand: 'SpiceRoute',
      unit: 'pack',
      expiryTracked: true,
      sellingPrice: 72,
      purchaseCostRef: 50,
      minimumSellingPrice: 55,
      maxDiscountPercent: 25,
      minimumStock: 8,
      targetCoverageDays: 20,
      maxStockThreshold: null,
      replenishmentLeadDays: 4
    },
    {
      productId: 'prod-honey-raw',
      name: 'Wild Forest Raw Honey (350g)',
      category: 'Spices & Condiments',
      brand: 'ApiaryCo',
      unit: 'jar',
      expiryTracked: true,
      sellingPrice: 290,
      purchaseCostRef: 210,
      minimumSellingPrice: 225,
      maxDiscountPercent: 20,
      minimumStock: 4,
      targetCoverageDays: 25,
      maxStockThreshold: null,
      replenishmentLeadDays: 5
    },
    {
      productId: 'prod-scrubber-pack',
      name: 'Stainless Steel Scrubber (Pack of 3)',
      category: 'Household',
      brand: 'SparkleHome',
      unit: 'pack',
      expiryTracked: false,
      sellingPrice: 45,
      purchaseCostRef: 26,
      minimumSellingPrice: 30,
      maxDiscountPercent: 30,
      minimumStock: 10,
      targetCoverageDays: 30,
      maxStockThreshold: 60,
      replenishmentLeadDays: 4
    },
    {
      productId: 'prod-jute-bag',
      name: 'Reusable Jute Grocery Tote',
      category: 'Household',
      brand: 'EcoCarry',
      unit: 'piece',
      expiryTracked: false,
      sellingPrice: 110,
      purchaseCostRef: 70,
      minimumSellingPrice: 78,
      maxDiscountPercent: 25,
      minimumStock: 5,
      targetCoverageDays: 30,
      maxStockThreshold: 40,
      replenishmentLeadDays: 5
    }
  ];

  const products = productDefs.map((p) => ({
    productId: p.productId,
    shopId: DEMO_SHOP_ID,
    name: p.name,
    category: p.category,
    brand: p.brand,
    unit: p.unit,
    expiryTracked: p.expiryTracked,
    sellingPricePaise: toMinorUnits(p.sellingPrice),
    purchaseCostRefPaise: toMinorUnits(p.purchaseCostRef),
    minimumSellingPricePaise: toMinorUnits(p.minimumSellingPrice),
    maxDiscountPercent: p.maxDiscountPercent,
    minimumStock: p.minimumStock,
    targetCoverageDays: p.targetCoverageDays,
    maxStockThreshold: p.maxStockThreshold,
    replenishmentLeadDays: p.replenishmentLeadDays,
    active: true,
    createdAt: createdTimestamp,
    updatedAt: createdTimestamp
  }));

  const batches = [
    // Near-expiry bread (expires tomorrow: +1 day)
    {
      batchId: 'batch-bread-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-bread-ww',
      lotCode: 'BF-2611-A',
      receivedAt: addDaysToLocalDate(todayLocal, -4),
      expiryDate: addDaysToLocalDate(todayLocal, 1),
      receivedQty: 24,
      remainingQty: 14,
      unitCostPaise: toMinorUnits(38),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Expiring TODAY (0 days) - still sellable today per SRS 6.2
    {
      batchId: 'batch-yogurt-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-yogurt-cup',
      lotCode: 'MM-2611-C',
      receivedAt: addDaysToLocalDate(todayLocal, -6),
      expiryDate: todayLocal,
      receivedQty: 16,
      remainingQty: 9,
      unitCostPaise: toMinorUnits(34),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Approaching expiry (+5 days, inside 7-day warning window)
    {
      batchId: 'batch-paneer-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-paneer-200',
      lotCode: 'DC-2611-P',
      receivedAt: addDaysToLocalDate(todayLocal, -3),
      expiryDate: addDaysToLocalDate(todayLocal, 5),
      receivedQty: 18,
      remainingQty: 12,
      unitCostPaise: toMinorUnits(70),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Expired batch (-2 days) + fresh batch (+4 days) on Butter; Milk has expired batch? No, let's put expired on Butter + fresh on Butter, AND keep Milk as pure low-stock!
    {
      batchId: 'batch-butter-exp',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-butter-100',
      lotCode: 'AM-OLD-01',
      receivedAt: addDaysToLocalDate(todayLocal, -35),
      expiryDate: addDaysToLocalDate(todayLocal, -2),
      receivedQty: 10,
      remainingQty: 4,
      unitCostPaise: toMinorUnits(49),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    {
      batchId: 'batch-butter-fresh',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-butter-100',
      lotCode: 'AM-NEW-02',
      receivedAt: addDaysToLocalDate(todayLocal, -5),
      expiryDate: addDaysToLocalDate(todayLocal, 45),
      receivedQty: 20,
      remainingQty: 14,
      unitCostPaise: toMinorUnits(49),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Low-stock + Stockout risk Milk (5 units left, min 10, ~6/day)
    {
      batchId: 'batch-milk-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-milk-toned',
      lotCode: 'ND-TODAY',
      receivedAt: addDaysToLocalDate(todayLocal, -1),
      expiryDate: addDaysToLocalDate(todayLocal, 2),
      receivedQty: 30,
      remainingQty: 5,
      unitCostPaise: toMinorUnits(46),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Excess biscuits (100 units, avg 5/day = 20 days cover vs target 10 days)
    {
      batchId: 'batch-biscuits-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-biscuits-marie',
      lotCode: 'CB-MAR-11',
      receivedAt: addDaysToLocalDate(todayLocal, -15),
      expiryDate: addDaysToLocalDate(todayLocal, 90),
      receivedQty: 170,
      remainingQty: 100,
      unitCostPaise: toMinorUnits(42),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Potential dead stock: Quinoa (positive stock, last sale 38 days ago)
    {
      batchId: 'batch-quinoa-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-quinoa-organic',
      lotCode: 'NH-Q-01',
      receivedAt: addDaysToLocalDate(todayLocal, -60),
      expiryDate: addDaysToLocalDate(todayLocal, 120),
      receivedQty: 20,
      remainingQty: 16,
      unitCostPaise: toMinorUnits(165),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Potential dead stock: Olive oil (last sale 35 days ago)
    {
      batchId: 'batch-olive-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-olive-oil',
      lotCode: 'MD-OL-04',
      receivedAt: addDaysToLocalDate(todayLocal, -55),
      expiryDate: addDaysToLocalDate(todayLocal, 180),
      receivedQty: 10,
      remainingQty: 8,
      unitCostPaise: toMinorUnits(450),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Slow-moving + Excess: Green Tea (2 sold in 14d => 0.14/day, 24 left => 168d cover)
    {
      batchId: 'batch-tea-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-green-tea',
      lotCode: 'LP-GT-08',
      receivedAt: addDaysToLocalDate(todayLocal, -25),
      expiryDate: addDaysToLocalDate(todayLocal, 150),
      receivedQty: 28,
      remainingQty: 24,
      unitCostPaise: toMinorUnits(110),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Excess Mango Juice (60 units, 1.5/day => 40 days cover > 30 excess threshold)
    {
      batchId: 'batch-juice-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-mango-juice',
      lotCode: 'OS-MJ-09',
      receivedAt: addDaysToLocalDate(todayLocal, -16),
      expiryDate: addDaysToLocalDate(todayLocal, 60),
      receivedQty: 81,
      remainingQty: 60,
      unitCostPaise: toMinorUnits(84),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Stockout risk Atta (12 left, 3/day => 4 days cover <= lead 3 + buffer 2 = 5 days)
    {
      batchId: 'batch-atta-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-atta-5kg',
      lotCode: 'AS-5K-19',
      receivedAt: addDaysToLocalDate(todayLocal, -15),
      expiryDate: addDaysToLocalDate(todayLocal, 75),
      receivedQty: 54,
      remainingQty: 12,
      unitCostPaise: toMinorUnits(230),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Fast-moving Sunflower Oil (healthy 45 units, 4/day => 11.25 days cover, target 14)
    {
      batchId: 'batch-oil-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-oil-sunflower',
      lotCode: 'SD-1L-22',
      receivedAt: addDaysToLocalDate(todayLocal, -10),
      expiryDate: addDaysToLocalDate(todayLocal, 140),
      receivedQty: 101,
      remainingQty: 45,
      unitCostPaise: toMinorUnits(122),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Fast-moving Toor Dal (36 units, 3/day => 12 days cover, target 15)
    {
      batchId: 'batch-dal-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-toor-dal',
      lotCode: 'FP-TD-15',
      receivedAt: addDaysToLocalDate(todayLocal, -12),
      expiryDate: addDaysToLocalDate(todayLocal, 160),
      receivedQty: 78,
      remainingQty: 36,
      unitCostPaise: toMinorUnits(138),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Normal Basmati Rice (no expiry tracking, 28 units, 2/day => 14 days cover, target 20)
    {
      batchId: 'batch-rice-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-rice-basmati',
      lotCode: 'RG-BR-07',
      receivedAt: addDaysToLocalDate(todayLocal, -15),
      expiryDate: null,
      receivedQty: 56,
      remainingQty: 28,
      unitCostPaise: toMinorUnits(445),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Normal Turmeric (20 units, 1.5/day => 13.3 days cover)
    {
      batchId: 'batch-turmeric-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-turmeric-200',
      lotCode: 'SR-TP-12',
      receivedAt: addDaysToLocalDate(todayLocal, -14),
      expiryDate: addDaysToLocalDate(todayLocal, 210),
      receivedQty: 41,
      remainingQty: 20,
      unitCostPaise: toMinorUnits(50),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // No sales history: Raw Honey (just stocked 3 days ago, 0 sales ever!)
    {
      batchId: 'batch-honey-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-honey-raw',
      lotCode: 'AP-RH-01',
      receivedAt: addDaysToLocalDate(todayLocal, -3),
      expiryDate: addDaysToLocalDate(todayLocal, 300),
      receivedQty: 12,
      remainingQty: 12,
      unitCostPaise: toMinorUnits(210),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Non-expiry tracked household scrubber (normal, 25 units, 2/day => 12.5 days cover)
    {
      batchId: 'batch-scrubber-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-scrubber-pack',
      lotCode: 'SH-SC-05',
      receivedAt: addDaysToLocalDate(todayLocal, -20),
      expiryDate: null,
      receivedQty: 53,
      remainingQty: 25,
      unitCostPaise: toMinorUnits(26),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    },
    // Non-expiry tracked Jute Tote with NO sales history & below maxStockThreshold
    {
      batchId: 'batch-jute-01',
      shopId: DEMO_SHOP_ID,
      productId: 'prod-jute-bag',
      lotCode: 'EC-JB-01',
      receivedAt: addDaysToLocalDate(todayLocal, -5),
      expiryDate: null,
      receivedQty: 15,
      remainingQty: 15,
      unitCostPaise: toMinorUnits(70),
      status: 'ACTIVE',
      createdAt: createdTimestamp,
      updatedAt: createdTimestamp
    }
  ];

  // Historical sales anchored relative to today (in shop-local timezone +05:30)
  // Helper to create an ISO timestamp for a given local day offset
  function saleIso(daysAgo, hour = 11) {
    const dStr = addDaysToLocalDate(todayLocal, -daysAgo);
    return `${dStr}T${String(hour).padStart(2, '0')}:30:00+05:30`;
  }

  const productPriceMap = new Map(products.map((p) => [p.productId, p.sellingPricePaise]));
  const batchByProduct = new Map();
  for (const b of batches) {
    if (!batchByProduct.has(b.productId)) batchByProduct.set(b.productId, b.batchId);
  }

  // Sales records covering the 14-day velocity window and >30-day dead stock history
  const saleSpecs = [
    // Bread: 10 units over last 4 days (2.5/day across 14d window? Let's make 10 units in 4d)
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
    // Historical sales > 30 days ago for dead-stock candidates!
    { id: 'sale-015', daysAgo: 35, lines: [['prod-olive-oil', 2]] },
    { id: 'sale-016', daysAgo: 38, lines: [['prod-quinoa-organic', 4]] }
  ];

  const sales = [];
  const stockMovements = [];

  // Opening receipt movements for every batch
  for (const b of batches) {
    stockMovements.push({
      movementId: `mov-open-${b.batchId}`,
      shopId: DEMO_SHOP_ID,
      productId: b.productId,
      batchId: b.batchId,
      type: 'RECEIPT',
      quantityDelta: b.receivedQty,
      occurredAt: `${b.receivedAt}T08:00:00+05:30`,
      reason: `Opening demo batch receipt (${b.lotCode})`,
      referenceId: b.batchId
    });
  }

  for (const spec of saleSpecs) {
    const soldAt = saleIso(spec.daysAgo);
    let totalPaise = 0;
    const lines = spec.lines.map(([productId, quantity], index) => {
      const unitSellingPricePaise = productPriceMap.get(productId) || 0;
      const lineTotal = Math.round(unitSellingPricePaise * quantity);
      totalPaise += lineTotal;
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

    sales.push({
      saleId: spec.id,
      shopId: DEMO_SHOP_ID,
      soldAt,
      totalPaise,
      status: 'COMPLETED',
      source: 'DEMO',
      notes: 'Seeded historical sale',
      lines
    });
  }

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
