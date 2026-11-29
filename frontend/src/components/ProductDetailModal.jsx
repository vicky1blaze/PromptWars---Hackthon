import { ModalDialog } from './ModalDialog.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { BatchForms } from './BatchForms.jsx';
import { formatConditionType, formatCurrency, formatDateTime } from '../utils/formatters.js';

/**
 * Displays batch-level FEFO inventory, expiry status, batch/adjustment forms,
 * and recent movement history for a selected product.
 */
export function ProductDetailModal({
  isOpen,
  onClose,
  detailData,
  loading,
  error,
  shopLocalToday,
  onReceiveBatch,
  onRecordAdjustment,
  onLaunchPromotion
}) {
  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      title={detailData ? `Product & Batches: ${detailData.product.name}` : 'Product Details'}
      maxWidthClass="max-w-3xl"
    >
      {loading ? (
        <p className="text-sm text-slate-700">Loading product batches...</p>
      ) : error ? (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {error}
        </p>
      ) : detailData ? (
        <div className="space-y-5 text-sm">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={detailData.product.intelligence.highestPriority} />
                <span className="font-semibold text-slate-900">
                  Sellable: {detailData.product.intelligence.sellableStock}{' '}
                  {detailData.product.unit}
                </span>
                {detailData.product.intelligence.grossUnitMargin !== null && (
                  <span className="text-xs text-slate-700">
                    • Est. Gross Unit Margin:{' '}
                    {formatCurrency(detailData.product.intelligence.grossUnitMargin)}
                  </span>
                )}
              </div>
              {detailData.product.intelligence.promoEligible && (
                <button
                  type="button"
                  onClick={() => {
                    const pid = detailData.product.productId;
                    const cond =
                      detailData.product.intelligence.conditions[0]?.conditionType ||
                      'MERCHANT_FEATURED';
                    onClose();
                    onLaunchPromotion(pid, cond);
                  }}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Create Promotion
                </button>
              )}
            </div>

            {detailData.product.intelligence.conditions.length > 0 && (
              <ul className="space-y-1.5 pt-2">
                {detailData.product.intelligence.conditions.map((c, idx) => (
                  <li
                    key={`${c.conditionType}-${idx}`}
                    className="rounded border border-slate-200 bg-white p-2.5 text-xs"
                  >
                    <span className="font-bold text-slate-900">
                      [{c.priority}] {formatConditionType(c.conditionType)}:
                    </span>{' '}
                    {c.evidence}
                  </li>
                ))}
              </ul>
            )}

            {detailData.product.intelligence.dataQualityWarnings.map((w, i) => (
              <p key={i} className="rounded bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                Note: {w}
              </p>
            ))}
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900">Inventory Batches (FEFO Order)</h3>
            {detailData.batches.length === 0 ? (
              <p className="mt-2 text-xs text-slate-600">No batches recorded yet.</p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                      <th scope="col" className="px-3 py-2">Lot</th>
                      <th scope="col" className="px-3 py-2">Received</th>
                      <th scope="col" className="px-3 py-2">Expiry</th>
                      <th scope="col" className="px-3 py-2">Remaining / Recv</th>
                      <th scope="col" className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {detailData.batches.map((b) => (
                      <tr key={b.batchId}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {b.lotCode || b.batchId}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{b.receivedAt}</td>
                        <td className="px-3 py-2 text-slate-700">{b.expiryDate || 'N/A'}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {b.remainingQty} / {b.receivedQty}
                        </td>
                        <td className="px-3 py-2">
                          {b.isExpired ? (
                            <span className="rounded bg-red-100 px-2 py-0.5 font-semibold text-red-900">
                              EXPIRED (Non-sellable)
                            </span>
                          ) : (
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
                              {b.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <BatchForms
            product={detailData.product}
            batches={detailData.batches}
            shopLocalToday={shopLocalToday}
            onReceiveBatch={onReceiveBatch}
            onRecordAdjustment={onRecordAdjustment}
          />

          {detailData.recentMovements.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Recent Stock Movements
              </h4>
              <ul className="mt-1.5 divide-y divide-slate-100 rounded border border-slate-200 text-xs">
                {detailData.recentMovements.slice(0, 6).map((m) => (
                  <li key={m.movementId} className="flex justify-between gap-2 px-3 py-1.5">
                    <span>
                      <strong>{m.type}</strong> (
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}) — {m.reason}
                    </span>
                    <span className="text-slate-600">{formatDateTime(m.occurredAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </ModalDialog>
  );
}
