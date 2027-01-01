import React, { useEffect, useState } from 'react';
import { ArrowLeft, Award, CheckCircle2, Lock, MapPin, MessageCircle, Users } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest, buildWhatsAppLink, formatTeachingMode } from '../lib/api';
import type { PublicTutorProfileView } from '../types';
import { Avatar, EmptyState } from '../components/ui/Primitives';
import { BookingRequestButton, recordWhatsAppBookingRequest } from '../components/BookingRequestButton';
import {
  formatAcademicLevelLabel,
  formatPublicLocationLine,
  formatTutorStatusLabel,
} from '../components/ui/TutorCard';
import { applySeoMetadata, buildCanonicalUrl } from '../lib/seo';

export function TutorProfilePublicPage({ profileId }: { profileId: string }) {
  const { user, navigate, toast } = useApp();
  const [data, setData] = useState<PublicTutorProfileView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setLocked(false);
      if (profileId === 'locked') {
        if (active) {
          setLocked(true);
          setError('This tutor is currently on the Free plan. Their profile, photo, WhatsApp contact, and bookings remain hidden until they upgrade to Starter or Pro.');
          setLoading(false);
        }
        return;
      }
      try {
        const res = await apiRequest<PublicTutorProfileView>(`/api/tutors/${encodeURIComponent(profileId)}`);
        if (!active) return;
        if (res.locked) {
          setLocked(true);
          setError(res.message || 'This tutor profile is hidden on the Free plan.');
        } else {
          setData(res);
        }
      } catch (err: any) {
        if (active) {
          if (err?.status === 403) setLocked(true);
          setError(err?.message || 'Tutor profile not found.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profileId]);

  useEffect(() => {
    if (loading) return;
    if (!data || error) {
      applySeoMetadata({
        title: 'Tutor Profile Unavailable | Grobaax',
        description: 'This tutor profile could not be found on Grobaax.',
        canonicalPath: `/tutors/${encodeURIComponent(profileId)}`,
        noIndex: true,
      });
      return;
    }

    const { profile } = data;
    const publicLocation = formatPublicLocationLine(profile);
    const expertiseText = profile.expertise?.slice(0, 3).join(', ');
    const canonicalPath = `/tutors/${encodeURIComponent(profile.id)}`;

    applySeoMetadata({
      title: `${profile.fullName}${publicLocation ? ` – Tutor in ${publicLocation}` : ' – Tutor Profile'} | Grobaax`,
      description:
        profile.bio?.trim() ||
        `${profile.fullName} teaches ${expertiseText || 'school subjects and exam preparation'}${publicLocation ? ` in ${publicLocation}` : ' in Nigeria'} on Grobaax.`,
      canonicalPath,
      ogType: 'profile',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonicalUrl('/') },
              { '@type': 'ListItem', position: 2, name: 'Find Tutors', item: buildCanonicalUrl('/search') },
              { '@type': 'ListItem', position: 3, name: profile.fullName, item: buildCanonicalUrl(canonicalPath) },
            ],
          },
          {
            '@type': 'Person',
            name: profile.fullName,
            description: profile.bio || undefined,
            jobTitle: formatTutorStatusLabel(profile.academicStatus, profile.status === 'approved'),
            knowsAbout: [...(profile.expertise || []), ...(profile.examTypes || [])].filter(Boolean),
            url: buildCanonicalUrl(canonicalPath),
            ...(profile.state || profile.lga || profile.city
              ? {
                  homeLocation: {
                    '@type': 'Place',
                    address: {
                      '@type': 'PostalAddress',
                      addressLocality: profile.city || profile.lga || undefined,
                      addressRegion: profile.state || undefined,
                      addressCountry: 'NG',
                    },
                  },
                }
              : {}),
          },
        ],
      },
    });
  }, [data, loading, error, profileId]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-64 rounded-2xl bg-white border border-[#DCE6F5] animate-pulse" />
      </div>
    );
  }

  if (locked) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <button
          type="button"
          onClick={() => navigate('/search')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5A73] hover:text-[#1769E8] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Find Tutors
        </button>

        <div className="rounded-3xl bg-white border border-[#DCE6F5] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="w-16 h-16 rounded-full bg-[#E8F1FF] border border-[#BFDBFE] text-[#0B47A1] flex items-center justify-center shrink-0">
              <Lock className="w-7 h-7" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-extrabold text-[#172B4D]">Tutor Identity Hidden</h1>
              <p className="text-sm text-[#64748B] mt-0.5">Free plan · Not available for booking</p>
            </div>
          </div>

          <div className="border-t border-[#EEF3FC] pt-5 space-y-3 text-sm">
            <div>
              <h2 className="text-base font-bold text-[#172B4D]">About Me</h2>
              <p className="text-[#64748B] italic mt-1">Not available</p>
            </div>
            <div>
              <p className="text-[#334155]">
                <strong className="text-[#172B4D]">Teaching experience:</strong>{' '}
                <span className="text-[#64748B] italic">Not available</span>
              </p>
            </div>
            <div>
              <p className="text-[#334155]">
                <strong className="text-[#172B4D]">Contact &amp; booking:</strong>{' '}
                <span className="text-[#64748B] italic">Not available</span>
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F1F6FF] border border-[#BFDBFE] p-4 text-xs text-[#4A5A73] leading-relaxed">
            {error ||
              'This tutor is currently on the Free plan. Choose a subscribed tutor (Starter or Pro) to view full details, book lessons, and connect on WhatsApp.'}
          </div>

          <button
            type="button"
            onClick={() => navigate('/search')}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
          >
            Browse Subscribed Tutors
          </button>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="Tutor profile unavailable"
          description={error || 'This tutor profile could not be found.'}
          action={
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
            >
              Browse Tutors
            </button>
          }
        />
      </div>
    );
  }

  const { profile, tutorials, learnerCount, certificateCount, available } = data;
  const statusLabel = formatTutorStatusLabel(profile.academicStatus, profile.status === 'approved');
  const publicLocation = formatPublicLocationLine(profile);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <button
        type="button"
        onClick={() => navigate('/search')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5A73] hover:text-[#1769E8] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Find Tutors
      </button>

      <div className="rounded-3xl bg-white border border-[#DCE6F5] p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
          <div className="relative">
            <Avatar name={profile.fullName} src={profile.avatarUrl} size="xl" />
            {profile.status === 'approved' && (
              <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#1769E8] text-white flex items-center justify-center border-2 border-white">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">{profile.fullName}</h1>
              <span className={`text-xs font-semibold ${available ? 'text-[#0B47A1]' : 'text-[#64748B]'}`}>
                {available ? 'Available for lessons' : 'Currently unavailable'}
              </span>
            </div>
            <p className="text-sm font-semibold text-[#1769E8] mt-0.5">
              {statusLabel}
              {profile.organizationName ? ` · ${profile.organizationName}` : ''}
            </p>
            <p className="text-sm text-[#5A6B85] mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-4 h-4" /> {publicLocation}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatTeachingMode(profile.teachingMode)}</span>
              {learnerCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{learnerCount} connected learner{learnerCount === 1 ? '' : 's'}</span>
                </>
              )}
              {certificateCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Award className="w-4 h-4 text-[#1769E8]" /> {certificateCount} certificate{certificateCount === 1 ? '' : 's'} issued
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="mt-8 border-t border-[#EEF3FC] pt-6">
          <h2 className="text-base font-bold text-[#172B4D]">About Me</h2>
          <p className="text-[15px] text-[#334155] mt-2 leading-relaxed whitespace-pre-line">{profile.bio}</p>
          {profile.experience && (
            <p className="text-sm text-[#5A6B85] mt-3">
              <strong className="text-[#172B4D]">Teaching experience:</strong> {profile.experience}
            </p>
          )}
        </div>

        {(profile.educationLevels?.length || profile.examTypes?.length) && (
          <div className="mt-6 border-t border-[#EEF3FC] pt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {profile.educationLevels && profile.educationLevels.length > 0 && (
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Levels Taught</p>
                <p className="text-[#172B4D] font-medium mt-1">
                  {profile.educationLevels.map(formatAcademicLevelLabel).join(' · ')}
                </p>
              </div>
            )}
            {profile.examTypes && profile.examTypes.length > 0 && (
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Exam Preparation</p>
                <p className="text-[#172B4D] font-medium mt-1">{profile.examTypes.join(' · ')}</p>
              </div>
            )}
          </div>
        )}

        {profile.expertise.length > 0 && (
          <div className="mt-6 border-t border-[#EEF3FC] pt-6">
            <h2 className="text-base font-bold text-[#172B4D] mb-2.5">What I Teach</h2>
            <p className="text-sm text-[#334155] leading-relaxed">
              {profile.expertise.join('  ·  ')}
            </p>
          </div>
        )}

        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <BookingRequestButton
            tutorProfileId={profile.id}
            tutorUserId={profile.userId}
            tutorName={profile.fullName}
            returnPath={`/tutors/${profile.id}`}
            label="Book / Request Lessons"
            className="py-4 rounded-2xl text-base font-bold"
          />
          <a
            href={buildWhatsAppLink(profile.whatsappNumber)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void recordWhatsAppBookingRequest({
                user,
                tutorProfileId: profile.id,
                tutorUserId: profile.userId,
                tutorName: profile.fullName,
                toast,
              });
            }}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl bg-[#F1F6FF] border border-[#BFDBFE] text-[#0B47A1] text-base font-bold hover:bg-[#DCEAFE] transition-colors"
          >
            <MessageCircle className="w-5 h-5" />
            Contact Tutor on WhatsApp
          </a>
        </div>
      </div>

      {/* Available Tutorials */}
      <div className="mt-8">
        <h2 className="text-xl font-bold text-[#172B4D] mb-4">Available Tutorials</h2>
        {tutorials.length === 0 ? (
          <EmptyState
            icon={<Users className="w-6 h-6" />}
            title="No active tutorial listings right now"
            description="You can still contact this tutor directly on WhatsApp to ask about lesson availability."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tutorials.map((tut) => (
              <div
                key={tut.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col hover:border-[#60A5FA] transition-colors"
              >
                <p className="text-xs font-medium text-[#1769E8]">
                  {tut.category} <span className="text-[#94A3B8]">·</span> {formatTeachingMode(tut.teachingMode)}
                </p>
                <h3 className="text-base font-bold text-[#172B4D] mt-1">{tut.title}</h3>
                <p className="text-sm text-[#4A5A73] mt-1.5 flex-1">{tut.shortDescription}</p>
                <button
                  type="button"
                  onClick={() => navigate(`/tutorials/${tut.id}`)}
                  className="mt-4 px-4 py-2 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] cursor-pointer"
                >
                  View Tutorial
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
