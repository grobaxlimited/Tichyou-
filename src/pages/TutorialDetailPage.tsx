import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Flag, MapPin, MessageCircle, Monitor } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest, buildWhatsAppLink, formatDate, formatTeachingMode } from '../lib/api';
import type { TutorialCardView } from '../types';
import { Avatar, EmptyState, Modal } from '../components/ui/Primitives';
import { BookingRequestButton, recordWhatsAppBookingRequest } from '../components/BookingRequestButton';
import { applySeoMetadata, buildCanonicalUrl } from '../lib/seo';

export function TutorialDetailPage({ tutorialId }: { tutorialId: string }) {
  const { user, navigate, toast } = useApp();
  const [tutorial, setTutorial] = useState<TutorialCardView | null>(null);
  const [moreFromTutor, setMoreFromTutor] = useState<TutorialCardView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest<{ tutorial: TutorialCardView; moreFromTutor: TutorialCardView[] }>(
          `/api/tutorials/${encodeURIComponent(tutorialId)}`
        );
        if (!active) return;
        setTutorial(res.tutorial);
        setMoreFromTutor(res.moreFromTutor);
      } catch (err: any) {
        if (active) setError(err?.message || 'Tutorial not found.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [tutorialId]);

  useEffect(() => {
    if (loading) return;
    if (!tutorial || error) {
      applySeoMetadata({
        title: 'Tutorial Unavailable | Grobaax',
        description: 'This tutorial listing is currently unavailable on Grobaax.',
        canonicalPath: `/tutorials/${encodeURIComponent(tutorialId)}`,
        noIndex: true,
      });
      return;
    }

    const publicLocation = [tutorial.city || tutorial.tutorCity, tutorial.lga || tutorial.tutorLga, tutorial.state || tutorial.tutorState]
      .filter(Boolean)
      .join(', ');
    const locationSuffix = publicLocation ? ` in ${publicLocation}` : '';
    const examSummary = tutorial.examTypes?.length ? ` Prepares for: ${tutorial.examTypes.join(', ')}.` : '';
    const canonicalPath = `/tutorials/${encodeURIComponent(tutorial.id)}`;
    const courseMode =
      tutorial.teachingMode === 'online'
        ? 'online'
        : tutorial.teachingMode === 'physical'
          ? 'onsite'
          : 'blended';

    applySeoMetadata({
      title: `${tutorial.title}${locationSuffix} | Grobaax`,
      description: `${tutorial.shortDescription}${examSummary} Taught by ${tutorial.tutorName} on Grobaax.`,
      canonicalPath,
      ogType: 'article',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonicalUrl('/') },
              { '@type': 'ListItem', position: 2, name: 'Find Tutors', item: buildCanonicalUrl('/search') },
              { '@type': 'ListItem', position: 3, name: tutorial.title, item: buildCanonicalUrl(canonicalPath) },
            ],
          },
          {
            '@type': 'Course',
            name: tutorial.title,
            description: tutorial.shortDescription,
            provider: {
              '@type': 'Person',
              name: tutorial.tutorName,
              url: buildCanonicalUrl(`/tutors/${encodeURIComponent(tutorial.tutorProfileId)}`),
            },
            educationalLevel: tutorial.educationLevel
              ? tutorial.educationLevel.replace(/_/g, ' ')
              : undefined,
            about: [tutorial.subject, tutorial.category, ...(tutorial.examTypes || [])].filter(Boolean),
            hasCourseInstance: {
              '@type': 'CourseInstance',
              courseMode,
              ...(publicLocation
                ? {
                    location: {
                      '@type': 'Place',
                      name: publicLocation,
                      address: {
                        '@type': 'PostalAddress',
                        addressLocality: tutorial.city || tutorial.tutorCity || tutorial.lga || tutorial.tutorLga,
                        addressRegion: tutorial.state || tutorial.tutorState,
                        addressCountry: 'NG',
                      },
                    },
                  }
                : {}),
            },
          },
        ],
      },
    });
  }, [tutorial, loading, error, tutorialId]);

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tutorial || !reportReason.trim()) return;
    setReporting(true);
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'tutorial',
          targetId: tutorial.id,
          targetLabel: tutorial.title,
          reason: reportReason.trim(),
        }),
      });
      toast('Report sent to Grobaax administrators for review.', 'success');
      setReportOpen(false);
      setReportReason('');
    } catch (err: any) {
      toast(err?.message || 'Could not submit report.', 'error');
    } finally {
      setReporting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-64 rounded-2xl bg-[#F3F5F8] animate-pulse" />
      </div>
    );
  }

  if (error || !tutorial) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <EmptyState
          icon={<Monitor className="w-6 h-6" />}
          title="Tutorial unavailable"
          description={error || 'This tutorial listing may have been unpublished or expired.'}
          action={
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
            >
              Browse Tutorials
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <button
        type="button"
        onClick={() => navigate('/search')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5A73] hover:text-[#1769E8] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Explore
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Details */}
        <div className="lg:col-span-8 space-y-6">
          <div>
            <p className="text-sm font-semibold text-[#1769E8] flex flex-wrap items-center gap-2">
              <span>{tutorial.category}</span>
              <span aria-hidden="true" className="text-[#94A3B8]">·</span>
              <span className="text-[#5A6B85] font-medium">{formatTeachingMode(tutorial.teachingMode)}</span>
              <span aria-hidden="true" className="text-[#94A3B8]">·</span>
              <span className="text-[#5A6B85] font-medium inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> {tutorial.location || tutorial.tutorLocation}
              </span>
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#172B4D] mt-2 leading-tight">
              {tutorial.title}
            </h1>
            <p className="text-base text-[#4A5A73] mt-3 leading-relaxed">
              {tutorial.shortDescription}
            </p>
          </div>

          <div className="border-t border-[#E2E8F0] pt-6">
            <h2 className="text-lg font-bold text-[#172B4D] mb-2.5">About This Tutorial</h2>
            <p className="text-[15px] text-[#334155] leading-relaxed whitespace-pre-line">
              {tutorial.detailedDescription}
            </p>
          </div>

          {tutorial.skillsCovered.length > 0 && (
            <div className="border-t border-[#E2E8F0] pt-6">
              <h2 className="text-lg font-bold text-[#172B4D] mb-3">What You Will Learn</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {tutorial.skillsCovered.map((skill) => (
                  <li key={skill} className="flex items-start gap-2.5 text-sm text-[#334155]">
                    <CheckCircle2 className="w-4 h-4 text-[#1769E8] shrink-0 mt-0.5" />
                    <span>{skill}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t border-[#E2E8F0] pt-5 flex items-center justify-between text-xs text-[#64748B]">
            <span>Listed {formatDate(tutorial.createdAt)}</span>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-1 hover:text-[#B91C1C] cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" /> Report listing
            </button>
          </div>

          {moreFromTutor.length > 0 && (
            <div className="border-t border-[#E2E8F0] pt-6">
              <h2 className="text-lg font-bold text-[#172B4D] mb-3">
                More tutorials from {tutorial.tutorName}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {moreFromTutor.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(`/tutorials/${item.id}`)}
                    className="text-left p-4 rounded-2xl border border-[#E2E8F0] hover:border-[#60A5FA] bg-white transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-medium text-[#1769E8]">{item.category}</p>
                    <h3 className="text-sm font-bold text-[#172B4D] mt-1">{item.title}</h3>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Tutor Action Card */}
        <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#DCE6F5] p-6 lg:sticky lg:top-24">
          <div className="flex items-center gap-3.5">
            <Avatar name={tutorial.tutorName} src={tutorial.tutorAvatarUrl} size="lg" />
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#172B4D] truncate">{tutorial.tutorName}</h3>
              <p className="text-xs text-[#0B47A1] font-semibold flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                {tutorial.tutorAcademicStatus === 'current_student'
                  ? 'Current Student Tutor'
                  : tutorial.tutorAcademicStatus === 'graduate'
                  ? 'Graduate Tutor'
                  : 'Approved Tutor'}
              </p>
              <p className="text-xs text-[#5A6B85] mt-0.5 truncate">
                {[tutorial.tutorCity, tutorial.tutorLga, tutorial.tutorState].filter(Boolean).join(', ') || tutorial.tutorLocation}
              </p>
            </div>
          </div>

          <p className="text-sm text-[#4A5A73] mt-4 leading-relaxed line-clamp-4">
            {tutorial.tutorBio}
          </p>

          <div className="mt-5 space-y-2.5">
            <BookingRequestButton
              tutorProfileId={tutorial.tutorProfileId}
              tutorUserId={tutorial.tutorUserId}
              tutorName={tutorial.tutorName}
              tutorialId={tutorial.id}
              tutorialTitle={tutorial.title}
              returnPath={`/tutorials/${tutorial.id}`}
            />

            <a
              href={buildWhatsAppLink(tutorial.tutorWhatsappNumber, tutorial.title)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void recordWhatsAppBookingRequest({
                  user,
                  tutorProfileId: tutorial.tutorProfileId,
                  tutorUserId: tutorial.tutorUserId,
                  tutorName: tutorial.tutorName,
                  tutorialId: tutorial.id,
                  toast,
                });
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#F1F6FF] border border-[#BFDBFE] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Contact Tutor on WhatsApp
            </a>
          </div>

          <button
            type="button"
            onClick={() => navigate(`/tutors/${tutorial.tutorProfileId}`)}
            className="mt-2.5 w-full px-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-[#172B4D] text-sm font-semibold hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            View Tutor Profile
          </button>

          <p className="text-[11px] text-[#5A6B85] mt-4 leading-relaxed">
            Lessons, schedules, and fees are arranged directly between you and your tutor on WhatsApp.
          </p>
        </aside>
      </div>

      <Modal open={reportOpen} title="Report This Listing" onClose={() => setReportOpen(false)}>
        <form onSubmit={submitReport} className="space-y-4">
          <p className="text-sm text-[#4A5A73]">
            Tell our admin team why "{tutorial.title}" should be reviewed.
          </p>
          <textarea
            rows={4}
            required
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Describe the concern..."
            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-[#4A5A73] hover:bg-[#F3F5F8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reporting}
              className="px-5 py-2 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60"
            >
              {reporting ? 'Sending...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
