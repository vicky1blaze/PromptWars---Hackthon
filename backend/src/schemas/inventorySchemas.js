import { z } from 'zod';
import { isValidLocalDateString } from '../utils/dateUtils.js';

export const safeIdSchema = z
  .string()
  .trim()
  .min(1, 'Identifier is required.')
  .max(120, 'Identifier is too long.')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Identifier contains invalid characters.');

export const idParamSchema = z.object({
  id: safeIdSchema
});

export const localDateSchema = z
  .string()
  .trim()
  .refine(isValidLocalDateString, 'Date must be a valid YYYY-MM-DD calendar date.');

const nonNegativeMoneySchema = z
  .number({ invalid_type_error: 'Price/cost must be a number.' })
  .finite('Value must be finite.')
  .min(0, 'Amount cannot be negative.')
  .max(10_000_000, 'Amount exceeds maximum allowed value.');

const positiveQtySchema = z
  .number({ invalid_type_error: 'Quantity must be a number.' })
  .finite('Quantity must be finite.')
  .positive('Quantity must be greater than zero.')
  .max(1_000_000, 'Quantity exceeds maximum allowed value.');

export const productCreateSchema = z
  .object({
    name: z.string().trim().min(1, 'Product name is required.').max(120),
    category: z.string().trim().min(1, 'Category is required.').max(60),
    brand: z.string().trim().max(80).optional().default(''),
    unit: z.string().trim().min(1, 'Unit is required.').max(30),
    expiryTracked: z.boolean(),
    sellingPrice: nonNegativeMoneySchema,
    purchaseCostRef: nonNegativeMoneySchema.nullable().optional().default(null),
    minimumSellingPrice: nonNegativeMoneySchema.nullable().optional().default(null),
    maxDiscountPercent: z
      .number()
      .finite()
      .min(0, 'Discount must be between 0 and 100.')
      .max(100, 'Discount must be between 0 and 100.')
      .nullable()
      .optional()
      .default(null),
    minimumStock: z.number().finite().min(0, 'Minimum stock cannot be negative.').max(1_000_000),
    targetCoverageDays: z.number().finite().positive().max(365).nullable().optional().default(null),
    maxStockThreshold: z.number().finite().positive().max(1_000_000).nullable().optional().default(null),
    replenishmentLeadDays: z.number().int().min(0).max(90).nullable().optional().default(null)
  })
  .superRefine((data, ctx) => {
    if (
      data.minimumSellingPrice !== null &&
      data.minimumSellingPrice > data.sellingPrice
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minimumSellingPrice'],
        message: 'Minimum selling price cannot exceed selling price.'
      });
    }
  });

export const productUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    brand: z.string().trim().max(80).optional(),
    unit: z.string().trim().min(1).max(30).optional(),
    expiryTracked: z.boolean().optional(),
    sellingPrice: nonNegativeMoneySchema.optional(),
    purchaseCostRef: nonNegativeMoneySchema.nullable().optional(),
    minimumSellingPrice: nonNegativeMoneySchema.nullable().optional(),
    maxDiscountPercent: z.number().finite().min(0).max(100).nullable().optional(),
    minimumStock: z.number().finite().min(0).max(1_000_000).optional(),
    targetCoverageDays: z.number().finite().positive().max(365).nullable().optional(),
    maxStockThreshold: z.number().finite().positive().max(1_000_000).nullable().optional(),
    replenishmentLeadDays: z.number().int().min(0).max(90).nullable().optional(),
    active: z.boolean().optional()
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update.'
  });

export const productQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  category: z.string().trim().max(60).optional().default(''),
  active: z.enum(['true', 'false', 'all']).optional().default('true'),
  condition: z.string().trim().max(60).optional().default(''),
  priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', '']).optional().default(''),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50)
});

export const batchCreateSchema = z
  .object({
    lotCode: z.string().trim().max(60).optional().default(''),
    receivedAt: localDateSchema,
    expiryDate: localDateSchema.nullable().optional().default(null),
    receivedQty: positiveQtySchema,
    unitCost: nonNegativeMoneySchema.nullable().optional().default(null)
  })
  .superRefine((data, ctx) => {
    if (data.expiryDate && data.expiryDate < data.receivedAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiryDate'],
        message: 'Expiry date cannot be earlier than the receipt/purchase date.'
      });
    }
  });

export const saleLineInputSchema = z.object({
  productId: safeIdSchema,
  quantity: positiveQtySchema,
  unitSellingPrice: nonNegativeMoneySchema.optional()
});

export const saleCreateSchema = z.object({
  soldAt: z
    .string()
    .datetime({ offset: true, message: 'soldAt must be a valid ISO-8601 timestamp.' })
    .optional(),
  source: z.enum(['MANUAL_ENTRY', 'DEMO']).optional().default('MANUAL_ENTRY'),
  notes: z.string().trim().max(240).optional().default(''),
  lines: z
    .array(saleLineInputSchema)
    .min(1, 'At least one sale line is required.')
    .max(50, 'Maximum 50 lines per sale.')
});

export const adjustmentTypes = [
  'RESTOCK',
  'DAMAGE_WRITE_OFF',
  'CORRECTION',
  'RETURN',
  'EXPIRED_DISPOSAL'
];

export const adjustmentCreateSchema = z
  .object({
    productId: safeIdSchema,
    batchId: safeIdSchema.optional(),
    type: z.enum(adjustmentTypes),
    quantityDelta: z
      .number({ invalid_type_error: 'Quantity change must be a number.' })
      .finite('Quantity change must be finite.')
      .refine((v) => v !== 0, 'Quantity change cannot be zero.'),
    reason: z.string().trim().min(2, 'Reason is required.').max(200)
  })
  .superRefine((data, ctx) => {
    if ((data.type === 'RESTOCK' || data.type === 'RETURN') && data.quantityDelta < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantityDelta'],
        message: `${data.type} adjustment requires a positive quantity change.`
      });
    }
    if (
      (data.type === 'DAMAGE_WRITE_OFF' || data.type === 'EXPIRED_DISPOSAL') &&
      data.quantityDelta > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantityDelta'],
        message: `${data.type} adjustment requires a negative quantity change.`
      });
    }
  });

export const paginationQuerySchema = z.object({
  productId: safeIdSchema.optional(),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25)
});

export const shopSettingsUpdateSchema = z
  .object({
    shopName: z.string().trim().min(2).max(100).optional(),
    publicContactText: z.string().trim().max(160).optional(),
    timezone: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .refine((tz) => {
        try {
          Intl.DateTimeFormat('en-CA', { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, 'Invalid IANA timezone identifier.')
      .optional(),
    expiryCriticalDays: z.number().int().min(0).max(30).optional(),
    expiryWarningDays: z.number().int().min(1).max(90).optional(),
    velocityWindowDays: z.number().int().min(1).max(90).optional(),
    deadStockDays: z.number().int().min(7).max(365).optional(),
    slowMovingDailyThreshold: z.number().finite().min(0.05).max(1000).optional(),
    excessCoverageDays: z.number().int().min(3).max(365).optional(),
    replenishmentLeadDays: z.number().int().min(0).max(60).nullable().optional(),
    safetyBufferDays: z.number().int().min(0).max(30).optional(),
    defaultMinimumStock: z.number().finite().min(0).max(10000).optional(),
    maxDiscountPercent: z.number().finite().min(0).max(100).optional()
  })
  .superRefine((data, ctx) => {
    if (
      data.expiryCriticalDays !== undefined &&
      data.expiryWarningDays !== undefined &&
      data.expiryCriticalDays > data.expiryWarningDays
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiryCriticalDays'],
        message: 'Critical expiry window cannot exceed warning expiry window.'
      });
    }
  });
