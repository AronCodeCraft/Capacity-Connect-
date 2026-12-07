-- Backfill quiz_attempts.passed from the score and each quiz's pass mark.
update public.quiz_attempts a
set passed = (a.score >= coalesce(q.passing_score, 80))
from public.quizzes q
where q.id = a.quiz_id
  and a.score is not null
  and a.passed is distinct from (a.score >= coalesce(q.passing_score, 80));

notify pgrst, 'reload schema';
