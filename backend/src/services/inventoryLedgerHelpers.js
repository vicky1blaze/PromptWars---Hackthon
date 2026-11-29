import { AppError } from '../utils/errors.js';

/**
 * Builds an immutable sale record and corresponding stock movement ledger entries
 * from a pre-validated FEFO allocation plan.
 */
export function buildSaleRecordAndMovements({ shopId, saleId, soldAt, source, notes, plan, nowIso }) {
  const saleLines = plan.allocatedLines.map((line, idx) => ({
    lineId: `${saleId}-line-${idx + 1}`,
    saleId,
    productId: line.productId,
    quantity: line.quantity,
    unitSellingPricePaise: line.unitSellingPricePaise,
    allocatedBatches: line.allocatedBatches
  }));

  const sale = {
    saleId,
    shopId,
    soldAt,
    totalPaise: plan.totalPaise,
    status: 'COMPLETED',
    source,
    notes,
    lines: saleLines,
    createdAt: nowIso
  };

  const movements = [];
  for (const line of saleLines) {
    for (const alloc of line.allocatedBatches) {
      movements.push({
        movementId: `mov-${saleId}-${line.lineId}-${alloc.batchId}`,
        shopId,
        productId: line.productId,
        batchId: alloc.batchId,
        type: 'SALE',
        quantityDelta: -alloc.quantity,
        occurredAt: soldAt,
        reason: notes ? `Sale: ${notes}` : `Sale (${saleId})`,
        referenceId: saleId
      });
    }
  }

  return { sale, movements };
}

/**
 * Computes and validates the next batch state and immutable movement record
 * for a stock adjustment inside a repository transaction.
 */
export function computeAdjustmentTransition({
  shopId,
  movementId,
  productId,
  targetBatch,
  type,
  quantityDelta,
  reason,
  occurredAt,
  nowIso
}) {
  const nextQty = Number((Number(targetBatch.remainingQty) + quantityDelta).toFixed(3));
  if (nextQty < 0) {
    throw new AppError(
      409,
      'NEGATIVE_BATCH_QUANTITY',
      `Adjustment would result in negative quantity (${nextQty}) for batch ${targetBatch.lotCode || targetBatch.batchId}.`
    );
  }

  const nextStatus =
    type === 'EXPIRED_DISPOSAL' && nextQty === 0 ? 'DISPOSED' : targetBatch.status;

  return {
    updatedBatch: {
      ...targetBatch,
      remainingQty: nextQty,
      status: nextStatus,
      updatedAt: nowIso
    },
    movement: {
      movementId,
      shopId,
      productId,
      batchId: targetBatch.batchId,
      type,
      quantityDelta,
      occurredAt,
      reason,
      referenceId: targetBatch.batchId
    }
  };
}
