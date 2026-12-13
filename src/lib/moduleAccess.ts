import { supabase } from './supabase';

type ProgressRow = { module_id: string; passed: boolean };

async function currentUserId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/**
 * A module is locked when the trainee has not passed every module that comes
 * before it in the same course, unless the author turned its prerequisite lock
 * off.
 *
 * Every lookup fails closed: a missing session, a missing module, a database
 * error or unreadable progress all keep the module locked. The only cases that
 * return `false` are a real, positively identified first module, a module whose
 * prerequisite lock is disabled, or a module whose prerequisites are all
 * confirmed as passed.
 */
export async function isModuleLocked(
  courseId: string,
  moduleId: string,
): Promise<boolean> {
  const userId = await currentUserId();
  if (!userId) return true;

  const { data: modules, error: modulesError } = await supabase
    .from('modules')
    .select('id,position,prerequisite_lock')
    .eq('course_id', courseId)
    .order('position', { ascending: true });

  if (modulesError || !modules?.length) return true;

  const current = modules.find((module) => module.id === moduleId);
  if (!current) return true;
  if (current.prerequisite_lock === false) return false;

  const priorIds = modules
    .filter((module) => module.position < current.position)
    .map((module) => module.id);
  if (priorIds.length === 0) return false;

  const { data: progress, error: progressError } = await supabase
    .from('module_progress')
    .select('module_id,passed')
    .eq('user_id', userId)
    .in('module_id', priorIds);

  if (progressError) return true;

  const passed = new Set(
    ((progress ?? []) as ProgressRow[])
      .filter((row) => row.passed)
      .map((row) => row.module_id),
  );

  return priorIds.some((id) => !passed.has(id));
}

/**
 * The final assessment is locked until every module in the course has been
 * passed, unless the course is final-only. Errors, missing modules and
 * unreadable progress all fail closed.
 */
export async function isFinalLocked(courseId: string): Promise<boolean> {
  const userId = await currentUserId();
  if (!userId) return true;

  const { data: course, error: courseError } = await supabase
    .from('courses')
    .select('completion_rule')
    .eq('id', courseId)
    .maybeSingle();

  if (courseError) return true;
  if ((course as { completion_rule?: string } | null)?.completion_rule === 'final') {
    return false;
  }

  const { data: modules, error: modulesError } = await supabase
    .from('modules')
    .select('id')
    .eq('course_id', courseId);

  if (modulesError) return true;

  const moduleIds = (modules ?? []).map((module) => module.id);
  // No modules means there is nothing to wait for; mirror final_unlocked().
  if (moduleIds.length === 0) return false;
  const { data: progress, error: progressError } = await supabase
    .from('module_progress')
    .select('module_id,passed')
    .eq('user_id', userId)
    .in('module_id', moduleIds);

  if (progressError) return true;

  const passed = new Set(
    ((progress ?? []) as ProgressRow[])
      .filter((row) => row.passed)
      .map((row) => row.module_id),
  );

  return moduleIds.some((id) => !passed.has(id));
}
