import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';

const ALLOWED_ENV_KEYS = [
  'PORT',
  'BACKEND_PORT',
  'HOST',
  'TRUST_PROXY',
  'APP_URL',
  'SHARED_APP_URL',
  'SUPABASE_PROJECT_REF',
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_ACCESS_TOKEN',
  'DATABASE_URL',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GEMINI_TIMEOUT_MS',
  'ALLOWED_HOSTS',
  'ALLOWED_ORIGINS',
  'SESSION_COOKIE_SAME_SITE',
  'ENABLE_DEMO_TOOLS',
  'ADMIN_DEMO_PASSWORD',
  'ADMIN_EMAILS',
  'ADMIN_ACCESS_KEY',
];

const envCandidates = [
  process.env.JISR_ENV_FILE,
  fileURLToPath(new URL('../.env', import.meta.url)),
  fileURLToPath(new URL('../../.env', import.meta.url)),
].filter(Boolean);

for (const envFile of envCandidates) {
  if (!existsSync(envFile)) continue;
  const settings = parse(readFileSync(envFile));
  for (const key of ALLOWED_ENV_KEYS) {
    if (settings[key] !== undefined && settings[key] !== '' && !process.env[key]) {
      process.env[key] = settings[key];
    }
  }
}

export function parseTrustProxy(raw, env = process.env) {
  const effectiveRaw = raw !== undefined ? raw : env?.TRUST_PROXY;
  const fallback = env?.VERCEL === '1' || Boolean(env?.K_SERVICE) ? '1' : 'loopback';
  const value = (effectiveRaw ?? fallback).trim();
  if (!value || value.toLowerCase() === 'false' || value === '0') return false;
  if (value.toLowerCase() === 'true') return true;
  if (/^[1-9][0-9]*$/.test(value)) return Number(value);
  return value;
}

export const config = {
  get supabaseUrl() {
    return process.env.SUPABASE_URL;
  },
  get supabaseKey() {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  },
  get port() {
    return Number(process.env.BACKEND_PORT || process.env.PORT || 3001);
  },
  get host() {
    return process.env.HOST || '127.0.0.1';
  },
  get trustProxy() {
    return parseTrustProxy(process.env.TRUST_PROXY);
  },
  get geminiApiKey() {
    return process.env.GEMINI_API_KEY || '';
  },
  get geminiModel() {
    return (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim();
  },
  get geminiTimeoutMs() {
    const parsed = Number(process.env.GEMINI_TIMEOUT_MS || 25_000);
    return Number.isFinite(parsed) && parsed >= 1000 ? parsed : 25_000;
  },
  get enableDemoTools() {
    return process.env.ENABLE_DEMO_TOOLS === 'true' && process.env.NODE_ENV !== 'production';
  },
};
