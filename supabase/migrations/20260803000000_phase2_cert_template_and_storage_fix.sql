-- ============================================================
-- CAPACITY CONNECT — Phase 2 follow-up: certificate template RPCs
--
-- Fixes get/set_certificate_template() to work with the real
-- portal_settings schema (id text='default', feedback_form_url,
-- support_email, updated_at) and store the template in a dedicated
-- `certificate_template jsonb` column. Additive/idempotent.
-- ============================================================

alter table public.portal_settings
  add column if not exists certificate_template jsonb not null default '{}'::jsonb;

create or replace function public.get_certificate_template()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_template jsonb;
begin
  select certificate_template into v_template
  from public.portal_settings
  where id = 'default';

  if v_template is null or v_template = '{}'::jsonb then
    return jsonb_build_object(
      'org_name', 'Capacity Connect',
      'logo_url', null,
      'signature_name', 'Training Director',
      'signature_title', 'Capacity Connect',
      'footer_text', 'This certificate verifies successful completion of the course.'
    );
  end if;

  return v_template;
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

  insert into public.portal_settings (id, certificate_template, updated_at)
  values ('default', coalesce(p_template, '{}'::jsonb), now())
  on conflict (id) do update
    set certificate_template = excluded.certificate_template,
        updated_at = now();
end;
$$;

grant execute on function public.get_certificate_template() to authenticated;
grant execute on function public.set_certificate_template(jsonb) to authenticated;

-- Storage buckets (idempotent) for submissions/certificates/module-attachments/course-media.
-- (Safe to re-run even if 20260801000000 already applied.)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('submissions', 'submissions', false, 52428800, array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/zip','text/plain','text/csv','image/png','image/jpeg','image/webp','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('certificates', 'certificates', false, 10485760, array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('module-attachments', 'module-attachments', false, 52428800, array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/zip','text/plain','text/csv','image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-media', 'course-media', false, 52428800, array['video/mp4','video/webm','video/quicktime','image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS helper for course-scoped paths (idempotent)
create or replace function public.storage_course_id(p_name text)
returns uuid
language plpgsql
stable
as $$
declare
  v_course uuid;
begin
  if split_part(p_name, '/', 1) <> 'courses' then
    return null;
  end if;
  begin
    v_course := split_part(p_name, '/', 2)::uuid;
  exception when others then
    return null;
  end;
  return v_course;
end;
$$;

create or replace function public.can_manage_course_storage_object(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_course uuid;
begin
  v_course := public.storage_course_id(p_name);
  if v_course is null then
    return false;
  end if;
  return public.can_author_course(v_course);
end;
$$;

grant execute on function public.storage_course_id(text) to authenticated;
grant execute on function public.can_manage_course_storage_object(text) to authenticated;

-- module-attachments policies
drop policy if exists "module attachments read" on storage.objects;
create policy "module attachments read" on storage.objects for select
using (
  bucket_id = 'module-attachments' and public.is_active_user() and (
    public.is_staff() or exists (
      select 1 from public.enrollments e join public.courses c on c.id = e.course_id
      where e.user_id = auth.uid() and c.id = public.storage_course_id(storage.objects.name) and c.status <> 'draft'
    )
  )
);
drop policy if exists "module attachments insert" on storage.objects;
create policy "module attachments insert" on storage.objects for insert
with check (bucket_id = 'module-attachments' and public.can_manage_course_storage_object(name));
drop policy if exists "module attachments update" on storage.objects;
create policy "module attachments update" on storage.objects for update
using (bucket_id = 'module-attachments' and public.can_manage_course_storage_object(name))
with check (bucket_id = 'module-attachments' and public.can_manage_course_storage_object(name));
drop policy if exists "module attachments delete" on storage.objects;
create policy "module attachments delete" on storage.objects for delete
using (bucket_id = 'module-attachments' and public.can_manage_course_storage_object(name));

-- course-media policies
drop policy if exists "course media read" on storage.objects;
create policy "course media read" on storage.objects for select
using (
  bucket_id = 'course-media' and public.is_active_user() and (
    public.is_staff() or exists (
      select 1 from public.enrollments e join public.courses c on c.id = e.course_id
      where e.user_id = auth.uid() and c.id = public.storage_course_id(storage.objects.name) and c.status <> 'draft'
    )
  )
);
drop policy if exists "course media insert" on storage.objects;
create policy "course media insert" on storage.objects for insert
with check (bucket_id = 'course-media' and public.can_manage_course_storage_object(name));
drop policy if exists "course media update" on storage.objects;
create policy "course media update" on storage.objects for update
using (bucket_id = 'course-media' and public.can_manage_course_storage_object(name))
with check (bucket_id = 'course-media' and public.can_manage_course_storage_object(name));
drop policy if exists "course media delete" on storage.objects;
create policy "course media delete" on storage.objects for delete
using (bucket_id = 'course-media' and public.can_manage_course_storage_object(name));

-- submissions policies (owner path segment = userId at position 5)
drop policy if exists "submissions read" on storage.objects;
create policy "submissions read" on storage.objects for select
using (
  bucket_id = 'submissions' and public.is_active_user()
  and (public.is_staff() or split_part(name, '/', 5) = auth.uid()::text)
);
drop policy if exists "submissions insert" on storage.objects;
create policy "submissions insert" on storage.objects for insert
with check (
  bucket_id = 'submissions' and public.is_active_user()
  and split_part(name, '/', 5) = auth.uid()::text
);
drop policy if exists "submissions update" on storage.objects;
create policy "submissions update" on storage.objects for update
using (
  bucket_id = 'submissions' and public.is_active_user() and split_part(name, '/', 5) = auth.uid()::text
)
with check (
  bucket_id = 'submissions' and public.is_active_user() and split_part(name, '/', 5) = auth.uid()::text
);
drop policy if exists "submissions delete" on storage.objects;
create policy "submissions delete" on storage.objects for delete
using (
  bucket_id = 'submissions' and public.is_active_user()
  and (public.is_staff() or split_part(name, '/', 5) = auth.uid()::text)
);

-- certificates policies
drop policy if exists "certificates read" on storage.objects;
create policy "certificates read" on storage.objects for select
using (
  bucket_id = 'certificates' and public.is_active_user() and (
    public.is_staff()
    or split_part(name, '/', 4) = auth.uid()::text
    or exists (
      select 1 from public.certificates cert
      where cert.user_id = auth.uid() and cert.pdf_url = storage.objects.name
    )
  )
);
drop policy if exists "certificates insert" on storage.objects;
create policy "certificates insert" on storage.objects for insert
with check (bucket_id = 'certificates' and public.is_staff());
drop policy if exists "certificates update" on storage.objects;
create policy "certificates update" on storage.objects for update
using (bucket_id = 'certificates' and public.is_staff())
with check (bucket_id = 'certificates' and public.is_staff());
drop policy if exists "certificates delete" on storage.objects;
create policy "certificates delete" on storage.objects for delete
using (bucket_id = 'certificates' and public.is_staff());

notify pgrst, 'reload schema';
