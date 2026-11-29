import { useEffect, useState } from 'react';
import { shopsenseApi } from '../services/apiClient.js';
import { ModalDialog } from '../components/ModalDialog.jsx';

export function SettingsPage({ onDataChanged }) {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    shopsenseApi
      .getSettings()
      .then((res) => setSettings(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await shopsenseApi.updateSettings({
        shopName: settings.shopName,
        publicContactText: settings.publicContactText,
        timezone: settings.timezone,
        expiryCriticalDays: Number(settings.expiryCriticalDays),
        expiryWarningDays: Number(settings.expiryWarningDays),
        velocityWindowDays: Number(settings.velocityWindowDays),
        deadStockDays: Number(settings.deadStockDays),
        slowMovingDailyThreshold: Number(settings.slowMovingDailyThreshold),
        excessCoverageDays: Number(settings.excessCoverageDays),
        replenishmentLeadDays:
          settings.replenishmentLeadDays === '' || settings.replenishmentLeadDays === null
            ? null
            : Number(settings.replenishmentLeadDays),
        safetyBufferDays: Number(settings.safetyBufferDays),
        defaultMinimumStock: Number(settings.defaultMinimumStock),
        maxDiscountPercent: Number(settings.maxDiscountPercent)
      });
      setSettings(res.data);
      setSuccessMsg('Shop thresholds saved and all inventory alerts recalculated.');
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDemo() {
    setResetting(true);
    setError('');
    try {
      await shopsenseApi.resetDemo();
      const res = await shopsenseApi.getSettings();
      setSettings(res.data);
      setResetModalOpen(false);
      setSuccessMsg('Demo grocery dataset restored to its initial baseline.');
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setResetting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
        Loading shop settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {settings && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-lg font-bold text-slate-900">Shop Profile &amp; Triage Thresholds</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            All inventory alert windows and promotional guardrails are transparent, deterministic,
            and configurable here.
          </p>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="set-shop-name" className="block text-xs font-semibold text-slate-700">
                  Shop Name *
                </label>
                <input
                  id="set-shop-name"
                  type="text"
                  required
                  value={settings.shopName}
                  onChange={(e) => setSettings({ ...settings, shopName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-contact" className="block text-xs font-semibold text-slate-700">
                  Public Address / Hours
                </label>
                <input
                  id="set-contact"
                  type="text"
                  value={settings.publicContactText || ''}
                  onChange={(e) => setSettings({ ...settings, publicContactText: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-tz" className="block text-xs font-semibold text-slate-700">
                  Shop Local Timezone (IANA) *
                </label>
                <input
                  id="set-tz"
                  type="text"
                  required
                  value={settings.timezone}
                  onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="set-exp-crit" className="block text-xs font-semibold text-slate-700">
                  Critical Expiry Window (days)
                </label>
                <input
                  id="set-exp-crit"
                  type="number"
                  min="0"
                  max="30"
                  value={settings.expiryCriticalDays}
                  onChange={(e) => setSettings({ ...settings, expiryCriticalDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-exp-warn" className="block text-xs font-semibold text-slate-700">
                  Warning Expiry Window (days)
                </label>
                <input
                  id="set-exp-warn"
                  type="number"
                  min="1"
                  max="90"
                  value={settings.expiryWarningDays}
                  onChange={(e) => setSettings({ ...settings, expiryWarningDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-vel-win" className="block text-xs font-semibold text-slate-700">
                  Sales Velocity Window (days)
                </label>
                <input
                  id="set-vel-win"
                  type="number"
                  min="1"
                  max="90"
                  value={settings.velocityWindowDays}
                  onChange={(e) => setSettings({ ...settings, velocityWindowDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-dead-days" className="block text-xs font-semibold text-slate-700">
                  Dead-Stock Observation (days)
                </label>
                <input
                  id="set-dead-days"
                  type="number"
                  min="7"
                  max="365"
                  value={settings.deadStockDays}
                  onChange={(e) => setSettings({ ...settings, deadStockDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-slow" className="block text-xs font-semibold text-slate-700">
                  Slow-Moving Min Velocity (/day)
                </label>
                <input
                  id="set-slow"
                  type="number"
                  step="0.05"
                  min="0.05"
                  value={settings.slowMovingDailyThreshold}
                  onChange={(e) =>
                    setSettings({ ...settings, slowMovingDailyThreshold: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-excess" className="block text-xs font-semibold text-slate-700">
                  Default Excess Coverage (days)
                </label>
                <input
                  id="set-excess"
                  type="number"
                  min="3"
                  max="365"
                  value={settings.excessCoverageDays}
                  onChange={(e) => setSettings({ ...settings, excessCoverageDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-lead" className="block text-xs font-semibold text-slate-700">
                  Replenishment Lead Time (days)
                </label>
                <input
                  id="set-lead"
                  type="number"
                  min="0"
                  max="60"
                  value={settings.replenishmentLeadDays ?? ''}
                  onChange={(e) =>
                    setSettings({ ...settings, replenishmentLeadDays: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-buffer" className="block text-xs font-semibold text-slate-700">
                  Safety Buffer (days)
                </label>
                <input
                  id="set-buffer"
                  type="number"
                  min="0"
                  max="30"
                  value={settings.safetyBufferDays}
                  onChange={(e) => setSettings({ ...settings, safetyBufferDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-max-disc" className="block text-xs font-semibold text-slate-700">
                  Max Allowed Discount (%)
                </label>
                <input
                  id="set-max-disc"
                  type="number"
                  min="0"
                  max="100"
                  value={settings.maxDiscountPercent}
                  onChange={(e) => setSettings({ ...settings, maxDiscountPercent: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs font-semibold text-red-700">
                {error}
              </p>
            )}
            {successMsg && (
              <p role="status" className="text-xs font-semibold text-emerald-800">
                {successMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Thresholds & Recalculate'}
              </button>

              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-900 hover:bg-red-100"
              >
                Reset Demo Dataset
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-sm text-slate-800">
        <h2 className="text-base font-bold text-slate-900">
          How Stock Priority &amp; Core Metrics Are Determined
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
          <li>
            <strong>Average Daily Sales:</strong> Units sold in the configured observation window ÷
            number of calendar days. Products with zero sales history display{' '}
            <em>Insufficient history</em> and are never assigned fabricated velocity or dead-stock
            status.
          </li>
          <li>
            <strong>Stock Coverage (Days):</strong> Current non-expired sellable stock ÷ average
            daily sales (or <em>No sales basis</em> when velocity is zero/unavailable).
          </li>
          <li>
            <strong>Batch-Level Expiry &amp; FEFO:</strong> Evaluated in the shop-local calendar
            date. Items due today remain sellable today; expired batches are quarantined from
            sellable stock, excluded from FEFO sales allocation, and blocked from promotions.
          </li>
          <li>
            <strong>Stockout Risk vs Low Stock:</strong> Stockout risk triggers when coverage ≤
            replenishment lead time + safety buffer; low stock triggers when sellable stock ≤
            product minimum stock.
          </li>
          <li>
            <strong>Potential Dead Stock &amp; Excess:</strong> Dead stock is a heuristic for
            positive stock with prior sales history but zero sales in the dead-stock window. Excess
            triggers when coverage exceeds target coverage days.
          </li>
          <li>
            <strong>Role of Gemini AI:</strong> Deterministic backend logic computes all stock
            metrics, eligibility, and price floors. Gemini only generates natural multilingual copy
            from verified facts, and requires explicit merchant approval before saving/sharing.
          </li>
        </ul>
      </section>

      <ModalDialog
        isOpen={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Confirm Demo Dataset Reset"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-slate-700">
          This will restore the preloaded 18-product neighborhood grocery store dataset, batches,
          historical sales, and baseline settings. Any custom products or sales added in this demo
          session will be replaced.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setResetModalOpen(false)}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={handleResetDemo}
            className="rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
          >
            {resetting ? 'Resetting...' : 'Confirm Reset'}
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
