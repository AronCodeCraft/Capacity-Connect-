-- ============================================================
-- CAPACITY CONNECT — Issued certificate registry
--
-- Adds the new sequential certificate registry
-- (CC<YEAR><SERIES><NNN>, for example CC2026AA001) alongside the
-- historical `certificates` table. The old table and its RPCs are
-- left untouched for backward compatibility.
--
-- Safe to re-run. Additive/idempotent.
-- ============================================================

-- 1. Sequences --------------------------------------------------
create table if not exists public.certificate_sequences (
  year integer primary key,
  series_index integer not null default 0 check (series_index between 0 and 675),
  last_number integer not null default 0 check (last_number between 0 and 999),
  updated_at timestamptz not null default now()
);

alter table public.certificate_sequences enable row level security;
revoke all on table public.certificate_sequences from anon, authenticated;
grant all on table public.certificate_sequences to service_role;

-- 2. Issued certificates ---------------------------------------
create table if not exists public.issued_certificates (
  id uuid primary key default gen_random_uuid(),
  certificate_code text not null unique
    check (certificate_code ~ '^CC[0-9]{4}[A-Z]{2}[0-9]{3}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  trainee_name text not null,
  course_title text not null,
  program_director text not null default 'Abhishek Bachan',
  lead_trainer text not null default 'Priya Nair',
  issued_at timestamptz not null default now(),
  status text not null default 'valid' check (status in ('valid', 'revoked')),
  revoked_at timestamptz,
  revoked_reason text,
  revoked_by uuid references auth.users(id) on delete set null,
  pdf_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, course_id)
);

create index if not exists issued_certificates_user_id_idx
  on public.issued_certificates (user_id);
create index if not exists issued_certificates_course_id_idx
  on public.issued_certificates (course_id);
create index if not exists issued_certificates_status_idx
  on public.issued_certificates (status);
create index if not exists issued_certificates_issued_at_idx
  on public.issued_certificates (issued_at desc);

alter table public.issued_certificates enable row level security;

drop policy if exists "Issued certificates read" on public.issued_certificates;
create policy "Issued certificates read"
  on public.issued_certificates for select
  to authenticated
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and (
        user_id = auth.uid()
        or exists (
          select 1
          from public.courses c
          where c.id = issued_certificates.course_id
            and c.trainer_id = auth.uid()
        )
      )
    )
  );

-- No direct client insert/update/delete: all writes go through the
-- SECURITY DEFINER RPCs below.
revoke all on table public.issued_certificates from anon, authenticated;
grant select on table public.issued_certificates to authenticated;
grant all on table public.issued_certificates to service_role;

-- 3. Eligibility helper ----------------------------------------
create or replace function public.is_course_certificate_eligible(
  p_user_id uuid,
  p_course_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.courses%rowtype;
  v_unmet int;
  v_has_final boolean;
begin
  if p_user_id is null or p_course_id is null then
    return false;
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id;

  if not found or v_course.status = 'draft' then
    return false;
  end if;

  if not exists (
    select 1 from public.profiles where id = p_user_id
  ) then
    return false;
  end if;

  -- Required modules.
  if v_course.completion_rule in ('modules', 'modules_and_final') then
    select count(*)::int into v_unmet
    from public.modules m
    where m.course_id = p_course_id
      and not exists (
        select 1
        from public.module_progress mp
        where mp.user_id = p_user_id
          and mp.module_id = m.id
          and mp.passed = true
      );

    if v_unmet > 0 then
      return false;
    end if;
  end if;

  -- Required final assessment.
  if v_course.completion_rule in ('final', 'modules_and_final') then
    select exists (
      select 1
      from public.quizzes q
      where q.course_id = p_course_id
        and q.quiz_type = 'final'
    ) into v_has_final;

    if not v_has_final then
      return false;
    end if;

    if not exists (
      select 1
      from public.quiz_attempts qa
      join public.quizzes q on q.id = qa.quiz_id
      where qa.user_id = p_user_id
        and q.course_id = p_course_id
        and q.quiz_type = 'final'
        and qa.passed = true
        and qa.completed_at is not null
    ) then
      return false;
    end if;
  end if;

  -- Required (published/closed) assignments must be graded as passed.
  if exists (
    select 1
    from public.assignments a
    where a.course_id = p_course_id
      and a.status <> 'draft'
      and not exists (
        select 1
        from public.assignment_grades g
        where g.assignment_id = a.id
          and g.trainee_id = p_user_id
          and g.passed = true
          and g.released = true
      )
  ) then
    return false;
  end if;

  return true;
end;
$$;

grant execute on function public.is_course_certificate_eligible(uuid, uuid)
  to authenticated;
revoke all on function public.is_course_certificate_eligible(uuid, uuid) from public;

-- 4. Issue certificate RPC -------------------------------------
create or replace function public.issue_course_certificate(
  p_course_id uuid,
  p_user_id uuid default auth.uid()
)
returns public.issued_certificates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_course public.courses%rowtype;
  v_profile public.profiles%rowtype;
  v_existing public.issued_certificates%rowtype;
  v_cert public.issued_certificates%rowtype;
  v_year int := extract(year from now())::int;
  v_series int;
  v_last int;
  v_letters text;
  v_code text;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  if v_user_id is null then
    raise exception 'A trainee is required' using errcode = '22023';
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id;

  if not found then
    raise exception 'Course not found' using errcode = 'P0002';
  end if;

  if v_user_id <> v_uid
     and not (public.is_admin() or v_course.trainer_id = v_uid) then
    raise exception 'Not authorised to issue this certificate'
      using errcode = '42501';
  end if;

  if v_course.status = 'draft' and not public.is_admin() then
    raise exception 'Course is not published' using errcode = 'P0003';
  end if;

  -- Idempotent: return the already-issued certificate.
  select * into v_existing
  from public.issued_certificates
  where user_id = v_user_id
    and course_id = p_course_id;

  if found then
    return v_existing;
  end if;

  if not public.is_course_certificate_eligible(v_user_id, p_course_id) then
    raise exception 'Course requirements are not yet complete'
      using errcode = 'P0003';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user_id;

  if not found then
    raise exception 'Trainee not found' using errcode = 'P0002';
  end if;

  -- Lock the year's sequence row so concurrent claims stay sequential.
  insert into public.certificate_sequences (year, series_index, last_number)
  values (v_year, 0, 0)
  on conflict (year) do nothing;

  select series_index, last_number
  into v_series, v_last
  from public.certificate_sequences
  where year = v_year
  for update;

  v_last := v_last + 1;
  if v_last > 999 then
    v_last := 1;
    v_series := v_series + 1;
  end if;

  if v_series > 675 then
    raise exception 'Certificate sequence exhausted for year %', v_year
      using errcode = '54000';
  end if;

  update public.certificate_sequences
  set series_index = v_series,
      last_number = v_last,
      updated_at = now()
  where year = v_year;

  -- 0 = AA, 25 = AZ, 26 = BA … 675 = ZZ.
  v_letters := chr(65 + (v_series / 26)) || chr(65 + (v_series % 26));
  v_code := 'CC' || v_year::text || v_letters || lpad(v_last::text, 3, '0');

  insert into public.issued_certificates (
    certificate_code,
    user_id,
    course_id,
    trainee_name,
    course_title,
    program_director,
    lead_trainer
  )
  values (
    v_code,
    v_user_id,
    p_course_id,
    coalesce(
      nullif(trim(coalesce(v_profile.full_name, '')), ''),
      nullif(split_part(coalesce(v_profile.email, ''), '@', 1), ''),
      'Trainee'
    ),
    v_course.title,
    'Abhishek Bachan',
    'Priya Nair'
  )
  returning * into v_cert;

  -- Notify the trainee; notification failures must not roll back issuance.
  begin
    perform public.send_notification(
      v_user_id,
      'certificate_issued'::public.notification_type,
      'Certificate issued',
      format('Your certificate for "%s" is ready.', v_course.title),
      jsonb_build_object(
        'certificate_id', v_cert.id,
        'certificate_code', v_cert.certificate_code,
        'course_id', p_course_id
      )
    );
  exception when others then
    null;
  end;

  return v_cert;
exception
  when unique_violation then
    -- A concurrent claim won the race; return the existing row.
    select * into v_existing
    from public.issued_certificates
    where user_id = coalesce(p_user_id, auth.uid())
      and course_id = p_course_id;
    if found then
      return v_existing;
    end if;
    raise;
end;
$$;

grant execute on function public.issue_course_certificate(uuid, uuid)
  to authenticated;
revoke all on function public.issue_course_certificate(uuid, uuid) from public;

-- 5. Public verification RPC -----------------------------------
-- The historical verify_certificate(text) returned the old certificates
-- shape. Replace it with the safe issued-certificate shape.
drop function if exists public.verify_certificate(text);

create or replace function public.verify_certificate(p_code text)
returns table (
  certificate_code text,
  status text,
  is_valid boolean,
  trainee_name text,
  course_title text,
  program_director text,
  lead_trainer text,
  issued_at timestamptz,
  revoked_at timestamptz,
  revoked_reason text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    ic.certificate_code,
    ic.status,
    (ic.status = 'valid') as is_valid,
    ic.trainee_name,
    ic.course_title,
    ic.program_director,
    ic.lead_trainer,
    ic.issued_at,
    ic.revoked_at,
    ic.revoked_reason
  from public.issued_certificates ic
  where ic.certificate_code = upper(trim(coalesce(p_code, '')))
  limit 1;
$$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- 6. Admin revoke / reinstate RPC ------------------------------
create or replace function public.set_certificate_status(
  p_certificate_id uuid,
  p_status text,
  p_reason text default null
)
returns public.issued_certificates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cert public.issued_certificates%rowtype;
  v_reason text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only active admins can change certificate status'
      using errcode = '42501';
  end if;

  if p_status not in ('valid', 'revoked') then
    raise exception 'Invalid certificate status' using errcode = '22023';
  end if;

  v_reason := nullif(btrim(coalesce(p_reason, '')), '');

  update public.issued_certificates
  set status = p_status,
      revoked_at = case when p_status = 'revoked' then now() else null end,
      revoked_reason = case when p_status = 'revoked' then v_reason else null end,
      revoked_by = case when p_status = 'revoked' then auth.uid() else null end,
      updated_at = now()
  where id = p_certificate_id
  returning * into v_cert;

  if not found then
    raise exception 'Certificate not found' using errcode = 'P0002';
  end if;

  -- Best-effort audit log when an audit table is available.
  begin
    if to_regclass('public.audit_logs') is not null then
      execute
        'insert into public.audit_logs (actor_id, action, entity_type, entity_id, details) values ($1, $2, $3, $4, $5)'
        using auth.uid(),
              'certificate_' || p_status,
              'issued_certificate',
              p_certificate_id,
              jsonb_build_object(
                'certificate_code', v_cert.certificate_code,
                'status', v_cert.status,
                'reason', v_reason
              );
    end if;
  exception when others then
    null;
  end;

  return v_cert;
end;
$$;

grant execute on function public.set_certificate_status(uuid, text, text)
  to authenticated;
revoke all on function public.set_certificate_status(uuid, text, text) from public;

-- 7. Course certificate status for claim UI --------------------
create or replace function public.get_course_certificate_status(
  p_course_id uuid,
  p_user_id uuid default auth.uid()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_course public.courses%rowtype;
  v_cert public.issued_certificates%rowtype;
  v_eligible boolean;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_course
  from public.courses
  where id = p_course_id;

  if not found then
    raise exception 'Course not found' using errcode = 'P0002';
  end if;

  if v_user_id <> v_uid
     and not (public.is_admin() or v_course.trainer_id = v_uid) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_cert
  from public.issued_certificates
  where user_id = v_user_id
    and course_id = p_course_id;

  if not found then
    v_eligible := public.is_course_certificate_eligible(v_user_id, p_course_id);
  else
    v_eligible := true;
  end if;

  return jsonb_build_object(
    'eligible', v_eligible,
    'issued', v_cert.id is not null,
    'certificate', case when v_cert.id is null then null else to_jsonb(v_cert) end
  );
end;
$$;

grant execute on function public.get_course_certificate_status(uuid, uuid)
  to authenticated;
revoke all on function public.get_course_certificate_status(uuid, uuid) from public;

-- 8. Auto-issue triggers ---------------------------------------
create or replace function public.auto_issue_certificate_on_quiz()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course_id uuid;
begin
  if new.passed is true and new.completed_at is not null then
    select q.course_id into v_course_id
    from public.quizzes q
    where q.id = new.quiz_id;

    if v_course_id is not null then
      begin
        perform public.issue_course_certificate(v_course_id, new.user_id);
      exception when others then
        null;
      end;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists auto_issue_certificate_on_quiz on public.quiz_attempts;
create trigger auto_issue_certificate_on_quiz
  after insert or update of passed, completed_at on public.quiz_attempts
  for each row execute function public.auto_issue_certificate_on_quiz();

create or replace function public.auto_issue_certificate_on_assignment_grade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course_id uuid;
begin
  if new.passed is true and new.released is true then
    select a.course_id into v_course_id
    from public.assignments a
    where a.id = new.assignment_id;

    if v_course_id is not null then
      begin
        perform public.issue_course_certificate(v_course_id, new.trainee_id);
      exception when others then
        null;
      end;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists auto_issue_certificate_on_assignment_grade on public.assignment_grades;
create trigger auto_issue_certificate_on_assignment_grade
  after insert or update of passed, released on public.assignment_grades
  for each row execute function public.auto_issue_certificate_on_assignment_grade();

create or replace function public.auto_issue_certificate_on_module_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course_id uuid;
begin
  if new.passed is true then
    select m.course_id into v_course_id
    from public.modules m
    where m.id = new.module_id;

    if v_course_id is not null then
      begin
        perform public.issue_course_certificate(v_course_id, new.user_id);
      exception when others then
        null;
      end;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists auto_issue_certificate_on_module_progress on public.module_progress;
create trigger auto_issue_certificate_on_module_progress
  after insert or update of passed on public.module_progress
  for each row execute function public.auto_issue_certificate_on_module_progress();

revoke all on function public.auto_issue_certificate_on_quiz() from public;
revoke all on function public.auto_issue_certificate_on_assignment_grade() from public;
revoke all on function public.auto_issue_certificate_on_module_progress() from public;

notify pgrst, 'reload schema';
