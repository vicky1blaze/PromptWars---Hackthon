import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { addDaysToLocalDate, getShopLocalDate } from '../utils/dateUtils.js';
import { fromMinorUnits } from '../utils/moneyUtils.js';
import { geminiPromotionOutputSchema } from '../schemas/alertPromoSchemas.js';
import { DEMO_SHOP_ID } from './demoSeedService.js';
import { evaluateProductIntelligence, validatePromotionOffer } from './intelligenceService.js';
import { GeminiClientError } from './geminiClient.js';

const FORBIDDEN_MARKUP_REGEX = /<\s*\/?\s*(script|iframe|object|embed|style|svg|img|a)\b|javascript:/i;

function sanitizePlainText(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/[<>]/g, '').trim();
}

/**
 * Validates AI-generated JSON against strict Zod schema and deterministic business guardrails
 * so Gemini cannot inject markup or fabricate prices/discounts.
 */
export function validateAiPromotionResponse(rawOutput, { discountPercent, offerPricePaise, regularPricePaise }) {
  const parsed = geminiPromotionOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    return { valid: false, reason: 'AI output did not match the required structured schema.' };
  }

  const data = parsed.data;
  const combinedText = [
    data.campaignTitle,
    data.strategyLabel,
    data.messageBody,
    data.callToAction,
    data.offerTerms
  ].join(' ');

  if (FORBIDDEN_MARKUP_REGEX.test(combinedText)) {
    return { valid: false, reason: 'AI output contained disallowed markup or unsafe content.' };
  }

  // Prevent hallucinated discounts when no discount was authorized
  if (discountPercent === 0 && /\b\d{1,3}\s*%\s*(off|discount|छूट|सवलत)/i.test(combinedText)) {
    return {
      valid: false,
      reason: 'AI output invented a percentage discount that was not authorized.'
    };
  }

  // Prevent mentioning an offer price lower than the verified server price floor/offer price
  const rupeeMatches = combinedText.matchAll(/(?:₹|Rs\.?|INR)\s*(\d+(?:\.\d{1,2})?)/gi);
  const minimumAllowedRupees = fromMinorUnits(Math.min(offerPricePaise, regularPricePaise));
  for (const match of rupeeMatches) {
    const mentionedPrice = Number.parseFloat(match[1]);
    if (Number.isFinite(mentionedPrice) && mentionedPrice < minimumAllowedRupees - 0.01) {
      return {
        valid: false,
        reason: `AI output mentioned a lower price (₹${mentionedPrice}) than the verified offer price (₹${minimumAllowedRupees}).`
      };
    }
  }

  return {
    valid: true,
    sanitized: {
      language: sanitizePlainText(data.language),
      campaignTitle: sanitizePlainText(data.campaignTitle),
      strategyLabel: sanitizePlainText(data.strategyLabel),
      messageBody: sanitizePlainText(data.messageBody),
      callToAction: sanitizePlainText(data.callToAction),
      offerTerms: sanitizePlainText(data.offerTerms),
      validityText: sanitizePlainText(data.validityText),
      factualClaimsUsed: data.factualClaimsUsed.map(sanitizePlainText).filter(Boolean)
    }
  };
}

/**
 * Generates a deterministic, verified-fact fallback template when Gemini is unavailable
 * or returns invalid output. Clearly labeled as a deterministic template, never AI-generated.
 */
export function buildDeterministicTemplate({
  shop,
  product,
  insight,
  offer,
  language,
  validityText,
  opportunityRef
}) {
  const regularPrice = fromMinorUnits(offer.regularPricePaise);
  const offerPrice = fromMinorUnits(offer.offerPricePaise);
  const hasDiscount = offer.effectiveDiscountPercent > 0;
  const priceText = hasDiscount
    ? `₹${offerPrice} (${offer.effectiveDiscountPercent}% off regular ₹${regularPrice})`
    : `₹${regularPrice}`;

  const conditionNote =
    opportunityRef === 'EXPIRING_TODAY' || opportunityRef === 'EXPIRY_CRITICAL' || opportunityRef === 'APPROACHING_EXPIRY'
      ? 'Fresh batch priority clearance'
      : opportunityRef === 'POTENTIAL_DEAD_STOCK' || opportunityRef === 'SLOW_MOVING'
        ? 'Neighborhood featured pick'
        : 'Special local stock offer';

  const langLower = language.trim().toLowerCase();
  let campaignTitle;
  let messageBody;
  let callToAction;

  if (langLower === 'hindi' || langLower === 'hi') {
    campaignTitle = `${shop.shopName}: ${product.name} — ${hasDiscount ? `${offer.effectiveDiscountPercent}% विशेष छूट` : 'ताज़ा स्थानीय ऑफ़र'}`;
    messageBody = `${shop.shopName} में ${product.name} अब ${priceText} प्रति ${product.unit} पर उपलब्ध है। उपलब्ध स्टॉक: ${insight.sellableStock} ${product.unit}। ${validityText}।`;
    callToAction = 'आज ही हमारे स्टोर पर आएं या WhatsApp द्वारा ऑर्डर बुक करें।';
  } else if (langLower === 'marathi' || langLower === 'mr') {
    campaignTitle = `${shop.shopName}: ${product.name} — ${hasDiscount ? `${offer.effectiveDiscountPercent}% खास सवलत` : 'ताजी स्थानिक ऑफर'}`;
    messageBody = `${shop.shopName} येथे ${product.name} आता ${priceText} प्रति ${product.unit} दराने उपलब्ध आहे. उपलब्ध साठा: ${insight.sellableStock} ${product.unit}. ${validityText}.`;
    callToAction = 'आजच दुकानाला भेट द्या किंवा WhatsApp वर ऑर्डर नोंदवा.';
  } else {
    campaignTitle = `${shop.shopName}: ${product.name} (${conditionNote})`;
    messageBody = `Available at ${shop.shopName}: ${product.name} at ${priceText} per ${product.unit}. Verified sellable stock: ${insight.sellableStock} ${product.unit}. ${validityText}.`;
    callToAction = 'Visit our store today or reply on WhatsApp to reserve yours.';
  }

  return {
    language,
    campaignTitle,
    strategyLabel: `Template Fallback — ${conditionNote}`,
    messageBody,
    callToAction,
    offerTerms: hasDiscount
      ? `${offer.effectiveDiscountPercent}% off (₹${offerPrice} per ${product.unit}; regular ₹${regularPrice})`
      : `Standard price ₹${regularPrice} per ${product.unit}`,
    validityText,
    factualClaimsUsed: [
      `Shop: ${shop.shopName}`,
      `Product: ${product.name}`,
      `Verified price: ₹${regularPrice}/${product.unit}`,
      ...(hasDiscount ? [`Verified offer price: ₹${offerPrice} (${offer.effectiveDiscountPercent}% off)`] : []),
      `Eligible non-expired stock: ${insight.sellableStock} ${product.unit}`,
      `Validity: ${validityText}`
    ]
  };
}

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

    let draft;
    let generationSource = 'GEMINI';
    let aiFallbackUsed = false;
    let aiNotice = null;

    if (!this.gemini.isConfigured()) {
      generationSource = 'TEMPLATE_FALLBACK';
      aiFallbackUsed = true;
      aiNotice =
        'Gemini API key is not configured on the server; generated a verified deterministic template instead.';
      draft = buildDeterministicTemplate({
        shop,
        product,
        insight,
        offer,
        language: input.language,
        validityText,
        opportunityRef
      });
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
          generationSource = 'TEMPLATE_FALLBACK';
          aiFallbackUsed = true;
          aiNotice = `${validation.reason} Showing a verified deterministic template instead.`;
          draft = buildDeterministicTemplate({
            shop,
            product,
            insight,
            offer,
            language: input.language,
            validityText,
            opportunityRef
          });
        } else {
          draft = validation.sanitized;
        }
      } catch (err) {
        const category = err instanceof GeminiClientError ? err.category : 'PROVIDER_ERROR';
        console.warn(`[ShopSense AI] Gemini fallback triggered (${category}):`, err.message);
        generationSource = 'TEMPLATE_FALLBACK';
        aiFallbackUsed = true;
        aiNotice =
          category === 'RATE_LIMITED'
            ? 'AI rate limit reached; showing a verified deterministic template. You can retry shortly.'
            : category === 'TIMEOUT'
              ? 'AI service timed out; showing a verified deterministic template. You can retry.'
              : 'AI service is temporarily unavailable; showing a verified deterministic template.';
        draft = buildDeterministicTemplate({
          shop,
          product,
          insight,
          offer,
          language: input.language,
          validityText,
          opportunityRef
        });
      }
    }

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
