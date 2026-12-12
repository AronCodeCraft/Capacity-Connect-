-- ============================================================
-- CAPACITY CONNECT — Phase 1 hardening
--
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- 1. Account activation enforced in RLS and staff checks
-- 2. Admin self-demotion / self-deactivation and last-admin guard
-- 3. Portal settings table (feedback form, support email)
-- 4. module_progress table and policies (was created manually)
-- ============================================================

-- 1. Active account helpers -------------------------------------
alter table public.profiles
  add column if not exists is_active boolean not null default true;

update public.profiles set is_active = true where is_active is null;

create or replace function public.is_active_user()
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
      and is_active = true
  );
$$;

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
      and is_active = true
  );
$$;

create or replace function public.is_admin()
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
      and role = 'admin'
      and is_active = true
  );
$$;

grant execute on function public.is_active_user() to authenticated, service_role;
grant execute on function public.is_staff() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;

-- 2. Profile guards ---------------------------------------------
-- Tighten the own-profile insert so a user cannot create an
-- administrator/active row for themselves. The auth trigger remains
-- the normal path; the default role is trainee.
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (
    auth.uid() = id
    and role = 'trainee'
    and is_active = true
  );

create or replace function public.guard_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_is_admin boolean;
begin
  actor_is_admin := exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active = true
  );

  if new.role is distinct from old.role
     or new.is_active is distinct from old.is_active then

    if not actor_is_admin then
      raise exception 'Only admins can change a user role or account status'
        using errcode = '42501';
    end if;

    if old.id = auth.uid()
       and old.role = 'admin'
       and (new.role <> 'admin' or new.is_active = false) then
      raise exception 'You cannot change your own administrator role or deactivate your own account'
        using errcode = '42501';
    end if;

    if old.role = 'admin'
       and old.is_active
       and (new.role <> 'admin' or new.is_active = false) then
      if not exists (
        select 1
        from public.profiles p
        where p.role = 'admin'
          and p.is_active = true
          and p.id <> old.id
      ) then
        raise exception 'At least one active administrator must remain'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_role on public.profiles;
drop trigger if exists guard_profile_privileged_fields on public.profiles;

create trigger guard_profile_privileged_fields
  before update on public.profiles
  for each row execute function public.guard_profile_privileged_fields();

grant execute on function public.guard_profile_privileged_fields() to service_role;

-- 3. Portal settings --------------------------------------------
create table if not exists public.portal_settings (
  id text primary key,
  feedback_form_url text,
  support_email text,
  updated_at timestamptz not null default now()
);

insert into public.portal_settings (id)
values ('default')
on conflict (id) do nothing;

alter table public.portal_settings enable row level security;

drop policy if exists "Active users read portal settings" on public.portal_settings;
create policy "Active users read portal settings"
  on public.portal_settings for select
  using (public.is_active_user());

drop policy if exists "Admins manage portal settings" on public.portal_settings;
create policy "Admins manage portal settings"
  on public.portal_settings for all
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.portal_settings to authenticated;
grant insert, update, delete on public.portal_settings to authenticated;
grant select, insert, update, delete on public.portal_settings to service_role;

-- 4. module_progress --------------------------------------------
create table if not exists public.module_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete cascade,
  passed boolean not null default false,
  passed_at timestamptz,
  best_score integer,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);

-- Keep the upsert used by the quiz screen working if duplicates ever slipped in.
delete from public.module_progress a
using public.module_progress b
where a.ctid < b.ctid
  and a.user_id = b.user_id
  and a.module_id = b.module_id;

create unique index if not exists module_progress_user_module_key
  on public.module_progress (user_id, module_id);

alter table public.module_progress enable row level security;

drop policy if exists "Users read own module progress" on public.module_progress;
create policy "Users read own module progress"
  on public.module_progress for select
  using (
    public.is_staff()
    or (user_id = auth.uid() and public.is_active_user())
  );

drop policy if exists "Users insert own module progress" on public.module_progress;
create policy "Users insert own module progress"
  on public.module_progress for insert
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "Users update own module progress" on public.module_progress;
create policy "Users update own module progress"
  on public.module_progress for update
  using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

grant select, insert, update on public.module_progress to authenticated;
grant select, insert, update, delete on public.module_progress to service_role;

-- 5. Enforce activation on content reads ------------------------
drop policy if exists "Authenticated users read courses" on public.courses;
create policy "Active users read courses"
  on public.courses for select
  using (public.is_active_user());

drop policy if exists "Authenticated users read modules" on public.modules;
create policy "Active users read modules"
  on public.modules for select
  using (public.is_active_user());

drop policy if exists "Authenticated users read lessons" on public.lessons;
create policy "Active users read lessons"
  on public.lessons for select
  using (public.is_active_user());

drop policy if exists "Authenticated users read quizzes" on public.quizzes;
create policy "Active users read quizzes"
  on public.quizzes for select
  using (public.is_active_user());

drop policy if exists "Authenticated users read questions" on public.questions;
create policy "Active users read questions"
  on public.questions for select
  using (public.is_active_user());

drop policy if exists "Users read own enrollments" on public.enrollments;
create policy "Users read own enrollments"
  on public.enrollments for select
  using (
    public.is_staff()
    or (user_id = auth.uid() and public.is_active_user())
  );

drop policy if exists "Users create own enrollment" on public.enrollments;
create policy "Users create own enrollment"
  on public.enrollments for insert
  with check (
    public.is_staff()
    or (user_id = auth.uid() and public.is_active_user())
  );

drop policy if exists "Users read own attempts" on public.quiz_attempts;
create policy "Users read own attempts"
  on public.quiz_attempts for select
  using (
    public.is_staff()
    or (user_id = auth.uid() and public.is_active_user())
  );

drop policy if exists "Users create own attempts" on public.quiz_attempts;
create policy "Users create own attempts"
  on public.quiz_attempts for insert
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "Users update own quiz attempts" on public.quiz_attempts;
create policy "Users update own quiz attempts"
  on public.quiz_attempts for update
  using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "Users read own answers" on public.quiz_answers;
create policy "Users read own answers"
  on public.quiz_answers for select
  using (
    exists (
      select 1
      from public.quiz_attempts attempt
      where attempt.id = quiz_answers.attempt_id
        and (
          public.is_staff()
          or (attempt.user_id = auth.uid() and public.is_active_user())
        )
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
        and public.is_active_user()
    )
  );

notify pgrst, 'reload schema';
