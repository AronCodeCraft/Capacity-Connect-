import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { formatDateDisplay } from '../../lib/course';
import { getIssuedCertificates, type IssuedCertificate } from '../../lib/certificates';
import { downloadCertificatePdf, previewCertificatePdf } from '../../lib/certificatePdf';
import { supabase } from '../../lib/supabase';

export function TraineeCertificates() {
  const [certificates, setCertificates] = useState<IssuedCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadCertificates() {
      setLoading(true);
      setNotice(null);
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (!authData.user) {
          if (!cancelled) setLoading(false);
          return;
        }
        const data = await getIssuedCertificates(authData.user.id);
        if (!cancelled) setCertificates(data);
      } catch (error) {
        console.error('[TraineeCertificates] load failed', error);
        if (!cancelled) setNotice('Could not load certificates right now.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadCertificates();
    return () => {
      cancelled = true;
    };
  }, []);

  async function copyVerifyLink(code: string) {
    const url = `${window.location.origin}/verify/${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Verification link copied.');
    } catch {
      window.prompt('Copy verification link', url);
    }
  }

  async function handlePreview(cert: IssuedCertificate) {
    setBusyId(cert.id);
    setNotice(null);
    try {
      await previewCertificatePdf(cert);
    } catch (error) {
      console.error('[TraineeCertificates] preview failed', error);
      setNotice('Could not generate the certificate PDF. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownload(cert: IssuedCertificate) {
    setBusyId(cert.id);
    setNotice(null);
    try {
      await downloadCertificatePdf(cert);
    } catch (error) {
      console.error('[TraineeCertificates] download failed', error);
      setNotice('Could not generate the certificate PDF. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <p className="text-body-m text-muted">Loading certificates…</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="My Certificates"
        mobileTitle="Certificates"
        description="Certificates you have earned by completing courses."
        mobileDescription="Your earned certificates"
      />

      {notice && (
        <div className="rounded-lg border border-line bg-subtle px-4 py-3 text-body-s text-ink" role="status">
          {notice}
        </div>
      )}

      {certificates.length === 0 ? (
        <Card className="p-6 text-center">
          <Icon name="award" size={32} className="mx-auto mb-3 text-muted" />
          <p className="text-label-m text-ink">No certificates yet</p>
          <p className="mt-1 text-body-s text-muted">
            Complete all course requirements to earn your certificate.
          </p>
          <Link to="/trainee/courses" className="mt-4 inline-flex">
            <Button variant="secondary">Go to my courses</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {certificates.map((cert) => {
            const isRevoked = cert.status === 'revoked';
            const busy = busyId === cert.id;
            return (
              <Card key={cert.id} className="relative p-6">
                <div className="absolute right-4 top-4">
                  <Badge tone={isRevoked ? 'danger' : 'success'}>
                    {isRevoked ? 'Revoked' : 'Valid'}
                  </Badge>
                </div>

                <div className="space-y-3">
                  <img
                    src="/brand/cc-banner.png"
                    alt="Capacity Connect"
                    className="h-7 w-auto object-contain"
                  />

                  <div className="flex items-start justify-between gap-3 pr-16">
                    <div className="min-w-0">
                      <p className="text-h5 font-semibold text-ink">Certificate of Completion</p>
                      <p className="mt-1 break-all font-mono text-body-s text-muted">
                        {cert.certificate_code}
                      </p>
                    </div>
                    <Icon name="award" size={24} className="shrink-0 text-brand" />
                  </div>

                  <div className="border-t border-line pt-4">
                    <p className="text-label-s text-muted">Course Title</p>
                    <p className="mt-0.5 text-body-m font-medium text-ink">{cert.course_title}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-body-s text-muted">
                    <div className="flex items-center gap-1.5">
                      <Icon name="calendar" size={13} />
                      <span>Issued {formatDateDisplay(cert.issued_at) ?? '—'}</span>
                    </div>
                  </div>

                  {isRevoked && (
                    <p className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-caption text-danger">
                      This certificate was revoked
                      {cert.revoked_reason ? `: ${cert.revoked_reason}` : '.'}
                    </p>
                  )}

                  <p className="text-caption text-muted">
                    Recipient: <span className="text-ink">{cert.trainee_name}</span>
                  </p>

                  <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Icon name="eye" size={14} />}
                      onClick={() => void handlePreview(cert)}
                      disabled={busy}
                    >
                      Preview
                    </Button>
                    <Button
                      size="sm"
                      leftIcon={<Icon name="download" size={14} />}
                      onClick={() => void handleDownload(cert)}
                      disabled={busy}
                    >
                      Download PDF
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Icon name="link" size={14} />}
                      onClick={() => void copyVerifyLink(cert.certificate_code)}
                    >
                      Copy Verify Link
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
