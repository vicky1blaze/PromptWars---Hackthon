import { AppError } from '../utils/errors.js';

/**
 * Creates a lightweight fixed-window in-memory rate limiter for expensive routes
 * such as AI generation and demo resets.
 */
export function createRateLimiter({ windowMs, maxRequests, message }) {
  const hits = new Map();

  return function rateLimiter(req, _res, next) {
    const now = Date.now();
    const key = req.ip || 'local';
    const record = hits.get(key);

    if (!record || now >= record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 500) {
        for (const [entryKey, entry] of hits.entries()) {
          if (now >= entry.resetAt) hits.delete(entryKey);
        }
      }
      return next();
    }

    if (record.count >= maxRequests) {
      return next(
        new AppError(
          429,
          'RATE_LIMITED',
          message || 'Too many requests. Please wait a moment before trying again.'
        )
      );
    }

    record.count += 1;
    return next();
  };
}
