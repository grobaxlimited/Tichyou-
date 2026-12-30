import React, { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, Clock, Users } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { TutorLearnerConnection } from '../types';
import { Modal } from './ui/Primitives';

const BOOKING_UPDATED_EVENT = 'grobaax:booking-updated';

interface BookingUpdatedDetail {
  tutorProfileId: string;
  tutorialId: string;
  status: 'pending' | 'accepted';
}

export function dispatchBookingUpdated(detail: BookingUpdatedDetail) {
  window.dispatchEvent(new CustomEvent<BookingUpdatedDetail>(BOOKING_UPDATED_EVENT, { detail }));
}

export async function recordWhatsAppBookingRequest(params: {
  user: { id: string } | null;
  tutorProfileId: string;
  tutorUserId: string;
  tutorName: string;
  tutorialId?: string;
  toast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { user, tutorProfileId, tutorUserId, tutorName, tutorialId, toast } = params;
  if (!user) {
    toast(
      'WhatsApp opened! Sign in and tap Book / Request Tutorial so this tutor can approve you in their learners list.',
      'info'
    );
    return;
  }
  if (user.id === tutorUserId) return;

  try {
    const res = await apiRequest<{
      connection?: TutorLearnerConnection;
      alreadyExists?: boolean;
    }>('/api/learner/connections/request', {
      method: 'POST',
      body: JSON.stringify({
        tutorProfileId,
        tutorialId: tutorialId || undefined,
        source: 'whatsapp',
      }),
    });
    const nextStatus = res.connection?.status === 'accepted' ? 'accepted' : 'pending';
    dispatchBookingUpdated({
      tutorProfileId,
      tutorialId: tutorialId || '',
      status: nextStatus,
    });
    if (!res.alreadyExists) {
      toast(
        `Request sent to ${tutorName}! Once approved, you'll appear in their learners list.`,
        'success'
      );
    }
  } catch {
    // Never interrupt WhatsApp navigation if background tracking fails
  }
}

interface BookingRequestButtonProps {
  tutorProfileId: string;
  tutorUserId: string;
  tutorName: string;
  tutorialId?: string;
  tutorialTitle?: string;
  returnPath: string;
  label?: string;
  className?: string;
}

export function BookingRequestButton({
  tutorProfileId,
  tutorUserId,
  tutorName,
  tutorialId,
  tutorialTitle,
  returnPath,
  label = 'Book / Request Tutorial',
  className = '',
}: BookingRequestButtonProps) {
  const { user, navigate, toast } = useApp();
  const [status, setStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isSelf = Boolean(user && user.id === tutorUserId);

  useEffect(() => {
    if (!user || isSelf) {
      setStatus('none');
      return;
    }
    let active = true;
    apiRequest<{ connections: TutorLearnerConnection[] }>('/api/learner/dashboard')
      .then((res) => {
        if (!active) return;
        const match = res.connections.find(
          (c) =>
            c.tutorProfileId === tutorProfileId &&
            (c.tutorialId || '') === (tutorialId || '') &&
            c.status !== 'declined'
        );
        if (match?.status === 'accepted') setStatus('accepted');
        else if (match?.status === 'pending') setStatus('pending');
        else setStatus('none');
      })
      .catch(() => {
        // Ignore silent status check failures
      });
    return () => {
      active = false;
    };
  }, [user, isSelf, tutorProfileId, tutorialId]);

  useEffect(() => {
    const onUpdated = (e: Event) => {
      const custom = e as CustomEvent<BookingUpdatedDetail>;
      if (
        custom.detail?.tutorProfileId === tutorProfileId &&
        custom.detail?.tutorialId === (tutorialId || '')
      ) {
        setStatus(custom.detail.status);
      }
    };
    window.addEventListener(BOOKING_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(BOOKING_UPDATED_EVENT, onUpdated);
  }, [tutorProfileId, tutorialId]);

  if (isSelf) {
    return (
      <div className="w-full rounded-xl bg-[#F1F6FF] border border-[#D8E6FF] p-3.5 text-left space-y-2">
        <p className="text-xs font-semibold text-[#0B47A1]">
          Your listing — learners see the Book / Request button here.
        </p>
        <p className="text-[11px] text-[#4A5A73] leading-relaxed">
          When a learner taps <strong>Book</strong> or <strong>WhatsApp</strong>, approve them under <strong>My Learners</strong> to add them to your list.
        </p>
        <button
          type="button"
          onClick={() => navigate('/tutor/learners')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1769E8] hover:text-[#0B47A1] cursor-pointer"
        >
          <Users className="w-3.5 h-3.5" />
          Open My Learners
        </button>
      </div>
    );
  }

  const handleClick = () => {
    if (!user) {
      toast('Sign in to send a booking request to this tutor.', 'info');
      navigate(`/auth?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    if (status === 'pending' || status === 'accepted') {
      navigate('/profile/learning');
      return;
    }
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/learner/connections/request', {
        method: 'POST',
        body: JSON.stringify({
          tutorProfileId,
          tutorialId: tutorialId || undefined,
          message: message.trim() || undefined,
          source: 'booking',
        }),
      });
      setStatus('pending');
      dispatchBookingUpdated({
        tutorProfileId,
        tutorialId: tutorialId || '',
        status: 'pending',
      });
      setOpen(false);
      setMessage('');
      toast(
        `Booking request sent to ${tutorName}! Once approved, you'll be added to their learners list.`,
        'success'
      );
    } catch (err: any) {
      if (err?.status === 409) {
        setStatus('pending');
        setOpen(false);
      }
      toast(err?.message || 'Could not send booking request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'accepted') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#F1F6FF] border border-[#BFDBFE] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] transition-colors cursor-pointer ${className}`}
      >
        <CheckCircle2 className="w-4 h-4" />
        Connected · View My Learning
      </button>
    );
  }

  if (status === 'pending') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#F1F6FF] border border-[#D8E6FF] text-[#1769E8] text-sm font-semibold hover:bg-[#DCEAFE] transition-colors cursor-pointer ${className}`}
      >
        <Clock className="w-4 h-4" />
        Request Sent · Awaiting Tutor
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] transition-colors cursor-pointer ${className}`}
      >
        <CalendarCheck className="w-4 h-4" />
        {label}
      </button>

      <Modal
        open={open}
        title={tutorialTitle ? 'Book / Request Tutorial' : 'Request Lessons'}
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl bg-[#F1F6FF] border border-[#D8E6FF] p-3.5 text-sm">
            <p className="font-bold text-[#172B4D]">{tutorialTitle || 'General Tutoring'}</p>
            <p className="text-xs text-[#4A5A73] mt-0.5">Tutor: {tutorName}</p>
          </div>

          <p className="text-sm text-[#4A5A73]">
            Send an official request so this tutor can confirm you in their <strong>My Learners</strong> list. Once lessons finish, your tutor can unlock your examination and issue your certificate.
          </p>

          <div>
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">
              Note for the tutor (optional)
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. I'm preparing for WAEC and prefer evening online lessons twice a week."
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#4A5A73] hover:bg-[#F3F5F8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Send Booking Request'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
