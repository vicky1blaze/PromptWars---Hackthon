import { fromMinorUnits } from '../utils/moneyUtils.js';
import { geminiPromotionOutputSchema } from '../schemas/alertPromoSchemas.js';

const FORBIDDEN_MARKUP_REGEX = /<\s*\/?\s*(script|iframe|object|embed|style|svg|img|a)\b|javascript:/i;

export function sanitizePlainText(text) {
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

  if (discountPercent === 0 && /\b\d{1,3}\s*%\s*(off|discount|छूट|सवलत)/i.test(combinedText)) {
    return {
      valid: false,
      reason: 'AI output invented a percentage discount that was not authorized.'
    };
  }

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
    opportunityRef === 'EXPIRING_TODAY' ||
    opportunityRef === 'EXPIRY_CRITICAL' ||
    opportunityRef === 'APPROACHING_EXPIRY'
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
      ...(hasDiscount
        ? [`Verified offer price: ₹${offerPrice} (${offer.effectiveDiscountPercent}% off)`]
        : []),
      `Eligible non-expired stock: ${insight.sellableStock} ${product.unit}`,
      `Validity: ${validityText}`
    ]
  };
}
