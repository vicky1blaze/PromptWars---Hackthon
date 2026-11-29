import crypto from 'node:crypto';
import { ZodError } from 'zod';
import { AppError, formatError } from '../utils/errors.js';

/**
 * Attaches a per-request correlation ID for server logs.
 */
export function attachRequestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Maps Zod validation issues into field-keyed messages.
 */
export function formatZodErrors(zodError) {
  const fieldErrors = {};
  for (const issue of zodError.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : 'root';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export function notFoundHandler(req, res) {
  res
    .status(404)
    .json(formatError('NOT_FOUND', `Route ${req.method} ${req.path} was not found.`));
}

/**
 * Global error handler that never leaks stack traces, env values, or provider secrets.
 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res
      .status(err.statusCode)
      .json(formatError(err.code, err.message, err.fieldErrors));
  }

  if (err instanceof ZodError) {
    return res
      .status(400)
      .json(formatError('VALIDATION_ERROR', 'Invalid request input.', formatZodErrors(err)));
  }

  if (err?.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json(formatError('INVALID_JSON', 'Request body must be valid JSON.'));
  }

  if (err?.type === 'entity.too.large') {
    return res
      .status(413)
      .json(formatError('PAYLOAD_TOO_LARGE', 'Request payload exceeds the 100 KB limit.'));
  }

  const requestId = req.requestId || 'unknown';
  console.error(`[ShopSense Error] requestId=${requestId}`, {
    name: err?.name || 'Error',
    message: err?.message || 'Unexpected error'
  });

  return res
    .status(500)
    .json(
      formatError(
        'INTERNAL_SERVER_ERROR',
        'An unexpected server error occurred. Please try again.'
      )
    );
}
