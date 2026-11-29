import { Router } from 'express';
import { sendJson } from '../utils/errors.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { DEMO_SHOP_ID } from '../services/demoSeedService.js';
import {
  promotionGenerateSchema,
  promotionQuerySchema,
  promotionSaveSchema
} from '../schemas/alertPromoSchemas.js';

/**
 * Registers REST API routes for AI-assisted multilingual promotional content.
 */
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
    sendJson(200, (req) => promotionService.generateDraft(DEMO_SHOP_ID, req.body))
  );
  router.post(
    '/promotions',
    validateRequest({ body: promotionSaveSchema }),
    sendJson(201, (req) => promotionService.savePromotion(DEMO_SHOP_ID, req.body))
  );
  router.get(
    '/promotions',
    validateRequest({ query: promotionQuerySchema }),
    sendJson(200, (req) => promotionService.listPromotions(DEMO_SHOP_ID, req.query))
  );

  return router;
}
