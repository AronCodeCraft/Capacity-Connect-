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

async function test() {
  try {
    // Test 1: Check connection via auth
    const { data } = await supabase.auth.getSession();
    console.log('✅ Auth connection OK');
    console.log('Session:', data.session ? 'exists' : 'none');

    // Test 2: Sign in as test user
    if (!env.TEST_EMAIL || !env.TEST_PASSWORD) {
      console.error('❌ Set TEST_EMAIL and TEST_PASSWORD in .env.local.');
      return;
    }
    console.log(`\n🔐 Signing in as ${env.TEST_EMAIL}...`);
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: env.TEST_EMAIL,
      password: env.TEST_PASSWORD
    });

    if (signInError) {
      console.error('❌ Sign in failed:', signInError.message);
      return;
    }
    console.log('✅ Signed in:', signInData.user?.email);
    console.log('Session after signin:', signInData.session ? 'exists' : 'none');

    // Test 3: Get session again (should now exist)
    const { data: sessionData } = await supabase.auth.getSession();
    console.log('Session after getSession:', sessionData.session ? 'exists' : 'none');
    console.log('User ID:', sessionData.session?.user?.id);

    // Test 4: Check profiles table access (now authenticated)
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('*')
      .limit(1);

    if (profilesError) {
      console.error('❌ Profiles table error:', profilesError.message);
      console.error('  Code:', profilesError.code);
      console.error('  Details:', profilesError.details);
      console.error('  Hint:', profilesError.hint);
    } else {
      console.log('✅ Profiles table accessible');
      console.log('Profile data:', profiles);
    }

    // Test 5: Check role for current user
    if (sessionData.session?.user) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', sessionData.session.user.id)
        .single();

      if (profileError) {
        console.error('❌ Profile query error:', profileError.message);
      } else {
        console.log('Role:', profile?.role);
      }
    }

    // Sign out
    await supabase.auth.signOut({ scope: 'local' });
    console.log('\n✅ All tests passed!');

  } catch (err) {
    console.error('❌ Connection failed:', err.message);
  }
}

test();