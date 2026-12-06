import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const app = express();
const root = dirname(fileURLToPath(import.meta.url));
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const envHosts = new Set(
  (process.env.ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
);
if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
  try {
    envHosts.add(new URL(process.env.APP_URL).hostname.toLowerCase());
  } catch {
    // ignore malformed APP_URL
  }
}

app.disable('x-powered-by');
app.set('trust proxy', 'loopback');

app.use((req, res, next) => {
  if (req.path === '/healthz') {
    return res.status(200).json({ status: 'ok' });
  }
  const host = req.hostname?.toLowerCase();
  const isCloudRunEnv = Boolean(process.env.K_SERVICE || process.env.K_REVISION);
  const isCloudRun =
    (Boolean(process.env.APP_URL) || isCloudRunEnv) && Boolean(host && host.endsWith('.run.app'));
  if (!host || (!localHosts.has(host) && !envHosts.has(host) && !isCloudRun)) {
    return res.status(403).send('Host not allowed');
  }
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

// Forward /api same-origin to backend, preserving cookies and host headers
app.use(
  createProxyMiddleware({
    pathFilter: '/api',
    target: process.env.BACKEND_URL || 'http://127.0.0.1:3001',
    changeOrigin: false,
    xfwd: true,
    on: {
      error: (_err, _req, res) => {
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        }
        res.end(JSON.stringify({ error: 'خدمة البيانات غير متاحة مؤقتاً. حاول مرة أخرى.' }));
      },
    },
  })
);

app.use('/assets', express.static(resolve(root, 'dist/assets'), { immutable: true, maxAge: '1y' }));
app.use(express.static(resolve(root, 'dist'), { index: false, maxAge: '1h' }));

app.get('/{*splat}', (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(resolve(root, 'dist/index.html'));
});

const port = Number(process.env.FRONTEND_PORT || process.env.PORT || 3000);
const host = process.env.FRONTEND_HOST || '0.0.0.0';
app.listen(port, host, () => console.log(`JISR Unified frontend ready on ${host}:${port}`));
