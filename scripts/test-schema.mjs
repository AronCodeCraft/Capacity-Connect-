import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

// Load .env.local manually
const env = {};
fs.readFileSync('.env.local', 'utf8').split('\n').forEach(line => {
  const [key, ...val] = line.split('=');
  if (key && val.length) env[key.trim()] = val.join('=').trim();
});

const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY;

console.log('URL:', url);
console.log('Key exists:', !!key);

if (!url || !key) {
  console.error('❌ Missing env vars');
  process.exit(1);
}

const supabase = createClient(url, key);

const tables = ['profiles', 'courses', 'modules', 'lessons', 'enrollments', 'quizzes', 'questions', 'quiz_attempts', 'quiz_answers'];

async function test() {
  try {
    for (const table of tables) {
      const { error } = await supabase.from(table).select('*').limit(1);
      if (error) {
        console.log(`❌ ${table}: ${error.message}`);
      } else {
        console.log(`✅ ${table}: exists`);
      }
    }

    // Check profiles specifically (needs auth session)
    console.log('\n--- Checking profiles with auth session ---');
    if (!env.TEST_EMAIL || !env.TEST_PASSWORD) {
      console.log('❌ Set TEST_EMAIL and TEST_PASSWORD in .env.local.');
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: env.TEST_EMAIL,
      password: env.TEST_PASSWORD
    });

    if (signInError) {
      console.log('❌ Sign in failed:', signInError.message);
    } else {
      console.log('✅ Signed in as trainee');
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .limit(1);

      if (profileError) {
        console.log('❌ profiles table:', profileError.message);
      } else {
        console.log('✅ profiles table:', profile?.[0]?.role || 'row exists');
      }

      await supabase.auth.signOut({ scope: 'local' });
    }

    console.log('\n✅ Schema check complete');

  } catch (err) {
    console.error('❌ Connection failed:', err.message);
  }
}

test();