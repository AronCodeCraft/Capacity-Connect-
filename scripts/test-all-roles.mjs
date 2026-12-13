import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = {};
fs.readFileSync('.env.local', 'utf8').split('\n').forEach(line => {
  const [key, ...val] = line.split('=');
  if (key && val.length) env[key.trim()] = val.join('=').trim();
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

const accounts = [
  { email: env.TEST_TRAINEE_EMAIL, password: env.TEST_TRAINEE_PASSWORD, expected: 'trainee' },
  { email: env.TEST_TRAINER_EMAIL, password: env.TEST_TRAINER_PASSWORD, expected: 'trainer' },
  { email: env.TEST_ADMIN_EMAIL, password: env.TEST_ADMIN_PASSWORD, expected: 'admin' },
].filter((account) => account.email && account.password);

if (accounts.length === 0) {
  console.error(
    'Set TEST_TRAINEE_EMAIL/PASSWORD, TEST_TRAINER_EMAIL/PASSWORD and TEST_ADMIN_EMAIL/PASSWORD in .env.local.',
  );
  process.exit(1);
}

async function testAll() {
  for (const acc of accounts) {
    console.log(`\n🔐 Testing ${acc.expected}: ${acc.email}`);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: acc.email,
      password: acc.password
    });

    if (error) {
      console.log(`  ❌ Sign in failed: ${error.message}`);
      continue;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .single();

    const match = profile?.role === acc.expected ? '✅' : '❌';
    console.log(`  ${match} Role: ${profile?.role} (expected: ${acc.expected})`);

    await supabase.auth.signOut({ scope: 'local' });
  }
  console.log('\n✅ All role tests complete');
}

testAll();