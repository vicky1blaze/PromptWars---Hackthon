import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { buildDemoDataset, DEMO_SHOP_ID } from '../services/demoSeedService.js';
import { AppError } from '../utils/errors.js';

function initFirestoreDb(env) {
  if (getApps().length === 0) {
    if (env.firebaseServiceAccountJson) {
      const parsed = JSON.parse(env.firebaseServiceAccountJson);
      initializeApp({ credential: cert(parsed) });
    } else if (env.firebaseProjectId && env.firebaseProjectId !== 'your-firebase-project-id') {
      initializeApp({ projectId: env.firebaseProjectId });
    } else {
      initializeApp();
    }
  }
  return getFirestore();
}

/**
 * Firebase Firestore repository enforcing shop-scoped subcollections and atomic transactions.
 */
export class FirestoreRepository {
  constructor(env) {
    this.mode = 'firestore';
    this.db = initFirestoreDb(env);
  }

  _shopRef(shopId) {
    return this.db.collection('shops').doc(shopId);
  }

  _col(shopId, name) {
    return this._shopRef(shopId).collection(name);
  }

  async ping() {
    await this._shopRef(DEMO_SHOP_ID).get();
    return true;
  }

  async ensureDemoSeeded() {
    const snap = await this._shopRef(DEMO_SHOP_ID).get();
    if (!snap.exists) {
      await this.replaceShopDataset(DEMO_SHOP_ID, buildDemoDataset());
    }
  }

  async replaceShopDataset(shopId, dataset) {
    const collections = [
      'products',
      'batches',
      'sales',
      'stockMovements',
      'alerts',
      'promotions'
    ];

    for (const colName of collections) {
      const existing = await this._col(shopId, colName).get();
      if (!existing.empty) {
        for (let i = 0; i < existing.docs.length; i += 400) {
          const batch = this.db.batch();
          for (const doc of existing.docs.slice(i, i + 400)) {
            batch.delete(doc.ref);
          }
          await batch.commit();
        }
      }
    }

    await this._shopRef(shopId).set(dataset.shop);

    const writeGroup = async (colName, items, idKey) => {
      for (let i = 0; i < items.length; i += 400) {
        const batch = this.db.batch();
        for (const item of items.slice(i, i + 400)) {
          batch.set(this._col(shopId, colName).doc(item[idKey]), item);
        }
        await batch.commit();
      }
    };

    await writeGroup('products', dataset.products, 'productId');
    await writeGroup('batches', dataset.batches, 'batchId');
    await writeGroup('sales', dataset.sales, 'saleId');
    await writeGroup('stockMovements', dataset.stockMovements, 'movementId');
    await writeGroup('alerts', dataset.alerts, 'alertId');
    await writeGroup('promotions', dataset.promotions, 'promotionId');

    return dataset.shop;
  }

  async getShop(shopId) {
    const snap = await this._shopRef(shopId).get();
    if (!snap.exists) {
      throw new AppError(404, 'SHOP_NOT_FOUND', `Shop "${shopId}" was not found.`);
    }
    return snap.data();
  }

  async updateShop(shopId, patch) {
    const ref = this._shopRef(shopId);
    const updated = { ...patch, updatedAt: new Date().toISOString() };
    await ref.set(updated, { merge: true });
    const snap = await ref.get();
    return snap.data();
  }

  async listProducts(shopId) {
    const snap = await this._col(shopId, 'products').get();
    return snap.docs.map((d) => d.data());
  }

  async getProduct(shopId, productId) {
    const snap = await this._col(shopId, 'products').doc(productId).get();
    return snap.exists ? snap.data() : null;
  }

  async createProduct(shopId, product) {
    const ref = this._col(shopId, 'products').doc(product.productId);
    await this.db.runTransaction(async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists) {
        throw new AppError(409, 'DUPLICATE_PRODUCT', 'A product with this ID already exists.');
      }
      tx.set(ref, product);
    });
    return product;
  }

  async updateProduct(shopId, productId, patch) {
    const ref = this._col(shopId, 'products').doc(productId);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      const updated = { ...snap.data(), ...patch, updatedAt: new Date().toISOString() };
      tx.set(ref, updated);
      return updated;
    });
  }

  async listBatches(shopId, productId = null) {
    const col = this._col(shopId, 'batches');
    const snap = productId
      ? await col.where('productId', '==', productId).get()
      : await col.get();
    return snap.docs.map((d) => d.data());
  }

  async getBatch(shopId, batchId) {
    const snap = await this._col(shopId, 'batches').doc(batchId).get();
    return snap.exists ? snap.data() : null;
  }

  async createBatchWithMovement(shopId, batch, movement) {
    const prodRef = this._col(shopId, 'products').doc(batch.productId);
    const batchRef = this._col(shopId, 'batches').doc(batch.batchId);
    const movRef = this._col(shopId, 'stockMovements').doc(movement.movementId);

    await this.db.runTransaction(async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      tx.set(batchRef, batch);
      tx.set(movRef, movement);
    });

    return { batch, movement };
  }

  async executeAtomicSale(shopId, { saleId, soldAt, source, notes, buildPlan }) {
    return this.db.runTransaction(async (tx) => {
      const shopSnap = await tx.get(this._shopRef(shopId));
      if (!shopSnap.exists) {
        throw new AppError(404, 'SHOP_NOT_FOUND', `Shop "${shopId}" was not found.`);
      }

      const [productsSnap, batchesSnap] = await Promise.all([
        tx.get(this._col(shopId, 'products')),
        tx.get(this._col(shopId, 'batches'))
      ]);

      const productsById = new Map(productsSnap.docs.map((d) => [d.id, d.data()]));
      const batchesByProductId = new Map();
      const batchRefsById = new Map();
      const batchDataById = new Map();

      for (const doc of batchesSnap.docs) {
        const b = doc.data();
        batchRefsById.set(doc.id, doc.ref);
        batchDataById.set(doc.id, b);
        const list = batchesByProductId.get(b.productId) || [];
        list.push(b);
        batchesByProductId.set(b.productId, list);
      }

      const plan = buildPlan({ shop: shopSnap.data(), productsById, batchesByProductId });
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

      for (const [batchId, newRemainingQty] of plan.batchUpdates.entries()) {
        tx.update(batchRefsById.get(batchId), {
          remainingQty: newRemainingQty,
          updatedAt: nowIso
        });
      }
      tx.set(this._col(shopId, 'sales').doc(saleId), sale);
      for (const mov of movements) {
        tx.set(this._col(shopId, 'stockMovements').doc(mov.movementId), mov);
      }

      return { sale, movements };
    });
  }

  async executeAtomicAdjustment(shopId, { movementId, productId, batchId, type, quantityDelta, reason, occurredAt }) {
    return this.db.runTransaction(async (tx) => {
      const prodSnap = await tx.get(this._col(shopId, 'products').doc(productId));
      if (!prodSnap.exists) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }

      let targetBatch = null;
      let targetRef = null;
      if (batchId) {
        targetRef = this._col(shopId, 'batches').doc(batchId);
        const batchSnap = await tx.get(targetRef);
        if (!batchSnap.exists || batchSnap.data().productId !== productId) {
          throw new AppError(404, 'BATCH_NOT_FOUND', 'Target batch not found for this product.');
        }
        targetBatch = batchSnap.data();
      } else {
        const batchesSnap = await tx.get(
          this._col(shopId, 'batches').where('productId', '==', productId)
        );
        const sorted = batchesSnap.docs
          .map((d) => ({ ref: d.ref, data: d.data() }))
          .sort((a, b) => (a.data.receivedAt < b.data.receivedAt ? 1 : -1));
        if (sorted.length === 0) {
          throw new AppError(
            409,
            'NO_BATCH_FOR_ADJUSTMENT',
            'No existing batch found for this product. Receive a batch first.'
          );
        }
        targetBatch = sorted[0].data;
        targetRef = sorted[0].ref;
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

      tx.set(targetRef, updatedBatch);
      tx.set(this._col(shopId, 'stockMovements').doc(movementId), movement);

      return { batch: updatedBatch, movement };
    });
  }

  async listSales(shopId) {
    const snap = await this._col(shopId, 'sales').orderBy('soldAt', 'desc').get();
    return snap.docs.map((d) => d.data());
  }

  async listStockMovements(shopId, productId = null) {
    const col = this._col(shopId, 'stockMovements');
    const snap = await col.orderBy('occurredAt', 'desc').get();
    const docs = snap.docs.map((d) => d.data());
    return productId ? docs.filter((m) => m.productId === productId) : docs;
  }

  async listAlerts(shopId) {
    const snap = await this._col(shopId, 'alerts').get();
    return snap.docs.map((d) => d.data());
  }

  async saveAlerts(shopId, alertsList) {
    const existing = await this._col(shopId, 'alerts').get();
    const incomingIds = new Set(alertsList.map((a) => a.alertId));

    const batch = this.db.batch();
    for (const doc of existing.docs) {
      if (!incomingIds.has(doc.id)) {
        batch.delete(doc.ref);
      }
    }
    for (const alert of alertsList) {
      batch.set(this._col(shopId, 'alerts').doc(alert.alertId), alert);
    }
    await batch.commit();
    return alertsList;
  }

  async updateAlert(shopId, alertId, patch) {
    const ref = this._col(shopId, 'alerts').doc(alertId);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw new AppError(404, 'ALERT_NOT_FOUND', 'Alert not found.');
      }
      const updated = { ...snap.data(), ...patch, updatedAt: new Date().toISOString() };
      tx.set(ref, updated);
      return updated;
    });
  }

  async listPromotions(shopId) {
    const snap = await this._col(shopId, 'promotions').orderBy('createdAt', 'desc').get();
    return snap.docs.map((d) => d.data());
  }

  async getPromotion(shopId, promotionId) {
    const snap = await this._col(shopId, 'promotions').doc(promotionId).get();
    return snap.exists ? snap.data() : null;
  }

  async savePromotion(shopId, promotion) {
    await this._col(shopId, 'promotions').doc(promotion.promotionId).set(promotion);
    return promotion;
  }
}
