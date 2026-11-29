import { useEffect, useState } from 'react';

/**
 * Side-by-side forms for receiving a new inventory batch or recording
 * a stock adjustment/disposal movement inside ProductDetailModal.
 */
export function BatchForms({
  product,
  batches,
  shopLocalToday,
  onReceiveBatch,
  onRecordAdjustment
}) {
  const [batchForm, setBatchForm] = useState({
    lotCode: '',
    receivedAt: '',
    expiryDate: '',
    receivedQty: '',
    unitCost: ''
  });
  const [batchError, setBatchError] = useState('');
  const [batchSaving, setBatchSaving] = useState(false);

  const [adjForm, setAdjForm] = useState({
    batchId: '',
    type: 'RESTOCK',
    quantityDelta: '',
    reason: ''
  });
  const [adjError, setAdjError] = useState('');
  const [adjSaving, setAdjSaving] = useState(false);

  useEffect(() => {
    setBatchError('');
    setAdjError('');
    setBatchForm({
      lotCode: '',
      receivedAt: shopLocalToday || new Date().toISOString().slice(0, 10),
      expiryDate: '',
      receivedQty: '',
      unitCost: product.purchaseCostRef !== null ? String(product.purchaseCostRef) : ''
    });
    setAdjForm({
      batchId: batches[0]?.batchId || '',
      type: 'RESTOCK',
      quantityDelta: '',
      reason: ''
    });
  }, [product, batches, shopLocalToday]);

  async function handleBatchSubmit(e) {
    e.preventDefault();
    setBatchSaving(true);
    setBatchError('');
    try {
      await onReceiveBatch(product.productId, {
        lotCode: batchForm.lotCode,
        receivedAt: batchForm.receivedAt,
        expiryDate: product.expiryTracked ? batchForm.expiryDate || null : null,
        receivedQty: Number(batchForm.receivedQty),
        unitCost: batchForm.unitCost === '' ? null : Number(batchForm.unitCost)
      });
    } catch (err) {
      setBatchError(err.message);
    } finally {
      setBatchSaving(false);
    }
  }

  async function handleAdjSubmit(e) {
    e.preventDefault();
    setAdjSaving(true);
    setAdjError('');
    try {
      const rawDelta = Number(adjForm.quantityDelta);
      const isNegativeType =
        adjForm.type === 'DAMAGE_WRITE_OFF' || adjForm.type === 'EXPIRED_DISPOSAL';
      const signedDelta = isNegativeType && rawDelta > 0 ? -rawDelta : rawDelta;
      await onRecordAdjustment(product.productId, {
        productId: product.productId,
        batchId: adjForm.batchId || undefined,
        type: adjForm.type,
        quantityDelta: signedDelta,
        reason: adjForm.reason
      });
    } catch (err) {
      setAdjError(err.message);
    } finally {
      setAdjSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 md:grid-cols-2">
      <form onSubmit={handleBatchSubmit} className="space-y-2.5 rounded-lg border border-slate-200 p-3.5">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
          Receive New Batch
        </h4>
        <div>
          <label htmlFor="batch-lot" className="block text-xs font-medium text-slate-700">
            Lot Code
          </label>
          <input
            id="batch-lot"
            type="text"
            value={batchForm.lotCode}
            onChange={(e) => setBatchForm({ ...batchForm, lotCode: e.target.value })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="batch-recv-date" className="block text-xs font-medium text-slate-700">
              Received Date *
            </label>
            <input
              id="batch-recv-date"
              type="date"
              required
              value={batchForm.receivedAt}
              onChange={(e) => setBatchForm({ ...batchForm, receivedAt: e.target.value })}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          {product.expiryTracked && (
            <div>
              <label htmlFor="batch-exp-date" className="block text-xs font-medium text-slate-700">
                Expiry Date *
              </label>
              <input
                id="batch-exp-date"
                type="date"
                required
                value={batchForm.expiryDate}
                onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="batch-qty" className="block text-xs font-medium text-slate-700">
              Quantity *
            </label>
            <input
              id="batch-qty"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={batchForm.receivedQty}
              onChange={(e) => setBatchForm({ ...batchForm, receivedQty: e.target.value })}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="batch-cost" className="block text-xs font-medium text-slate-700">
              Unit Cost (₹)
            </label>
            <input
              id="batch-cost"
              type="number"
              step="0.01"
              min="0"
              value={batchForm.unitCost}
              onChange={(e) => setBatchForm({ ...batchForm, unitCost: e.target.value })}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
        {batchError && (
          <p role="alert" className="text-xs font-semibold text-red-700">
            {batchError}
          </p>
        )}
        <button
          type="submit"
          disabled={batchSaving}
          className="w-full rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {batchSaving ? 'Saving...' : 'Add Batch'}
        </button>
      </form>

      <form onSubmit={handleAdjSubmit} className="space-y-2.5 rounded-lg border border-slate-200 p-3.5">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
          Adjust / Dispose Batch Stock
        </h4>
        <div>
          <label htmlFor="adj-batch" className="block text-xs font-medium text-slate-700">
            Target Batch
          </label>
          <select
            id="adj-batch"
            value={adjForm.batchId}
            onChange={(e) => setAdjForm({ ...adjForm, batchId: e.target.value })}
            className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            {batches.map((b) => (
              <option key={b.batchId} value={b.batchId}>
                {b.lotCode || b.batchId} (rem: {b.remainingQty})
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="adj-type" className="block text-xs font-medium text-slate-700">
              Adjustment Type *
            </label>
            <select
              id="adj-type"
              value={adjForm.type}
              onChange={(e) => setAdjForm({ ...adjForm, type: e.target.value })}
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="RESTOCK">Restock (+)</option>
              <option value="RETURN">Customer Return (+)</option>
              <option value="DAMAGE_WRITE_OFF">Damage Write-Off (-)</option>
              <option value="EXPIRED_DISPOSAL">Expired Disposal (-)</option>
              <option value="CORRECTION">Stock Correction (+/-)</option>
            </select>
          </div>
          <div>
            <label htmlFor="adj-delta" className="block text-xs font-medium text-slate-700">
              Quantity Delta *
            </label>
            <input
              id="adj-delta"
              type="number"
              step="0.01"
              required
              value={adjForm.quantityDelta}
              onChange={(e) => setAdjForm({ ...adjForm, quantityDelta: e.target.value })}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
        <div>
          <label htmlFor="adj-reason" className="block text-xs font-medium text-slate-700">
            Reason *
          </label>
          <input
            id="adj-reason"
            type="text"
            required
            value={adjForm.reason}
            onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        {adjError && (
          <p role="alert" className="text-xs font-semibold text-red-700">
            {adjError}
          </p>
        )}
        <button
          type="submit"
          disabled={adjSaving || batches.length === 0}
          className="w-full rounded-lg border border-slate-300 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {adjSaving ? 'Recording...' : 'Record Stock Adjustment'}
        </button>
      </form>
    </div>
  );
}
