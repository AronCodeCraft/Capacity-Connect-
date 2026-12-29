-- ============================================================
-- CAPACITY CONNECT - Backfill profile full names from auth metadata
--
-- New auth users created through sign-up/admin APIs carry a full_name in
-- raw_user_meta_data, but the original handle_new_user() trigger only copied
-- id and email. Copy the name on insert and backfill any existing profiles
-- that are still missing one. Additive/idempotent.
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
begin
  v_full_name := nullif(trim(coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    ''
  )), '');

  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, v_full_name)
  on conflict (id) do nothing;

  return new;
end;
$$;

update public.profiles p
set full_name = nullif(trim(coalesce(
  u.raw_user_meta_data->>'full_name',
  u.raw_user_meta_data->>'name',
  ''
)), '')
from auth.users u
where p.id = u.id
  and (p.full_name is null or trim(p.full_name) = '')
  and nullif(trim(coalesce(
    u.raw_user_meta_data->>'full_name',
    u.raw_user_meta_data->>'name',
    ''
  )), '') is not null;

notify pgrst, 'reload schema';
