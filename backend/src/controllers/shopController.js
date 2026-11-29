import { formatSuccess } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { DEMO_SHOP_ID } from '../services/demoSeedService.js';

/**
 * Creates thin HTTP controllers for dashboard, inventory, sales, alerts, and demo reset.
 */
export function createShopController({ shopService }) {
  return {
    getDashboard: asyncHandler(async (_req, res) => {
      const data = await shopService.getDashboard(DEMO_SHOP_ID);
      res.json(formatSuccess(data));
    }),

    getSettings: asyncHandler(async (_req, res) => {
      const data = await shopService.getSettings(DEMO_SHOP_ID);
      res.json(formatSuccess(data));
    }),

    updateSettings: asyncHandler(async (req, res) => {
      const data = await shopService.updateSettings(DEMO_SHOP_ID, req.body);
      res.json(formatSuccess(data));
    }),

    listProducts: asyncHandler(async (req, res) => {
      const data = await shopService.listProducts(DEMO_SHOP_ID, req.query);
      res.json(formatSuccess(data));
    }),

    createProduct: asyncHandler(async (req, res) => {
      const product = await shopService.createProduct(DEMO_SHOP_ID, req.body);
      res.status(201).json(formatSuccess(product));
    }),

    getProductDetail: asyncHandler(async (req, res) => {
      const detail = await shopService.getProductDetail(DEMO_SHOP_ID, req.params.id);
      res.json(formatSuccess(detail));
    }),

    updateProduct: asyncHandler(async (req, res) => {
      const updated = await shopService.updateProduct(DEMO_SHOP_ID, req.params.id, req.body);
      res.json(formatSuccess(updated));
    }),

    listProductBatches: asyncHandler(async (req, res) => {
      const batches = await shopService.listProductBatches(DEMO_SHOP_ID, req.params.id);
      res.json(formatSuccess(batches));
    }),

    receiveBatch: asyncHandler(async (req, res) => {
      const created = await shopService.receiveBatch(DEMO_SHOP_ID, req.params.id, req.body);
      res.status(201).json(formatSuccess(created));
    }),

    listSales: asyncHandler(async (req, res) => {
      const data = await shopService.listSales(DEMO_SHOP_ID, req.query);
      res.json(formatSuccess(data));
    }),

    recordSale: asyncHandler(async (req, res) => {
      const created = await shopService.recordSale(DEMO_SHOP_ID, req.body);
      res.status(201).json(formatSuccess(created));
    }),

    listStockMovements: asyncHandler(async (req, res) => {
      const data = await shopService.listStockMovements(DEMO_SHOP_ID, req.query);
      res.json(formatSuccess(data));
    }),

    recordAdjustment: asyncHandler(async (req, res) => {
      const created = await shopService.recordAdjustment(DEMO_SHOP_ID, req.body);
      res.status(201).json(formatSuccess(created));
    }),

    listAlerts: asyncHandler(async (req, res) => {
      const data = await shopService.listAlerts(DEMO_SHOP_ID, req.query);
      res.json(formatSuccess(data));
    }),

    updateAlertStatus: asyncHandler(async (req, res) => {
      const updated = await shopService.updateAlertStatus(DEMO_SHOP_ID, req.params.id, req.body);
      res.json(formatSuccess(updated));
    }),

    recalculateIntelligence: asyncHandler(async (_req, res) => {
      const { evaluation, alerts } = await shopService.recalculateAlerts(DEMO_SHOP_ID);
      res.json(
        formatSuccess({
          shopLocalToday: evaluation.shopLocalToday,
          summary: evaluation.summary,
          alertCount: alerts.length
        })
      );
    }),

    resetDemoData: asyncHandler(async (_req, res) => {
      const data = await shopService.resetDemoData(DEMO_SHOP_ID);
      res.json(formatSuccess(data));
    })
  };
}
