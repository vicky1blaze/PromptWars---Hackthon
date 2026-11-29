import { Router } from 'express';
import { validateRequest } from '../middleware/validateRequest.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { createPromotionController } from '../controllers/promotionController.js';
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
  const controller = createPromotionController({ promotionService });

  const aiGenerateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 20,
    message: 'AI promotion generation rate limit reached. Please wait a minute before generating again.'
  });

  router.post(
    '/promotions/generate',
    aiGenerateLimiter,
    validateRequest({ body: promotionGenerateSchema }),
    controller.generateDraft
  );
  router.post('/promotions', validateRequest({ body: promotionSaveSchema }), controller.savePromotion);
  router.get('/promotions', validateRequest({ query: promotionQuerySchema }), controller.listPromotions);

  return router;
}
