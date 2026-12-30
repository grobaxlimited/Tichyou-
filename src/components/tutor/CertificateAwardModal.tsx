import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import type { Certificate, Examination, TutorLearnerConnection, TutorProfile } from '../../types';
import { ImageUploadField, Modal } from '../ui/Primitives';

export function CertificateAwardModal({
  open,
  mode,
  tutorProfile,
  connections,
  preselectedExam,
  preselectedLearner,
  preselectedTutorialTitle,
  onClose,
  onAwarded,
  toast,
}: {
  open: boolean;
  mode: 'examination' | 'manual';
  tutorProfile: TutorProfile | null;
  connections: TutorLearnerConnection[];
  preselectedExam?: Examination | null;
  preselectedLearner?: { userId: string; name: string } | null;
  preselectedTutorialTitle?: string;
  onClose: () => void;
  onAwarded: (cert: Certificate) => void;
  toast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const acceptedLearners = connections.filter((c) => c.status === 'accepted');
  const [learnerUserId, setLearnerUserId] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [certificateTitle, setCertificateTitle] = useState('');
  const [tutorialTitle, setTutorialTitle] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<Certificate['template']>('classic_blue');
  const [tutorLogoUrl, setTutorLogoUrl] = useState('');
  const [tutorSignatureUrl, setTutorSignatureUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLearnerUserId(preselectedExam?.learnerUserId || preselectedLearner?.userId || acceptedLearners[0]?.learnerUserId || '');
    setOrganizationName(tutorProfile?.organizationName || tutorProfile?.fullName || '');
    setCertificateTitle(mode === 'manual' ? 'Certificate of Participation' : 'Certificate of Achievement');
    setTutorialTitle(preselectedExam?.tutorialTitle || preselectedTutorialTitle || '');
    setDescription('');
    setTemplate('classic_blue');
    setTutorLogoUrl(tutorProfile?.logoUrl || '');
    setTutorSignatureUrl(tutorProfile?.signatureUrl || '');
  }, [open, mode, preselectedExam, preselectedLearner, preselectedTutorialTitle, tutorProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ certificate: Certificate }>('/api/tutor/certificates/award', {
        method: 'POST',
        body: JSON.stringify({
          type: mode,
          learnerUserId,
          examinationId: mode === 'examination' ? preselectedExam?.id : undefined,
          tutorialTitle,
          certificateTitle,
          organizationName,
          description,
          template,
          tutorLogoUrl: tutorLogoUrl || undefined,
          tutorSignatureUrl: tutorSignatureUrl || undefined,
        }),
      });
      toast(`Certificate ${res.certificate.certificateNumber} awarded!`, 'success');
      onAwarded(res.certificate);
      onClose();
    } catch (err: any) {
      toast(err?.message || 'Unable to award certificate.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'manual' ? 'Award Manual Certificate' : 'Award Examination Certificate'}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl bg-[#F1F6FF] border border-[#D8E6FF] p-3 text-xs text-[#0B47A1]">
          {mode === 'manual'
            ? 'This certificate will be clearly labeled as a Manual Award Certificate issued through Grobaax.'
            : `Examination-verified certificate for "${preselectedExam?.title || ''}". Only learners who passed are eligible.`}
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#172B4D] mb-1">Learner *</label>
          <select
            required
            disabled={Boolean(preselectedExam)}
            value={learnerUserId}
            onChange={(e) => setLearnerUserId(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8] disabled:bg-[#F3F5F8]"
          >
            {acceptedLearners.map((c) => (
              <option key={c.id} value={c.learnerUserId}>
                {c.learnerName} ({c.learnerEmail})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">Tutor / Organization Name *</label>
            <input
              required
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">Certificate Title *</label>
            <input
              required
              value={certificateTitle}
              onChange={(e) => setCertificateTitle(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#172B4D] mb-1">Course / Tutorial Name *</label>
          <input
            required
            value={tutorialTitle}
            onChange={(e) => setTutorialTitle(e.target.value)}
            placeholder="e.g. Secondary School & JAMB Mathematics"
            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#172B4D] mb-1">Description (optional)</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short citation on the certificate..."
            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#172B4D] mb-1.5">Certificate Template</label>
          <div className="grid grid-cols-3 gap-2">
            {([
              ['classic_blue', 'Classic Blue'],
              ['modern_minimal', 'Modern Minimal'],
              ['executive_navy', 'Executive Navy'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTemplate(val)}
                className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  template === val
                    ? 'bg-[#F1F6FF] border-[#1769E8] text-[#0B47A1]'
                    : 'bg-white border-[#CBD5E1] text-[#4A5A73]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ImageUploadField
            label="Tutor Logo"
            value={tutorLogoUrl}
            onChange={setTutorLogoUrl}
            helper="Appears on the certificate"
          />
          <ImageUploadField
            label="Tutor Signature"
            value={tutorSignatureUrl}
            onChange={setTutorSignatureUrl}
            helper="Optional PNG/JPG signature"
          />
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#4A5A73] hover:bg-[#F3F5F8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || acceptedLearners.length === 0}
            className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Issuing...' : 'Issue Certificate'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
