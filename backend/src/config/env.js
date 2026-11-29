import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config();

/**
 * Loads validated runtime configuration from environment variables.
 * Secrets (GEMINI_API_KEY, Firebase credentials) remain strictly server-side.
 */
export function loadEnv(overrides = {}) {
  const source = { ...process.env, ...overrides };
  const port = Number.parseInt(source.PORT || '4000', 10);
  const timeoutMs = Number.parseInt(source.GEMINI_TIMEOUT_MS || '12000', 10);
  const rawCors = source.CORS_ORIGIN || 'http://localhost:5173';
  const corsOrigins = rawCors
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const hasFirestoreConfig = Boolean(
    source.FIRESTORE_EMULATOR_HOST ||
      source.FIREBASE_SERVICE_ACCOUNT_JSON ||
      source.GOOGLE_APPLICATION_CREDENTIALS ||
      (source.FIREBASE_PROJECT_ID && source.FIREBASE_PROJECT_ID !== 'your-firebase-project-id')
  );

  let storageMode = (source.STORAGE_MODE || 'auto').toLowerCase();
  if (source.NODE_ENV === 'test' && !overrides.STORAGE_MODE) {
    storageMode = 'memory';
  } else if (storageMode === 'auto') {
    storageMode = hasFirestoreConfig ? 'firestore' : 'memory';
  }

  const geminiApiKey =
    source.GEMINI_API_KEY && source.GEMINI_API_KEY !== 'your-gemini-api-key'
      ? source.GEMINI_API_KEY.trim()
      : '';

  return {
    port: Number.isFinite(port) && port > 0 ? port : 4000,
    nodeEnv: source.NODE_ENV || 'development',
    corsOrigins,
    storageMode,
    firebaseProjectId: source.FIREBASE_PROJECT_ID || '',
    firebaseServiceAccountJson: source.FIREBASE_SERVICE_ACCOUNT_JSON || '',
    geminiApiKey,
    geminiModel: (source.GEMINI_MODEL || 'gemini-3.5-flash').trim(),
    geminiTimeoutMs: Number.isFinite(timeoutMs) && timeoutMs >= 1000 ? timeoutMs : 12000
  };
}
