import { useCallback, useEffect, useState } from 'react';
import { shopsenseApi } from '../services/apiClient.js';
import { formatCurrency, formatDateTime } from '../utils/formatters.js';

export function SalesLedgerPage({ onDataChanged }) {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [lines, setLines] = useState([{ productId: '', quantity: '1' }]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saleError, setSaleError] = useState('');
  const [saleSuccess, setSaleSuccess] = useState(null);

  const [activeSubtab, setActiveSubtab] = useState('sales');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prodRes, salesRes, movRes] = await Promise.all([
        shopsenseApi.listProducts({ limit: 100 }),
        shopsenseApi.listSales({ limit: 25 }),
        shopsenseApi.listMovements({ limit: 40 })
      ]);
      setProducts(prodRes.data.items);
      setSales(salesRes.data.items);
      setMovements(movRes.data.items);

      setLines((prev) => {
        if (prev[0]?.productId) return prev;
        const firstSellable = prodRes.data.items.find((p) => p.intelligence.sellableStock > 0);
        return firstSellable ? [{ productId: firstSellable.productId, quantity: '1' }] : prev;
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

  function addLine() {
    const firstSellable = products.find((p) => p.intelligence.sellableStock > 0);
    setLines([...lines, { productId: firstSellable?.productId || '', quantity: '1' }]);
  }

  function removeLine(idx) {
    setLines(lines.filter((_, i) => i !== idx));
  }

  function updateLine(idx, patch) {
    setLines(lines.map((line, i) => (i === idx ? { ...line, ...patch } : line)));
  }

  async function handleRecordSale(e) {
    e.preventDefault();
    setSubmitting(true);
    setSaleError('');
    setSaleSuccess(null);
    try {
      const payloadLines = lines.map((l) => ({
        productId: l.productId,
        quantity: Number(l.quantity)
      }));
      const res = await shopsenseApi.recordSale({
        lines: payloadLines,
        notes
      });
      setSaleSuccess(res.data.sale);
      setNotes('');
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setSaleError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">Record Sale (Atomic FEFO Allocation)</h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Sales automatically deduct from the earliest-expiring non-expired batch first (FEFO) and
          reject overselling atomically without partial stock updates.
        </p>

        <form onSubmit={handleRecordSale} className="mt-4 space-y-4">
          <div className="space-y-2.5">
            {lines.map((line, idx) => {
              const selectedProduct = products.find((p) => p.productId === line.productId);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 sm:items-end"
                >
                  <div className="sm:col-span-7">
                    <label
                      htmlFor={`sale-prod-${idx}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Product #{idx + 1}
                    </label>
                    <select
                      id={`sale-prod-${idx}`}
                      required
                      value={line.productId}
                      onChange={(e) => updateLine(idx, { productId: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value="">Select product...</option>
                      {products.map((p) => (
                        <option key={p.productId} value={p.productId}>
                          {p.name} — {p.intelligence.sellableStock} {p.unit} sellable (
                          {formatCurrency(p.sellingPrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`sale-qty-${idx}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Quantity {selectedProduct ? `(${selectedProduct.unit})` : ''}
                    </label>
                    <input
                      id={`sale-qty-${idx}`}
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex-1 min-w-60">
              <label htmlFor="sale-notes" className="block text-xs font-semibold text-slate-700">
                Sale Reference / Note (optional)
              </label>
              <input
                id="sale-notes"
                type="text"
                maxLength={240}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Walk-in morning customer"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={addLine}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                + Add Line
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {submitting ? 'Recording...' : 'Complete Sale'}
              </button>
            </div>
          </div>

          {saleError && (
            <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-900">
              {saleError}
            </div>
          )}

          {saleSuccess && (
            <div role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
              <p className="font-bold">
                Sale recorded ({saleSuccess.saleId}) — Total {formatCurrency(saleSuccess.total)}
              </p>
              <ul className="mt-1 list-disc pl-5">
                {saleSuccess.lines.map((l) => (
                  <li key={l.lineId}>
                    {l.productName}: {l.quantity} units allocated from{' '}
                    {l.allocatedBatches.map((b) => `${b.batchId} (${b.quantity})`).join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Sales &amp; Stock Movement Ledger</h2>
            <p className="text-xs text-slate-600">
              Append-only movement history explaining sales velocity and batch balance changes.
            </p>
          </div>
          <div className="flex gap-2" role="tablist" aria-label="Ledger view">
            <button
              id="tab-sales-history"
              type="button"
              role="tab"
              aria-selected={activeSubtab === 'sales'}
              aria-controls="panel-sales-history"
              onClick={() => setActiveSubtab('sales')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeSubtab === 'sales'
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Sales History ({sales.length})
            </button>
            <button
              id="tab-movement-ledger"
              type="button"
              role="tab"
              aria-selected={activeSubtab === 'movements'}
              aria-controls="panel-movement-ledger"
              onClick={() => setActiveSubtab('movements')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeSubtab === 'movements'
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Movement Ledger ({movements.length})
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-600">Loading history...</p>
        ) : activeSubtab === 'sales' ? (
          <div
            id="panel-sales-history"
            role="tabpanel"
            aria-labelledby="tab-sales-history"
            className="mt-3 overflow-x-auto"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                  <th scope="col" className="px-3 py-2">Date</th>
                  <th scope="col" className="px-3 py-2">Sale ID / Source</th>
                  <th scope="col" className="px-3 py-2">Items &amp; Batch Allocation</th>
                  <th scope="col" className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sales.map((s) => (
                  <tr key={s.saleId}>
                    <td className="px-3 py-2 text-slate-700">{formatDateTime(s.soldAt)}</td>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-900">{s.saleId}</span>
                      <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                        {s.source}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {s.lines.map((l) => `${l.productName} × ${l.quantity}`).join(' • ')}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900">
                      {formatCurrency(s.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            id="panel-movement-ledger"
            role="tabpanel"
            aria-labelledby="tab-movement-ledger"
            className="mt-3 overflow-x-auto"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                  <th scope="col" className="px-3 py-2">Occurred At</th>
                  <th scope="col" className="px-3 py-2">Type</th>
                  <th scope="col" className="px-3 py-2">Product</th>
                  <th scope="col" className="px-3 py-2">Delta</th>
                  <th scope="col" className="px-3 py-2">Reason / Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {movements.map((m) => (
                  <tr key={m.movementId}>
                    <td className="px-3 py-2 text-slate-700">{formatDateTime(m.occurredAt)}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{m.type}</td>
                    <td className="px-3 py-2 text-slate-800">{m.productName}</td>
                    <td
                      className={`px-3 py-2 font-bold ${
                        m.quantityDelta > 0 ? 'text-emerald-800' : 'text-red-800'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
