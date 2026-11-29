/**
 * Application error with structured HTTP status and safe client error code.
 */
export class AppError extends Error {
  constructor(statusCode, code, message, fieldErrors = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function formatSuccess(data, meta = undefined) {
  return meta ? { success: true, data, meta } : { success: true, data };
}

export function formatError(code, message, fieldErrors = undefined) {
  const error = { code, message };
  if (fieldErrors && Object.keys(fieldErrors).length > 0) {
    error.fieldErrors = fieldErrors;
  }
  return { success: false, error };
}

/**
 * Wraps an async Express route handler returning JSON data with standardized envelope.
 */
export function sendJson(statusCode, handler) {
  return function wrappedJsonRoute(req, res, next) {
    Promise.resolve(handler(req, res))
      .then((data) => res.status(statusCode).json(formatSuccess(data)))
      .catch(next);
  };
}
