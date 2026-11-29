import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { formatConditionType, formatCurrency } from '../utils/formatters.js';

const CHART_COLORS = ['#b91c1c', '#b45309', '#0369a1', '#047857'];

export function DashboardPage({
  dashboard,
  loading,
  error,
  onRetry,
  onRecalculate,
  recalculating,
  onOpenAlert,
  onLaunchPromotion,
  onNavigate
}) {
  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
        Loading shop inventory intelligence...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-6 text-sm text-red-900">
        <p className="font-semibold">Unable to load dashboard</p>
        <p className="mt-1">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg bg-red-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-900"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!dashboard) return null;

  const { shop, shopLocalToday, kpis, statusBreakdown, priorityAlerts, promotionOpportunities } =
    dashboard;

  const kpiCards = [
    {
      label: 'Active Products',
      value: kpis.totalActiveProducts,
      sub: `${kpis.totalSellableUnits} sellable units`,
      tone: 'text-slate-900'
    },
    {
      label: 'Critical / High Alerts',
      value: kpis.criticalHighAlertCount,
      sub: `${kpis.openAlertCount} total open alerts`,
      tone: kpis.criticalHighAlertCount > 0 ? 'text-red-800' : 'text-emerald-800'
    },
    {
      label: 'Approaching Expiry',
      value: kpis.approachingExpiryCount,
      sub:
        kpis.expiredBatchProductCount > 0
          ? `${kpis.expiredBatchProductCount} product(s) with expired stock (${kpis.totalExpiredUnits} units excluded)`
          : '0 expired batches',
      tone: kpis.approachingExpiryCount > 0 ? 'text-amber-900' : 'text-slate-900'
    },
    {
      label: 'Low-Stock / Stockout Risk',
      value: kpis.lowStockRiskCount,
      sub: 'Items needing replenishment',
      tone: kpis.lowStockRiskCount > 0 ? 'text-red-800' : 'text-slate-900'
    },
    {
      label: 'Excess / Slow / Dead Risk',
      value: kpis.excessStockCount + kpis.deadOrSlowCount,
      sub: `${kpis.deadOrSlowCount} dead/slow • ${kpis.excessStockCount} excess`,
      tone: 'text-sky-900'
    },
    {
      label: 'Promo Opportunities',
      value: kpis.promoOpportunityCount,
      sub: 'Eligible non-expired items',
      tone: 'text-teal-900'
    }
  ];

  return (
    <div className="space-y-6">
      <section aria-labelledby="shop-banner-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              {shop.category} • Shop Local Date: {shopLocalToday} ({shop.timezone})
            </p>
            <h2 id="shop-banner-heading" className="mt-1 text-xl font-bold text-slate-900">
              {shop.shopName}
            </h2>
            {shop.publicContactText && (
              <p className="mt-0.5 text-sm text-slate-600">{shop.publicContactText}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={recalculating}
              onClick={onRecalculate}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {recalculating ? 'Recalculating...' : 'Recalculate Insights'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Record Sale / Movement
            </button>
          </div>
        </div>
      </section>

      <section
        aria-label="ShopSense core workflow"
        className="grid grid-cols-1 gap-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-slate-800 sm:grid-cols-4"
      >
        <div>
          <strong className="text-teal-900">1. Track Stock &amp; Batches</strong>
          <p className="text-slate-700">Batch expiry &amp; FEFO ledger</p>
        </div>
        <div>
          <strong className="text-teal-900">2. Deterministic Triage</strong>
          <p className="text-slate-700">Expiry, dead stock &amp; stockouts</p>
        </div>
        <div>
          <strong className="text-teal-900">3. Explainable Evidence</strong>
          <p className="text-slate-700">Inspect dates, velocity &amp; rules</p>
        </div>
        <div>
          <strong className="text-teal-900">4. Multilingual Promo</strong>
          <p className="text-slate-700">Merchant-approved local sharing</p>
        </div>
      </section>

      <section aria-label="Inventory key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {card.label}
            </p>
            <p className={`mt-1 text-2xl font-bold ${card.tone}`}>{card.value}</p>
            <p className="mt-1 text-xs text-slate-600">{card.sub}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section
          aria-labelledby="triage-chart-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2"
        >
          <h3 id="triage-chart-heading" className="text-base font-bold text-slate-900">
            Inventory Triage Distribution
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Highest-priority deterministic classification across active products.
          </p>

          <div className="mt-4 h-52 w-full" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusBreakdown} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {statusBreakdown.map((entry, idx) => (
                    <Cell key={entry.status} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <table className="mt-3 w-full border-collapse text-left text-xs">
            <caption className="sr-only">Inventory triage product counts by priority level</caption>
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th scope="col" className="py-1.5 font-semibold">
                  Triage Tier
                </th>
                <th scope="col" className="py-1.5 text-right font-semibold">
                  Products
                </th>
              </tr>
            </thead>
            <tbody>
              {statusBreakdown.map((row) => (
                <tr key={row.status} className="border-b border-slate-100">
                  <td className="py-1.5 text-slate-800">{row.status}</td>
                  <td className="py-1.5 text-right font-semibold text-slate-900">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section
          aria-labelledby="priority-alerts-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 id="priority-alerts-heading" className="text-base font-bold text-slate-900">
                Priority Stock Triage Alerts
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Open each alert to inspect the exact dates, sales calculations, and next steps.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              View All Alerts
            </button>
          </div>

          {priorityAlerts.length === 0 ? (
            <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              All inventory items are currently healthy with no open alerts.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-200">
              {priorityAlerts.map((alert) => (
                <li key={alert.alertId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <PriorityBadge priority={alert.priority} />
                      <span className="text-sm font-semibold text-slate-900">
                        {alert.productName}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {formatConditionType(alert.conditionType)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700">{alert.evidence}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenAlert(alert)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Inspect Evidence
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section
        aria-labelledby="promo-opps-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 id="promo-opps-heading" className="text-base font-bold text-slate-900">
              Ready-to-Promote Opportunities (Verified Non-Expired Stock)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Products flagged for approaching expiry, excess coverage, slow movement, or dead-stock
              review. Expired batches are strictly excluded.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('promotions')}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Open Promo Studio
          </button>
        </div>

        {promotionOpportunities.length === 0 ? (
          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            No eligible promotional opportunities detected right now.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {promotionOpportunities.map((item) => (
              <article
                key={item.productId}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <PriorityBadge priority={item.intelligence.highestPriority} />
                    <span className="text-xs font-semibold text-slate-700">
                      {item.intelligence.sellableStock} {item.unit}
                    </span>
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-slate-900">{item.name}</h4>
                  <p className="mt-1 text-xs font-medium text-teal-900">{item.primaryReason}</p>
                  <p className="mt-1 text-xs text-slate-700">
                    Price: {formatCurrency(item.sellingPrice)} • Cover:{' '}
                    {item.intelligence.coverageDisplay}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onLaunchPromotion(
                      item.productId,
                      item.intelligence.conditions[0]?.conditionType || 'EXCESS_STOCK'
                    )
                  }
                  className="mt-3 w-full rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Create Promo Copy
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
