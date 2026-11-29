import { useCallback, useEffect, useState } from 'react';
import { shopsenseApi } from '../services/apiClient.js';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { formatConditionType } from '../utils/formatters.js';

export function AlertsPage({ onOpenAlert, onLaunchPromotion }) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [conditionFilter, setConditionFilter] = useState('');

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await shopsenseApi.listAlerts({
        priority: priorityFilter,
        status: statusFilter,
        conditionType: conditionFilter,
        limit: 100
      });
      setAlerts(res.data.items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [priorityFilter, statusFilter, conditionFilter]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Alerts &amp; Stock Triage Queue</h2>
            <p className="text-xs text-slate-600">
              Every alert preserves its deterministic calculation basis and workflow status history.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="alerts-priority-filter" className="block text-xs font-semibold text-slate-700">
                Priority
              </label>
              <select
                id="alerts-priority-filter"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              >
                <option value="">All Priorities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div>
              <label htmlFor="alerts-condition-filter" className="block text-xs font-semibold text-slate-700">
                Condition
              </label>
              <select
                id="alerts-condition-filter"
                value={conditionFilter}
                onChange={(e) => setConditionFilter(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              >
                <option value="">All Conditions</option>
                <option value="EXPIRED_BATCH">Expired Batch</option>
                <option value="EXPIRY_CRITICAL">Critical Expiry</option>
                <option value="APPROACHING_EXPIRY">Approaching Expiry</option>
                <option value="LOW_STOCK">Low Stock</option>
                <option value="STOCKOUT_RISK">Stockout Risk</option>
                <option value="POTENTIAL_DEAD_STOCK">Potential Dead Stock</option>
                <option value="SLOW_MOVING">Slow-Moving</option>
                <option value="EXCESS_STOCK">Excess Stock</option>
              </select>
            </div>
            <div>
              <label htmlFor="alerts-status-filter" className="block text-xs font-semibold text-slate-700">
                Workflow Status
              </label>
              <select
                id="alerts-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              >
                <option value="ALL">All Statuses</option>
                <option value="OPEN">Open</option>
                <option value="SNOOZED">Snoozed</option>
                <option value="RESOLVED">Resolved</option>
                <option value="DISMISSED">Dismissed</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
          Loading alerts...
        </div>
      ) : alerts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
          No alerts match the selected filters.
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <article
              key={alert.alertId}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={alert.priority} />
                    <h3 className="text-sm font-bold text-slate-900">{alert.productName}</h3>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800">
                      {formatConditionType(alert.conditionType)}
                    </span>
                    <span className="rounded border border-slate-300 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {alert.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800">{alert.evidence}</p>
                  <p className="font-mono text-xs text-slate-600">{alert.calculationBasis}</p>
                  <p className="text-xs font-semibold text-teal-900">
                    Next step: {alert.recommendedActionLabel}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAlert(alert, loadAlerts)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Manage / Evidence
                  </button>
                  {alert.promoEligible && alert.conditionType !== 'EXPIRED_BATCH' && (
                    <button
                      type="button"
                      onClick={() => onLaunchPromotion(alert.productId, alert.conditionType)}
                      className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      Promote
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
