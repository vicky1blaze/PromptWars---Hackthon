import { Router } from 'express';
import { sendJson } from '../utils/errors.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { DEMO_SHOP_ID } from '../services/demoSeedService.js';
import {
  adjustmentCreateSchema,
  batchCreateSchema,
  idParamSchema,
  paginationQuerySchema,
  productCreateSchema,
  productQuerySchema,
  productUpdateSchema,
  saleCreateSchema,
  shopSettingsUpdateSchema
} from '../schemas/inventorySchemas.js';
import {
  alertQuerySchema,
  alertUpdateSchema,
  demoResetSchema
} from '../schemas/alertPromoSchemas.js';

/**
 * Registers REST API routes for dashboard, inventory, sales, alerts, and demo reset.
 */
export function createShopRouter({ shopService, productService, salesService }) {
  const router = Router();

  const demoResetLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 10,
    message: 'Too many demo reset requests. Please wait a minute.'
  });

  const recalcLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    message: 'Too many recalculation requests. Please wait a moment.'
  });

  router.get('/dashboard', sendJson(200, () => shopService.getDashboard(DEMO_SHOP_ID)));
  router.get('/settings', sendJson(200, () => shopService.getSettings(DEMO_SHOP_ID)));
  router.patch(
    '/settings',
    validateRequest({ body: shopSettingsUpdateSchema }),
    sendJson(200, (req) => shopService.updateSettings(DEMO_SHOP_ID, req.body))
  );

  router.get(
    '/products',
    validateRequest({ query: productQuerySchema }),
    sendJson(200, (req) => productService.listProducts(DEMO_SHOP_ID, req.query))
  );
  router.post(
    '/products',
    validateRequest({ body: productCreateSchema }),
    sendJson(201, (req) => productService.createProduct(DEMO_SHOP_ID, req.body))
  );
  router.get(
    '/products/:id',
    validateRequest({ params: idParamSchema }),
    sendJson(200, (req) => productService.getProductDetail(DEMO_SHOP_ID, req.params.id))
  );
  router.patch(
    '/products/:id',
    validateRequest({ params: idParamSchema, body: productUpdateSchema }),
    sendJson(200, (req) => productService.updateProduct(DEMO_SHOP_ID, req.params.id, req.body))
  );

  router.get(
    '/products/:id/batches',
    validateRequest({ params: idParamSchema }),
    sendJson(200, (req) => productService.listProductBatches(DEMO_SHOP_ID, req.params.id))
  );
  router.post(
    '/products/:id/batches',
    validateRequest({ params: idParamSchema, body: batchCreateSchema }),
    sendJson(201, (req) => productService.receiveBatch(DEMO_SHOP_ID, req.params.id, req.body))
  );

  router.get(
    '/sales',
    validateRequest({ query: paginationQuerySchema }),
    sendJson(200, (req) => salesService.listSales(DEMO_SHOP_ID, req.query))
  );
  router.post(
    '/sales',
    validateRequest({ body: saleCreateSchema }),
    sendJson(201, (req) => salesService.recordSale(DEMO_SHOP_ID, req.body))
  );

  router.get(
    '/stock-movements',
    validateRequest({ query: paginationQuerySchema }),
    sendJson(200, (req) => salesService.listStockMovements(DEMO_SHOP_ID, req.query))
  );
  router.post(
    '/stock-movements/adjustments',
    validateRequest({ body: adjustmentCreateSchema }),
    sendJson(201, (req) => salesService.recordAdjustment(DEMO_SHOP_ID, req.body))
  );

  router.get(
    '/alerts',
    validateRequest({ query: alertQuerySchema }),
    sendJson(200, (req) => shopService.listAlerts(DEMO_SHOP_ID, req.query))
  );
  router.patch(
    '/alerts/:id',
    validateRequest({ params: idParamSchema, body: alertUpdateSchema }),
    sendJson(200, (req) => shopService.updateAlertStatus(DEMO_SHOP_ID, req.params.id, req.body))
  );

  router.post(
    '/intelligence/recalculate',
    recalcLimiter,
    sendJson(200, async () => {
      const { evaluation, alerts } = await shopService.recalculateAlerts(DEMO_SHOP_ID);
      return {
        shopLocalToday: evaluation.shopLocalToday,
        summary: evaluation.summary,
        alertCount: alerts.length
      };
    })
  );

  router.post(
    '/demo/reset',
    demoResetLimiter,
    validateRequest({ body: demoResetSchema }),
    sendJson(200, () => shopService.resetDemoData(DEMO_SHOP_ID))
  );

  return router;
}
