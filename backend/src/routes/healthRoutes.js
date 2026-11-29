import { Router } from 'express';
import { formatSuccess } from '../utils/errors.js';

export function createHealthRouter({ env, repository }) {
  const router = Router();

  router.get('/health', async (_req, res, next) => {
    try {
      const storageStatus = await repository.ping();
      res.json(
        formatSuccess({
          status: 'ok',
          service: 'shopsense-api',
          storageMode: repository.mode,
          storageHealthy: storageStatus,
          aiConfigured: Boolean(env.geminiApiKey),
          timestamp: new Date().toISOString()
        })
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}
