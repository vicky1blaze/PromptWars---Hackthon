import { buildWhatsAppShareUrl } from '../utils/formatters.js';
import { InStorePosterCard } from './InStorePosterCard.jsx';

/**
 * Merchant review, editing, explicit approval, and hyperlocal sharing panel.
 */
export function PromoReviewPanel({
  draft,
  onChangeDraft,
  onSave,
  saving,
  saveFeedback,
  copyFeedback,
  onCopy,
  showPoster,
  onTogglePoster
}) {
  return (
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
                onChange={(e) => onChangeDraft({ ...draft, campaignTitle: e.target.value })}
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
                onChange={(e) => onChangeDraft({ ...draft, strategyLabel: e.target.value })}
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
              onChange={(e) => onChangeDraft({ ...draft, messageBody: e.target.value })}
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
                onChange={(e) => onChangeDraft({ ...draft, callToAction: e.target.value })}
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
                onChange={(e) => onChangeDraft({ ...draft, validityText: e.target.value })}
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

          <div aria-live="polite" className="space-y-2">
            {saveFeedback && (
              <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-900">
                {saveFeedback}
              </p>
            )}
            {copyFeedback && (
              <p className="rounded-lg border border-sky-300 bg-sky-50 p-2.5 text-xs font-semibold text-sky-900">
                {copyFeedback}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave('APPROVED')}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              Approve &amp; Save
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave('DRAFT')}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => onCopy(draft)}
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
              onClick={onTogglePoster}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              {showPoster ? 'Hide In-Store Poster' : 'Preview In-Store Display'}
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Note: WhatsApp sharing opens your WhatsApp client with prefilled text so you choose
            the recipients; ShopSense does not send automated bulk messages.
          </p>

          {showPoster && <InStorePosterCard draft={draft} />}
        </div>
      )}
    </section>
  );
}
