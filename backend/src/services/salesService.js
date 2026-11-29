import crypto from 'node:crypto';
import { toMinorUnits } from '../utils/moneyUtils.js';
import { getShopLocalDate } from '../utils/dateUtils.js';
import { serializeBatch, serializeSale } from '../utils/serializers.js';
import { DEMO_SHOP_ID } from './demoSeedService.js';
import { computeFefoSaleAllocations } from './fefoService.js';

/**
 * Handles atomic FEFO sales recording, stock adjustments, and paginated ledger queries.
 */
export class SalesService {
  constructor(repository, onMutate) {
    this.repo = repository;
    this.onMutate = onMutate;
  }

  async recordSale(shopId = DEMO_SHOP_ID, input) {
    await this.repo.ensureDemoSeeded();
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

    await this.onMutate?.(shopId);
    const products = await this.repo.listProducts(shopId);
    const productsById = new Map(products.map((p) => [p.productId, p]));
    return {
      sale: serializeSale(result.sale, productsById),
      movements: result.movements
    };
  }

  async listSales(shopId = DEMO_SHOP_ID, query) {
    await this.repo.ensureDemoSeeded();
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
    await this.repo.ensureDemoSeeded();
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

    await this.onMutate?.(shopId);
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
    await this.repo.ensureDemoSeeded();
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
}
