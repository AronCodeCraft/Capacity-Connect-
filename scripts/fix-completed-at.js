import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = {};
fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach(l => {
  const i = l.indexOf('=');
  if (i > 0) env[l.slice(0, i).trim()] = l.slice(i + 1).trim();
});

async function main() {
  const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  if (!env.TEST_EMAIL || !env.TEST_PASSWORD) {
    throw new Error('Set TEST_EMAIL and TEST_PASSWORD in .env.local before running this script.');
  }
  await sb.auth.signInWithPassword({ email: env.TEST_EMAIL, password: env.TEST_PASSWORD });

  // Fetch attempts with score but no completed_at
  const { data: attempts, error: fetchError } = await sb
    .from('quiz_attempts')
    .select('id, started_at')
    .is('completed_at', null)
    .not('score', 'is', null);

  if (fetchError) {
    console.log('Fetch error:', fetchError.message);
    process.exit(1);
  }

  console.log('Found', attempts?.length, 'attempts to update');

  if (attempts && attempts.length > 0) {
    for (const attempt of attempts) {
      const { error } = await sb
        .from('quiz_attempts')
        .update({ completed_at: attempt.started_at })
        .eq('id', attempt.id);
      if (error) {
        console.log('Error updating', attempt.id, error.message);
      }
    }
    console.log('Updated', attempts.length, 'attempts');
  }

  await sb.auth.signOut({ scope: 'local' });
}

main().catch(console.error);