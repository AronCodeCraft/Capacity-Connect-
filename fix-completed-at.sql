-- Update completed_at for existing quiz_attempts that have a score but no completed_at
update public.quiz_attempts
set completed_at = started_at
where completed_at is null
  and score is not null;

notify pgrst, 'reload schema';