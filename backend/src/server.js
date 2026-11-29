import { loadEnv } from './config/env.js';
import { createApp } from './app.js';

const env = loadEnv();
const app = createApp({ env });

app.listen(env.port, () => {
  console.log(
    `[ShopSense API] listening on http://localhost:${env.port} (storage=${env.storageMode}, ai=${env.geminiApiKey ? 'configured' : 'fallback-only'})`
  );
});
