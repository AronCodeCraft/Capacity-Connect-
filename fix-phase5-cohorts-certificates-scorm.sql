-- ============================================================
-- CAPACITY CONNECT — Phase 5: Cohorts, Certificates, SCORM
--
-- Run this once in the Supabase SQL editor. It is additive.
-- Expects fix-phase4-authoring.sql to be applied first.
-- Safe to re-run: columns use IF NOT EXISTS, constraints,
-- policies and functions are dropped and recreated.
-- ============================================================

-- 1. Cohorts ----------------------------------------------------
-- A cohort is a group of trainees that take a course together
-- with a shared schedule (start/end dates).
create table if not exists public.cohorts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text,
  start_date date,
  end_date date,
  trainer_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cohorts_course_id_idx on public.cohorts (course_id);
create index if not exists cohorts_trainer_id_idx on public.cohorts (trainer_id);

alter table public.cohorts enable row level security;

-- Cohort read: staff can read all; trainees read cohorts they're enrolled in via cohort_members
drop policy if exists "Active users read cohorts" on public.cohorts;
create policy "Active users read cohorts"
  on public.cohorts for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.cohort_members cm
        where cm.cohort_id = cohorts.id
          and cm.user_id = auth.uid()
      )
    )
  );

-- Cohort write: only the assigned trainer (or admin) can manage their cohorts
drop policy if exists "Trainers manage own cohorts" on public.cohorts;
create policy "Trainers manage own cohorts"
  on public.cohorts for all
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and trainer_id = auth.uid()
    )
  )
  with check (
    public.is_admin()
    or (
      public.is_active_user()
      and trainer_id = auth.uid()
    )
  );

grant select, insert, update, delete on public.cohorts to authenticated;

-- 2. Cohort Members ---------------------------------------------
-- Links trainees to cohorts. A trainee can be in multiple cohorts.
create table if not exists public.cohort_members (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (cohort_id, user_id)
);

create index if not exists cohort_members_cohort_id_idx on public.cohort_members (cohort_id);
create index if not exists cohort_members_user_id_idx on public.cohort_members (user_id);

alter table public.cohort_members enable row level security;

-- Members read: staff see all; trainees see their own memberships
drop policy if exists "Active users read cohort members" on public.cohort_members;
create policy "Active users read cohort members"
  on public.cohort_members for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and user_id = auth.uid()
    )
  );

-- Members write: trainer/admin of the cohort's course can manage members
drop policy if exists "Course authors manage cohort members" on public.cohort_members;
create policy "Course authors manage cohort members"
  on public.cohort_members for all
  using (
    public.is_admin()
    or exists (
      select 1
      from public.cohorts c
      join public.courses co on co.id = c.course_id
      where c.id = cohort_members.cohort_id
        and public.can_author_course(co.id)
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1
      from public.cohorts c
      join public.courses co on co.id = c.course_id
      where c.id = cohort_members.cohort_id
        and public.can_author_course(co.id)
    )
  );

grant select, insert, update, delete on public.cohort_members to authenticated;

-- 3. Enrollments integration ------------------------------------
-- Add cohort_id to enrollments to track which cohort an enrollment belongs to
alter table public.enrollments
  add column if not exists cohort_id uuid references public.cohorts(id) on delete set null;

create index if not exists enrollments_cohort_id_idx on public.enrollments (cohort_id);

-- 4. Certificates -----------------------------------------------
-- Tracks issued certificates for course completions
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  cohort_id uuid references public.cohorts(id) on delete set null,
  issued_at timestamptz not null default now(),
  certificate_number text not null unique,
  template_version text not null default 'v1',
  pdf_url text, -- signed URL to generated PDF in storage
  unique (user_id, course_id)
);

create index if not exists certificates_user_id_idx on public.certificates (user_id);
create index if not exists certificates_course_id_idx on public.certificates (course_id);
create index if not exists certificates_cohort_id_idx on public.certificates (cohort_id);

alter table public.certificates enable row level security;

-- Certificate read: staff see all; trainees see their own
drop policy if exists "Active users read certificates" on public.certificates;
create policy "Active users read certificates"
  on public.certificates for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and user_id = auth.uid()
    )
  );

-- Certificate insert: only system (via RPC) can issue certificates
drop policy if exists "System issues certificates" on public.certificates;
create policy "System issues certificates"
  on public.certificates for insert
  with check (
    public.is_admin()
    or exists (
      select 1
      from public.courses c
      where c.id = certificates.course_id
        and c.trainer_id = auth.uid()
    )
  );

grant select, insert on public.certificates to authenticated;

-- 5. Certificate template configuration -------------------------
-- Stored in portal_settings as JSON, but we add a helper function
-- to get/set it. Default template uses the course title and org name.
create or replace function public.get_certificate_template()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_settings jsonb;
begin
  select settings into v_settings
  from public.portal_settings
  where id = 1;

  if v_settings is null or v_settings->>'certificate_template' is null then
    return jsonb_build_object(
      'org_name', 'Capacity Connect',
      'logo_url', null,
      'signature_name', 'Training Director',
      'signature_title', 'Capacity Connect',
      'footer_text', 'This certificate verifies successful completion of the course.'
    );
  end if;

  return v_settings->'certificate_template';
end;
$$;

create or replace function public.set_certificate_template(p_template jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can update the certificate template' using errcode = '42501';
  end if;

  update public.portal_settings
  set settings = jsonb_set(
    coalesce(settings, '{}'),
    '{certificate_template}',
    p_template
  )
  where id = 1;

  if not found then
    insert into public.portal_settings (id, settings)
    values (1, jsonb_build_object('certificate_template', p_template));
  end if;
end;
$$;

grant execute on function public.get_certificate_template() to authenticated;
grant execute on function public.set_certificate_template(jsonb) to authenticated;

-- 6. SCORM Packages ---------------------------------------------
-- Stores uploaded SCORM packages and their parsed metadata
create table if not exists public.scorm_packages (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses(id) on delete set null,
  title text not null,
  version text,
  manifest jsonb not null, -- parsed imsmanifest.xml
  package_url text not null, -- signed URL to the zip in storage
  organization text, -- <organization> identifier from manifest
  masteryscore int, -- mastery score from manifest
  total_time text, -- <totalTimeLimit> from manifest
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists scorm_packages_course_id_idx on public.scorm_packages (course_id);
create index if not exists scorm_packages_created_by_idx on public.scorm_packages (created_by);

alter table public.scorm_packages enable row level security;

drop policy if exists "Active users read scorm packages" on public.scorm_packages;
create policy "Active users read scorm packages"
  on public.scorm_packages for select
  using (
    public.is_staff()
    or (
      public.is_active_user()
      and exists (
        select 1
        from public.courses c
        where c.id = scorm_packages.course_id
          and c.status <> 'draft'
      )
    )
  );

drop policy if exists "Course authors manage scorm packages" on public.scorm_packages;
create policy "Course authors manage scorm packages"
  on public.scorm_packages for all
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and (
        created_by = auth.uid()
        or exists (
          select 1
          from public.courses c
          where c.id = scorm_packages.course_id
            and public.can_author_course(c.id)
        )
      )
    )
  )
  with check (
    public.is_admin()
    or (
      public.is_active_user()
      and (
        created_by = auth.uid()
        or exists (
          select 1
          from public.courses c
          where c.id = scorm_packages.course_id
            and public.can_author_course(c.id)
        )
      )
    )
  );

grant select, insert, update, delete on public.scorm_packages to authenticated;

-- 7. SCORM Storage Bucket ---------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'scorm-packages',
  'scorm-packages',
  false,
  104857600, -- 100 MB
  array['application/zip', 'application/x-zip-compressed']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "SCORM packages read" on storage.objects;
create policy "SCORM packages read"
  on storage.objects for select
  using (
    bucket_id = 'scorm-packages'
    and public.is_active_user()
    and (
      public.is_staff()
      or exists (
        select 1
        from public.scorm_packages sp
        where sp.package_url = storage.objects.name
          and (
            sp.course_id is null
            or exists (
              select 1
              from public.courses c
              where c.id = sp.course_id
                and c.status <> 'draft'
            )
          )
      )
    )
  );

drop policy if exists "SCORM packages insert" on storage.objects;
create policy "SCORM packages insert"
  on storage.objects for insert
  with check (
    bucket_id = 'scorm-packages'
    and public.can_author_course_path(name)
  );

drop policy if exists "SCORM packages update" on storage.objects;
create policy "SCORM packages update"
  on storage.objects for update
  using (
    bucket_id = 'scorm-packages'
    and public.can_author_course_path(name)
  )
  with check (
    bucket_id = 'scorm-packages'
    and public.can_author_course_path(name)
  );

drop policy if exists "SCORM packages delete" on storage.objects;
create policy "SCORM packages delete"
  on storage.objects for delete
  using (
    bucket_id = 'scorm-packages'
    and public.can_author_course_path(name)
  );

-- 8. Cohort-aware module unlock ---------------------------------
-- Extends module_unlocked to respect cohort start/end dates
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
  v_cohort_id uuid;
  v_now date := now()::date;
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

  -- Check if user is in a cohort for this course
  select cm.cohort_id into v_cohort_id
  from public.cohort_members cm
  join public.cohorts c on c.id = cm.cohort_id
  where cm.user_id = auth.uid()
    and c.course_id = p_course_id
  limit 1;

  -- If in a cohort, check cohort schedule
  if v_cohort_id is not null then
    if exists (
      select 1
      from public.cohorts c
      where c.id = v_cohort_id
        and (
          (c.start_date is not null and c.start_date > v_now)
          or (c.end_date is not null and c.end_date < v_now)
        )
    ) then
      return false; -- Cohort not active yet or already ended
    end if;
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

-- 9. Cohort-aware final unlock ----------------------------------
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
  v_cohort_id uuid;
  v_now date := now()::date;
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

  -- Check cohort schedule
  select cm.cohort_id into v_cohort_id
  from public.cohort_members cm
  join public.cohorts c on c.id = cm.cohort_id
  where cm.user_id = auth.uid()
    and c.course_id = p_course_id
  limit 1;

  if v_cohort_id is not null then
    if exists (
      select 1
      from public.cohorts c
      where c.id = v_cohort_id
        and (
          (c.start_date is not null and c.start_date > v_now)
          or (c.end_date is not null and c.end_date < v_now)
        )
    ) then
      return false;
    end if;
  end if;

  if v_rule = 'final' then
    return true;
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

-- 10. Certificate issuance RPC ----------------------------------
-- Called when a trainee completes a course (all modules + final per rule)
create or replace function public.issue_certificate(
  p_user_id uuid,
  p_course_id uuid,
  p_cohort_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_certificate_id uuid;
  v_number text;
  v_course public.courses%rowtype;
  v_profile public.profiles%rowtype;
begin
  -- Allow the user themselves or staff to trigger
  if v_uid is null or (v_uid <> p_user_id and not public.is_staff()) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  -- Verify course exists and is not draft
  select * into v_course
  from public.courses
  where id = p_course_id
    and status <> 'draft';

  if v_course.id is null then
    raise exception 'Course not found or not published' using errcode = 'P0002';
  end if;

  -- Verify completion based on course rule
  if not public.final_unlocked(p_course_id) then
    raise exception 'Course not yet completed' using errcode = 'P0003';
  end if;

  -- Check if already issued
  if exists (
    select 1 from public.certificates
    where user_id = p_user_id and course_id = p_course_id
  ) then
    raise exception 'Certificate already issued' using errcode = '23505';
  end if;

  -- Generate certificate number: CC-YYYYMMDD-XXXXXX
  v_number := 'CC-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));

  -- Get user profile for certificate
  select * into v_profile
  from public.profiles
  where id = p_user_id;

  insert into public.certificates (
    user_id,
    course_id,
    cohort_id,
    certificate_number,
    template_version,
    pdf_url -- will be updated after PDF generation
  )
  values (
    p_user_id,
    p_course_id,
    p_cohort_id,
    v_number,
    'v1',
    null
  )
  returning id into v_certificate_id;

  return v_certificate_id;
end;
$$;

grant execute on function public.issue_certificate(uuid, uuid, uuid) to authenticated;

-- 11. SCORM import RPC ------------------------------------------
-- Parses a SCORM zip and creates course/modules/quizzes
create or replace function public.import_scorm_package(
  p_course_id uuid,
  p_package_url text,
  p_manifest jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_scorm_id uuid;
  v_course public.courses%rowtype;
  v_org jsonb;
  v_items jsonb;
  v_item jsonb;
  v_module_id uuid;
  v_quiz_id uuid;
  v_question_id uuid;
  v_position int := 0;
begin
  if v_uid is null or not public.can_author_course(p_course_id) then
    raise exception 'You do not have permission to import SCORM for this course' using errcode = '42501';
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id;

  if v_course.id is null then
    raise exception 'Course not found' using errcode = 'P0002';
  end if;

  -- Extract organization and items from manifest
  v_org := p_manifest->'organizations'->'organization';
  if v_org is null then
    raise exception 'Invalid SCORM manifest: no organization found' using errcode = '22023';
  end if;

  v_items := v_org->'items';
  if v_items is null or jsonb_typeof(v_items) <> 'array' then
    raise exception 'Invalid SCORM manifest: no items found' using errcode = '22023';
  end if;

  -- Store the SCORM package record
  insert into public.scorm_packages (
    course_id,
    title,
    version,
    manifest,
    package_url,
    organization,
    masteryscore,
    total_time,
    created_by
  )
  values (
    p_course_id,
    coalesce(v_org->>'title', 'SCORM Import'),
    v_org->>'version',
    p_manifest,
    p_package_url,
    v_org->>'identifier',
    nullif(v_org->>'masteryscore', '')::int,
    v_org->>'totaltimelimit',
    v_uid
  )
  returning id into v_scorm_id;

  -- Create modules and quizzes from SCORM items
  -- This is a simplified import - SCORM is complex, so we map basics
  for v_item in select * from jsonb_array_elements(v_items)
  loop
    v_position := v_position + 1;

    -- Create module
    insert into public.modules (
      course_id,
      title,
      position,
      content,
      prerequisite_lock
    )
    values (
      p_course_id,
      coalesce(v_item->>'title', 'Module ' || v_position),
      v_position,
      v_item->>'description',
      true
    )
    returning id into v_module_id;

    -- Create module quiz if mastery score is defined
    if (v_org->>'masteryscore') is not null then
      insert into public.quizzes (
        course_id,
        module_id,
        title,
        quiz_type,
        passing_score,
        created_by
      )
      values (
        p_course_id,
        v_module_id,
        (v_item->>'title') || ' Quiz',
        'module',
        nullif(v_org->>'masteryscore', '')::int,
        v_uid
      )
      returning id into v_quiz_id;
    end if;
  end loop;

  return jsonb_build_object(
    'scorm_package_id', v_scorm_id,
    'modules_created', v_position
  );
end;
$$;

grant execute on function public.import_scorm_package(uuid, text, jsonb) to authenticated;

-- 12. Table privileges ------------------------------------------
grant insert, update, delete on public.cohorts to authenticated;
grant insert, update, delete on public.cohort_members to authenticated;
grant insert on public.certificates to authenticated;
grant insert, update, delete on public.scorm_packages to authenticated;

notify pgrst, 'reload schema';