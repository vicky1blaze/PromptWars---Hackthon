/**
 * Converts a decimal currency amount (e.g. 45.50) to integer minor units (4550 paise).
 */
export function toMinorUnits(amount) {
  if (amount === null || amount === undefined) return null;
  return Math.round(Number(amount) * 100);
}

/**
 * Converts integer minor units (paise) back to a 2-decimal currency number.
 */
export function fromMinorUnits(minorUnits) {
  if (minorUnits === null || minorUnits === undefined) return null;
  return Number((minorUnits / 100).toFixed(2));
}

/**
 * Computes discounted price in integer minor units using deterministic rounding.
 */
export function calculateOfferPricePaise(sellingPricePaise, discountPercent = 0) {
  const factor = 10000 - Math.round(discountPercent * 100);
  return Math.round((sellingPricePaise * factor) / 10000);
}
