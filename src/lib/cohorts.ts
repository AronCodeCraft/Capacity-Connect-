import { supabase } from './supabase';
import type { Cohort, CohortMember } from './course';

/** Fetch all cohorts for a course. */
export async function getCohortsForCourse(courseId: string): Promise<Cohort[]> {
  const { data, error } = await supabase
    .from('cohorts')
    .select('*')
    .eq('course_id', courseId)
    .order('start_date', { ascending: true, nullsFirst: false });

  if (error) throw error;
  return data ?? [];
}

/** Fetch a single cohort by ID. */
export async function getCohort(cohortId: string): Promise<Cohort | null> {
  const { data, error } = await supabase
    .from('cohorts')
    .select('*')
    .eq('id', cohortId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Create a new cohort. */
export async function createCohort(input: {
  course_id: string;
  title: string;
  description?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}): Promise<Cohort> {
  const { data, error } = await supabase
    .from('cohorts')
    .insert(input)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/** Update a cohort. */
export async function updateCohort(
  cohortId: string,
  input: Partial<{
    title: string;
    description: string | null;
    start_date: string | null;
    end_date: string | null;
  }>
): Promise<Cohort> {
  const { data, error } = await supabase
    .from('cohorts')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', cohortId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/** Delete a cohort. */
export async function deleteCohort(cohortId: string): Promise<void> {
  const { error } = await supabase
    .from('cohorts')
    .delete()
    .eq('id', cohortId);

  if (error) throw error;
}

/** Fetch members of a cohort. */
export async function getCohortMembers(cohortId: string): Promise<CohortMember[]> {
  const { data, error } = await supabase
    .from('cohort_members')
    .select('*')
    .eq('cohort_id', cohortId)
    .order('enrolled_at', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

/** Add a member to a cohort. */
export async function addCohortMember(cohortId: string, userId: string): Promise<CohortMember> {
  const { data, error } = await supabase
    .from('cohort_members')
    .insert({ cohort_id: cohortId, user_id: userId })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/** Remove a member from a cohort. */
export async function removeCohortMember(cohortId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('cohort_members')
    .delete()
    .eq('cohort_id', cohortId)
    .eq('user_id', userId);

  if (error) throw error;
}

/** Bulk add members to a cohort. */
export async function addCohortMembersBulk(
  cohortId: string,
  userIds: string[]
): Promise<CohortMember[]> {
  const rows = userIds.map((user_id) => ({ cohort_id: cohortId, user_id }));
  const { data, error } = await supabase
    .from('cohort_members')
    .upsert(rows, { onConflict: 'cohort_id,user_id' })
    .select();

  if (error) throw error;
  return data ?? [];
}

/** Fetch cohorts a user is a member of. */
export async function getUserCohorts(userId: string): Promise<Cohort[]> {
  // First get the cohort IDs the user is a member of
  const { data: memberData, error: memberError } = await supabase
    .from('cohort_members')
    .select('cohort_id')
    .eq('user_id', userId);

  if (memberError) throw memberError;
  const cohortIds = (memberData ?? []).map((m) => m.cohort_id);

  if (cohortIds.length === 0) return [];

  const { data, error } = await supabase
    .from('cohorts')
    .select('*')
    .in('id', cohortIds)
    .order('start_date', { ascending: true, nullsFirst: false });

  if (error) throw error;
  return data ?? [];
}

/** Check if a user is in a cohort for a course. */
export async function getUserCohortForCourse(
  userId: string,
  courseId: string
): Promise<Cohort | null> {
  // First get the cohort IDs the user is a member of
  const { data: memberData, error: memberError } = await supabase
    .from('cohort_members')
    .select('cohort_id')
    .eq('user_id', userId);

  if (memberError) throw memberError;
  const cohortIds = (memberData ?? []).map((m) => m.cohort_id);

  if (cohortIds.length === 0) return null;

  const { data, error } = await supabase
    .from('cohorts')
    .select('*')
    .eq('course_id', courseId)
    .in('id', cohortIds)
    .maybeSingle();

  if (error) throw error;
  return data;
}