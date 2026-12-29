-- ============================================================
-- CAPACITY CONNECT — Quick Answer helper for trainee quizzes
--
-- Demo/jury helper: fills every question in the caller's active
-- attempt with the stored correct option, then submits through the
-- normal submit_quiz_attempt flow so scoring, module progress,
-- notifications and certificate auto-issue all behave exactly as a
-- regular submission.
-- ============================================================

create or replace function public.quick_answer_quiz(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%rowtype;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where id = p_attempt_id
  for update;

  if not found then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;

  if v_attempt.user_id <> v_uid then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  if v_attempt.completed_at is null then
    insert into public.quiz_answers (
      attempt_id,
      question_id,
      selected_option,
      is_correct
    )
    select
      v_attempt.id,
      q.id,
      coalesce(k.correct_index, 0),
      null
    from public.questions q
    left join public.question_keys k on k.question_id = q.id
    where q.quiz_id = v_attempt.quiz_id
    on conflict (attempt_id, question_id) do update
      set selected_option = excluded.selected_option,
          is_correct = null;
  end if;

  -- Delegates grading, module_progress updates, triggers and review
  -- generation to the existing well-tested submit RPC.
  return public.submit_quiz_attempt(v_attempt.id);
end;
$$;

revoke all on function public.quick_answer_quiz(uuid) from public;
grant execute on function public.quick_answer_quiz(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
