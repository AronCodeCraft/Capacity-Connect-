-- Add correct_index column to questions table
alter table public.questions
  add column if not exists correct_index int not null default 0;

-- Set correct_index = 1 for all questions (second option is correct in our seed data)
update public.questions set correct_index = 1;

notify pgrst, 'reload schema';