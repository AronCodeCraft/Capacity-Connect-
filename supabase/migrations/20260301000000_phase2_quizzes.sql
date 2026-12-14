-- ============================================================
-- CAPACITY CONNECT — Phase 2: server-side quizzes, resumeable timers,
-- real video tracking.
--
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- 1. Answer keys move to a private table (no client reads)
-- 2. Quiz attempts, answers and module progress can only be written
--    through security-definer RPCs
-- 3. Attempts are graded on the server and resume after a reload
-- 4. Video watch progress is stored per user/module
-- ============================================================

-- 0. Schema compatibility ---------------------------------------
-- These columns exist in the live project but were added outside the
-- repository migrations. Adding them here keeps a fresh project usable.
alter table public.quizzes
  add column if not exists module_id uuid references public.modules(id) on delete cascade,
  add column if not exists quiz_type text not null default 'module';

-- The live project created quiz_type as an enum, while a fresh project gets
-- text. Normalise both to text so RPC parameters (which are text) can be
-- written without a cast.
do $$
declare
  v_data_type text;
begin
  select c.data_type
  into v_data_type
  from information_schema.columns c
  where c.table_schema = 'public'
    and c.table_name = 'quizzes'
    and c.column_name = 'quiz_type';

  if v_data_type = 'USER-DEFINED' then
    alter table public.quizzes alter column quiz_type drop default;
    alter table public.quizzes drop constraint if exists quizzes_quiz_type_check;
    alter table public.quizzes
      alter column quiz_type type text using quiz_type::text;
    update public.quizzes set quiz_type = 'module' where quiz_type is null;
    alter table public.quizzes alter column quiz_type set default 'module';
    alter table public.quizzes alter column quiz_type set not null;
  end if;
end
$$;

alter table public.quizzes
  drop constraint if exists quizzes_quiz_type_check;
alter table public.quizzes
  add constraint quizzes_quiz_type_check
  check (quiz_type in ('module', 'final'));

-- ============================================================
-- 1. Private answer keys
-- ============================================================
create table if not exists public.question_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_index int not null check (correct_index >= 0),
  created_at timestamptz not null default now()
);

alter table public.question_keys enable row level security;

-- No policies for anon/authenticated: only the security-definer
-- functions below (and service_role) may read or write these keys.
revoke all on public.question_keys from anon, authenticated;
grant select, insert, update, delete on public.question_keys to service_role;

-- Backfill from the legacy questions.correct_index column when present.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'questions'
      and column_name = 'correct_index'
  ) then
    execute $sql$
      insert into public.question_keys (question_id, correct_index)
      select id, greatest(coalesce(correct_index, 0), 0)
      from public.questions
      on conflict (question_id) do update
        set correct_index = excluded.correct_index
    $sql$;
  end if;
end
$$;

-- Derive a key from the legacy `correct: true` flag inside options.
insert into public.question_keys (question_id, correct_index)
select
  q.id,
  coalesce((
    select (opt.ord - 1)
    from jsonb_array_elements(q.options) with ordinality as opt(value, ord)
    where jsonb_typeof(opt.value) = 'object'
      and (
        coalesce(opt.value->>'correct', '') in ('true', 't', '1')
        or coalesce(opt.value->>'isCorrect', '') in ('true', 't', '1')
        or coalesce(opt.value->>'is_correct', '') in ('true', 't', '1')
      )
    limit 1
  ), 0)
from public.questions q
left join public.question_keys k on k.question_id = q.id
where k.question_id is null
  and jsonb_typeof(q.options) = 'array'
on conflict (question_id) do nothing;

-- Any question still without a key falls back to the first option.
insert into public.question_keys (question_id, correct_index)
select q.id, 0
from public.questions q
left join public.question_keys k on k.question_id = q.id
where k.question_id is null
on conflict (question_id) do nothing;

-- Strip correct-answer flags from the public options payload. Options
-- become a simple array of strings, so nothing on the questions table
-- hints at the answer.
update public.questions q
set options = normalized.options
from (
  select
    q2.id,
    jsonb_agg(
      case
        when jsonb_typeof(opt.value) = 'string' then opt.value
        when jsonb_typeof(opt.value) = 'object' then to_jsonb(coalesce(
          nullif(opt.value->>'text', ''),
          nullif(opt.value->>'label', ''),
          nullif(opt.value->>'value', ''),
          'Option ' || opt.ord
        ))
        else to_jsonb(opt.value::text)
      end
      order by opt.ord
    ) as options
  from public.questions q2
  cross join lateral jsonb_array_elements(
    case
      when jsonb_typeof(q2.options) = 'array' then q2.options
      else '[]'::jsonb
    end
  ) with ordinality as opt(value, ord)
  group by q2.id
) normalized
where q.id = normalized.id
  and exists (
    select 1
    from jsonb_array_elements(q.options) as element
    where jsonb_typeof(element) = 'object'
  );

alter table public.questions drop column if exists correct_index;

-- ============================================================
-- 2. Attempt + answer integrity
-- ============================================================
alter table public.quiz_attempts
  add column if not exists expires_at timestamptz,
  add column if not exists duration_seconds int,
  add column if not exists total_questions int,
  add column if not exists correct_count int;

-- Remove abandoned in-progress attempts from before this feature so the
-- new one-active-attempt index can be created. Submitted attempts are kept.
delete from public.quiz_attempts
where completed_at is null;

create unique index if not exists quiz_attempts_active_user_quiz_key
  on public.quiz_attempts (user_id, quiz_id)
  where completed_at is null;

-- Deduplicate saved answers before enforcing one row per question.
delete from public.quiz_answers a
using public.quiz_answers b
where a.ctid < b.ctid
  and a.attempt_id = b.attempt_id
  and a.question_id = b.question_id;

create unique index if not exists quiz_answers_attempt_question_key
  on public.quiz_answers (attempt_id, question_id);

-- Direct writes are disabled: the RPCs below are the only way to
-- record an answer, submit an attempt or change module progress.
revoke insert, update, delete on public.quiz_attempts from authenticated;
revoke insert, update, delete on public.quiz_answers from authenticated;
revoke insert, update, delete on public.module_progress from authenticated;

grant select on public.quiz_attempts, public.quiz_answers, public.module_progress
  to authenticated;
grant all on public.quiz_attempts, public.quiz_answers, public.module_progress
  to service_role;

-- ============================================================
-- 3. Server-side lock checks
-- ============================================================
create or replace function public.module_unlocked(
  p_course_id uuid,
  p_module_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_position int;
  v_unmet int;
begin
  if auth.uid() is null or not public.is_active_user() then
    return false;
  end if;

  select m.position into v_position
  from public.modules m
  where m.id = p_module_id
    and m.course_id = p_course_id;

  if v_position is null then
    return false;
  end if;

  select count(*)::int into v_unmet
  from public.modules prior
  where prior.course_id = p_course_id
    and prior.position < v_position
    and not exists (
      select 1
      from public.module_progress progress
      where progress.user_id = auth.uid()
        and progress.module_id = prior.id
        and progress.passed = true
    );

  return v_unmet = 0;
end;
$$;

create or replace function public.final_unlocked(p_course_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_total int;
  v_unmet int;
begin
  if auth.uid() is null or not public.is_active_user() then
    return false;
  end if;

  select count(*)::int into v_total
  from public.modules
  where course_id = p_course_id;

  if v_total = 0 then
    return false;
  end if;

  select count(*)::int into v_unmet
  from public.modules m
  where m.course_id = p_course_id
    and not exists (
      select 1
      from public.module_progress progress
      where progress.user_id = auth.uid()
        and progress.module_id = m.id
        and progress.passed = true
    );

  return v_unmet = 0;
end;
$$;

-- ============================================================
-- 4. Start / save / submit / review
-- ============================================================
create or replace function public.start_quiz_attempt(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz public.quizzes%rowtype;
  v_attempt public.quiz_attempts%rowtype;
  v_now timestamptz := now();
  v_expires timestamptz;
  v_questions jsonb;
  v_answers jsonb;
  v_result jsonb;
  v_question_count int;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  -- Serialise concurrent starts for the same trainee and quiz.
  perform pg_advisory_xact_lock(
    hashtextextended(v_uid::text || ':' || p_quiz_id::text, 0)
  );

  select * into v_quiz
  from public.quizzes
  where id = p_quiz_id;

  if not found then
    raise exception 'Quiz not found' using errcode = 'P0002';
  end if;

  if v_quiz.quiz_type = 'module' then
    -- Module quizzes are gated by earlier modules. A course-level quiz
    -- without a module is a standalone assessment and stays open.
    if v_quiz.module_id is not null
       and not public.module_unlocked(v_quiz.course_id, v_quiz.module_id) then
      raise exception 'This module is locked' using errcode = '42501';
    end if;
  elsif v_quiz.quiz_type = 'final' then
    if not public.final_unlocked(v_quiz.course_id) then
      raise exception 'The final assessment is locked' using errcode = '42501';
    end if;
  else
    raise exception 'Unknown quiz type' using errcode = '22023';
  end if;

  select count(*)::int into v_question_count
  from public.questions
  where quiz_id = p_quiz_id;

  if v_question_count = 0 then
    raise exception 'This quiz has no questions yet' using errcode = 'P0002';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where user_id = v_uid
    and quiz_id = p_quiz_id
    and completed_at is null
  order by started_at desc
  limit 1;

  if found then
    -- Resume. If the timer ran out while the tab was closed, grade the
    -- saved answers and return the final result instead of a new attempt.
    if v_attempt.expires_at is not null and v_now >= v_attempt.expires_at then
      v_result := public.submit_quiz_attempt(v_attempt.id);
      return jsonb_build_object(
        'status', 'submitted',
        'result', v_result,
        'server_now', v_now
      );
    end if;
  else
    v_expires := case
      when v_quiz.time_limit_minutes is not null
        then v_now + make_interval(mins => v_quiz.time_limit_minutes)
      else null
    end;

    insert into public.quiz_attempts (
      quiz_id,
      user_id,
      started_at,
      expires_at,
      duration_seconds,
      total_questions
    )
    values (
      p_quiz_id,
      v_uid,
      v_now,
      v_expires,
      case
        when v_quiz.time_limit_minutes is not null
          then v_quiz.time_limit_minutes * 60
        else null
      end,
      v_question_count
    )
    returning * into v_attempt;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'text', q.text,
        'options', q.options,
        'position', q.position
      )
      order by q.position
    ),
    '[]'::jsonb
  )
  into v_questions
  from public.questions q
  where q.quiz_id = p_quiz_id;

  select coalesce(jsonb_object_agg(a.question_id::text, a.selected_option), '{}'::jsonb)
  into v_answers
  from public.quiz_answers a
  where a.attempt_id = v_attempt.id
    and a.selected_option is not null;

  return jsonb_build_object(
    'status', 'in_progress',
    'attempt_id', v_attempt.id,
    'quiz_id', p_quiz_id,
    'quiz', jsonb_build_object(
      'id', v_quiz.id,
      'title', v_quiz.title,
      'course_id', v_quiz.course_id,
      'module_id', v_quiz.module_id,
      'quiz_type', v_quiz.quiz_type,
      'passing_score', coalesce(v_quiz.passing_score, 80),
      'time_limit_minutes', v_quiz.time_limit_minutes
    ),
    'questions', v_questions,
    'answers', v_answers,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'server_now', v_now
  );
end;
$$;

create or replace function public.save_quiz_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_selected_option int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%rowtype;
  v_question_quiz uuid;
  v_option_count int;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where id = p_attempt_id;

  if not found or v_attempt.user_id <> v_uid then
    raise exception 'Attempt not found' using errcode = '42501';
  end if;

  if v_attempt.completed_at is not null then
    raise exception 'This attempt is already submitted' using errcode = '42501';
  end if;

  if v_attempt.expires_at is not null and now() >= v_attempt.expires_at then
    raise exception 'The time limit has been reached' using errcode = '42501';
  end if;

  select
    q.quiz_id,
    case
      when jsonb_typeof(q.options) = 'array' then jsonb_array_length(q.options)
      else null
    end
  into v_question_quiz, v_option_count
  from public.questions q
  where q.id = p_question_id;

  if v_question_quiz is null or v_question_quiz <> v_attempt.quiz_id then
    raise exception 'Question not found in this quiz' using errcode = 'P0002';
  end if;

  if p_selected_option is null then
    delete from public.quiz_answers
    where attempt_id = p_attempt_id
      and question_id = p_question_id;
    return;
  end if;

  if p_selected_option < 0
     or (v_option_count is not null and p_selected_option >= v_option_count) then
    raise exception 'Invalid answer option' using errcode = '22023';
  end if;

  insert into public.quiz_answers (
    attempt_id,
    question_id,
    selected_option,
    is_correct
  )
  values (
    p_attempt_id,
    p_question_id,
    p_selected_option,
    null
  )
  on conflict (attempt_id, question_id) do update
    set selected_option = excluded.selected_option,
        is_correct = null;
end;
$$;

create or replace function public.submit_quiz_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%rowtype;
  v_quiz public.quizzes%rowtype;
  v_total int;
  v_correct int;
  v_score int;
  v_passed boolean;
  v_now timestamptz := now();
  v_review jsonb;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where id = p_attempt_id;

  if not found then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;

  if v_attempt.user_id <> v_uid and not public.is_staff() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_quiz
  from public.quizzes
  where id = v_attempt.quiz_id;

  if not found then
    raise exception 'Quiz not found' using errcode = 'P0002';
  end if;

  select count(*)::int into v_total
  from public.questions
  where quiz_id = v_quiz.id;

  if v_attempt.completed_at is null then
    select count(*)::int into v_correct
    from public.quiz_answers a
    join public.question_keys k on k.question_id = a.question_id
    join public.questions q on q.id = a.question_id and q.quiz_id = v_quiz.id
    where a.attempt_id = v_attempt.id
      and a.selected_option is not null
      and a.selected_option = k.correct_index;

    update public.quiz_answers a
    set is_correct = (
      a.selected_option is not null
      and a.selected_option = k.correct_index
    )
    from public.question_keys k
    where a.attempt_id = v_attempt.id
      and k.question_id = a.question_id;

    v_score := case
      when v_total > 0
        then round((v_correct::numeric / v_total::numeric) * 100)::int
      else 0
    end;
    v_passed := v_score >= coalesce(v_quiz.passing_score, 80);

    update public.quiz_attempts
    set score = v_score,
        passed = v_passed,
        completed_at = v_now,
        correct_count = v_correct,
        total_questions = v_total
    where id = v_attempt.id;

    if v_quiz.module_id is not null then
      insert into public.module_progress (
        user_id,
        module_id,
        passed,
        passed_at,
        best_score,
        attempts
      )
      values (
        v_attempt.user_id,
        v_quiz.module_id,
        v_passed,
        case when v_passed then v_now else null end,
        v_score,
        1
      )
      on conflict (user_id, module_id) do update
        set passed = public.module_progress.passed or excluded.passed,
            passed_at = coalesce(
              public.module_progress.passed_at,
              excluded.passed_at
            ),
            best_score = greatest(
              coalesce(public.module_progress.best_score, 0),
              excluded.best_score
            ),
            attempts = coalesce(public.module_progress.attempts, 0) + 1;
    end if;

    v_attempt.score := v_score;
    v_attempt.passed := v_passed;
    v_attempt.completed_at := v_now;
    v_attempt.correct_count := v_correct;
    v_attempt.total_questions := v_total;
  else
    v_score := coalesce(v_attempt.score, 0);
    v_passed := coalesce(v_attempt.passed, false);
    v_correct := coalesce(
      v_attempt.correct_count,
      (
        select count(*)::int
        from public.quiz_answers
        where attempt_id = v_attempt.id
          and is_correct = true
      )
    );
    v_total := coalesce(
      v_attempt.total_questions,
      (
        select count(*)::int
        from public.questions
        where quiz_id = v_quiz.id
      )
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'text', q.text,
        'options', q.options,
        'position', q.position,
        'selected_option', a.selected_option,
        'correct_index', k.correct_index,
        'is_correct', (
          a.selected_option is not null
          and a.selected_option = k.correct_index
        )
      )
      order by q.position
    ),
    '[]'::jsonb
  )
  into v_review
  from public.questions q
  left join public.question_keys k on k.question_id = q.id
  left join public.quiz_answers a
    on a.attempt_id = v_attempt.id
   and a.question_id = q.id
  where q.quiz_id = v_quiz.id;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'quiz_id', v_quiz.id,
    'quiz_title', v_quiz.title,
    'score', v_score,
    'passed', v_passed,
    'correct_count', v_correct,
    'total_questions', v_total,
    'passing_score', coalesce(v_quiz.passing_score, 80),
    'started_at', v_attempt.started_at,
    'completed_at', v_attempt.completed_at,
    'review', v_review
  );
end;
$$;

create or replace function public.get_attempt_review(p_attempt_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%rowtype;
  v_quiz public.quizzes%rowtype;
  v_review jsonb;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_attempt
  from public.quiz_attempts
  where id = p_attempt_id;

  if not found then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;

  if v_attempt.user_id <> v_uid and not public.is_staff() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  if v_attempt.completed_at is null then
    raise exception 'This attempt is not complete' using errcode = '42501';
  end if;

  select * into v_quiz
  from public.quizzes
  where id = v_attempt.quiz_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'text', q.text,
        'options', q.options,
        'position', q.position,
        'selected_option', a.selected_option,
        'correct_index', k.correct_index,
        'is_correct', (
          a.selected_option is not null
          and a.selected_option = k.correct_index
        )
      )
      order by q.position
    ),
    '[]'::jsonb
  )
  into v_review
  from public.questions q
  left join public.question_keys k on k.question_id = q.id
  left join public.quiz_answers a
    on a.attempt_id = v_attempt.id
   and a.question_id = q.id
  where q.quiz_id = v_attempt.quiz_id;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'quiz_id', v_attempt.quiz_id,
    'quiz_title', v_quiz.title,
    'score', v_attempt.score,
    'passed', v_attempt.passed,
    'correct_count', coalesce(
      v_attempt.correct_count,
      (
        select count(*)::int
        from public.quiz_answers
        where attempt_id = v_attempt.id
          and is_correct = true
      )
    ),
    'total_questions', coalesce(
      v_attempt.total_questions,
      jsonb_array_length(v_review)
    ),
    'passing_score', coalesce(v_quiz.passing_score, 80),
    'started_at', v_attempt.started_at,
    'completed_at', v_attempt.completed_at,
    'review', v_review
  );
end;
$$;

-- ============================================================
-- 5. Staff authoring
-- ============================================================
create or replace function public.create_quiz_with_questions(
  p_course_id uuid,
  p_title text,
  p_time_limit_minutes int,
  p_passing_score int,
  p_questions jsonb,
  p_quiz_type text default 'module',
  p_module_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz_id uuid;
  v_question jsonb;
  v_options jsonb;
  v_question_id uuid;
  v_correct int;
  v_position int := 0;
begin
  if v_uid is null or not public.is_staff() then
    raise exception 'Only staff can create quizzes' using errcode = '42501';
  end if;

  if p_quiz_type not in ('module', 'final') then
    raise exception 'Invalid quiz type' using errcode = '22023';
  end if;

  if p_module_id is not null and not exists (
    select 1
    from public.modules
    where id = p_module_id
      and course_id = p_course_id
  ) then
    raise exception 'Module does not belong to this course' using errcode = '22023';
  end if;

  insert into public.quizzes (
    course_id,
    module_id,
    title,
    quiz_type,
    time_limit_minutes,
    passing_score,
    created_by
  )
  values (
    p_course_id,
    p_module_id,
    p_title,
    p_quiz_type,
    p_time_limit_minutes,
    coalesce(p_passing_score, 80),
    v_uid
  )
  returning id into v_quiz_id;

  for v_question in select * from jsonb_array_elements(p_questions)
  loop
    v_position := v_position + 1;
    v_options := v_question->'options';

    if jsonb_typeof(v_options) <> 'array'
       or jsonb_array_length(v_options) < 2 then
      raise exception 'Each question needs at least two options'
        using errcode = '22023';
    end if;

    v_correct := coalesce((v_question->>'correct_index')::int, 0);
    if v_correct < 0 or v_correct >= jsonb_array_length(v_options) then
      raise exception 'Correct answer index is out of range'
        using errcode = '22023';
    end if;

    insert into public.questions (quiz_id, text, options, position)
    values (
      v_quiz_id,
      coalesce(v_question->>'text', ''),
      (
        select jsonb_agg(
          to_jsonb(coalesce(
            nullif(opt.value->>'text', ''),
            nullif(opt.value->>'label', ''),
            nullif(opt.value->>'value', ''),
            opt.value #>> '{}',
            'Option ' || opt.ord
          ))
          order by opt.ord
        )
        from jsonb_array_elements(v_options)
          with ordinality as opt(value, ord)
      ),
      v_position
    )
    returning id into v_question_id;

    insert into public.question_keys (question_id, correct_index)
    values (v_question_id, v_correct);
  end loop;

  return v_quiz_id;
end;
$$;

create or replace function public.admin_set_question_key(
  p_question_id uuid,
  p_correct_index int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_option_count int;
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'Only staff can change answer keys' using errcode = '42501';
  end if;

  select
    case
      when jsonb_typeof(q.options) = 'array' then jsonb_array_length(q.options)
      else null
    end
  into v_option_count
  from public.questions q
  where q.id = p_question_id;

  if v_option_count is null then
    raise exception 'Question not found' using errcode = 'P0002';
  end if;

  if p_correct_index < 0 or p_correct_index >= v_option_count then
    raise exception 'Correct answer index is out of range'
      using errcode = '22023';
  end if;

  insert into public.question_keys (question_id, correct_index)
  values (p_question_id, p_correct_index)
  on conflict (question_id) do update
    set correct_index = excluded.correct_index;
end;
$$;

-- ============================================================
-- 6. Video watch progress
-- ============================================================
create table if not exists public.module_video_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete cascade,
  watched_seconds numeric not null default 0,
  duration_seconds numeric,
  percent numeric not null default 0,
  completed boolean not null default false,
  completed_at timestamptz,
  last_heartbeat_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, module_id)
);

alter table public.module_video_progress enable row level security;

drop policy if exists "Users read own video progress" on public.module_video_progress;
create policy "Users read own video progress"
  on public.module_video_progress for select
  using (
    public.is_staff()
    or (user_id = auth.uid() and public.is_active_user())
  );

revoke insert, update, delete on public.module_video_progress from authenticated;
grant select on public.module_video_progress to authenticated;
grant all on public.module_video_progress to service_role;

create or replace function public.record_video_progress(
  p_module_id uuid,
  p_watched_seconds numeric,
  p_duration_seconds numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_course_id uuid;
  v_watched numeric;
  v_duration numeric;
  v_percent numeric;
  v_completed boolean;
  v_row public.module_video_progress%rowtype;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select course_id into v_course_id
  from public.modules
  where id = p_module_id;

  if v_course_id is null then
    raise exception 'Module not found' using errcode = 'P0002';
  end if;

  if not public.module_unlocked(v_course_id, p_module_id) then
    raise exception 'This module is locked' using errcode = '42501';
  end if;

  v_watched := greatest(coalesce(p_watched_seconds, 0), 0);
  v_duration := case
    when coalesce(p_duration_seconds, 0) > 0 then p_duration_seconds
    else null
  end;

  if v_duration is not null then
    v_watched := least(v_watched, v_duration);
    v_percent := round((v_watched / v_duration) * 100, 1);
  else
    v_percent := 0;
  end if;

  v_completed := coalesce(v_percent >= 90, false);

  insert into public.module_video_progress as progress (
    user_id,
    module_id,
    watched_seconds,
    duration_seconds,
    percent,
    completed,
    completed_at,
    last_heartbeat_at,
    updated_at
  )
  values (
    v_uid,
    p_module_id,
    v_watched,
    v_duration,
    v_percent,
    v_completed,
    case when v_completed then now() else null end,
    now(),
    now()
  )
  on conflict (user_id, module_id) do update
    set watched_seconds = greatest(
          progress.watched_seconds,
          excluded.watched_seconds
        ),
        duration_seconds = coalesce(
          excluded.duration_seconds,
          progress.duration_seconds
        ),
        percent = greatest(progress.percent, excluded.percent),
        completed = progress.completed or excluded.completed,
        completed_at = coalesce(progress.completed_at, excluded.completed_at),
        last_heartbeat_at = now(),
        updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'module_id', v_row.module_id,
    'watched_seconds', v_row.watched_seconds,
    'duration_seconds', v_row.duration_seconds,
    'percent', v_row.percent,
    'completed', v_row.completed
  );
end;
$$;

-- ============================================================
-- 7. Grants + schema cache
-- ============================================================
grant execute on function public.module_unlocked(uuid, uuid) to authenticated, service_role;
grant execute on function public.final_unlocked(uuid) to authenticated, service_role;
grant execute on function public.start_quiz_attempt(uuid) to authenticated, service_role;
grant execute on function public.save_quiz_answer(uuid, uuid, int) to authenticated, service_role;
grant execute on function public.submit_quiz_attempt(uuid) to authenticated, service_role;
grant execute on function public.get_attempt_review(uuid) to authenticated, service_role;
grant execute on function public.create_quiz_with_questions(uuid, text, int, int, jsonb, text, uuid) to authenticated, service_role;
grant execute on function public.admin_set_question_key(uuid, int) to authenticated, service_role;
grant execute on function public.record_video_progress(uuid, numeric, numeric) to authenticated, service_role;

notify pgrst, 'reload schema';
