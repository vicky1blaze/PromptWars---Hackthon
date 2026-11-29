import { buildWhatsAppShareUrl, formatCurrency, formatDateTime } from '../utils/formatters.js';

/**
 * Displays saved promotion drafts and merchant-approved campaigns with quick copy/share actions.
 */
export function PromotionHistoryList({ history, error, onCopy }) {
  return (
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
                {formatCurrency(item.offerTerms?.offerPrice)} (
                {item.offerTerms?.discountPercent || 0}% off)
              </p>
              <p className="text-slate-800">{item.messageBody}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-slate-600">Saved {formatDateTime(item.updatedAt)}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onCopy(item)}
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
  );
}
