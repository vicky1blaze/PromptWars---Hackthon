import { formatSuccess } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { DEMO_SHOP_ID } from '../services/demoSeedService.js';

/**
 * Creates thin HTTP controllers for promotional draft generation, approval, and history.
 */
export function createPromotionController({ promotionService }) {
  return {
    generateDraft: asyncHandler(async (req, res) => {
      const draft = await promotionService.generateDraft(DEMO_SHOP_ID, req.body);
      res.json(formatSuccess(draft));
    }),

    savePromotion: asyncHandler(async (req, res) => {
      const saved = await promotionService.savePromotion(DEMO_SHOP_ID, req.body);
      res.status(201).json(formatSuccess(saved));
    }),

    listPromotions: asyncHandler(async (req, res) => {
      const data = await promotionService.listPromotions(DEMO_SHOP_ID, req.query);
      res.json(formatSuccess(data));
    })
  };
}
