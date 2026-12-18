import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, Icon } from '../../components/ui';
import { CertificatePrintModal } from '../../components/certificates/CertificatePrintModal';
import { useProfile } from '../../lib/profileContext';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { formatDateDisplay } from '../../lib/course';
import { getUserCertificates } from '../../lib/certificates';
import { supabase } from '../../lib/supabase';
import type { Certificate } from '../../lib/course';

type CertRow = Certificate & { course_title?: string };

export function TraineeCertificates() {
  const [certificates, setCertificates] = useState<CertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [printCertificate, setPrintCertificate] = useState<CertRow | null>(null);
  const profile = useProfile();

  useEffect(() => {
    let cancelled = false;
    async function loadCertificates() {
      setLoading(true);
      setNotice(null);
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (!authData.user) return;

        const data = await getUserCertificates(authData.user.id);
        const courseIds = [...new Set(data.map((c) => c.course_id))];
        const titleMap = new Map<string, string>();
        if (courseIds.length > 0) {
          const { data: courses } = await supabase
            .from('courses')
            .select('id,title')
            .in('id', courseIds);
          for (const c of courses ?? []) titleMap.set(c.id as string, (c.title as string) || 'Course');
        }

        if (!cancelled) {
          setCertificates(data.map((c) => ({ ...c, course_title: titleMap.get(c.course_id) })));
        }
      } catch (e) {
        console.error('[TraineeCertificates] load failed', e);
        if (!cancelled) setNotice('Could not load certificates right now.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadCertificates();
    return () => { cancelled = true; };
  }, []);

  async function handleDownload(certificate: Certificate) {
    if (!certificate.pdf_url) return;
    if (/^https?:\/\//i.test(certificate.pdf_url)) {
      window.open(certificate.pdf_url, '_blank', 'noopener,noreferrer');
      return;
    }
    const { data, error } = await supabase.storage
      .from('certificates')
      .createSignedUrl(certificate.pdf_url, 300);
    if (error || !data?.signedUrl) {
      setNotice('Could not open the certificate PDF. Please try again.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function copyVerifyLink(code: string) {
    const url = `${window.location.origin}/verify/${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Verification link copied.');
    } catch {
      window.prompt('Copy verification link', url);
    }
  }

  if (loading) return <Card className="p-6"><p className="text-body-m text-muted">Loading certificates…</p></Card>;

  return (
    <div className="space-y-6">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="My Certificates"
        description="Certificates you have earned by completing courses."
      />

      {notice && (
        <div className="rounded-lg border border-line bg-subtle px-4 py-3 text-body-s text-ink">{notice}</div>
      )}

      {certificates.length === 0 ? (
        <Card className="p-6 text-center">
          <Icon name="award" size={32} className="mx-auto text-muted mb-3" />
          <p className="text-label-m text-ink">No certificates yet</p>
          <p className="mt-1 text-body-s text-muted">
            Complete courses to earn certificates.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {certificates.map((cert) => (
            <Card key={cert.id} className="p-6 relative">
              <div className="absolute top-4 right-4">
                <Badge tone="success">Verified</Badge>
              </div>
              <div className="space-y-3">
                <div className="flex items-center gap-2 mb-3">
                  <img
                    src="/brand/cc-banner.png"
                    alt="Capacity Connect"
                    className="h-7 w-auto object-contain"
                  />
                </div>
                <div className="flex items-start justify-between pr-16">
                  <div>
                    <p className="text-h5 font-semibold">Certificate of Completion</p>
                    <p className="text-body-s text-muted mt-1 font-mono break-all">{cert.certificate_number}</p>
                  </div>
                  <Icon name="award" size={24} className="text-brand" />
                </div>

                <div className="pt-4 border-t border-line">
                  <p className="text-label-s text-muted">Course</p>
                  <p className="text-body-m font-medium">{cert.course_title || 'Course'}</p>
                </div>

                <div className="flex items-center gap-4 text-body-s text-muted flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <Icon name="calendar" size={13} />
                    <span>Issued {formatDateDisplay(cert.issued_at)}</span>
                  </div>
                  {cert.cohort_id && (
                    <div className="flex items-center gap-1.5">
                      <Icon name="users" size={13} />
                      <span>Cohort</span>
                    </div>
                  )}
                </div>

                <div className="pt-4 flex flex-wrap gap-2">
                  <Link
                    to={`/verify/${encodeURIComponent(cert.certificate_number)}`}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-line bg-surface px-4 py-2 text-body-s text-ink hover:bg-subtle transition-colors"
                  >
                    <Icon name="check" size={14} />
                    Verify
                  </Link>
                  <button
                    type="button"
                    onClick={() => void copyVerifyLink(cert.certificate_number)}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-line bg-surface px-4 py-2 text-body-s text-ink hover:bg-subtle transition-colors"
                  >
                    Copy link
                  </button>
                  {cert.pdf_url ? (
                    <button
                      type="button"
                      onClick={() => void handleDownload(cert)}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-body-s text-white hover:bg-brand-hover transition-colors"
                    >
                      <Icon name="download" size={14} />
                      Download PDF
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPrintCertificate(cert)}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-body-s text-white hover:bg-brand-hover transition-colors"
                    >
                      <Icon name="download" size={14} />
                      View / Print Certificate
                    </button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <CertificatePrintModal
        open={!!printCertificate}
        onClose={() => setPrintCertificate(null)}
        certificate={printCertificate}
        traineeName={profile?.fullName ?? 'Trainee'}
      />
    </div>
  );
}
