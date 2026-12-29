-- ============================================================
-- CAPACITY CONNECT — Manual "Mark as watched" for module videos
--
-- Replaces percentage-based watch tracking with an explicit completion
-- action. The trainee UI only unlocks the action after at least five
-- seconds of real playback; access and module locks are enforced here.
-- ============================================================

create or replace function public.mark_video_watched(p_module_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_course_id uuid;
  v_has_video boolean;
  v_row public.module_video_progress%rowtype;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select
    course_id,
    nullif(btrim(coalesce(video_url, '')), '') is not null
  into v_course_id, v_has_video
  from public.modules
  where id = p_module_id;

  if v_course_id is null then
    raise exception 'Module not found' using errcode = 'P0002';
  end if;

  if not v_has_video then
    raise exception 'This module has no video' using errcode = 'P0003';
  end if;

  if not public.module_unlocked(v_course_id, p_module_id) then
    raise exception 'This module is locked' using errcode = '42501';
  end if;

  insert into public.module_video_progress as progress (
    user_id,
    module_id,
    watched_seconds,
    duration_seconds,
    percent,
    completed,
    completed_at,
    last_heartbeat_at,
    updated_at
  )
  values (
    v_uid,
    p_module_id,
    0,
    null,
    100,
    true,
    now(),
    now(),
    now()
  )
  on conflict (user_id, module_id) do update
    set percent = 100,
        completed = true,
        completed_at = coalesce(progress.completed_at, now()),
        last_heartbeat_at = now(),
        updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'module_id', v_row.module_id,
    'watched_seconds', v_row.watched_seconds,
    'duration_seconds', v_row.duration_seconds,
    'percent', v_row.percent,
    'completed', v_row.completed
  );
end;
$$;

revoke all on function public.mark_video_watched(uuid) from public;
grant execute on function public.mark_video_watched(uuid) to authenticated;
grant execute on function public.mark_video_watched(uuid) to service_role;

notify pgrst, 'reload schema';
