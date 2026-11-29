import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { fromMinorUnits, toMinorUnits } from '../utils/moneyUtils.js';
import { getShopLocalDate } from '../utils/dateUtils.js';
import { buildDemoDataset, DEMO_SHOP_ID } from './demoSeedService.js';
import { computeFefoSaleAllocations, isBatchExpired } from './fefoService.js';
import { evaluateShopIntelligence, PRIORITY_RANK } from './intelligenceService.js';
import { reconcileAlerts } from './alertService.js';

function serializeProduct(product, insight = null) {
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

function serializeBatch(batch, product, shopLocalToday) {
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

function serializeSale(sale, productsById) {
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

/**
 * Coordinates inventory CRUD, FEFO sales, stock ledger adjustments,
 * deterministic intelligence recalculation, and demo resets.
 */
export class ShopService {
  constructor(repository) {
    this.repo = repository;
  }

  async ensureInitialized() {
    await this.repo.ensureDemoSeeded();
  }

  async recalculateAlerts(shopId = DEMO_SHOP_ID) {
    const [shop, products, batches, sales, existingAlerts] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.listProducts(shopId),
      this.repo.listBatches(shopId),
      this.repo.listSales(shopId),
      this.repo.listAlerts(shopId)
    ]);

    const evaluation = evaluateShopIntelligence({ shop, products, batches, sales });
    const reconciled = reconcileAlerts({
      existingAlerts,
      productInsights: evaluation.productInsights
    });
    await this.repo.saveAlerts(shopId, reconciled);
    return { shop, evaluation, alerts: reconciled };
  }

  async getDashboard(shopId = DEMO_SHOP_ID) {
    await this.ensureInitialized();
    const [shop, products, batches, sales, existingAlerts] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.listProducts(shopId),
      this.repo.listBatches(shopId),
      this.repo.listSales(shopId),
      this.repo.listAlerts(shopId)
    ]);

    const evaluation = evaluateShopIntelligence({ shop, products, batches, sales });
    let alerts = existingAlerts;
    if (existingAlerts.length === 0) {
      alerts = reconcileAlerts({ existingAlerts, productInsights: evaluation.productInsights });
      await this.repo.saveAlerts(shopId, alerts);
    } else {
      // Refresh non-persisted live alert projection on read while keeping persisted status
      alerts = reconcileAlerts({ existingAlerts, productInsights: evaluation.productInsights });
    }

    const activeAlerts = alerts.filter((a) => a.status === 'OPEN');
    const criticalHighCount = activeAlerts.filter(
      (a) => a.priority === 'CRITICAL' || a.priority === 'HIGH'
    ).length;

    const statusBreakdown = [
      {
        status: 'Critical Risk',
        count: evaluation.productInsights.filter((x) => x.insight.highestPriority === 'CRITICAL')
          .length
      },
      {
        status: 'High Attention',
        count: evaluation.productInsights.filter((x) => x.insight.highestPriority === 'HIGH')
          .length
      },
      {
        status: 'Medium Review',
        count: evaluation.productInsights.filter((x) => x.insight.highestPriority === 'MEDIUM')
          .length
      },
      {
        status: 'Healthy / Normal',
        count: evaluation.productInsights.filter((x) => x.insight.highestPriority === 'LOW')
          .length
      }
    ];

    const promotionOpportunities = evaluation.productInsights
      .filter((x) => x.insight.promoRecommended)
      .sort(
        (a, b) =>
          (PRIORITY_RANK[b.insight.highestPriority] || 0) -
          (PRIORITY_RANK[a.insight.highestPriority] || 0)
      )
      .slice(0, 8)
      .map(({ product, insight }) => ({
        ...serializeProduct(product, insight),
        primaryReason: insight.conditions[0]?.title || 'Eligible stock opportunity'
      }));

    return {
      shop,
      shopLocalToday: evaluation.shopLocalToday,
      kpis: {
        ...evaluation.summary,
        openAlertCount: activeAlerts.length,
        criticalHighAlertCount: criticalHighCount
      },
      statusBreakdown,
      priorityAlerts: activeAlerts.slice(0, 8),
      promotionOpportunities
    };
  }

  async getSettings(shopId = DEMO_SHOP_ID) {
    await this.ensureInitialized();
    return this.repo.getShop(shopId);
  }

  async updateSettings(shopId = DEMO_SHOP_ID, input) {
    await this.ensureInitialized();
    const current = await this.repo.getShop(shopId);
    if (
      input.expiryCriticalDays !== undefined &&
      input.expiryWarningDays === undefined &&
      input.expiryCriticalDays > current.expiryWarningDays
    ) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Critical expiry window cannot exceed warning expiry window.',
        { expiryCriticalDays: 'Must be <= warning expiry days.' }
      );
    }
    if (
      input.expiryWarningDays !== undefined &&
      input.expiryCriticalDays === undefined &&
      current.expiryCriticalDays > input.expiryWarningDays
    ) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Warning expiry window cannot be smaller than critical expiry window.',
        { expiryWarningDays: 'Must be >= critical expiry days.' }
      );
    }

    const updatedShop = await this.repo.updateShop(shopId, input);
    await this.recalculateAlerts(shopId);
    return updatedShop;
  }

  async listProducts(shopId = DEMO_SHOP_ID, query) {
    await this.ensureInitialized();
    const [shop, products, batches, sales] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.listProducts(shopId),
      this.repo.listBatches(shopId),
      this.repo.listSales(shopId)
    ]);

    const shopLocalToday = getShopLocalDate(shop.timezone);
    const evaluation = evaluateShopIntelligence({ shop, products, batches, sales });

    const enriched = products.map((product) => {
      const insight = evaluation.insightsByProductId.get(product.productId) || null;
      return serializeProduct(product, insight);
    });

    const searchLower = (query.search || '').toLowerCase();
    const filtered = enriched.filter((item) => {
      if (query.active === 'true' && !item.active) return false;
      if (query.active === 'false' && item.active) return false;
      if (query.category && item.category !== query.category) return false;
      if (searchLower) {
        const hay = `${item.name} ${item.category} ${item.brand}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      if (query.priority && item.intelligence?.highestPriority !== query.priority) return false;
      if (query.condition) {
        const hasCond = item.intelligence?.conditions?.some(
          (c) => c.conditionType === query.condition
        );
        if (!hasCond) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const rankA = PRIORITY_RANK[a.intelligence?.highestPriority] || 0;
      const rankB = PRIORITY_RANK[b.intelligence?.highestPriority] || 0;
      if (rankB !== rankA) return rankB - rankA;
      return a.name.localeCompare(b.name);
    });

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const items = filtered.slice(start, start + query.limit);

    const categories = Array.from(new Set(products.map((p) => p.category))).sort();

    return {
      items,
      categories,
      shopLocalToday,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async getProductDetail(shopId = DEMO_SHOP_ID, productId) {
    await this.ensureInitialized();
    const [shop, product, batches, sales, movements] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.getProduct(shopId, productId),
      this.repo.listBatches(shopId, productId),
      this.repo.listSales(shopId),
      this.repo.listStockMovements(shopId, productId)
    ]);

    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    }

    const evaluation = evaluateShopIntelligence({
      shop,
      products: [product],
      batches,
      sales
    });
    const insight = evaluation.insightsByProductId.get(productId) || null;

    return {
      product: serializeProduct(product, insight),
      batches: batches
        .map((b) => serializeBatch(b, product, evaluation.shopLocalToday))
        .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31')),
      recentMovements: movements.slice(0, 25)
    };
  }

  async createProduct(shopId = DEMO_SHOP_ID, input) {
    await this.ensureInitialized();
    const nowIso = new Date().toISOString();
    const productId = `prod-${crypto.randomUUID().slice(0, 8)}`;

    const product = {
      productId,
      shopId,
      name: input.name,
      category: input.category,
      brand: input.brand || '',
      unit: input.unit,
      expiryTracked: input.expiryTracked,
      sellingPricePaise: toMinorUnits(input.sellingPrice),
      purchaseCostRefPaise: toMinorUnits(input.purchaseCostRef),
      minimumSellingPricePaise: toMinorUnits(input.minimumSellingPrice),
      maxDiscountPercent: input.maxDiscountPercent ?? null,
      minimumStock: input.minimumStock,
      targetCoverageDays: input.targetCoverageDays ?? null,
      maxStockThreshold: input.maxStockThreshold ?? null,
      replenishmentLeadDays: input.replenishmentLeadDays ?? null,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    await this.repo.createProduct(shopId, product);
    await this.recalculateAlerts(shopId);
    return serializeProduct(product);
  }

  async updateProduct(shopId = DEMO_SHOP_ID, productId, input) {
    await this.ensureInitialized();
    const existing = await this.repo.getProduct(shopId, productId);
    if (!existing) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    }

    const nextSellingPaise =
      input.sellingPrice !== undefined
        ? toMinorUnits(input.sellingPrice)
        : existing.sellingPricePaise;
    const nextMinSellingPaise =
      input.minimumSellingPrice !== undefined
        ? toMinorUnits(input.minimumSellingPrice)
        : existing.minimumSellingPricePaise;

    if (
      nextMinSellingPaise !== null &&
      nextMinSellingPaise !== undefined &&
      nextMinSellingPaise > nextSellingPaise
    ) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Minimum selling price cannot exceed selling price.',
        { minimumSellingPrice: 'Must be <= selling price.' }
      );
    }

    const patch = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.brand !== undefined ? { brand: input.brand } : {}),
      ...(input.unit !== undefined ? { unit: input.unit } : {}),
      ...(input.expiryTracked !== undefined ? { expiryTracked: input.expiryTracked } : {}),
      ...(input.sellingPrice !== undefined ? { sellingPricePaise: nextSellingPaise } : {}),
      ...(input.purchaseCostRef !== undefined
        ? { purchaseCostRefPaise: toMinorUnits(input.purchaseCostRef) }
        : {}),
      ...(input.minimumSellingPrice !== undefined
        ? { minimumSellingPricePaise: nextMinSellingPaise }
        : {}),
      ...(input.maxDiscountPercent !== undefined
        ? { maxDiscountPercent: input.maxDiscountPercent }
        : {}),
      ...(input.minimumStock !== undefined ? { minimumStock: input.minimumStock } : {}),
      ...(input.targetCoverageDays !== undefined
        ? { targetCoverageDays: input.targetCoverageDays }
        : {}),
      ...(input.maxStockThreshold !== undefined
        ? { maxStockThreshold: input.maxStockThreshold }
        : {}),
      ...(input.replenishmentLeadDays !== undefined
        ? { replenishmentLeadDays: input.replenishmentLeadDays }
        : {}),
      ...(input.active !== undefined ? { active: input.active } : {})
    };

    const updated = await this.repo.updateProduct(shopId, productId, patch);
    await this.recalculateAlerts(shopId);
    return serializeProduct(updated);
  }

  async listProductBatches(shopId = DEMO_SHOP_ID, productId) {
    await this.ensureInitialized();
    const [shop, product, batches] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.getProduct(shopId, productId),
      this.repo.listBatches(shopId, productId)
    ]);
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    }
    const todayLocal = getShopLocalDate(shop.timezone);
    return batches
      .map((b) => serializeBatch(b, product, todayLocal))
      .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31'));
  }

  async receiveBatch(shopId = DEMO_SHOP_ID, productId, input) {
    await this.ensureInitialized();
    const [shop, product] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.getProduct(shopId, productId)
    ]);
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    }

    if (product.expiryTracked && !input.expiryDate) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Expiry date is required for expiry-tracked products.',
        { expiryDate: 'Provide an expiry date for this expiry-tracked product.' }
      );
    }

    const nowIso = new Date().toISOString();
    const batchId = `batch-${crypto.randomUUID().slice(0, 8)}`;
    const lotCode = input.lotCode || `LOT-${batchId.slice(-4).toUpperCase()}`;

    const batch = {
      batchId,
      shopId,
      productId,
      lotCode,
      receivedAt: input.receivedAt,
      expiryDate: product.expiryTracked ? input.expiryDate : null,
      receivedQty: input.receivedQty,
      remainingQty: input.receivedQty,
      unitCostPaise:
        input.unitCost !== null && input.unitCost !== undefined
          ? toMinorUnits(input.unitCost)
          : product.purchaseCostRefPaise,
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso
    };

    const movement = {
      movementId: `mov-${crypto.randomUUID().slice(0, 8)}`,
      shopId,
      productId,
      batchId,
      type: 'RECEIPT',
      quantityDelta: input.receivedQty,
      occurredAt: nowIso,
      reason: `Batch received (${lotCode})`,
      referenceId: batchId
    };

    await this.repo.createBatchWithMovement(shopId, batch, movement);
    await this.recalculateAlerts(shopId);
    const todayLocal = getShopLocalDate(shop.timezone);
    return { batch: serializeBatch(batch, product, todayLocal), movement };
  }

  async recordSale(shopId = DEMO_SHOP_ID, input) {
    await this.ensureInitialized();
    const saleId = `sale-${crypto.randomUUID().slice(0, 8)}`;
    const soldAt = input.soldAt || new Date().toISOString();

    const normalizedLines = input.lines.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      ...(line.unitSellingPrice !== undefined
        ? { unitSellingPricePaise: toMinorUnits(line.unitSellingPrice) }
        : {})
    }));

    const result = await this.repo.executeAtomicSale(shopId, {
      saleId,
      soldAt,
      source: input.source || 'MANUAL_ENTRY',
      notes: input.notes || '',
      buildPlan({ shop, productsById, batchesByProductId }) {
        const shopLocalToday = getShopLocalDate(shop.timezone);
        return computeFefoSaleAllocations({
          lines: normalizedLines,
          productsById,
          batchesByProductId,
          shopLocalToday
        });
      }
    });

    await this.recalculateAlerts(shopId);
    const products = await this.repo.listProducts(shopId);
    const productsById = new Map(products.map((p) => [p.productId, p]));
    return {
      sale: serializeSale(result.sale, productsById),
      movements: result.movements
    };
  }

  async listSales(shopId = DEMO_SHOP_ID, query) {
    await this.ensureInitialized();
    const [sales, products] = await Promise.all([
      this.repo.listSales(shopId),
      this.repo.listProducts(shopId)
    ]);
    const productsById = new Map(products.map((p) => [p.productId, p]));

    const filtered = query.productId
      ? sales.filter((s) => s.lines?.some((l) => l.productId === query.productId))
      : sales;

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const items = filtered
      .slice(start, start + query.limit)
      .map((s) => serializeSale(s, productsById));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async recordAdjustment(shopId = DEMO_SHOP_ID, input) {
    await this.ensureInitialized();
    const movementId = `mov-${crypto.randomUUID().slice(0, 8)}`;
    const occurredAt = new Date().toISOString();

    const result = await this.repo.executeAtomicAdjustment(shopId, {
      movementId,
      productId: input.productId,
      batchId: input.batchId,
      type: input.type,
      quantityDelta: input.quantityDelta,
      reason: input.reason,
      occurredAt
    });

    await this.recalculateAlerts(shopId);
    const [shop, product] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.getProduct(shopId, input.productId)
    ]);
    const todayLocal = getShopLocalDate(shop.timezone);
    return {
      batch: serializeBatch(result.batch, product, todayLocal),
      movement: result.movement
    };
  }

  async listStockMovements(shopId = DEMO_SHOP_ID, query) {
    await this.ensureInitialized();
    const [movements, products] = await Promise.all([
      this.repo.listStockMovements(shopId, query.productId || null),
      this.repo.listProducts(shopId)
    ]);
    const productsById = new Map(products.map((p) => [p.productId, p]));

    const total = movements.length;
    const start = (query.page - 1) * query.limit;
    const items = movements.slice(start, start + query.limit).map((m) => ({
      ...m,
      productName: productsById.get(m.productId)?.name || m.productId
    }));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async listAlerts(shopId = DEMO_SHOP_ID, query) {
    await this.ensureInitialized();
    const [shop, products, batches, sales, existingAlerts] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.listProducts(shopId),
      this.repo.listBatches(shopId),
      this.repo.listSales(shopId),
      this.repo.listAlerts(shopId)
    ]);
    const evaluation = evaluateShopIntelligence({ shop, products, batches, sales });
    const alerts = reconcileAlerts({ existingAlerts, productInsights: evaluation.productInsights });
    if (existingAlerts.length === 0 && alerts.length > 0) {
      await this.repo.saveAlerts(shopId, alerts);
    }

    const filtered = alerts.filter((a) => {
      if (query.priority && a.priority !== query.priority) return false;
      if (query.conditionType && a.conditionType !== query.conditionType) return false;
      if (query.productId && a.productId !== query.productId) return false;
      if (query.status && query.status !== 'ALL' && a.status !== query.status) return false;
      return true;
    });

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    return {
      items: filtered.slice(start, start + query.limit),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async updateAlertStatus(shopId = DEMO_SHOP_ID, alertId, input) {
    await this.ensureInitialized();
    return this.repo.updateAlert(shopId, alertId, {
      status: input.status,
      statusNote: input.statusNote || ''
    });
  }

  async resetDemoData(shopId = DEMO_SHOP_ID) {
    const dataset = buildDemoDataset();
    await this.repo.replaceShopDataset(shopId, dataset);
    await this.recalculateAlerts(shopId);
    return { reset: true, shopId, productCount: dataset.products.length };
  }
}
