-- ============================================================
-- CAPACITY CONNECT — allow trainers/admins to read all profiles
--
-- Run this once in the Supabase SQL editor. It only adds a
-- SELECT policy; it does not change or delete any data.
--
-- Needed for the Trainer → Trainees page to show names.
-- ============================================================

drop policy if exists "Staff read all profiles" on public.profiles;

create policy "Staff read all profiles"
  on public.profiles for select
  using (public.is_staff());

notify pgrst, 'reload schema';
