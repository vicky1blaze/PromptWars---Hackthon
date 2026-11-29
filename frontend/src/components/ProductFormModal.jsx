import { useEffect, useId, useState } from 'react';
import { ModalDialog } from './ModalDialog.jsx';

const DEFAULT_FORM = {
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

function toFormState(product) {
  if (!product) return DEFAULT_FORM;
  return {
    name: product.name || '',
    category: product.category || 'General',
    brand: product.brand || '',
    unit: product.unit || 'pack',
    expiryTracked: Boolean(product.expiryTracked),
    sellingPrice: product.sellingPrice !== null ? String(product.sellingPrice) : '',
    purchaseCostRef: product.purchaseCostRef !== null ? String(product.purchaseCostRef) : '',
    minimumSellingPrice:
      product.minimumSellingPrice !== null ? String(product.minimumSellingPrice) : '',
    maxDiscountPercent:
      product.maxDiscountPercent !== null ? String(product.maxDiscountPercent) : '',
    minimumStock: product.minimumStock !== null ? String(product.minimumStock) : '0',
    targetCoverageDays:
      product.targetCoverageDays !== null ? String(product.targetCoverageDays) : '',
    maxStockThreshold:
      product.maxStockThreshold !== null ? String(product.maxStockThreshold) : '',
    replenishmentLeadDays:
      product.replenishmentLeadDays !== null ? String(product.replenishmentLeadDays) : ''
  };
}

/**
 * Shared accessible modal form for both creating and editing product master records.
 */
export function ProductFormModal({ isOpen, onClose, initialProduct = null, onSubmit }) {
  const formId = useId();
  const [form, setForm] = useState(() => toFormState(initialProduct));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setForm(toFormState(initialProduct));
      setError('');
    }
  }, [isOpen, initialProduct]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: form.name,
        category: form.category,
        brand: form.brand,
        unit: form.unit,
        expiryTracked: form.expiryTracked,
        sellingPrice: Number(form.sellingPrice),
        purchaseCostRef: form.purchaseCostRef === '' ? null : Number(form.purchaseCostRef),
        minimumSellingPrice:
          form.minimumSellingPrice === '' ? null : Number(form.minimumSellingPrice),
        maxDiscountPercent:
          form.maxDiscountPercent === '' ? null : Number(form.maxDiscountPercent),
        minimumStock: Number(form.minimumStock),
        targetCoverageDays:
          form.targetCoverageDays === '' ? null : Number(form.targetCoverageDays),
        maxStockThreshold:
          form.maxStockThreshold === '' ? null : Number(form.maxStockThreshold),
        replenishmentLeadDays:
          form.replenishmentLeadDays === '' ? null : Number(form.replenishmentLeadDays)
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const isEdit = Boolean(initialProduct);
  const fields = [
    ['name', 'Product Name *', 'text', { required: true }],
    ['category', 'Category *', 'text', { required: true }],
    ['brand', 'Brand', 'text', {}],
    ['unit', 'Unit (e.g. pack, kg, loaf) *', 'text', { required: true }],
    ['sellingPrice', 'Selling Price (₹) *', 'number', { required: true, step: '0.01', min: '0' }],
    ['purchaseCostRef', 'Purchase Cost Reference (₹)', 'number', { step: '0.01', min: '0' }],
    ['minimumSellingPrice', 'Minimum Permitted Price Floor (₹)', 'number', { step: '0.01', min: '0' }],
    ['maxDiscountPercent', 'Max Discount (%)', 'number', { step: '1', min: '0', max: '100' }],
    ['minimumStock', 'Minimum Stock Threshold *', 'number', { required: true, step: '0.1', min: '0' }],
    ['targetCoverageDays', 'Target Coverage Days', 'number', { min: '1' }],
    ['maxStockThreshold', 'Explicit Max Stock (no-history cap)', 'number', { min: '1' }],
    ['replenishmentLeadDays', 'Replenishment Lead Days', 'number', { min: '0', max: '90' }]
  ];

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Product: ${initialProduct.name}` : 'Add New Product'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fields.map(([key, label, type, props]) => (
            <div key={key}>
              <label htmlFor={`${formId}-${key}`} className="block text-xs font-semibold text-slate-700">
                {label}
              </label>
              <input
                id={`${formId}-${key}`}
                type={type}
                value={form[key]}
                aria-invalid={error ? 'true' : undefined}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                {...props}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            id={`${formId}-expiryTracked`}
            type="checkbox"
            checked={form.expiryTracked}
            onChange={(e) => setForm({ ...form, expiryTracked: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-teal-700"
          />
          <label htmlFor={`${formId}-expiryTracked`} className="text-sm font-medium text-slate-800">
            Requires batch expiry date tracking
          </label>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Product'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
