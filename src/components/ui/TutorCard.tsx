import React from 'react';
import { ArrowRight, CheckCircle2, MapPin } from 'lucide-react';
import type { AcademicTutorStatus, EducationLevel, TutorialCardView } from '../../types';
import { Avatar } from './Primitives';

export function formatAcademicLevelLabel(level?: EducationLevel): string {
  switch (level) {
    case 'primary_school':
      return 'Primary School';
    case 'secondary_school':
      return 'Secondary School';
    case 'exam_preparation':
      return 'Exam Preparation';
    case 'skills_vocational':
      return 'Skills & Vocational';
    default:
      return 'Academic Tutoring';
  }
}

export function formatTutorStatusLabel(status?: AcademicTutorStatus, verified?: boolean): string {
  if (status === 'current_student') return 'Current Student Tutor';
  if (status === 'graduate') return 'Graduate Tutor';
  if (verified) return 'Approved Tutor';
  return 'Tutor';
}

export function formatPublicLocationLine(item: {
  tutorCity?: string;
  tutorLga?: string;
  tutorState?: string;
  city?: string;
  lga?: string;
  state?: string;
  tutorLocation?: string;
  location?: string;
}): string {
  const city = item.city || item.tutorCity;
  const lga = item.lga || item.tutorLga;
  const state = item.state || item.tutorState;
  const parts = [city, lga, state].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return item.tutorLocation || item.location || 'Nigeria';
}

export function formatTeachingModeLabel(mode: 'online' | 'physical' | 'both'): string {
  if (mode === 'both') return 'Online & In-person';
  if (mode === 'physical') return 'In-person';
  return 'Online';
}

export function TutorCard({
  item,
  onViewTutor,
  onViewTutorial,
  compact = false,
}: {
  item: TutorialCardView;
  onViewTutor: (tutorProfileId: string) => void;
  onViewTutorial?: (tutorialId: string) => void;
  compact?: boolean;
}) {
  const publicLocation = formatPublicLocationLine(item);
  const statusLabel = formatTutorStatusLabel(item.tutorAcademicStatus, item.tutorVerified);
  const levelLabel = formatAcademicLevelLabel(item.educationLevel);
  const modeLabel = formatTeachingModeLabel(item.teachingMode);
  const examLine =
    item.examTypes && item.examTypes.length > 0
      ? item.examTypes.slice(0, 3).join(' · ')
      : item.subject || item.category;

  const matchLabel =
    item.matchTier === 'city'
      ? 'In your city'
      : item.matchTier === 'lga'
      ? 'In your LGA'
      : item.matchTier === 'state'
      ? 'In your state'
      : '';

  return (
    <article className="bg-white rounded-2xl border border-[#DCE6F5] p-5 flex flex-col justify-between gap-4 hover:border-[#60A5FA] hover:shadow-[0_10px_28px_rgba(23,105,232,0.08)] transition-all">
      <div className="space-y-3.5">
        {/* Tutor Identity Header */}
        <div className="flex items-start gap-3.5">
          <Avatar name={item.tutorName} src={item.tutorAvatarUrl} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16px] font-bold text-[#172B4D] truncate">{item.tutorName}</h3>
              {matchLabel && (
                <span className="text-[11px] font-semibold text-[#1769E8] whitespace-nowrap shrink-0">
                  {matchLabel}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-[#0B47A1] flex items-center gap-1 mt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1769E8] shrink-0" />
              <span className="truncate">{statusLabel}</span>
            </p>
            <p className="text-xs text-[#64748B] flex items-center gap-1 mt-1 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              <span className="truncate">{publicLocation}</span>
            </p>
          </div>
        </div>

        {/* Tutorial / Subject Headline & Metadata */}
        <div className="pt-3 border-t border-[#EEF3FC]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1769E8]">
            {levelLabel} · {modeLabel}
          </p>
          {onViewTutorial ? (
            <button
              type="button"
              onClick={() => onViewTutorial(item.id)}
              className="text-left text-[15px] font-bold text-[#172B4D] hover:text-[#1769E8] transition-colors mt-1 line-clamp-1"
            >
              {item.title}
            </button>
          ) : (
            <p className="text-[15px] font-bold text-[#172B4D] mt-1 line-clamp-1">{item.title}</p>
          )}
          <p className="text-xs font-medium text-[#4A5A73] mt-1 line-clamp-1">{examLine}</p>
          {!compact && (
            <p className="text-sm text-[#5A6B85] mt-2 line-clamp-2 leading-relaxed">
              {item.shortDescription || item.tutorBio}
            </p>
          )}
        </div>
      </div>

      {/* Prominent View Tutor CTA */}
      <div className="pt-2 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onViewTutor(item.tutorProfileId)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] transition-colors whitespace-nowrap"
        >
          View Tutor
          <ArrowRight className="w-4 h-4" />
        </button>
        {onViewTutorial && (
          <button
            type="button"
            onClick={() => onViewTutorial(item.id)}
            className="px-3.5 py-2.5 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#D8E6FF] text-sm font-semibold hover:bg-[#E7F0FF] transition-colors whitespace-nowrap"
          >
            Details
          </button>
        )}
      </div>
    </article>
  );
}
