export function formatCurrency(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '—';
  }
  return `₹${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

export const CONDITION_LABELS = {
  EXPIRED_BATCH: 'Expired Batch',
  EXPIRING_TODAY: 'Expiring Today',
  EXPIRY_CRITICAL: 'Critical Expiry',
  APPROACHING_EXPIRY: 'Approaching Expiry',
  LOW_STOCK: 'Low Stock',
  STOCKOUT_RISK: 'Stockout Risk',
  POTENTIAL_DEAD_STOCK: 'Potential Dead Stock',
  SLOW_MOVING: 'Slow-Moving',
  EXCESS_STOCK: 'Excess Stock'
};

export function formatConditionType(type) {
  return CONDITION_LABELS[type] || type;
}

export function buildWhatsAppShareUrl(promo) {
  const parts = [
    promo.campaignTitle,
    '',
    promo.messageBody,
    '',
    promo.callToAction,
    promo.validityText ? `(${promo.validityText})` : ''
  ].filter((line) => line !== undefined && line !== null);

  return `https://wa.me/?text=${encodeURIComponent(parts.join('\n').trim())}`;
}

export function buildCopyText(promo) {
  return [
    promo.campaignTitle,
    '',
    promo.messageBody,
    '',
    promo.callToAction,
    promo.validityText ? promo.validityText : ''
  ]
    .filter(Boolean)
    .join('\n');
}
