-- ============================================================
-- CAPACITY CONNECT — Phase 2 follow-up: portal_settings seed + RLS hardening
-- Additive/idempotent.
-- ============================================================

-- Ensure default portal_settings row exists and seed feedback URL only when empty.
insert into public.portal_settings (id, feedback_form_url, support_email, updated_at)
values ('default', 'https://forms.gle/vwhHLds9CNvapKnHA', null, now())
on conflict (id) do update
  set feedback_form_url = coalesce(nullif(public.portal_settings.feedback_form_url, ''), excluded.feedback_form_url),
      updated_at = now();

-- Harden notifications/email_queue direct-write policies.
-- RPCs/triggers that send notifications are SECURITY DEFINER and bypass RLS.
drop policy if exists "System inserts notifications" on public.notifications;
create policy "System inserts notifications"
  on public.notifications for insert
  with check (public.is_admin());

drop policy if exists "System inserts email queue" on public.email_queue;
create policy "System inserts email queue"
  on public.email_queue for insert
  with check (public.is_admin());

drop policy if exists "System updates email queue" on public.email_queue;
create policy "System updates email queue"
  on public.email_queue for update
  using (public.is_admin())
  with check (public.is_admin());

notify pgrst, 'reload schema';
