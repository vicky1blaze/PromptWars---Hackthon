import { Router } from 'express';
import { formatSuccess } from '../utils/errors.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import {
  promotionGenerateSchema,
  promotionQuerySchema,
  promotionSaveSchema
} from '../schemas/alertPromoSchemas.js';
import { DEMO_SHOP_ID } from '../services/demoSeedService.js';

export function createPromotionRouter({ promotionService }) {
  const router = Router();
  const aiGenerateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 20,
    message: 'AI promotion generation rate limit reached. Please wait a minute before generating again.'
  });

  router.post(
    '/promotions/generate',
    aiGenerateLimiter,
    validateRequest({ body: promotionGenerateSchema }),
    async (req, res, next) => {
      try {
        const draft = await promotionService.generateDraft(DEMO_SHOP_ID, req.body);
        res.json(formatSuccess(draft));
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/promotions',
    validateRequest({ body: promotionSaveSchema }),
    async (req, res, next) => {
      try {
        const saved = await promotionService.savePromotion(DEMO_SHOP_ID, req.body);
        res.status(201).json(formatSuccess(saved));
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/promotions',
    validateRequest({ query: promotionQuerySchema }),
    async (req, res, next) => {
      try {
        const data = await promotionService.listPromotions(DEMO_SHOP_ID, req.query);
        res.json(formatSuccess(data));
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
