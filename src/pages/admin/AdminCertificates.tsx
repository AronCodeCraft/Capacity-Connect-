import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, Icon, Modal, Textarea } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { formatDateDisplay } from '../../lib/course';
import {
  getIssuedCertificates,
  setIssuedCertificateStatus,
  type IssuedCertificate,
} from '../../lib/certificates';
import { downloadCertificatePdf, previewCertificatePdf } from '../../lib/certificatePdf';

/** Neutralise spreadsheet formula injection and quote a CSV field. */
export function csvSafeCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const formulaLike = /^[\s\u0000-\u001f]*[=+\-@]/.test(raw);
  const startsWithControl = /^[\t\r]/.test(raw);
  const safe = formulaLike || startsWithControl ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatIssuedDate(value: string): string {
  return formatDateDisplay(value) ?? '—';
}

function formatIssuedDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminCertificates() {
  const [certificates, setCertificates] = useState<IssuedCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'revoked'>('all');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<IssuedCertificate | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  async function loadCertificates() {
    setLoading(true);
    setError(null);
    try {
      const data = await getIssuedCertificates();
      setCertificates(data);
    } catch (e) {
      console.error('[AdminCertificates] load failed', e);
      setError(e instanceof Error ? e.message : 'Failed to load issued certificates.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCertificates();
  }, []);

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const cert of certificates) {
      const date = new Date(cert.issued_at);
      if (!Number.isNaN(date.getTime())) set.add(String(date.getFullYear()));
    }
    return [...set].sort((a, b) => Number(b) - Number(a));
  }, [certificates]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return certificates.filter((cert) => {
      if (statusFilter !== 'all' && cert.status !== statusFilter) return false;
      if (yearFilter !== 'all') {
        const year = new Date(cert.issued_at).getFullYear();
        if (String(year) !== yearFilter) return false;
      }
      if (!term) return true;
      return (
        cert.certificate_code.toLowerCase().includes(term) ||
        cert.trainee_name.toLowerCase().includes(term) ||
        cert.course_title.toLowerCase().includes(term)
      );
    });
  }, [certificates, search, statusFilter, yearFilter]);

  const validCount = certificates.filter((cert) => cert.status === 'valid').length;
  const revokedCount = certificates.filter((cert) => cert.status === 'revoked').length;

  async function copyVerifyLink(code: string) {
    const url = `${window.location.origin}/verify/${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Verification link for ${code} copied.`);
    } catch {
      window.prompt('Copy verification link', url);
    }
  }

  async function handlePreview(cert: IssuedCertificate) {
    setActionBusyId(cert.id);
    setNotice(null);
    try {
      await previewCertificatePdf(cert);
    } catch (e) {
      console.error('[AdminCertificates] preview failed', e);
      setNotice('Could not generate the certificate PDF. Please try again.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDownload(cert: IssuedCertificate) {
    setActionBusyId(cert.id);
    setNotice(null);
    try {
      await downloadCertificatePdf(cert);
    } catch (e) {
      console.error('[AdminCertificates] download failed', e);
      setNotice('Could not generate the certificate PDF. Please try again.');
    } finally {
      setActionBusyId(null);
    }
  }

  function openRevokeModal(cert: IssuedCertificate) {
    setRevokeTarget(cert);
    setRevokeReason('');
    setRevokeError(null);
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    if (!revokeReason.trim()) {
      setRevokeError('Please provide a reason for revoking this certificate.');
      return;
    }

    setRevoking(true);
    setRevokeError(null);
    try {
      const updated = await setIssuedCertificateStatus(
        revokeTarget.id,
        'revoked',
        revokeReason.trim(),
      );
      setCertificates((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
      setNotice(`${updated.certificate_code} has been revoked.`);
      setRevokeTarget(null);
    } catch (e) {
      setRevokeError(e instanceof Error ? e.message : 'Failed to revoke certificate.');
    } finally {
      setRevoking(false);
    }
  }

  async function handleReinstate(cert: IssuedCertificate) {
    setActionBusyId(cert.id);
    setNotice(null);
    try {
      const updated = await setIssuedCertificateStatus(cert.id, 'valid', null);
      setCertificates((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
      setNotice(`${updated.certificate_code} has been reinstated.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Failed to reinstate certificate.');
    } finally {
      setActionBusyId(null);
    }
  }

  function exportCsv() {
    const headers = [
      'Certificate ID',
      'Trainee Name',
      'Course Title',
      'Issued Date',
      'Status',
      'Program Director',
      'Lead Trainer',
      'Revoked At',
      'Revoked Reason',
    ];
    const rows = filtered.map((cert) => [
      cert.certificate_code,
      cert.trainee_name,
      cert.course_title,
      cert.issued_at,
      cert.status,
      cert.program_director,
      cert.lead_trainer,
      cert.revoked_at ?? '',
      cert.revoked_reason ?? '',
    ]);
    const csv = [
      headers.map(csvSafeCell).join(','),
      ...rows.map((row) => row.map(csvSafeCell).join(',')),
    ].join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `capacity-connect-certificate-registry-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Certificates"
        mobileTitle="Certificates"
        description="Registry of every certificate issued by Capacity Connect."
        mobileDescription="Issued certificate registry"
        actions={
          <Button
            variant="secondary"
            leftIcon={<Icon name="download" size={16} />}
            onClick={exportCsv}
            disabled={filtered.length === 0}
          >
            Export Registry CSV
          </Button>
        }
      />

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-subtle px-4 py-3 text-body-s text-ink" role="status">
          <span>{notice}</span>
          <button
            type="button"
            className="text-muted hover:text-ink"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-danger/20 bg-danger-soft px-4 py-3 text-body-s text-danger" role="alert">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={() => void loadCertificates()}>
            Retry
          </Button>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        <Card className="p-4">
          <p className="text-caption text-muted">Total issued</p>
          <p className="mt-1 text-h2 text-ink">{certificates.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-caption text-muted">Valid</p>
          <p className="mt-1 text-h2 text-success">{validCount}</p>
        </Card>
        <Card className="col-span-2 p-4 lg:col-span-1">
          <p className="text-caption text-muted">Revoked</p>
          <p className="mt-1 text-h2 text-danger">{revokedCount}</p>
        </Card>
      </section>

      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-label-s text-muted">Search</span>
            <div className="relative">
              <Icon
                name="search"
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by certificate ID, trainee name or course"
                className="h-10 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-body-m text-ink placeholder:text-muted focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5 lg:w-40">
            <span className="text-label-s text-muted">Year</span>
            <select
              value={yearFilter}
              onChange={(event) => setYearFilter(event.target.value)}
              className="h-10 rounded-md border border-line bg-surface px-3 text-body-m text-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              <option value="all">All years</option>
              {years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 lg:w-40">
            <span className="text-label-s text-muted">Status</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'all' | 'valid' | 'revoked')}
              className="h-10 rounded-md border border-line bg-surface px-3 text-body-m text-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              <option value="all">All statuses</option>
              <option value="valid">Valid</option>
              <option value="revoked">Revoked</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 lg:hidden">
          <p className="text-caption text-muted">
            Showing {filtered.length} of {certificates.length}
          </p>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Icon name="download" size={14} />}
            onClick={exportCsv}
            disabled={filtered.length === 0}
          >
            Export CSV
          </Button>
        </div>
      </Card>

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading issued certificates…</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center">
          <Icon name="award" size={28} className="text-muted" />
          <p className="text-label-m text-ink">
            {certificates.length === 0 ? 'No certificates issued yet' : 'No certificates match these filters'}
          </p>
          <p className="text-body-s text-muted">
            {certificates.length === 0
              ? 'Certificates appear here automatically once trainees complete their courses.'
              : 'Try clearing the search or changing the year/status filter.'}
          </p>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[960px] text-left">
              <thead>
                <tr className="border-b border-line bg-subtle text-eyebrow uppercase text-muted">
                  <th className="px-4 py-3 font-normal">Certificate ID</th>
                  <th className="px-4 py-3 font-normal">Trainee</th>
                  <th className="px-4 py-3 font-normal">Course</th>
                  <th className="px-4 py-3 font-normal">Issued</th>
                  <th className="px-4 py-3 font-normal">Status</th>
                  <th className="px-4 py-3 text-right font-normal">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((cert) => {
                  const revoked = cert.status === 'revoked';
                  const busy = actionBusyId === cert.id;
                  return (
                    <tr key={cert.id} className="border-b border-line last:border-b-0 align-top">
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-body-s font-semibold text-ink">
                          {cert.certificate_code}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-label-s text-ink">{cert.trainee_name}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="max-w-[240px] text-body-s text-ink">{cert.course_title}</p>
                      </td>
                      <td className="px-4 py-3.5 text-body-s text-muted">
                        {formatIssuedDate(cert.issued_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={revoked ? 'danger' : 'success'}>
                          {revoked ? 'Revoked' : 'Valid'}
                        </Badge>
                        {revoked && (
                          <div className="mt-1.5 max-w-[200px] text-caption text-muted">
                            <p>{formatIssuedDateTime(cert.revoked_at)}</p>
                            {cert.revoked_reason && (
                              <p className="mt-0.5 break-words text-danger">{cert.revoked_reason}</p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Icon name="eye" size={14} />}
                            onClick={() => void handlePreview(cert)}
                            disabled={busy}
                          >
                            Preview
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Icon name="download" size={14} />}
                            onClick={() => void handleDownload(cert)}
                            disabled={busy}
                          >
                            Download
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Icon name="link" size={14} />}
                            onClick={() => void copyVerifyLink(cert.certificate_code)}
                          >
                            Copy Link
                          </Button>
                          {revoked ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              leftIcon={<Icon name="rotateCcw" size={14} />}
                              onClick={() => void handleReinstate(cert)}
                              disabled={busy}
                            >
                              Reinstate
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="danger"
                              leftIcon={<Icon name="x" size={14} />}
                              onClick={() => openRevokeModal(cert)}
                              disabled={busy}
                            >
                              Revoke
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col divide-y divide-line lg:hidden">
            {filtered.map((cert) => {
              const revoked = cert.status === 'revoked';
              const busy = actionBusyId === cert.id;
              return (
                <div key={cert.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-body-s font-semibold text-ink">
                        {cert.certificate_code}
                      </p>
                      <p className="mt-1 text-label-s text-ink">{cert.trainee_name}</p>
                      <p className="text-body-s text-muted">{cert.course_title}</p>
                    </div>
                    <Badge tone={revoked ? 'danger' : 'success'}>
                      {revoked ? 'Revoked' : 'Valid'}
                    </Badge>
                  </div>
                  <p className="text-caption text-muted">
                    Issued {formatIssuedDate(cert.issued_at)}
                  </p>
                  {revoked && (
                    <p className="text-caption text-danger">
                      Revoked {formatIssuedDateTime(cert.revoked_at)}
                      {cert.revoked_reason ? ` — ${cert.revoked_reason}` : ''}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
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
                      variant="secondary"
                      leftIcon={<Icon name="download" size={14} />}
                      onClick={() => void handleDownload(cert)}
                      disabled={busy}
                    >
                      Download
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Icon name="link" size={14} />}
                      onClick={() => void copyVerifyLink(cert.certificate_code)}
                    >
                      Copy Link
                    </Button>
                    {revoked ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Icon name="rotateCcw" size={14} />}
                        onClick={() => void handleReinstate(cert)}
                        disabled={busy}
                      >
                        Reinstate
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="danger"
                        leftIcon={<Icon name="x" size={14} />}
                        onClick={() => openRevokeModal(cert)}
                        disabled={busy}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => {
          if (!revoking) {
            setRevokeTarget(null);
            setRevokeError(null);
          }
        }}
        title="Revoke certificate"
        size="md"
      >
        {revokeTarget && (
          <div className="space-y-4">
            <p className="text-body-s text-muted">
              Revoke{' '}
              <span className="font-mono font-semibold text-ink">
                {revokeTarget.certificate_code}
              </span>{' '}
              issued to <span className="font-medium text-ink">{revokeTarget.trainee_name}</span>{' '}
              for <span className="font-medium text-ink">{revokeTarget.course_title}</span>?
              Public verification will immediately show this certificate as revoked.
            </p>
            <Textarea
              label="Revocation reason"
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
              rows={3}
              placeholder="Explain why this certificate is being revoked"
              disabled={revoking}
            />
            {revokeError && (
              <p className="text-body-s text-danger" role="alert">{revokeError}</p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setRevokeTarget(null);
                  setRevokeError(null);
                }}
                disabled={revoking}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => void confirmRevoke()}
                disabled={revoking || !revokeReason.trim()}
              >
                {revoking ? 'Revoking…' : 'Revoke Certificate'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
