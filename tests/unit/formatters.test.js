import { describe, expect, it } from 'vitest';
import {
  buildCopyText,
  buildWhatsAppShareUrl,
  formatConditionType,
  formatCurrency,
  formatDateTime
} from '../../frontend/src/utils/formatters.js';

describe('Frontend Formatting & Share Utilities', () => {
  it('formats INR currency amounts and handles null/invalid inputs safely', () => {
    expect(formatCurrency(65)).toBe('₹65.00');
    expect(formatCurrency(1250.5)).toBe('₹1,250.50');
    expect(formatCurrency(null)).toBe('—');
    expect(formatCurrency(undefined)).toBe('—');
  });

  it('maps inventory condition codes to human-readable merchant labels', () => {
    expect(formatConditionType('EXPIRED_BATCH')).toBe('Expired Batch');
    expect(formatConditionType('POTENTIAL_DEAD_STOCK')).toBe('Potential Dead Stock');
    expect(formatConditionType('STOCKOUT_RISK')).toBe('Stockout Risk');
  });

  it('builds valid WhatsApp share deep links and clipboard text', () => {
    const promo = {
      campaignTitle: 'Fresh Offer',
      messageBody: 'Bread at ₹50 today',
      callToAction: 'Visit store',
      validityText: 'Valid today'
    };

    const copyText = buildCopyText(promo);
    expect(copyText).toContain('Fresh Offer');
    expect(copyText).toContain('Bread at ₹50 today');
    expect(copyText).toContain('Valid today');

    const waUrl = buildWhatsAppShareUrl(promo);
    expect(waUrl.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(waUrl.split('?text=')[1])).toContain('Fresh Offer');
  });

  it('formats ISO timestamps and falls back gracefully on invalid date strings', () => {
    expect(formatDateTime('')).toBe('—');
    expect(formatDateTime('not-a-date')).toBe('not-a-date');
    expect(formatDateTime('2026-11-29T10:00:00+05:30')).toContain('2026');
  });
});
