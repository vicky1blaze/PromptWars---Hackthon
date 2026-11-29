import { AppError } from '../utils/errors.js';

/**
 * Determines whether an inventory batch is sellable on the given shop-local date.
 * Expired batches (expiryDate < shopLocalToday) and non-ACTIVE batches are excluded.
 */
export function isBatchSellable(batch, product, shopLocalToday) {
  if (!batch || batch.status !== 'ACTIVE' || Number(batch.remainingQty) <= 0) {
    return false;
  }
  if (product?.expiryTracked && batch.expiryDate) {
    return batch.expiryDate >= shopLocalToday;
  }
  return true;
}

/**
 * Determines whether a batch is expired on the given shop-local date.
 * Due-today batches (expiryDate === shopLocalToday) are NOT expired yet.
 */
export function isBatchExpired(batch, product, shopLocalToday) {
  if (!product?.expiryTracked || !batch?.expiryDate) {
    return false;
  }
  return batch.expiryDate < shopLocalToday;
}

/**
 * Sorts eligible sellable batches in FEFO order:
 * earliest expiryDate first (nulls last), then earliest receivedAt, then batchId.
 */
export function sortBatchesFefo(batches) {
  return [...batches].sort((a, b) => {
    if (a.expiryDate && b.expiryDate && a.expiryDate !== b.expiryDate) {
      return a.expiryDate < b.expiryDate ? -1 : 1;
    }
    if (a.expiryDate && !b.expiryDate) return -1;
    if (!a.expiryDate && b.expiryDate) return 1;
    if (a.receivedAt !== b.receivedAt) {
      return a.receivedAt < b.receivedAt ? -1 : 1;
    }
    return a.batchId < b.batchId ? -1 : 1;
  });
}

/**
 * Computes atomic FEFO allocations across all sale lines.
 * Throws 409 Conflict if requested quantity exceeds sellable non-expired stock.
 */
export function computeFefoSaleAllocations({ lines, productsById, batchesByProductId, shopLocalToday }) {
  // Track remaining batch quantities virtually across multiple lines for the same product
  const virtualRemaining = new Map();
  const batchUpdates = new Map();
  const allocatedLines = [];
  let totalPaise = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const product = productsById.get(line.productId);

    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', `Product "${line.productId}" was not found.`);
    }
    if (!product.active) {
      throw new AppError(
        409,
        'PRODUCT_INACTIVE',
        `Product "${product.name}" is archived/inactive and cannot be sold.`
      );
    }

    const rawBatches = batchesByProductId.get(line.productId) || [];
    const sellableBatches = sortBatchesFefo(
      rawBatches.filter((b) => isBatchSellable(b, product, shopLocalToday))
    );

    let totalAvailable = 0;
    for (const batch of sellableBatches) {
      const current = virtualRemaining.has(batch.batchId)
        ? virtualRemaining.get(batch.batchId)
        : Number(batch.remainingQty);
      totalAvailable += current;
    }

    if (line.quantity > totalAvailable + 1e-9) {
      throw new AppError(
        409,
        'INSUFFICIENT_SELLABLE_STOCK',
        `Insufficient sellable stock for "${product.name}". Requested ${line.quantity} ${product.unit}, available non-expired stock is ${Number(totalAvailable.toFixed(3))} ${product.unit}.`
      );
    }

    let remainingToAllocate = Number(line.quantity);
    const allocatedBatches = [];

    for (const batch of sellableBatches) {
      if (remainingToAllocate <= 1e-9) break;
      const availableInBatch = virtualRemaining.has(batch.batchId)
        ? virtualRemaining.get(batch.batchId)
        : Number(batch.remainingQty);

      if (availableInBatch <= 0) continue;

      const takeQty = Number(Math.min(remainingToAllocate, availableInBatch).toFixed(3));
      const newRemaining = Number((availableInBatch - takeQty).toFixed(3));

      virtualRemaining.set(batch.batchId, newRemaining);
      batchUpdates.set(batch.batchId, newRemaining);
      allocatedBatches.push({ batchId: batch.batchId, quantity: takeQty });
      remainingToAllocate = Number((remainingToAllocate - takeQty).toFixed(3));
    }

    const unitSellingPricePaise =
      line.unitSellingPricePaise !== undefined
        ? line.unitSellingPricePaise
        : product.sellingPricePaise;
    const lineTotalPaise = Math.round(unitSellingPricePaise * line.quantity);
    totalPaise += lineTotalPaise;

    allocatedLines.push({
      productId: product.productId,
      productName: product.name,
      quantity: line.quantity,
      unitSellingPricePaise,
      allocatedBatches
    });
  }

  return {
    allocatedLines,
    batchUpdates,
    totalPaise
  };
}
