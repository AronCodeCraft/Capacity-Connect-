export type CourseStatus = 'draft' | 'published' | 'archived';
export type CompletionRule = 'modules' | 'final' | 'modules_and_final';

export type Cohort = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  trainer_id: string;
  created_at: string;
  updated_at: string;
};

export type CohortMember = {
  id: string;
  cohort_id: string;
  user_id: string;
  enrolled_at: string;
};

export type Certificate = {
  id: string;
  user_id: string;
  course_id: string;
  cohort_id: string | null;
  issued_at: string;
  certificate_number: string;
  template_version: string;
  pdf_url: string | null;
};

export type ScormPackage = {
  id: string;
  course_id: string | null;
  title: string;
  version: string | null;
  manifest: Record<string, unknown>;
  package_url: string;
  organization: string | null;
  masteryscore: number | null;
  total_time: string | null;
  created_by: string;
  created_at: string;
};

export const COURSE_STATUS_OPTIONS: {
  value: CourseStatus;
  label: string;
  description: string;
}[] = [
  {
    value: 'draft',
    label: 'Draft',
    description: 'Hidden from trainees while you build it.',
  },
  {
    value: 'published',
    label: 'Published',
    description: 'Visible to enrolled trainees.',
  },
  {
    value: 'archived',
    label: 'Archived',
    description: 'Retired; existing results are kept.',
  },
];

export const COMPLETION_RULE_OPTIONS: {
  value: CompletionRule;
  label: string;
  description: string;
}[] = [
  {
    value: 'modules_and_final',
    label: 'All modules + final assessment',
    description: 'The course is complete only after every module and the final are passed.',
  },
  {
    value: 'modules',
    label: 'All modules',
    description: 'Passing every module completes the course. The final is optional.',
  },
  {
    value: 'final',
    label: 'Final assessment only',
    description: 'The final assessment is available immediately and completes the course.',
  },
];

export function courseStatusTone(
  status: CourseStatus | string | null | undefined,
): 'neutral' | 'success' | 'warning' {
  if (status === 'published') return 'success';
  if (status === 'archived') return 'warning';
  return 'neutral';
}

export function completionRuleLabel(
  rule: CompletionRule | string | null | undefined,
) {
  return (
    COMPLETION_RULE_OPTIONS.find((option) => option.value === rule)?.label ??
    COMPLETION_RULE_OPTIONS[0].label
  );
}

export function courseIsComplete(
  rule: CompletionRule | string | null | undefined,
  allModulesPassed: boolean,
  finalPassed: boolean,
) {
  if (rule === 'modules') return allModulesPassed;
  if (rule === 'final') return finalPassed;
  return allModulesPassed && finalPassed;
}

/**
 * The final assessment opens immediately for final-only courses. For every
 * other rule it waits until all module quizzes are passed.
 */
export function finalQuizAvailable(
  rule: CompletionRule | string | null | undefined,
  allModulesPassed: boolean,
) {
  if (rule === 'final') return true;
  return allModulesPassed;
}

type ScheduleFields = {
  due_date?: string | null;
  due_days?: number | null;
};

/**
 * Resolves the due date a learner actually sees. A fixed date wins; otherwise
 * a relative due window is counted from the date they enrolled.
 */
export function resolveModuleDueDate(
  module: ScheduleFields,
  enrolledAt: string | null | undefined,
): string | null {
  if (module.due_date) return module.due_date;
  if (module.due_days != null && enrolledAt) {
    const date = new Date(enrolledAt);
    if (Number.isNaN(date.getTime())) return null;
    date.setDate(date.getDate() + module.due_days);
    return date.toISOString();
  }
  return null;
}

type LockFields = {
  id: string;
  prerequisite_lock?: boolean | null;
};

/**
 * Mirrors public.module_unlocked(): a module is open when it is first, when
 * its prerequisite lock is off, or when every earlier module is passed.
 */
export function moduleUnlocked(
  modules: LockFields[],
  passedModuleIds: Set<string>,
  index: number,
) {
  if (index <= 0) return true;
  const current = modules[index];
  if (current && current.prerequisite_lock === false) return true;
  return modules
    .slice(0, index)
    .every((module) => passedModuleIds.has(module.id));
}

type ContentFields = {
  video_url?: string | null;
  content?: string | null;
};

/** Number of authored content items in a module (video + reading). */
export function contentItemCount(module: ContentFields) {
  return (module.video_url ? 1 : 0) + (module.content ? 1 : 0);
}

export function formatDuration(minutes: number | null | undefined) {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

export function formatBytes(bytes: number | null | undefined) {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Checks if a cohort is currently active based on its start/end dates. */
export function cohortIsActive(
  cohort: { start_date: string | null; end_date: string | null },
  now: Date = new Date(),
): boolean {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (cohort.start_date) {
    const start = new Date(cohort.start_date);
    if (start > today) return false;
  }
  if (cohort.end_date) {
    const end = new Date(cohort.end_date);
    if (end < today) return false;
  }
  return true;
}

/** Formats a date for display (YYYY-MM-DD). */
export function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().split('T')[0];
}

/** Formats a date for display (DD/MM/YYYY). */
export function formatDateDisplay(dateStr: string | null | undefined) {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Formats certificate number for display. */
export function formatCertificateNumber(number: string) {
  return number;
}

/** Generates a certificate number: CC-YYYYMMDD-XXXXXX */
export function generateCertificateNumber(): string {
  const datePart = new Date().toISOString().split('T')[0].replace(/-/g, '');
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `CC-${datePart}-${randomPart}`;
}
