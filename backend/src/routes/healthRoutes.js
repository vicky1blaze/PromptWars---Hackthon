import { Router } from 'express';
import { sendJson } from '../utils/errors.js';

/**
 * Registers the service health endpoint without exposing secrets or stack details.
 */
export function createHealthRouter({ env, repository }) {
  const router = Router();

  router.get(
    '/health',
    sendJson(200, async () => {
      const storageHealthy = await repository.ping();
      return {
        status: 'ok',
        service: 'shopsense-api',
        storageMode: repository.mode,
        storageHealthy,
        aiConfigured: Boolean(env.geminiApiKey),
        timestamp: new Date().toISOString()
      };
    })
  );

  return router;
}
