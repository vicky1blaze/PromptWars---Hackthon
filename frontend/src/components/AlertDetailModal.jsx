import { useState } from 'react';
import { ModalDialog } from './ModalDialog.jsx';
import { PriorityBadge } from './PriorityBadge.jsx';
import { formatConditionType, formatDateTime } from '../utils/formatters.js';

export function AlertDetailModal({
  alert,
  isOpen,
  onClose,
  onUpdateStatus,
  onLaunchPromotion,
  onInspectProduct
}) {
  const [statusNote, setStatusNote] = useState(alert?.statusNote || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!alert) return null;

  async function handleStatusChange(nextStatus) {
    setSaving(true);
    setError('');
    try {
      await onUpdateStatus(alert.alertId, { status: nextStatus, statusNote });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const isExpired = alert.conditionType === 'EXPIRED_BATCH';

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title={`Alert Details: ${alert.productName}`}>
      <div className="space-y-4 text-sm text-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <PriorityBadge priority={alert.priority} />
          <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
            {formatConditionType(alert.conditionType)}
          </span>
          <span className="rounded-md border border-slate-300 px-2.5 py-0.5 text-xs font-medium text-slate-700">
            Workflow Status: {alert.status}
          </span>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Detected Condition
            </p>
            <p className="mt-0.5 font-semibold text-slate-900">{alert.title}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Verified Inventory Evidence
            </p>
            <p className="mt-0.5 text-slate-800">{alert.evidence}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Deterministic Calculation Basis
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-800">{alert.calculationBasis}</p>
          </div>
          {alert.dataLimitations && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              <strong>Data Scope / Note:</strong> {alert.dataLimitations}
            </div>
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Recommended Action
            </p>
            <p className="mt-0.5 font-medium text-teal-900">{alert.recommendedActionLabel}</p>
          </div>
        </div>

        {isExpired && (
          <div
            role="note"
            className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900"
          >
            Safety Rule: Expired batches are excluded from sellable stock and cannot be promoted or
            discounted. Quarantine or record expired disposal in the Inventory &amp; Batches view.
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {alert.promoEligible && !isExpired && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLaunchPromotion(alert.productId, alert.conditionType);
              }}
              className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Generate Multilingual Promotion
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onInspectProduct(alert.productId);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Inspect Product &amp; Batches
          </button>
        </div>

        <div className="border-t border-slate-200 pt-4">
          <label htmlFor="alert-status-note" className="block text-xs font-semibold text-slate-700">
            Merchant Workflow Note (optional)
          </label>
          <input
            id="alert-status-note"
            type="text"
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            maxLength={240}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />

          {error && (
            <p role="alert" className="mt-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600">Update workflow status:</span>
            {['OPEN', 'SNOOZED', 'RESOLVED', 'DISMISSED'].map((st) => (
              <button
                key={st}
                type="button"
                disabled={saving}
                onClick={() => handleStatusChange(st)}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                  alert.status === st
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Last evaluated: {formatDateTime(alert.updatedAt)}
          </p>
        </div>
      </div>
    </ModalDialog>
  );
}
