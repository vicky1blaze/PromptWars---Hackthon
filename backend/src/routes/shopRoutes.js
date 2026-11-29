import { Router } from 'express';
import { formatSuccess } from '../utils/errors.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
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
import { DEMO_SHOP_ID } from '../services/demoSeedService.js';

export function createShopRouter({ shopService }) {
  const router = Router();
  const demoResetLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 10,
    message: 'Too many demo reset requests. Please wait a minute.'
  });

  router.get('/dashboard', async (_req, res, next) => {
    try {
      const data = await shopService.getDashboard(DEMO_SHOP_ID);
      res.json(formatSuccess(data));
    } catch (err) {
      next(err);
    }
  });

  router.get('/settings', async (_req, res, next) => {
    try {
      const data = await shopService.getSettings(DEMO_SHOP_ID);
      res.json(formatSuccess(data));
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/settings',
    validateRequest({ body: shopSettingsUpdateSchema }),
    async (req, res, next) => {
      try {
        const data = await shopService.updateSettings(DEMO_SHOP_ID, req.body);
        res.json(formatSuccess(data));
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/products',
    validateRequest({ query: productQuerySchema }),
    async (req, res, next) => {
      try {
        const data = await shopService.listProducts(DEMO_SHOP_ID, req.query);
        res.json(formatSuccess(data));
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/products',
    validateRequest({ body: productCreateSchema }),
    async (req, res, next) => {
      try {
        const product = await shopService.createProduct(DEMO_SHOP_ID, req.body);
        res.status(201).json(formatSuccess(product));
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/products/:id',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const detail = await shopService.getProductDetail(DEMO_SHOP_ID, req.params.id);
        res.json(formatSuccess(detail));
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/products/:id',
    validateRequest({ params: idParamSchema, body: productUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await shopService.updateProduct(DEMO_SHOP_ID, req.params.id, req.body);
        res.json(formatSuccess(updated));
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/products/:id/batches',
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const batches = await shopService.listProductBatches(DEMO_SHOP_ID, req.params.id);
        res.json(formatSuccess(batches));
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/products/:id/batches',
    validateRequest({ params: idParamSchema, body: batchCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await shopService.receiveBatch(DEMO_SHOP_ID, req.params.id, req.body);
        res.status(201).json(formatSuccess(created));
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/sales',
    validateRequest({ query: paginationQuerySchema }),
    async (req, res, next) => {
      try {
        const data = await shopService.listSales(DEMO_SHOP_ID, req.query);
        res.json(formatSuccess(data));
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/sales',
    validateRequest({ body: saleCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await shopService.recordSale(DEMO_SHOP_ID, req.body);
        res.status(201).json(formatSuccess(created));
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/stock-movements',
    validateRequest({ query: paginationQuerySchema }),
    async (req, res, next) => {
      try {
        const data = await shopService.listStockMovements(DEMO_SHOP_ID, req.query);
        res.json(formatSuccess(data));
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/stock-movements/adjustments',
    validateRequest({ body: adjustmentCreateSchema }),
    async (req, res, next) => {
      try {
        const created = await shopService.recordAdjustment(DEMO_SHOP_ID, req.body);
        res.status(201).json(formatSuccess(created));
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/alerts',
    validateRequest({ query: alertQuerySchema }),
    async (req, res, next) => {
      try {
        const data = await shopService.listAlerts(DEMO_SHOP_ID, req.query);
        res.json(formatSuccess(data));
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/alerts/:id',
    validateRequest({ params: idParamSchema, body: alertUpdateSchema }),
    async (req, res, next) => {
      try {
        const updated = await shopService.updateAlertStatus(DEMO_SHOP_ID, req.params.id, req.body);
        res.json(formatSuccess(updated));
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/intelligence/recalculate', async (_req, res, next) => {
    try {
      const { evaluation, alerts } = await shopService.recalculateAlerts(DEMO_SHOP_ID);
      res.json(
        formatSuccess({
          shopLocalToday: evaluation.shopLocalToday,
          summary: evaluation.summary,
          alertCount: alerts.length
        })
      );
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/demo/reset',
    demoResetLimiter,
    validateRequest({ body: demoResetSchema }),
    async (_req, res, next) => {
      try {
        const data = await shopService.resetDemoData(DEMO_SHOP_ID);
        res.json(formatSuccess(data));
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
