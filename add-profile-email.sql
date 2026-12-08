-- ============================================================
-- CAPACITY CONNECT — show account emails in the admin user list
--
-- Run this once in the Supabase SQL editor. It adds an optional
-- email column to public.profiles, backfills it from auth.users,
-- and keeps it in sync when accounts are created or renamed.
--
-- The app works without this migration, but the admin Users page
-- can only display and search emails after it has been run.
-- ============================================================

alter table public.profiles
  add column if not exists email text;

-- Backfill existing accounts from Supabase Auth.
update public.profiles as p
set email = u.email
from auth.users as u
where p.id = u.id
  and p.email is distinct from u.email;

-- New accounts copy their email into the profile straight away.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Keep the profile copy in sync if an email is changed later.
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set email = new.email
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute procedure public.sync_profile_email();

notify pgrst, 'reload schema';
