import { formatCurrency } from '../utils/formatters.js';

/**
 * Controlled printable in-store display card rendered exclusively from verified offer facts.
 */
export function InStorePosterCard({ draft }) {
  if (!draft) return null;

  return (
    <div className="print-poster rounded-xl border-2 border-teal-800 bg-teal-50 p-6 text-center shadow-sm">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
        In-Store Neighborhood Offer
      </p>
      <h3 className="mt-2 text-xl font-extrabold text-slate-900">{draft.campaignTitle}</h3>
      <p className="mt-2 text-base font-bold text-teal-900">
        {draft.offerTerms.discountPercent > 0
          ? `Now ${formatCurrency(draft.offerTerms.offerPrice)} (Reg. ${formatCurrency(draft.offerTerms.regularPrice)} — ${draft.offerTerms.discountPercent}% OFF)`
          : `${formatCurrency(draft.offerTerms.regularPrice)} / ${draft.unit}`}
      </p>
      <p className="mt-3 text-sm text-slate-800">{draft.messageBody}</p>
      <p className="mt-3 text-xs font-bold text-slate-900">{draft.callToAction}</p>
      <p className="mt-2 text-xs text-slate-600">{draft.validityText}</p>
      <div className="mt-4 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg border border-teal-800 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
        >
          Print In-Store Poster
        </button>
      </div>
    </div>
  );
}
