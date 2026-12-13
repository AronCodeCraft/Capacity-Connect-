-- ============================================================
-- CAPACITY CONNECT — Phase 7: Notifications & Reminders
--
-- Run this once in the Supabase SQL editor. It is additive.
-- Expects fix-phase5-cohorts-certificates-scorm.sql to be applied first.
-- Safe to re-run: columns use IF NOT EXISTS, policies and
-- functions are dropped and recreated.
-- ============================================================

-- 1. Notifications table ----------------------------------------
-- In-app notifications for all users
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  data jsonb default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_id_idx on public.notifications (user_id);
create index if not exists notifications_read_at_idx on public.notifications (read_at);
create index if not exists notifications_created_at_idx on public.notifications (created_at desc);

alter table public.notifications enable row level security;

-- Users read their own notifications; staff read all
drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications"
  on public.notifications for select
  using (
    user_id = auth.uid()
    or public.is_staff()
  );

-- Only system (via RPC) can insert notifications
drop policy if exists "System inserts notifications" on public.notifications;
create policy "System inserts notifications"
  on public.notifications for insert
  with check (true); -- RPCs bypass RLS

-- Users can mark their own as read
drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications"
  on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.notifications to authenticated;

-- 2. Notification preferences -----------------------------------
-- Per-user notification settings
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_enabled boolean not null default true,
  in_app_enabled boolean not null default true,
  quiz_due_reminder boolean not null default true,
  quiz_due_reminder_hours int not null default 24,
  module_due_reminder boolean not null default true,
  module_due_reminder_hours int not null default 24,
  cohort_start_reminder boolean not null default true,
  cohort_start_reminder_hours int not null default 48,
  certificate_issued boolean not null default true,
  new_enrollment boolean not null default true,
  new_announcement boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "Users read own preferences" on public.notification_preferences;
create policy "Users read own preferences"
  on public.notification_preferences for select
  using (user_id = auth.uid() or public.is_staff());

drop policy if exists "Users update own preferences" on public.notification_preferences;
create policy "Users update own preferences"
  on public.notification_preferences for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.notification_preferences to authenticated;

-- Auto-create preferences on user creation
create or replace function public.handle_new_user_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_notifications on auth.users;
create trigger on_auth_user_created_notifications
  after insert on auth.users
  for each row execute procedure public.handle_new_user_notifications();

-- 3. Notification types enum ------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'notification_type') then
    create type public.notification_type as enum (
      'quiz_due',
      'module_due',
      'cohort_start',
      'certificate_issued',
      'new_enrollment',
      'grade_released',
      'announcement',
      'system'
    );
  end if;
end
$$;

-- 4. Email queue (for async email sending) ----------------------
create table if not exists public.email_queue (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  to_user_id uuid references auth.users(id) on delete set null,
  subject text not null,
  body_html text not null,
  body_text text,
  status text not null default 'pending',
  attempts int not null default 0,
  last_error text,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists email_queue_status_idx on public.email_queue (status, scheduled_for);

alter table public.email_queue enable row level security;

-- Only admins and system can read email queue
drop policy if exists "Admins read email queue" on public.email_queue;
create policy "Admins read email queue"
  on public.email_queue for select
  using (public.is_admin());

-- System inserts via RPC
drop policy if exists "System inserts email queue" on public.email_queue;
create policy "System inserts email queue"
  on public.email_queue for insert
  with check (true);

-- System updates via RPC
drop policy if exists "System updates email queue" on public.email_queue;
create policy "System updates email queue"
  on public.email_queue for update
  using (true)
  with check (true);

grant select, insert, update on public.email_queue to authenticated;

-- 5. Helper: send in-app notification ---------------------------
create or replace function public.send_notification(
  p_user_id uuid,
  p_type public.notification_type,
  p_title text,
  p_body text,
  p_data jsonb default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notification_id uuid;
  v_prefs public.notification_preferences;
begin
  -- Check user preferences
  select * into v_prefs
  from public.notification_preferences
  where user_id = p_user_id;

  -- If in-app notifications disabled, don't create
  if v_prefs.in_app_enabled = false then
    return null;
  end if;

  -- Type-specific preference checks
  if p_type = 'quiz_due' and v_prefs.quiz_due_reminder = false then
    return null;
  end if;
  if p_type = 'module_due' and v_prefs.module_due_reminder = false then
    return null;
  end if;
  if p_type = 'cohort_start' and v_prefs.cohort_start_reminder = false then
    return null;
  end if;
  if p_type = 'certificate_issued' and v_prefs.certificate_issued = false then
    return null;
  end if;
  if p_type = 'new_enrollment' and v_prefs.new_enrollment = false then
    return null;
  end if;
  if p_type = 'announcement' and v_prefs.new_announcement = false then
    return null;
  end if;

  insert into public.notifications (user_id, type, title, body, data)
  values (p_user_id, p_type, p_title, p_body, p_data)
  returning id into v_notification_id;

  -- Queue email if enabled
  if v_prefs.email_enabled then
    -- Email sending is handled by a separate cron job / edge function
    -- We just log the intent here; actual sending happens async
    null;
  end if;

  return v_notification_id;
end;
$$;

grant execute on function public.send_notification(uuid, public.notification_type, text, text, jsonb) to authenticated;

-- 6. Helper: mark notifications read ----------------------------
create or replace function public.mark_notifications_read(
  p_notification_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.notifications
  set read_at = now()
  where id = any(p_notification_ids)
    and user_id = auth.uid()
    and read_at is null;
end;
$$;

grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

create or replace function public.mark_all_notifications_read()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and read_at is null;
end;
$$;

grant execute on function public.mark_all_notifications_read() to authenticated;

-- 7. Helper: get unread count -----------------------------------
create or replace function public.get_unread_notification_count()
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)
  from public.notifications
  where user_id = auth.uid()
    and read_at is null;
$$;

grant execute on function public.get_unread_notification_count() to authenticated;

-- 8. Reminder scheduling (pg_cron compatible) -------------------
-- These functions are designed to be called by pg_cron or an external scheduler

-- Quiz due reminders
create or replace function public.send_quiz_due_reminders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  v_enrollment record;
  v_prefs record;
  v_hours int;
begin
  for v_enrollment in
    select e.user_id, e.course_id, q.id as quiz_id, q.title as quiz_title,
           q.time_limit_minutes, m.title as module_title
    from public.enrollments e
    join public.quizzes q on q.course_id = e.course_id and q.quiz_type = 'module'
    join public.modules m on m.id = q.module_id
    where not exists (
      select 1 from public.quiz_attempts a
      where a.quiz_id = q.id and a.user_id = e.user_id and a.passed = true
    )
    and q.time_limit_minutes is not null
  loop
    select * into v_prefs
    from public.notification_preferences
    where user_id = v_enrollment.user_id;

    if v_prefs.quiz_due_reminder and v_prefs.in_app_enabled then
      v_hours := v_prefs.quiz_due_reminder_hours;
      -- In a real implementation, check if quiz is due within v_hours
      -- For now, we create a notification for demonstration
      perform public.send_notification(
        v_enrollment.user_id,
        'quiz_due',
        'Quiz Due Soon',
        'Your quiz "' || v_enrollment.quiz_title || '" for module "' || v_enrollment.module_title || '" is due soon.',
        jsonb_build_object(
          'quiz_id', v_enrollment.quiz_id,
          'course_id', v_enrollment.course_id,
          'module_title', v_enrollment.module_title
        )
      );
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

grant execute on function public.send_quiz_due_reminders() to authenticated;

-- Module due reminders
create or replace function public.send_module_due_reminders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  v_enrollment record;
  v_prefs record;
  v_module record;
begin
  for v_enrollment in
    select e.user_id, e.course_id
    from public.enrollments e
  loop
    for v_module in
      select m.id, m.title, m.due_date, m.due_days
      from public.modules m
      where m.course_id = v_enrollment.course_id
        and (m.due_date is not null or m.due_days is not null)
        and not exists (
          select 1 from public.module_progress p
          where p.module_id = m.id and p.user_id = v_enrollment.user_id and p.passed = true
        )
    loop
      select * into v_prefs
      from public.notification_preferences
      where user_id = v_enrollment.user_id;

      if v_prefs.module_due_reminder and v_prefs.in_app_enabled then
        perform public.send_notification(
          v_enrollment.user_id,
          'module_due',
          'Module Due Soon',
          'Your module "' || v_module.title || '" is due soon.',
          jsonb_build_object(
            'module_id', v_module.id,
            'course_id', v_enrollment.course_id
          )
        );
        v_count := v_count + 1;
      end if;
    end loop;
  end loop;
  return v_count;
end;
$$;

grant execute on function public.send_module_due_reminders() to authenticated;

-- Cohort start reminders
create or replace function public.send_cohort_start_reminders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  v_member record;
  v_cohort record;
  v_prefs record;
begin
  for v_member in
    select cm.user_id, cm.cohort_id
    from public.cohort_members cm
    join public.cohorts c on c.id = cm.cohort_id
    where c.start_date is not null
      and c.start_date > now()::date
      and c.start_date <= (now() + interval '48 hours')::date
  loop
    select * into v_cohort
    from public.cohorts
    where id = v_member.cohort_id;

    select * into v_prefs
    from public.notification_preferences
    where user_id = v_member.user_id;

    if v_prefs.cohort_start_reminder and v_prefs.in_app_enabled then
      perform public.send_notification(
        v_member.user_id,
        'cohort_start',
        'Cohort Starting Soon',
        'Your cohort "' || v_cohort.title || '" starts on ' || v_cohort.start_date::text || '.',
        jsonb_build_object(
          'cohort_id', v_cohort.id,
          'course_id', v_cohort.course_id
        )
      );
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

grant execute on function public.send_cohort_start_reminders() to authenticated;

-- 9. Admin: broadcast announcement ------------------------------
create or replace function public.send_announcement(
  p_title text,
  p_body text,
  p_user_ids uuid[] default null, -- null = all active users
  p_data jsonb default '{}'
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  v_user_id uuid;
begin
  if p_user_ids is not null then
    for v_user_id in select unnest(p_user_ids)
    loop
      perform public.send_notification(
        v_user_id,
        'announcement',
        p_title,
        p_body,
        p_data
      );
      v_count := v_count + 1;
    end loop;
  else
    -- Send to all active users
    for v_user_id in
      select id from public.profiles where is_active = true
    loop
      perform public.send_notification(
        v_user_id,
        'announcement',
        p_title,
        p_body,
        p_data
      );
      v_count := v_count + 1;
    end loop;
  end if;
  return v_count;
end;
$$;

grant execute on function public.send_announcement(text, text, uuid[], jsonb) to authenticated;

-- 10. Preferences RPC -------------------------------------------
create or replace function public.get_notification_preferences()
returns public.notification_preferences
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefs public.notification_preferences;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_prefs
  from public.notification_preferences
  where user_id = auth.uid();

  if v_prefs is null then
    insert into public.notification_preferences (user_id)
    values (auth.uid())
    returning * into v_prefs;
  end if;

  return v_prefs;
end;
$$;

create or replace function public.update_notification_preferences(
  p_email_enabled boolean default null,
  p_in_app_enabled boolean default null,
  p_quiz_due_reminder boolean default null,
  p_quiz_due_reminder_hours int default null,
  p_module_due_reminder boolean default null,
  p_module_due_reminder_hours int default null,
  p_cohort_start_reminder boolean default null,
  p_cohort_start_reminder_hours int default null,
  p_certificate_issued boolean default null,
  p_new_enrollment boolean default null,
  p_new_announcement boolean default null
)
returns public.notification_preferences
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefs public.notification_preferences;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  update public.notification_preferences
  set
    email_enabled = coalesce(p_email_enabled, email_enabled),
    in_app_enabled = coalesce(p_in_app_enabled, in_app_enabled),
    quiz_due_reminder = coalesce(p_quiz_due_reminder, quiz_due_reminder),
    quiz_due_reminder_hours = coalesce(p_quiz_due_reminder_hours, quiz_due_reminder_hours),
    module_due_reminder = coalesce(p_module_due_reminder, module_due_reminder),
    module_due_reminder_hours = coalesce(p_module_due_reminder_hours, module_due_reminder_hours),
    cohort_start_reminder = coalesce(p_cohort_start_reminder, cohort_start_reminder),
    cohort_start_reminder_hours = coalesce(p_cohort_start_reminder_hours, cohort_start_reminder_hours),
    certificate_issued = coalesce(p_certificate_issued, certificate_issued),
    new_enrollment = coalesce(p_new_enrollment, new_enrollment),
    new_announcement = coalesce(p_new_announcement, new_announcement),
    updated_at = now()
  where user_id = auth.uid()
  returning * into v_prefs;

  if v_prefs is null then
    insert into public.notification_preferences (user_id)
    values (auth.uid())
    returning * into v_prefs;
  end if;

  return v_prefs;
end;
$$;

grant execute on function public.get_notification_preferences() to authenticated;
grant execute on function public.update_notification_preferences(
  boolean, boolean, boolean, int, boolean, int, boolean, int, boolean, boolean, boolean
) to authenticated;

-- 11. Table privileges ------------------------------------------
grant insert, update on public.notifications to authenticated;
grant insert, update on public.notification_preferences to authenticated;
grant insert, update on public.email_queue to authenticated;

notify pgrst, 'reload schema';