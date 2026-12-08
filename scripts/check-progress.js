import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = {};
fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach(l => {
  const i = l.indexOf('=');
  if (i > 0) env[l.slice(0, i).trim()] = l.slice(i + 1).trim();
});

const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
await sb.auth.signInWithPassword({ email: 'alexraj@capacityconnect.co.uk', password: 'Capacity2026!' });

const mp = await sb.from('module_progress').select('*').eq('user_id', '2531f143-42ce-4448-a13c-2e84da8fdb00');
console.log('Module progress:', JSON.stringify(mp.data, null, 2));

const qa = await sb.from('quiz_attempts').select('*').eq('user_id', '2531f143-42ce-4448-a13c-2e84da8fdb00').order('started_at', {ascending: false});
console.log('Quiz attempts:', JSON.stringify(qa.data, null, 2));

await sb.auth.signOut({ scope: 'local' });