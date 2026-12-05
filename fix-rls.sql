-- ============================================================
-- CAPACITY CONNECT — fix staff RLS policies
--
-- Run this once in the Supabase SQL editor.
-- It removes ALL existing policies on the LMS tables and
-- recreates the correct ones. It does not delete course data.
--
-- The staff check is written directly against public.profiles,
-- so it does not depend on public.is_staff() being cached.
-- ============================================================

-- 1. Remove every old policy on the LMS tables -----------------
do $$
declare
  p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles', 'courses', 'modules', 'lessons', 'enrollments',
        'quizzes', 'questions', 'quiz_attempts', 'quiz_answers'
      )
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      p.policyname, p.schemaname, p.tablename
    );
  end loop;
end $$;

-- 2. Profiles ---------------------------------------------------
alter table public.profiles enable row level security;

create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Staff read all profiles"
  on public.profiles for select
  using (public.is_staff());

-- 3. Course content reads ---------------------------------------
alter table public.courses enable row level security;
create policy "Authenticated users read courses"
  on public.courses for select
  using (auth.uid() is not null);

alter table public.modules enable row level security;
create policy "Authenticated users read modules"
  on public.modules for select
  using (auth.uid() is not null);

alter table public.lessons enable row level security;
create policy "Authenticated users read lessons"
  on public.lessons for select
  using (auth.uid() is not null);

-- 4. Enrollments ------------------------------------------------
alter table public.enrollments enable row level security;

create policy "Users read own enrollments"
  on public.enrollments for select
  using (
    user_id = auth.uid()
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
  );

create policy "Users create own enrollment"
  on public.enrollments for insert
  with check (user_id = auth.uid());

-- 5. Quizzes ----------------------------------------------------
alter table public.quizzes enable row level security;

create policy "Authenticated users read quizzes"
  on public.quizzes for select
  using (auth.uid() is not null);

create policy "Staff create quizzes"
  on public.quizzes for insert
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
    and created_by = auth.uid()
  );

create policy "Staff update quizzes"
  on public.quizzes for update
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
    and created_by = auth.uid()
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
    and created_by = auth.uid()
  );

create policy "Staff delete quizzes"
  on public.quizzes for delete
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
    and created_by = auth.uid()
  );

-- 6. Questions --------------------------------------------------
alter table public.questions enable row level security;

create policy "Authenticated users read questions"
  on public.questions for select
  using (auth.uid() is not null);

create policy "Staff create questions"
  on public.questions for insert
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
  );

create policy "Staff update questions"
  on public.questions for update
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
  );

create policy "Staff delete questions"
  on public.questions for delete
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
  );

-- 7. Quiz attempts ----------------------------------------------
alter table public.quiz_attempts enable row level security;

create policy "Users read own attempts"
  on public.quiz_attempts for select
  using (
    user_id = auth.uid()
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'trainer')
    )
  );

create policy "Users create own attempts"
  on public.quiz_attempts for insert
  with check (user_id = auth.uid());

-- 8. Quiz answers -----------------------------------------------
alter table public.quiz_answers enable row level security;

create policy "Users read own answers"
  on public.quiz_answers for select
  using (
    exists (
      select 1
      from public.quiz_attempts attempt
      where attempt.id = quiz_answers.attempt_id
        and (
          attempt.user_id = auth.uid()
          or exists (
            select 1
            from public.profiles p
            where p.id = auth.uid()
              and p.role in ('admin', 'trainer')
          )
        )
    )
  );

create policy "Users create own answers"
  on public.quiz_answers for insert
  with check (
    exists (
      select 1
      from public.quiz_attempts attempt
      where attempt.id = quiz_answers.attempt_id
        and attempt.user_id = auth.uid()
    )
  );

-- 9. API privileges ---------------------------------------------
grant usage on schema public to authenticated;

grant select on public.courses, public.modules, public.lessons
  to authenticated;

grant select, insert on public.enrollments
  to authenticated;

grant select, insert, update, delete on public.quizzes, public.questions
  to authenticated;

grant select, insert on public.quiz_attempts, public.quiz_answers
  to authenticated;

grant select, insert, update on public.profiles
  to authenticated;

grant execute on function public.is_staff() to authenticated;

-- 10. Remove temporary test rows -------------------------------
delete from public.questions
where text in (
  '__rls_test_question__',
  '__delete_probe__',
  '__trainee_insert_probe__'
);

delete from public.quizzes
where title = '__trainee_quiz_probe__';

delete from public.quiz_attempts
where id = '8ddc048e-9677-43aa-912a-8328731ec20f';

-- 11. Refresh PostgREST schema cache ---------------------------
notify pgrst, 'reload schema';
