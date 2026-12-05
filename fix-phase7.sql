-- ============================================================
-- CAPACITY CONNECT — Phase 7 SQL
-- Run once in the Supabase SQL editor.
--
-- 1. Account active flag (admin can activate / deactivate employees)
-- 2. Staff can manage enrollments (assign trainees to courses)
-- 3. Only admins can change a role or an activation status
-- ============================================================

-- 1. Active flag -------------------------------------------------
alter table public.profiles
  add column if not exists is_active boolean not null default true;

update public.profiles set is_active = true where is_active is null;

-- 2. Enrollments: staff manage course assignments ----------------
grant select, insert, update, delete on public.enrollments to authenticated;

drop policy if exists "Users create own enrollment" on public.enrollments;
create policy "Users create own enrollment"
  on public.enrollments for insert
  with check (user_id = auth.uid() or public.is_staff());

drop policy if exists "Staff update enrollments" on public.enrollments;
create policy "Staff update enrollments"
  on public.enrollments for update
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "Staff delete enrollments" on public.enrollments;
create policy "Staff delete enrollments"
  on public.enrollments for delete
  using (public.is_staff());

-- 3. Guard the privileged profile fields --------------------------
-- The "users can update own profile" policy allows a user to write any
-- column on their own row. This trigger stops a trainee or trainer from
-- changing their own role, or re-activating an account an admin
-- deactivated.
create or replace function public.guard_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.role is distinct from old.role
      or new.is_active is distinct from old.is_active)
     and not exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and p.role = 'admin'
     ) then
    raise exception 'Only admins can change a user role or account status'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_role on public.profiles;
drop trigger if exists guard_profile_privileged_fields on public.profiles;

create trigger guard_profile_privileged_fields
  before update on public.profiles
  for each row execute function public.guard_profile_privileged_fields();

notify pgrst, 'reload schema';
