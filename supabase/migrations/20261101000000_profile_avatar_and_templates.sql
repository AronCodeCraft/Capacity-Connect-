-- Profile avatar + template overlay feature
-- Adds avatar_url, avatar_template columns and profile-photos storage bucket

-- 1. Add columns to profiles ----------------------------------------
alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists avatar_template text;

-- 2. Storage bucket for profile photos -------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  true,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3. Storage policies ------------------------------------------------
-- Path convention: <userId>/<timestamp>-<filename>
drop policy if exists "Profile photos read" on storage.objects;
create policy "Profile photos read"
  on storage.objects for select
  using (bucket_id = 'profile-photos');

drop policy if exists "Profile photos insert own" on storage.objects;
create policy "Profile photos insert own"
  on storage.objects for insert
  with check (
    bucket_id = 'profile-photos'
    and auth.uid()::text = split_part(name, '/', 1)
  );

drop policy if exists "Profile photos update own" on storage.objects;
create policy "Profile photos update own"
  on storage.objects for update
  using (
    bucket_id = 'profile-photos'
    and auth.uid()::text = split_part(name, '/', 1)
  )
  with check (
    bucket_id = 'profile-photos'
    and auth.uid()::text = split_part(name, '/', 1)
  );

drop policy if exists "Profile photos delete own" on storage.objects;
create policy "Profile photos delete own"
  on storage.objects for delete
  using (
    bucket_id = 'profile-photos'
    and auth.uid()::text = split_part(name, '/', 1)
  );

-- 4. RLS: allow users to update their own avatar columns -----------
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 5. Helper RPC: delete old avatar file when replaced ---------------
create or replace function public.delete_profile_avatar(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_avatar_url text;
begin
  select avatar_url into v_avatar_url
  from public.profiles
  where id = p_user_id;

  if v_avatar_url is not null and v_avatar_url like 'profile-photos/%' then
    delete from storage.objects
    where bucket_id = 'profile-photos'
      and name = v_avatar_url;
  end if;
end;
$$;

grant execute on function public.delete_profile_avatar(uuid) to authenticated;