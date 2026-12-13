// Phase 2 verification. Read-only: it never creates a real attempt.
//
// Usage:
//   node scripts/verify-phase2.mjs <email> <password>
// or set TEST_EMAIL / TEST_PASSWORD in .env.local.
//
// Run it once as a trainee and once as an admin/trainer. Every check prints
// PASS/FAIL so the phase can be signed off from the terminal.

import fs from 'fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const env = {};
if (fs.existsSync('.env.local')) {
  fs.readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .forEach((line) => {
      const index = line.indexOf('=');
      if (index > 0) env[line.slice(0, index).trim()] = line.slice(index + 1).trim();
    });
}

const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY;
const email = process.argv[2] || env.TEST_EMAIL;
const password = process.argv[3] || env.TEST_PASSWORD;

if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env.local');
  process.exit(1);
}
if (!email || !password) {
  console.error('Pass <email> <password> or set TEST_EMAIL / TEST_PASSWORD.');
  process.exit(1);
}

const supabase = createClient(url, key);
let failures = 0;

function check(name, condition, detail = '') {
  if (condition) {
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function messageOf(error) {
  return error?.message ?? '';
}

async function main() {
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  check('sign in', !signInError, signInError?.message ?? email);
  if (signInError) process.exit(1);

  const { data: roleData } = await supabase.rpc('is_staff');
  const isStaff = Boolean(roleData);
  console.log(`\nRole: ${isStaff ? 'staff' : 'trainee'} (${email})\n`);

  // 1. questions no longer exposes the answer key.
  const { data: questionRows, error: questionError } = await supabase
    .from('questions')
    .select('*')
    .limit(1);
  check('questions readable', !questionError, questionError?.message ?? 'ok');
  const questionKeys = Object.keys(questionRows?.[0] ?? {});
  check(
    'questions has no correct_index column',
    !questionError && !questionKeys.includes('correct_index'),
    questionKeys.join(', ') || 'no rows',
  );

  // 2. Private answer keys are not directly readable.
  const { data: keyRows, error: keyError } = await supabase
    .from('question_keys')
    .select('*')
    .limit(1);
  check(
    'question_keys is not client-readable',
    keyError !== null || (keyRows ?? []).length === 0,
    keyError?.message ?? 'returned no rows',
  );

  // 3. Direct writes are blocked.
  const { error: attemptWrite } = await supabase
    .from('quiz_attempts')
    .insert({ quiz_id: '00000000-0000-0000-0000-000000000000', user_id: randomUUID() });
  check('direct quiz_attempts insert denied', attemptWrite !== null, messageOf(attemptWrite));

  const { error: progressWrite } = await supabase
    .from('module_progress')
    .insert({ user_id: randomUUID(), module_id: '00000000-0000-0000-0000-000000000000' });
  check('direct module_progress insert denied', progressWrite !== null, messageOf(progressWrite));

  const { error: answerWrite } = await supabase
    .from('quiz_answers')
    .insert({
      attempt_id: '00000000-0000-0000-0000-000000000000',
      question_id: '00000000-0000-0000-0000-000000000000',
      selected_option: 0,
    });
  check('direct quiz_answers insert denied', answerWrite !== null, messageOf(answerWrite));

  const { error: keyWrite } = await supabase
    .from('question_keys')
    .insert({ question_id: '00000000-0000-0000-0000-000000000000', correct_index: 0 });
  check('direct question_keys insert denied', keyWrite !== null, messageOf(keyWrite));

  // 4. Video progress table exists and is readable (own rows only).
  const { error: videoError } = await supabase
    .from('module_video_progress')
    .select('module_id,percent,completed')
    .limit(1);
  check('module_video_progress readable', !videoError, videoError?.message ?? 'ok');

  // 5. Every Phase 2 RPC exists. Random ids prove the function is called
  //    instead of "function not found", without creating real records.
  const rpcProbes = [
    ['module_unlocked', {
      p_course_id: '00000000-0000-0000-0000-000000000000',
      p_module_id: '00000000-0000-0000-0000-000000000000',
    }, 'boolean'],
    ['final_unlocked', { p_course_id: '00000000-0000-0000-0000-000000000000' }, 'boolean'],
    ['start_quiz_attempt', { p_quiz_id: '00000000-0000-0000-0000-000000000000' }, 'Quiz not found'],
    ['save_quiz_answer', {
      p_attempt_id: '00000000-0000-0000-0000-000000000000',
      p_question_id: '00000000-0000-0000-0000-000000000000',
      p_selected_option: 0,
    }, 'Attempt not found'],
    ['submit_quiz_attempt', { p_attempt_id: '00000000-0000-0000-0000-000000000000' }, 'Attempt not found'],
    ['get_attempt_review', { p_attempt_id: '00000000-0000-0000-0000-000000000000' }, 'Attempt not found'],
    ['record_video_progress', {
      p_module_id: '00000000-0000-0000-0000-000000000000',
      p_watched_seconds: 0,
      p_duration_seconds: 0,
    }, 'Module not found'],
  ];

  for (const [name, args, expected] of rpcProbes) {
    const { data, error } = await supabase.rpc(name, args);
    if (expected === 'boolean') {
      check(`${name} exists`, !error, error?.message ?? `returned ${data}`);
    } else {
      check(
        `${name} exists`,
        messageOf(error).includes(expected),
        messageOf(error) || `returned ${JSON.stringify(data)}`,
      );
    }
  }

  const { error: createQuizError } = await supabase.rpc('create_quiz_with_questions', {
    p_course_id: '00000000-0000-0000-0000-000000000000',
    p_title: 'probe',
    p_time_limit_minutes: 1,
    p_passing_score: 80,
    p_questions: [],
  });
  check(
    'create_quiz_with_questions exists',
    isStaff
      ? !createQuizError || !messageOf(createQuizError).includes('Could not find')
      : messageOf(createQuizError).includes('Only staff'),
    messageOf(createQuizError) || (isStaff ? 'staff can author' : 'unexpected'),
  );

  const { error: keyAdminError } = await supabase.rpc('admin_set_question_key', {
    p_question_id: '00000000-0000-0000-0000-000000000000',
    p_correct_index: 0,
  });
  check(
    'admin_set_question_key exists',
    isStaff
      ? messageOf(keyAdminError).includes('Question not found')
      : messageOf(keyAdminError).includes('Only staff'),
    messageOf(keyAdminError) || 'no error',
  );

  console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}`);
  await supabase.auth.signOut({ scope: 'local' });
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
