// Phase 3 verification: course + module authoring and roster management.
//
// Usage:
//   node scripts/verify-phase3.mjs <adminEmail> <adminPassword> <trainerEmail> <trainerPassword>
// or set TEST_EMAIL / TEST_PASSWORD (admin) and TRAINER_EMAIL / TRAINER_PASSWORD.
//
// The script creates temporary courses, checks the authoring policies, then
// deletes everything it created. Every check prints PASS/FAIL.

import fs from 'fs';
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

const adminEmail = process.argv[2] || env.TEST_EMAIL;
const adminPassword = process.argv[3] || env.TEST_PASSWORD;
const trainerEmail = process.argv[4] || env.TRAINER_EMAIL;
const trainerPassword = process.argv[5] || env.TRAINER_PASSWORD;

if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env.local');
  process.exit(1);
}
if (!adminEmail || !adminPassword || !trainerEmail || !trainerPassword) {
  console.error(
    'Pass <adminEmail> <adminPassword> <trainerEmail> <trainerPassword>, or set TEST_EMAIL / TEST_PASSWORD and TRAINER_EMAIL / TRAINER_PASSWORD.',
  );
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false } });
const trainer = createClient(url, key, { auth: { persistSession: false } });

let failures = 0;
let adminSignedIn = false;
let courseId = null;
let extraCourseId = null;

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
  // 1. Sign in both roles -----------------------------------------
  const adminSignIn = await admin.auth.signInWithPassword({
    email: adminEmail,
    password: adminPassword,
  });
  adminSignedIn = !adminSignIn.error;
  check('admin sign in', adminSignedIn, adminSignIn.error?.message ?? adminEmail);
  if (!adminSignedIn) return;

  const trainerSignIn = await trainer.auth.signInWithPassword({
    email: trainerEmail,
    password: trainerPassword,
  });
  check('trainer sign in', !trainerSignIn.error, trainerSignIn.error?.message ?? trainerEmail);
  if (trainerSignIn.error) return;

  const trainerUserId = trainerSignIn.data.user?.id;
  check('trainer has an auth id', Boolean(trainerUserId));

  const { data: trainerProfile, error: trainerProfileError } = await admin
    .from('profiles')
    .select('id,role,full_name')
    .eq('id', trainerUserId)
    .maybeSingle();
  check(
    'trainer profile is staff',
    !trainerProfileError && trainerProfile?.role === 'trainer',
    trainerProfileError?.message ?? trainerProfile?.role ?? 'missing',
  );

  // 2. Migration pieces -------------------------------------------
  const { error: columnError } = await admin
    .from('modules')
    .select('video_url,content,due_date,passing_score')
    .limit(1);
  check(
    'module authoring columns exist',
    !columnError,
    columnError?.message ?? 'video_url, content, due_date, passing_score',
  );

  const { data: rpcProbe, error: rpcError } = await admin.rpc('reorder_modules', {
    p_course_id: '00000000-0000-0000-0000-000000000000',
    p_module_ids: [],
  });
  const rpcPresent = !rpcError || !/could not find the function|schema cache/i.test(rpcError.message);
  check(
    'reorder_modules RPC is installed',
    rpcPresent,
    rpcError ? `${rpcError.code ?? ''} ${rpcError.message}` : `returned ${rpcProbe}`,
  );

  // 3. Admin authoring flow ---------------------------------------
  const { data: course, error: courseError } = await admin
    .from('courses')
    .insert({
      title: `__phase3_verify_${Date.now()}__`,
      description: 'Temporary Phase 3 verification course',
    })
    .select('id')
    .single();

  check('admin creates a course', !courseError && Boolean(course?.id), messageOf(courseError));
  if (!course?.id) return;
  courseId = course.id;

  const { data: moduleOne, error: moduleOneError } = await admin
    .from('modules')
    .insert({
      course_id: courseId,
      title: 'Verification module one',
      position: 1,
      video_url: 'https://www.youtube.com/watch?v=CIHkuLgeBcA',
      content: '# One',
    })
    .select('id,position')
    .single();
  check('admin creates module one', !moduleOneError && Boolean(moduleOne?.id), messageOf(moduleOneError));

  const { data: moduleTwo, error: moduleTwoError } = await admin
    .from('modules')
    .insert({
      course_id: courseId,
      title: 'Verification module two',
      position: 2,
      content: null,
    })
    .select('id,position')
    .single();
  check('admin creates module two', !moduleTwoError && Boolean(moduleTwo?.id), messageOf(moduleTwoError));

  if (!moduleOne?.id || !moduleTwo?.id) return;

  const { data: savedModule, error: saveModuleError } = await admin
    .from('modules')
    .update({
      title: 'Verification module one edited',
      content: '# Edited',
      due_date: new Date('2026-12-20T10:00:00').toISOString(),
    })
    .eq('id', moduleOne.id)
    .select('id,title,content,due_date')
    .maybeSingle();
  check(
    'admin edits module content and due date',
    !saveModuleError &&
      savedModule?.title === 'Verification module one edited' &&
      Boolean(savedModule?.content) &&
      Boolean(savedModule?.due_date),
    saveModuleError?.message ?? savedModule?.title,
  );

  const { error: reorderError } = await admin.rpc('reorder_modules', {
    p_course_id: courseId,
    p_module_ids: [moduleTwo.id, moduleOne.id],
  });
  check('admin reorders modules through the RPC', !reorderError, messageOf(reorderError));

  if (!reorderError) {
    const { data: order } = await admin
      .from('modules')
      .select('id,position')
      .eq('course_id', courseId)
      .order('position', { ascending: true });
    check(
      'module order is persisted',
      order?.[0]?.id === moduleTwo.id && order?.[1]?.id === moduleOne.id,
      JSON.stringify(order ?? []),
    );
  }

  const { data: traineeProfile, error: traineeError } = await admin
    .from('profiles')
    .select('id,role')
    .eq('role', 'trainee')
    .limit(1)
    .maybeSingle();
  check('a trainee profile is available', !traineeError && Boolean(traineeProfile?.id), messageOf(traineeError));

  let enrolledTraineeId = null;
  if (traineeProfile?.id) {
    const { error: enrollError } = await admin
      .from('enrollments')
      .insert({ user_id: traineeProfile.id, course_id: courseId });
    check('admin enrolls a trainee', !enrollError, messageOf(enrollError));

    const { data: removed, error: removeError } = await admin
      .from('enrollments')
      .delete()
      .eq('user_id', traineeProfile.id)
      .eq('course_id', courseId)
      .select('user_id')
      .maybeSingle();
    check('admin removes a trainee', !removeError && Boolean(removed?.user_id), messageOf(removeError));
    enrolledTraineeId = traineeProfile.id;
  }

  const { data: assigned, error: assignError } = await admin
    .from('courses')
    .update({ trainer_id: trainerUserId })
    .eq('id', courseId)
    .select('id,trainer_id')
    .maybeSingle();
  check(
    'admin assigns the course to the trainer',
    !assignError && assigned?.trainer_id === trainerUserId,
    assignError?.message ?? 'assigned',
  );

  // 4. Unassigned course for the denial check ----------------------
  const { data: extraCourse, error: extraCourseError } = await admin
    .from('courses')
    .insert({ title: `__phase3_verify_extra_${Date.now()}__` })
    .select('id')
    .single();
  check('admin creates an unassigned course', !extraCourseError && Boolean(extraCourse?.id), messageOf(extraCourseError));

  let extraModule = null;
  if (extraCourse?.id) {
    extraCourseId = extraCourse.id;
    const { data: created } = await admin
      .from('modules')
      .insert({
        course_id: extraCourseId,
        title: 'Unassigned module',
        position: 1,
      })
      .select('id')
      .single();
    extraModule = created;
  }
  check('unassigned course has a module', Boolean(extraModule?.id));

  // 5. Trainer authoring flow -------------------------------------
  const { data: trainerEdit, error: trainerEditError } = await trainer
    .from('modules')
    .update({ title: 'Trainer edited module' })
    .eq('id', moduleOne.id)
    .select('id,title')
    .maybeSingle();
  check(
    'trainer edits a module on their course',
    !trainerEditError && trainerEdit?.title === 'Trainer edited module',
    trainerEditError?.message ?? trainerEdit?.title ?? 'no row',
  );

  const { data: trainerCourseEdit, error: trainerCourseEditError } = await trainer
    .from('courses')
    .update({ description: 'Trainer edited description' })
    .eq('id', courseId)
    .select('id,description')
    .maybeSingle();
  check(
    'trainer edits their own course details',
    !trainerCourseEditError &&
      trainerCourseEdit?.description === 'Trainer edited description',
    trainerCourseEditError?.message ?? trainerCourseEdit?.description ?? 'no row',
  );

  const { data: reassigned, error: reassignError } = await trainer
    .from('courses')
    .update({ trainer_id: null })
    .eq('id', courseId)
    .select('id,trainer_id')
    .maybeSingle();
  check(
    'trainer cannot re-assign the course',
    Boolean(reassignError) || reassigned === null,
    reassignError?.message ?? 'write rejected',
  );

  if (extraModule?.id) {
    const { data: otherEdit, error: otherEditError } = await trainer
      .from('modules')
      .update({ title: 'Should not change' })
      .eq('id', extraModule.id)
      .select('id,title')
      .maybeSingle();
    check(
      'trainer cannot edit an unassigned course',
      Boolean(otherEditError) || otherEdit === null,
      otherEditError?.message ?? 'write rejected',
    );
  }

  const { data: trainerAdded, error: trainerAddedError } = await trainer
    .from('modules')
    .insert({
      course_id: courseId,
      title: 'Trainer added module',
      position: 99,
    })
    .select('id,title')
    .maybeSingle();
  check(
    'trainer adds a module to their course',
    !trainerAddedError && trainerAdded?.title === 'Trainer added module',
    trainerAddedError?.message ?? trainerAdded?.title ?? 'no row',
  );

  if (enrolledTraineeId) {
    console.log(`\nRoster probe used trainee ${enrolledTraineeId.slice(0, 8)}… and removed it again.`);
  }
}

try {
  await main();
} finally {
  // Clean up every temporary row. Deleting the course cascades modules,
  // quizzes, attempts and enrollments.
  if (adminSignedIn) {
    if (courseId) await admin.from('courses').delete().eq('id', courseId);
    if (extraCourseId) await admin.from('courses').delete().eq('id', extraCourseId);
  }
  // Local sign-out only. A default signOut() is global and would revoke the
  // same account's session in the person's browser.
  await admin.auth.signOut({ scope: 'local' });
  await trainer.auth.signOut({ scope: 'local' });
}

console.log('');
if (failures === 0) {
  console.log('ALL CHECKS PASSED');
  process.exit(0);
}

console.log(`${failures} CHECK${failures === 1 ? '' : 'S'} FAILED`);
process.exit(1);
