-- ============================================================
-- CAPACITY CONNECT — Service role grants
-- Run once in Supabase SQL editor.
-- The service_role bypasses RLS but still needs explicit grants.
-- ============================================================

grant usage on schema public to service_role;

grant select, insert, update, delete on
  public.profiles,
  public.courses,
  public.modules,
  public.lessons,
  public.enrollments,
  public.quizzes,
  public.questions,
  public.quiz_attempts,
  public.quiz_answers,
  public.module_progress
to service_role;

grant execute on function public.is_staff() to service_role;
grant execute on function public.is_admin() to service_role;
grant execute on function public.guard_profile_privileged_fields() to service_role;

notify pgrst, 'reload schema';