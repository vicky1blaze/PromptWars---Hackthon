import { useCallback, useEffect, useState } from 'react';
import { shopsenseApi } from '../services/apiClient.js';
import { ModalDialog } from '../components/ModalDialog.jsx';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { formatConditionType, formatCurrency, formatDateTime } from '../utils/formatters.js';

const EMPTY_PRODUCT_FORM = {
  name: '',
  category: 'Dairy & Bakery',
  brand: '',
  unit: 'pack',
  expiryTracked: true,
  sellingPrice: '',
  purchaseCostRef: '',
  minimumSellingPrice: '',
  maxDiscountPercent: '25',
  minimumStock: '5',
  targetCoverageDays: '14',
  maxStockThreshold: '',
  replenishmentLeadDays: '3'
};

export function InventoryPage({ initialProductId, onClearInitialProduct, onLaunchPromotion, onDataChanged }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [shopLocalToday, setShopLocalToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_PRODUCT_FORM);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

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

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await shopsenseApi.listProducts({
        search,
        category: categoryFilter,
        priority: priorityFilter,
        condition: conditionFilter,
        limit: 100
      });
      setProducts(res.data.items);
      setCategories(res.data.categories);
      setShopLocalToday(res.data.shopLocalToday);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, priorityFilter, conditionFilter]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openProductDetail = useCallback(async (productId) => {
    setDetailLoading(true);
    setDetailError('');
    setBatchError('');
    setAdjError('');
    try {
      const res = await shopsenseApi.getProductDetail(productId);
      setDetailData(res.data);
      setBatchForm({
        lotCode: '',
        receivedAt: shopLocalToday || new Date().toISOString().slice(0, 10),
        expiryDate: '',
        receivedQty: '',
        unitCost:
          res.data.product.purchaseCostRef !== null ? String(res.data.product.purchaseCostRef) : ''
      });
      setAdjForm({
        batchId: res.data.batches[0]?.batchId || '',
        type: 'RESTOCK',
        quantityDelta: '',
        reason: ''
      });
    } catch (err) {
      setDetailError(err.message);
    } finally {
      setDetailLoading(false);
    }
  }, [shopLocalToday]);

  useEffect(() => {
    if (initialProductId) {
      openProductDetail(initialProductId);
      onClearInitialProduct();
    }
  }, [initialProductId, openProductDetail, onClearInitialProduct]);

  async function handleCreateProduct(e) {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      await shopsenseApi.createProduct({
        name: createForm.name,
        category: createForm.category,
        brand: createForm.brand,
        unit: createForm.unit,
        expiryTracked: createForm.expiryTracked,
        sellingPrice: Number(createForm.sellingPrice),
        purchaseCostRef: createForm.purchaseCostRef === '' ? null : Number(createForm.purchaseCostRef),
        minimumSellingPrice:
          createForm.minimumSellingPrice === '' ? null : Number(createForm.minimumSellingPrice),
        maxDiscountPercent:
          createForm.maxDiscountPercent === '' ? null : Number(createForm.maxDiscountPercent),
        minimumStock: Number(createForm.minimumStock),
        targetCoverageDays:
          createForm.targetCoverageDays === '' ? null : Number(createForm.targetCoverageDays),
        maxStockThreshold:
          createForm.maxStockThreshold === '' ? null : Number(createForm.maxStockThreshold),
        replenishmentLeadDays:
          createForm.replenishmentLeadDays === '' ? null : Number(createForm.replenishmentLeadDays)
      });
      setCreateOpen(false);
      setCreateForm(EMPTY_PRODUCT_FORM);
      await loadProducts();
      onDataChanged?.();
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleReceiveBatch(e) {
    e.preventDefault();
    if (!detailData) return;
    setBatchSaving(true);
    setBatchError('');
    try {
      await shopsenseApi.receiveBatch(detailData.product.productId, {
        lotCode: batchForm.lotCode,
        receivedAt: batchForm.receivedAt,
        expiryDate: detailData.product.expiryTracked ? batchForm.expiryDate || null : null,
        receivedQty: Number(batchForm.receivedQty),
        unitCost: batchForm.unitCost === '' ? null : Number(batchForm.unitCost)
      });
      await openProductDetail(detailData.product.productId);
      await loadProducts();
      onDataChanged?.();
    } catch (err) {
      setBatchError(err.message);
    } finally {
      setBatchSaving(false);
    }
  }

  async function handleRecordAdjustment(e) {
    e.preventDefault();
    if (!detailData) return;
    setAdjSaving(true);
    setAdjError('');
    try {
      const rawDelta = Number(adjForm.quantityDelta);
      const isNegativeType =
        adjForm.type === 'DAMAGE_WRITE_OFF' || adjForm.type === 'EXPIRED_DISPOSAL';
      const signedDelta = isNegativeType && rawDelta > 0 ? -rawDelta : rawDelta;

      await shopsenseApi.recordAdjustment({
        productId: detailData.product.productId,
        batchId: adjForm.batchId || undefined,
        type: adjForm.type,
        quantityDelta: signedDelta,
        reason: adjForm.reason
      });
      await openProductDetail(detailData.product.productId);
      await loadProducts();
      onDataChanged?.();
    } catch (err) {
      setAdjError(err.message);
    } finally {
      setAdjSaving(false);
    }
  }

  function openEditModal(product) {
    setEditError('');
    setEditForm({
      productId: product.productId,
      name: product.name,
      category: product.category,
      brand: product.brand || '',
      unit: product.unit,
      expiryTracked: Boolean(product.expiryTracked),
      sellingPrice: String(product.sellingPrice),
      purchaseCostRef: product.purchaseCostRef !== null ? String(product.purchaseCostRef) : '',
      minimumSellingPrice:
        product.minimumSellingPrice !== null ? String(product.minimumSellingPrice) : '',
      maxDiscountPercent:
        product.maxDiscountPercent !== null ? String(product.maxDiscountPercent) : '',
      minimumStock: String(product.minimumStock),
      targetCoverageDays:
        product.targetCoverageDays !== null ? String(product.targetCoverageDays) : '',
      replenishmentLeadDays:
        product.replenishmentLeadDays !== null ? String(product.replenishmentLeadDays) : ''
    });
    setEditOpen(true);
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editForm) return;
    setEditSaving(true);
    setEditError('');
    try {
      await shopsenseApi.updateProduct(editForm.productId, {
        name: editForm.name,
        category: editForm.category,
        brand: editForm.brand,
        unit: editForm.unit,
        expiryTracked: editForm.expiryTracked,
        sellingPrice: Number(editForm.sellingPrice),
        purchaseCostRef: editForm.purchaseCostRef === '' ? null : Number(editForm.purchaseCostRef),
        minimumSellingPrice:
          editForm.minimumSellingPrice === '' ? null : Number(editForm.minimumSellingPrice),
        maxDiscountPercent:
          editForm.maxDiscountPercent === '' ? null : Number(editForm.maxDiscountPercent),
        minimumStock: Number(editForm.minimumStock),
        targetCoverageDays:
          editForm.targetCoverageDays === '' ? null : Number(editForm.targetCoverageDays),
        replenishmentLeadDays:
          editForm.replenishmentLeadDays === '' ? null : Number(editForm.replenishmentLeadDays)
      });
      setEditOpen(false);
      await loadProducts();
      onDataChanged?.();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setEditSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Inventory &amp; Batch Management</h2>
            <p className="text-xs text-slate-600">
              Batch-level expiry tracking, sales velocity, stock coverage, and FEFO stock control.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            + Add Product
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="inv-search" className="block text-xs font-semibold text-slate-700">
              Search product or brand
            </label>
            <input
              id="inv-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. Milk, Biscuits, Quinoa"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="inv-category" className="block text-xs font-semibold text-slate-700">
              Category
            </label>
            <select
              id="inv-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inv-priority" className="block text-xs font-semibold text-slate-700">
              Priority
            </label>
            <select
              id="inv-priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            >
              <option value="">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low / Normal</option>
            </select>
          </div>
          <div>
            <label htmlFor="inv-condition" className="block text-xs font-semibold text-slate-700">
              Condition
            </label>
            <select
              id="inv-condition"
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
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
          Loading products...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
          No products found matching your search or filter criteria.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Shop inventory products with deterministic stock metrics</caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-700">
                <th scope="col" className="px-4 py-3">Product</th>
                <th scope="col" className="px-4 py-3">Sellable Stock</th>
                <th scope="col" className="px-4 py-3">Daily Velocity</th>
                <th scope="col" className="px-4 py-3">Coverage</th>
                <th scope="col" className="px-4 py-3">Price / Min Floor</th>
                <th scope="col" className="px-4 py-3">Triage Status</th>
                <th scope="col" className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.map((p) => {
                const intel = p.intelligence;
                return (
                  <tr key={p.productId} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-600">
                        {p.category} {p.brand ? `• ${p.brand}` : ''} •{' '}
                        {p.expiryTracked ? 'Expiry tracked' : 'Non-expiry'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {intel.sellableStock} {p.unit}
                      </div>
                      {intel.expiredStock > 0 && (
                        <div className="text-xs font-semibold text-red-700">
                          +{intel.expiredStock} {p.unit} expired (excluded)
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-800">
                      {intel.velocity.hasSalesHistory ? (
                        <span>
                          <strong>{intel.velocity.avgDailySales}</strong> {p.unit}/day
                        </span>
                      ) : (
                        <span className="text-slate-600">Insufficient history</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {intel.coverageDisplay}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-800">
                      <div className="font-semibold">{formatCurrency(p.sellingPrice)}</div>
                      {p.minimumSellingPrice !== null && (
                        <div className="text-slate-600">
                          Floor: {formatCurrency(p.minimumSellingPrice)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <PriorityBadge priority={intel.highestPriority} />
                        <span className="text-xs text-slate-700">{intel.classificationLabel}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openProductDetail(p.productId)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          Batches
                        </button>
                        {intel.promoEligible && (
                          <button
                            type="button"
                            onClick={() =>
                              onLaunchPromotion(
                                p.productId,
                                intel.conditions[0]?.conditionType || 'MERCHANT_FEATURED'
                              )
                            }
                            className="rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            Promote
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add New Product"
      >
        <form onSubmit={handleCreateProduct} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="new-prod-name" className="block text-xs font-semibold text-slate-700">
                Product Name *
              </label>
              <input
                id="new-prod-name"
                type="text"
                required
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-cat" className="block text-xs font-semibold text-slate-700">
                Category *
              </label>
              <input
                id="new-prod-cat"
                type="text"
                required
                value={createForm.category}
                onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-brand" className="block text-xs font-semibold text-slate-700">
                Brand
              </label>
              <input
                id="new-prod-brand"
                type="text"
                value={createForm.brand}
                onChange={(e) => setCreateForm({ ...createForm, brand: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-unit" className="block text-xs font-semibold text-slate-700">
                Unit (e.g. pack, kg, loaf) *
              </label>
              <input
                id="new-prod-unit"
                type="text"
                required
                value={createForm.unit}
                onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-price" className="block text-xs font-semibold text-slate-700">
                Selling Price (₹) *
              </label>
              <input
                id="new-prod-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={createForm.sellingPrice}
                onChange={(e) => setCreateForm({ ...createForm, sellingPrice: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-cost" className="block text-xs font-semibold text-slate-700">
                Purchase Cost Reference (₹)
              </label>
              <input
                id="new-prod-cost"
                type="number"
                step="0.01"
                min="0"
                value={createForm.purchaseCostRef}
                onChange={(e) => setCreateForm({ ...createForm, purchaseCostRef: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-floor" className="block text-xs font-semibold text-slate-700">
                Minimum Permitted Price Floor (₹)
              </label>
              <input
                id="new-prod-floor"
                type="number"
                step="0.01"
                min="0"
                value={createForm.minimumSellingPrice}
                onChange={(e) =>
                  setCreateForm({ ...createForm, minimumSellingPrice: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-minstock" className="block text-xs font-semibold text-slate-700">
                Minimum Stock Threshold *
              </label>
              <input
                id="new-prod-minstock"
                type="number"
                step="0.1"
                min="0"
                required
                value={createForm.minimumStock}
                onChange={(e) => setCreateForm({ ...createForm, minimumStock: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-target" className="block text-xs font-semibold text-slate-700">
                Target Coverage Days
              </label>
              <input
                id="new-prod-target"
                type="number"
                min="1"
                value={createForm.targetCoverageDays}
                onChange={(e) =>
                  setCreateForm({ ...createForm, targetCoverageDays: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-lead" className="block text-xs font-semibold text-slate-700">
                Replenishment Lead Days
              </label>
              <input
                id="new-prod-lead"
                type="number"
                min="0"
                value={createForm.replenishmentLeadDays}
                onChange={(e) =>
                  setCreateForm({ ...createForm, replenishmentLeadDays: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="new-prod-expiry-tracked"
              type="checkbox"
              checked={createForm.expiryTracked}
              onChange={(e) => setCreateForm({ ...createForm, expiryTracked: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
            />
            <label htmlFor="new-prod-expiry-tracked" className="text-sm font-medium text-slate-800">
              Requires batch expiry date tracking
            </label>
          </div>

          {createError && (
            <p role="alert" className="text-xs font-semibold text-red-700">
              {createError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {creating ? 'Saving...' : 'Create Product'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        isOpen={Boolean(detailData || detailLoading || detailError)}
        onClose={() => {
          setDetailData(null);
          setDetailError('');
        }}
        title={detailData ? `Product & Batches: ${detailData.product.name}` : 'Product Details'}
        maxWidthClass="max-w-3xl"
      >
        {detailLoading ? (
          <p className="text-sm text-slate-700">Loading product batches...</p>
        ) : detailError ? (
          <p role="alert" className="text-sm font-semibold text-red-700">
            {detailError}
          </p>
        ) : detailData ? (
          <div className="space-y-5 text-sm">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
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
                      setDetailData(null);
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
                    <li key={`${c.conditionType}-${idx}`} className="rounded border border-slate-200 bg-white p-2.5 text-xs">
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
                          <td className="px-3 py-2 font-medium text-slate-900">{b.lotCode || b.batchId}</td>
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

            <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 md:grid-cols-2">
              <form onSubmit={handleReceiveBatch} className="space-y-2.5 rounded-lg border border-slate-200 p-3.5">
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
                  {detailData.product.expiryTracked && (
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

              <form onSubmit={handleRecordAdjustment} className="space-y-2.5 rounded-lg border border-slate-200 p-3.5">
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
                    {detailData.batches.map((b) => (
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
                  disabled={adjSaving || detailData.batches.length === 0}
                  className="w-full rounded-lg border border-slate-300 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {adjSaving ? 'Recording...' : 'Record Stock Adjustment'}
                </button>
              </form>
            </div>

            {detailData.recentMovements.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Recent Stock Movements
                </h4>
                <ul className="mt-1.5 divide-y divide-slate-100 rounded border border-slate-200 text-xs">
                  {detailData.recentMovements.slice(0, 6).map((m) => (
                    <li key={m.movementId} className="flex justify-between gap-2 px-3 py-1.5">
                      <span>
                        <strong>{m.type}</strong> ({m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}) — {m.reason}
                      </span>
                      <span className="text-slate-500">{formatDateTime(m.occurredAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </ModalDialog>

      <ModalDialog
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title={editForm ? `Edit Product: ${editForm.name}` : 'Edit Product'}
      >
        {editForm && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-prod-name" className="block text-xs font-semibold text-slate-700">
                  Product Name *
                </label>
                <input
                  id="edit-prod-name"
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-prod-cat" className="block text-xs font-semibold text-slate-700">
                  Category *
                </label>
                <input
                  id="edit-prod-cat"
                  type="text"
                  required
                  value={editForm.category}
                  onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-prod-price" className="block text-xs font-semibold text-slate-700">
                  Selling Price (₹) *
                </label>
                <input
                  id="edit-prod-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editForm.sellingPrice}
                  onChange={(e) => setEditForm({ ...editForm, sellingPrice: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-prod-floor" className="block text-xs font-semibold text-slate-700">
                  Min Selling Price Floor (₹)
                </label>
                <input
                  id="edit-prod-floor"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editForm.minimumSellingPrice}
                  onChange={(e) =>
                    setEditForm({ ...editForm, minimumSellingPrice: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-prod-minstock" className="block text-xs font-semibold text-slate-700">
                  Minimum Stock *
                </label>
                <input
                  id="edit-prod-minstock"
                  type="number"
                  step="0.1"
                  min="0"
                  required
                  value={editForm.minimumStock}
                  onChange={(e) => setEditForm({ ...editForm, minimumStock: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-prod-target" className="block text-xs font-semibold text-slate-700">
                  Target Coverage Days
                </label>
                <input
                  id="edit-prod-target"
                  type="number"
                  min="1"
                  value={editForm.targetCoverageDays}
                  onChange={(e) => setEditForm({ ...editForm, targetCoverageDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            {editError && (
              <p role="alert" className="text-xs font-semibold text-red-700">
                {editError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
