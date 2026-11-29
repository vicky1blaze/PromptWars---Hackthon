import { diffLocalDays } from '../utils/dateUtils.js';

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
 * Evaluates batch-level expiry conditions (expired + approaching expiry) and earliest sellable expiry.
 */
export function evaluateExpiryConditions({
  product,
  expiredBatches,
  sellableBatches,
  shop,
  shopLocalToday
}) {
  const conditions = [];
  const warnings = [];
  let earliestSellableExpiry = null;

  if (!product.expiryTracked) {
    return { conditions, warnings, earliestSellableExpiry };
  }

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
      warnings.push(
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

  return { conditions, warnings, earliestSellableExpiry };
}

/**
 * Evaluates low-stock threshold and lead-time stockout risk conditions.
 */
export function evaluateStockRiskConditions({
  product,
  sellableStock,
  effectiveMinStock,
  effectiveLeadDays,
  velocity,
  coverageDays,
  shop,
  shopLocalToday
}) {
  const conditions = [];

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

  return conditions;
}

/**
 * Evaluates potential dead stock, slow-moving stock, and excess inventory coverage.
 */
export function evaluateMovementAndExcessConditions({
  product,
  sellableStock,
  effectiveMinStock,
  effectiveTargetCoverage,
  velocity,
  coverageDays,
  shop
}) {
  const conditions = [];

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

  return conditions;
}
