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

// Update all questions to have correct_index = 1 (second option is correct)
const { data: questions } = await sb.from('questions').select('id');
console.log('Found', questions?.length, 'questions');

if (questions) {
  for (const q of questions) {
    const { error } = await sb.from('questions').update({ correct_index: 1 }).eq('id', q.id);
    if (error) console.log('Error updating', q.id, error.message);
  }
  console.log('Updated all questions to correct_index = 1');
}

await sb.auth.signOut({ scope: 'local' });