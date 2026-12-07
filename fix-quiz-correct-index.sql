-- Ensure the column exists.
-- Correct per-question indices are seeded from course_content.md by
-- fix-quiz-answers.mjs. Do not blanket-set every question to one index.
alter table public.questions
  add column if not exists correct_index int not null default 0;

notify pgrst, 'reload schema';
