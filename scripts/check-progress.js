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
const userId = user?.id ?? process.argv[2];
if (!userId) {
  throw new Error('Pass a user id as the first argument or sign in as that user.');
}

const mp = await sb.from('module_progress').select('*').eq('user_id', userId);
console.log('Module progress:', JSON.stringify(mp.data, null, 2));

const qa = await sb.from('quiz_attempts').select('*').eq('user_id', userId).order('started_at', {ascending: false});
console.log('Quiz attempts:', JSON.stringify(qa.data, null, 2));

await sb.auth.signOut({ scope: 'local' });