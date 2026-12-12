import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = {};
fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach((line) => {
  const index = line.indexOf('=');
  if (index > 0) env[line.slice(0, index).trim()] = line.slice(index + 1).trim();
});

const email = process.argv[2] || env.TEST_EMAIL;
const password = env.TEST_PASSWORD;
const supabase = createClient(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY,
);

async function main() {
  if (!email || !password) {
    throw new Error('Set TEST_EMAIL and TEST_PASSWORD in .env.local (or pass an email) before running this script.');
  }
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    console.log('sign in failed:', signInError.message);
    process.exit(1);
  }

  const { data: quizzes } = await supabase
    .from('quizzes')
    .select('id,passing_score');
  const { data: attempts, error } = await supabase
    .from('quiz_attempts')
    .select('id,quiz_id,score,passed');

  if (error) {
    console.log('fetch failed:', error.message);
    process.exit(1);
  }

  let updated = 0;
  for (const attempt of attempts ?? []) {
    if (attempt.score === null) continue;
    const quiz = (quizzes ?? []).find((row) => row.id === attempt.quiz_id);
    const passed = attempt.score >= (quiz?.passing_score ?? 80);
    if (attempt.passed === passed) continue;

    const { error: updateError } = await supabase
      .from('quiz_attempts')
      .update({ passed })
      .eq('id', attempt.id);
    if (updateError) {
      console.log('update failed for', attempt.id, updateError.message);
    } else {
      updated += 1;
    }
  }

  console.log(`${email}: updated ${updated} of ${attempts?.length ?? 0} attempts`);
  await supabase.auth.signOut({ scope: 'local' });
}

main();
