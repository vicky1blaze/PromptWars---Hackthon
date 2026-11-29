import { AppError } from '../utils/errors.js';
import { serializeProduct } from '../utils/serializers.js';
import { buildDemoDataset, DEMO_SHOP_ID } from './demoSeedService.js';
import { evaluateShopIntelligence, PRIORITY_RANK } from './intelligenceService.js';
import { reconcileAlerts } from './alertService.js';
import { ProductService } from './productService.js';
import { SalesService } from './salesService.js';

/**
 * Coordinates shop dashboard, configurable thresholds, alert lifecycle, and demo reset,
 * delegating product/batch CRUD and FEFO sales to ProductService and SalesService.
 */
export class ShopService {
  constructor(repository) {
    this.repo = repository;
    const onMutate = (shopId) => this.recalculateAlerts(shopId);
    this.productService = new ProductService(repository, onMutate);
    this.salesService = new SalesService(repository, onMutate);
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
    const alerts = reconcileAlerts({ existingAlerts, productInsights: evaluation.productInsights });
    if (existingAlerts.length === 0 && alerts.length > 0) {
      await this.repo.saveAlerts(shopId, alerts);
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

  listProducts(shopId, query) {
    return this.productService.listProducts(shopId, query);
  }

  getProductDetail(shopId, productId) {
    return this.productService.getProductDetail(shopId, productId);
  }

  createProduct(shopId, input) {
    return this.productService.createProduct(shopId, input);
  }

  updateProduct(shopId, productId, input) {
    return this.productService.updateProduct(shopId, productId, input);
  }

  listProductBatches(shopId, productId) {
    return this.productService.listProductBatches(shopId, productId);
  }

  receiveBatch(shopId, productId, input) {
    return this.productService.receiveBatch(shopId, productId, input);
  }

  recordSale(shopId, input) {
    return this.salesService.recordSale(shopId, input);
  }

  listSales(shopId, query) {
    return this.salesService.listSales(shopId, query);
  }

  recordAdjustment(shopId, input) {
    return this.salesService.recordAdjustment(shopId, input);
  }

  listStockMovements(shopId, query) {
    return this.salesService.listStockMovements(shopId, query);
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
