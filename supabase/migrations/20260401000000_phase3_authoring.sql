-- ============================================================
-- CAPACITY CONNECT — Phase 3: course + module authoring
--
-- Run this once in the Supabase SQL editor. It only adds
-- columns, policies and one RPC; it does not change or delete
-- any existing course data.
--
-- Result:
--   • Admins can author every course and module (already allowed).
--   • Trainers can author modules on courses assigned to them
--     through courses.trainer_id.
--   • Trainers can edit the course details of their own course,
--     but cannot re-assign it to another trainer.
--
-- Safe to re-run: columns use IF NOT EXISTS, policies are dropped
-- and recreated, and the functions use CREATE OR REPLACE.
-- Expects fix-admin-rls.sql to be applied first (public.is_admin()).
-- ============================================================

-- 1. Module authoring columns (safe on a fresh project) ----------
alter table public.modules
  add column if not exists video_url text;

alter table public.modules
  add column if not exists content text;

alter table public.modules
  add column if not exists due_date timestamptz;

alter table public.modules
  add column if not exists passing_score int not null default 80;

-- 2. Permission helper -------------------------------------------
-- Security definer avoids recursive RLS checks while reading the
-- course row.
create or replace function public.can_author_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1
      from public.courses c
      where c.id = p_course_id
        and c.trainer_id = auth.uid()
    );
$$;

grant execute on function public.can_author_course(uuid) to authenticated;

-- 3. Courses: trainers edit only the course assigned to them -----
-- The WITH CHECK clause stops a trainer from handing the course to
-- somebody else (or claiming another course).
drop policy if exists "Trainers update own courses" on public.courses;
create policy "Trainers update own courses"
  on public.courses for update
  using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

-- 4. Modules: trainers manage modules on their own courses -------
drop policy if exists "Trainers insert modules" on public.modules;
create policy "Trainers insert modules"
  on public.modules for insert
  with check (public.can_author_course(course_id));

drop policy if exists "Trainers update modules" on public.modules;
create policy "Trainers update modules"
  on public.modules for update
  using (public.can_author_course(course_id))
  with check (public.can_author_course(course_id));

drop policy if exists "Trainers delete modules" on public.modules;
create policy "Trainers delete modules"
  on public.modules for delete
  using (public.can_author_course(course_id));

-- 5. Lessons: keep the unused table consistent -------------------
drop policy if exists "Trainers insert lessons" on public.lessons;
create policy "Trainers insert lessons"
  on public.lessons for insert
  with check (
    exists (
      select 1
      from public.modules m
      where m.id = lessons.module_id
        and public.can_author_course(m.course_id)
    )
  );

drop policy if exists "Trainers update lessons" on public.lessons;
create policy "Trainers update lessons"
  on public.lessons for update
  using (
    exists (
      select 1
      from public.modules m
      where m.id = lessons.module_id
        and public.can_author_course(m.course_id)
    )
  )
  with check (
    exists (
      select 1
      from public.modules m
      where m.id = lessons.module_id
        and public.can_author_course(m.course_id)
    )
  );

drop policy if exists "Trainers delete lessons" on public.lessons;
create policy "Trainers delete lessons"
  on public.lessons for delete
  using (
    exists (
      select 1
      from public.modules m
      where m.id = lessons.module_id
        and public.can_author_course(m.course_id)
    )
  );

-- 6. Atomic module reordering ------------------------------------
-- The editor sends the complete ordered module id list, so a
-- half-applied swap can never leave duplicate positions behind.
create or replace function public.reorder_modules(
  p_course_id uuid,
  p_module_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if not public.can_author_course(p_course_id) then
    raise exception 'You do not have permission to edit this course'
      using errcode = '42501';
  end if;

  select count(*) into v_count
  from public.modules
  where course_id = p_course_id;

  if coalesce(array_length(p_module_ids, 1), 0) <> v_count then
    raise exception 'Module list does not match this course';
  end if;

  if (
    select count(distinct t.mid)
    from unnest(p_module_ids) as t(mid)
  ) <> v_count then
    raise exception 'Module list does not match this course';
  end if;

  if exists (
    select 1
    from unnest(p_module_ids) as t(mid)
    where not exists (
      select 1
      from public.modules m
      where m.id = t.mid
        and m.course_id = p_course_id
    )
  ) then
    raise exception 'Module list does not match this course';
  end if;

  update public.modules m
  set position = t.idx
  from unnest(p_module_ids) with ordinality as t(mid, idx)
  where m.id = t.mid
    and m.course_id = p_course_id;

  return v_count;
end;
$$;

grant execute on function public.reorder_modules(uuid, uuid[]) to authenticated;

-- 7. Table privileges --------------------------------------------
-- Policies still decide who may write; these grants just let the
-- API reach the policies on a project created before Phase 1.
grant insert, update, delete on public.courses to authenticated;
grant insert, update, delete on public.modules to authenticated;
grant insert, update, delete on public.lessons to authenticated;

notify pgrst, 'reload schema';
