import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Download,
  GraduationCap,
  Loader2,
  LogOut,
  Plus,
  Settings,
  User,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest, formatDate } from '../lib/api';
import { downloadCertificatePdf } from '../lib/pdfCertificate';
import type {
  AcademicTutorStatus,
  Certificate,
  EducationLevel,
  Examination,
  LearningRecord,
  TeachingMode,
  TutorApplication,
  TutorLearnerConnection,
  TutorProfile,
} from '../types';
import { EDUCATION_LEVELS, EXAM_TYPES } from '../lib/locations';
import { LocationSelector } from '../components/ui/LocationSelector';
import { Avatar, EmptyState, ImageUploadField, StatusText } from '../components/ui/Primitives';
import { ThemeToggleCard } from '../components/ui/ThemeToggleCard';

type ProfileTab = 'overview' | 'apply' | 'learning' | 'exams' | 'certificates' | 'settings';

export function ProfilePage({ initialTab = 'overview' }: { initialTab?: ProfileTab }) {
  const { user, authLoading, navigate, logout, refreshMe, applyUserUpdate, toast } = useApp();
  const [tab, setTab] = useState<ProfileTab>(initialTab);

  // Tutor Application state
  const [latestApp, setLatestApp] = useState<TutorApplication | null>(null);
  const [tutorProfile, setTutorProfile] = useState<TutorProfile | null>(null);
  const [allowReapply, setAllowReapply] = useState(true);
  const [appForm, setAppForm] = useState({
    fullName: '',
    avatarUrl: '',
    phone: '',
    whatsappNumber: '',
    state: '',
    lga: '',
    city: '',
    location: '',
    educationLevel: 'secondary_school' as EducationLevel,
    examTypes: [] as string[],
    academicStatus: 'professional_tutor' as AcademicTutorStatus,
    portfolioUrl: '',
    bio: '',
    experience: '',
    expertise: '',
    teachingMode: 'both' as TeachingMode,
  });
  const [submittingApp, setSubmittingApp] = useState(false);

  // Learner Dashboard state
  const [connections, setConnections] = useState<TutorLearnerConnection[]>([]);
  const [learningRecords, setLearningRecords] = useState<LearningRecord[]>([]);
  const [exams, setExams] = useState<Examination[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    fullName: '',
    phone: '',
    state: '',
    lga: '',
    city: '',
    location: '',
    avatarUrl: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!user) return;
    setAppForm((prev) => ({
      ...prev,
      fullName: prev.fullName || user.fullName,
      avatarUrl: prev.avatarUrl || user.avatarUrl || '',
      phone: prev.phone || user.phone || '',
      whatsappNumber: prev.whatsappNumber || user.phone || '',
      state: prev.state || user.state || '',
      lga: prev.lga || user.lga || '',
      city: prev.city || user.city || '',
      location: prev.location || user.location || '',
    }));
    setSettingsForm({
      fullName: user.fullName,
      phone: user.phone || '',
      state: user.state || '',
      lga: user.lga || '',
      city: user.city || '',
      location: user.location || '',
      avatarUrl: user.avatarUrl || '',
    });
  }, [user]);

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    try {
      const [appRes, learnerRes] = await Promise.all([
        apiRequest<{
          latestApplication: TutorApplication | null;
          tutorProfile: TutorProfile | null;
          allowReapplyAfterRejection: boolean;
        }>('/api/tutor-applications/mine'),
        apiRequest<{
          connections: TutorLearnerConnection[];
          learningRecords: LearningRecord[];
          examinations: Examination[];
          certificates: Certificate[];
        }>('/api/learner/dashboard'),
      ]);
      setLatestApp(appRes.latestApplication);
      setTutorProfile(appRes.tutorProfile);
      setAllowReapply(appRes.allowReapplyAfterRejection);
      setConnections(learnerRes.connections);
      setLearningRecords(learnerRes.learningRecords);
      setExams(learnerRes.examinations);
      setCertificates(learnerRes.certificates);
    } catch {
      // Quiet retry
    }
  }, [user]);

  useEffect(() => {
    loadAccountData();
  }, [loadAccountData]);

  if (authLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 flex flex-col items-center justify-center gap-3 text-[#5A6B85]">
        <Loader2 className="w-6 h-6 animate-spin text-[#1769E8]" />
        <p className="text-sm font-medium">Loading your profile...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <EmptyState
          icon={<User className="w-6 h-6" />}
          title="Sign in to view your profile"
          description="Create a free account to apply as a tutor, connect with tutors, take examinations, and download certificates."
          action={
            <button
              type="button"
              onClick={() => navigate('/auth?next=/profile')}
              className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
            >
              Sign In / Create Account
            </button>
          }
        />
      </div>
    );
  }

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appForm.state || !appForm.lga || !appForm.city) {
      toast('Please select your public State, LGA, and City/Town.', 'error');
      return;
    }
    setSubmittingApp(true);
    try {
      const res = await apiRequest<{
        application: TutorApplication;
        user?: any;
        autoApproved?: boolean;
      }>('/api/tutor-applications', {
        method: 'POST',
        body: JSON.stringify({
          ...appForm,
          location: `${appForm.city}, ${appForm.lga}, ${appForm.state}`,
        }),
      });
      if (res?.user) {
        applyUserUpdate(res.user);
      }
      if (res?.autoApproved || res?.application?.status === 'approved' || res?.user?.isApprovedTutor) {
        toast('Your tutor profile is approved! Next step: add your first tutorial so learners can find you.', 'success');
        await refreshMe();
        navigate('/tutor');
        return;
      }
      toast('Tutor profile activated.', 'success');
      await refreshMe();
      await loadAccountData();
    } catch (err: any) {
      toast(err?.message || 'Unable to submit application.', 'error');
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleRespondConnection = async (id: string, decision: 'accepted' | 'declined') => {
    try {
      await apiRequest(`/api/learner/connections/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      toast(decision === 'accepted' ? 'Connected with tutor!' : 'Invitation declined.', 'success');
      await loadAccountData();
    } catch (err: any) {
      toast(err?.message || 'Action failed.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await apiRequest<{ user?: any }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(settingsForm),
      });
      if (res?.user) {
        applyUserUpdate(res.user);
      } else {
        await refreshMe();
      }
      toast('Profile updated successfully.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Could not update profile.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // Immediately save uploaded profile photo so mobile users never lose it if they navigate away
  const handlePersistAvatar = async (url: string) => {
    setSettingsForm((p) => ({ ...p, avatarUrl: url }));
    setAppForm((p) => ({ ...p, avatarUrl: url }));
    const res = await apiRequest<{ user?: any }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ avatarUrl: url }),
    });
    if (res?.user) {
      applyUserUpdate(res.user);
    } else {
      await refreshMe();
    }
    toast(url ? 'Profile photo saved.' : 'Profile photo removed.', 'success');
  };

  const pendingInvites = connections.filter((c) => c.status === 'pending' && c.initiatedBy !== 'learner').length;

  const navItems: Array<{ id: ProfileTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'My Profile', icon: <User className="w-4 h-4" /> },
    { id: 'apply', label: user.isApprovedTutor || tutorProfile?.status === 'approved' || user.tutorStatus === 'pending' || latestApp?.status === 'pending' ? 'Tutor Status' : 'Become a Tutor', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'learning', label: 'My Tutorials / Learning', icon: <BookOpen className="w-4 h-4" />, badge: pendingInvites },
    { id: 'exams', label: 'My Examinations', icon: <ClipboardCheck className="w-4 h-4" />, badge: exams.filter((e) => !e.bestResult?.passed).length },
    { id: 'certificates', label: 'My Certificates', icon: <Award className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const switchTab = (next: ProfileTab) => {
    setTab(next);
    const map: Record<ProfileTab, string> = {
      overview: '/profile',
      apply: '/profile/apply',
      learning: '/profile/learning',
      exams: '/profile/exams',
      certificates: '/profile/certificates',
      settings: '/profile/settings',
    };
    navigate(map[next]);
  };

  const mobilePageTitles: Record<ProfileTab, string> = {
    overview: 'My Profile',
    apply: user.isApprovedTutor || tutorProfile?.status === 'approved' || user.tutorStatus === 'pending' || latestApp?.status === 'pending' ? 'Tutor Status' : 'Become a Tutor',
    learning: 'My Tutorials & Learning',
    exams: 'My Examinations',
    certificates: 'My Certificates',
    settings: 'Account Settings',
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      {/* Mobile-only full-page Back Header when viewing any Profile sub-page */}
      {tab !== 'overview' && (
        <div className="lg:hidden mb-5">
          <button
            type="button"
            onClick={() => switchTab('overview')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] px-2 py-1.5 -ml-2 rounded-lg hover:bg-[#F1F6FF] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Profile</span>
          </button>
          <p className="sr-only">{mobilePageTitles[tab]}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Desktop Sidebar (always hidden on mobile so sub-pages use 100% of the screen) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-5">
          <div className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-5 flex items-center gap-3.5">
            <Avatar name={user.fullName} src={user.avatarUrl} size="lg" />
            <div className="min-w-0">
              <p className="text-base font-bold text-[#172B4D] truncate">{user.fullName}</p>
              <p className="text-xs text-[#5A6B85] truncate">{user.email}</p>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#F1F6FF] text-[#1769E8]'
                    : 'text-[#4A5A73] hover:bg-[#F3F5F8] hover:text-[#172B4D]'
                }`}
              >
                <span className="inline-flex items-center gap-3 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="text-xs font-bold text-[#1769E8] tabular-nums">{item.badge}</span>
                ) : null}
              </button>
            ))}

            {user.isApprovedTutor && (
              <div className="space-y-2 mt-3">
                <button
                  type="button"
                  onClick={() => navigate('/tutor/add')}
                  className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-[#1769E8] hover:bg-[#0B47A1] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    Add Tutorial
                  </span>
                  {(user.publishedTutorialCount ?? 0) === 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">Start</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/tutor')}
                  className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#0B47A1] bg-[#F1F6FF] border border-[#BFDBFE] hover:bg-[#DCEAFE] transition-colors cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  Open Tutor Dashboard
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#64748B] hover:bg-[#F3F5F8] hover:text-[#B91C1C] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </nav>
        </aside>

        {/* Main Content (full viewport width on mobile) */}
        <main className="lg:col-span-9 space-y-6 min-w-0">
          {tab === 'overview' && (
            <>
              {/* Mobile Profile Hub Header Card */}
              <div className="lg:hidden rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-5 flex items-center gap-4">
                <Avatar name={user.fullName} src={user.avatarUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <h1 className="text-lg font-extrabold text-[#172B4D] truncate">{user.fullName}</h1>
                  <p className="text-xs text-[#5A6B85] truncate mt-0.5">{user.email}</p>
                  {user.location && (
                    <p className="text-xs text-[#0B47A1] font-medium truncate mt-1">{user.location}</p>
                  )}
                </div>
                {user.isApprovedTutor && (
                  <button
                    type="button"
                    onClick={() => navigate('/tutor/add')}
                    aria-label="Add Tutorial"
                    title="Add Tutorial"
                    className={`w-11 h-11 rounded-full bg-[#1769E8] text-white hover:bg-[#0B47A1] flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(23,105,232,0.28)] cursor-pointer ${
                      (user.publishedTutorialCount ?? 0) === 0 ? 'ring-4 ring-[#1769E8]/20' : ''
                    }`}
                  >
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </button>
                )}
              </div>

              <div className="hidden lg:block">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">
                  Hello, {user.fullName.split(' ')[0]}
                </h1>
                <p className="text-sm text-[#5A6B85] mt-1">
                  Manage your learning progress, examinations, certificates, and tutor status.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-[#E2E8F0] p-5 bg-white">
                  <p className="text-xs font-semibold text-[#64748B]">Connected Tutorials</p>
                  <p className="text-3xl font-extrabold text-[#172B4D] mt-1 tabular-nums">{learningRecords.length}</p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] p-5 bg-white">
                  <p className="text-xs font-semibold text-[#64748B]">Assigned Exams</p>
                  <p className="text-3xl font-extrabold text-[#172B4D] mt-1 tabular-nums">{exams.length}</p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] p-5 bg-white">
                  <p className="text-xs font-semibold text-[#64748B]">Certificates Earned</p>
                  <p className="text-3xl font-extrabold text-[#1769E8] mt-1 tabular-nums">{certificates.length}</p>
                </div>
              </div>

              {user.isApprovedTutor ? (
                <div className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#172B4D] flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-[#1769E8]" /> Your tutor profile is approved
                    </h2>
                    <p className="text-sm text-[#4A5A73] mt-1">
                      <strong>Important:</strong> Add at least one tutorial so learners can find and see your listing in search results.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/tutor/add')}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add First Tutorial
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/tutor')}
                      className="px-4 py-2.5 rounded-xl bg-white border border-[#BFDBFE] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] whitespace-nowrap cursor-pointer"
                    >
                      Tutor Dashboard
                    </button>
                  </div>
                </div>
              ) : latestApp?.status === 'pending' || user.tutorStatus === 'pending' ? (
                <div className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-6">
                  <h2 className="text-base font-bold text-[#172B4D]">Tutor application pending review</h2>
                  <p className="text-sm text-[#4A5A73] mt-1">
                    {latestApp?.submittedAt ? `Submitted ${formatDate(latestApp.submittedAt)}. ` : ''}You will receive an in-app notification once an administrator approves or updates your application.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#172B4D]">Have a skill you can teach?</h2>
                    <p className="text-sm text-[#4A5A73] mt-1">
                      Apply to become a tutor for free right from your existing account.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab('apply')}
                    className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                  >
                    Become a Tutor
                  </button>
                </div>
              )}

              {/* Mobile-only full-page navigation menu list (opens dedicated full sub-pages on tap) */}
              <div className="lg:hidden space-y-3">
                <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#E2E8F0] overflow-hidden">
                  {navItems
                    .filter((item) => item.id !== 'overview')
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => switchTab(item.id)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-4 text-left hover:bg-[#F5F8FF] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-[#F1F6FF] text-[#1769E8] flex items-center justify-center shrink-0">
                            {item.icon}
                          </span>
                          <span className="text-sm font-semibold text-[#172B4D] truncate">{item.label}</span>
                        </span>
                        <span className="inline-flex items-center gap-2 shrink-0">
                          {item.badge ? (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#1769E8] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                              {item.badge}
                            </span>
                          ) : null}
                          <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                        </span>
                      </button>
                    ))}
                </div>

                {user.isApprovedTutor && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => navigate('/tutor/add')}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl text-sm font-bold text-white bg-[#1769E8] hover:bg-[#0B47A1] transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      {(user.publishedTutorialCount ?? 0) === 0 ? 'Add Your First Tutorial' : 'Add Tutorial'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/tutor')}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl text-sm font-bold text-[#0B47A1] bg-[#F1F6FF] border border-[#BFDBFE] hover:bg-[#DCEAFE] transition-colors cursor-pointer"
                    >
                      <Users className="w-4 h-4" />
                      Open Tutor Dashboard
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={logout}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </>
          )}

          {tab === 'apply' && (
            <div className="max-w-2xl">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">
                {tutorProfile?.status === 'approved' || user.isApprovedTutor || latestApp?.status === 'pending' || user.tutorStatus === 'pending'
                  ? 'Tutor Status'
                  : 'Become a Tutor'}
              </h1>
              <p className="text-sm text-[#5A6B85] mt-1">
                {tutorProfile?.status === 'approved' || user.isApprovedTutor
                  ? 'Your tutor account is active on Grobaax.'
                  : latestApp?.status === 'pending' || user.tutorStatus === 'pending'
                    ? 'Your tutor application is currently being reviewed by our team.'
                    : 'Share your knowledge with learners across Grobaax. Applying is completely free.'}
              </p>

              {tutorProfile?.status === 'approved' || user.isApprovedTutor ? (
                <div className="mt-6 rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-6 space-y-4">
                  <div className="space-y-2">
                    <p className="text-base font-bold text-[#0B47A1] flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5" /> Approved Tutor
                    </p>
                    <p className="text-sm text-[#334155]">
                      Your account is approved! <strong>Next step:</strong> Learners can only find you in search results after you publish at least one tutorial.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigate('/tutor/add')}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add Your First Tutorial
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/tutor')}
                      className="px-5 py-2.5 rounded-xl bg-white border border-[#BFDBFE] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] cursor-pointer"
                    >
                      Go to Tutor Dashboard
                    </button>
                  </div>
                </div>
              ) : tutorProfile?.status === 'suspended' ? (
                <div className="mt-6 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-6">
                  <p className="text-base font-bold text-[#B91C1C]">Tutor Profile Suspended</p>
                  <p className="text-sm text-[#7F1D1D] mt-1">
                    Your tutor profile has been suspended by an administrator. Contact support if you have questions.
                  </p>
                </div>
              ) : latestApp?.status === 'pending' ? (
                <div className="mt-6 rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-6 space-y-2">
                  <p className="text-base font-bold text-[#1769E8]">Application Status: Pending Review</p>
                  <p className="text-sm text-[#4A5A73]">
                    Your application submitted on {formatDate(latestApp.submittedAt)} is awaiting admin approval. You will be notified as soon as it is reviewed.
                  </p>
                  <div className="pt-3 border-t border-[#D8E6FF] text-sm text-[#334155] space-y-1">
                    <p><strong>Expertise:</strong> {latestApp.expertise.join(', ')}</p>
                    <p><strong>Location:</strong> {latestApp.location}</p>
                    <p><strong>WhatsApp:</strong> {latestApp.whatsappNumber}</p>
                  </div>
                </div>
              ) : (
                <>
                  {latestApp?.status === 'rejected' && (
                    <div className="mt-5 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 text-sm text-[#92400E]">
                      <p className="font-bold">Previous application was not approved</p>
                      {latestApp.adminNote && <p className="mt-1">Admin note: {latestApp.adminNote}</p>}
                      {!allowReapply && <p className="mt-1">Reapplying is currently disabled by the administrator.</p>}
                    </div>
                  )}

                  {(latestApp?.status !== 'rejected' || allowReapply) && (
                    <form onSubmit={handleSubmitApplication} className="mt-6 space-y-4 bg-white border border-[#E2E8F0] rounded-2xl p-6">
                      <div className="rounded-xl bg-[#F1F6FF] border border-[#D8E6FF] p-3.5 text-sm text-[#0B47A1] flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1769E8]" />
                        <span>Tutor accounts are approved automatically once submitted, giving you immediate access to your Tutor Dashboard.</span>
                      </div>

                      <ImageUploadField
                        label="Profile Picture"
                        value={appForm.avatarUrl}
                        onChange={handlePersistAvatar}
                        helper="PNG, JPEG, or WebP — automatically saved and optimized for fast upload."
                      />

                      <div>
                        <label className="block text-sm font-semibold text-[#172B4D] mb-1">Full Name *</label>
                        <input
                          required
                          value={appForm.fullName}
                          onChange={(e) => setAppForm((p) => ({ ...p, fullName: e.target.value }))}
                          className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                        />
                      </div>

                      <div className="p-4 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2">
                        <p className="text-xs font-bold text-[#0B47A1]">Public Tutoring Location *</p>
                        <LocationSelector
                          required
                          compact
                          value={{ state: appForm.state, lga: appForm.lga, city: appForm.city }}
                          onChange={(next) => setAppForm((p) => ({ ...p, ...next }))}
                        />
                        <p className="text-[11px] text-[#64748B]">
                          Your private home address is never requested or shown publicly—only City, LGA, and State.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-semibold text-[#172B4D] mb-1">Phone Number *</label>
                          <input
                            required
                            type="tel"
                            placeholder="+234 803 000 0000"
                            value={appForm.phone}
                            onChange={(e) => setAppForm((p) => ({ ...p, phone: e.target.value }))}
                            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-[#172B4D] mb-1">WhatsApp Number *</label>
                          <input
                            required
                            type="tel"
                            placeholder="+234 803 000 0000"
                            value={appForm.whatsappNumber}
                            onChange={(e) => setAppForm((p) => ({ ...p, whatsappNumber: e.target.value }))}
                            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                          />
                        </div>
                      </div>

                      {/* Primary Teaching Category */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-semibold text-[#172B4D] mb-1">Primary Teaching Category *</label>
                          <select
                            value={appForm.educationLevel}
                            onChange={(e) => {
                              const nextLevel = e.target.value as EducationLevel;
                              setAppForm((p) => ({
                                ...p,
                                educationLevel: nextLevel,
                              }));
                            }}
                            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm bg-white outline-none focus:border-[#1769E8]"
                          >
                            {EDUCATION_LEVELS.map((lvl) => (
                              <option key={lvl.id} value={lvl.id}>
                                {lvl.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-[#172B4D] mb-1">Tutor Status *</label>
                          <select
                            value={appForm.academicStatus}
                            onChange={(e) => setAppForm((p) => ({ ...p, academicStatus: e.target.value as AcademicTutorStatus }))}
                            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm bg-white outline-none focus:border-[#1769E8]"
                          >
                            <option value="professional_tutor">Experienced / Professional Tutor</option>
                            <option value="graduate">Graduate Tutor</option>
                            <option value="current_student">Current Student Tutor</option>
                          </select>
                        </div>
                      </div>

                      {/* Conditional: Exam Preparation Checkboxes */}
                      {(appForm.educationLevel === 'exam_preparation' || appForm.educationLevel === 'secondary_school' || appForm.educationLevel === 'primary_school') && (
                        <div className="p-4 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2.5">
                          <p className="text-xs font-bold text-[#0B47A1]">
                            Exams You Can Prepare Learners For (select all that apply)
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {EXAM_TYPES.map((ex) => {
                              const checked = appForm.examTypes.includes(ex.name);
                              return (
                                <label
                                  key={ex.id}
                                  className="flex items-center gap-2 text-xs font-medium text-[#172B4D] bg-white px-3 py-2 rounded-lg border border-[#DCE6F5] cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setAppForm((p) => ({
                                        ...p,
                                        examTypes: checked
                                          ? p.examTypes.filter((x) => x !== ex.name)
                                          : [...p.examTypes, ex.name],
                                      }))
                                    }
                                    className="accent-[#1769E8]"
                                  />
                                  <span>{ex.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Conditional: Skills Portfolio URL */}
                      {appForm.educationLevel === 'skills_vocational' && (
                        <div>
                          <label className="block text-sm font-semibold text-[#172B4D] mb-1">
                            Portfolio or Work Sample Link (optional)
                          </label>
                          <input
                            type="url"
                            placeholder="https://behance.net/yourname or https://github.com/yourname"
                            value={appForm.portfolioUrl}
                            onChange={(e) => setAppForm((p) => ({ ...p, portfolioUrl: e.target.value }))}
                            className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-sm font-semibold text-[#172B4D] mb-1">
                          {appForm.educationLevel === 'skills_vocational'
                            ? 'Skills You Teach *'
                            : 'Subjects / Courses You Teach *'}
                        </label>
                        <input
                          required
                          placeholder={
                            appForm.educationLevel === 'skills_vocational'
                              ? 'e.g. Graphic Design, Canva, Photoshop (comma-separated)'
                              : 'e.g. Mathematics, Physics, Chemistry (comma-separated)'
                          }
                          value={appForm.expertise}
                          onChange={(e) => setAppForm((p) => ({ ...p, expertise: e.target.value }))}
                          className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-[#172B4D] mb-1">Teaching Experience</label>
                        <input
                          placeholder="e.g. 5 years teaching secondary school and exam candidates"
                          value={appForm.experience}
                          onChange={(e) => setAppForm((p) => ({ ...p, experience: e.target.value }))}
                          className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-[#172B4D] mb-1">Lesson Format *</label>
                        <select
                          value={appForm.teachingMode}
                          onChange={(e) => setAppForm((p) => ({ ...p, teachingMode: e.target.value as TeachingMode }))}
                          className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm bg-white outline-none focus:border-[#1769E8]"
                        >
                          <option value="both">Both online and in-person lessons</option>
                          <option value="online">Online lessons only</option>
                          <option value="physical">In-person lessons only</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-[#172B4D] mb-1">Short Biography *</label>
                        <textarea
                          required
                          rows={4}
                          placeholder="Tell learners about your background and how you teach..."
                          value={appForm.bio}
                          onChange={(e) => setAppForm((p) => ({ ...p, bio: e.target.value }))}
                          className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submittingApp}
                        className="w-full py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {submittingApp ? 'Submitting...' : 'Submit Application'}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'learning' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">My Tutorials & Learning</h1>
                <p className="text-sm text-[#5A6B85] mt-1">Track your booking requests, accept tutor invitations, take exams, and earn certificates.</p>
              </div>

              {connections.filter((c) => c.status === 'pending' && c.initiatedBy !== 'learner').length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-base font-bold text-[#172B4D]">Pending Tutor Invitations</h2>
                  {connections
                    .filter((c) => c.status === 'pending' && c.initiatedBy !== 'learner')
                    .map((inv) => (
                      <div key={inv.id} className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-bold text-[#172B4D]">{inv.tutorName} invited you to connect</p>
                          <p className="text-xs text-[#5A6B85] mt-0.5">
                            Tutorial: {inv.tutorialTitle} · Sent {formatDate(inv.invitedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRespondConnection(inv.id, 'accepted')}
                            className="px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondConnection(inv.id, 'declined')}
                            className="px-4 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#4A5A73] text-xs font-semibold hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {connections.filter((c) => c.status === 'pending' && c.initiatedBy === 'learner').length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-base font-bold text-[#172B4D]">Sent Booking Requests</h2>
                  {connections
                    .filter((c) => c.status === 'pending' && c.initiatedBy === 'learner')
                    .map((req) => (
                      <div key={req.id} className="rounded-2xl bg-white border border-[#D8E6FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#172B4D]">{req.tutorialTitle || 'General Tutoring'}</p>
                          <p className="text-xs text-[#5A6B85] mt-0.5">
                            Tutor: {req.tutorName} · Requested {formatDate(req.invitedAt)}
                          </p>
                          {req.learnerMessage && (
                            <p className="text-xs text-[#4A5A73] mt-1.5">“{req.learnerMessage}”</p>
                          )}
                        </div>
                        <StatusText label="Awaiting Tutor Approval" tone="amber" />
                      </div>
                    ))}
                </div>
              )}

              <div>
                <h2 className="text-base font-bold text-[#172B4D] mb-3">Connected Learning Records</h2>
                {learningRecords.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen className="w-6 h-6" />}
                    title="No connected tutorials yet"
                    description="Click Book / Request Tutorial on any tutorial listing, or accept a tutor invitation, to track progress, exams, and certificates here."
                    action={
                      <button
                        type="button"
                        onClick={() => navigate('/search')}
                        className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
                      >
                        Find a Tutor
                      </button>
                    }
                  />
                ) : (
                  <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
                    {learningRecords.map((rec) => (
                      <div key={rec.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-[#172B4D]">{rec.tutorialTitle}</p>
                          <p className="text-xs text-[#5A6B85] mt-0.5">
                            Tutor: {rec.tutorName} · Connected {formatDate(rec.createdAt)}
                          </p>
                        </div>
                        <StatusText
                          label={rec.status === 'completed' ? `Completed ${formatDate(rec.completedAt)}` : 'In Progress'}
                          tone={rec.status === 'completed' ? 'blue' : 'slate'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'exams' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">My Examinations</h1>
                <p className="text-sm text-[#5A6B85] mt-1">Take assessments assigned by your tutors after completing a tutorial.</p>
              </div>
              {exams.length === 0 ? (
                <EmptyState
                  icon={<ClipboardCheck className="w-6 h-6" />}
                  title="No examinations assigned yet"
                  description="After your tutor clicks Done Tutoring, any examination they assign to you will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {exams.map((exam) => {
                    const remaining = Math.max(0, exam.maxAttempts - (exam.attemptCount || 0));
                    return (
                      <div key={exam.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-xs font-medium text-[#1769E8]">{exam.tutorialTitle}</p>
                          <h3 className="text-base font-bold text-[#172B4D] mt-0.5">{exam.title}</h3>
                          <p className="text-xs text-[#5A6B85] mt-1 tabular-nums">
                            {exam.questionCount} questions · Pass mark {exam.passMarkPercent}% · Attempts: {exam.attemptCount || 0}/{exam.maxAttempts}
                          </p>
                          {exam.bestResult && (
                            <p className={`text-xs font-semibold mt-1.5 tabular-nums ${exam.bestResult.passed ? 'text-[#0B47A1]' : 'text-[#B91C1C]'}`}>
                              Best score: {exam.bestResult.score}/{exam.bestResult.maxScore} ({exam.bestResult.percentage}%) — {exam.bestResult.passed ? 'Passed' : 'Not passed'}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(`/exams/${exam.id}`)}
                          className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                        >
                          {remaining === 0 ? 'View Result' : exam.attemptCount ? 'Retake / View' : 'Start Examination'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'certificates' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">My Certificates</h1>
                <p className="text-sm text-[#5A6B85] mt-1">Download PDF certificates and share verification IDs.</p>
              </div>
              {certificates.length === 0 ? (
                <EmptyState
                  icon={<Award className="w-6 h-6" />}
                  title="No certificates earned yet"
                  description="Pass an assigned examination or receive a manual certificate from your tutor to download it here."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {certificates.map((cert) => (
                    <div key={cert.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#1769E8]">
                          {cert.type === 'manual' ? 'Manual Award' : 'Examination Certificate'}
                        </span>
                        <StatusText
                          label={cert.status === 'valid' ? 'Valid' : 'Revoked'}
                          tone={cert.status === 'valid' ? 'blue' : 'red'}
                        />
                      </div>
                      <h3 className="text-lg font-bold text-[#172B4D] mt-2">{cert.certificateTitle}</h3>
                      <p className="text-sm text-[#4A5A73] mt-0.5">{cert.tutorialTitle}</p>
                      <p className="text-xs text-[#64748B] mt-2 font-mono tabular-nums">
                        ID: {cert.certificateNumber}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Issued by {cert.organizationName || cert.tutorName} · {formatDate(cert.issuedAt)}
                      </p>
                      <div className="mt-4 pt-4 border-t border-[#F1F5F9] flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => downloadCertificatePdf(cert)}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Download PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/verify/${cert.certificateNumber}`)}
                          className="px-4 py-2 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold hover:bg-[#DCEAFE] cursor-pointer"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">Account Settings</h1>
                <p className="text-sm text-[#5A6B85] mt-1">Keep your account details and app appearance up to date.</p>
              </div>
              <ThemeToggleCard />
              <form onSubmit={handleSaveSettings} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <ImageUploadField
                  label="Account Photo"
                  value={settingsForm.avatarUrl}
                  onChange={handlePersistAvatar}
                  helper="PNG, JPEG, or WebP — saves automatically as soon as it uploads."
                />
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Full Name</label>
                  <input
                    required
                    value={settingsForm.fullName}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Email Address</label>
                  <input
                    disabled
                    value={user.email}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F3F5F8] px-3.5 py-2.5 text-sm text-[#64748B]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Phone</label>
                  <input
                    value={settingsForm.phone}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div className="p-4 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2">
                  <p className="text-xs font-bold text-[#0B47A1]">My Location</p>
                  <LocationSelector
                    compact
                    value={{ state: settingsForm.state, lga: settingsForm.lga, city: settingsForm.city }}
                    onChange={(next) =>
                      setSettingsForm((p) => ({
                        ...p,
                        ...next,
                        location: [next.city, next.lga, next.state].filter(Boolean).join(', '),
                      }))
                    }
                  />
                  <p className="text-[11px] text-[#64748B]">
                    Changing your location updates nearby tutor suggestions without affecting your learning records or certificates.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
