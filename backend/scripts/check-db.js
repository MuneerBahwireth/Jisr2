import '../src/config.js';
import { createStore } from '../src/store.js';

const tables = [
  'schema_migrations',
  'specializations',
  'tasks_bank',
  'users',
  'profiles',
  'sessions',
  'attempts',
  'opportunities',
  'bookmarks',
  'applications',
  'shortlists',
];

try {
  const store = createStore();
  await store.health();

  const counts = {};
  for (const table of tables) {
    const { count, error } = await store.client
      .from(`jisr_${table}`)
      .select('*', { head: true, count: 'exact' });
    if (error) throw error;
    counts[table] = count;
  }

  let publishableBlocked = null;
  if (process.env.SUPABASE_PUBLISHABLE_KEY) {
    const response = await fetch(`${process.env.SUPABASE_URL}/rest/v1/jisr_users?select=id&limit=0`, {
      headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(10_000),
    });
    publishableBlocked = [401, 403].includes(response.status);
    if (!publishableBlocked) {
      throw Object.assign(new Error('Browser access must be blocked by RLS'), {
        code: 'RLS_CHECK_FAILED',
      });
    }
  }

  console.log(JSON.stringify({ status: 'ok', storage: 'supabase', tables: counts, publishableBlocked }, null, 2));
} catch (error) {
  console.error('Database check failed:', error.code || error.name || error.message);
  process.exitCode = 1;
}
