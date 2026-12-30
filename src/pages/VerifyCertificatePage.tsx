import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, Search, XCircle } from 'lucide-react';
import { apiRequest, formatDate } from '../lib/api';
import { downloadCertificatePdf, generateCertificateQrDataUrl } from '../lib/pdfCertificate';
import type { Certificate } from '../types';

export function VerifyCertificatePage({ initialCode = '' }: { initialCode?: string }) {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [cert, setCert] = useState<Certificate | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  const verifyCode = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setNotFound(false);
    setCert(null);
    setQrUrl('');
    try {
      const res = await apiRequest<{ found: boolean; certificate: Certificate }>(
        `/api/certificates/verify/${encodeURIComponent(clean)}`
      );
      setCert(res.certificate);
      const qr = await generateCertificateQrDataUrl(res.certificate.certificateNumber);
      setQrUrl(qr);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
      verifyCode(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyCode(codeInput);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="text-center mb-8">
        <span className="w-12 h-12 mx-auto rounded-2xl bg-[#F1F6FF] text-[#1769E8] flex items-center justify-center mb-3">
          <Award className="w-6 h-6" />
        </span>
        <h1 className="text-3xl font-extrabold text-[#172B4D]">Verify a Certificate</h1>
        <p className="text-sm sm:text-base text-[#5A6B85] mt-2 max-w-lg mx-auto">
          Enter a Grobaax certificate ID to confirm its authenticity, issuing tutor, and current status.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mb-8">
        <div className="flex flex-col sm:flex-row gap-2 p-2 rounded-2xl border border-[#CBD5E1] bg-white shadow-sm focus-within:border-[#1769E8]">
          <div className="flex items-center gap-2.5 flex-1 px-3 py-2">
            <Search className="w-5 h-5 text-[#64748B]" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="e.g. TCH-2026-MATH-8841"
              className="w-full text-sm font-mono uppercase text-[#172B4D] placeholder:normal-case placeholder:font-sans placeholder:text-[#64748B] bg-transparent outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {loading ? 'Checking...' : 'Verify'}
          </button>
        </div>
        <p className="text-xs text-[#64748B] mt-2.5 text-center">
          Sample certificate ID to try:{' '}
          <button
            type="button"
            onClick={() => {
              setCodeInput('TCH-2026-MATH-8841');
              verifyCode('TCH-2026-MATH-8841');
            }}
            className="font-mono font-semibold text-[#1769E8] hover:underline cursor-pointer"
          >
            TCH-2026-MATH-8841
          </button>
        </p>
      </form>

      {notFound && (
        <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-6 text-center">
          <XCircle className="w-8 h-8 text-[#B91C1C] mx-auto mb-2" />
          <h2 className="text-lg font-bold text-[#172B4D]">Certificate Not Found</h2>
          <p className="text-sm text-[#7F1D1D] mt-1">
            No certificate record matches "{codeInput.toUpperCase()}". Please double-check the ID and try again.
          </p>
        </div>
      )}

      {cert && (
        <div className="rounded-3xl border border-[#CBD5E1] bg-white overflow-hidden">
          <div
            className={`px-6 py-4 flex items-center justify-between gap-4 ${
              cert.status === 'valid' ? 'bg-[#F1F6FF] text-[#0B47A1]' : 'bg-[#FEF2F2] text-[#B91C1C]'
            }`}
          >
            <div className="flex items-center gap-2.5 font-bold text-sm">
              {cert.status === 'valid' ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-[#1769E8]" />
                  <span>Authentic Certificate — Valid</span>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-[#B91C1C]" />
                  <span>Certificate Revoked</span>
                </>
              )}
            </div>
            <span className="text-xs font-mono font-semibold tabular-nums">{cert.certificateNumber}</span>
          </div>

          <div className="p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start justify-between">
            <div className="space-y-4 flex-1">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">Certificate Title</p>
                <p className="text-xl font-extrabold text-[#172B4D]">{cert.certificateTitle}</p>
                <p className="text-xs font-semibold text-[#1769E8] mt-0.5">
                  {cert.type === 'manual' ? 'Manual Award Certificate' : 'Examination-Verified Certificate'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F1F5F9]">
                <div>
                  <p className="text-xs font-semibold text-[#64748B]">Learner Name</p>
                  <p className="text-sm font-bold text-[#172B4D]">{cert.learnerName}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B]">Issued By</p>
                  <p className="text-sm font-bold text-[#172B4D]">{cert.organizationName || cert.tutorName}</p>
                  <p className="text-xs text-[#64748B]">Tutor: {cert.tutorName}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B]">Tutorial Completed</p>
                  <p className="text-sm font-bold text-[#172B4D]">{cert.tutorialTitle}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#64748B]">Date Issued</p>
                  <p className="text-sm font-bold text-[#172B4D]">{formatDate(cert.issuedAt)}</p>
                </div>
              </div>
              {cert.status === 'revoked' && cert.revokeReason && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] text-xs text-[#991B1B]">
                  <strong>Reason for revocation:</strong> {cert.revokeReason}
                </div>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => downloadCertificatePdf(cert)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download PDF Copy
                </button>
              </div>
            </div>

            {qrUrl && (
              <div className="text-center shrink-0">
                <img
                  src={qrUrl}
                  alt={`Verification QR code for ${cert.certificateNumber}`}
                  className="w-32 h-32 rounded-xl border border-[#E2E8F0] p-1 bg-white"
                />
                <p className="text-[11px] text-[#64748B] mt-1.5">Verification QR</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
