import { supabase } from './supabase';
import type { Certificate } from './course';
import { isStoragePath } from './storage';

/* ------------------------------------------------------------------ */
/* Issued certificate registry (new)                                   */
/* ------------------------------------------------------------------ */

export type IssuedCertificateStatus = 'valid' | 'revoked';

export type IssuedCertificate = {
  id: string;
  certificate_code: string;
  user_id: string;
  course_id: string;
  trainee_name: string;
  course_title: string;
  program_director: string;
  lead_trainer: string;
  issued_at: string;
  status: IssuedCertificateStatus;
  revoked_at: string | null;
  revoked_reason: string | null;
  revoked_by: string | null;
  pdf_path: string | null;
  created_at?: string;
  updated_at?: string;
};

export type IssuedCertificateVerification = {
  certificate_code: string;
  status: IssuedCertificateStatus;
  is_valid: boolean;
  trainee_name: string;
  course_title: string;
  program_director: string;
  lead_trainer: string;
  issued_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
};

export type CourseCertificateStatus = {
  eligible: boolean;
  issued: boolean;
  certificate: IssuedCertificate | null;
};

/** Fetch issued certificates visible to the current user (own/admin/trainer RLS). */
export async function getIssuedCertificates(userId?: string): Promise<IssuedCertificate[]> {
  let query = supabase
    .from('issued_certificates')
    .select('*')
    .order('issued_at', { ascending: false });

  if (userId) {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as IssuedCertificate[];
}

/** Issue (or idempotently return) a certificate for a course. */
export async function issueCourseCertificate(
  courseId: string,
  userId?: string,
): Promise<IssuedCertificate> {
  const args: Record<string, string> = { p_course_id: courseId };
  if (userId) args.p_user_id = userId;

  const { data, error } = await supabase.rpc('issue_course_certificate', args);
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Certificate was issued but could not be read.');
  return row as IssuedCertificate;
}

/** Fetch eligibility + existing certificate for the course/results screen. */
export async function getCourseCertificateStatus(
  courseId: string,
  userId?: string,
): Promise<CourseCertificateStatus> {
  const args: Record<string, string> = { p_course_id: courseId };
  if (userId) args.p_user_id = userId;

  const { data, error } = await supabase.rpc('get_course_certificate_status', args);
  if (error) throw error;

  const row = (Array.isArray(data) ? data[0] : data) as Partial<CourseCertificateStatus> | null;
  return {
    eligible: Boolean(row?.eligible),
    issued: Boolean(row?.issued),
    certificate: (row?.certificate ?? null) as IssuedCertificate | null,
  };
}

/** Public verification by certificate code (trimmed and uppercased). */
export async function verifyIssuedCertificate(
  certificateCode: string,
): Promise<IssuedCertificateVerification | null> {
  const normalized = certificateCode.trim().toUpperCase();
  if (!normalized) return null;

  const { data, error } = await supabase.rpc('verify_certificate', {
    p_code: normalized,
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  return (row as IssuedCertificateVerification | null) ?? null;
}

/** Admin-only revoke/reinstate. */
export async function setIssuedCertificateStatus(
  certificateId: string,
  status: IssuedCertificateStatus,
  reason?: string | null,
): Promise<IssuedCertificate> {
  const { data, error } = await supabase.rpc('set_certificate_status', {
    p_certificate_id: certificateId,
    p_status: status,
    p_reason: reason ?? null,
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Certificate status updated but could not be read.');
  return row as IssuedCertificate;
}

/* ------------------------------------------------------------------ */
/* Legacy certificate helpers (kept for backward compatibility)        */
/* ------------------------------------------------------------------ */

export type PublicCertificateVerification = {
  certificate_number: string;
  issued_at: string;
  template_version: string;
  course_title: string;
  trainee_name: string;
  cohort_name: string | null;
};

/** Fetch legacy certificates for a user. */
export async function getUserCertificates(userId: string): Promise<Certificate[]> {
  const { data, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('user_id', userId)
    .order('issued_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/** Fetch a single legacy certificate by ID. */
export async function getCertificate(certificateId: string): Promise<Certificate | null> {
  const { data, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('id', certificateId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Fetch legacy certificates for a course (admin/trainer). */
export async function getCourseCertificates(courseId: string): Promise<Certificate[]> {
  const { data, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('course_id', courseId)
    .order('issued_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/** Issue a legacy certificate for a user completing a course. */
export async function issueCertificate(
  userId: string,
  courseId: string,
  cohortId?: string | null,
): Promise<Certificate> {
  const { data, error } = await supabase.rpc('issue_certificate', {
    p_user_id: userId,
    p_course_id: courseId,
    p_cohort_id: cohortId ?? null,
  });

  if (error) throw error;

  const cert = await getCertificate(data);
  if (!cert) throw new Error('Certificate created but not found');
  return cert;
}

/** Fetch certificate template from portal settings. */
export async function getCertificateTemplate(): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc('get_certificate_template');
  if (error) throw error;
  return data ?? {};
}

/** Update certificate template (admin only). */
export async function setCertificateTemplate(template: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc('set_certificate_template', {
    p_template: template,
  });
  if (error) throw error;
}

/** Generate a signed URL for a legacy certificate PDF. */
export async function getCertificatePdfUrl(certificateId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('certificates')
    .select('pdf_url')
    .eq('id', certificateId)
    .maybeSingle();

  if (error) throw error;
  const value = (data?.pdf_url as string | null | undefined) ?? null;
  if (!value) return null;
  if (!isStoragePath(value)) return value;
  const { data: signed, error: signError } = await supabase.storage
    .from('certificates')
    .createSignedUrl(value, 300);
  if (signError) throw signError;
  return signed?.signedUrl ?? null;
}

/** Update legacy certificate PDF URL after generation. */
export async function updateCertificatePdfUrl(
  certificateId: string,
  pdfUrl: string,
): Promise<void> {
  const { error } = await supabase
    .from('certificates')
    .update({ pdf_url: pdfUrl })
    .eq('id', certificateId);

  if (error) throw error;
}
