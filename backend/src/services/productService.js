import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { toMinorUnits } from '../utils/moneyUtils.js';
import { getShopLocalDate } from '../utils/dateUtils.js';
import { serializeBatch, serializeProduct } from '../utils/serializers.js';
import { DEMO_SHOP_ID } from './demoSeedService.js';
import { evaluateShopIntelligence, PRIORITY_RANK } from './intelligenceService.js';

/**
 * Handles product master CRUD, filtering, batch receipt, and per-product inspection.
 */
export class ProductService {
  constructor(repository, onMutate) {
    this.repo = repository;
    this.onMutate = onMutate;
  }

  async listProducts(shopId = DEMO_SHOP_ID, query) {
    await this.repo.ensureDemoSeeded();
    const [shop, products, batches, sales] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.listProducts(shopId),
      this.repo.listBatches(shopId),
      this.repo.listSales(shopId)
    ]);

    const shopLocalToday = getShopLocalDate(shop.timezone);
    const evaluation = evaluateShopIntelligence({ shop, products, batches, sales });

    const enriched = products.map((product) =>
      serializeProduct(product, evaluation.insightsByProductId.get(product.productId) || null)
    );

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
    await this.repo.ensureDemoSeeded();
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
    await this.repo.ensureDemoSeeded();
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
    await this.onMutate?.(shopId);
    return serializeProduct(product);
  }

  async updateProduct(shopId = DEMO_SHOP_ID, productId, input) {
    await this.repo.ensureDemoSeeded();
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
    await this.onMutate?.(shopId);
    return serializeProduct(updated);
  }

  async listProductBatches(shopId = DEMO_SHOP_ID, productId) {
    await this.repo.ensureDemoSeeded();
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
    await this.repo.ensureDemoSeeded();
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
    await this.onMutate?.(shopId);
    const todayLocal = getShopLocalDate(shop.timezone);
    return { batch: serializeBatch(batch, product, todayLocal), movement };
  }
}
