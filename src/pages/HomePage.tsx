import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Calculator,
  Camera,
  ChevronLeft,
  ChevronRight,
  Code2,
  FlaskConical,
  Globe,
  GraduationCap,
  MapPin,
  Megaphone,
  Music,
  Palette,
  Plus,
  School,
  Scissors,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { TutorialCardView } from '../types';
import {
  EXAM_TYPES,
  POPULAR_ACADEMIC_SUBJECTS,
  PRIMARY_SUBJECTS,
  SECONDARY_SUBJECTS,
  VOCATIONAL_SKILLS,
  getLgasForState,
  getStateNames,
} from '../lib/locations';
import { TutorCard } from '../components/ui/TutorCard';
import { RecentCertificatesCarousel } from '../components/home/RecentCertificatesCarousel';

function getSkillIcon(name: string) {
  switch (name) {
    case 'Graphic Design':
      return Palette;
    case 'Programming':
      return Code2;
    case 'Web Development':
      return Globe;
    case 'Photography':
      return Camera;
    case 'Fashion Design':
      return Scissors;
    case 'Digital Marketing':
      return Megaphone;
    case 'Music':
      return Music;
    default:
      return Sparkles;
  }
}

const HOME_TUTOR_PREVIEW_LIMIT = 12;

export function HomePage() {
  const { navigate, user, authLoading } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedState, setSelectedState] = useState(user?.state || '');
  const [selectedLga, setSelectedLga] = useState(user?.lga || '');
  const [nearbyTutors, setNearbyTutors] = useState<TutorialCardView[]>([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [loadingNearby, setLoadingNearby] = useState(true);
  const userPickedLocationRef = useRef(false);
  const tutorCarouselRef = useRef<HTMLDivElement | null>(null);

  const scrollTutorCarousel = (direction: 'left' | 'right') => {
    const el = tutorCarouselRef.current;
    if (!el) return;
    const distance = Math.max(280, Math.round(el.clientWidth * 0.8));
    el.scrollBy({ left: direction === 'right' ? distance : -distance, behavior: 'smooth' });
  };

  const states = getStateNames();
  const lgas = selectedState ? getLgasForState(selectedState) : [];

  useEffect(() => {
    if (user?.state && !selectedState && !userPickedLocationRef.current) {
      setSelectedState(user.state);
      if (user.lga) setSelectedLga(user.lga);
    }
  }, [user?.state, user?.lga, selectedState]);

  useEffect(() => {
    let cancelled = false;
    setLoadingNearby(true);
    const hasSelectedState = Boolean(selectedState.trim());
    dataService.searchTutorials(
      hasSelectedState
        ? {
            state: selectedState.trim(),
            lga: selectedLga.trim() || undefined,
            city: selectedState === user?.state ? user?.city : undefined,
            scope: 'state',
          }
        : {
            scope: 'anywhere',
          }
    )
      .then((res) => {
        if (!cancelled) {
          const list = res.tutorials || [];
          setTotalMatching(typeof res.total === 'number' ? res.total : list.length);
          setNearbyTutors(list.slice(0, HOME_TUTOR_PREVIEW_LIMIT));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNearbyTutors([]);
          setTotalMatching(0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingNearby(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedState, selectedLga, user?.state, user?.city]);

  const handleStateChange = (nextState: string) => {
    userPickedLocationRef.current = true;
    setSelectedState(nextState);
    setSelectedLga('');
  };

  const handleViewAllDiscovery = () => {
    if (selectedState.trim()) {
      const params = new URLSearchParams();
      params.set('state', selectedState.trim());
      if (selectedLga.trim()) params.set('lga', selectedLga.trim());
      params.set('scope', 'state');
      navigate(`/search?${params.toString()}`);
      return;
    }
    navigate('/search?scope=anywhere');
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchTerm.trim()) params.set('q', searchTerm.trim());
    if (selectedState) params.set('state', selectedState);
    if (selectedLga) params.set('lga', selectedLga);
    if (selectedState) params.set('scope', 'state');
    const qs = params.toString();
    navigate(qs ? `/search?${qs}` : '/search');
  };

  const needsFirstTutorial = Boolean(
    user?.isApprovedTutor && (user.publishedTutorialCount ?? 0) === 0
  );

  return (
    <main className="bg-[#F5F8FF]">
      {/* 1. HERO SECTION */}
      <section className="bg-white border-b border-[#DCE6F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            {user?.isApprovedTutor && (
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => navigate('/tutor/add')}
                  aria-label="Add Tutorial"
                  className="group inline-flex items-center gap-3 pr-4 pl-1.5 py-1.5 rounded-full bg-[#F1F6FF] border border-[#BFDBFE] hover:bg-[#DCEAFE] hover:border-[#60A5FA] transition-colors text-left cursor-pointer"
                >
                  <span
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1769E8] text-white group-hover:bg-[#0B47A1] flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(23,105,232,0.28)] transition-colors ${
                      needsFirstTutorial ? 'ring-4 ring-[#1769E8]/20' : ''
                    }`}
                  >
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block text-sm font-extrabold text-[#172B4D]">
                      {needsFirstTutorial ? 'Add Your First Tutorial' : 'Add Tutorial'}
                    </span>
                    <span className="block text-[11px] font-medium text-[#4A5A73]">
                      {needsFirstTutorial
                        ? 'Publish a tutorial so learners can see you'
                        : 'List another subject or skill'}
                    </span>
                  </span>
                </button>
              </div>
            )}

            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1769E8]">
              <GraduationCap className="w-4 h-4" />
              <span>Find Your Tutor. Learn Better. Achieve More.</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold text-[#172B4D] tracking-tight leading-[1.08]">
              Find the Right Tutor.{' '}
              <span className="text-[#1769E8]">Prepare for Success.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#4A5A73] max-w-2xl leading-relaxed">
              Connect with experienced tutors for primary school, secondary school, JAMB, WAEC, NECO, NABTEB, Common Entrance, BECE and more.
            </p>

            {/* Prominent Search + Quick Location Selector */}
            <form
              onSubmit={handleHeroSearch}
              className="bg-[#F5F8FF] border border-[#CBD9EE] rounded-2xl p-2.5 shadow-[0_6px_24px_rgba(23,105,232,0.06)] space-y-2.5"
            >
              <div className="flex items-center gap-2.5 bg-white border border-[#DCE6F5] rounded-xl px-3.5 py-2.5">
                <Search className="w-5 h-5 text-[#1769E8] shrink-0" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="What do you want to learn or prepare for?"
                  className="w-full text-sm sm:text-[15px] text-[#172B4D] placeholder:text-[#7C8BA1] bg-transparent outline-none"
                  aria-label="What do you want to learn or prepare for?"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5 flex items-center gap-2 bg-white border border-[#DCE6F5] rounded-xl px-3 py-2">
                  <MapPin className="w-4 h-4 text-[#64748B] shrink-0" />
                  <select
                    value={selectedState}
                    onChange={(e) => handleStateChange(e.target.value)}
                    aria-label="Select State"
                    className="w-full text-sm text-[#172B4D] bg-transparent outline-none"
                  >
                    <option value="">All Nigeria (Any State)</option>
                    {states.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4 flex items-center gap-2 bg-white border border-[#DCE6F5] rounded-xl px-3 py-2">
                  <select
                    value={selectedLga}
                    onChange={(e) => setSelectedLga(e.target.value)}
                    disabled={!selectedState}
                    aria-label="Select Local Government Area"
                    className="w-full text-sm text-[#172B4D] bg-transparent outline-none disabled:text-[#94A3B8]"
                  >
                    <option value="">All LGAs</option>
                    {lgas.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="sm:col-span-3 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] transition-colors whitespace-nowrap"
                >
                  Search
                </button>
              </div>
            </form>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] transition-colors"
              >
                Find a Tutor
                <ArrowRight className="w-4 h-4" />
              </button>
              {user?.isApprovedTutor ? (
                <>
                  {needsFirstTutorial && (
                    <button
                      type="button"
                      onClick={() => navigate('/tutor/add')}
                      className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-[#DCEAFE] text-[#0B47A1] border border-[#93C5FD] text-sm font-bold hover:bg-[#BFDBFE] transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      Add Tutorial
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/tutor')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-[#0B47A1] border border-[#BFD6FA] text-sm font-bold hover:bg-[#F5F8FF] transition-colors cursor-pointer"
                  >
                    Tutor Dashboard
                  </button>
                </>
              ) : user?.tutorStatus === 'pending' ? (
                <button
                  type="button"
                  onClick={() => navigate('/profile/apply')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-[#0B47A1] border border-[#BFD6FA] text-sm font-bold hover:bg-[#F5F8FF] transition-colors"
                >
                  Application Pending
                </button>
              ) : !authLoading || user ? (
                <button
                  type="button"
                  onClick={() => navigate(user ? '/profile/apply' : '/auth?mode=register&next=/profile/apply')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-[#0B47A1] border border-[#BFD6FA] text-sm font-bold hover:bg-[#F5F8FF] transition-colors"
                >
                  Become a Tutor
                </button>
              ) : null}
            </div>
          </div>

          {/* Clean Academic Highlights Visual Panel (No cluttered overlays or stock noise) */}
          <div className="lg:col-span-5">
            <div className="bg-[#0B47A1] text-white rounded-3xl p-7 sm:p-8 shadow-[0_18px_45px_rgba(11,71,161,0.18)] space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#93C5FD]">
                    Academic Pathways
                  </p>
                  <h2 className="text-xl font-extrabold mt-1">Study with focus across Nigeria</h2>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center">
                  <School className="w-6 h-6 text-[#60A5FA]" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/search?exam=JAMB')}
                  className="text-left p-3.5 rounded-2xl bg-white/10 hover:bg-white/18 transition-colors"
                >
                  <p className="text-sm font-bold">JAMB / UTME</p>
                  <p className="text-xs text-[#DBEAFE] mt-0.5">CBT &amp; past questions</p>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/search?exam=WAEC')}
                  className="text-left p-3.5 rounded-2xl bg-white/10 hover:bg-white/18 transition-colors"
                >
                  <p className="text-sm font-bold">WAEC &amp; NECO</p>
                  <p className="text-xs text-[#DBEAFE] mt-0.5">SSCE exam coaching</p>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/search?level=primary_school')}
                  className="text-left p-3.5 rounded-2xl bg-white/10 hover:bg-white/18 transition-colors"
                >
                  <p className="text-sm font-bold">Primary &amp; BECE</p>
                  <p className="text-xs text-[#DBEAFE] mt-0.5">Strong foundations</p>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/search?exam=NABTEB')}
                  className="text-left p-3.5 rounded-2xl bg-white/10 hover:bg-white/18 transition-colors"
                >
                  <p className="text-sm font-bold">NABTEB</p>
                  <p className="text-xs text-[#DBEAFE] mt-0.5">Technical &amp; science exams</p>
                </button>
              </div>

              <div className="pt-4 border-t border-white/15 flex items-center justify-between text-xs text-[#DBEAFE]">
                <span>Free tutor search</span>
                <span>·</span>
                <span>Direct WhatsApp</span>
                <span>·</span>
                <span>36 States + FCT</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
        {/* 2. EXAMINATION PREPARATION (6 separate prominent cards) */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1769E8]">Examination Preparation</p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D] mt-1">
                Prepare with Tutors Who Know the Syllabus
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/search?level=exam_preparation')}
              className="text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] inline-flex items-center gap-1 whitespace-nowrap"
            >
              All exam tutors <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {EXAM_TYPES.map((exam) => (
              <button
                key={exam.id}
                type="button"
                onClick={() => navigate(`/search?exam=${encodeURIComponent(exam.name)}`)}
                className="group text-left bg-white rounded-2xl border border-[#DCE6F5] p-5 hover:border-[#1769E8] hover:shadow-[0_10px_28px_rgba(23,105,232,0.08)] transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="w-10 h-10 rounded-xl bg-[#F5F8FF] text-[#1769E8] flex items-center justify-center mb-3 group-hover:bg-[#1769E8] group-hover:text-white transition-colors">
                    <Award className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-[#172B4D]">{exam.name}</h3>
                  <p className="text-sm text-[#5A6B85] mt-1 leading-relaxed">{exam.description}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1769E8]">
                  Find tutors <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 3 & 4. PRIMARY SCHOOL & SECONDARY SCHOOL */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Primary School (Category A) */}
          <div className="bg-white rounded-3xl border border-[#DCE6F5] p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F5F8FF] text-[#1769E8] flex items-center justify-center">
                  <School className="w-6 h-6" />
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/search?level=primary_school')}
                  className="text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] inline-flex items-center gap-1"
                >
                  Browse all <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <h2 className="text-2xl font-extrabold text-[#172B4D] mt-4">Primary School</h2>
              <p className="text-sm text-[#5A6B85] mt-1">
                Find tutors to help primary school pupils learn better.
              </p>
              <div className="flex flex-wrap gap-2 mt-5">
                {PRIMARY_SUBJECTS.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => navigate(`/search?level=primary_school&subject=${encodeURIComponent(subj)}`)}
                    className="px-3.5 py-2 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#DCE6F5] text-xs font-semibold hover:bg-[#1769E8] hover:text-white hover:border-[#1769E8] transition-colors"
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Secondary School (Category B) */}
          <div className="bg-white rounded-3xl border border-[#DCE6F5] p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F5F8FF] text-[#1769E8] flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/search?level=secondary_school')}
                  className="text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] inline-flex items-center gap-1"
                >
                  Browse all <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <h2 className="text-2xl font-extrabold text-[#172B4D] mt-4">Secondary School</h2>
              <p className="text-sm text-[#5A6B85] mt-1">
                Find tutors for junior and senior secondary school subjects.
              </p>
              <div className="flex flex-wrap gap-2 mt-5">
                {SECONDARY_SUBJECTS.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => navigate(`/search?level=secondary_school&subject=${encodeURIComponent(subj)}`)}
                    className="px-3.5 py-2 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#DCE6F5] text-xs font-semibold hover:bg-[#1769E8] hover:text-white hover:border-[#1769E8] transition-colors"
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5. POPULAR SUBJECTS */}
        <section>
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1769E8]">Quick Search</p>
            <h2 className="text-2xl font-extrabold text-[#172B4D] mt-1">Popular Subjects</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {POPULAR_ACADEMIC_SUBJECTS.map((subject) => {
              const Icon =
                subject === 'Mathematics' || subject === 'Further Mathematics'
                  ? Calculator
                  : subject === 'Chemistry' || subject === 'Biology' || subject === 'Basic Science'
                  ? FlaskConical
                  : subject === 'Economics'
                  ? Briefcase
                  : BookOpen;
              return (
                <button
                  key={subject}
                  type="button"
                  onClick={() => navigate(`/search?subject=${encodeURIComponent(subject)}`)}
                  className="flex items-center gap-2.5 bg-white border border-[#DCE6F5] rounded-xl px-4 py-3 text-left text-sm font-semibold text-[#172B4D] hover:border-[#1769E8] hover:text-[#1769E8] transition-colors"
                >
                  <Icon className="w-4 h-4 text-[#1769E8] shrink-0" />
                  <span className="truncate">{subject}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 6. NEARBY TUTORS */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1769E8]">Location-Aware Discovery</p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D] mt-1">
                {selectedState ? `Tutors in ${selectedLga ? `${selectedLga}, ` : ''}${selectedState}` : 'Featured Academic Tutors'}
              </h2>
              <p className="text-sm text-[#5A6B85] mt-1">
                {selectedState
                  ? `Showing tutors in ${selectedState} only. Select All Nigeria to view tutors in other states.`
                  : 'Showing a preview of tutors across Nigeria. Select a state to filter or tap View all to see everyone.'}
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <select
                value={selectedState}
                onChange={(e) => handleStateChange(e.target.value)}
                aria-label="Filter nearby tutors by state"
                className="px-3.5 py-2 rounded-xl bg-white border border-[#DCE6F5] text-sm font-medium text-[#172B4D] outline-none focus:border-[#1769E8]"
              >
                <option value="">All Nigeria</option>
                {states.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleViewAllDiscovery}
                className="text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] whitespace-nowrap cursor-pointer"
              >
                {totalMatching > 0 ? `View all (${totalMatching}) →` : 'View all →'}
              </button>
            </div>
          </div>

          {loadingNearby ? (
            <div className="flex gap-4 overflow-hidden pb-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="w-[86%] sm:w-[320px] lg:w-[340px] shrink-0 h-56 bg-white rounded-2xl border border-[#DCE6F5] animate-pulse"
                />
              ))}
            </div>
          ) : nearbyTutors.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DCE6F5] p-8 text-center">
              <p className="text-base font-bold text-[#172B4D]">
                {selectedState ? `No tutors in ${selectedState} yet` : 'No tutors available yet'}
              </p>
              <p className="text-sm text-[#5A6B85] mt-1">
                {selectedState
                  ? 'Switch to All Nigeria to see available tutors from other states.'
                  : 'Check back soon as more tutors publish their profiles.'}
              </p>
              {selectedState && (
                <button
                  type="button"
                  onClick={() => handleStateChange('')}
                  className="mt-4 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
                >
                  Show All Nigeria
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-[#64748B]">
                  Swipe or scroll left and right to browse tutors
                </p>
                <div className="hidden sm:flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollTutorCarousel('left')}
                    aria-label="Scroll tutors left"
                    className="w-9 h-9 rounded-full bg-white border border-[#DCE6F5] text-[#172B4D] hover:border-[#1769E8] hover:text-[#1769E8] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollTutorCarousel('right')}
                    aria-label="Scroll tutors right"
                    className="w-9 h-9 rounded-full bg-white border border-[#DCE6F5] text-[#172B4D] hover:border-[#1769E8] hover:text-[#1769E8] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={tutorCarouselRef}
                className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-3 scroll-smooth no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0"
              >
                {nearbyTutors.map((tut) => (
                  <div
                    key={tut.id}
                    className="w-[86%] sm:w-[320px] lg:w-[340px] shrink-0 snap-start flex flex-col"
                  >
                    <div className="h-full">
                      <TutorCard
                        item={tut}
                        onViewTutor={(pid) =>
                          pid === 'locked' || tut.isLockedPreview
                            ? navigate(`/tutorials/${tut.id}`)
                            : navigate(`/tutors/${pid}`)
                        }
                        onViewTutorial={(tid) => navigate(`/tutorials/${tid}`)}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {totalMatching > 0 && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={handleViewAllDiscovery}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-white border border-[#BFD6FA] text-[#0B47A1] text-sm font-bold hover:bg-[#F1F6FF] cursor-pointer"
                  >
                    <span>
                      View all {totalMatching} tutors{selectedState ? ` in ${selectedState}` : ''}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 8. SKILLS & VOCATIONAL LEARNING (Category E — Secondary & visually quieter below academic sections) */}
        <section className="pt-4 border-t border-[#DCE6F5]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Also Available</p>
              <h2 className="text-xl font-bold text-[#172B4D] mt-0.5">Skills and Vocational Learning</h2>
              <p className="text-sm text-[#5A6B85]">
                Practical digital, creative, and everyday skills from independent tutors.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/search?level=skills_vocational')}
              className="text-sm font-semibold text-[#0B47A1] hover:text-[#1769E8] whitespace-nowrap"
            >
              Explore skills →
            </button>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {VOCATIONAL_SKILLS.map((skill) => {
              const Icon = getSkillIcon(skill);
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() => navigate(`/search?level=skills_vocational&subject=${encodeURIComponent(skill)}`)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E2E8F0] text-sm font-medium text-[#4A5A73] hover:border-[#60A5FA] hover:text-[#0B47A1] transition-colors"
                >
                  <Icon className="w-4 h-4 text-[#64748B]" />
                  <span>{skill}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 9. TUTOR CTA BANNER (Adapts once user has already applied or been approved) */}
        {user?.isApprovedTutor ? (
          <section className="bg-[#0B47A1] text-white rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-2xl">
              <div className="w-12 h-12 rounded-2xl bg-white/10 text-[#60A5FA] flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold">Manage Your Tutoring on Grobaax</h2>
                <p className="text-sm text-[#DBEAFE] mt-1.5 leading-relaxed">
                  Your tutor account is approved. Open your dashboard to manage tutorials, connected learners, exams, and certificates.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/tutor')}
              className="px-6 py-3 rounded-xl bg-white text-[#0B47A1] text-sm font-bold hover:bg-[#F5F8FF] transition-colors whitespace-nowrap shrink-0"
            >
              Open Tutor Dashboard
            </button>
          </section>
        ) : user?.tutorStatus === 'pending' ? (
          <section className="bg-[#0B47A1] text-white rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-2xl">
              <div className="w-12 h-12 rounded-2xl bg-white/10 text-[#60A5FA] flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold">Your Tutor Application Is Under Review</h2>
                <p className="text-sm text-[#DBEAFE] mt-1.5 leading-relaxed">
                  We have received your application. You will get an in-app notification as soon as it is approved.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/profile/apply')}
              className="px-6 py-3 rounded-xl bg-white text-[#0B47A1] text-sm font-bold hover:bg-[#F5F8FF] transition-colors whitespace-nowrap shrink-0"
            >
              View Status
            </button>
          </section>
        ) : !authLoading || user ? (
          <section className="bg-[#0B47A1] text-white rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-2xl">
              <div className="w-12 h-12 rounded-2xl bg-white/10 text-[#60A5FA] flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold">Want to Teach Students Near You?</h2>
                <p className="text-sm text-[#DBEAFE] mt-1.5 leading-relaxed">
                  Apply to become a Grobaax tutor for free. Share your primary school, secondary school, exam prep expertise, or practical skills with learners across Nigeria.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(user ? '/profile/apply' : '/auth?mode=register&next=/profile/apply')}
              className="px-6 py-3 rounded-xl bg-white text-[#0B47A1] text-sm font-bold hover:bg-[#F5F8FF] transition-colors whitespace-nowrap shrink-0"
            >
              Become a Tutor
            </button>
          </section>
        ) : null}

        {/* 10. RECENTLY ISSUED CERTIFICATES CAROUSEL (Home page only) */}
        <RecentCertificatesCarousel />
      </div>
    </main>
  );
}
