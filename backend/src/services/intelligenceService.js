import {
  addDaysToLocalDate,
  diffLocalDays,
  getShopLocalDate,
  timestampToShopLocalDate
} from '../utils/dateUtils.js';
import { calculateOfferPricePaise, fromMinorUnits } from '../utils/moneyUtils.js';
import { isBatchExpired, isBatchSellable, sortBatchesFefo } from './fefoService.js';
import {
  classifyBatchExpiry,
  evaluateExpiryConditions,
  evaluateMovementAndExcessConditions,
  evaluateStockRiskConditions
} from './intelligenceRules.js';

export { classifyBatchExpiry };

export const PRIORITY_RANK = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1
};

const PROMO_TRIGGER_CONDITIONS = new Set([
  'EXPIRING_TODAY',
  'EXPIRY_CRITICAL',
  'APPROACHING_EXPIRY',
  'EXCESS_STOCK',
  'SLOW_MOVING',
  'POTENTIAL_DEAD_STOCK'
]);

/**
 * Returns the highest priority label from an array of priority strings.
 */
export function highestPriority(priorities) {
  if (!priorities || priorities.length === 0) return 'LOW';
  let best = 'LOW';
  for (const p of priorities) {
    if ((PRIORITY_RANK[p] || 0) > (PRIORITY_RANK[best] || 0)) {
      best = p;
    }
  }
  return best;
}

/**
 * Pure deterministic calculation of average daily sales over the observation window.
 * Returns null when the product has zero historical sales records (never fabricates velocity).
 */
export function calculateSalesVelocity({
  productId,
  sales,
  timeZone,
  shopLocalToday,
  velocityWindowDays
}) {
  const windowStartLocal = addDaysToLocalDate(shopLocalToday, -(velocityWindowDays - 1));
  let totalHistoricalQty = 0;
  let totalHistoricalSalesCount = 0;
  let unitsSoldInWindow = 0;
  let lastSaleAt = null;

  for (const sale of sales) {
    if (sale.status === 'VOIDED') continue;
    const saleLocalDate = timestampToShopLocalDate(sale.soldAt, timeZone);
    for (const line of sale.lines || []) {
      if (line.productId !== productId) continue;
      const qty = Number(line.quantity) || 0;
      totalHistoricalQty += qty;
      totalHistoricalSalesCount += 1;

      if (!lastSaleAt || sale.soldAt > lastSaleAt) {
        lastSaleAt = sale.soldAt;
      }

      if (saleLocalDate && saleLocalDate >= windowStartLocal && saleLocalDate <= shopLocalToday) {
        unitsSoldInWindow += qty;
      }
    }
  }

  const hasSalesHistory = totalHistoricalSalesCount > 0;
  const avgDailySales = hasSalesHistory
    ? Number((unitsSoldInWindow / velocityWindowDays).toFixed(3))
    : null;
  const lastSaleLocalDate = lastSaleAt ? timestampToShopLocalDate(lastSaleAt, timeZone) : null;
  const daysSinceLastSale = lastSaleLocalDate
    ? diffLocalDays(shopLocalToday, lastSaleLocalDate)
    : null;

  return {
    hasSalesHistory,
    totalHistoricalSalesCount,
    totalHistoricalQty: Number(totalHistoricalQty.toFixed(3)),
    unitsSoldInWindow: Number(unitsSoldInWindow.toFixed(3)),
    velocityWindowDays,
    windowStartLocal,
    avgDailySales,
    lastSaleAt,
    lastSaleLocalDate,
    daysSinceLastSale
  };
}

/**
 * Pure deterministic calculation of stock coverage in days.
 * Returns null ("No sales basis") when sales velocity is zero or unavailable.
 */
export function calculateDaysOfCover(sellableStock, avgDailySales) {
  if (avgDailySales === null || avgDailySales === undefined || avgDailySales <= 0) {
    return null;
  }
  return Number((sellableStock / avgDailySales).toFixed(2));
}

/**
 * Validates promotional pricing constraints server-side using integer minor units.
 */
export function validatePromotionOffer({ product, shop, discountPercent = 0, customOfferPrice = null }) {
  const regularPricePaise = product.sellingPricePaise;
  const maxDiscount =
    product.maxDiscountPercent !== null && product.maxDiscountPercent !== undefined
      ? product.maxDiscountPercent
      : shop.maxDiscountPercent;

  let offerPricePaise;
  let effectiveDiscountPercent;

  if (customOfferPrice !== null && customOfferPrice !== undefined) {
    offerPricePaise = Math.round(customOfferPrice * 100);
    effectiveDiscountPercent =
      regularPricePaise > 0
        ? Number((((regularPricePaise - offerPricePaise) / regularPricePaise) * 100).toFixed(2))
        : 0;
  } else {
    effectiveDiscountPercent = Number(discountPercent);
    offerPricePaise = calculateOfferPricePaise(regularPricePaise, effectiveDiscountPercent);
  }

  if (effectiveDiscountPercent < 0 || effectiveDiscountPercent > 100) {
    return {
      valid: false,
      reason: 'Discount percentage must be between 0% and 100%.',
      offerPricePaise,
      effectiveDiscountPercent
    };
  }

  if (effectiveDiscountPercent > maxDiscount) {
    return {
      valid: false,
      reason: `Discount of ${effectiveDiscountPercent}% exceeds the configured maximum discount of ${maxDiscount}%.`,
      offerPricePaise,
      effectiveDiscountPercent
    };
  }

  if (
    product.minimumSellingPricePaise !== null &&
    product.minimumSellingPricePaise !== undefined &&
    offerPricePaise < product.minimumSellingPricePaise
  ) {
    return {
      valid: false,
      reason: `Offer price (₹${fromMinorUnits(offerPricePaise)}) is below the merchant minimum price floor (₹${fromMinorUnits(product.minimumSellingPricePaise)}).`,
      offerPricePaise,
      effectiveDiscountPercent
    };
  }

  return {
    valid: true,
    reason: null,
    regularPricePaise,
    offerPricePaise,
    effectiveDiscountPercent
  };
}

/**
 * Evaluates a single product's full deterministic intelligence profile,
 * preserving all simultaneous conditions without hiding any.
 */
export function evaluateProductIntelligence({ product, batches, sales, shop, shopLocalToday }) {
  const productBatches = batches.filter((b) => b.productId === product.productId);
  const sellableBatches = sortBatchesFefo(
    productBatches.filter((b) => isBatchSellable(b, product, shopLocalToday))
  );
  const expiredBatches = productBatches.filter(
    (b) => b.status === 'ACTIVE' && Number(b.remainingQty) > 0 && isBatchExpired(b, product, shopLocalToday)
  );

  const sellableStock = Number(
    sellableBatches.reduce((sum, b) => sum + Number(b.remainingQty), 0).toFixed(3)
  );
  const expiredStock = Number(
    expiredBatches.reduce((sum, b) => sum + Number(b.remainingQty), 0).toFixed(3)
  );

  const velocity = calculateSalesVelocity({
    productId: product.productId,
    sales,
    timeZone: shop.timezone,
    shopLocalToday,
    velocityWindowDays: shop.velocityWindowDays
  });

  const coverageDays = calculateDaysOfCover(sellableStock, velocity.avgDailySales);
  const effectiveMinStock = product.minimumStock ?? shop.defaultMinimumStock;
  const effectiveLeadDays = product.replenishmentLeadDays ?? shop.replenishmentLeadDays;
  const effectiveTargetCoverage = product.targetCoverageDays ?? shop.excessCoverageDays;

  const primaryBatchCostPaise =
    sellableBatches.find((b) => b.unitCostPaise !== null && b.unitCostPaise !== undefined)
      ?.unitCostPaise ?? product.purchaseCostRefPaise;
  const grossUnitMarginPaise =
    primaryBatchCostPaise !== null && primaryBatchCostPaise !== undefined
      ? product.sellingPricePaise - primaryBatchCostPaise
      : null;

  const dataQualityWarnings = [];
  if (!velocity.hasSalesHistory) {
    dataQualityWarnings.push(
      'Insufficient sales history: velocity, stock coverage, and dead-stock checks are withheld rather than fabricated.'
    );
  }
  if (primaryBatchCostPaise === null || primaryBatchCostPaise === undefined) {
    dataQualityWarnings.push(
      'Purchase cost reference is missing: gross unit margin estimate is unavailable.'
    );
  }

  const expiryEval = evaluateExpiryConditions({
    product,
    expiredBatches,
    sellableBatches,
    shop,
    shopLocalToday
  });
  dataQualityWarnings.push(...expiryEval.warnings);

  const stockRiskConditions = evaluateStockRiskConditions({
    product,
    sellableStock,
    effectiveMinStock,
    effectiveLeadDays,
    velocity,
    coverageDays,
    shop,
    shopLocalToday
  });

  const movementConditions = evaluateMovementAndExcessConditions({
    product,
    sellableStock,
    effectiveMinStock,
    effectiveTargetCoverage,
    velocity,
    coverageDays,
    shop
  });

  const conditions = [...expiryEval.conditions, ...stockRiskConditions, ...movementConditions];
  const highest = highestPriority(conditions.map((c) => c.priority));
  const hasPromoTrigger = conditions.some((c) => PROMO_TRIGGER_CONDITIONS.has(c.conditionType));
  const promoEligible = Boolean(product.active && sellableStock > 0);

  let classificationLabel = 'Normal Stock';
  if (conditions.length > 0) {
    classificationLabel = conditions[0].title;
  } else if (velocity.hasSalesHistory && velocity.avgDailySales >= 2.0) {
    classificationLabel = 'Fast-Moving Healthy';
  }

  return {
    productId: product.productId,
    sellableStock,
    expiredStock,
    velocity,
    coverageDays,
    coverageDisplay: coverageDays !== null ? `${coverageDays} days` : 'No sales basis',
    grossUnitMarginPaise,
    grossUnitMargin: fromMinorUnits(grossUnitMarginPaise),
    primaryBatchCostPaise,
    earliestSellableExpiry: expiryEval.earliestSellableExpiry,
    conditions,
    highestPriority: highest,
    classificationLabel,
    isFastMoving: Boolean(velocity.hasSalesHistory && velocity.avgDailySales >= 2.0),
    promoEligible,
    promoRecommended: Boolean(promoEligible && hasPromoTrigger),
    dataQualityWarnings
  };
}

/**
 * Evaluates full shop intelligence and dashboard KPIs deterministically.
 */
export function evaluateShopIntelligence({ shop, products, batches, sales, now = new Date() }) {
  const shopLocalToday = getShopLocalDate(shop.timezone, now);
  const productInsights = [];
  const insightsByProductId = new Map();

  let totalSellableUnits = 0;
  let totalExpiredUnits = 0;
  let approachingExpiryCount = 0;
  let expiredBatchProductCount = 0;
  let lowStockRiskCount = 0;
  let deadOrSlowCount = 0;
  let excessStockCount = 0;
  let promoOpportunityCount = 0;

  for (const product of products) {
    if (!product.active) continue;
    const insight = evaluateProductIntelligence({
      product,
      batches,
      sales,
      shop,
      shopLocalToday
    });
    productInsights.push({ product, insight });
    insightsByProductId.set(product.productId, insight);

    totalSellableUnits += insight.sellableStock;
    totalExpiredUnits += insight.expiredStock;

    const types = new Set(insight.conditions.map((c) => c.conditionType));
    if (types.has('EXPIRED_BATCH')) expiredBatchProductCount += 1;
    if (types.has('EXPIRY_CRITICAL') || types.has('APPROACHING_EXPIRY')) {
      approachingExpiryCount += 1;
    }
    if (types.has('LOW_STOCK') || types.has('STOCKOUT_RISK')) lowStockRiskCount += 1;
    if (types.has('POTENTIAL_DEAD_STOCK') || types.has('SLOW_MOVING')) deadOrSlowCount += 1;
    if (types.has('EXCESS_STOCK')) excessStockCount += 1;
    if (insight.promoRecommended) promoOpportunityCount += 1;
  }

  return {
    shopLocalToday,
    productInsights,
    insightsByProductId,
    summary: {
      totalActiveProducts: productInsights.length,
      totalSellableUnits: Number(totalSellableUnits.toFixed(3)),
      totalExpiredUnits: Number(totalExpiredUnits.toFixed(3)),
      approachingExpiryCount,
      expiredBatchProductCount,
      lowStockRiskCount,
      deadOrSlowCount,
      excessStockCount,
      promoOpportunityCount
    }
  };
}
