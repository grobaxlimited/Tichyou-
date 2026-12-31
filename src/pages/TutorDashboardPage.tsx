import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  Edit3,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { ApiError, apiRequest, formatDate, formatNaira, formatTeachingMode } from '../lib/api';
import { downloadCertificatePdf } from '../lib/pdfCertificate';
import type {
  Certificate,
  EducationLevel,
  Examination,
  LearningRecord,
  PaymentRecord,
  SubscriptionPlan,
  SubscriptionRecord,
  TeachingMode,
  TutorLearnerConnection,
  TutorProfile,
  Tutorial,
} from '../types';
import { EDUCATION_LEVELS, EXAM_TYPES } from '../lib/locations';
import { LocationSelector } from '../components/ui/LocationSelector';
import { EmptyState, ImageUploadField, Modal, StatusText } from '../components/ui/Primitives';
import { ThemeToggleCard } from '../components/ui/ThemeToggleCard';
import { ExamBuilderModal } from '../components/tutor/ExamBuilderModal';
import { CertificateAwardModal } from '../components/tutor/CertificateAwardModal';

export type TutorTab =
  | 'dashboard'
  | 'profile'
  | 'add'
  | 'tutorials'
  | 'learners'
  | 'examinations'
  | 'certificates'
  | 'subscription'
  | 'settings';

export function TutorDashboardPage({ initialTab = 'dashboard' }: { initialTab?: TutorTab }) {
  const { user, authLoading, navigate, logout, refreshMe, toast, categories } = useApp();
  const [tab, setTab] = useState<TutorTab>(initialTab);
  const [loading, setLoading] = useState(true);

  const [profile, setProfile] = useState<TutorProfile | null>(null);
  const [activeSub, setActiveSub] = useState<SubscriptionRecord | null>(null);
  const [stats, setStats] = useState({
    publishedTutorials: 0,
    totalTutorials: 0,
    hiddenExpiredTutorials: 0,
    learners: 0,
    completedTutorials: 0,
    examinations: 0,
    certificatesIssued: 0,
  });

  const [tutorials, setTutorials] = useState<Tutorial[]>([]);
  const [tutorialLimit, setTutorialLimit] = useState(0);
  const [tutorialsUsed, setTutorialsUsed] = useState(0);
  const [connections, setConnections] = useState<TutorLearnerConnection[]>([]);
  const [records, setRecords] = useState<LearningRecord[]>([]);
  const [exams, setExams] = useState<Examination[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [paystackConfigured, setPaystackConfigured] = useState(false);
  const [sandboxAllowed, setSandboxAllowed] = useState(false);
  const verifiedCallbackRef = React.useRef<string | null>(null);

  // Add/Edit tutorial form
  const [editingTutId, setEditingTutId] = useState<string | null>(null);
  const [tutForm, setTutForm] = useState({
    title: '',
    category: '',
    subject: '',
    educationLevel: 'secondary_school' as EducationLevel,
    examTypes: [] as string[],
    shortDescription: '',
    detailedDescription: '',
    skillsCovered: '',
    keywords: '',
    teachingMode: 'both' as TeachingMode,
    state: '',
    lga: '',
    city: '',
    location: '',
  });
  const [savingTut, setSavingTut] = useState(false);
  const [customCategoryMode, setCustomCategoryMode] = useState(false);

  // Tutor Profile form
  const [profForm, setProfForm] = useState({
    fullName: '',
    phone: '',
    whatsappNumber: '',
    location: '',
    bio: '',
    experience: '',
    expertise: '',
    teachingMode: 'both' as TeachingMode,
    organizationName: '',
    avatarUrl: '',
    logoUrl: '',
    signatureUrl: '',
  });
  const [savingProf, setSavingProf] = useState(false);

  // Learner Invite
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteTutorialId, setInviteTutorialId] = useState('');
  const [inviting, setInviting] = useState(false);

  // Exam & Certificate Modals
  const [examRecord, setExamRecord] = useState<LearningRecord | null>(null);
  const [certModal, setCertModal] = useState<{
    open: boolean;
    mode: 'examination' | 'manual';
    exam?: Examination | null;
    learner?: { userId: string; name: string } | null;
    tutorialTitle?: string;
  }>({ open: false, mode: 'manual' });

  // Subscription Checkout Modal (for Sandbox or Paystack redirect)
  const [checkoutInfo, setCheckoutInfo] = useState<{
    mode: 'paystack' | 'sandbox';
    reference: string;
    planName: string;
    amountNgn: number;
    durationDays?: number;
    authorizationUrl?: string;
    message?: string;
  } | null>(null);
  const [processingSub, setProcessingSub] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [dashRes, tutRes, learnRes, examRes, certRes, subRes] = await Promise.all([
        apiRequest('/api/tutor/dashboard'),
        apiRequest('/api/tutor/tutorials'),
        apiRequest('/api/tutor/learners'),
        apiRequest('/api/tutor/examinations'),
        apiRequest('/api/tutor/certificates'),
        apiRequest('/api/tutor/subscription'),
      ]);
      setProfile(dashRes.profile);
      setActiveSub(dashRes.activeSubscription);
      setStats(dashRes.stats);
      setTutorials(tutRes.tutorials);
      setTutorialLimit(tutRes.tutorialLimit ?? 0);
      setTutorialsUsed(tutRes.tutorialsUsed ?? tutRes.tutorials.length);
      setConnections(learnRes.connections);
      setRecords(learnRes.records);
      setExams(examRes.examinations);
      setCertificates(certRes.certificates);
      setPlans(subRes.plans);
      setPayments(subRes.payments);
      setPaystackConfigured(subRes.paystackConfigured);
      setSandboxAllowed(Boolean(subRes.sandboxAllowed));

      if (dashRes.profile) {
        const p: TutorProfile = dashRes.profile;
        setProfForm({
          fullName: p.fullName,
          phone: p.phone,
          whatsappNumber: p.whatsappNumber,
          location: p.location,
          bio: p.bio,
          experience: p.experience,
          expertise: p.expertise.join(', '),
          teachingMode: p.teachingMode,
          organizationName: p.organizationName || '',
          avatarUrl: p.avatarUrl || '',
          logoUrl: p.logoUrl || '',
          signatureUrl: p.signatureUrl || '',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Verify Paystack redirect callback if reference or trxref is in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('reference') || params.get('trxref') || '').trim();
    if (ref && user && verifiedCallbackRef.current !== ref) {
      verifiedCallbackRef.current = ref;
      apiRequest('/api/subscriptions/verify', {
        method: 'POST',
        body: JSON.stringify({ reference: ref }),
      })
        .then((res) => {
          toast(
            `Subscription active!${res.reactivatedCount > 0 ? ` ${res.reactivatedCount} tutorial(s) reactivated.` : ''}`,
            'success'
          );
          const url = new URL(window.location.href);
          url.searchParams.delete('reference');
          url.searchParams.delete('trxref');
          window.history.replaceState({}, '', url.toString());
          refreshMe();
          loadAll();
        })
        .catch((err: any) => {
          toast(err?.message || 'Unable to verify your Paystack payment yet. Please click Verify Now if you completed payment.', 'error');
        });
    }
  }, [user, refreshMe, loadAll, toast]);

  const switchTab = useCallback(
    (next: TutorTab) => {
      setTab(next);
      const routeMap: Record<TutorTab, string> = {
        dashboard: '/tutor',
        profile: '/tutor/profile',
        add: '/tutor/add',
        tutorials: '/tutor/tutorials',
        learners: '/tutor/learners',
        examinations: '/tutor/examinations',
        certificates: '/tutor/certificates',
        subscription: '/tutor/subscription',
        settings: '/tutor/settings',
      };
      navigate(routeMap[next]);
    },
    [navigate]
  );

  const goToAddTutorial = useCallback(
    (resetEditing = true) => {
      if (!activeSub) {
        toast('Please subscribe to a plan to start adding tutorials.', 'info');
        switchTab('subscription');
        return;
      }
      if (resetEditing && tutorialLimit > 0 && tutorialsUsed >= tutorialLimit) {
        toast(
          `You have reached your ${activeSub.planName} plan limit (${tutorialsUsed}/${tutorialLimit} tutorials). Upgrade to Pro to list up to 10 tutorials.`,
          'info'
        );
        switchTab('subscription');
        return;
      }
      if (resetEditing) {
        setEditingTutId(null);
        setCustomCategoryMode(false);
      }
      switchTab('add');
    },
    [activeSub, tutorialLimit, tutorialsUsed, toast, switchTab]
  );

  // Redirect direct visits to /tutor/add when not subscribed or at plan limit
  useEffect(() => {
    if (loading || !user || !profile || profile.status !== 'approved') return;
    if (tab !== 'add' || editingTutId) return;
    if (!activeSub) {
      toast('Please subscribe to a plan to start adding tutorials.', 'info');
      switchTab('subscription');
    } else if (tutorialLimit > 0 && tutorialsUsed >= tutorialLimit) {
      toast(
        `You have reached your ${activeSub.planName} plan limit (${tutorialsUsed}/${tutorialLimit} tutorials). Upgrade to Pro to list up to 10 tutorials.`,
        'info'
      );
      switchTab('subscription');
    }
  }, [loading, user, profile, tab, editingTutId, activeSub, tutorialLimit, tutorialsUsed, toast, switchTab]);

  if (authLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center text-sm font-medium text-[#5A6B85]">
        Loading Tutor Dashboard...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <EmptyState
          icon={<LayoutDashboard className="w-6 h-6" />}
          title="Sign in to access the Tutor Dashboard"
          description="Apply for a tutor account or sign in to manage your tutorials, learners, exams, and certificates."
          action={
            <button
              type="button"
              onClick={() => navigate('/auth?next=/tutor')}
              className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer"
            >
              Sign In
            </button>
          }
        />
      </div>
    );
  }

  if (!loading && (!profile || profile.status !== 'approved')) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title={profile?.status === 'suspended' ? 'Tutor profile suspended' : 'Tutor approval required'}
          description={
            profile?.status === 'suspended'
              ? 'Your tutor profile is currently suspended by an administrator. Contact support for help.'
              : 'Submit a free tutor application from your profile first. Once approved by our admin team, you can access the Tutor Dashboard.'
          }
          action={
            <button
              type="button"
              onClick={() => navigate('/profile/apply')}
              className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer"
            >
              Go to Become a Tutor
            </button>
          }
        />
      </div>
    );
  }

  const handleSaveTutorial = async (desiredStatus: 'published' | 'draft') => {
    setSavingTut(true);
    try {
      if (editingTutId) {
        await apiRequest(`/api/tutor/tutorials/${editingTutId}`, {
          method: 'PUT',
          body: JSON.stringify(tutForm),
        });
        if (desiredStatus === 'published') {
          await apiRequest(`/api/tutor/tutorials/${editingTutId}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'published' }),
          });
        }
        toast('Tutorial updated successfully.', 'success');
      } else {
        await apiRequest('/api/tutor/tutorials', {
          method: 'POST',
          body: JSON.stringify({ ...tutForm, status: desiredStatus }),
        });
        toast(
          desiredStatus === 'published'
            ? 'Tutorial published! Learners can now discover it.'
            : 'Draft saved.',
          'success'
        );
      }
      setEditingTutId(null);
      setCustomCategoryMode(false);
      setTutForm({
        title: '',
        category: '',
        subject: '',
        educationLevel: profile?.educationLevels?.[0] || 'secondary_school',
        examTypes: [],
        shortDescription: '',
        detailedDescription: '',
        skillsCovered: '',
        keywords: '',
        teachingMode: 'both',
        state: profile?.state || '',
        lga: profile?.lga || '',
        city: profile?.city || '',
        location: profile?.location || '',
      });
      switchTab('tutorials');
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SUBSCRIPTION_REQUIRED') {
        toast('Please subscribe to a plan to start adding tutorials.', 'info');
        switchTab('subscription');
      } else if (err instanceof ApiError && err.code === 'TUTORIAL_LIMIT_REACHED') {
        toast(err.message || 'You have reached your plan tutorial limit. Upgrade to Pro to list more.', 'info');
        switchTab('subscription');
      } else {
        toast(err instanceof Error ? err.message : 'Unable to save tutorial.', 'error');
      }
    } finally {
      setSavingTut(false);
    }
  };

  const handleToggleTutStatus = async (tut: Tutorial) => {
    const target = tut.status === 'published' ? 'unpublished' : 'published';
    try {
      await apiRequest(`/api/tutor/tutorials/${tut.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: target }),
      });
      toast(target === 'published' ? 'Tutorial published.' : 'Tutorial unpublished.', 'success');
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SUBSCRIPTION_REQUIRED') {
        toast('Please activate a subscription plan to publish tutorials.', 'info');
        switchTab('subscription');
      } else if (err instanceof ApiError && err.code === 'TUTORIAL_LIMIT_REACHED') {
        toast(err.message || 'You have reached your plan tutorial limit. Upgrade to Pro to publish more.', 'info');
        switchTab('subscription');
      } else {
        toast(err instanceof Error ? err.message : 'Action failed.', 'error');
      }
    }
  };

  const handleDeleteTut = async (id: string) => {
    try {
      await apiRequest(`/api/tutor/tutorials/${id}`, { method: 'DELETE' });
      toast('Tutorial deleted.', 'info');
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Delete failed.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProf(true);
    try {
      await apiRequest('/api/tutor/profile', {
        method: 'PUT',
        body: JSON.stringify(profForm),
      });
      toast('Tutor profile & certificate branding saved.', 'success');
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Save failed.', 'error');
    } finally {
      setSavingProf(false);
    }
  };

  const handleInviteLearner = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    try {
      await apiRequest('/api/tutor/learners/invite', {
        method: 'POST',
        body: JSON.stringify({ learnerEmail: inviteEmail, tutorialId: inviteTutorialId || undefined }),
      });
      toast('Invitation sent to learner.', 'success');
      setInviteEmail('');
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Could not send invitation.', 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleDoneTutoring = async (record: LearningRecord) => {
    try {
      await apiRequest(`/api/tutor/learners/${record.id}/complete`, { method: 'POST' });
      toast(`Marked "${record.tutorialTitle}" with ${record.learnerName} as completed. Examination unlocked!`, 'success');
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Action failed.', 'error');
    }
  };

  const handleRespondBookingRequest = async (id: string, decision: 'accepted' | 'declined') => {
    try {
      await apiRequest(`/api/tutor/learners/requests/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      toast(
        decision === 'accepted'
          ? 'Learner added to your connected learners!'
          : 'Booking request declined.',
        'success'
      );
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Could not update booking request.', 'error');
    }
  };

  const handleSelectPlan = async (planId: string) => {
    setProcessingSub(true);
    try {
      const res = await apiRequest('/api/subscriptions/initialize', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      });
      setCheckoutInfo(res);
    } catch (err: any) {
      toast(err?.message || 'Could not start subscription checkout.', 'error');
    } finally {
      setProcessingSub(false);
    }
  };

  const handleVerifyPayment = async (reference: string) => {
    setProcessingSub(true);
    try {
      const res = await apiRequest('/api/subscriptions/verify', {
        method: 'POST',
        body: JSON.stringify({ reference }),
      });
      setCheckoutInfo(null);
      toast(
        `Subscription activated!${res.reactivatedCount > 0 ? ` ${res.reactivatedCount} tutorial(s) reactivated automatically.` : ''}`,
        'success'
      );
      await refreshMe();
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Payment verification failed.', 'error');
    } finally {
      setProcessingSub(false);
    }
  };

  const incomingRequests = connections.filter((c) => c.status === 'pending' && c.initiatedBy === 'learner');
  const outgoingInvites = connections.filter((c) => c.status === 'pending' && c.initiatedBy !== 'learner');

  const navItems: Array<{ id: TutorTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
    { id: 'add', label: 'Add Tutorial', icon: <Plus className="w-4 h-4" /> },
    { id: 'tutorials', label: 'My Tutorials', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'learners', label: 'My Learners', icon: <Users className="w-4 h-4" />, badge: incomingRequests.length },
    { id: 'examinations', label: 'Examinations', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'certificates', label: 'Certificates', icon: <Award className="w-4 h-4" /> },
    { id: 'subscription', label: 'Subscription', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const statusTone = (status: Tutorial['status']) => {
    if (status === 'published') return { label: 'Published', tone: 'blue' as const };
    if (status === 'inactive_expired') return { label: 'Hidden (Expired)', tone: 'amber' as const };
    if (status === 'suspended') return { label: 'Suspended by Admin', tone: 'red' as const };
    if (status === 'draft') return { label: 'Draft', tone: 'slate' as const };
    return { label: 'Unpublished', tone: 'slate' as const };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 space-y-1">
          <div className="px-4 pb-3 mb-2 border-b border-[#E2E8F0]">
            <p className="text-xs font-semibold text-[#1769E8]">Tutor Workspace</p>
            <p className="text-sm font-bold text-[#172B4D] truncate mt-0.5">{profile?.fullName || user.fullName}</p>
          </div>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'add') {
                  goToAddTutorial(true);
                  return;
                }
                switchTab(item.id);
              }}
              className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#F1F6FF] text-[#1769E8]'
                  : 'text-[#4A5A73] hover:bg-[#F3F5F8] hover:text-[#172B4D]'
              }`}
            >
              <span className="inline-flex items-center gap-3">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge ? (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#1769E8] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#64748B] hover:bg-[#F3F5F8] hover:text-[#B91C1C] cursor-pointer mt-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </aside>

        {/* Content */}
        <main className="lg:col-span-9 space-y-6">
          {tab === 'dashboard' && (
            <>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">Tutor Dashboard</h1>
                <p className="text-sm text-[#5A6B85] mt-1">Manage your tutoring activities, learners, exams, and certificates.</p>
              </div>

              <div className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#1769E8] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-base font-bold text-[#172B4D]">Your profile is approved!</p>
                    <p className="text-sm text-[#4A5A73] mt-0.5">
                      {activeSub
                        ? `${activeSub.planName} subscription active until ${formatDate(activeSub.expiresAt)}.`
                        : 'Subscribe whenever you are ready to publish tutorials.'}
                    </p>
                  </div>
                </div>
                {!activeSub ? (
                  <button
                    type="button"
                    onClick={() => switchTab('subscription')}
                    className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                  >
                    Subscribe Now
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => goToAddTutorial(true)}
                    className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                  >
                    Add Tutorial
                  </button>
                )}
              </div>

              {stats.hiddenExpiredTutorials > 0 && (
                <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#92400E]">
                  <span>
                    {stats.hiddenExpiredTutorials} tutorial{stats.hiddenExpiredTutorials === 1 ? ' is' : 's are'} preserved but hidden because your subscription expired. Renew to reactivate automatically.
                  </span>
                  <button
                    type="button"
                    onClick={() => switchTab('subscription')}
                    className="px-4 py-1.5 rounded-lg bg-[#1769E8] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Renew Plan
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  ['Published Tutorials', stats.publishedTutorials],
                  ['Connected Learners', stats.learners],
                  ['Completed Tutorials', stats.completedTutorials],
                  ['Examinations', stats.examinations],
                  ['Certificates Issued', stats.certificatesIssued],
                  ['Total Listings', stats.totalTutorials],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                    <p className="text-xs font-semibold text-[#64748B]">{label}</p>
                    <p className="text-2xl font-extrabold text-[#172B4D] mt-1 tabular-nums">{val}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'add' && (
            <div className="max-w-2xl space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">
                  {editingTutId ? 'Edit Tutorial' : 'Add Tutorial'}
                </h1>
                <p className="text-sm text-[#5A6B85] mt-1">
                  {activeSub && tutorialLimit > 0
                    ? `Using ${tutorialsUsed} of ${tutorialLimit} tutorial slots on your ${activeSub.planName} plan. You can add any subject or skill.`
                    : 'Create and publish tutorials under your active subscription. You can add any subject or skill.'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Tutorial Title *</label>
                  <input
                    required
                    value={tutForm.title}
                    onChange={(e) => setTutForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Beginner Fashion Design & Sewing"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Education Level *</label>
                    <select
                      value={tutForm.educationLevel}
                      onChange={(e) => setTutForm((p) => ({ ...p, educationLevel: e.target.value as EducationLevel }))}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    >
                      {EDUCATION_LEVELS.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Subject / Category *</label>
                    {(() => {
                      const matchedCat = categories.find(
                        (c) => c.name.toLowerCase() === tutForm.category.trim().toLowerCase()
                      );
                      const showCustomInput =
                        customCategoryMode || (Boolean(tutForm.category.trim()) && !matchedCat);
                      const levelMatches = categories.filter(
                        (c) => c.educationLevel === tutForm.educationLevel
                      );
                      const otherCats = categories.filter(
                        (c) => c.educationLevel !== tutForm.educationLevel
                      );

                      return (
                        <div className="space-y-2">
                          <select
                            required={!showCustomInput}
                            value={showCustomInput ? '__custom__' : (matchedCat?.name || '')}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                setCustomCategoryMode(true);
                                setTutForm((p) => ({ ...p, category: '', subject: '' }));
                              } else {
                                setCustomCategoryMode(false);
                                setTutForm((p) => ({ ...p, category: val, subject: val }));
                              }
                            }}
                            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                          >
                            <option value="">Select a category...</option>
                            {levelMatches.length > 0 && (
                              <optgroup label="Recommended for this level">
                                {levelMatches.map((c) => (
                                  <option key={c.id} value={c.name}>
                                    {c.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {otherCats.length > 0 && (
                              <optgroup label={levelMatches.length > 0 ? 'All other categories' : 'All categories'}>
                                {otherCats.map((c) => (
                                  <option key={c.id} value={c.name}>
                                    {c.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <option value="__custom__">+ Other (type custom subject / skill)</option>
                          </select>

                          {showCustomInput && (
                            <input
                              required
                              type="text"
                              value={tutForm.category}
                              onChange={(e) =>
                                setTutForm((p) => ({ ...p, category: e.target.value, subject: e.target.value }))
                              }
                              placeholder="Enter custom subject or skill"
                              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                            />
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {(tutForm.educationLevel === 'exam_preparation' || tutForm.educationLevel === 'secondary_school' || tutForm.educationLevel === 'primary_school') && (
                  <div className="p-3.5 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2">
                    <p className="text-xs font-bold text-[#0B47A1]">Exam Types (optional)</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {EXAM_TYPES.map((ex) => {
                        const checked = tutForm.examTypes.includes(ex.name);
                        return (
                          <label key={ex.id} className="flex items-center gap-2 text-xs font-medium text-[#172B4D] bg-white px-2.5 py-1.5 rounded-lg border border-[#DCE6F5] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setTutForm((p) => ({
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

                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Lesson Format *</label>
                  <select
                    value={tutForm.teachingMode}
                    onChange={(e) => setTutForm((p) => ({ ...p, teachingMode: e.target.value as TeachingMode }))}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  >
                    <option value="both">Online &amp; In-person</option>
                    <option value="online">Online only</option>
                    <option value="physical">In-person only</option>
                  </select>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2">
                  <p className="text-xs font-bold text-[#0B47A1]">Public Tutoring Location (City, LGA, State)</p>
                  <LocationSelector
                    compact
                    value={{ state: tutForm.state, lga: tutForm.lga, city: tutForm.city }}
                    onChange={(next) =>
                      setTutForm((p) => ({
                        ...p,
                        ...next,
                        location: [next.city, next.lga, next.state].filter(Boolean).join(', '),
                      }))
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Short Description *</label>
                  <textarea
                    rows={2}
                    required
                    value={tutForm.shortDescription}
                    onChange={(e) => setTutForm((p) => ({ ...p, shortDescription: e.target.value }))}
                    placeholder="A quick summary learners see in search results..."
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Detailed Description</label>
                  <textarea
                    rows={4}
                    value={tutForm.detailedDescription}
                    onChange={(e) => setTutForm((p) => ({ ...p, detailedDescription: e.target.value }))}
                    placeholder="Who this tutorial is for, teaching style, and what to expect..."
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Skills or Topics Covered</label>
                  <input
                    value={tutForm.skillsCovered}
                    onChange={(e) => setTutForm((p) => ({ ...p, skillsCovered: e.target.value }))}
                    placeholder="Comma-separated, e.g. Pattern drafting, Machine setup, Finishing"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Search Keywords (optional)</label>
                  <input
                    value={tutForm.keywords}
                    onChange={(e) => setTutForm((p) => ({ ...p, keywords: e.target.value }))}
                    placeholder="Comma-separated keywords to help learners find you"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    disabled={savingTut}
                    onClick={() => handleSaveTutorial('published')}
                    className="px-6 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
                  >
                    {savingTut ? 'Saving...' : editingTutId ? 'Save & Publish' : 'Publish Tutorial'}
                  </button>
                  <button
                    type="button"
                    disabled={savingTut}
                    onClick={() => handleSaveTutorial('draft')}
                    className="px-5 py-3 rounded-xl bg-[#F3F5F8] text-[#172B4D] text-sm font-semibold hover:bg-[#E2E8F0] disabled:opacity-60 cursor-pointer"
                  >
                    Save as Draft
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'tutorials' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-[#172B4D]">My Tutorials</h1>
                  <p className="text-sm text-[#5A6B85] mt-1">Manage all your tutorial listings.</p>
                </div>
                <button
                  type="button"
                  onClick={() => goToAddTutorial(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add Tutorial
                </button>
              </div>

              {activeSub && tutorialLimit > 0 && (
                <div className="rounded-2xl border border-[#D8E6FF] bg-[#F1F6FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0B47A1]">
                      <span>{activeSub.planName} Plan Allowance</span>
                      <span className="tabular-nums">
                        {tutorialsUsed} / {tutorialLimit} tutorials used
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full rounded-full bg-[#DCEAFE] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1769E8] transition-all"
                        style={{ width: `${Math.min(100, (tutorialsUsed / Math.max(1, tutorialLimit)) * 100)}%` }}
                      />
                    </div>
                  </div>
                  {tutorialsUsed >= tutorialLimit && (
                    <button
                      type="button"
                      onClick={() => switchTab('subscription')}
                      className="px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                    >
                      Upgrade Plan
                    </button>
                  )}
                </div>
              )}

              {tutorials.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="w-6 h-6" />}
                  title="No tutorials yet"
                  description="Subscribe to a plan first to start adding and publishing your tutorials."
                  action={
                    <button
                      type="button"
                      onClick={() => goToAddTutorial(true)}
                      className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer"
                    >
                      Add First Tutorial
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {tutorials.map((tut) => {
                    const st = statusTone(tut.status);
                    return (
                      <div key={tut.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-[#1769E8]">{tut.category}</span>
                            <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                            <span className="text-[#5A6B85]">{formatTeachingMode(tut.teachingMode)}</span>
                            <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                            <StatusText label={st.label} tone={st.tone} />
                          </div>
                          <h3 className="text-base font-bold text-[#172B4D] mt-1">{tut.title}</h3>
                          <p className="text-xs text-[#5A6B85] mt-0.5 line-clamp-1">{tut.shortDescription}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTutId(tut.id);
                              setTutForm({
                                title: tut.title,
                                category: tut.category,
                                subject: tut.subject || tut.category,
                                educationLevel: tut.educationLevel || 'secondary_school',
                                examTypes: tut.examTypes || [],
                                shortDescription: tut.shortDescription,
                                detailedDescription: tut.detailedDescription,
                                skillsCovered: tut.skillsCovered.join(', '),
                                keywords: tut.keywords.join(', '),
                                teachingMode: tut.teachingMode,
                                state: tut.state || profile?.state || '',
                                lga: tut.lga || profile?.lga || '',
                                city: tut.city || profile?.city || '',
                                location: tut.location,
                              });
                              switchTab('add');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F5F8] text-[#172B4D] text-xs font-semibold hover:bg-[#E2E8F0] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          {tut.status !== 'suspended' && (
                            <button
                              type="button"
                              onClick={() => handleToggleTutStatus(tut)}
                              className="px-3 py-1.5 rounded-lg bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold hover:bg-[#DCEAFE] cursor-pointer"
                            >
                              {tut.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteTut(tut.id)}
                            aria-label="Delete tutorial"
                            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'learners' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">My Learners</h1>
                <p className="text-sm text-[#5A6B85] mt-1">
                  Invite learners by their Grobaax account email to track completion, assign examinations, and issue certificates.
                </p>
              </div>

              <form onSubmit={handleInviteLearner} className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-5 flex flex-col md:flex-row gap-3 items-stretch md:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Learner Email Address *</label>
                  <input
                    required
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="learner@example.com"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div className="md:w-64">
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">Tutorial (optional)</label>
                  <select
                    value={inviteTutorialId}
                    onChange={(e) => setInviteTutorialId(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  >
                    <option value="">General Tutoring</option>
                    {tutorials.map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {inviting ? 'Sending...' : 'Send Invitation'}
                </button>
              </form>

              {/* Incoming Learner Booking & WhatsApp Requests */}
              <div className="space-y-3">
                <h2 className="text-base font-bold text-[#172B4D]">
                  Incoming Booking &amp; WhatsApp Requests ({incomingRequests.length})
                </h2>
                {incomingRequests.length === 0 ? (
                  <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#243350] bg-transparent px-5 py-4 text-xs text-[#5A6B85]">
                    No pending requests right now. When a signed-in learner taps <strong>Book / Request Tutorial</strong> or <strong>Contact Tutor on WhatsApp</strong> on your listing, they appear here for your approval.
                  </div>
                ) : (
                  incomingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172B4D]">
                          {req.learnerName}{' '}
                          <span className="font-normal text-[#5A6B85]">({req.learnerEmail})</span>
                        </p>
                        <p className="text-xs text-[#0B47A1] font-medium mt-0.5">
                          Requested: {req.tutorialTitle || 'General Tutoring'} · {formatDate(req.invitedAt)}
                        </p>
                        {req.learnerMessage && (
                          <p className="text-xs text-[#334155] mt-2 bg-white border border-[#DCE6F5] rounded-xl px-3 py-2">
                            “{req.learnerMessage}”
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRespondBookingRequest(req.id, 'accepted')}
                          className="px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                        >
                          Accept Learner
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondBookingRequest(req.id, 'declined')}
                          className="px-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-[#4A5A73] text-xs font-semibold hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Learning Records */}
              <div>
                <h2 className="text-base font-bold text-[#172B4D] mb-3">Connected Learners</h2>
                {records.length === 0 ? (
                  <EmptyState
                    icon={<Users className="w-6 h-6" />}
                    title="No connected learners yet"
                    description="Accept a learner's booking request above or invite a learner by email. Once connected, you can mark tutoring done, assign an exam, and issue certificates."
                  />
                ) : (
                  <div className="space-y-3">
                    {records.map((rec) => (
                      <div key={rec.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[#172B4D]">{rec.learnerName}</p>
                            <span className="text-[#94A3B8]">·</span>
                            <StatusText
                              label={rec.status === 'completed' ? 'Completed' : 'In Progress'}
                              tone={rec.status === 'completed' ? 'blue' : 'slate'}
                            />
                          </div>
                          <p className="text-xs text-[#5A6B85] mt-0.5">
                            {rec.tutorialTitle}
                            {rec.completedAt ? ` · Finished ${formatDate(rec.completedAt)}` : ''}
                          </p>
                          {rec.status === 'active' && (
                            <p className="text-[11px] text-[#64748B] mt-1">
                              Finished teaching? Click <strong>Done Tutoring</strong> to unlock the learner’s examination.
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {rec.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => handleDoneTutoring(rec)}
                              className="px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                            >
                              Done Tutoring
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setExamRecord(rec)}
                              className="px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                            >
                              Create Examination
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setCertModal({
                                open: true,
                                mode: 'manual',
                                learner: { userId: rec.learnerUserId, name: rec.learnerName },
                                tutorialTitle: rec.tutorialTitle,
                              })
                            }
                            className="px-4 py-2.5 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold hover:bg-[#DCEAFE] cursor-pointer"
                          >
                            Manual Certificate
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pending Sent Invitations */}
              {outgoingInvites.length > 0 && (
                <div>
                  <h2 className="text-base font-bold text-[#172B4D] mb-2">Pending Sent Invitations</h2>
                  <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
                    {outgoingInvites.map((c) => (
                      <div key={c.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                        <span className="text-[#334155]">
                          <strong>{c.learnerName}</strong> ({c.learnerEmail}) · {c.tutorialTitle}
                        </span>
                        <StatusText label="Awaiting Acceptance" tone="amber" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'examinations' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">Examinations</h1>
                <p className="text-sm text-[#5A6B85] mt-1">
                  Create up to 10-question assessments after clicking "Done Tutoring" on a learner in My Learners.
                </p>
              </div>
              {exams.length === 0 ? (
                <EmptyState
                  icon={<ClipboardCheck className="w-6 h-6" />}
                  title="No examinations created yet"
                  description="Go to My Learners, mark a learner as Done Tutoring, and assign an examination."
                  action={
                    <button
                      type="button"
                      onClick={() => switchTab('learners')}
                      className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer"
                    >
                      Open My Learners
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {exams.map((exam) => (
                    <div key={exam.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-[#1769E8]">{exam.learnerName} · {exam.tutorialTitle}</p>
                        <h3 className="text-base font-bold text-[#172B4D] mt-0.5">{exam.title}</h3>
                        <p className="text-xs text-[#5A6B85] mt-1 tabular-nums">
                          {exam.questionCount} questions · Pass mark {exam.passMarkPercent}% · Attempts: {exam.attemptCount || 0}/{exam.maxAttempts}
                        </p>
                        {exam.bestResult ? (
                          <p className={`text-xs font-semibold mt-1 tabular-nums ${exam.bestResult.passed ? 'text-[#0B47A1]' : 'text-[#B91C1C]'}`}>
                            Best score: {exam.bestResult.score}/{exam.bestResult.maxScore} ({exam.bestResult.percentage}%) — {exam.bestResult.passed ? 'Passed' : 'Not passed'}
                          </p>
                        ) : (
                          <p className="text-xs text-[#64748B] mt-1">Awaiting learner submission</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {exam.bestResult?.passed && !exam.hasCertificate && exam.certificateEnabled && (
                          <button
                            type="button"
                            onClick={() =>
                              setCertModal({
                                open: true,
                                mode: 'examination',
                                exam,
                              })
                            }
                            className="px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                          >
                            Award Certificate
                          </button>
                        )}
                        {exam.hasCertificate && (
                          <StatusText label="Certificate Issued" tone="blue" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'certificates' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-[#172B4D]">Certificates</h1>
                  <p className="text-sm text-[#5A6B85] mt-1">
                    Issue examination-verified or manual certificates with your logo, signature, and Grobaax verification QR code.
                  </p>
                </div>
                {connections.some((c) => c.status === 'accepted') && (
                  <button
                    type="button"
                    onClick={() => setCertModal({ open: true, mode: 'manual' })}
                    className="px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                  >
                    Award Manual Certificate
                  </button>
                )}
              </div>

              {certificates.length === 0 ? (
                <EmptyState
                  icon={<Award className="w-6 h-6" />}
                  title="No certificates issued yet"
                  description="Certificates you award to learners appear here with instant PDF downloads and verification codes."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {certificates.map((cert) => (
                    <div key={cert.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1769E8]">
                          {cert.type === 'manual' ? 'Manual Award' : 'Examination Certificate'}
                        </span>
                        <StatusText
                          label={cert.status === 'valid' ? 'Valid' : 'Revoked'}
                          tone={cert.status === 'valid' ? 'blue' : 'red'}
                        />
                      </div>
                      <h3 className="text-base font-bold text-[#172B4D] mt-2">{cert.learnerName}</h3>
                      <p className="text-sm text-[#4A5A73]">{cert.tutorialTitle}</p>
                      <p className="text-xs font-mono text-[#64748B] mt-2 tabular-nums">ID: {cert.certificateNumber}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">Issued {formatDate(cert.issuedAt)}</p>
                      <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => downloadCertificatePdf(cert)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Download PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/verify/${cert.certificateNumber}`)}
                          className="px-3 py-2 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold cursor-pointer"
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

          {tab === 'subscription' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">Choose a Subscription Plan</h1>
                <p className="text-sm text-[#5A6B85] mt-1">
                  Subscribe to start adding tutorials. Choose Starter (up to 5 tutorials in 30 days) or Pro (up to 10 tutorials in 30 days).
                </p>
              </div>

              {activeSub && (
                <div className="rounded-2xl bg-[#F1F6FF] border border-[#60A5FA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#0B47A1] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" /> Active: {activeSub.planName} Plan ({formatNaira(activeSub.priceNgn)})
                    </p>
                    <p className="text-xs text-[#334155] mt-0.5">
                      Valid until {formatDate(activeSub.expiresAt)} · Renewing early adds time onto your current expiration date.
                    </p>
                    {tutorialLimit > 0 && (
                      <div className="mt-3 max-w-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#0B47A1]">
                          <span>Tutorial slots used</span>
                          <span className="tabular-nums">
                            {tutorialsUsed} / {tutorialLimit}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full rounded-full bg-[#DCEAFE] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#1769E8] transition-all"
                            style={{ width: `${Math.min(100, (tutorialsUsed / Math.max(1, tutorialLimit)) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {!paystackConfigured && sandboxAllowed && (
                <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 text-xs text-[#92400E]">
                  <strong>Sandbox Payment Mode:</strong> Live Paystack secret key (<code className="font-mono">PAYSTACK_SECRET_KEY</code>) is not yet configured in local development. You can test the backend-verified subscription workflow safely with no real charge.
                </div>
              )}
              {!paystackConfigured && !sandboxAllowed && (
                <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-xs text-[#991B1B]">
                  <strong>Live Payment Setup Required:</strong> Online Paystack payments are temporarily unavailable until the live gateway key is enabled on the server.
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl">
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    className={`rounded-2xl p-6 flex flex-col bg-white ${
                      plan.isRecommended
                        ? 'border-2 border-[#1769E8] shadow-sm'
                        : 'border border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-lg font-bold text-[#172B4D]">{plan.name}</h3>
                      {plan.isRecommended && (
                        <span className="text-xs font-bold text-[#1769E8]">Most Popular</span>
                      )}
                    </div>
                    <p className="text-3xl font-extrabold text-[#172B4D] font-mono tabular-nums mt-1">
                      {formatNaira(plan.priceNgn)}
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">per {plan.durationDays} days</p>
                    <p className="text-sm font-bold text-[#1769E8] mt-2">
                      Up to {plan.maxTutorials || 5} tutorials
                    </p>

                    <ul className="mt-5 space-y-2.5 flex-1">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-xs text-[#334155]">
                          <CheckCircle2 className="w-4 h-4 text-[#1769E8] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      disabled={processingSub}
                      onClick={() => handleSelectPlan(plan.id)}
                      className={`mt-6 w-full py-3 rounded-xl text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer ${
                        plan.isRecommended
                          ? 'bg-[#1769E8] text-white hover:bg-[#0B47A1]'
                          : 'bg-[#F1F6FF] text-[#0B47A1] hover:bg-[#DCEAFE]'
                      }`}
                    >
                      {activeSub ? `Select ${plan.name}` : `Subscribe to ${plan.name}`}
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-[#F3F5F8] p-4 text-xs text-[#4A5A73] leading-relaxed">
                When a subscription expires, your published tutorials are temporarily removed from search results but <strong>never deleted</strong>. Renewing automatically reactivates all eligible listings while keeping your learner records, exams, and certificates intact.
              </div>

              {payments.length > 0 && (
                <div>
                  <h2 className="text-base font-bold text-[#172B4D] mb-3">Payment History</h2>
                  <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F3F5F8] text-xs font-semibold text-[#4A5A73]">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Plan</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Reference</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-3 text-xs text-[#4A5A73]">{formatDate(p.createdAt)}</td>
                            <td className="px-4 py-3 font-semibold text-[#172B4D]">{p.planName}</td>
                            <td className="px-4 py-3 font-mono tabular-nums">{formatNaira(p.amountNgn)}</td>
                            <td className="px-4 py-3 font-mono text-xs text-[#64748B]">{p.reference}</td>
                            <td className="px-4 py-3">
                              <StatusText
                                label={p.status === 'verified' ? `Verified (${p.gateway})` : p.status}
                                tone={p.status === 'verified' ? 'blue' : p.status === 'failed' ? 'red' : 'amber'}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="max-w-2xl space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">My Tutor Profile & Branding</h1>
                <p className="text-sm text-[#5A6B85] mt-1">
                  Update your public tutor profile and default logo/signature used on certificates.
                </p>
              </div>
              <form onSubmit={handleSaveProfile} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <ImageUploadField
                  label="Profile Picture"
                  value={profForm.avatarUrl}
                  helper="PNG, JPEG, or WebP — saves automatically as soon as it uploads."
                  onChange={async (url) => {
                    setProfForm((p) => ({ ...p, avatarUrl: url }));
                    await apiRequest('/api/auth/profile', {
                      method: 'PUT',
                      body: JSON.stringify({ avatarUrl: url }),
                    });
                    await refreshMe();
                    toast(url ? 'Profile photo saved.' : 'Profile photo removed.', 'success');
                  }}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Full Name</label>
                    <input
                      required
                      value={profForm.fullName}
                      onChange={(e) => setProfForm((p) => ({ ...p, fullName: e.target.value }))}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Organization / Brand Name</label>
                    <input
                      value={profForm.organizationName}
                      onChange={(e) => setProfForm((p) => ({ ...p, organizationName: e.target.value }))}
                      placeholder="Shown on certificates"
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">WhatsApp Number</label>
                    <input
                      required
                      value={profForm.whatsappNumber}
                      onChange={(e) => setProfForm((p) => ({ ...p, whatsappNumber: e.target.value }))}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Location</label>
                    <input
                      required
                      value={profForm.location}
                      onChange={(e) => setProfForm((p) => ({ ...p, location: e.target.value }))}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Areas of Expertise</label>
                  <input
                    value={profForm.expertise}
                    onChange={(e) => setProfForm((p) => ({ ...p, expertise: e.target.value }))}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Biography</label>
                  <textarea
                    rows={4}
                    value={profForm.bio}
                    onChange={(e) => setProfForm((p) => ({ ...p, bio: e.target.value }))}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E2E8F0]">
                  <ImageUploadField
                    label="Default Certificate Logo"
                    value={profForm.logoUrl}
                    onChange={(url) => setProfForm((p) => ({ ...p, logoUrl: url }))}
                  />
                  <ImageUploadField
                    label="Default Certificate Signature"
                    value={profForm.signatureUrl}
                    onChange={(url) => setProfForm((p) => ({ ...p, signatureUrl: url }))}
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProf}
                  className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
                >
                  {savingProf ? 'Saving...' : 'Save Tutor Profile'}
                </button>
              </form>
            </div>
          )}

          {tab === 'settings' && (
            <div className="max-w-xl space-y-5">
              <h1 className="text-2xl font-extrabold text-[#172B4D]">Settings</h1>
              <ThemeToggleCard />
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                <p className="text-sm text-[#334155]">
                  Signed in as <strong>{user.email}</strong>. You can use this same account to find tutors, manage your learner records, and teach.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/profile/settings')}
                    className="px-4 py-2 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-sm font-semibold cursor-pointer"
                  >
                    Edit Account Details
                  </button>
                  {profile && (
                    <button
                      type="button"
                      onClick={() => navigate(`/tutors/${profile.id}`)}
                      className="px-4 py-2 rounded-xl bg-[#F3F5F8] text-[#172B4D] text-sm font-semibold cursor-pointer"
                    >
                      View Public Profile
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Checkout Verification Modal */}
      <Modal
        open={Boolean(checkoutInfo)}
        title={checkoutInfo?.mode === 'sandbox' ? 'Complete Sandbox Checkout' : 'Continue to Paystack'}
        onClose={() => setCheckoutInfo(null)}
      >
        {checkoutInfo && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#F1F6FF] border border-[#D8E6FF] p-4">
              <p className="text-sm font-bold text-[#172B4D]">{checkoutInfo.planName} Plan</p>
              <p className="text-2xl font-extrabold font-mono text-[#1769E8] tabular-nums mt-0.5">
                {formatNaira(checkoutInfo.amountNgn)}
              </p>
              <p className="text-xs font-mono text-[#5A6B85] mt-1">Ref: {checkoutInfo.reference}</p>
            </div>

            {checkoutInfo.mode === 'sandbox' ? (
              <>
                <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
                  Demo Sandbox Mode — No real money is charged. Confirming verifies the pending server payment reference and activates your subscription immediately.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutInfo(null)}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#4A5A73] hover:bg-[#F3F5F8] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={processingSub}
                    onClick={() => handleVerifyPayment(checkoutInfo.reference)}
                    className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
                  >
                    {processingSub ? 'Verifying...' : 'Confirm Sandbox Payment'}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-[#4A5A73]">
                  Proceed to Paystack to complete payment securely. Your subscription activates automatically once verified by our backend.
                </p>
                {checkoutInfo.authorizationUrl &&
                  /^https:\/\/([a-z0-9-]+\.)*paystack\.(com|co)\//i.test(checkoutInfo.authorizationUrl) && (
                    <a
                      href={checkoutInfo.authorizationUrl}
                      rel="noopener noreferrer"
                      className="block w-full text-center px-5 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1]"
                    >
                      Pay {formatNaira(checkoutInfo.amountNgn)} on Paystack
                    </a>
                  )}
                <button
                  type="button"
                  disabled={processingSub}
                  onClick={() => handleVerifyPayment(checkoutInfo.reference)}
                  className="w-full px-5 py-2.5 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-sm font-semibold cursor-pointer"
                >
                  I Have Paid — Verify Now
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ExamBuilderModal
        open={Boolean(examRecord)}
        record={examRecord}
        onClose={() => setExamRecord(null)}
        onCreated={loadAll}
        toast={toast}
      />

      <CertificateAwardModal
        open={certModal.open}
        mode={certModal.mode}
        tutorProfile={profile}
        connections={connections}
        preselectedExam={certModal.exam}
        preselectedLearner={certModal.learner}
        preselectedTutorialTitle={certModal.tutorialTitle}
        onClose={() => setCertModal((prev) => ({ ...prev, open: false }))}
        onAwarded={loadAll}
        toast={toast}
      />
    </div>
  );
}
