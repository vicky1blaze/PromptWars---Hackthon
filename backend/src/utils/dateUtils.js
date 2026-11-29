const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates that a string is a real calendar date in YYYY-MM-DD format.
 */
export function isValidLocalDateString(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Returns the current YYYY-MM-DD calendar date in the shop's configured timezone.
 */
export function getShopLocalDate(timeZone = 'Asia/Kolkata', now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  }
}

/**
 * Computes exact calendar day difference: targetDate - baseDate.
 * Positive means targetDate is in the future; 0 means same shop-local day; negative means past.
 */
export function diffLocalDays(targetDateStr, baseDateStr) {
  if (!isValidLocalDateString(targetDateStr) || !isValidLocalDateString(baseDateStr)) {
    throw new Error('Invalid YYYY-MM-DD date string passed to diffLocalDays.');
  }
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const [by, bm, bd] = baseDateStr.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const baseMs = Date.UTC(by, bm - 1, bd);
  return Math.round((targetMs - baseMs) / 86400000);
}

/**
 * Adds a signed integer number of calendar days to a YYYY-MM-DD date string.
 */
export function addDaysToLocalDate(baseDateStr, days) {
  if (!isValidLocalDateString(baseDateStr)) {
    throw new Error('Invalid YYYY-MM-DD date string passed to addDaysToLocalDate.');
  }
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  const sy = shifted.getUTCFullYear();
  const sm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const sd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${sy}-${sm}-${sd}`;
}

/**
 * Converts a timestamp (ISO string or Date) into a shop-local YYYY-MM-DD string.
 */
export function timestampToShopLocalDate(timestampIso, timeZone = 'Asia/Kolkata') {
  const date = new Date(timestampIso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return getShopLocalDate(timeZone, date);
}
