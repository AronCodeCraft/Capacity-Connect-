-- ============================================================
-- CAPACITY CONNECT — Phase 3: public certificate verification
--
-- Adds a safe, read-only RPC for verifying a certificate by its
-- certificate_number. Returns only non-sensitive public fields.
-- Safe to re-run.
-- ============================================================

create or replace function public.verify_certificate(p_certificate_number text)
returns table (
  certificate_number text,
  issued_at timestamptz,
  template_version text,
  course_title text,
  trainee_name text,
  cohort_name text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.certificate_number,
    c.issued_at,
    c.template_version,
    co.title as course_title,
    coalesce(nullif(trim(p.full_name), ''), 'Trainee') as trainee_name,
    ch.title as cohort_name
  from public.certificates c
  join public.courses co on co.id = c.course_id
  left join public.profiles p on p.id = c.user_id
  left join public.cohorts ch on ch.id = c.cohort_id
  where c.certificate_number = trim(p_certificate_number)
  limit 1;
$$;

grant execute on function public.verify_certificate(text) to anon;
grant execute on function public.verify_certificate(text) to authenticated;

notify pgrst, 'reload schema';

