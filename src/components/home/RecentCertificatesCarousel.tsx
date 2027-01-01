import React, { useEffect, useMemo, useState } from 'react';
import { Award, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../../context/AuthContext';
import { apiRequest, formatDate } from '../../lib/api';

interface PublicIssuedCertificate {
  id: string;
  certificateNumber: string;
  type: string;
  learnerName: string;
  learnerAvatarUrl?: string;
  tutorName: string;
  organizationName?: string;
  tutorLogoUrl?: string;
  tutorialTitle: string;
  certificateTitle: string;
  template: 'classic_blue' | 'modern_minimal' | 'executive_navy';
  issuedAt: string;
}

function CertificateBadgeImage({
  src,
  alt,
  isExecutive,
  variant,
}: {
  src?: string;
  alt: string;
  isExecutive: boolean;
  variant: 'logo' | 'learner';
}) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  useEffect(() => {
    setStatus(src ? 'loading' : 'failed');
  }, [src]);

  const shouldRenderImg = Boolean(src) && status !== 'failed';

  if (variant === 'logo') {
    return (
      <span
        className={`relative w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center shrink-0 border ${
          isExecutive
            ? 'bg-[#60A5FA]/20 border-[#60A5FA]/35 text-[#93C5FD]'
            : 'bg-[#DCEAFE] dark:bg-[#1769E8]/20 border-[#BFDBFE] dark:border-[#2E4266] text-[#0B47A1] dark:text-[#7BB6FF]'
        }`}
      >
        <Award className="w-4 h-4" />
        {shouldRenderImg && (
          <img
            src={src}
            alt={alt}
            onLoad={() => setStatus('loaded')}
            onError={() => setStatus('failed')}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-150 ${
              status === 'loaded' ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </span>
    );
  }

  // Learner avatar with crisp profile icon always shown underneath until photo loads
  return (
    <span
      className={`relative w-9 h-9 rounded-full overflow-hidden shrink-0 border flex items-center justify-center ${
        isExecutive
          ? 'bg-[#60A5FA]/15 border-[#60A5FA]/35 text-[#BFDBFE]'
          : 'bg-[#EEF3FC] dark:bg-[#16223A] border-[#CBD5E1] dark:border-[#2E4266] text-[#0B47A1] dark:text-[#7BB6FF]'
      }`}
    >
      <User className="w-4 h-4" strokeWidth={2.2} />
      {shouldRenderImg && (
        <img
          src={src}
          alt={alt}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('failed')}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-150 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </span>
  );
}

function MiniCertificateCard({
  cert,
  onOpen,
  ariaHidden = false,
}: {
  cert: PublicIssuedCertificate;
  onOpen: (code: string) => void;
  ariaHidden?: boolean;
}) {
  const issuer = (cert.organizationName || cert.tutorName || 'Verified Tutor').trim();
  const isExecutive = cert.template === 'executive_navy';
  const isModern = cert.template === 'modern_minimal';

  return (
    <button
      type="button"
      onClick={() => onOpen(cert.certificateNumber)}
      aria-hidden={ariaHidden || undefined}
      tabIndex={ariaHidden ? -1 : 0}
      title={`Verify certificate ${cert.certificateNumber}`}
      className={`group relative w-[278px] sm:w-[306px] shrink-0 mr-4 text-left rounded-2xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
        isExecutive
          ? 'bg-[#0B234A] border border-[#1E4682] text-white'
          : 'bg-white dark:bg-[#111A2E] border border-[#CBD5E1] dark:border-[#2E4266] text-[#172B4D] dark:text-[#EDF2FA]'
      }`}
    >
      {/* Top template accent bar */}
      {isModern ? (
        <div className="h-1.5 w-full bg-[#1769E8]" />
      ) : (
        <div className={`h-1 w-full ${isExecutive ? 'bg-[#60A5FA]' : 'bg-[#0B47A1]'}`} />
      )}

      {/* Inner framed certificate paper */}
      <div
        className={`m-2 p-3 rounded-xl border ${
          isExecutive
            ? 'border-[#60A5FA]/35 bg-[#0F2C5C]/70'
            : isModern
              ? 'border-[#E2E8F0] dark:border-[#243350] bg-transparent'
              : 'border-[#1769E8]/25 dark:border-[#2E4266] bg-[#F5F8FF]/55 dark:bg-[#0D1628]/60'
        }`}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <CertificateBadgeImage
              src={cert.tutorLogoUrl}
              alt={issuer}
              isExecutive={isExecutive}
              variant="logo"
            />
            <div className="min-w-0">
              <p
                className={`text-[9.5px] font-bold uppercase tracking-[0.05em] truncate ${
                  isExecutive ? 'text-[#93C5FD]' : 'text-[#1769E8] dark:text-[#60A5FA]'
                }`}
              >
                {cert.certificateTitle || 'Certificate of Completion'}
              </p>
              <p
                className={`text-[10px] truncate ${
                  isExecutive ? 'text-[#BFDBFE]/80' : 'text-[#64748B] dark:text-[#93A7C4]'
                }`}
              >
                Grobaax Verified
              </p>
            </div>
          </div>
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${
              isExecutive ? 'text-[#60A5FA]' : 'text-[#1769E8] dark:text-[#60A5FA]'
            }`}
          />
        </div>

        {/* Awarded to row with learner profile photo or clean icon */}
        <div className="flex items-center gap-2.5 min-w-0">
          <CertificateBadgeImage
            src={cert.learnerAvatarUrl}
            alt={cert.learnerName}
            isExecutive={isExecutive}
            variant="learner"
          />
          <div className="min-w-0 flex-1">
            <p
              className={`text-[9.5px] uppercase tracking-wider font-semibold ${
                isExecutive ? 'text-[#BFDBFE]/75' : 'text-[#64748B] dark:text-[#93A7C4]'
              }`}
            >
              Awarded to
            </p>
            <p
              className={`text-[14px] font-extrabold leading-snug truncate ${
                isExecutive ? 'text-white' : 'text-[#172B4D] dark:text-[#EDF2FA]'
              }`}
            >
              {cert.learnerName}
            </p>
            <p
              className={`text-[11px] leading-snug truncate ${
                isExecutive ? 'text-[#DBEAFE]' : 'text-[#4A5A73] dark:text-[#B8C7DE]'
              }`}
            >
              {cert.tutorialTitle}
            </p>
          </div>
        </div>

        <div
          className={`mt-3 pt-2 border-t flex items-end justify-between gap-2 ${
            isExecutive ? 'border-[#60A5FA]/25' : 'border-[#E2E8F0] dark:border-[#243350]'
          }`}
        >
          <div className="min-w-0">
            <p
              className={`text-[9px] uppercase tracking-wider font-semibold ${
                isExecutive ? 'text-[#93C5FD]/80' : 'text-[#64748B] dark:text-[#93A7C4]'
              }`}
            >
              Issued by
            </p>
            <p
              className={`text-[11px] font-bold truncate ${
                isExecutive ? 'text-white' : 'text-[#0B47A1] dark:text-[#7BB6FF]'
              }`}
            >
              {issuer}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p
              className={`text-[9px] font-mono ${
                isExecutive ? 'text-[#BFDBFE]/80' : 'text-[#64748B] dark:text-[#93A7C4]'
              }`}
            >
              {cert.certificateNumber}
            </p>
            <p
              className={`text-[9px] tabular-nums ${
                isExecutive ? 'text-[#BFDBFE]/70' : 'text-[#64748B] dark:text-[#93A7C4]'
              }`}
            >
              {formatDate(cert.issuedAt)}
            </p>
          </div>
        </div>
      </div>
    </button>
  );
}

export function RecentCertificatesCarousel() {
  const { navigate } = useApp();
  const [certificates, setCertificates] = useState<PublicIssuedCertificate[]>([]);

  useEffect(() => {
    let active = true;
    apiRequest<{ certificates: PublicIssuedCertificate[] }>('/api/certificates/recent')
      .then((res) => {
        if (!active) return;
        const valid = Array.isArray(res?.certificates)
          ? res.certificates.filter((c) => c && c.certificateNumber && c.learnerName)
          : [];
        setCertificates(valid);
      })
      .catch(() => {
        // Leave hidden if unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  // Ensure each half of the marquee is populated enough to scroll smoothly across wide screens
  const loopHalf = useMemo(() => {
    if (certificates.length === 0) return [];
    const targetMin = 6;
    const copies = Math.max(1, Math.ceil(targetMin / certificates.length));
    const expanded: Array<PublicIssuedCertificate & { _loopKey: string }> = [];
    for (let copyIdx = 0; copyIdx < copies; copyIdx++) {
      for (const cert of certificates) {
        expanded.push({ ...cert, _loopKey: `${copyIdx}-${cert.id}` });
      }
    }
    return expanded;
  }, [certificates]);

  if (certificates.length === 0) {
    return null;
  }

  const durationSeconds = Math.max(24, loopHalf.length * 7);
  const openVerify = (code: string) => {
    navigate(`/verify/${encodeURIComponent(code)}`);
  };

  return (
    <section aria-label="Recently issued certificates" className="pt-2">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#172B4D] dark:text-[#EDF2FA] flex items-center gap-2">
            <Award className="w-5 h-5 text-[#1769E8] dark:text-[#60A5FA]" />
            <span>Recently Issued Certificates</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#5A6B85] dark:text-[#93A7C4] mt-1">
            Live showcase of verified certificates awarded by Grobaax tutors. Click any certificate to verify.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/verify')}
          className="text-xs sm:text-sm font-bold text-[#1769E8] dark:text-[#60A5FA] hover:text-[#0B47A1] whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          Verify a certificate →
        </button>
      </div>

      <div className="cert-marquee-mask py-1">
        <div
          className="cert-marquee-track"
          style={{ ['--cert-marquee-duration' as string]: `${durationSeconds}s` }}
        >
          {loopHalf.map((cert) => (
            <MiniCertificateCard key={`a-${cert._loopKey}`} cert={cert} onOpen={openVerify} />
          ))}
          {loopHalf.map((cert) => (
            <MiniCertificateCard
              key={`b-${cert._loopKey}`}
              cert={cert}
              onOpen={openVerify}
              ariaHidden
            />
          ))}
        </div>
      </div>
    </section>
  );
}
