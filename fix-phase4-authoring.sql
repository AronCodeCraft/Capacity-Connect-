-- ============================================================
-- CAPACITY CONNECT — Phase 4: authoring studio
--
-- Run this once in the Supabase SQL editor. It is additive: it
-- adds course metadata, module scheduling/prerequisite settings,
-- module attachments, two storage buckets and the
-- duplicate_course() RPC. No existing course data is deleted.
--
-- Expects fix-phase3-authoring.sql to be applied first
-- (public.can_author_course()).
--
-- Safe to re-run: columns use IF NOT EXISTS, constraints,
-- policies and functions are dropped and recreated, and the
-- storage buckets use an idempotent upsert.
-- ============================================================

-- 1. Course metadata -------------------------------------------
alter table public.courses
  add column if not exists category text;

alter table public.courses
  add column if not exists thumbnail_url text;

alter table public.courses
  add column if not exists status text not null default 'published';

alter table public.courses
  add column if not exists completion_rule text not null default 'modules_and_final';

alter table public.courses
  drop constraint if exists courses_status_check;
alter table public.courses
  add constraint courses_status_check
  check (status in ('draft', 'published', 'archived'));

alter table public.courses
  drop constraint if exists courses_completion_rule_check;
alter table public.courses
  add constraint courses_completion_rule_check
  check (completion_rule in ('modules', 'final', 'modules_and_final'));

-- 2. Module authoring settings ---------------------------------
alter table public.modules
  add column if not exists duration_minutes int;

alter table public.modules
  add column if not exists prerequisite_lock boolean not null default true;

alter table public.modules
  add column if not exists due_days int;

alter table public.modules
  add column if not exists passing_score int not null default 80;

alter table public.modules
  drop constraint if exists modules_duration_minutes_check;
alter table public.modules
  add constraint modules_duration_minutes_check
  check (duration_minutes is null or duration_minutes between 1 and 10000);

alter table public.modules
  drop constraint if exists modules_due_days_check;
alter table public.modules
  add constraint modules_due_days_check
  check (due_days is null or due_days between 1 and 3650);

alter table public.modules
  drop constraint if exists modules_passing_score_check;
alter table public.modules
  add constraint modules_passing_score_check
  check (passing_score between 1 and 100);

-- Align every existing module with the quiz that already decides its pass
-- mark, so the editor, the learner view and the grader agree after upgrade.
update public.modules m
set passing_score = latest.passing_score
from (
  select distinct on (module_id)
    module_id,
    passing_score
  from public.quizzes
  where quiz_type = 'module'
    and module_id is not null
    and passing_score is not null
  order by module_id, created_at desc nulls last
) latest
where latest.module_id = m.id
  and latest.passing_score between 1 and 100
  and m.passing_score is distinct from latest.passing_score;

-- 3. Module attachments ----------------------------------------
-- An attachment is either an uploaded file (file_path in the
-- private course-assets bucket) or an external link.
create table if not exists public.module_attachments (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  title text not null,
  file_path text,
  external_url text,
  mime_type text,
  size_bytes bigint,
  position int not null default 1,
  created_at timestamptz not null default now(),
  constraint module_attachments_source_check
    check ((file_path is not null) <> (external_url is not null))
);

create index if not exists module_attachments_module_id_idx
  on public.module_attachments (module_id);

alter table public.module_attachments enable row level security;

drop policy if exists "Active users read module attachments"
  on public.module_attachments;
create policy "Active users read module attachments"
  on public.module_attachments for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.modules m
        join public.courses c on c.id = m.course_id
        where m.id = module_attachments.module_id
          and c.status <> 'draft'
      )
    )
  );

drop policy if exists "Course authors insert module attachments"
  on public.module_attachments;
create policy "Course authors insert module attachments"
  on public.module_attachments for insert
  with check (
    exists (
      select 1
      from public.modules m
      where m.id = module_attachments.module_id
        and public.can_author_course(m.course_id)
    )
  );

drop policy if exists "Course authors update module attachments"
  on public.module_attachments;
create policy "Course authors update module attachments"
  on public.module_attachments for update
  using (
    exists (
      select 1
      from public.modules m
      where m.id = module_attachments.module_id
        and public.can_author_course(m.course_id)
    )
  )
  with check (
    exists (
      select 1
      from public.modules m
      where m.id = module_attachments.module_id
        and public.can_author_course(m.course_id)
    )
  );

drop policy if exists "Course authors delete module attachments"
  on public.module_attachments;
create policy "Course authors delete module attachments"
  on public.module_attachments for delete
  using (
    exists (
      select 1
      from public.modules m
      where m.id = module_attachments.module_id
        and public.can_author_course(m.course_id)
    )
  );

grant select, insert, update, delete on public.module_attachments
  to authenticated;

-- 4. Quiz authoring by course owners ---------------------------
-- The original quiz policies only allow the person who created
-- the quiz, on any course. Course authors need to manage the quiz
-- on their own course, and must not add quizzes to somebody
-- else's course.
drop policy if exists "Staff create quizzes" on public.quizzes;
drop policy if exists "Staff update quizzes" on public.quizzes;
drop policy if exists "Staff delete quizzes" on public.quizzes;
drop policy if exists "Course authors create quizzes" on public.quizzes;
drop policy if exists "Course authors update quizzes" on public.quizzes;
drop policy if exists "Course authors delete quizzes" on public.quizzes;

create policy "Course authors create quizzes"
  on public.quizzes for insert
  with check (
    public.can_author_course(course_id)
    and created_by = auth.uid()
  );

create policy "Course authors update quizzes"
  on public.quizzes for update
  using (public.can_author_course(course_id))
  with check (public.can_author_course(course_id));

create policy "Course authors delete quizzes"
  on public.quizzes for delete
  using (public.can_author_course(course_id));

drop policy if exists "Staff create questions" on public.questions;
drop policy if exists "Staff update questions" on public.questions;
drop policy if exists "Staff delete questions" on public.questions;
drop policy if exists "Course authors create questions" on public.questions;
drop policy if exists "Course authors update questions" on public.questions;
drop policy if exists "Course authors delete questions" on public.questions;

create policy "Course authors create questions"
  on public.questions for insert
  with check (
    exists (
      select 1
      from public.quizzes q
      where q.id = questions.quiz_id
        and public.can_author_course(q.course_id)
    )
  );

create policy "Course authors update questions"
  on public.questions for update
  using (
    exists (
      select 1
      from public.quizzes q
      where q.id = questions.quiz_id
        and public.can_author_course(q.course_id)
    )
  )
  with check (
    exists (
      select 1
      from public.quizzes q
      where q.id = questions.quiz_id
        and public.can_author_course(q.course_id)
    )
  );

create policy "Course authors delete questions"
  on public.questions for delete
  using (
    exists (
      select 1
      from public.quizzes q
      where q.id = questions.quiz_id
        and public.can_author_course(q.course_id)
    )
  );

-- 5. Keep drafts out of the learner API ------------------------
-- Replaces the Phase 1 read policies, which allowed every active
-- user to read every course, module, quiz and question.
drop policy if exists "Authenticated users read courses" on public.courses;
drop policy if exists "Active users read courses" on public.courses;
drop policy if exists "Active users read visible courses" on public.courses;
create policy "Active users read visible courses"
  on public.courses for select
  using (
    public.is_staff()
    or (status <> 'draft' and public.is_active_user())
  );

drop policy if exists "Authenticated users read modules" on public.modules;
drop policy if exists "Active users read modules" on public.modules;
drop policy if exists "Active users read visible modules" on public.modules;
create policy "Active users read visible modules"
  on public.modules for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.courses c
        where c.id = modules.course_id
          and c.status <> 'draft'
      )
    )
  );

drop policy if exists "Authenticated users read quizzes" on public.quizzes;
drop policy if exists "Active users read quizzes" on public.quizzes;
drop policy if exists "Active users read visible quizzes" on public.quizzes;
create policy "Active users read visible quizzes"
  on public.quizzes for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.courses c
        where c.id = quizzes.course_id
          and c.status <> 'draft'
      )
    )
  );

drop policy if exists "Authenticated users read questions" on public.questions;
drop policy if exists "Active users read questions" on public.questions;
drop policy if exists "Active users read visible questions" on public.questions;
create policy "Active users read visible questions"
  on public.questions for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.quizzes q
        join public.courses c on c.id = q.course_id
        where q.id = questions.quiz_id
          and c.status <> 'draft'
      )
    )
  );

-- 5b. Keep authoring permissions tied to active accounts -------
-- Phase 3 let a trainer author while their profile still existed.
-- Re-check the active flag so a deactivated trainer cannot keep
-- editing through an old session.
create or replace function public.can_author_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.courses c
        where c.id = p_course_id
          and c.trainer_id = auth.uid()
      )
    );
$$;

grant execute on function public.can_author_course(uuid) to authenticated;

drop policy if exists "Trainers update own courses" on public.courses;
create policy "Trainers update own courses"
  on public.courses for update
  using (public.is_active_user() and trainer_id = auth.uid())
  with check (public.is_active_user() and trainer_id = auth.uid());

-- 6. Server-side locks respect prerequisites and drafts --------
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
  v_requires_prerequisite boolean;
  v_unmet int;
begin
  if auth.uid() is null or not public.is_active_user() then
    return false;
  end if;

  if not exists (
    select 1
    from public.courses c
    where c.id = p_course_id
      and (c.status <> 'draft' or public.is_staff())
  ) then
    return false;
  end if;

  select m.position, m.prerequisite_lock
  into v_position, v_requires_prerequisite
  from public.modules m
  where m.id = p_module_id
    and m.course_id = p_course_id;

  if v_position is null then
    return false;
  end if;

  if v_requires_prerequisite is false then
    return true;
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
  v_rule text;
  v_unmet int;
begin
  if auth.uid() is null or not public.is_active_user() then
    return false;
  end if;

  select c.completion_rule into v_rule
  from public.courses c
  where c.id = p_course_id
    and (c.status <> 'draft' or public.is_staff());

  if v_rule is null then
    return false;
  end if;

  -- A final-only course opens the assessment immediately.
  if v_rule = 'final' then
    return true;
  end if;

  -- With no modules there is nothing to wait for, so the final opens (this
  -- mirrors the learner course card).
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

-- 6b. Quiz authoring RPCs by course owners --------------------
-- create_quiz_with_questions() and admin_set_question_key() are
-- security definer, so they bypass the table policies above. Re-
-- scope them to the course owner and keep a module's pass mark in
-- step with the quiz that measures it.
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
  v_passing int := coalesce(p_passing_score, 80);
begin
  if v_uid is null or not public.can_author_course(p_course_id) then
    raise exception 'You do not have permission to create quizzes for this course'
      using errcode = '42501';
  end if;

  if p_quiz_type not in ('module', 'final') then
    raise exception 'Invalid quiz type' using errcode = '22023';
  end if;

  if v_passing < 1 or v_passing > 100 then
    raise exception 'Passing score must be between 1 and 100'
      using errcode = '22023';
  end if;

  if p_quiz_type = 'module' and p_module_id is null then
    raise exception 'A module quiz needs a module' using errcode = '22023';
  end if;

  if p_quiz_type = 'final' and p_module_id is not null then
    raise exception 'A final quiz cannot belong to a module'
      using errcode = '22023';
  end if;

  if p_module_id is not null and not exists (
    select 1
    from public.modules
    where id = p_module_id
      and course_id = p_course_id
  ) then
    raise exception 'Module does not belong to this course'
      using errcode = '22023';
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
    v_passing,
    v_uid
  )
  returning id into v_quiz_id;

  -- Keep the module's displayed pass mark aligned with the quiz that
  -- actually decides whether the module is passed.
  if p_module_id is not null then
    update public.modules
    set passing_score = v_passing
    where id = p_module_id;
  end if;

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
  v_course_id uuid;
begin
  select q.course_id
  into v_course_id
  from public.questions question
  join public.quizzes q on q.id = question.quiz_id
  where question.id = p_question_id;

  if v_course_id is null then
    raise exception 'Question not found' using errcode = 'P0002';
  end if;

  if auth.uid() is null or not public.can_author_course(v_course_id) then
    raise exception 'You do not have permission to change this answer key'
      using errcode = '42501';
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

grant execute on function public.create_quiz_with_questions(
  uuid, text, int, int, jsonb, text, uuid
) to authenticated;

grant execute on function public.admin_set_question_key(uuid, int)
  to authenticated;

-- 7. Storage buckets -------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-assets',
  'course-assets',
  false,
  52428800,
  array[
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
    'text/plain',
    'text/csv',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-thumbnails',
  'course-thumbnails',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage paths are always courses/<courseId>/<folder>/<file>.
-- This helper safely resolves the course id and lets only its
-- assigned trainer (or an admin) write.
create or replace function public.can_author_course_path(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_course uuid;
begin
  if auth.uid() is null or not public.is_staff() then
    return false;
  end if;

  if split_part(p_name, '/', 1) <> 'courses' then
    return false;
  end if;

  begin
    v_course := split_part(p_name, '/', 2)::uuid;
  exception when others then
    return false;
  end;

  return public.can_author_course(v_course);
end;
$$;

grant execute on function public.can_author_course_path(text)
  to authenticated;

drop policy if exists "Course assets read" on storage.objects;
create policy "Course assets read"
  on storage.objects for select
  using (
    bucket_id = 'course-assets'
    and public.is_active_user()
    and (
      public.is_staff()
      or exists (
        select 1
        from public.modules m
        join public.courses c on c.id = m.course_id
        where c.status <> 'draft'
          and (
            m.video_url = storage.objects.name
            or exists (
              select 1
              from public.module_attachments a
              where a.module_id = m.id
                and a.file_path = storage.objects.name
            )
          )
      )
    )
  );

drop policy if exists "Course assets insert" on storage.objects;
create policy "Course assets insert"
  on storage.objects for insert
  with check (
    bucket_id = 'course-assets'
    and public.can_author_course_path(name)
  );

drop policy if exists "Course assets update" on storage.objects;
create policy "Course assets update"
  on storage.objects for update
  using (
    bucket_id = 'course-assets'
    and public.can_author_course_path(name)
  )
  with check (
    bucket_id = 'course-assets'
    and public.can_author_course_path(name)
  );

drop policy if exists "Course assets delete" on storage.objects;
create policy "Course assets delete"
  on storage.objects for delete
  using (
    bucket_id = 'course-assets'
    and public.can_author_course_path(name)
  );

drop policy if exists "Course thumbnails read" on storage.objects;
create policy "Course thumbnails read"
  on storage.objects for select
  using (bucket_id = 'course-thumbnails');

drop policy if exists "Course thumbnails insert" on storage.objects;
create policy "Course thumbnails insert"
  on storage.objects for insert
  with check (
    bucket_id = 'course-thumbnails'
    and public.can_author_course_path(name)
  );

drop policy if exists "Course thumbnails update" on storage.objects;
create policy "Course thumbnails update"
  on storage.objects for update
  using (
    bucket_id = 'course-thumbnails'
    and public.can_author_course_path(name)
  )
  with check (
    bucket_id = 'course-thumbnails'
    and public.can_author_course_path(name)
  );

drop policy if exists "Course thumbnails delete" on storage.objects;
create policy "Course thumbnails delete"
  on storage.objects for delete
  using (
    bucket_id = 'course-thumbnails'
    and public.can_author_course_path(name)
  );

-- 8. Duplicate a course ----------------------------------------
-- Copies the course, modules, attachments, module quizzes, the
-- final assessment, questions and private answer keys. It does
-- not copy enrollments, attempts or learner progress.
create or replace function public.duplicate_course(p_course_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_course public.courses%rowtype;
  v_module public.modules%rowtype;
  v_quiz public.quizzes%rowtype;
  v_question public.questions%rowtype;
  v_new_course uuid;
  v_new_module uuid;
  v_new_quiz uuid;
  v_new_question uuid;
begin
  if v_uid is null or not public.can_author_course(p_course_id) then
    raise exception 'You do not have permission to duplicate this course'
      using errcode = '42501';
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id;

  if v_course.id is null then
    raise exception 'Course not found' using errcode = 'P0002';
  end if;

  insert into public.courses (
    title,
    description,
    category,
    thumbnail_url,
    status,
    completion_rule,
    trainer_id
  )
  values (
    v_course.title || ' (copy)',
    v_course.description,
    v_course.category,
    v_course.thumbnail_url,
    'draft',
    v_course.completion_rule,
    v_course.trainer_id
  )
  returning id into v_new_course;

  for v_module in
    select * from public.modules
    where course_id = p_course_id
    order by position
  loop
    insert into public.modules (
      course_id,
      title,
      position,
      video_url,
      content,
      due_date,
      due_days,
      duration_minutes,
      prerequisite_lock,
      passing_score
    )
    values (
      v_new_course,
      v_module.title,
      v_module.position,
      v_module.video_url,
      v_module.content,
      v_module.due_date,
      v_module.due_days,
      v_module.duration_minutes,
      v_module.prerequisite_lock,
      v_module.passing_score
    )
    returning id into v_new_module;

    insert into public.module_attachments (
      module_id,
      title,
      file_path,
      external_url,
      mime_type,
      size_bytes,
      position
    )
    select
      v_new_module,
      a.title,
      a.file_path,
      a.external_url,
      a.mime_type,
      a.size_bytes,
      a.position
    from public.module_attachments a
    where a.module_id = v_module.id
    order by a.position;

    for v_quiz in
      select * from public.quizzes
      where course_id = p_course_id
        and module_id = v_module.id
        and quiz_type = 'module'
    loop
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
        v_new_course,
        v_new_module,
        v_quiz.title,
        v_quiz.quiz_type,
        v_quiz.time_limit_minutes,
        v_quiz.passing_score,
        v_uid
      )
      returning id into v_new_quiz;

      for v_question in
        select * from public.questions
        where quiz_id = v_quiz.id
        order by position
      loop
        insert into public.questions (quiz_id, text, options, position)
        values (
          v_new_quiz,
          v_question.text,
          v_question.options,
          v_question.position
        )
        returning id into v_new_question;

        insert into public.question_keys (question_id, correct_index)
        select v_new_question, correct_index
        from public.question_keys
        where question_id = v_question.id
        on conflict (question_id) do nothing;
      end loop;
    end loop;
  end loop;

  for v_quiz in
    select * from public.quizzes
    where course_id = p_course_id
      and quiz_type = 'final'
  loop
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
      v_new_course,
      null,
      v_quiz.title,
      v_quiz.quiz_type,
      v_quiz.time_limit_minutes,
      v_quiz.passing_score,
      v_uid
    )
    returning id into v_new_quiz;

    for v_question in
      select * from public.questions
      where quiz_id = v_quiz.id
      order by position
    loop
      insert into public.questions (quiz_id, text, options, position)
      values (
        v_new_quiz,
        v_question.text,
        v_question.options,
        v_question.position
      )
      returning id into v_new_question;

      insert into public.question_keys (question_id, correct_index)
      select v_new_question, correct_index
      from public.question_keys
      where question_id = v_question.id
      on conflict (question_id) do nothing;
    end loop;
  end loop;

  return v_new_course;
end;
$$;

grant execute on function public.duplicate_course(uuid) to authenticated;

-- 9. Table privileges ------------------------------------------
grant insert, update, delete on public.courses to authenticated;
grant insert, update, delete on public.modules to authenticated;
grant select, insert, update, delete on public.module_attachments
  to authenticated;

notify pgrst, 'reload schema';
