import { buildDemoDataset, DEMO_SHOP_ID } from '../services/demoSeedService.js';
import { AppError } from '../utils/errors.js';

function clone(value) {
  return structuredClone(value);
}

/**
 * In-memory transactional repository implementing the identical persistence contract
 * as FirestoreRepository. Used in automated tests and credential-free local evaluation.
 */
export class InMemoryRepository {
  constructor(initialDataset = null) {
    this.mode = 'memory';
    this._shops = new Map();
    this._txChain = Promise.resolve();
    const dataset = initialDataset || buildDemoDataset();
    this._seedShopSync(dataset.shop.shopId, dataset);
  }

  _seedShopSync(shopId, dataset) {
    this._shops.set(shopId, {
      shop: clone(dataset.shop),
      products: new Map(dataset.products.map((p) => [p.productId, clone(p)])),
      batches: new Map(dataset.batches.map((b) => [b.batchId, clone(b)])),
      sales: new Map(dataset.sales.map((s) => [s.saleId, clone(s)])),
      stockMovements: new Map(dataset.stockMovements.map((m) => [m.movementId, clone(m)])),
      alerts: new Map(dataset.alerts.map((a) => [a.alertId, clone(a)])),
      promotions: new Map(dataset.promotions.map((pr) => [pr.promotionId, clone(pr)]))
    });
  }

  _requireShop(shopId) {
    const store = this._shops.get(shopId);
    if (!store) {
      throw new AppError(404, 'SHOP_NOT_FOUND', `Shop "${shopId}" was not found.`);
    }
    return store;
  }

  async _withLock(fn) {
    const next = this._txChain.then(() => fn());
    this._txChain = next.catch(() => {});
    return next;
  }

  async ping() {
    return true;
  }

  async ensureDemoSeeded() {
    if (!this._shops.has(DEMO_SHOP_ID)) {
      this._seedShopSync(DEMO_SHOP_ID, buildDemoDataset());
    }
  }

  async replaceShopDataset(shopId, dataset) {
    return this._withLock(async () => {
      this._seedShopSync(shopId, dataset);
      return clone(dataset.shop);
    });
  }

  async getShop(shopId) {
    const store = this._requireShop(shopId);
    return clone(store.shop);
  }

  async updateShop(shopId, patch) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      store.shop = { ...store.shop, ...clone(patch), updatedAt: new Date().toISOString() };
      return clone(store.shop);
    });
  }

  async listProducts(shopId) {
    const store = this._requireShop(shopId);
    return Array.from(store.products.values()).map(clone);
  }

  async getProduct(shopId, productId) {
    const store = this._requireShop(shopId);
    const product = store.products.get(productId);
    return product ? clone(product) : null;
  }

  async createProduct(shopId, product) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      if (store.products.has(product.productId)) {
        throw new AppError(409, 'DUPLICATE_PRODUCT', 'A product with this ID already exists.');
      }
      store.products.set(product.productId, clone(product));
      return clone(product);
    });
  }

  async updateProduct(shopId, productId, patch) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      const existing = store.products.get(productId);
      if (!existing) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      const updated = { ...existing, ...clone(patch), updatedAt: new Date().toISOString() };
      store.products.set(productId, updated);
      return clone(updated);
    });
  }

  async listBatches(shopId, productId = null) {
    const store = this._requireShop(shopId);
    const items = [];
    for (const batch of store.batches.values()) {
      if (!productId || batch.productId === productId) {
        items.push(clone(batch));
      }
    }
    return items;
  }

  async getBatch(shopId, batchId) {
    const store = this._requireShop(shopId);
    const batch = store.batches.get(batchId);
    return batch ? clone(batch) : null;
  }

  async createBatchWithMovement(shopId, batch, movement) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      if (!store.products.has(batch.productId)) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      store.batches.set(batch.batchId, clone(batch));
      store.stockMovements.set(movement.movementId, clone(movement));
      return { batch: clone(batch), movement: clone(movement) };
    });
  }

  async executeAtomicSale(shopId, { saleId, soldAt, source, notes, buildPlan }) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      const productsById = new Map(
        Array.from(store.products.entries()).map(([id, p]) => [id, clone(p)])
      );
      const batchesByProductId = new Map();
      for (const batch of store.batches.values()) {
        const list = batchesByProductId.get(batch.productId) || [];
        list.push(clone(batch));
        batchesByProductId.set(batch.productId, list);
      }

      const plan = buildPlan({ shop: clone(store.shop), productsById, batchesByProductId });

      const nowIso = new Date().toISOString();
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
          const movement = {
            movementId: `mov-${saleId}-${line.lineId}-${alloc.batchId}`,
            shopId,
            productId: line.productId,
            batchId: alloc.batchId,
            type: 'SALE',
            quantityDelta: -alloc.quantity,
            occurredAt: soldAt,
            reason: notes ? `Sale: ${notes}` : `Sale (${saleId})`,
            referenceId: saleId
          };
          movements.push(movement);
        }
      }

      // Commit atomically (all validations passed)
      for (const [batchId, newRemainingQty] of plan.batchUpdates.entries()) {
        const batch = store.batches.get(batchId);
        store.batches.set(batchId, { ...batch, remainingQty: newRemainingQty, updatedAt: nowIso });
      }
      store.sales.set(saleId, clone(sale));
      for (const mov of movements) {
        store.stockMovements.set(mov.movementId, clone(mov));
      }

      return { sale: clone(sale), movements: clone(movements) };
    });
  }

  async executeAtomicAdjustment(shopId, { movementId, productId, batchId, type, quantityDelta, reason, occurredAt }) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      const product = store.products.get(productId);
      if (!product) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }

      let targetBatch = null;
      if (batchId) {
        targetBatch = store.batches.get(batchId);
        if (!targetBatch || targetBatch.productId !== productId) {
          throw new AppError(404, 'BATCH_NOT_FOUND', 'Target batch not found for this product.');
        }
      } else {
        const productBatches = Array.from(store.batches.values())
          .filter((b) => b.productId === productId)
          .sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1));
        targetBatch = productBatches[0] || null;
        if (!targetBatch) {
          throw new AppError(
            409,
            'NO_BATCH_FOR_ADJUSTMENT',
            'No existing batch found for this product. Receive a batch first.'
          );
        }
      }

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

      const nowIso = new Date().toISOString();
      const updatedBatch = {
        ...targetBatch,
        remainingQty: nextQty,
        status: nextStatus,
        updatedAt: nowIso
      };

      const movement = {
        movementId,
        shopId,
        productId,
        batchId: targetBatch.batchId,
        type,
        quantityDelta,
        occurredAt,
        reason,
        referenceId: targetBatch.batchId
      };

      store.batches.set(targetBatch.batchId, updatedBatch);
      store.stockMovements.set(movementId, movement);

      return { batch: clone(updatedBatch), movement: clone(movement) };
    });
  }

  async listSales(shopId) {
    const store = this._requireShop(shopId);
    return Array.from(store.sales.values())
      .map(clone)
      .sort((a, b) => (a.soldAt < b.soldAt ? 1 : -1));
  }

  async listStockMovements(shopId, productId = null) {
    const store = this._requireShop(shopId);
    return Array.from(store.stockMovements.values())
      .filter((m) => !productId || m.productId === productId)
      .map(clone)
      .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : -1));
  }

  async listAlerts(shopId) {
    const store = this._requireShop(shopId);
    return Array.from(store.alerts.values()).map(clone);
  }

  async saveAlerts(shopId, alertsList) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      store.alerts = new Map(alertsList.map((a) => [a.alertId, clone(a)]));
      return Array.from(store.alerts.values()).map(clone);
    });
  }

  async updateAlert(shopId, alertId, patch) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      const existing = store.alerts.get(alertId);
      if (!existing) {
        throw new AppError(404, 'ALERT_NOT_FOUND', 'Alert not found.');
      }
      const updated = { ...existing, ...clone(patch), updatedAt: new Date().toISOString() };
      store.alerts.set(alertId, updated);
      return clone(updated);
    });
  }

  async listPromotions(shopId) {
    const store = this._requireShop(shopId);
    return Array.from(store.promotions.values())
      .map(clone)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  async getPromotion(shopId, promotionId) {
    const store = this._requireShop(shopId);
    const promo = store.promotions.get(promotionId);
    return promo ? clone(promo) : null;
  }

  async savePromotion(shopId, promotion) {
    return this._withLock(async () => {
      const store = this._requireShop(shopId);
      store.promotions.set(promotion.promotionId, clone(promotion));
      return clone(promotion);
    });
  }
}
