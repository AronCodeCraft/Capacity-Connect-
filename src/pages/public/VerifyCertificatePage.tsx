import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon } from '../../components/ui';
import {
  verifyIssuedCertificate,
  type IssuedCertificateVerification,
} from '../../lib/certificates';

function formatLongDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function ShieldCheckIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function VerifyCertificatePage() {
  const { certificateCode } = useParams();
  const navigate = useNavigate();
  const code = decodeURIComponent(certificateCode ?? '').trim().toUpperCase();

  const [loading, setLoading] = useState(Boolean(code));
  const [result, setResult] = useState<IssuedCertificateVerification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lookup, setLookup] = useState(code);
  const [lookupError, setLookupError] = useState<string | null>(null);

  useEffect(() => {
    setLookup(code);
    setLookupError(null);
  }, [code]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setError(null);
      setResult(null);

      if (!code) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const data = await verifyIssuedCertificate(code);
        if (!cancelled) setResult(data);
      } catch (e) {
        console.error('[VerifyCertificatePage] verification failed', e);
        if (!cancelled) {
          setError('We could not verify this certificate right now. Please try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [code]);

  function handleLookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = lookup.trim().toUpperCase();
    if (!normalized) {
      setLookupError('Enter a certificate ID to verify.');
      return;
    }
    setLookupError(null);
    navigate(`/verify/${encodeURIComponent(normalized)}`);
  }

  const lookupForm = (
    <form onSubmit={handleLookupSubmit} className="space-y-3">
      <label htmlFor="certificate-lookup" className="block text-label-s text-muted">
        Certificate ID
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="certificate-lookup"
          type="text"
          value={lookup}
          onChange={(event) => setLookup(event.target.value)}
          placeholder="e.g. CC2026AA001"
          autoComplete="off"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-md border border-line bg-surface px-3 font-mono text-body-m text-ink placeholder:font-sans placeholder:text-muted focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        />
        <Button type="submit">Verify Certificate</Button>
      </div>
      {lookupError && <p className="text-body-s text-danger" role="alert">{lookupError}</p>}
    </form>
  );

  const isValid = Boolean(result && result.is_valid && result.status === 'valid');
  const isRevoked = Boolean(result && (result.status === 'revoked' || !result.is_valid));

  return (
    <div className="min-h-screen bg-canvas px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-2 text-center">
          <img
            src="/brand/cc-banner.png"
            alt="Capacity Connect — Skills That Compound"
            className="h-12 w-auto mx-auto"
          />
          <h1 className="text-h2 text-ink">Certificate Verification</h1>
          <p className="text-body-m text-muted">
            Confirm the authenticity of a Capacity Connect certificate of completion.
          </p>
        </div>

        <Card className="space-y-5 p-6">
          {!code && (
            <div className="space-y-4">
              <div>
                <h2 className="text-h4 text-ink">Verify a certificate</h2>
                <p className="mt-1 text-body-s text-muted">
                  Enter the certificate ID printed on the certificate or scan its QR code.
                </p>
              </div>
              {lookupForm}
            </div>
          )}

          {code && loading && (
            <div className="flex items-center gap-3 py-4">
              <span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden="true" />
              <p className="text-body-m text-muted">Verifying certificate {code}…</p>
            </div>
          )}

          {code && !loading && result && isValid && (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-success/20 bg-success-soft px-4 py-5 text-center">
                <ShieldCheckIcon className="size-12 text-success" />
                <p className="text-h4 text-success">Certificate Verified</p>
                <p className="text-body-s text-success">
                  This certificate was issued by Capacity Connect.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-label-s text-muted">Certificate ID</p>
                  <p className="break-all font-mono text-body-m font-semibold text-ink">
                    {result.certificate_code}
                  </p>
                </div>
                <Badge tone="success">Valid</Badge>
              </div>

              <dl className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                <div>
                  <dt className="text-label-s text-muted">Trainee Name</dt>
                  <dd className="mt-0.5 text-body-m font-medium text-ink">{result.trainee_name}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Course Title</dt>
                  <dd className="mt-0.5 text-body-m font-medium text-ink">{result.course_title}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Program Director</dt>
                  <dd className="mt-0.5 text-body-m text-ink">{result.program_director}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Lead Trainer</dt>
                  <dd className="mt-0.5 text-body-m text-ink">{result.lead_trainer}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Date Issued</dt>
                  <dd className="mt-0.5 text-body-m text-ink">{formatLongDate(result.issued_at)}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Status</dt>
                  <dd className="mt-0.5 text-body-m font-medium text-success">Valid</dd>
                </div>
              </dl>

              <p className="border-t border-line pt-4 text-center text-caption text-muted">
                Issued by Capacity Connect
              </p>
            </div>
          )}

          {code && !loading && result && isRevoked && (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-danger/20 bg-danger-soft px-4 py-5 text-center">
                <Icon name="alert" size={42} className="text-danger" />
                <p className="text-h4 text-danger">Certificate Revoked</p>
                <p className="text-body-s text-danger">
                  This certificate is no longer valid and should not be accepted.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-label-s text-muted">Certificate ID</p>
                  <p className="break-all font-mono text-body-m font-semibold text-ink">
                    {result.certificate_code}
                  </p>
                </div>
                <Badge tone="danger">Revoked</Badge>
              </div>

              <dl className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                <div>
                  <dt className="text-label-s text-muted">Trainee Name</dt>
                  <dd className="mt-0.5 text-body-m font-medium text-ink">{result.trainee_name}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Course Title</dt>
                  <dd className="mt-0.5 text-body-m font-medium text-ink">{result.course_title}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Date Issued</dt>
                  <dd className="mt-0.5 text-body-m text-ink">{formatLongDate(result.issued_at)}</dd>
                </div>
                <div>
                  <dt className="text-label-s text-muted">Date Revoked</dt>
                  <dd className="mt-0.5 text-body-m text-ink">{formatLongDate(result.revoked_at)}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-label-s text-muted">Revocation Reason</dt>
                  <dd className="mt-0.5 text-body-m text-ink">
                    {result.revoked_reason || 'No reason provided.'}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {code && !loading && !error && !result && (
            <div className="space-y-5">
              <div className="rounded-lg border border-line bg-subtle p-4">
                <p className="text-label-m text-ink">No matching certificate found</p>
                <p className="mt-1 text-body-s text-muted">
                  We could not find a certificate with ID{' '}
                  <span className="font-mono text-ink">{code}</span>. Check the ID and try again.
                </p>
              </div>
              <div className="border-t border-line pt-4">{lookupForm}</div>
            </div>
          )}

          {code && !loading && error && (
            <div className="space-y-5">
              <div className="rounded-lg border border-danger/20 bg-danger-soft p-4 text-body-s text-danger" role="alert">
                {error}
              </div>
              <div className="border-t border-line pt-4">{lookupForm}</div>
            </div>
          )}
        </Card>

        <p className="text-center text-caption text-muted">
          Capacity Connect certificates can be verified publicly without signing in.
        </p>

        <div className="flex justify-center">
          <Link to="/auth/sign-in">
            <Button variant="secondary">Go to sign in</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
