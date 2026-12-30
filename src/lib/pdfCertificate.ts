import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { formatDate, getVerificationUrl } from './api';
import type { Certificate } from '../types';

async function loadImageAsDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Image read failed'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateCertificateQrDataUrl(certificateNumber: string): Promise<string> {
  const verifyUrl = getVerificationUrl(certificateNumber);
  return QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: {
      dark: '#172B4D',
      light: '#FFFFFF',
    },
  });
}

export async function downloadCertificatePdf(cert: Pick<
  Certificate,
  | 'certificateNumber'
  | 'type'
  | 'status'
  | 'tutorName'
  | 'organizationName'
  | 'tutorLogoUrl'
  | 'tutorSignatureUrl'
  | 'learnerName'
  | 'tutorialTitle'
  | 'certificateTitle'
  | 'description'
  | 'template'
  | 'issuedAt'
>): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 297
  const pageH = doc.internal.pageSize.getHeight(); // 210

  // Template color palette (all Grobaax blue family)
  const palette =
    cert.template === 'executive_navy'
      ? { primary: '#0B47A1', dark: '#172B4D', soft: '#F1F6FF', accent: '#1769E8', bg: '#FFFFFF' }
      : cert.template === 'modern_minimal'
        ? { primary: '#1769E8', dark: '#172B4D', soft: '#F3F5F8', accent: '#60A5FA', bg: '#FFFFFF' }
        : { primary: '#1769E8', dark: '#0B47A1', soft: '#F1F6FF', accent: '#60A5FA', bg: '#FFFFFF' };

  // Background
  doc.setFillColor(palette.bg);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Outer border frame
  if (cert.template === 'executive_navy') {
    doc.setFillColor(palette.dark);
    doc.rect(0, 0, pageW, 14, 'F');
    doc.rect(0, pageH - 14, pageW, 14, 'F');
    doc.setDrawColor('#60A5FA');
    doc.setLineWidth(0.7);
    doc.rect(12, 20, pageW - 24, pageH - 40);
  } else if (cert.template === 'modern_minimal') {
    doc.setFillColor(palette.primary);
    doc.rect(0, 0, 10, pageH, 'F');
    doc.setDrawColor('#D0D7E2');
    doc.setLineWidth(0.5);
    doc.rect(18, 12, pageW - 30, pageH - 24);
  } else {
    doc.setDrawColor(palette.primary);
    doc.setLineWidth(2.2);
    doc.rect(10, 10, pageW - 20, pageH - 20);
    doc.setDrawColor(palette.accent);
    doc.setLineWidth(0.6);
    doc.rect(14, 14, pageW - 28, pageH - 28);
  }

  // Optional Tutor Logo (top-right inside frame)
  const logoData = await loadImageAsDataUrl(cert.tutorLogoUrl);
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', pageW - 58, 22, 28, 20, undefined, 'FAST');
    } catch {
      // Skip if unsupported format
    }
  }

  // Grobaax Brand Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(palette.primary);
  doc.text('GROBAAX', pageW / 2, 32, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor('#5A6B85');
  doc.text('Find Your Tutor. Learn Better. Achieve More.', pageW / 2, 37.5, { align: 'center' });

  // Issuer / Organization line
  const issuerLabel = cert.organizationName || cert.tutorName;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor('#172B4D');
  doc.text(`Issued by ${issuerLabel} via Grobaax`, pageW / 2, 49, { align: 'center' });

  // Certificate Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(30);
  doc.setTextColor(palette.dark);
  doc.text(cert.certificateTitle || 'Certificate of Achievement', pageW / 2, 68, { align: 'center' });

  // Type descriptor (explicitly distinguishes Manual vs Examination-based)
  const typeText =
    cert.type === 'manual'
      ? 'MANUAL AWARD CERTIFICATE'
      : 'EXAMINATION-VERIFIED CERTIFICATE';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(palette.primary);
  doc.text(typeText, pageW / 2, 76, { align: 'center' });

  // Subtitle
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor('#4A5A73');
  doc.text('This certificate is proudly presented to', pageW / 2, 90, { align: 'center' });

  // Learner Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor('#172B4D');
  doc.text(cert.learnerName, pageW / 2, 105, { align: 'center' });

  // Subtle underline under learner name
  doc.setDrawColor(palette.primary);
  doc.setLineWidth(0.6);
  doc.line(pageW / 2 - 68, 109.5, pageW / 2 + 68, 109.5);

  // Tutorial Name
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor('#4A5A73');
  doc.text('for completing the tutorial', pageW / 2, 120, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(palette.primary);
  doc.text(cert.tutorialTitle, pageW / 2, 129.5, { align: 'center', maxWidth: 220 });

  // Description
  if (cert.description) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor('#5A6B85');
    doc.text(cert.description, pageW / 2, 141, { align: 'center', maxWidth: 195 });
  }

  // Bottom section: Signature | Date & ID | QR Code
  const sigData = await loadImageAsDataUrl(cert.tutorSignatureUrl);
  if (sigData) {
    try {
      doc.addImage(sigData, 'PNG', 40, 152, 42, 14, undefined, 'FAST');
    } catch {
      // Fallback line below
    }
  }
  doc.setDrawColor('#94A3B8');
  doc.setLineWidth(0.4);
  doc.line(34, 169, 92, 169);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor('#172B4D');
  doc.text(cert.tutorName, 63, 175, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor('#64748B');
  doc.text(cert.organizationName ? `${cert.organizationName} (Tutor)` : 'Issuing Tutor', 63, 180, { align: 'center' });

  // Center metadata
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor('#64748B');
  doc.text('Date of Issue', pageW / 2, 161, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor('#172B4D');
  doc.text(formatDate(cert.issuedAt), pageW / 2, 167, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor('#64748B');
  doc.text(`Certificate ID: ${cert.certificateNumber}`, pageW / 2, 176, { align: 'center' });
  doc.text(
    cert.status === 'revoked' ? 'STATUS: REVOKED' : 'Verify online at Grobaax',
    pageW / 2,
    181,
    { align: 'center' }
  );

  // QR Code
  const qrData = await generateCertificateQrDataUrl(cert.certificateNumber);
  doc.addImage(qrData, 'PNG', pageW - 60, 148, 30, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor('#64748B');
  doc.text('Scan to verify', pageW - 45, 182.5, { align: 'center' });

  if (cert.status === 'revoked') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(54);
    doc.setTextColor('#DC2626');
    doc.text('REVOKED', pageW / 2, pageH / 2 + 10, { align: 'center', angle: 25 });
  }

  doc.save(`Grobaax-Certificate-${cert.certificateNumber}.pdf`);
}
