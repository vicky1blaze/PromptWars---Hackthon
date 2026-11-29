import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { addDaysToLocalDate, getShopLocalDate } from '../utils/dateUtils.js';
import { fromMinorUnits } from '../utils/moneyUtils.js';
import { DEMO_SHOP_ID } from './demoSeedService.js';
import { evaluateProductIntelligence, validatePromotionOffer } from './intelligenceService.js';
import { GeminiClientError } from './geminiClient.js';
import {
  buildDeterministicTemplate,
  sanitizePlainText,
  validateAiPromotionResponse
} from './promotionGuardrails.js';

export { buildDeterministicTemplate, validateAiPromotionResponse };

/**
 * Orchestrates deterministic eligibility checks, price floor safety,
 * controlled Gemini generation with short-lived caching, fallback templates,
 * and Draft -> Merchant Approval persistence.
 */
export class PromotionService {
  constructor({ repository, geminiClient }) {
    this.repo = repository;
    this.gemini = geminiClient;
    this._cache = new Map();
    this._cacheTtlMs = 5 * 60 * 1000;
  }

  async _validateEligibilityAndOffer(shopId, { productId, discountPercent = 0, customOfferPrice = null }) {
    const [shop, product, batches, sales] = await Promise.all([
      this.repo.getShop(shopId),
      this.repo.getProduct(shopId, productId),
      this.repo.listBatches(shopId, productId),
      this.repo.listSales(shopId)
    ]);

    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    }
    if (!product.active) {
      throw new AppError(409, 'PRODUCT_INACTIVE', 'Archived products cannot be promoted.');
    }

    const shopLocalToday = getShopLocalDate(shop.timezone);
    const insight = evaluateProductIntelligence({
      product,
      batches,
      sales,
      shop,
      shopLocalToday
    });

    if (insight.sellableStock <= 0) {
      const hasExpired = insight.expiredStock > 0;
      throw new AppError(
        409,
        hasExpired ? 'EXPIRED_STOCK_EXCLUDED' : 'NO_SELLABLE_STOCK',
        hasExpired
          ? `"${product.name}" only has expired stock (${insight.expiredStock} ${product.unit}) and is strictly excluded from promotions.`
          : `"${product.name}" has zero sellable stock and cannot be promoted.`
      );
    }

    const offer = validatePromotionOffer({
      product,
      shop,
      discountPercent,
      customOfferPrice
    });

    if (!offer.valid) {
      throw new AppError(400, 'OFFER_CONSTRAINT_VIOLATION', offer.reason, {
        discountPercent: offer.reason
      });
    }

    return { shop, product, insight, offer, shopLocalToday };
  }

  async generateDraft(shopId = DEMO_SHOP_ID, input) {
    await this.repo.ensureDemoSeeded();
    const { shop, product, insight, offer, shopLocalToday } =
      await this._validateEligibilityAndOffer(shopId, input);

    const promoConditions = insight.conditions.filter((c) => c.conditionType !== 'EXPIRED_BATCH');
    const primaryCondition = promoConditions[0] || null;
    const opportunityRef =
      input.opportunityRef || primaryCondition?.conditionType || 'MERCHANT_FEATURED';

    let effectiveValidityDays = input.validityDays || 3;
    if (insight.earliestSellableExpiry?.daysUntilExpiry !== null && insight.earliestSellableExpiry?.daysUntilExpiry !== undefined) {
      effectiveValidityDays = Math.max(
        0,
        Math.min(effectiveValidityDays, insight.earliestSellableExpiry.daysUntilExpiry)
      );
    }
    const validUntilDate = addDaysToLocalDate(shopLocalToday, effectiveValidityDays);
    const validityText =
      effectiveValidityDays === 0
        ? `Valid today only (${shopLocalToday}) while non-expired stock lasts`
        : `Valid until ${validUntilDate} while non-expired stock lasts`;

    const cacheKey = JSON.stringify([
      shopId,
      product.productId,
      opportunityRef,
      input.language.trim().toLowerCase(),
      input.tone,
      offer.offerPricePaise,
      offer.effectiveDiscountPercent,
      validUntilDate,
      insight.sellableStock
    ]);

    const cached = this._cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.value;
    }

    const verifiedContext = {
      shopName: shop.shopName,
      shopContactLocation: shop.publicContactText || '',
      requestedLanguage: input.language,
      requestedTone: input.tone,
      productName: product.name,
      category: product.category,
      unit: product.unit,
      eligibleSellableQty: insight.sellableStock,
      regularPriceINR: fromMinorUnits(offer.regularPricePaise),
      offerPriceINR: fromMinorUnits(offer.offerPricePaise),
      discountPercent: offer.effectiveDiscountPercent,
      earliestEligibleExpiryDate: insight.earliestSellableExpiry?.expiryDate || null,
      detectedCondition: primaryCondition?.title || 'Merchant-selected eligible promotion',
      conditionEvidence: primaryCondition?.evidence || `Sellable stock: ${insight.sellableStock} ${product.unit}`,
      validityText
    };

    const fallback = (aiNotice) => ({
      generationSource: 'TEMPLATE_FALLBACK',
      aiFallbackUsed: true,
      aiNotice,
      draft: buildDeterministicTemplate({
        shop,
        product,
        insight,
        offer,
        language: input.language,
        validityText,
        opportunityRef
      })
    });

    let resolved;
    if (!this.gemini.isConfigured()) {
      resolved = fallback(
        'Gemini API key is not configured on the server; generated a verified deterministic template instead.'
      );
    } else {
      try {
        const rawAi = await this.gemini.generatePromotionJson(verifiedContext);
        const validation = validateAiPromotionResponse(rawAi, {
          discountPercent: offer.effectiveDiscountPercent,
          offerPricePaise: offer.offerPricePaise,
          regularPricePaise: offer.regularPricePaise
        });

        if (!validation.valid) {
          console.warn('[ShopSense AI] Rejected invalid Gemini output:', validation.reason);
          resolved = fallback(`${validation.reason} Showing a verified deterministic template instead.`);
        } else {
          resolved = {
            generationSource: 'GEMINI',
            aiFallbackUsed: false,
            aiNotice: null,
            draft: validation.sanitized
          };
        }
      } catch (err) {
        const category = err instanceof GeminiClientError ? err.category : 'PROVIDER_ERROR';
        console.warn(`[ShopSense AI] Gemini fallback triggered (${category}):`, err.message);
        const noticeByCategory = {
          RATE_LIMITED:
            'AI rate limit reached; showing a verified deterministic template. You can retry shortly.',
          TIMEOUT:
            'AI service timed out; showing a verified deterministic template. You can retry.'
        };
        resolved = fallback(
          noticeByCategory[category] ||
            'AI service is temporarily unavailable; showing a verified deterministic template.'
        );
      }
    }

    const { draft, generationSource, aiFallbackUsed, aiNotice } = resolved;

    const result = {
      productId: product.productId,
      productName: product.name,
      unit: product.unit,
      opportunityRef,
      language: draft.language || input.language,
      tone: input.tone,
      strategyLabel: draft.strategyLabel,
      campaignTitle: draft.campaignTitle,
      messageBody: draft.messageBody,
      callToAction: draft.callToAction,
      offerTerms: {
        discountPercent: offer.effectiveDiscountPercent,
        regularPrice: fromMinorUnits(offer.regularPricePaise),
        regularPricePaise: offer.regularPricePaise,
        offerPrice: fromMinorUnits(offer.offerPricePaise),
        offerPricePaise: offer.offerPricePaise,
        eligibleSellableQty: insight.sellableStock,
        summaryText: draft.offerTerms
      },
      validityText: draft.validityText || validityText,
      factualClaimsUsed: draft.factualClaimsUsed,
      generationSource,
      aiFallbackUsed,
      aiNotice,
      marginNote:
        insight.grossUnitMargin !== null
          ? `Estimated gross unit margin at regular price: ₹${insight.grossUnitMargin} (excludes taxes/overheads).`
          : 'Purchase cost missing: profit margin cannot be verified automatically.',
      status: 'DRAFT'
    };

    if (this._cache.size >= 100) {
      const oldestKey = this._cache.keys().next().value;
      this._cache.delete(oldestKey);
    }
    this._cache.set(cacheKey, {
      expiresAt: Date.now() + this._cacheTtlMs,
      value: result
    });

    return result;
  }

  async savePromotion(shopId = DEMO_SHOP_ID, input) {
    await this.repo.ensureDemoSeeded();
    const { product, insight, offer } = await this._validateEligibilityAndOffer(shopId, {
      productId: input.productId,
      discountPercent: input.discountPercent,
      customOfferPrice: input.customOfferPrice
    });

    const nowIso = new Date().toISOString();
    const promotionId = input.promotionId || `promo-${crypto.randomUUID().slice(0, 8)}`;
    const existing = input.promotionId
      ? await this.repo.getPromotion(shopId, input.promotionId)
      : null;

    const status = input.status || 'DRAFT';
    const approvedAt = status === 'APPROVED' ? existing?.approvedAt || nowIso : null;

    const record = {
      promotionId,
      shopId,
      productId: product.productId,
      productName: product.name,
      opportunityRef: input.opportunityRef,
      language: sanitizePlainText(input.language),
      tone: sanitizePlainText(input.tone),
      strategyLabel: sanitizePlainText(input.strategyLabel),
      campaignTitle: sanitizePlainText(input.campaignTitle),
      messageBody: sanitizePlainText(input.messageBody),
      callToAction: sanitizePlainText(input.callToAction),
      offerTerms: {
        discountPercent: offer.effectiveDiscountPercent,
        regularPricePaise: offer.regularPricePaise,
        offerPricePaise: offer.offerPricePaise,
        eligibleSellableQty: insight.sellableStock
      },
      validityText: sanitizePlainText(input.validityText),
      factualClaimsUsed: (input.factualClaimsUsed || []).map(sanitizePlainText),
      generationSource: input.generationSource || 'MERCHANT_EDITED',
      status,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      approvedAt
    };

    await this.repo.savePromotion(shopId, record);
    return {
      ...record,
      offerTerms: {
        ...record.offerTerms,
        regularPrice: fromMinorUnits(record.offerTerms.regularPricePaise),
        offerPrice: fromMinorUnits(record.offerTerms.offerPricePaise)
      }
    };
  }

  async listPromotions(shopId = DEMO_SHOP_ID, query) {
    await this.repo.ensureDemoSeeded();
    const [promotions, products] = await Promise.all([
      this.repo.listPromotions(shopId),
      this.repo.listProducts(shopId)
    ]);
    const productsById = new Map(products.map((p) => [p.productId, p]));

    const filtered = promotions.filter((p) => {
      if (query.status && query.status !== 'ALL' && p.status !== query.status) return false;
      if (query.productId && p.productId !== query.productId) return false;
      return true;
    });

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const items = filtered.slice(start, start + query.limit).map((p) => ({
      ...p,
      productName: p.productName || productsById.get(p.productId)?.name || p.productId,
      offerTerms: {
        ...p.offerTerms,
        regularPrice: fromMinorUnits(p.offerTerms?.regularPricePaise),
        offerPrice: fromMinorUnits(p.offerTerms?.offerPricePaise)
      }
    }));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }
}
