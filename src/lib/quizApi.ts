import { supabase } from './supabase';

export type QuizInfo = {
  id: string;
  title: string;
  course_id: string;
  module_id: string | null;
  quiz_type: 'module' | 'final';
  passing_score: number;
  time_limit_minutes: number | null;
};

export type QuizQuestion = {
  id: string;
  text: string;
  options: unknown;
  position: number;
};

export type AttemptReviewRow = {
  question_id: string;
  text: string;
  options: unknown;
  position: number;
  selected_option: number | null;
  correct_index: number | null;
  is_correct: boolean;
};

export type AttemptResult = {
  attempt_id: string;
  quiz_id: string;
  quiz_title: string;
  score: number;
  passed: boolean;
  correct_count: number;
  total_questions: number;
  passing_score: number;
  started_at: string;
  completed_at: string | null;
  review: AttemptReviewRow[];
};

export type StartAttemptResult =
  | {
      status: 'in_progress';
      attempt_id: string;
      quiz_id: string;
      quiz: QuizInfo;
      questions: QuizQuestion[];
      answers: Record<string, number>;
      started_at: string;
      expires_at: string | null;
      server_now: string;
    }
  | {
      status: 'submitted';
      result: AttemptResult;
      server_now: string;
    };

export function quizErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

export function normalizeOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object') {
      const option = item as Record<string, unknown>;
      return String(
        option.text ?? option.label ?? option.value ?? `Option ${index + 1}`,
      );
    }
    return `Option ${index + 1}`;
  });
}

export async function startQuizAttempt(quizId: string): Promise<StartAttemptResult> {
  const { data, error } = await supabase.rpc('start_quiz_attempt', {
    p_quiz_id: quizId,
  });
  if (error) throw new Error(error.message);
  return data as StartAttemptResult;
}

export async function saveQuizAnswer(
  attemptId: string,
  questionId: string,
  selectedOption: number,
) {
  const { error } = await supabase.rpc('save_quiz_answer', {
    p_attempt_id: attemptId,
    p_question_id: questionId,
    p_selected_option: selectedOption,
  });
  if (error) throw new Error(error.message);
}

export async function submitQuizAttempt(attemptId: string): Promise<AttemptResult> {
  const { data, error } = await supabase.rpc('submit_quiz_attempt', {
    p_attempt_id: attemptId,
  });
  if (error) throw new Error(error.message);
  return data as AttemptResult;
}

export async function quickAnswerQuiz(attemptId: string): Promise<AttemptResult> {
  const { data, error } = await supabase.rpc('quick_answer_quiz', {
    p_attempt_id: attemptId,
  });
  if (error) throw new Error(error.message);
  return data as AttemptResult;
}

export async function getAttemptReview(attemptId: string): Promise<AttemptResult> {
  const { data, error } = await supabase.rpc('get_attempt_review', {
    p_attempt_id: attemptId,
  });
  if (error) throw new Error(error.message);
  return data as AttemptResult;
}
