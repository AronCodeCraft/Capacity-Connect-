import { useEffect, useState } from 'react';
import { Badge, Card, Icon } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { formatDateDisplay } from '../../lib/course';
import { getUserCertificates } from '../../lib/certificates';
import { supabase } from '../../lib/supabase';
import type { Certificate } from '../../lib/course';

export function TraineeCertificates() {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadCertificates() {
    setLoading(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return;

      const data = await getUserCertificates(authData.user.id);
      setCertificates(data);
    } catch {
      // Error handled by empty state
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCertificates();
  }, []);

  async function handleDownload(certificate: Certificate) {
    if (!certificate.pdf_url) return;
    window.open(certificate.pdf_url, '_blank');
  }

  if (loading) return <Card className="p-6"><p className="text-body-m text-muted">Loading certificates…</p></Card>;

  return (
    <div className="space-y-6">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="My Certificates"
        description="Certificates you have earned by completing courses."
      />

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
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-h5 font-semibold">Certificate of Completion</p>
                    <p className="text-body-s text-muted mt-1">{cert.certificate_number}</p>
                  </div>
                  <Icon name="award" size={24} className="text-brand" />
                </div>

                <div className="pt-4 border-t border-line">
                  <p className="text-label-s text-muted">Course</p>
                  <p className="text-body-m font-medium">{cert.course_id.slice(0, 8)}…</p>
                </div>

                <div className="flex items-center gap-4 text-body-s text-muted">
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

                {cert.pdf_url && (
                  <div className="pt-4">
                    <button
                      onClick={() => handleDownload(cert)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-body-s text-white hover:bg-brand-hover transition-colors"
                    >
                      <Icon name="download" size={14} />
                      Download PDF
                    </button>
                  </div>
                )}

                {!cert.pdf_url && (
                  <div className="pt-4">
                    <Badge tone="neutral" className="w-full">PDF generation pending</Badge>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}