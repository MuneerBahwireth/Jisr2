import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../backend/src/config.js';
import { createStore } from '../backend/src/store.js';
import { createApp } from '../backend/src/app.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const frontendDistDir = resolve(rootDir, 'frontend/dist');
const staticDir = existsSync(resolve(frontendDistDir, 'index.html')) ? frontendDistDir : null;

if (!staticDir) {
  console.warn('[JISR] frontend/dist/index.html not found — serving API and health endpoints only');
}

const port = Number(process.env.PORT || process.env.FRONTEND_PORT || 3000);
const host = process.env.FRONTEND_HOST || '0.0.0.0';

const store = createStore();
const app = createApp({ store, staticDir });

const server = app.listen(port, host, () => {
  console.log(`JISR Unified server listening on ${host}:${port}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
