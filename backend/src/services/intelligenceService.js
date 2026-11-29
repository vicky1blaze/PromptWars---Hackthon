import {
  addDaysToLocalDate,
  diffLocalDays,
  getShopLocalDate,
  timestampToShopLocalDate
} from '../utils/dateUtils.js';
import { calculateOfferPricePaise, fromMinorUnits } from '../utils/moneyUtils.js';
import { isBatchExpired, isBatchSellable, sortBatchesFefo } from './fefoService.js';

export const PRIORITY_RANK = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1
};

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
 * Classifies a single batch's expiry state against the shop-local calendar date.
 */
export function classifyBatchExpiry(batch, product, shop, shopLocalToday) {
  if (!product.expiryTracked) {
    return { status: 'NOT_TRACKED', daysUntilExpiry: null, priority: null };
  }
  if (!batch.expiryDate) {
    return { status: 'MISSING_EXPIRY', daysUntilExpiry: null, priority: 'LOW' };
  }

  const daysUntilExpiry = diffLocalDays(batch.expiryDate, shopLocalToday);
  if (daysUntilExpiry < 0) {
    return { status: 'EXPIRED', daysUntilExpiry, priority: 'CRITICAL' };
  }
  if (daysUntilExpiry === 0) {
    return { status: 'EXPIRING_TODAY', daysUntilExpiry: 0, priority: 'CRITICAL' };
  }
  if (daysUntilExpiry <= shop.expiryCriticalDays) {
    return { status: 'EXPIRY_CRITICAL', daysUntilExpiry, priority: 'CRITICAL' };
  }
  if (daysUntilExpiry <= shop.expiryWarningDays) {
    const midWindow = Math.ceil((shop.expiryCriticalDays + shop.expiryWarningDays) / 2);
    return {
      status: 'APPROACHING_EXPIRY',
      daysUntilExpiry,
      priority: daysUntilExpiry <= midWindow ? 'HIGH' : 'MEDIUM'
    };
  }
  return { status: 'OK', daysUntilExpiry, priority: null };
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
    if (regularPricePaise > 0) {
      effectiveDiscountPercent = Number(
        (((regularPricePaise - offerPricePaise) / regularPricePaise) * 100).toFixed(2)
      );
    } else {
      effectiveDiscountPercent = 0;
    }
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
  const effectiveMinStock =
    product.minimumStock !== null && product.minimumStock !== undefined
      ? product.minimumStock
      : shop.defaultMinimumStock;
  const effectiveLeadDays =
    product.replenishmentLeadDays !== null && product.replenishmentLeadDays !== undefined
      ? product.replenishmentLeadDays
      : shop.replenishmentLeadDays;
  const effectiveTargetCoverage =
    product.targetCoverageDays !== null && product.targetCoverageDays !== undefined
      ? product.targetCoverageDays
      : shop.excessCoverageDays;

  // Determine applicable unit cost from FEFO sellable batch or product reference
  const primaryBatchCostPaise =
    sellableBatches.find((b) => b.unitCostPaise !== null && b.unitCostPaise !== undefined)
      ?.unitCostPaise ?? product.purchaseCostRefPaise;
  const grossUnitMarginPaise =
    primaryBatchCostPaise !== null && primaryBatchCostPaise !== undefined
      ? product.sellingPricePaise - primaryBatchCostPaise
      : null;

  const conditions = [];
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

  // 1. Batch-level Expiry Evaluation
  let earliestSellableExpiry = null;
  if (product.expiryTracked) {
    for (const batch of expiredBatches) {
      const classification = classifyBatchExpiry(batch, product, shop, shopLocalToday);
      conditions.push({
        conditionType: 'EXPIRED_BATCH',
        batchId: batch.batchId,
        lotCode: batch.lotCode,
        priority: 'CRITICAL',
        title: `Expired batch (${batch.lotCode || batch.batchId})`,
        evidence: `${batch.remainingQty} ${product.unit} expired ${Math.abs(classification.daysUntilExpiry)} day(s) ago on ${batch.expiryDate} (shop-local date ${shopLocalToday}).`,
        calculationBasis: `Expiry ${batch.expiryDate} < shop-local today ${shopLocalToday}. Excluded from sellable stock and promotions.`,
        dataLimitations: null,
        recommendedAction: 'QUARANTINE_OR_DISPOSE',
        recommendedActionLabel: 'Quarantine & record expired disposal'
      });
    }

    for (const batch of sellableBatches) {
      const classification = classifyBatchExpiry(batch, product, shop, shopLocalToday);
      if (classification.status === 'MISSING_EXPIRY') {
        dataQualityWarnings.push(
          `Batch ${batch.lotCode || batch.batchId} is missing an expiry date on an expiry-tracked product.`
        );
        continue;
      }
      if (!earliestSellableExpiry && batch.expiryDate) {
        earliestSellableExpiry = {
          batchId: batch.batchId,
          lotCode: batch.lotCode,
          expiryDate: batch.expiryDate,
          daysUntilExpiry: classification.daysUntilExpiry,
          remainingQty: batch.remainingQty,
          status: classification.status
        };
      }
      if (
        classification.status === 'EXPIRING_TODAY' ||
        classification.status === 'EXPIRY_CRITICAL' ||
        classification.status === 'APPROACHING_EXPIRY'
      ) {
        const isToday = classification.status === 'EXPIRING_TODAY';
        const isCritical = classification.priority === 'CRITICAL';
        conditions.push({
          conditionType: isCritical ? 'EXPIRY_CRITICAL' : 'APPROACHING_EXPIRY',
          batchId: batch.batchId,
          lotCode: batch.lotCode,
          priority: classification.priority,
          title: isToday
            ? `Expiring today (${batch.lotCode || batch.batchId})`
            : `Approaching expiry in ${classification.daysUntilExpiry} day(s)`,
          evidence: `${batch.remainingQty} ${product.unit} in batch ${batch.lotCode || batch.batchId} expires on ${batch.expiryDate}.`,
          calculationBasis: `${classification.daysUntilExpiry} calendar day(s) from ${shopLocalToday} (critical <= ${shop.expiryCriticalDays}d, warning <= ${shop.expiryWarningDays}d).`,
          dataLimitations: isToday
            ? 'Due today: still sellable until shop-local date passes.'
            : null,
          recommendedAction: 'PROMOTE_OR_ROTATE_FEFO',
          recommendedActionLabel: 'Prioritize FEFO shelf rotation & review promotion'
        });
      }
    }
  }

  // 2. Low Stock & Stockout Risk
  if (sellableStock <= effectiveMinStock) {
    const isZero = sellableStock === 0;
    conditions.push({
      conditionType: 'LOW_STOCK',
      batchId: null,
      lotCode: null,
      priority: isZero ? 'CRITICAL' : 'HIGH',
      title: isZero ? 'Out of sellable stock' : 'Low stock below minimum threshold',
      evidence: `Sellable stock is ${sellableStock} ${product.unit} (minimum threshold: ${effectiveMinStock} ${product.unit}).`,
      calculationBasis: `${sellableStock} <= configured minimum ${effectiveMinStock}.`,
      dataLimitations:
        effectiveLeadDays === null
          ? 'Replenishment lead time is unknown; stockout prediction is limited to low-stock threshold.'
          : null,
      recommendedAction: 'RESTOCK',
      recommendedActionLabel: 'Restock inventory soon'
    });
  }

  if (velocity.hasSalesHistory && velocity.avgDailySales > 0 && effectiveLeadDays !== null) {
    const stockoutThresholdDays = effectiveLeadDays + shop.safetyBufferDays;
    if (coverageDays !== null && coverageDays <= stockoutThresholdDays) {
      const imminent = coverageDays <= effectiveLeadDays;
      conditions.push({
        conditionType: 'STOCKOUT_RISK',
        batchId: null,
        lotCode: null,
        priority: imminent ? 'CRITICAL' : 'HIGH',
        title: imminent ? 'Imminent stockout risk' : 'Stockout risk within lead + safety window',
        evidence: `${sellableStock} ${product.unit} covers ~${coverageDays} days at ${velocity.avgDailySales} ${product.unit}/day (${velocity.unitsSoldInWindow} sold in ${velocity.velocityWindowDays}d).`,
        calculationBasis: `Coverage ${coverageDays}d <= replenishment lead (${effectiveLeadDays}d) + safety buffer (${shop.safetyBufferDays}d) = ${stockoutThresholdDays}d.`,
        dataLimitations: `Linear ${velocity.velocityWindowDays}-day average (${velocity.windowStartLocal} to ${shopLocalToday}); not a demand forecast.`,
        recommendedAction: 'RESTOCK',
        recommendedActionLabel: imminent ? 'Order replenishment immediately' : 'Plan replenishment order'
      });
    }
  }

  // 3. Potential Dead Stock & Slow-Moving (strictly requires prior sales history)
  if (
    velocity.hasSalesHistory &&
    sellableStock > 0 &&
    velocity.daysSinceLastSale !== null &&
    velocity.daysSinceLastSale >= shop.deadStockDays &&
    velocity.unitsSoldInWindow === 0
  ) {
    conditions.push({
      conditionType: 'POTENTIAL_DEAD_STOCK',
      batchId: null,
      lotCode: null,
      priority: 'HIGH',
      title: 'Potential dead stock',
      evidence: `${sellableStock} ${product.unit} on hand with 0 sales in the last ${shop.deadStockDays} days. Last recorded sale: ${velocity.lastSaleLocalDate} (${velocity.daysSinceLastSale} days ago).`,
      calculationBasis: `No recorded movement in ${shop.deadStockDays}-day observation window while positive stock (${sellableStock}) remains.`,
      dataLimitations: 'Heuristic indicator based on recorded sales, not proof of permanent unsellability.',
      recommendedAction: 'REVIEW_OR_PROMOTE',
      recommendedActionLabel: 'Review shelf visibility or run hyperlocal promotion'
    });
  } else if (
    velocity.hasSalesHistory &&
    sellableStock > 0 &&
    velocity.avgDailySales < shop.slowMovingDailyThreshold &&
    sellableStock > effectiveMinStock
  ) {
    conditions.push({
      conditionType: 'SLOW_MOVING',
      batchId: null,
      lotCode: null,
      priority: 'MEDIUM',
      title: 'Slow-moving inventory',
      evidence: `Selling ${velocity.avgDailySales} ${product.unit}/day (${velocity.unitsSoldInWindow} sold over ${velocity.velocityWindowDays}d), below baseline ${shop.slowMovingDailyThreshold}/day.`,
      calculationBasis: `Avg daily sales ${velocity.avgDailySales} < threshold ${shop.slowMovingDailyThreshold} over ${velocity.velocityWindowDays}d.`,
      dataLimitations: `Based on ${velocity.velocityWindowDays}-day recorded sales window.`,
      recommendedAction: 'REVIEW_OR_PROMOTE',
      recommendedActionLabel: 'Consider bundle or neighborhood promotion'
    });
  }

  // 4. Excess Inventory
  if (velocity.hasSalesHistory && coverageDays !== null && coverageDays > effectiveTargetCoverage) {
    const severeExcess = coverageDays > shop.excessCoverageDays;
    conditions.push({
      conditionType: 'EXCESS_STOCK',
      batchId: null,
      lotCode: null,
      priority: severeExcess ? 'HIGH' : 'MEDIUM',
      title: 'Excess inventory coverage',
      evidence: `${sellableStock} ${product.unit} at ${velocity.avgDailySales}/day equals ${coverageDays} days of cover (target: ${effectiveTargetCoverage} days).`,
      calculationBasis: `${sellableStock} ÷ ${velocity.avgDailySales}/day = ${coverageDays}d cover > target ${effectiveTargetCoverage}d.`,
      dataLimitations: `Calculated from ${velocity.velocityWindowDays}-day sales average.`,
      recommendedAction: 'PROMOTE_EXCESS',
      recommendedActionLabel: 'Launch neighborhood promotion to clear excess cover'
    });
  } else if (
    !velocity.hasSalesHistory &&
    product.maxStockThreshold !== null &&
    product.maxStockThreshold !== undefined &&
    sellableStock > product.maxStockThreshold
  ) {
    conditions.push({
      conditionType: 'EXCESS_STOCK',
      batchId: null,
      lotCode: null,
      priority: 'MEDIUM',
      title: 'Stock above configured maximum threshold',
      evidence: `Sellable stock ${sellableStock} ${product.unit} exceeds explicit max threshold ${product.maxStockThreshold} ${product.unit}.`,
      calculationBasis: `No sales history; compared against explicit merchant max-stock threshold (${product.maxStockThreshold}).`,
      dataLimitations: 'Sales history unavailable; evaluated via explicit max-stock threshold only.',
      recommendedAction: 'PROMOTE_EXCESS',
      recommendedActionLabel: 'Review stock or launch introductory promotion'
    });
  }

  const highest = highestPriority(conditions.map((c) => c.priority));
  const promoTriggerConditions = new Set([
    'EXPIRING_TODAY',
    'EXPIRY_CRITICAL',
    'APPROACHING_EXPIRY',
    'EXCESS_STOCK',
    'SLOW_MOVING',
    'POTENTIAL_DEAD_STOCK'
  ]);
  const hasPromoTrigger = conditions.some((c) => promoTriggerConditions.has(c.conditionType));
  const promoEligible = Boolean(product.active && sellableStock > 0);
  const promoRecommended = Boolean(promoEligible && hasPromoTrigger);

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
    earliestSellableExpiry,
    conditions,
    highestPriority: highest,
    classificationLabel,
    isFastMoving: Boolean(velocity.hasSalesHistory && velocity.avgDailySales >= 2.0),
    promoEligible,
    promoRecommended,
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
