const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const splitEntries = (value) =>
  (value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

function normalizeHost(value) {
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    return ['http:', 'https:'].includes(url.protocol) ? url.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

function normalizeOrigin(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

/**
 * Strictly parses allowed hosts and CORS origins from environment variables only.
 * No personal/hardcoded deployment hostnames are permitted.
 */
export function deploymentAccess(env = process.env) {
  const vercelHosts =
    env.VERCEL === '1'
      ? [env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean)
      : [];

  const appUrls = [env.APP_URL, env.SHARED_APP_URL].filter(
    (u) => typeof u === 'string' && u.trim() && u.trim() !== 'MY_APP_URL'
  );
  const appHosts = appUrls.map(normalizeHost).filter(Boolean);
  for (const h of [...appHosts]) {
    if (h.startsWith('ais-dev-')) appHosts.push(h.replace(/^ais-dev-/, 'ais-pre-'));
    if (h.startsWith('ais-pre-')) appHosts.push(h.replace(/^ais-pre-/, 'ais-dev-'));
  }

  const hosts = new Set([
    ...LOCAL_HOSTS,
    ...[...splitEntries(env.ALLOWED_HOSTS), ...vercelHosts, ...appHosts].map(normalizeHost).filter(Boolean),
  ]);

  const origins = new Set(
    [...splitEntries(env.ALLOWED_ORIGINS), ...appUrls].map(normalizeOrigin).filter(Boolean)
  );

  return { hosts, origins };
}
