import { Router } from 'express';
import { validateRequest } from '../middleware/validateRequest.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { createShopController } from '../controllers/shopController.js';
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
export function createShopRouter({ shopService }) {
  const router = Router();
  const controller = createShopController({ shopService });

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

  router.get('/dashboard', controller.getDashboard);
  router.get('/settings', controller.getSettings);
  router.patch('/settings', validateRequest({ body: shopSettingsUpdateSchema }), controller.updateSettings);

  router.get('/products', validateRequest({ query: productQuerySchema }), controller.listProducts);
  router.post('/products', validateRequest({ body: productCreateSchema }), controller.createProduct);
  router.get('/products/:id', validateRequest({ params: idParamSchema }), controller.getProductDetail);
  router.patch(
    '/products/:id',
    validateRequest({ params: idParamSchema, body: productUpdateSchema }),
    controller.updateProduct
  );

  router.get('/products/:id/batches', validateRequest({ params: idParamSchema }), controller.listProductBatches);
  router.post(
    '/products/:id/batches',
    validateRequest({ params: idParamSchema, body: batchCreateSchema }),
    controller.receiveBatch
  );

  router.get('/sales', validateRequest({ query: paginationQuerySchema }), controller.listSales);
  router.post('/sales', validateRequest({ body: saleCreateSchema }), controller.recordSale);

  router.get('/stock-movements', validateRequest({ query: paginationQuerySchema }), controller.listStockMovements);
  router.post(
    '/stock-movements/adjustments',
    validateRequest({ body: adjustmentCreateSchema }),
    controller.recordAdjustment
  );

  router.get('/alerts', validateRequest({ query: alertQuerySchema }), controller.listAlerts);
  router.patch(
    '/alerts/:id',
    validateRequest({ params: idParamSchema, body: alertUpdateSchema }),
    controller.updateAlertStatus
  );

  router.post('/intelligence/recalculate', recalcLimiter, controller.recalculateIntelligence);
  router.post('/demo/reset', demoResetLimiter, validateRequest({ body: demoResetSchema }), controller.resetDemoData);

  return router;
}
