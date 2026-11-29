import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    );
    if (env.nodeEnv === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(
    cors((req, callback) => {
      const originHeader = req.headers.origin;
      if (!originHeader) {
        return callback(null, { origin: false });
      }

      const normalizedOrigin = originHeader.replace(/\/+$/, '');
      const host = req.headers.host;
      const isSameHost =
        Boolean(host) &&
        (normalizedOrigin === `https://${host}` || normalizedOrigin === `http://${host}`);

      if (isSameHost || env.corsOrigins.includes(normalizedOrigin)) {
        return callback(null, {
          origin: true,
          credentials: false,
          methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'X-Request-Id']
        });
      }

      return callback(new AppError(403, 'CORS_FORBIDDEN', 'Origin not permitted by CORS policy.'));
    })
  );

  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createHealthRouter({ env, repository }));
  app.use('/api', createShopRouter({ shopService }));
  app.use('/api', createPromotionRouter({ promotionService }));

  if (options.registerRoutes) {
    options.registerRoutes(app, { env, repository, shopService, promotionService });
  }

  // Optional single-server static hosting for built frontend in production
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  if (env.nodeEnv === 'production' && fs.existsSync(path.join(frontendDist, 'index.html'))) {
    app.use(express.static(frontendDist));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use('/api', notFoundHandler);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
