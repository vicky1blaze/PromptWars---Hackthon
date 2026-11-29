import { useCallback, useEffect, useState } from 'react';
import { shopsenseApi } from '../services/apiClient.js';
import {
  buildCopyText,
  buildWhatsAppShareUrl,
  formatCurrency,
  formatDateTime
} from '../utils/formatters.js';

const QUICK_LANGUAGES = ['English', 'Hindi', 'Marathi', 'Tamil', 'Gujarati', 'Bengali'];

export function PromotionsPage({ initialSelection, onClearInitialSelection }) {
  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedProductId, setSelectedProductId] = useState('');
  const [opportunityRef, setOpportunityRef] = useState('');
  const [language, setLanguage] = useState('Hindi');
  const [tone, setTone] = useState('Warm, clear, neighborhood shopkeeper');
  const [discountPercent, setDiscountPercent] = useState('15');
  const [validityDays, setValidityDays] = useState('3');

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [draft, setDraft] = useState(null);

  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const [copyFeedback, setCopyFeedback] = useState('');
  const [showPoster, setShowPoster] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prodRes, promoRes] = await Promise.all([
        shopsenseApi.listProducts({ limit: 100 }),
        shopsenseApi.listPromotions({ limit: 30 })
      ]);
      const items = prodRes.data.items;
      setProducts(items);
      setHistory(promoRes.data.items);

      setSelectedProductId((prev) => {
        if (prev) return prev;
        const recommended = items.find((p) => p.intelligence.promoRecommended);
        const eligible = items.find((p) => p.intelligence.promoEligible);
        return (recommended || eligible)?.productId || '';
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialSelection?.productId) {
      setSelectedProductId(initialSelection.productId);
      setOpportunityRef(initialSelection.conditionType || '');
      setDraft(null);
      setGenError('');
      setSaveFeedback('');
      onClearInitialSelection();
    }
  }, [initialSelection, onClearInitialSelection]);

  const selectedProduct = products.find((p) => p.productId === selectedProductId) || null;
  const eligibleProducts = products.filter((p) => p.intelligence.promoEligible);
  const ineligibleProducts = products.filter((p) => !p.intelligence.promoEligible);

  const parsedDiscount = Number(discountPercent) || 0;
  const previewOfferPrice = selectedProduct
    ? Number((selectedProduct.sellingPrice * (1 - parsedDiscount / 100)).toFixed(2))
    : null;

  async function handleGenerate(e) {
    e.preventDefault();
    setGenerating(true);
    setGenError('');
    setSaveFeedback('');
    setCopyFeedback('');
    try {
      const res = await shopsenseApi.generatePromotion({
        productId: selectedProductId,
        opportunityRef:
          opportunityRef ||
          selectedProduct?.intelligence?.conditions?.[0]?.conditionType ||
          'MERCHANT_FEATURED',
        language,
        tone,
        discountPercent: parsedDiscount,
        validityDays: Number(validityDays) || 3
      });
      setDraft(res.data);
    } catch (err) {
      setGenError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave(status) {
    if (!draft) return;
    setSaving(true);
    setGenError('');
    setSaveFeedback('');
    try {
      const res = await shopsenseApi.savePromotion({
        promotionId: draft.promotionId,
        productId: draft.productId,
        opportunityRef: draft.opportunityRef,
        language: draft.language,
        tone: draft.tone,
        strategyLabel: draft.strategyLabel,
        campaignTitle: draft.campaignTitle,
        messageBody: draft.messageBody,
        callToAction: draft.callToAction,
        discountPercent: draft.offerTerms.discountPercent,
        validityText: draft.validityText,
        factualClaimsUsed: draft.factualClaimsUsed,
        generationSource: draft.generationSource,
        status
      });
      setDraft({
        ...draft,
        promotionId: res.data.promotionId,
        status: res.data.status,
        approvedAt: res.data.approvedAt
      });
      setSaveFeedback(
        status === 'APPROVED'
          ? 'Promotion approved and saved for your own WhatsApp or in-store sharing.'
          : 'Promotion draft saved.'
      );
      await loadData();
    } catch (err) {
      setGenError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy(promo) {
    try {
      await navigator.clipboard.writeText(buildCopyText(promo));
      setCopyFeedback('Promotional message copied to clipboard.');
    } catch {
      setCopyFeedback('Clipboard permission unavailable; select and copy the text manually.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="promo-config-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5"
        >
          <h2 id="promo-config-heading" className="text-lg font-bold text-slate-900">
            Hyperlocal Promotional Assistant
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Deterministic rules verify non-expired stock and price floors first. Gemini translates
            and frames verified facts into your chosen local language.
          </p>

          {loading ? (
            <p className="mt-4 text-sm text-slate-600">Loading eligible products...</p>
          ) : (
            <form onSubmit={handleGenerate} className="mt-4 space-y-4">
              <div>
                <label htmlFor="promo-product" className="block text-xs font-semibold text-slate-700">
                  Eligible Product *
                </label>
                <select
                  id="promo-product"
                  required
                  value={selectedProductId}
                  onChange={(e) => {
                    setSelectedProductId(e.target.value);
                    setOpportunityRef('');
                    setDraft(null);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">Select eligible product...</option>
                  {eligibleProducts.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.intelligence.promoRecommended ? '★ ' : ''}
                      {p.name} ({p.intelligence.sellableStock} {p.unit} •{' '}
                      {p.intelligence.classificationLabel})
                    </option>
                  ))}
                </select>
                {ineligibleProducts.length > 0 && (
                  <p className="mt-1 text-[11px] text-slate-600">
                    {ineligibleProducts.length} product(s) excluded (zero sellable or expired-only
                    stock).
                  </p>
                )}
              </div>

              {selectedProduct && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">
                    Verified Price: {formatCurrency(selectedProduct.sellingPrice)} /{' '}
                    {selectedProduct.unit}
                  </p>
                  <p className="text-slate-700">
                    Sellable Non-Expired Stock: {selectedProduct.intelligence.sellableStock}{' '}
                    {selectedProduct.unit}
                  </p>
                  {selectedProduct.minimumSellingPrice !== null && (
                    <p className="text-slate-700">
                      Merchant Price Floor: {formatCurrency(selectedProduct.minimumSellingPrice)}{' '}
                      (Max discount: {selectedProduct.maxDiscountPercent ?? 'Shop default'}%)
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="promo-language" className="block text-xs font-semibold text-slate-700">
                  Target Language (any language supported) *
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {QUICK_LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguage(lang)}
                      className={`rounded-md border px-2 py-1 text-xs font-medium ${
                        language === lang
                          ? 'border-teal-700 bg-teal-50 text-teal-900'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
                <input
                  id="promo-language"
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="Or type any language (e.g. Kannada, Malayalam, Punjabi)"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="promo-discount" className="block text-xs font-semibold text-slate-700">
                    Discount % (0 for non-price)
                  </label>
                  <input
                    id="promo-discount"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                  {previewOfferPrice !== null && (
                    <p className="mt-1 text-[11px] text-slate-600">
                      Calculated offer: {formatCurrency(previewOfferPrice)}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="promo-validity" className="block text-xs font-semibold text-slate-700">
                    Validity Window (Days)
                  </label>
                  <input
                    id="promo-validity"
                    type="number"
                    min="1"
                    max="30"
                    value={validityDays}
                    onChange={(e) => setValidityDays(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="promo-tone" className="block text-xs font-semibold text-slate-700">
                  Tone / Style
                </label>
                <input
                  id="promo-tone"
                  type="text"
                  maxLength={80}
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              {genError && (
                <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-900">
                  {genError}
                </div>
              )}

              <button
                type="submit"
                disabled={generating || !selectedProductId}
                className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {generating ? 'Generating Promotional Copy...' : 'Generate Promotional Copy'}
              </button>
            </form>
          )}
        </section>

        <section
          aria-labelledby="promo-review-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 id="promo-review-heading" className="text-lg font-bold text-slate-900">
                Merchant Review &amp; Approval
              </h2>
              <p className="text-xs text-slate-600">
                Edit copy, inspect verified facts, then explicitly approve before sharing.
              </p>
            </div>
            {draft && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  draft.status === 'APPROVED'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                {draft.status}
              </span>
            )}
          </div>

          {!draft ? (
            <div className="py-12 text-center text-sm text-slate-600">
              Choose an eligible product and language, then click{' '}
              <strong>Generate Promotional Copy</strong> to review a draft here.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {draft.aiFallbackUsed ? (
                <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <strong>Template Fallback (Deterministic — Not AI-Generated):</strong>{' '}
                  {draft.aiNotice}
                </div>
              ) : (
                <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-900">
                  <strong>Generated via Gemini AI</strong> using server-verified product facts in{' '}
                  <strong>{draft.language}</strong>. Review before approving.
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="draft-title" className="block text-xs font-semibold text-slate-700">
                    Campaign Title
                  </label>
                  <input
                    id="draft-title"
                    type="text"
                    value={draft.campaignTitle}
                    onChange={(e) => setDraft({ ...draft, campaignTitle: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="draft-strategy" className="block text-xs font-semibold text-slate-700">
                    Strategy Label
                  </label>
                  <input
                    id="draft-strategy"
                    type="text"
                    value={draft.strategyLabel}
                    onChange={(e) => setDraft({ ...draft, strategyLabel: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="draft-body" className="block text-xs font-semibold text-slate-700">
                  Promotional Message Body
                </label>
                <textarea
                  id="draft-body"
                  rows={4}
                  value={draft.messageBody}
                  onChange={(e) => setDraft({ ...draft, messageBody: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="draft-cta" className="block text-xs font-semibold text-slate-700">
                    Call to Action
                  </label>
                  <input
                    id="draft-cta"
                    type="text"
                    value={draft.callToAction}
                    onChange={(e) => setDraft({ ...draft, callToAction: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="draft-validity" className="block text-xs font-semibold text-slate-700">
                    Validity Text
                  </label>
                  <input
                    id="draft-validity"
                    type="text"
                    value={draft.validityText}
                    onChange={(e) => setDraft({ ...draft, validityText: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <p className="font-semibold text-slate-800">Verified Factual Claims Used:</p>
                <ul className="list-disc pl-5 text-slate-700">
                  {draft.factualClaimsUsed.map((claim, idx) => (
                    <li key={idx}>{claim}</li>
                  ))}
                </ul>
                {draft.marginNote && <p className="pt-1 text-slate-600">{draft.marginNote}</p>}
              </div>

              {saveFeedback && (
                <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-900">
                  {saveFeedback}
                </p>
              )}
              {copyFeedback && (
                <p role="status" className="rounded-lg border border-sky-300 bg-sky-50 p-2.5 text-xs font-semibold text-sky-900">
                  {copyFeedback}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('APPROVED')}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  Approve &amp; Save
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('DRAFT')}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(draft)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Copy Text
                </button>
                <a
                  href={buildWhatsAppShareUrl(draft)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border border-emerald-700 bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Open WhatsApp Share
                </a>
                <button
                  type="button"
                  onClick={() => setShowPoster((prev) => !prev)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  {showPoster ? 'Hide In-Store Poster' : 'Preview In-Store Display'}
                </button>
              </div>
              <p className="text-[11px] text-slate-600">
                Note: WhatsApp sharing opens your WhatsApp client with prefilled text so you choose
                the recipients; ShopSense does not send automated bulk messages.
              </p>

              {showPoster && (
                <div className="rounded-xl border-2 border-teal-800 bg-teal-50 p-6 text-center shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
                    In-Store Neighborhood Offer
                  </p>
                  <h3 className="mt-2 text-xl font-extrabold text-slate-900">
                    {draft.campaignTitle}
                  </h3>
                  <p className="mt-2 text-base font-bold text-teal-900">
                    {draft.offerTerms.discountPercent > 0
                      ? `Now ${formatCurrency(draft.offerTerms.offerPrice)} (Reg. ${formatCurrency(draft.offerTerms.regularPrice)} — ${draft.offerTerms.discountPercent}% OFF)`
                      : `${formatCurrency(draft.offerTerms.regularPrice)} / ${draft.unit}`}
                  </p>
                  <p className="mt-3 text-sm text-slate-800">{draft.messageBody}</p>
                  <p className="mt-3 text-xs font-bold text-slate-900">{draft.callToAction}</p>
                  <p className="mt-2 text-xs text-slate-600">{draft.validityText}</p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Promotion History</h2>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">No saved promotions yet.</p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {history.map((item) => (
              <article
                key={item.promotionId}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{item.campaignTitle}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-semibold ${
                      item.status === 'APPROVED'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-amber-300 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="text-slate-700">
                  {item.language} • {item.strategyLabel} •{' '}
                  {formatCurrency(item.offerTerms?.offerPrice)} ({item.offerTerms?.discountPercent || 0}% off)
                </p>
                <p className="text-slate-800">{item.messageBody}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-slate-500">Saved {formatDateTime(item.updatedAt)}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Copy
                    </button>
                    <a
                      href={buildWhatsAppShareUrl(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
