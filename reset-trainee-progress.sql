-- Reset a trainee's course progress to a fresh enrolled state.
--
-- What it removes:
--   * quiz attempts and their saved answers (all courses)
--   * module_progress rows (passed/best score/attempt counts)
--   * the per-user video_progress flag so every lesson is "Not watched" again
--
-- What it keeps:
--   * the profile
--   * the enrollment(s), so the course still appears in My courses
--
-- Run in the Supabase SQL editor (it needs the service/dashboard role, because
-- the app's anon key deliberately has no delete rights on these tables).
--
-- Change the one email below, then run the whole file.

do $$
declare
  v_email    text := 'alex.raj@capacityconnect.co.in';
  v_user     uuid;
  v_attempts int;
  v_progress int;
begin
  select id into v_user from auth.users where email = v_email;

  if v_user is null then
    raise exception 'No auth user found for %', v_email;
  end if;

  delete from public.quiz_answers
  where attempt_id in (
    select id from public.quiz_attempts where user_id = v_user
  );

  delete from public.quiz_attempts where user_id = v_user;

  delete from public.module_progress where user_id = v_user;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'video_progress'
  where id = v_user;

  select count(*) into v_attempts from public.quiz_attempts where user_id = v_user;
  select count(*) into v_progress from public.module_progress where user_id = v_user;

  raise notice 'Reset %: % attempts, % module_progress rows remain.', v_email, v_attempts, v_progress;
end $$;

-- Confirmation: both counts should be 0.
-- Keep this email in sync with the one inside the block above.
select
  (select count(*) from public.quiz_attempts
     where user_id = (select id from auth.users where email = 'alex.raj@capacityconnect.co.in')) as attempts,
  (select count(*) from public.module_progress
     where user_id = (select id from auth.users where email = 'alex.raj@capacityconnect.co.in')) as module_progress;
