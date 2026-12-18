import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Icon } from '../ui';
import { getCertificateTemplate } from '../../lib/certificates';
import { formatDateDisplay } from '../../lib/course';
import type { Certificate } from '../../lib/course';

export type PrintableCertificate = Certificate & {
  course_title?: string;
};

type CertificateTemplate = {
  org_name: string;
  logo_url: string | null;
  signature_name: string;
  signature_title: string;
  footer_text: string;
};

const DEFAULT_TEMPLATE: CertificateTemplate = {
  org_name: 'Capacity Connect',
  logo_url: null,
  signature_name: 'Training Director',
  signature_title: 'Capacity Connect',
  footer_text: 'This certificate verifies successful completion of the course.',
};

function normalizeTemplate(raw: Record<string, unknown>): CertificateTemplate {
  const read = (key: keyof CertificateTemplate, fallback: string) => {
    const value = raw[key];
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
  };
  return {
    org_name: read('org_name', DEFAULT_TEMPLATE.org_name),
    logo_url:
      typeof raw.logo_url === 'string' && raw.logo_url.trim()
        ? raw.logo_url.trim()
        : null,
    signature_name: read('signature_name', DEFAULT_TEMPLATE.signature_name),
    signature_title: read('signature_title', DEFAULT_TEMPLATE.signature_title),
    footer_text: read('footer_text', DEFAULT_TEMPLATE.footer_text),
  };
}

export type CertificatePrintModalProps = {
  open: boolean;
  onClose: () => void;
  certificate: PrintableCertificate | null;
  traineeName: string;
};

/**
 * Print-ready certificate sheet. Used as the PDF fallback when a certificate
 * has no stored `pdf_url`, and available as a preview before printing.
 */
export function CertificatePrintModal({
  open,
  onClose,
  certificate,
  traineeName,
}: CertificatePrintModalProps) {
  const [template, setTemplate] = useState<CertificateTemplate>(DEFAULT_TEMPLATE);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void getCertificateTemplate()
      .then((raw) => {
        if (!cancelled) setTemplate(normalizeTemplate(raw));
      })
      .catch((error) => {
        console.error('[CertificatePrintModal] Could not load certificate template', error);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open || !certificate) return null;

  const courseTitle = certificate.course_title || 'Course';
  const verifyUrl = `${window.location.origin}/verify/${encodeURIComponent(certificate.certificate_number)}`;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink-900/60 p-4 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="certificate-print-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-4xl overflow-hidden rounded-xl bg-surface shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="certificate-print-title" className="text-h3 text-ink">
              Certificate Preview
            </h2>
            <p className="mt-0.5 text-caption text-muted">
              Review, print, or save this certificate as a PDF.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close certificate preview"
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <div className="max-h-[calc(100dvh-13rem)] overflow-y-auto bg-canvas p-4 sm:p-6">
          <div
            id="certificate-print-sheet"
            className="relative mx-auto flex w-full max-w-3xl flex-col justify-between gap-5 overflow-hidden rounded-xl border-[6px] border-brand bg-white px-5 py-5 text-ink shadow-sm sm:aspect-[297/210] sm:gap-0 sm:px-10 sm:py-8 print:aspect-auto print:h-full print:max-w-none print:rounded-none print:border-[4px] print:px-12 print:py-10 print:shadow-none"
          >
            <div className="flex items-start justify-between gap-4">
              <img
                src="/brand/cc-banner.png"
                alt={`${template.org_name} — Skills That Compound`}
                className="h-9 w-auto max-w-[230px] object-contain sm:h-11 sm:max-w-[280px]"
              />
              <span className="hidden text-right text-[10px] font-semibold tracking-[0.16em] text-muted uppercase sm:block">
                Verified credential
              </span>
            </div>

            <div className="flex flex-col items-center gap-1.5 text-center">
              <p className="text-eyebrow tracking-[0.22em] text-accent uppercase">
                Certificate of Completion
              </p>
              <p className="text-caption text-muted">This is to certify that</p>
              <p className="text-[24px] leading-tight font-bold tracking-[-0.2px] text-ink sm:text-[34px]">
                {traineeName}
              </p>
              <p className="text-caption text-muted">has successfully completed</p>
              <p className="max-w-2xl text-h3 font-semibold text-brand sm:text-h2">
                {courseTitle}
              </p>
              <p className="text-caption text-muted">
                Issued {formatDateDisplay(certificate.issued_at)}
              </p>
            </div>

            <div className="flex items-end justify-between gap-5">
              <div className="min-w-0 flex-1">
                <div className="mb-2 h-px w-44 max-w-full bg-ink/30" />
                <p className="text-label-m text-ink">{template.signature_name}</p>
                <p className="text-caption text-muted">{template.signature_title}</p>
                <div className="mt-2 font-mono text-[10px] leading-4 text-faint">
                  <span className="block">Certificate no.</span>
                  <span className="block break-all">
                    {certificate.certificate_number}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center gap-1.5">
                <div className="rounded-md border border-line bg-white p-1.5">
                  <QRCodeSVG
                    value={verifyUrl}
                    size={84}
                    level="M"
                    marginSize={1}
                    fgColor="#54101c"
                    bgColor="#ffffff"
                    title={`Verify certificate ${certificate.certificate_number}`}
                  />
                </div>
                <p className="text-[9px] font-semibold tracking-[0.12em] text-muted uppercase">
                  Scan to verify
                </p>
              </div>
            </div>

            <p className="text-center text-[11px] leading-4 text-muted">
              {template.footer_text}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-md border border-line bg-surface px-4 text-label-m text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-label-m text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Icon name="download" size={16} />
            Print / Save as PDF
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
