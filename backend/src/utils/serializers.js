import { fromMinorUnits } from './moneyUtils.js';
import { isBatchExpired } from '../services/fefoService.js';

/**
 * Serializes a persisted product record with optional deterministic intelligence metrics.
 */
export function serializeProduct(product, insight = null) {
  return {
    productId: product.productId,
    shopId: product.shopId,
    name: product.name,
    category: product.category,
    brand: product.brand || '',
    unit: product.unit,
    expiryTracked: Boolean(product.expiryTracked),
    sellingPrice: fromMinorUnits(product.sellingPricePaise),
    sellingPricePaise: product.sellingPricePaise,
    purchaseCostRef: fromMinorUnits(product.purchaseCostRefPaise),
    purchaseCostRefPaise: product.purchaseCostRefPaise,
    minimumSellingPrice: fromMinorUnits(product.minimumSellingPricePaise),
    minimumSellingPricePaise: product.minimumSellingPricePaise,
    maxDiscountPercent: product.maxDiscountPercent ?? null,
    minimumStock: product.minimumStock,
    targetCoverageDays: product.targetCoverageDays ?? null,
    maxStockThreshold: product.maxStockThreshold ?? null,
    replenishmentLeadDays: product.replenishmentLeadDays ?? null,
    active: Boolean(product.active),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
    ...(insight ? { intelligence: insight } : {})
  };
}

/**
 * Serializes a persisted inventory batch with shop-local expiry flags.
 */
export function serializeBatch(batch, product, shopLocalToday) {
  const expired = product ? isBatchExpired(batch, product, shopLocalToday) : false;
  return {
    batchId: batch.batchId,
    shopId: batch.shopId,
    productId: batch.productId,
    lotCode: batch.lotCode || '',
    receivedAt: batch.receivedAt,
    expiryDate: batch.expiryDate || null,
    receivedQty: batch.receivedQty,
    remainingQty: batch.remainingQty,
    unitCost: fromMinorUnits(batch.unitCostPaise),
    unitCostPaise: batch.unitCostPaise,
    status: batch.status,
    isExpired: expired,
    isSellable: batch.status === 'ACTIVE' && batch.remainingQty > 0 && !expired,
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt
  };
}

/**
 * Serializes a sale record with product names and decimal rupee amounts.
 */
export function serializeSale(sale, productsById) {
  return {
    saleId: sale.saleId,
    shopId: sale.shopId,
    soldAt: sale.soldAt,
    total: fromMinorUnits(sale.totalPaise),
    totalPaise: sale.totalPaise,
    status: sale.status,
    source: sale.source,
    notes: sale.notes || '',
    lines: (sale.lines || []).map((line) => ({
      ...line,
      productName: productsById.get(line.productId)?.name || line.productId,
      unitSellingPrice: fromMinorUnits(line.unitSellingPricePaise)
    }))
  };
}
