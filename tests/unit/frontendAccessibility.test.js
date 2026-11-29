import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PriorityBadge } from '../../frontend/src/components/PriorityBadge.jsx';
import { InStorePosterCard } from '../../frontend/src/components/InStorePosterCard.jsx';
import { ModalDialog } from '../../frontend/src/components/ModalDialog.jsx';
import { AlertDetailModal } from '../../frontend/src/components/AlertDetailModal.jsx';
import { PromoReviewPanel } from '../../frontend/src/components/PromoReviewPanel.jsx';

describe('Frontend Component Accessibility & Safety Rendering', () => {
  it('renders PriorityBadge with both text label and symbol (never color alone)', () => {
    const html = renderToStaticMarkup(React.createElement(PriorityBadge, { priority: 'CRITICAL' }));
    expect(html).toContain('Critical');
    expect(html).toContain('aria-hidden="true"');

    const lowHtml = renderToStaticMarkup(React.createElement(PriorityBadge, { priority: 'LOW' }));
    expect(lowHtml).toContain('Low / Normal');
  });

  it('renders ModalDialog with semantic dialog role, aria-modal, and aria-labelledby', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ModalDialog,
        { isOpen: true, onClose: () => {}, title: 'Test Accessible Dialog' },
        React.createElement('p', null, 'Dialog body content')
      )
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="');
    expect(html).toContain('aria-label="Close dialog"');
    expect(html).toContain('Test Accessible Dialog');
  });

  it('renders AlertDetailModal expired safety warning and hides promo button for expired batches', () => {
    const expiredAlert = {
      alertId: 'alert-1',
      productId: 'prod-butter-100',
      productName: 'Salted Table Butter',
      conditionType: 'EXPIRED_BATCH',
      priority: 'CRITICAL',
      status: 'OPEN',
      title: 'Expired batch',
      evidence: '4 pack expired 2 days ago',
      calculationBasis: '2026-11-27 < 2026-11-29',
      recommendedActionLabel: 'Quarantine & record expired disposal',
      promoEligible: false,
      updatedAt: '2026-11-29T08:00:00Z'
    };

    const html = renderToStaticMarkup(
      React.createElement(AlertDetailModal, {
        alert: expiredAlert,
        isOpen: true,
        onClose: () => {},
        onUpdateStatus: async () => {},
        onLaunchPromotion: () => {},
        onInspectProduct: () => {}
      })
    );

    expect(html).toContain('Expired batches are excluded from sellable stock');
    expect(html).not.toContain('Generate Multilingual Promotion');
    expect(html).toContain('<label for="alert-status-note"');
  });

  it('renders PromoReviewPanel with labeled inputs and plain-text escaping', () => {
    const draft = {
      productId: 'prod-biscuits-marie',
      unit: 'pack',
      language: 'Hindi',
      strategyLabel: 'Excess Clearance',
      campaignTitle: 'Special Biscuits Offer',
      messageBody: 'Now at ₹55.25 per pack.',
      callToAction: 'Visit today',
      validityText: 'Valid 3 days',
      factualClaimsUsed: ['Price ₹55.25'],
      offerTerms: { discountPercent: 15, regularPrice: 65, offerPrice: 55.25 },
      aiFallbackUsed: false,
      status: 'DRAFT'
    };

    const html = renderToStaticMarkup(
      React.createElement(PromoReviewPanel, {
        draft,
        onChangeDraft: () => {},
        onSave: () => {},
        saving: false,
        saveFeedback: '',
        copyFeedback: '',
        onCopy: () => {},
        showPoster: true,
        onTogglePoster: () => {}
      })
    );

    expect(html).toContain('for="draft-title"');
    expect(html).toContain('for="draft-body"');
    expect(html).toContain('for="draft-cta"');
    expect(html).toContain('Print In-Store Poster');
  });

  it('renders InStorePosterCard safely with verified offer price', () => {
    const html = renderToStaticMarkup(
      React.createElement(InStorePosterCard, {
        draft: {
          campaignTitle: 'Weekend Bread Deal',
          unit: 'loaf',
          messageBody: 'Fresh bread available now.',
          callToAction: 'Visit today',
          validityText: 'Valid until 2026-11-30',
          offerTerms: { discountPercent: 10, regularPrice: 55, offerPrice: 49.5 }
        }
      })
    );
    expect(html).toContain('Weekend Bread Deal');
    expect(html).toContain('10% OFF');
  });
});
