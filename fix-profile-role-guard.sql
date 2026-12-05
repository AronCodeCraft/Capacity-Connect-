-- ============================================================
-- CAPACITY CONNECT — protect the profiles.role column
--
-- Run this once in the Supabase SQL editor.
--
-- Why: the "Users can update own profile" policy allows a user
-- to update their OWN row, and that includes the role column.
-- A trainee could therefore call the API directly and promote
-- themselves to admin. This trigger blocks any role change that
-- is not made by an admin. Changing your own name still works.
-- ============================================================

create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and not exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and p.role = 'admin'
     ) then
    raise exception 'Only admins can change a user role'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_role on public.profiles;

create trigger guard_profile_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

notify pgrst, 'reload schema';
