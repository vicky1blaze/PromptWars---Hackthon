import { useCallback, useEffect, useState } from 'react';
import { shopsenseApi } from '../services/apiClient.js';
import { PriorityBadge } from '../components/PriorityBadge.jsx';
import { ProductFormModal } from '../components/ProductFormModal.jsx';
import { ProductDetailModal } from '../components/ProductDetailModal.jsx';
import { formatCurrency } from '../utils/formatters.js';

/**
 * Product catalog, multi-criteria filtering, and batch/adjustment orchestration page.
 */
export function InventoryPage({
  initialProductId,
  onClearInitialProduct,
  onLaunchPromotion,
  onDataChanged
}) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [shopLocalToday, setShopLocalToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');

  const [formModalState, setFormModalState] = useState({ open: false, product: null });
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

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
    try {
      const res = await shopsenseApi.getProductDetail(productId);
      setDetailData(res.data);
    } catch (err) {
      setDetailError(err.message);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialProductId) {
      openProductDetail(initialProductId);
      onClearInitialProduct();
    }
  }, [initialProductId, openProductDetail, onClearInitialProduct]);

  async function handleSaveProduct(payload) {
    if (formModalState.product) {
      await shopsenseApi.updateProduct(formModalState.product.productId, payload);
    } else {
      await shopsenseApi.createProduct(payload);
    }
    await loadProducts();
    onDataChanged?.();
  }

  async function handleReceiveBatch(productId, payload) {
    await shopsenseApi.receiveBatch(productId, payload);
    await openProductDetail(productId);
    await loadProducts();
    onDataChanged?.();
  }

  async function handleRecordAdjustment(productId, payload) {
    await shopsenseApi.recordAdjustment(payload);
    await openProductDetail(productId);
    await loadProducts();
    onDataChanged?.();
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
            onClick={() => setFormModalState({ open: true, product: null })}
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
            <caption className="sr-only">
              Shop inventory products with deterministic stock metrics
            </caption>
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
                          onClick={() => setFormModalState({ open: true, product: p })}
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

      <ProductFormModal
        isOpen={formModalState.open}
        onClose={() => setFormModalState({ open: false, product: null })}
        initialProduct={formModalState.product}
        onSubmit={handleSaveProduct}
      />

      <ProductDetailModal
        isOpen={Boolean(detailData || detailLoading || detailError)}
        onClose={() => {
          setDetailData(null);
          setDetailError('');
        }}
        detailData={detailData}
        loading={detailLoading}
        error={detailError}
        shopLocalToday={shopLocalToday}
        onReceiveBatch={handleReceiveBatch}
        onRecordAdjustment={handleRecordAdjustment}
        onLaunchPromotion={onLaunchPromotion}
      />
    </div>
  );
}
