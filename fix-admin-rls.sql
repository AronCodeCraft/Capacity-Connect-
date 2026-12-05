-- ============================================================
-- CAPACITY CONNECT — admin write permissions
--
-- Run this once in the Supabase SQL editor. It only adds
-- policies; it does not change or delete any data.
--
-- Needed for the Admin portal to manage users and courses.
-- ============================================================

-- Admin check (security definer avoids recursive RLS on profiles)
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
  );
$$;

grant execute on function public.is_admin() to authenticated;

-- Profiles: admins can update any profile (role management) ------
drop policy if exists "Admins update all profiles" on public.profiles;
create policy "Admins update all profiles"
  on public.profiles for update
  using (public.is_admin())
  with check (public.is_admin());

-- Courses: admins can create, edit and delete ---------------------
drop policy if exists "Admins insert courses" on public.courses;
create policy "Admins insert courses"
  on public.courses for insert
  with check (public.is_admin());

drop policy if exists "Admins update courses" on public.courses;
create policy "Admins update courses"
  on public.courses for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete courses" on public.courses;
create policy "Admins delete courses"
  on public.courses for delete
  using (public.is_admin());

-- Modules and lessons: admins can manage --------------------------
drop policy if exists "Admins insert modules" on public.modules;
create policy "Admins insert modules"
  on public.modules for insert
  with check (public.is_admin());

drop policy if exists "Admins update modules" on public.modules;
create policy "Admins update modules"
  on public.modules for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete modules" on public.modules;
create policy "Admins delete modules"
  on public.modules for delete
  using (public.is_admin());

drop policy if exists "Admins insert lessons" on public.lessons;
create policy "Admins insert lessons"
  on public.lessons for insert
  with check (public.is_admin());

drop policy if exists "Admins update lessons" on public.lessons;
create policy "Admins update lessons"
  on public.lessons for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete lessons" on public.lessons;
create policy "Admins delete lessons"
  on public.lessons for delete
  using (public.is_admin());

-- Enrollments: admins can enrol or remove anyone ------------------
drop policy if exists "Admins create enrollments" on public.enrollments;
create policy "Admins create enrollments"
  on public.enrollments for insert
  with check (public.is_admin());

drop policy if exists "Admins delete enrollments" on public.enrollments;
create policy "Admins delete enrollments"
  on public.enrollments for delete
  using (public.is_admin());

-- Reload the API schema cache so the new policies apply ----------
notify pgrst, 'reload schema';

-- 10. Table privileges -------------------------------------------
-- The original schema only granted SELECT on courses, modules and
-- lessons, so the API rejected admin writes with
-- "permission denied for table courses" before RLS was even
-- reached. The policies above restrict these grants to admins.
grant insert, update, delete on public.courses to authenticated;
grant insert, update, delete on public.modules to authenticated;
grant insert, update, delete on public.lessons to authenticated;
grant delete on public.enrollments to authenticated;

notify pgrst, 'reload schema';
