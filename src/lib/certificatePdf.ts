import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as QRCode from 'qrcode';
import type { PDFFont } from 'pdf-lib';
import type { IssuedCertificate } from './certificates';

export type CertificatePdfInput = Pick<
  IssuedCertificate,
  | 'certificate_code'
  | 'trainee_name'
  | 'course_title'
  | 'issued_at'
  | 'program_director'
  | 'lead_trainer'
>;

const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const TEMPLATE_WIDTH = 2000;
const TEMPLATE_HEIGHT = 1414;

const BURGUNDY = rgb(84 / 255, 16 / 255, 28 / 255); // #54101C
const COURSE_TEXT = rgb(52 / 255, 25 / 255, 30 / 255); // #34191E

const pxToPtX = (value: number) => (value / TEMPLATE_WIDTH) * PAGE_WIDTH;
const pxToPtY = (valueFromTop: number) =>
  PAGE_HEIGHT - (valueFromTop / TEMPLATE_HEIGHT) * PAGE_HEIGHT;
const pxToPtSize = (value: number) => (value / TEMPLATE_HEIGHT) * PAGE_HEIGHT;

type TemplateAsset = {
  bytes: ArrayBuffer;
  background: { r: number; g: number; b: number };
};

let templateAssetPromise: Promise<TemplateAsset> | null = null;

async function sampleIvoryBackground(bytes: ArrayBuffer): Promise<{ r: number; g: number; b: number }> {
  const fallback = { r: 250, g: 245, b: 232 };
  if (typeof document === 'undefined') return fallback;

  const blob = new Blob([bytes], { type: 'image/png' });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0);
        // Pixel (120, 120) sits in the plain ivory field inside the border.
        const data = ctx.getImageData(120, 120, 1, 1).data;
        resolve({ r: data[0], g: data[1], b: data[2] });
      } catch {
        resolve(fallback);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(fallback);
    };
    img.src = url;
  });
}

async function loadTemplateAsset(): Promise<TemplateAsset> {
  if (!templateAssetPromise) {
    templateAssetPromise = (async () => {
      const response = await fetch('/brand/certificate-template.png');
      if (!response.ok) {
        throw new Error('Could not load the certificate template.');
      }
      const bytes = await response.arrayBuffer();
      const background = await sampleIvoryBackground(bytes);
      return { bytes, background };
    })().catch((error) => {
      // Allow a later retry if the first network request failed.
      templateAssetPromise = null;
      throw error;
    });
  }
  return templateAssetPromise;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function paintRect(
  page: ReturnType<PDFDocument['addPage']>,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: { r: number; g: number; b: number },
) {
  page.drawRectangle({
    x: pxToPtX(x1),
    y: pxToPtY(y2),
    width: pxToPtX(x2 - x1),
    height: pxToPtY(y1) - pxToPtY(y2),
    color: rgb(color.r / 255, color.g / 255, color.b / 255),
  });
}

function fitSingleLine(
  text: string,
  font: PDFFont,
  maxWidth: number,
  startSize: number,
  minSize: number,
): { size: number; text: string } {
  let size = startSize;
  while (size > minSize && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5;
  }
  return { size: Math.max(size, minSize), text };
}

function wrapWords(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function fitCourseTitle(
  text: string,
  font: PDFFont,
  maxWidth: number,
  maxHeight: number,
  startSize: number,
  minSize: number,
): { size: number; lines: string[] } {
  const totalHeight = (lines: string[], size: number) =>
    lines.length <= 1 ? size : size * 1.15 + size;

  for (let size = startSize; size >= minSize; size -= 0.5) {
    const single = text.trim();
    if (font.widthOfTextAtSize(single, size) <= maxWidth) {
      return { size, lines: [single] };
    }

    const wrapped = wrapWords(single, font, size, maxWidth);
    if (
      wrapped.length <= 2 &&
      wrapped.every((line) => font.widthOfTextAtSize(line, size) <= maxWidth) &&
      totalHeight(wrapped, size) <= maxHeight
    ) {
      return { size, lines: wrapped };
    }
  }

  // Last resort: shrink one line to fit the available width.
  const fitted = fitSingleLine(text.trim(), font, maxWidth, minSize, 7);
  return { size: fitted.size, lines: [fitted.text] };
}

function formatCertificateDate(issuedAt: string): string {
  const date = new Date(issuedAt);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function getVerificationUrl(certificateCode: string): string {
  return `${window.location.origin}/verify/${encodeURIComponent(certificateCode)}`;
}

export async function generateCertificatePdfBytes(
  cert: CertificatePdfInput,
): Promise<Uint8Array> {
  const template = await loadTemplateAsset();
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

  const templateImage = await pdfDoc.embedPng(template.bytes);
  page.drawImage(templateImage, {
    x: 0,
    y: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
  });

  // Paint over the template's baked placeholder lines only. The gold divider
  // sits at y≈758px, and the "for successful completion of" label at y≈790px.
  paintRect(page, 220, 604, 1780, 748, template.background);
  paintRect(page, 250, 806, 1750, 904, template.background);

  const boldItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic);
  const bold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const courierBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const traineeName = cert.trainee_name?.trim() || 'Trainee';
  const courseTitle = cert.course_title?.trim() || 'Course';

  // Trainee name, centred around ~48.5% down the page.
  const nameMaxWidth = pxToPtX(1480);
  const nameFit = fitSingleLine(
    traineeName,
    boldItalic,
    nameMaxWidth,
    pxToPtSize(82),
    16,
  );
  const nameCenterY = pxToPtY(686);
  const nameWidth = boldItalic.widthOfTextAtSize(nameFit.text, nameFit.size);
  page.drawText(nameFit.text, {
    x: PAGE_WIDTH / 2 - nameWidth / 2,
    y: nameCenterY - nameFit.size * 0.33,
    size: nameFit.size,
    font: boldItalic,
    color: BURGUNDY,
  });

  // Course title, centred around ~60% down the page (57%–63% band).
  const courseMaxWidth = pxToPtX(1480);
  const courseMaxHeight = pxToPtY(806) - pxToPtY(904);
  const courseFit = fitCourseTitle(
    courseTitle,
    bold,
    courseMaxWidth,
    courseMaxHeight,
    pxToPtSize(52),
    11,
  );
  const courseCenterY = pxToPtY(855);
  const lineHeight = courseFit.size * 1.15;
  const blockHeight =
    courseFit.lines.length <= 1
      ? courseFit.size
      : lineHeight * (courseFit.lines.length - 1) + courseFit.size;
  const firstBaseline =
    courseCenterY + blockHeight / 2 - courseFit.size * 0.82;
  courseFit.lines.forEach((line, index) => {
    const width = bold.widthOfTextAtSize(line, courseFit.size);
    page.drawText(line, {
      x: PAGE_WIDTH / 2 - width / 2,
      y: firstBaseline - index * lineHeight,
      size: courseFit.size,
      font: bold,
      color: COURSE_TEXT,
    });
  });

  // Signature-style names above their respective signature lines.
  const signatureY = pxToPtY(1024) + 9;
  const signatureFontSize = 18;
  const director = cert.program_director?.trim() || 'Abhishek Bachan';
  const trainer = cert.lead_trainer?.trim() || 'Priya Nair';
  const directorWidth = boldItalic.widthOfTextAtSize(director, signatureFontSize);
  const trainerWidth = boldItalic.widthOfTextAtSize(trainer, signatureFontSize);
  page.drawText(director, {
    x: pxToPtX(470) - directorWidth / 2,
    y: signatureY,
    size: signatureFontSize,
    font: boldItalic,
    color: BURGUNDY,
  });
  page.drawText(trainer, {
    x: pxToPtX(1530) - trainerWidth / 2,
    y: signatureY,
    size: signatureFontSize,
    font: boldItalic,
    color: BURGUNDY,
  });

  // Date issued, above the template's "DATE ISSUED:" label.
  const dateText = formatCertificateDate(cert.issued_at);
  const dateSize = 15;
  const dateWidth = boldItalic.widthOfTextAtSize(dateText, dateSize);
  page.drawText(dateText, {
    x: pxToPtX(400) - dateWidth / 2,
    y: pxToPtY(1218),
    size: dateSize,
    font: boldItalic,
    color: BURGUNDY,
  });

  // Certificate ID, above the template's "CERTIFICATE ID:" label.
  const codeText = cert.certificate_code;
  const codeSize = 16.5;
  const codeWidth = courierBold.widthOfTextAtSize(codeText, codeSize);
  page.drawText(codeText, {
    x: pxToPtX(1000) - codeWidth / 2,
    y: pxToPtY(1218),
    size: codeSize,
    font: courierBold,
    color: BURGUNDY,
  });

  // Verification QR centered inside the bottom-right "Scan to Verify" square.
  const verifyUrl = getVerificationUrl(codeText);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 300,
    color: {
      dark: '#54101C',
      light: '#FFFFFF',
    },
  });
  const qrImage = await pdfDoc.embedPng(dataUrlToBytes(qrDataUrl));
  const qrSize = pxToPtX(150);
  const qrCenterX = pxToPtX(1665);
  const qrCenterY = pxToPtY(1205);
  page.drawImage(qrImage, {
    x: qrCenterX - qrSize / 2,
    y: qrCenterY - qrSize / 2,
    width: qrSize,
    height: qrSize,
  });

  return pdfDoc.save();
}

export async function buildCertificatePdfBlob(
  cert: CertificatePdfInput,
): Promise<Blob> {
  const bytes = await generateCertificatePdfBytes(cert);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: 'application/pdf' });
}

export async function downloadCertificatePdf(cert: CertificatePdfInput): Promise<void> {
  const blob = await buildCertificatePdfBlob(cert);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `Capacity-Connect-${cert.certificate_code}.pdf`;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    window.prompt('Copy verification link', value);
    return false;
  }
}

function makeButton(label: string, primary = false): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.style.cssText = [
    'border-radius:8px',
    'padding:9px 14px',
    'font-size:14px',
    'font-weight:600',
    'cursor:pointer',
    'line-height:1.2',
    primary
      ? 'background:#54101C;color:#ffffff;border:1px solid #54101C'
      : 'background:#ffffff;color:#1f2937;border:1px solid #d1d5db',
  ].join(';');
  return button;
}

export async function previewCertificatePdf(cert: CertificatePdfInput): Promise<void> {
  const blob = await buildCertificatePdfBlob(cert);
  const blobUrl = URL.createObjectURL(blob);
  const verifyUrl = getVerificationUrl(cert.certificate_code);

  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `Certificate ${cert.certificate_code} preview`);
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:9999',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:16px',
    'background:rgba(17,24,39,0.62)',
  ].join(';');

  const panel = document.createElement('div');
  panel.style.cssText = [
    'display:flex',
    'flex-direction:column',
    'width:100%',
    'max-width:980px',
    'max-height:95vh',
    'overflow:hidden',
    'border-radius:14px',
    'background:#ffffff',
    'box-shadow:0 24px 60px rgba(0,0,0,0.35)',
  ].join(';');

  const header = document.createElement('div');
  header.style.cssText =
    'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid #e5e7eb';
  const headingWrap = document.createElement('div');
  const heading = document.createElement('p');
  heading.textContent = 'Certificate Preview';
  heading.style.cssText = 'margin:0;font-size:16px;font-weight:700;color:#111827';
  const subHeading = document.createElement('p');
  subHeading.textContent = `${cert.trainee_name} · ${cert.certificate_code}`;
  subHeading.style.cssText = 'margin:2px 0 0;font-size:12px;color:#6b7280';
  headingWrap.append(heading, subHeading);

  const closeButton = makeButton('Close');
  closeButton.setAttribute('aria-label', 'Close preview');
  header.append(headingWrap, closeButton);

  const frameWrap = document.createElement('div');
  frameWrap.style.cssText =
    'flex:1 1 auto;min-height:340px;background:#f3f4f6;padding:12px;overflow:auto';
  const frame = document.createElement('iframe');
  frame.title = `Certificate ${cert.certificate_code}`;
  frame.src = blobUrl;
  frame.style.cssText =
    'display:block;width:100%;height:min(64vh,620px);min-height:320px;border:0;border-radius:8px;background:#ffffff';
  frameWrap.append(frame);

  const footer = document.createElement('div');
  footer.style.cssText =
    'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 18px;border-top:1px solid #e5e7eb;background:#ffffff';

  const downloadButton = makeButton('Download PDF', true);
  const copyButton = makeButton('Copy Verification Link');
  const openButton = makeButton('Open Verification Page');
  footer.append(downloadButton, copyButton, openButton);

  panel.append(header, frameWrap, footer);
  overlay.append(panel);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeyDown);
    overlay.remove();
    URL.revokeObjectURL(blobUrl);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close();
  };

  closeButton.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  downloadButton.addEventListener('click', () => {
    void downloadCertificatePdf(cert);
  });
  copyButton.addEventListener('click', () => {
    void copyText(verifyUrl).then((copied) => {
      if (copied) {
        copyButton.textContent = 'Link Copied!';
        window.setTimeout(() => {
          copyButton.textContent = 'Copy Verification Link';
        }, 1800);
      }
    });
  });
  openButton.addEventListener('click', () => {
    window.open(verifyUrl, '_blank', 'noopener,noreferrer');
  });

  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(overlay);
}
