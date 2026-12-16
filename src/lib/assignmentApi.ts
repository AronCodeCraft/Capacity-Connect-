import { supabase } from './supabase';

export type AssignmentStatus = 'draft' | 'published' | 'closed';

export type RubricCriterion = {
  id: string;
  title: string;
  description: string | null;
  max_points: number;
  position: number;
};

export type AssignmentRow = {
  id: string;
  course_id: string;
  module_id: string | null;
  created_by: string;
  title: string;
  description: string | null;
  instructions: string | null;
  due_at: string | null;
  passing_score: number;
  status: AssignmentStatus;
  created_at: string;
  updated_at: string;
  courses?: { title: string } | null;
  modules?: { title: string } | null;
  rubric_criteria?: RubricCriterion[];
};

export type SubmissionRow = {
  id: string;
  assignment_id: string;
  user_id: string;
  text_content: string | null;
  file_path: string | null;
  file_name: string | null;
  is_late: boolean;
  submitted_at: string;
  updated_at: string;
  profiles?: { full_name: string | null; email: string | null } | null;
  assignments?: {
    id: string;
    title: string;
    course_id: string;
    passing_score: number;
    due_at: string | null;
    courses?: { title: string } | null;
  } | null;
};

export type CriterionScore = {
  criterion_id: string;
  score: number;
  feedback: string;
};

export type GradeRow = {
  id: string;
  submission_id: string;
  assignment_id: string;
  trainee_id: string;
  graded_by: string;
  score: number;
  max_points: number;
  percentage: number;
  passed: boolean;
  feedback: string | null;
  criterion_scores: unknown;
  released: boolean;
  graded_at: string;
  updated_at: string;
  profiles?: { full_name: string | null; email: string | null } | null;
};

export type RubricCriterionInput = {
  title: string;
  description?: string | null;
  max_points: number;
  position?: number;
};

export type AssignmentInput = {
  courseId: string;
  moduleId: string | null;
  title: string;
  description?: string | null;
  instructions?: string | null;
  dueAt: string | null;
  passingScore: number;
  criteria: RubricCriterionInput[];
  status?: AssignmentStatus;
};

export function assignmentErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

export function normalizeCriterionScores(raw: unknown): CriterionScore[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const value = item as Record<string, unknown>;
    const criterionId = value.criterion_id;
    const score = Number(value.score);
    if (typeof criterionId !== 'string' || !Number.isFinite(score)) return [];
    return [{
      criterion_id: criterionId,
      score,
      feedback: typeof value.feedback === 'string' ? value.feedback : '',
    }];
  });
}

function criteriaToJson(criteria: RubricCriterionInput[]) {
  return criteria.map((criterion, index) => ({
    title: criterion.title,
    description: criterion.description ?? null,
    max_points: criterion.max_points,
    position: criterion.position ?? index + 1,
  }));
}

export async function createAssignment(input: AssignmentInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_assignment', {
    p_course_id: input.courseId,
    p_module_id: input.moduleId,
    p_title: input.title,
    p_description: input.description ?? null,
    p_instructions: input.instructions ?? null,
    p_due_at: input.dueAt,
    p_passing_score: input.passingScore,
    p_criteria: criteriaToJson(input.criteria),
    p_status: input.status ?? 'published',
  });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function updateAssignment(
  assignmentId: string,
  input: AssignmentInput,
): Promise<string> {
  const { data, error } = await supabase.rpc('update_assignment', {
    p_assignment_id: assignmentId,
    p_module_id: input.moduleId,
    p_title: input.title,
    p_description: input.description ?? null,
    p_instructions: input.instructions ?? null,
    p_due_at: input.dueAt,
    p_passing_score: input.passingScore,
    p_criteria: criteriaToJson(input.criteria),
    p_status: input.status ?? 'published',
  });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function setAssignmentStatus(
  assignmentId: string,
  status: AssignmentStatus,
): Promise<void> {
  const { error } = await supabase.rpc('set_assignment_status', {
    p_assignment_id: assignmentId,
    p_status: status,
  });
  if (error) throw new Error(error.message);
}

export async function submitAssignment(input: {
  assignmentId: string;
  textContent: string | null;
  filePath: string | null;
  fileName: string | null;
}): Promise<string> {
  const { data, error } = await supabase.rpc('submit_assignment', {
    p_assignment_id: input.assignmentId,
    p_text_content: input.textContent,
    p_file_path: input.filePath,
    p_file_name: input.fileName,
  });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function gradeSubmission(input: {
  submissionId: string;
  scores: CriterionScore[];
  feedback: string | null;
  release: boolean;
}): Promise<string> {
  const { data, error } = await supabase.rpc('grade_assignment_submission', {
    p_submission_id: input.submissionId,
    p_scores: input.scores,
    p_feedback: input.feedback,
    p_release: input.release,
  });
  if (error) throw new Error(error.message);
  return String(data);
}
