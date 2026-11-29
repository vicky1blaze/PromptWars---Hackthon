import { z } from 'zod';
import { safeIdSchema } from './inventorySchemas.js';

export const alertQuerySchema = z.object({
  priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', '']).optional().default(''),
  conditionType: z.string().trim().max(60).optional().default(''),
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED', 'SNOOZED', 'ALL', '']).optional().default(''),
  productId: safeIdSchema.optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50)
});

export const alertUpdateSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED', 'SNOOZED']),
  statusNote: z.string().trim().max(240).optional().default('')
});

export const demoResetSchema = z.object({
  confirm: z.literal(true, {
    errorMap: () => ({ message: 'Demo reset requires explicit confirmation (confirm: true).' })
  })
});

export const promotionGenerateSchema = z
  .object({
    productId: safeIdSchema,
    opportunityRef: z.string().trim().max(60).optional().default(''),
    language: z
      .string()
      .trim()
      .min(2, 'Language must be at least 2 characters.')
      .max(50, 'Language name is too long.'),
    tone: z
      .string()
      .trim()
      .max(80)
      .optional()
      .default('Warm, clear, trustworthy neighborhood shop'),
    discountPercent: z
      .number({ invalid_type_error: 'Discount percentage must be a number.' })
      .finite()
      .min(0, 'Discount percentage cannot be negative.')
      .max(100, 'Discount percentage cannot exceed 100%.')
      .optional()
      .default(0),
    customOfferPrice: z
      .number({ invalid_type_error: 'Offer price must be a number.' })
      .finite()
      .min(0, 'Offer price cannot be negative.')
      .max(10_000_000)
      .nullable()
      .optional()
      .default(null),
    validityDays: z.number().int().min(1).max(30).optional().default(3)
  });

export const promotionSaveSchema = z.object({
  promotionId: safeIdSchema.optional(),
  productId: safeIdSchema,
  opportunityRef: z.string().trim().max(60).optional().default('MERCHANT_PROMO'),
  language: z.string().trim().min(2).max(50),
  tone: z.string().trim().max(80).optional().default(''),
  strategyLabel: z.string().trim().min(2).max(100),
  campaignTitle: z.string().trim().min(2).max(160),
  messageBody: z.string().trim().min(5).max(1200),
  callToAction: z.string().trim().min(2).max(240),
  discountPercent: z.number().finite().min(0).max(100).optional().default(0),
  customOfferPrice: z.number().finite().min(0).max(10_000_000).nullable().optional().default(null),
  validityText: z.string().trim().max(120).optional().default(''),
  factualClaimsUsed: z.array(z.string().trim().max(200)).max(20).optional().default([]),
  generationSource: z.enum(['GEMINI', 'TEMPLATE_FALLBACK', 'MERCHANT_EDITED', 'DEMO_SEED']).optional().default('MERCHANT_EDITED'),
  status: z.enum(['DRAFT', 'APPROVED', 'ARCHIVED']).optional().default('DRAFT')
});

export const promotionQuerySchema = z.object({
  status: z.enum(['DRAFT', 'APPROVED', 'ARCHIVED', 'ALL', '']).optional().default(''),
  productId: safeIdSchema.optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25)
});

export const geminiPromotionOutputSchema = z.object({
  language: z.string().trim().min(1).max(60),
  campaignTitle: z.string().trim().min(3).max(140),
  strategyLabel: z.string().trim().min(2).max(100),
  messageBody: z.string().trim().min(10).max(900),
  callToAction: z.string().trim().min(3).max(200),
  offerTerms: z.string().trim().max(200).optional().default(''),
  validityText: z.string().trim().max(120).optional().default(''),
  factualClaimsUsed: z.array(z.string().trim().min(1).max(200)).min(1).max(15)
});
