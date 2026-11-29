import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../backend/src/app.js';
import { loadEnv } from '../../backend/src/config/env.js';

describe('Foundation Health & Error Conventions', () => {
  const env = loadEnv({ NODE_ENV: 'test', GEMINI_API_KEY: '' });
  const app = createApp({ env });

  it('GET /api/health returns service status without exposing secrets', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.storageMode).toBe('memory');
    expect(res.body.data.aiConfigured).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('GEMINI_API_KEY');
  });

  it('returns structured 404 envelope for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('permits configured CORS origin and same-host origin, while blocking unknown cross-origin requests', async () => {
    const prodEnv = loadEnv({
      NODE_ENV: 'test',
      CORS_ORIGIN: 'https://shopsense.blazebots.co.in/'
    });
    const prodApp = createApp({ env: prodEnv });

    const allowed = await request(prodApp)
      .get('/api/health')
      .set('Origin', 'https://shopsense.blazebots.co.in');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://shopsense.blazebots.co.in'
    );

    const sameHost = await request(prodApp)
      .get('/api/health')
      .set('Host', 'shopsense.blazebots.co.in')
      .set('Origin', 'https://shopsense.blazebots.co.in');
    expect(sameHost.status).toBe(200);

    const blocked = await request(prodApp)
      .get('/api/health')
      .set('Host', 'shopsense.blazebots.co.in')
      .set('Origin', 'https://untrusted.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CORS_FORBIDDEN');
  });
});
