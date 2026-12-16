-- Phase 5: assignments, submissions and rubric-based grading
--
-- Work is written through security-definer RPCs so trainees cannot forge
-- grades or write another learner's submission. The `submissions` Storage
-- bucket provisioned in 20260801000000 already owns the file policies.

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  module_id uuid references public.modules(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  instructions text,
  due_at timestamptz,
  passing_score numeric(5,2) not null default 70 check (passing_score between 0 and 100),
  status text not null default 'published' check (status in ('draft', 'published', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rubric_criteria (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  title text not null,
  description text,
  max_points numeric(6,2) not null check (max_points > 0 and max_points <= 10000),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text_content text,
  file_path text,
  file_name text,
  is_late boolean not null default false,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assignment_submissions_unique unique (assignment_id, user_id)
);

create table if not exists public.assignment_grades (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.assignment_submissions(id) on delete cascade,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  trainee_id uuid not null references public.profiles(id) on delete cascade,
  graded_by uuid not null references public.profiles(id) on delete restrict,
  score numeric(8,2) not null check (score >= 0),
  max_points numeric(8,2) not null check (max_points > 0),
  percentage numeric(5,2) not null check (percentage between 0 and 100),
  passed boolean not null,
  feedback text,
  criterion_scores jsonb not null default '[]'::jsonb,
  released boolean not null default true,
  graded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assignment_grade_within_max check (score <= max_points)
);

create index if not exists assignments_course_id_idx on public.assignments(course_id);
create index if not exists assignments_module_id_idx on public.assignments(module_id);
create index if not exists rubric_criteria_assignment_id_idx on public.rubric_criteria(assignment_id);
create index if not exists assignment_submissions_assignment_id_idx on public.assignment_submissions(assignment_id);
create index if not exists assignment_submissions_user_id_idx on public.assignment_submissions(user_id);
create index if not exists assignment_grades_assignment_id_idx on public.assignment_grades(assignment_id);
create index if not exists assignment_grades_trainee_id_idx on public.assignment_grades(trainee_id);

-- Visibility helpers -------------------------------------------------------
-- security definer + search_path keeps these callable from RLS policies
-- without recursively re-entering the policies on assignments.

create or replace function public.can_view_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.assignments a
    where a.id = p_assignment_id
      and (
        public.can_author_course(a.course_id)
        or (
          a.status = 'published'
          and exists (
            select 1
            from public.enrollments e
            where e.course_id = a.course_id
              and e.user_id = auth.uid()
          )
        )
      )
  );
$$;

create or replace function public.can_grade_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_active_user()
    and exists (
      select 1
      from public.assignments a
      where a.id = p_assignment_id
        and public.can_author_course(a.course_id)
    );
$$;

grant execute on function public.can_view_assignment(uuid) to authenticated;
grant execute on function public.can_grade_assignment(uuid) to authenticated;

-- RLS ----------------------------------------------------------------------

alter table public.assignments enable row level security;
alter table public.rubric_criteria enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.assignment_grades enable row level security;

drop policy if exists "Assignments select" on public.assignments;
create policy "Assignments select"
  on public.assignments for select
  using (public.can_view_assignment(id));

drop policy if exists "Rubric criteria select" on public.rubric_criteria;
create policy "Rubric criteria select"
  on public.rubric_criteria for select
  using (public.can_view_assignment(assignment_id));

drop policy if exists "Assignment submissions select" on public.assignment_submissions;
create policy "Assignment submissions select"
  on public.assignment_submissions for select
  using (
    user_id = auth.uid()
    or public.can_grade_assignment(assignment_id)
  );

drop policy if exists "Assignment grades select" on public.assignment_grades;
create policy "Assignment grades select"
  on public.assignment_grades for select
  using (
    (trainee_id = auth.uid() and released)
    or public.can_grade_assignment(assignment_id)
  );

revoke all on public.assignments from anon, authenticated;
revoke all on public.rubric_criteria from anon, authenticated;
revoke all on public.assignment_submissions from anon, authenticated;
revoke all on public.assignment_grades from anon, authenticated;

grant select on public.assignments to authenticated;
grant select on public.rubric_criteria to authenticated;
grant select on public.assignment_submissions to authenticated;
grant select on public.assignment_grades to authenticated;

-- Writes -------------------------------------------------------------------

create or replace function public.create_assignment(
  p_course_id uuid,
  p_module_id uuid,
  p_title text,
  p_description text,
  p_instructions text,
  p_due_at timestamptz,
  p_passing_score numeric,
  p_criteria jsonb,
  p_status text default 'published'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment_id uuid;
  v_criterion jsonb;
  v_title text;
  v_description text;
  v_max_points numeric;
  v_position integer;
  v_status text := coalesce(p_status, 'published');
begin
  if not public.can_author_course(p_course_id) then
    raise exception 'You cannot create assignments for this course.';
  end if;

  if nullif(btrim(coalesce(p_title, '')), '') is null then
    raise exception 'Give the assignment a title.';
  end if;

  if p_passing_score is null or p_passing_score < 0 or p_passing_score > 100 then
    raise exception 'Pass mark must be between 0 and 100.';
  end if;

  if v_status not in ('draft', 'published', 'closed') then
    raise exception 'Invalid assignment status.';
  end if;

  if p_module_id is not null and not exists (
    select 1 from public.modules where id = p_module_id and course_id = p_course_id
  ) then
    raise exception 'That module does not belong to this course.';
  end if;

  if jsonb_typeof(p_criteria) <> 'array' or jsonb_array_length(p_criteria) = 0 then
    raise exception 'Add at least one rubric criterion.';
  end if;

  insert into public.assignments (
    course_id, module_id, created_by, title, description, instructions,
    due_at, passing_score, status
  )
  values (
    p_course_id, p_module_id, auth.uid(), btrim(p_title),
    nullif(btrim(coalesce(p_description, '')), ''),
    nullif(btrim(coalesce(p_instructions, '')), ''),
    p_due_at, p_passing_score, v_status
  )
  returning id into v_assignment_id;

  for v_criterion in select value from jsonb_array_elements(p_criteria)
  loop
    v_title := btrim(coalesce(v_criterion->>'title', ''));
    if v_title = '' then
      raise exception 'Every rubric criterion needs a title.';
    end if;

    v_max_points := (v_criterion->>'max_points')::numeric;
    if v_max_points is null or v_max_points <= 0 or v_max_points > 10000 then
      raise exception 'Criterion points must be greater than 0 and at most 10000.';
    end if;

    v_description := nullif(btrim(coalesce(v_criterion->>'description', '')), '');
    v_position := coalesce((v_criterion->>'position')::integer, 0);

    insert into public.rubric_criteria (assignment_id, title, description, max_points, position)
    values (v_assignment_id, v_title, v_description, v_max_points, v_position);
  end loop;

  return v_assignment_id;
end;
$$;

create or replace function public.update_assignment(
  p_assignment_id uuid,
  p_module_id uuid,
  p_title text,
  p_description text,
  p_instructions text,
  p_due_at timestamptz,
  p_passing_score numeric,
  p_criteria jsonb,
  p_status text default 'published'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course_id uuid;
  v_criterion jsonb;
  v_title text;
  v_description text;
  v_max_points numeric;
  v_position integer;
  v_status text := coalesce(p_status, 'published');
begin
  select course_id into v_course_id
  from public.assignments
  where id = p_assignment_id;

  if v_course_id is null then
    raise exception 'Assignment not found.';
  end if;
  if not public.can_author_course(v_course_id) then
    raise exception 'You cannot edit this assignment.';
  end if;
  if exists (select 1 from public.assignment_grades where assignment_id = p_assignment_id) then
    raise exception 'This assignment already has graded work. Edit the rubric before grading only.';
  end if;
  if nullif(btrim(coalesce(p_title, '')), '') is null then
    raise exception 'Give the assignment a title.';
  end if;
  if p_passing_score is null or p_passing_score < 0 or p_passing_score > 100 then
    raise exception 'Pass mark must be between 0 and 100.';
  end if;
  if v_status not in ('draft', 'published', 'closed') then
    raise exception 'Invalid assignment status.';
  end if;
  if p_module_id is not null and not exists (
    select 1 from public.modules where id = p_module_id and course_id = v_course_id
  ) then
    raise exception 'That module does not belong to this course.';
  end if;
  if jsonb_typeof(p_criteria) <> 'array' or jsonb_array_length(p_criteria) = 0 then
    raise exception 'Add at least one rubric criterion.';
  end if;

  update public.assignments
  set module_id = p_module_id,
      title = btrim(p_title),
      description = nullif(btrim(coalesce(p_description, '')), ''),
      instructions = nullif(btrim(coalesce(p_instructions, '')), ''),
      due_at = p_due_at,
      passing_score = p_passing_score,
      status = v_status,
      updated_at = now()
  where id = p_assignment_id;

  delete from public.rubric_criteria where assignment_id = p_assignment_id;

  for v_criterion in select value from jsonb_array_elements(p_criteria)
  loop
    v_title := btrim(coalesce(v_criterion->>'title', ''));
    if v_title = '' then
      raise exception 'Every rubric criterion needs a title.';
    end if;

    v_max_points := (v_criterion->>'max_points')::numeric;
    if v_max_points is null or v_max_points <= 0 or v_max_points > 10000 then
      raise exception 'Criterion points must be greater than 0 and at most 10000.';
    end if;

    v_description := nullif(btrim(coalesce(v_criterion->>'description', '')), '');
    v_position := coalesce((v_criterion->>'position')::integer, 0);

    insert into public.rubric_criteria (assignment_id, title, description, max_points, position)
    values (p_assignment_id, v_title, v_description, v_max_points, v_position);
  end loop;

  return p_assignment_id;
end;
$$;

create or replace function public.set_assignment_status(
  p_assignment_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course_id uuid;
begin
  select course_id into v_course_id
  from public.assignments
  where id = p_assignment_id;

  if v_course_id is null then
    raise exception 'Assignment not found.';
  end if;
  if not public.can_author_course(v_course_id) then
    raise exception 'You cannot change this assignment.';
  end if;
  if p_status not in ('draft', 'published', 'closed') then
    raise exception 'Invalid assignment status.';
  end if;

  update public.assignments
  set status = p_status, updated_at = now()
  where id = p_assignment_id;
end;
$$;

create or replace function public.submit_assignment(
  p_assignment_id uuid,
  p_text_content text,
  p_file_path text,
  p_file_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_assignment public.assignments%rowtype;
  v_file_path text := nullif(btrim(coalesce(p_file_path, '')), '');
  v_submission_id uuid;
begin
  if not public.is_active_user() then
    raise exception 'Your account is not active.';
  end if;

  select * into v_assignment
  from public.assignments
  where id = p_assignment_id;

  if not found then
    raise exception 'Assignment not found.';
  end if;
  if v_assignment.status <> 'published' then
    raise exception 'This assignment is not accepting submissions.';
  end if;
  if not exists (
    select 1
    from public.enrollments
    where course_id = v_assignment.course_id and user_id = v_user_id
  ) then
    raise exception 'You are not enrolled in this course.';
  end if;
  if exists (
    select 1
    from public.assignment_grades
    where assignment_id = p_assignment_id and trainee_id = v_user_id
  ) then
    raise exception 'This assignment has already been graded. Contact your trainer to resubmit.';
  end if;
  if nullif(btrim(coalesce(p_text_content, '')), '') is null and v_file_path is null then
    raise exception 'Add a written response or upload a file.';
  end if;

  if v_file_path is not null then
    if split_part(v_file_path, '/', 1) <> 'courses'
       or split_part(v_file_path, '/', 2) <> v_assignment.course_id::text
       or split_part(v_file_path, '/', 3) <> 'assignments'
       or split_part(v_file_path, '/', 4) <> p_assignment_id::text
       or split_part(v_file_path, '/', 5) <> v_user_id::text
       or split_part(v_file_path, '/', 6) = '' then
      raise exception 'Invalid submission file path.';
    end if;
  end if;

  insert into public.assignment_submissions (
    assignment_id, user_id, text_content, file_path, file_name, is_late,
    submitted_at, updated_at
  )
  values (
    p_assignment_id,
    v_user_id,
    nullif(btrim(coalesce(p_text_content, '')), ''),
    v_file_path,
    nullif(btrim(coalesce(p_file_name, '')), ''),
    v_assignment.due_at is not null and now() > v_assignment.due_at,
    now(),
    now()
  )
  on conflict (assignment_id, user_id) do update
  set text_content = excluded.text_content,
      file_path = excluded.file_path,
      file_name = excluded.file_name,
      is_late = excluded.is_late,
      submitted_at = now(),
      updated_at = now()
  returning id into v_submission_id;

  return v_submission_id;
end;
$$;

create or replace function public.grade_assignment_submission(
  p_submission_id uuid,
  p_scores jsonb,
  p_feedback text,
  p_release boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_submission public.assignment_submissions%rowtype;
  v_assignment public.assignments%rowtype;
  v_score_row jsonb;
  v_criterion_id uuid;
  v_criterion_max numeric;
  v_points numeric;
  v_total numeric := 0;
  v_max_total numeric := 0;
  v_percentage numeric(5,2);
  v_passed boolean;
  v_expected_count integer;
  v_distinct_count integer;
  v_normalized jsonb := '[]'::jsonb;
  v_release boolean := coalesce(p_release, true);
  v_previously_released boolean := false;
  v_grade_id uuid;
begin
  select * into v_submission
  from public.assignment_submissions
  where id = p_submission_id;

  if not found then
    raise exception 'Submission not found.';
  end if;

  select * into v_assignment
  from public.assignments
  where id = v_submission.assignment_id;

  if not public.can_grade_assignment(v_assignment.id) then
    raise exception 'You cannot grade this submission.';
  end if;

  if jsonb_typeof(p_scores) <> 'array' then
    raise exception 'Rubric scores must be a list.';
  end if;

  select count(*) into v_expected_count
  from public.rubric_criteria
  where assignment_id = v_assignment.id;

  select count(distinct (value->>'criterion_id')::uuid) into v_distinct_count
  from jsonb_array_elements(p_scores) as x(value);

  if v_distinct_count <> v_expected_count then
    raise exception 'Score every rubric criterion exactly once.';
  end if;

  for v_score_row in select value from jsonb_array_elements(p_scores)
  loop
    v_criterion_id := (v_score_row->>'criterion_id')::uuid;
    select max_points into v_criterion_max
    from public.rubric_criteria
    where assignment_id = v_assignment.id and id = v_criterion_id;

    if v_criterion_max is null then
      raise exception 'A scored criterion does not belong to this assignment.';
    end if;

    v_points := (v_score_row->>'score')::numeric;
    if v_points is null or v_points < 0 or v_points > v_criterion_max then
      raise exception 'Criterion scores must be between 0 and their maximum points.';
    end if;

    v_total := v_total + v_points;
    v_normalized := v_normalized || jsonb_build_object(
      'criterion_id', v_criterion_id,
      'score', v_points,
      'feedback', coalesce(v_score_row->>'feedback', '')
    );
  end loop;

  select coalesce(sum(max_points), 0) into v_max_total
  from public.rubric_criteria
  where assignment_id = v_assignment.id;

  if v_max_total <= 0 then
    raise exception 'This assignment has no rubric to grade against.';
  end if;

  v_percentage := round((v_total / v_max_total) * 100, 2);
  v_passed := v_percentage >= v_assignment.passing_score;

  select released into v_previously_released
  from public.assignment_grades
  where submission_id = p_submission_id;

  insert into public.assignment_grades (
    submission_id, assignment_id, trainee_id, graded_by, score, max_points,
    percentage, passed, feedback, criterion_scores, released, graded_at, updated_at
  )
  values (
    p_submission_id, v_assignment.id, v_submission.user_id, auth.uid(),
    v_total, v_max_total, v_percentage, v_passed,
    nullif(btrim(coalesce(p_feedback, '')), ''), v_normalized, v_release, now(), now()
  )
  on conflict (submission_id) do update
  set graded_by = excluded.graded_by,
      score = excluded.score,
      max_points = excluded.max_points,
      percentage = excluded.percentage,
      passed = excluded.passed,
      feedback = excluded.feedback,
      criterion_scores = excluded.criterion_scores,
      released = excluded.released,
      graded_at = now(),
      updated_at = now()
  returning id into v_grade_id;

  if v_release and coalesce(v_previously_released, false) = false then
    begin
      perform public.send_notification(
        v_submission.user_id,
        'grade_released',
        'Assignment grade released',
        format('Your grade for "%s" is ready.', v_assignment.title),
        jsonb_build_object(
          'assignment_id', v_assignment.id,
          'submission_id', p_submission_id,
          'score', v_total,
          'percentage', v_percentage,
          'passed', v_passed
        )
      );
    exception when others then
      -- A notification failure must never roll back a saved grade.
      null;
    end;
  end if;

  return v_grade_id;
end;
$$;

grant execute on function public.create_assignment(uuid, uuid, text, text, text, timestamptz, numeric, jsonb, text) to authenticated;
grant execute on function public.update_assignment(uuid, uuid, text, text, text, timestamptz, numeric, jsonb, text) to authenticated;
grant execute on function public.set_assignment_status(uuid, text) to authenticated;
grant execute on function public.submit_assignment(uuid, text, text, text) to authenticated;
grant execute on function public.grade_assignment_submission(uuid, jsonb, text, boolean) to authenticated;
