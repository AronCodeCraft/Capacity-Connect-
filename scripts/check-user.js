import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = {};
fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach(l => {
  const i = l.indexOf('=');
  if (i > 0) env[l.slice(0, i).trim()] = l.slice(i + 1).trim();
});

const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
await sb.auth.signInWithPassword({ email: 'alexraj@capacityconnect.co.uk', password: 'Capacity2026!' });
const { data: { user } } = await sb.auth.getUser();
console.log('Current user:', user?.id);
await sb.auth.signOut({ scope: 'local' });