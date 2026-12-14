-- ============================================================
-- CAPACITY CONNECT — Phase 2: realtime publication for notifications
-- Additive/idempotent. Ensures in-app bell receives realtime inserts.
-- ============================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
exception when others then
  -- Safe to ignore in environments without realtime publication privileges.
  raise notice 'Could not add notifications to supabase_realtime: %', sqlerrm;
end
$$;

notify pgrst, 'reload schema';
