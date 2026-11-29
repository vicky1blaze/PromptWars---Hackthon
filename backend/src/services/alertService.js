import { PRIORITY_RANK } from './intelligenceService.js';

export const ALLOWED_ALERT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED', 'SNOOZED'];

/**
 * Generates deterministic alert key so recalculations reconcile existing alerts
 * without creating duplicate alert records.
 */
export function buildAlertId(productId, conditionType, batchId = null) {
  return batchId ? `alert-${productId}-${conditionType}-${batchId}` : `alert-${productId}-${conditionType}`;
}

/**
 * Reconciles freshly evaluated product conditions against existing alert records,
 * preserving merchant workflow states (RESOLVED, DISMISSED, SNOOZED) unless auto-cleared.
 */
export function reconcileAlerts({ existingAlerts, productInsights, nowIso = new Date().toISOString() }) {
  const existingById = new Map(existingAlerts.map((a) => [a.alertId, a]));
  const nextAlerts = [];

  for (const { product, insight } of productInsights) {
    for (const cond of insight.conditions) {
      const alertId = buildAlertId(product.productId, cond.conditionType, cond.batchId);
      const prev = existingById.get(alertId);

      // Preserve workflow status while keeping underlying condition facts fresh
      let status = prev ? prev.status : 'OPEN';
      if (prev?.status === 'RESOLVED') {
        // Condition still exists right now; keep RESOLVED only if merchant resolved this exact cycle,
        // or reopen if updated? SRS 6.7: "Resolved/dismissed/snoozed status is an alert workflow state;
        // it must not falsify the underlying inventory condition." So we preserve workflow status!
        status = prev.status;
      }

      nextAlerts.push({
        alertId,
        shopId: product.shopId,
        productId: product.productId,
        productName: product.name,
        category: product.category,
        unit: product.unit,
        batchId: cond.batchId || null,
        lotCode: cond.lotCode || null,
        conditionType: cond.conditionType,
        priority: cond.priority,
        title: cond.title,
        evidence: cond.evidence,
        calculationBasis: cond.calculationBasis,
        dataLimitations: cond.dataLimitations,
        recommendedAction: cond.recommendedAction,
        recommendedActionLabel: cond.recommendedActionLabel,
        promoEligible: insight.promoEligible && cond.conditionType !== 'EXPIRED_BATCH',
        status,
        statusNote: prev?.statusNote || '',
        createdAt: prev?.createdAt || nowIso,
        updatedAt: nowIso
      });
    }
  }

  nextAlerts.sort((a, b) => {
    const pDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
    if (pDiff !== 0) return pDiff;
    return a.productName.localeCompare(b.productName);
  });

  return nextAlerts;
}
