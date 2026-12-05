-- Add update policy for quiz_attempts so users can set completed_at
create policy "Users update own quiz attempts"
  on public.quiz_attempts for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

notify pgrst, 'reload schema';