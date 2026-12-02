import '../src/config.js';
import { randomUUID } from 'node:crypto';
import { createStore } from '../src/store.js';
import { hashPassword } from '../src/app.js';

const [, , emailArg, passwordArg, ...nameParts] = process.argv;
const email = (emailArg || '').trim().toLowerCase();
const password = passwordArg || '';
const name = (nameParts.join(' ') || 'مشرف جِسر').trim().slice(0, 80);

if (!email || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8 || password.length > 128) {
  console.error('Usage: node backend/scripts/create-admin.js <email> <password(min 8 chars)> [name]');
  process.exit(2);
}

try {
  const store = createStore();
  const id = randomUUID();
  await store.register({
    p_id: id,
    p_name: name,
    p_email: email,
    p_password: hashPassword(password),
    p_role: 'admin',
    p_major: '',
    p_city: '',
    p_specializations: [],
    p_company: '',
  });
  console.log(JSON.stringify({ status: 'ok', admin: { id, email, name, role: 'admin' } }, null, 2));
} catch (error) {
  if (error.code === '23505') {
    console.error('An account with this email already exists.');
  } else {
    console.error('Failed to create admin account:', error.code || error.message);
  }
  process.exitCode = 1;
}
