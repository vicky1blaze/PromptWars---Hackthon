import express from 'express';
import cors from 'cors';
import { loadEnv } from './config/env.js';
import { createRepository } from './repositories/repositoryFactory.js';
import { ShopService } from './services/shopService.js';
import { GeminiClient } from './services/geminiClient.js';
import { PromotionService } from './services/promotionService.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createShopRouter } from './routes/shopRoutes.js';
import { createPromotionRouter } from './routes/promotionRoutes.js';
import { attachRequestId, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/errors.js';

/**
 * Builds the Express application with strict CORS, payload limits, and route handlers.
 */
export function createApp(options = {}) {
  const env = options.env || loadEnv();
  const repository = options.repository || createRepository(env);
  const geminiClient =
    options.geminiClient ||
    new GeminiClient({
      apiKey: env.geminiApiKey,
      model: env.geminiModel,
      timeoutMs: env.geminiTimeoutMs
    });

  const shopService = new ShopService(repository);
  const promotionService = new PromotionService({ repository, geminiClient });

  const app = express();

  app.disable('x-powered-by');
  app.use(attachRequestId);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin)) return callback(null, true);
        return callback(new AppError(403, 'CORS_FORBIDDEN', 'Origin not permitted by CORS policy.'));
      },
      credentials: false,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-Request-Id']
    })
  );

  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createHealthRouter({ env, repository }));
  app.use('/api', createShopRouter({ shopService }));
  app.use('/api', createPromotionRouter({ promotionService }));

  if (options.registerRoutes) {
    options.registerRoutes(app, { env, repository, shopService, promotionService });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
