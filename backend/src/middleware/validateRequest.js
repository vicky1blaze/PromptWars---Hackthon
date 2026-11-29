import { AppError } from '../utils/errors.js';
import { formatZodErrors } from './errorHandler.js';

/**
 * Validates request body, query, and/or params with Zod schemas at the API boundary.
 */
export function validateRequest({ body, query, params } = {}) {
  return function validateMiddleware(req, _res, next) {
    try {
      if (params) {
        req.params = params.parse(req.params);
      }
      if (query) {
        req.query = query.parse(req.query);
      }
      if (body) {
        req.body = body.parse(req.body);
      }
      return next();
    } catch (err) {
      if (err?.issues) {
        return next(
          new AppError(
            400,
            'VALIDATION_ERROR',
            'Request validation failed.',
            formatZodErrors(err)
          )
        );
      }
      return next(err);
    }
  };
}
