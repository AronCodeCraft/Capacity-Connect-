import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon } from '../../components/ui';
import { verifyCertificate, type PublicCertificateVerification } from '../../lib/certificates';
import { formatDateDisplay } from '../../lib/course';

export function VerifyCertificatePage() {
  const { certificateCode = '' } = useParams();
  const code = decodeURIComponent(certificateCode).trim();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<PublicCertificateVerification | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      setError(null);
      setResult(null);
      if (!code) {
        setLoading(false);
        return;
      }
      try {
        const data = await verifyCertificate(code);
        if (!cancelled) setResult(data);
      } catch (e) {
        console.error('[VerifyCertificatePage] verification failed', e);
        if (!cancelled) setError('We could not verify this certificate right now. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => { cancelled = true; };
  }, [code]);

  const verified = !!result;

  return (
    <div className="min-h-screen bg-canvas px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="text-center space-y-2">
          <img
            src="/brand/cc-banner.png"
            alt="Capacity Connect — Skills That Compound"
            className="h-12 w-auto max-h-14 object-contain mx-auto mb-4 opacity-90"
          />
          <h1 className="text-h2 text-ink">Certificate Verification</h1>
          <p className="text-body-m text-muted">Confirm the authenticity of a Capacity Connect training certificate.</p>
        </div>

        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="text-label-s text-muted">Certificate number</p>
              <p className="font-mono text-body-m text-ink break-all">{code || '—'}</p>
            </div>
            {!loading && (
              <Badge tone={verified ? 'success' : error ? 'danger' : 'neutral'}>
                {verified ? 'Verified' : error ? 'Verification error' : 'Not found'}
              </Badge>
            )}
          </div>

          {loading && <p className="text-body-m text-muted">Verifying certificate…</p>}

          {!loading && error && (
            <div className="rounded-lg border border-danger/20 bg-danger-soft p-4 text-body-s text-danger" role="alert">
              {error}
            </div>
          )}

          {!loading && !error && !verified && (
            <div className="rounded-lg border border-line bg-subtle p-4 space-y-1">
              <p className="text-label-m text-ink">No matching certificate found</p>
              <p className="text-body-s text-muted">Check the certificate number and try again. Only certificates issued by Capacity Connect can be verified here.</p>
            </div>
          )}

          {!loading && verified && result && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-success">
                <Icon name="check" size={18} />
                <p className="text-label-m">This certificate is authentic.</p>
              </div>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-label-s text-muted">Trainee</dt>
                  <dd className="text-body-m text-ink font-medium">{result.trainee_name}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Course</dt>
                  <dd className="text-body-m text-ink font-medium">{result.course_title}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Issued on</dt>
                  <dd className="text-body-m text-ink">{formatDateDisplay(result.issued_at)}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Cohort</dt>
                  <dd className="text-body-m text-ink">{result.cohort_name || '—'}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Template version</dt>
                  <dd className="text-body-m text-ink">{result.template_version}</dd>
                </div>
              </dl>
            </div>
          )}
        </Card>

        <div className="flex justify-center">
          <Link to="/auth/sign-in">
            <Button variant="secondary">Go to sign in</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
