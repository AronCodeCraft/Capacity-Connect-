import { supabase } from './supabase';
import type { Certificate } from './course';
import { isStoragePath } from './storage';

export type PublicCertificateVerification = {
  certificate_number: string;
  issued_at: string;
  template_version: string;
  course_title: string;
  trainee_name: string;
  cohort_name: string | null;
};

/** Fetch certificates for a user. */
export async function getUserCertificates(userId: string): Promise<Certificate[]> {
  const { data, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('user_id', userId)
    .order('issued_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/** Fetch a single certificate by ID. */
export async function getCertificate(certificateId: string): Promise<Certificate | null> {
  const { data, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('id', certificateId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Fetch certificates for a course (admin/trainer). */
export async function getCourseCertificates(courseId: string): Promise<Certificate[]> {
  const { data, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('course_id', courseId)
    .order('issued_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/** Issue a certificate for a user completing a course. */
export async function issueCertificate(
  userId: string,
  courseId: string,
  cohortId?: string | null
): Promise<Certificate> {
  const { data, error } = await supabase.rpc('issue_certificate', {
    p_user_id: userId,
    p_course_id: courseId,
    p_cohort_id: cohortId ?? null,
  });

  if (error) throw error;

  // Fetch the created certificate
  const cert = await getCertificate(data);
  if (!cert) throw new Error('Certificate created but not found');
  return cert;
}

/** Public certificate verification (safe fields only). */
export async function verifyCertificate(certificateNumber: string): Promise<PublicCertificateVerification | null> {
  const normalized = certificateNumber.trim();
  if (!normalized) return null;

  const { data, error } = await supabase.rpc('verify_certificate', {
    p_certificate_number: normalized,
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (row as PublicCertificateVerification | null) ?? null;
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

/** Generate a signed URL for a certificate PDF. */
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
  const { data: signed, error: signError } = await supabase.storage.from('certificates').createSignedUrl(value, 300);
  if (signError) throw signError;
  return signed?.signedUrl ?? null;
}

/** Update certificate PDF URL after generation. */
export async function updateCertificatePdfUrl(
  certificateId: string,
  pdfUrl: string
): Promise<void> {
  const { error } = await supabase
    .from('certificates')
    .update({ pdf_url: pdfUrl })
    .eq('id', certificateId);

  if (error) throw error;
}

