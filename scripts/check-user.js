import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = {};
fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach(l => {
  const i = l.indexOf('=');
  if (i > 0) env[l.slice(0, i).trim()] = l.slice(i + 1).trim();
});

const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const email = env.TEST_EMAIL;
const password = env.TEST_PASSWORD;
if (!email || !password) {
  throw new Error('Set TEST_EMAIL and TEST_PASSWORD in .env.local before running this script.');
}
await sb.auth.signInWithPassword({ email, password });
const { data: { user } } = await sb.auth.getUser();
console.log('Current user:', user?.id);
await sb.auth.signOut({ scope: 'local' });