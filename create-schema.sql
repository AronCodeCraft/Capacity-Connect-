-- ============================================================
-- CAPACITY CONNECT — Supabase schema
--
-- Run this once in the Supabase SQL editor. It is safe to run
-- again: tables, indexes, functions and policies are created
-- only when they are missing.
--
-- Feedback is collected through Google Forms, so there is no
-- feedback table in this schema.
-- ============================================================

-- 1. Role enum -------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('admin', 'trainer', 'trainee');
  end if;
end
$$;

-- 2. Profiles --------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'trainee',
  full_name text,
  email text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Staff check used by content policies ------------------------
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('admin', 'trainer')
  );
$$;

-- 3. Courses ---------------------------------------------------
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  trainer_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.courses enable row level security;

drop policy if exists "Authenticated users read courses" on public.courses;
create policy "Authenticated users read courses"
  on public.courses for select
  using (auth.uid() is not null);

-- 4. Modules ---------------------------------------------------
create table if not exists public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  position int not null
);

alter table public.modules enable row level security;

drop policy if exists "Authenticated users read modules" on public.modules;
create policy "Authenticated users read modules"
  on public.modules for select
  using (auth.uid() is not null);

-- 5. Lessons ---------------------------------------------------
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  title text not null,
  type text check (type in ('video', 'notes', 'worksheet')),
  content text,
  position int not null
);

alter table public.lessons enable row level security;

drop policy if exists "Authenticated users read lessons" on public.lessons;
create policy "Authenticated users read lessons"
  on public.lessons for select
  using (auth.uid() is not null);

-- 6. Enrollments -----------------------------------------------
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (user_id, course_id)
);

alter table public.enrollments enable row level security;

drop policy if exists "Users read own enrollments" on public.enrollments;
create policy "Users read own enrollments"
  on public.enrollments for select
  using (user_id = auth.uid() or public.is_staff());

drop policy if exists "Users create own enrollment" on public.enrollments;
create policy "Users create own enrollment"
  on public.enrollments for insert
  with check (user_id = auth.uid());

-- 7. Quizzes ---------------------------------------------------
create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  time_limit_minutes int,
  passing_score int not null default 70,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.quizzes enable row level security;

drop policy if exists "Authenticated users read quizzes" on public.quizzes;
create policy "Authenticated users read quizzes"
  on public.quizzes for select
  using (auth.uid() is not null);

drop policy if exists "Staff create quizzes" on public.quizzes;
create policy "Staff create quizzes"
  on public.quizzes for insert
  with check (public.is_staff() and created_by = auth.uid());

drop policy if exists "Staff update quizzes" on public.quizzes;
create policy "Staff update quizzes"
  on public.quizzes for update
  using (public.is_staff() and created_by = auth.uid())
  with check (public.is_staff() and created_by = auth.uid());

drop policy if exists "Staff delete quizzes" on public.quizzes;
create policy "Staff delete quizzes"
  on public.quizzes for delete
  using (public.is_staff() and created_by = auth.uid());

-- 8. Questions -------------------------------------------------
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  text text not null,
  options jsonb not null,
  position int not null
);

alter table public.questions enable row level security;

drop policy if exists "Authenticated users read questions" on public.questions;
create policy "Authenticated users read questions"
  on public.questions for select
  using (auth.uid() is not null);

drop policy if exists "Staff create questions" on public.questions;
create policy "Staff create questions"
  on public.questions for insert
  with check (public.is_staff());

drop policy if exists "Staff update questions" on public.questions;
create policy "Staff update questions"
  on public.questions for update
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "Staff delete questions" on public.questions;
create policy "Staff delete questions"
  on public.questions for delete
  using (public.is_staff());

-- 9. Quiz attempts ---------------------------------------------
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score int,
  passed boolean,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.quiz_attempts enable row level security;

drop policy if exists "Users read own attempts" on public.quiz_attempts;
create policy "Users read own attempts"
  on public.quiz_attempts for select
  using (user_id = auth.uid() or public.is_staff());

drop policy if exists "Users create own attempts" on public.quiz_attempts;
create policy "Users create own attempts"
  on public.quiz_attempts for insert
  with check (user_id = auth.uid());

-- 10. Quiz answers ---------------------------------------------
create table if not exists public.quiz_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option int,
  is_correct boolean
);

alter table public.quiz_answers enable row level security;

drop policy if exists "Users read own answers" on public.quiz_answers;
create policy "Users read own answers"
  on public.quiz_answers for select
  using (
    exists (
      select 1
      from public.quiz_attempts attempt
      where attempt.id = quiz_answers.attempt_id
        and (attempt.user_id = auth.uid() or public.is_staff())
    )
  );

drop policy if exists "Users create own answers" on public.quiz_answers;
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

-- 11. Indexes --------------------------------------------------
create index if not exists modules_course_id_idx
  on public.modules (course_id);

create index if not exists lessons_module_id_idx
  on public.lessons (module_id);

create index if not exists enrollments_user_id_idx
  on public.enrollments (user_id);

create index if not exists quizzes_course_id_idx
  on public.quizzes (course_id);

create index if not exists questions_quiz_id_idx
  on public.questions (quiz_id);

create index if not exists quiz_attempts_quiz_id_idx
  on public.quiz_attempts (quiz_id);

create index if not exists quiz_attempts_user_id_idx
  on public.quiz_attempts (user_id);

create index if not exists quiz_answers_attempt_id_idx
  on public.quiz_answers (attempt_id);

-- 12. API privileges -------------------------------------------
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
