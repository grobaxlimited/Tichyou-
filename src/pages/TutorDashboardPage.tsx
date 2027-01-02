import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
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
  const { user, authLoading, sessionVersion, navigate, logout, refreshMe, applyUserUpdate, toast, categories } = useApp();
  const [tab, setTab] = useState<TutorTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [dashLoaded, setDashLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorStatus, setLoadErrorStatus] = useState<number | null>(null);
  const authLoadingRef = React.useRef(authLoading);
  authLoadingRef.current = authLoading;
  const deferredForAuthRef = React.useRef(false);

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
    state: '',
    lga: '',
    city: '',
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
  const [completingRecordId, setCompletingRecordId] = useState<string | null>(null);
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(null);

  // Exam & Certificate Modals
  const [examRecord, setExamRecord] = useState<LearningRecord | null>(null);
  const [certModal, setCertModal] = useState<{
    open: boolean;
    mode: 'examination' | 'manual';
    exam?: Examination | null;
    learner?: { userId: string; name: string } | null;
    tutorialTitle?: string;
  }>({ open: false, mode: 'manual' });

  // Subscription Checkout Modal (Direct Bank Transfer + Pay on Paystack + local Sandbox)
  const [checkoutInfo, setCheckoutInfo] = useState<{
    planId: string;
    planName: string;
    amountNgn: number;
    durationDays?: number;
    activeMethod: 'transfer' | 'hosted' | 'sandbox';
    reference: string;
    transferReference?: string;
    transfer?: {
      reference: string;
      status: string;
      displayText: string;
      accountNumber: string;
      accountName: string;
      bankName: string;
      accountExpiresAt: string;
    };
    transferError?: string;
    transferLoading?: boolean;
    hostedReference?: string;
    authorizationUrl?: string;
    hostedError?: string;
    hostedLoading?: boolean;
    message?: string;
  } | null>(null);
  const [processingSub, setProcessingSub] = useState(false);
  const [copiedField, setCopiedField] = useState<'account' | 'amount' | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [checkingTransfer, setCheckingTransfer] = useState(false);
  const checkoutSessionRef = React.useRef(0);
  const pollingBusyRef = React.useRef(false);
  const completedRefRef = React.useRef<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const userId = user?.id || null;

  const loadAll = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setLoadError(null);
    setLoadErrorStatus(null);
    deferredForAuthRef.current = false;
    let deferringForAuth = false;
    try {
      const data = await apiRequest('/api/tutor/bootstrap');
      setProfile(data?.profile || null);
      setActiveSub(data?.activeSubscription || null);
      setStats(
        data?.stats || {
          publishedTutorials: 0,
          totalTutorials: 0,
          hiddenExpiredTutorials: 0,
          learners: 0,
          completedTutorials: 0,
          examinations: 0,
          certificatesIssued: 0,
        }
      );
      const nextTutorials = Array.isArray(data?.tutorials) ? data.tutorials : [];
      setTutorials(nextTutorials);
      setTutorialLimit(data?.tutorialLimit ?? 0);
      setTutorialsUsed(data?.tutorialsUsed ?? nextTutorials.length);
      setConnections(Array.isArray(data?.connections) ? data.connections : []);
      setRecords(Array.isArray(data?.records) ? data.records : []);
      setExams(Array.isArray(data?.examinations) ? data.examinations : []);
      setCertificates(Array.isArray(data?.certificates) ? data.certificates : []);
      setPlans(Array.isArray(data?.plans) ? data.plans : []);
      setPayments(Array.isArray(data?.payments) ? data.payments : []);
      setPaystackConfigured(Boolean(data?.paystackConfigured));
      setSandboxAllowed(Boolean(data?.sandboxAllowed));

      if (data?.profile) {
        const p: TutorProfile = data.profile;
        setProfForm({
          fullName: p.fullName || '',
          phone: p.phone || '',
          whatsappNumber: p.whatsappNumber || '',
          state: p.state || '',
          lga: p.lga || '',
          city: p.city || '',
          location: p.location || '',
          bio: p.bio || '',
          experience: p.experience || '',
          expertise: Array.isArray(p.expertise) ? p.expertise.join(', ') : '',
          teachingMode: p.teachingMode || 'both',
          organizationName: p.organizationName || '',
          avatarUrl: p.avatarUrl || '',
          logoUrl: p.logoUrl || '',
          signatureUrl: p.signatureUrl || '',
        });
      }
      setDashLoaded(true);
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : null;
      // If auth is still initializing on initial page load, keep skeleton and retry once auth finishes
      if (status === 401 && authLoadingRef.current) {
        deferringForAuth = true;
        deferredForAuthRef.current = true;
        return;
      }
      const msg = err?.message || 'Unable to load dashboard data right now. Please try again.';
      setLoadError(msg);
      setLoadErrorStatus(status);
      toast(msg, 'error');
    } finally {
      if (!deferringForAuth) {
        setLoading(false);
      }
    }
  }, [userId, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Automatically retry loading the dashboard as soon as Supabase session sync completes
  useEffect(() => {
    if (!userId || dashLoaded) return;
    if (sessionVersion > 0 && (loadErrorStatus === 401 || deferredForAuthRef.current)) {
      loadAll();
      return;
    }
    if (!authLoading && deferredForAuthRef.current) {
      loadAll();
    }
  }, [userId, authLoading, dashLoaded, sessionVersion, loadErrorStatus, loadAll]);

  // Refresh admin-edited plan pricing & limits when switching to Subscription & Billing after initial load
  useEffect(() => {
    if (!userId || !dashLoaded || tab !== 'subscription') return;
    apiRequest<{
      plans: SubscriptionPlan[];
      payments: PaymentRecord[];
      paystackConfigured: boolean;
      sandboxAllowed?: boolean;
      activeSubscription: SubscriptionRecord | null;
    }>('/api/tutor/subscription')
      .then((subRes) => {
        setPlans(Array.isArray(subRes.plans) ? subRes.plans : []);
        setPayments(Array.isArray(subRes.payments) ? subRes.payments : []);
        setPaystackConfigured(Boolean(subRes.paystackConfigured));
        setSandboxAllowed(Boolean(subRes.sandboxAllowed));
        setActiveSub(subRes.activeSubscription);
      })
      .catch(() => {});
  }, [userId, dashLoaded, tab]);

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
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
    },
    [navigate]
  );

  const currentPlanLabel = activeSub?.planName || 'Free';

  const goToAddTutorial = useCallback(
    (resetEditing = true) => {
      if (resetEditing && tutorialLimit > 0 && tutorialsUsed >= tutorialLimit) {
        toast(
          activeSub
            ? `You have reached your ${currentPlanLabel} plan limit (${tutorialsUsed}/${tutorialLimit} tutorials). Upgrade to Pro to list up to 10 tutorials.`
            : `You have reached your Free plan limit (${tutorialsUsed}/${tutorialLimit} tutorials). Upgrade to Starter or Pro to list more and unlock WhatsApp & booking connections.`,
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
    [activeSub, currentPlanLabel, tutorialLimit, tutorialsUsed, toast, switchTab]
  );

  // Redirect direct visits to /tutor/add when at plan limit
  useEffect(() => {
    if (loading || !user || !profile || profile.status !== 'approved') return;
    if (tab !== 'add' || editingTutId) return;
    if (tutorialLimit > 0 && tutorialsUsed >= tutorialLimit) {
      toast(
        activeSub
          ? `You have reached your ${currentPlanLabel} plan limit (${tutorialsUsed}/${tutorialLimit} tutorials). Upgrade to Pro to list up to 10 tutorials.`
          : `You have reached your Free plan limit (${tutorialsUsed}/${tutorialLimit} tutorials). Upgrade to Starter or Pro to list more and unlock WhatsApp & booking connections.`,
        'info'
      );
      switchTab('subscription');
    }
  }, [loading, user, profile, tab, editingTutId, activeSub, currentPlanLabel, tutorialLimit, tutorialsUsed, toast, switchTab]);

  // Checkout hooks kept strictly above all early returns to satisfy React Rules of Hooks
  const closeCheckoutModal = useCallback(() => {
    checkoutSessionRef.current += 1;
    pollingBusyRef.current = false;
    setCheckoutInfo(null);
    setCopiedField(null);
    setRemainingSeconds(null);
    setCheckingTransfer(false);
  }, []);

  const finishVerifiedPayment = useCallback(
    async (reference: string, reactivatedCount?: number) => {
      if (completedRefRef.current === reference) return;
      completedRefRef.current = reference;
      closeCheckoutModal();
      toast(
        `Subscription activated!${reactivatedCount && reactivatedCount > 0 ? ` ${reactivatedCount} tutorial(s) reactivated automatically.` : ''}`,
        'success'
      );
      await refreshMe();
      await loadAll();
    },
    [closeCheckoutModal, toast, refreshMe, loadAll]
  );

  const requestBankTransferAccount = useCallback(async (planId: string, sessionId: number) => {
    setCheckoutInfo((prev) =>
      prev && prev.planId === planId
        ? { ...prev, activeMethod: 'transfer', transferLoading: true, transferError: undefined }
        : prev
    );
    try {
      const res = await apiRequest<{
        mode: 'paystack_transfer';
        planId: string;
        planName: string;
        amountNgn: number;
        durationDays?: number;
        reference: string;
        transfer: {
          reference: string;
          status: string;
          displayText: string;
          accountNumber: string;
          accountName: string;
          bankName: string;
          accountExpiresAt: string;
        };
      }>('/api/subscriptions/bank-transfer', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      });
      if (checkoutSessionRef.current !== sessionId) return;
      setCheckoutInfo((prev) =>
        prev
          ? {
              ...prev,
              planName: res.planName,
              amountNgn: res.amountNgn,
              durationDays: res.durationDays,
              reference: res.reference,
              transferReference: res.reference,
              transfer: res.transfer,
              transferLoading: false,
              transferError: undefined,
            }
          : prev
      );
    } catch (err: any) {
      if (checkoutSessionRef.current !== sessionId) return;
      setCheckoutInfo((prev) =>
        prev
          ? {
              ...prev,
              transferLoading: false,
              transfer: undefined,
              transferError:
                err?.message ||
                'Direct bank transfer account could not be generated right now. You can use the Pay on Paystack option instead.',
            }
          : prev
      );
    }
  }, []);

  const handleLoadHostedPaystack = useCallback(
    async (planId: string) => {
      const sessionId = checkoutSessionRef.current;
      const alreadyLoaded =
        checkoutInfo && checkoutInfo.planId === planId && Boolean(checkoutInfo.authorizationUrl);

      setCheckoutInfo((prev) =>
        prev && prev.planId === planId
          ? {
              ...prev,
              activeMethod: 'hosted',
              reference: prev.hostedReference || prev.reference,
              hostedLoading: !alreadyLoaded,
              hostedError: undefined,
            }
          : prev
      );
      if (alreadyLoaded) return;

      try {
        const res = await apiRequest<{
          mode: 'paystack' | 'sandbox';
          reference: string;
          planName: string;
          amountNgn: number;
          durationDays?: number;
          authorizationUrl?: string;
          message?: string;
        }>('/api/subscriptions/initialize', {
          method: 'POST',
          body: JSON.stringify({ planId }),
        });
        if (checkoutSessionRef.current !== sessionId) return;
        setCheckoutInfo((prev) =>
          prev
            ? {
                ...prev,
                planName: res.planName,
                amountNgn: res.amountNgn,
                durationDays: res.durationDays,
                reference: res.reference,
                hostedReference: res.reference,
                authorizationUrl: res.authorizationUrl,
                hostedLoading: false,
                hostedError: undefined,
                message: res.message,
              }
            : prev
        );
      } catch (err: any) {
        if (checkoutSessionRef.current !== sessionId) return;
        setCheckoutInfo((prev) =>
          prev
            ? {
                ...prev,
                hostedLoading: false,
                hostedError: err?.message || 'Could not initialize Paystack checkout page.',
              }
            : prev
        );
      }
    },
    [checkoutInfo]
  );

  // Live countdown timer for temporary Paystack bank transfer account
  useEffect(() => {
    const expiresAt = checkoutInfo?.activeMethod === 'transfer' ? checkoutInfo.transfer?.accountExpiresAt : undefined;
    if (!expiresAt) {
      setRemainingSeconds(null);
      return;
    }

    const updateRemaining = () => {
      const ms = new Date(expiresAt).getTime() - Date.now();
      setRemainingSeconds(Math.max(0, Math.floor(ms / 1000)));
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [checkoutInfo?.activeMethod, checkoutInfo?.transfer?.accountExpiresAt]);

  // Automatic background polling to detect incoming bank transfers without redirecting to Paystack
  useEffect(() => {
    const transferRef = checkoutInfo?.activeMethod === 'transfer' ? checkoutInfo.transfer?.reference : undefined;
    const expiresAt = checkoutInfo?.activeMethod === 'transfer' ? checkoutInfo.transfer?.accountExpiresAt : undefined;
    if (!transferRef || !expiresAt) return;
    if (new Date(expiresAt).getTime() <= Date.now()) return;

    const sessionId = checkoutSessionRef.current;
    let cancelled = false;

    const pollOnce = async () => {
      if (cancelled || pollingBusyRef.current || checkoutSessionRef.current !== sessionId) return;
      if (completedRefRef.current === transferRef) return;
      if (new Date(expiresAt).getTime() <= Date.now()) return;

      pollingBusyRef.current = true;
      setCheckingTransfer(true);
      try {
        const res = await apiRequest<{ reactivatedCount?: number }>('/api/subscriptions/verify', {
          method: 'POST',
          body: JSON.stringify({ reference: transferRef }),
        });
        if (!cancelled && checkoutSessionRef.current === sessionId) {
          await finishVerifiedPayment(transferRef, res.reactivatedCount);
        }
      } catch {
        // Payment not settled yet; stay quiet and keep checking on the next interval
      } finally {
        pollingBusyRef.current = false;
        if (!cancelled) setCheckingTransfer(false);
      }
    };

    const interval = window.setInterval(pollOnce, 6000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [
    checkoutInfo?.activeMethod,
    checkoutInfo?.transfer?.reference,
    checkoutInfo?.transfer?.accountExpiresAt,
    finishVerifiedPayment,
  ]);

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

  if (loading && !dashLoaded) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-3 space-y-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-10 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
            ))}
          </div>
          <div className="lg:col-span-9 space-y-4">
            <div className="h-24 rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] animate-pulse" />
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-24 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError && !profile) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <EmptyState
          icon={<RefreshCw className="w-6 h-6" />}
          title="Could not load your Tutor Dashboard"
          description={loadError}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              {loadErrorStatus === 401 && (
                <button
                  type="button"
                  onClick={() => navigate('/auth?next=/tutor')}
                  className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
                >
                  Sign In Again
                </button>
              )}
              <button
                type="button"
                onClick={() => loadAll()}
                className={`px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                  loadErrorStatus === 401
                    ? 'bg-white border border-[#CBD5E1] text-[#172B4D] hover:bg-[#F5F8FF]'
                    : 'bg-[#1769E8] text-white hover:bg-[#0B47A1]'
                }`}
              >
                Try Again
              </button>
            </div>
          }
        />
      </div>
    );
  }

  if (!loading && dashLoaded && (!profile || profile.status !== 'approved')) {
    if (user.isApprovedTutor && !profile) {
      return (
        <div className="max-w-2xl mx-auto px-4 py-14">
          <EmptyState
            icon={<RefreshCw className="w-6 h-6" />}
            title="Syncing your approved tutor profile"
            description="Your account is already approved as a tutor. Tap below to reload your profile details."
            action={
              <button
                type="button"
                onClick={() => loadAll()}
                className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
              >
                Reload Dashboard
              </button>
            }
          />
        </div>
      );
    }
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
    const cleanedTitle = activeSub
      ? tutForm.title.trim()
      : tutForm.title.replace(/[^A-Za-z\s]/g, '').replace(/\s+/g, ' ').trim();
    if (!activeSub && !cleanedTitle) {
      toast('Please enter a tutorial title using letters only (no numbers or symbols).', 'error');
      return;
    }
    setSavingTut(true);
    try {
      const payload = activeSub
        ? tutForm
        : {
            ...tutForm,
            title: cleanedTitle,
            shortDescription: '',
            detailedDescription: '',
            skillsCovered: '',
            keywords: '',
          };
      if (editingTutId) {
        await apiRequest(`/api/tutor/tutorials/${editingTutId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (desiredStatus === 'published') {
          await apiRequest(`/api/tutor/tutorials/${editingTutId}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'published' }),
          });
        }
        toast('Tutorial updated successfully.', 'success');
      } else {
        const res = await apiRequest<{ isFreePlanPreview?: boolean }>('/api/tutor/tutorials', {
          method: 'POST',
          body: JSON.stringify({ ...payload, status: desiredStatus }),
        });
        toast(
          desiredStatus === 'published'
            ? res?.isFreePlanPreview
              ? 'Tutorial saved in Free preview mode. Upgrade to Starter or Pro to show your identity and unlock WhatsApp & booking connections.'
              : 'Tutorial published! Learners can now discover it.'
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
      void refreshMe();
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
      void refreshMe();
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
      void refreshMe();
    } catch (err: any) {
      toast(err?.message || 'Delete failed.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProf(true);
    try {
      const payload = activeSub
        ? profForm
        : (() => {
            const { bio: _b, experience: _e, ...rest } = profForm;
            return rest;
          })();
      const res = await apiRequest<{ profile?: TutorProfile; user?: any }>('/api/tutor/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res?.profile) {
        setProfile(res.profile);
      }
      if (res?.user) {
        applyUserUpdate(res.user);
      } else {
        await refreshMe();
      }
      toast('Tutor profile & certificate branding saved.', 'success');
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Save failed. Please try again.', 'error');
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
    if (completingRecordId === record.id || record.status === 'completed') return;
    setCompletingRecordId(record.id);
    try {
      const res = await apiRequest<{ record?: LearningRecord; alreadyCompleted?: boolean }>(
        `/api/tutor/learners/${record.id}/complete`,
        { method: 'POST' }
      );
      const updatedRecord: LearningRecord = res?.record || {
        ...record,
        status: 'completed',
        completedAt: record.completedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setRecords((prev) => prev.map((r) => (r.id === record.id ? { ...r, ...updatedRecord } : r)));
      if (!res?.alreadyCompleted) {
        setStats((prev) => ({
          ...prev,
          completedTutorials: prev.completedTutorials + 1,
        }));
      }
      toast(
        res?.alreadyCompleted
          ? `"${record.tutorialTitle}" with ${record.learnerName} is already marked as completed.`
          : `Marked "${record.tutorialTitle}" with ${record.learnerName} as completed. Examination unlocked!`,
        'success'
      );
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Could not save completion. Please try again.', 'error');
    } finally {
      setCompletingRecordId(null);
    }
  };

  const handleRespondBookingRequest = async (id: string, decision: 'accepted' | 'declined') => {
    if (respondingRequestId === id) return;
    setRespondingRequestId(id);
    try {
      const res = await apiRequest<{ connection?: TutorLearnerConnection; learningRecord?: LearningRecord | null }>(
        `/api/tutor/learners/requests/${id}/respond`,
        {
          method: 'POST',
          body: JSON.stringify({ decision }),
        }
      );
      setConnections((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                ...(res?.connection || {}),
                status: decision,
                respondedAt: res?.connection?.respondedAt || new Date().toISOString(),
              }
            : c
        )
      );
      if (decision === 'accepted' && res?.learningRecord) {
        const addedRec = res.learningRecord;
        setRecords((prev) => (prev.some((r) => r.id === addedRec.id) ? prev : [addedRec, ...prev]));
        setStats((prev) => ({
          ...prev,
          learners: prev.learners + 1,
        }));
      }
      toast(
        decision === 'accepted'
          ? 'Learner added to your connected learners!'
          : 'Booking request declined.',
        'success'
      );
      await loadAll();
    } catch (err: any) {
      toast(err?.message || 'Could not update booking request.', 'error');
    } finally {
      setRespondingRequestId(null);
    }
  };

  const handleSelectPlan = async (planId: string) => {
    const selectedPlan = plans.find((p) => p.id === planId);
    if (!selectedPlan) return;
    if (Number(selectedPlan.priceNgn) <= 0) {
      toast('You can already use the Free plan to add tutorials in preview mode. Upgrade to Starter or Pro to unlock learner connections.', 'info');
      return;
    }

    const sessionId = checkoutSessionRef.current + 1;
    checkoutSessionRef.current = sessionId;
    completedRefRef.current = null;
    setCopiedField(null);
    setRemainingSeconds(null);

    if (paystackConfigured) {
      setCheckoutInfo({
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        amountNgn: selectedPlan.priceNgn,
        durationDays: selectedPlan.durationDays,
        activeMethod: 'transfer',
        reference: '',
        transferLoading: true,
      });
      await requestBankTransferAccount(selectedPlan.id, sessionId);
      return;
    }

    setProcessingSub(true);
    try {
      const res = await apiRequest('/api/subscriptions/initialize', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      });
      if (checkoutSessionRef.current !== sessionId) return;
      setCheckoutInfo({
        planId: selectedPlan.id,
        planName: res.planName || selectedPlan.name,
        amountNgn: res.amountNgn || selectedPlan.priceNgn,
        durationDays: res.durationDays || selectedPlan.durationDays,
        activeMethod: res.mode === 'sandbox' ? 'sandbox' : 'hosted',
        reference: res.reference,
        hostedReference: res.reference,
        authorizationUrl: res.authorizationUrl,
        message: res.message,
      });
    } catch (err: any) {
      toast(err?.message || 'Could not start subscription checkout.', 'error');
    } finally {
      setProcessingSub(false);
    }
  };

  const handleCopyValue = async (field: 'account' | 'amount', value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const input = document.createElement('textarea');
        input.value = value;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedField(field);
      toast(field === 'account' ? 'Account number copied!' : 'Exact amount copied!', 'success');
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === field ? null : curr));
      }, 2000);
    } catch {
      toast('Could not copy automatically. Please highlight and copy it.', 'info');
    }
  };

  const handleVerifyPayment = async (reference: string) => {
    if (!reference) return;
    setProcessingSub(true);
    try {
      const res = await apiRequest<{ reactivatedCount?: number }>('/api/subscriptions/verify', {
        method: 'POST',
        body: JSON.stringify({ reference }),
      });
      await finishVerifiedPayment(reference, res.reactivatedCount);
    } catch (err: any) {
      toast(
        err?.message || 'Payment has not been confirmed yet. If you just transferred, please give it a few seconds.',
        'error'
      );
    } finally {
      setProcessingSub(false);
    }
  };

  const formatCountdown = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const incomingRequests = connections.filter((c) => c.status === 'pending' && c.initiatedBy === 'learner');
  const outgoingInvites = connections.filter((c) => c.status === 'pending' && c.initiatedBy !== 'learner');

  const navItems: Array<{ id: TutorTab; label: string; icon: React.ReactNode; badge?: number; badgeText?: string }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
    { id: 'add', label: 'Add Tutorial', icon: <Plus className="w-4 h-4" />, badgeText: stats.totalTutorials === 0 ? 'Start' : undefined },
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

  const mobilePageTitles: Record<TutorTab, string> = {
    dashboard: 'Tutor Dashboard',
    profile: 'My Profile',
    add: editingTutId ? 'Edit Tutorial' : 'Add Tutorial',
    tutorials: 'My Tutorials',
    learners: 'My Learners',
    examinations: 'Examinations',
    certificates: 'Certificates',
    subscription: 'Subscription',
    settings: 'Settings',
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      {/* Mobile-only full-page Back Header when viewing any Tutor sub-page */}
      {tab !== 'dashboard' && (
        <div className="lg:hidden mb-5">
          <button
            type="button"
            onClick={() => switchTab('dashboard')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] px-2 py-1.5 -ml-2 rounded-lg hover:bg-[#F1F6FF] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Tutor Dashboard</span>
          </button>
          <p className="sr-only">{mobilePageTitles[tab]}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Desktop Sidebar (hidden on mobile so every section opens as a full page) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-1">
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
              ) : item.badgeText ? (
                <span className="px-2 py-0.5 rounded-full bg-[#1769E8] text-white text-[10px] font-bold tracking-wide">
                  {item.badgeText}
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

        {/* Content (full viewport width on mobile sub-pages) */}
        <main className="lg:col-span-9 space-y-6 min-w-0">
          {tab === 'dashboard' && (
            <>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">Tutor Dashboard</h1>
                <p className="text-sm text-[#5A6B85] mt-1">Manage your tutoring activities, learners, exams, and certificates.</p>
              </div>

              {stats.totalTutorials === 0 ? (
                <div className="rounded-2xl bg-[#F1F6FF] border border-[#BFDBFE] p-5 sm:p-6 space-y-5">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#1769E8] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#1769E8]">
                        Action needed · Not visible to learners yet
                      </p>
                      <h2 className="text-lg sm:text-xl font-extrabold text-[#172B4D] mt-1">
                        You&apos;re approved — now add your first tutorial to be seen
                      </h2>
                      <p className="text-sm text-[#4A5A73] mt-1 leading-relaxed">
                        Registering activates your tutor account, <strong>but learners can only find and see you in search results after you publish at least one tutorial.</strong>
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl bg-white border border-[#D8E6FF] p-3.5 flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-[#1769E8] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0B47A1]">Step 1 · Done</p>
                        <p className="text-sm font-semibold text-[#172B4D] mt-0.5">Tutor account approved</p>
                        <p className="text-xs text-[#64748B] mt-0.5">Your workspace is unlocked.</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => goToAddTutorial(true)}
                      className="rounded-xl bg-white border-2 border-[#1769E8] p-3.5 flex items-start gap-2.5 text-left hover:bg-[#F5F8FF] transition-colors cursor-pointer"
                    >
                      <span className="w-5 h-5 rounded-full bg-[#1769E8] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1769E8]">Step 2 · Next step</p>
                        <p className="text-sm font-bold text-[#172B4D] mt-0.5">Add your first tutorial</p>
                        <p className="text-xs text-[#5A6B85] mt-0.5">Required so learners can find you.</p>
                      </div>
                    </button>

                    <div className="rounded-xl bg-white border border-[#E2E8F0] p-3.5 flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#DCEAFE] text-[#0B47A1] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#64748B]">Step 3 · Go live</p>
                        <p className="text-sm font-semibold text-[#172B4D] mt-0.5">Get seen by learners</p>
                        <p className="text-xs text-[#64748B] mt-0.5">Appear in search &amp; receive requests.</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => goToAddTutorial(true)}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Add Your First Tutorial
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      {activeSub && (
                        <button
                          type="button"
                          onClick={() => switchTab('profile')}
                          className="px-4 py-2.5 rounded-xl bg-white border border-[#BFDBFE] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] whitespace-nowrap cursor-pointer"
                        >
                          Complete Profile
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#4A5A73] sm:text-right max-w-sm">
                      {activeSub
                        ? `${activeSub.planName} is active — once published, learners see your full profile, WhatsApp & booking.`
                        : 'It only takes a minute to add your first tutorial and start showing up to learners.'}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-[#1769E8] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-base font-bold text-[#172B4D]">Your profile is approved!</p>
                        <p className="text-sm text-[#4A5A73] mt-0.5 leading-relaxed">
                          Adding tutorials is what makes learners find and see your listing on Grobaax.
                          {activeSub
                            ? ` Your ${activeSub.planName} plan is active until ${formatDate(activeSub.expiresAt)}.`
                            : ' Add tutorials for every subject or skill you teach so more learners can discover you.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => goToAddTutorial(true)}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                        Add Tutorial
                      </button>
                    </div>
                  </div>

                  {stats.publishedTutorials === 0 && (
                    <div className="rounded-2xl bg-[#F1F6FF] border border-[#BFDBFE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-sm text-[#172B4D]">
                        <EyeOff className="w-4 h-4 text-[#1769E8] shrink-0 mt-0.5" />
                        <span>
                          <strong>None of your tutorials are published right now.</strong> Learners can only see you in search results when at least one tutorial is published.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => switchTab('tutorials')}
                        className="px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] whitespace-nowrap cursor-pointer"
                      >
                        Open My Tutorials
                      </button>
                    </div>
                  )}
                </>
              )}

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

              {/* Mobile-only Tutor Workspace menu (each item opens a dedicated full sub-page) */}
              <div className="lg:hidden space-y-3 pt-1">
                <div className="px-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Tutor Workspace</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#E2E8F0] overflow-hidden">
                  {navItems
                    .filter((item) => item.id !== 'dashboard')
                    .map((item) => (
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
                        className="w-full flex items-center justify-between gap-3 px-4 py-4 text-left hover:bg-[#F5F8FF] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-3 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              item.id === 'add' && stats.totalTutorials === 0
                                ? 'bg-[#1769E8] text-white'
                                : 'bg-[#F1F6FF] text-[#1769E8]'
                            }`}
                          >
                            {item.icon}
                          </span>
                          <span className="text-sm font-semibold text-[#172B4D] truncate">{item.label}</span>
                        </span>
                        <span className="inline-flex items-center gap-2 shrink-0">
                          {item.badge ? (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#1769E8] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                              {item.badge}
                            </span>
                          ) : item.badgeText ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#1769E8] text-white text-[10px] font-bold tracking-wide">
                              {item.badgeText}
                            </span>
                          ) : null}
                          <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                        </span>
                      </button>
                    ))}
                </div>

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

          {tab === 'add' && (
            <div className="max-w-2xl space-y-5">
              <div>
                <h1 className="text-2xl font-extrabold text-[#172B4D]">
                  {editingTutId ? 'Edit Tutorial' : 'Add Tutorial'}
                </h1>
                <p className="text-sm text-[#5A6B85] mt-1">
                  {tutorialLimit > 0
                    ? `Using ${tutorialsUsed} of ${tutorialLimit} tutorial slots on your ${currentPlanLabel} plan. Add a tutorial below so learners can discover your listing.`
                    : 'Create and publish tutorials. You can add any subject or skill.'}
                </p>
              </div>

              {!editingTutId && stats.totalTutorials === 0 && (
                <div className="rounded-2xl border border-[#D8E6FF] bg-white p-4 flex items-start gap-3">
                  <BookOpen className="w-5 h-5 text-[#1769E8] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                    <strong className="text-[#172B4D]">How learners find you:</strong> your account only shows up in search results after you add a tutorial. Fill in the details below and click <strong>Publish Tutorial</strong> to make your listing visible.
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">
                    Tutorial Title * {!activeSub && <span className="text-xs font-medium text-[#64748B]">(Letters only)</span>}
                  </label>
                  <input
                    required
                    value={tutForm.title}
                    onChange={(e) => {
                      const nextVal = activeSub
                        ? e.target.value
                        : e.target.value.replace(/[^A-Za-z\s]/g, '').replace(/\s{2,}/g, ' ');
                      setTutForm((p) => ({ ...p, title: nextVal }));
                    }}
                    placeholder={
                      activeSub
                        ? 'e.g. Beginner Fashion Design & Sewing'
                        : 'e.g. Beginner Fashion Design and Sewing'
                    }
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                  {!activeSub && (
                    <p className="text-xs text-[#64748B] mt-1">
                      Only letters and spaces are allowed on the Free plan (no numbers, symbols, or contact words).
                    </p>
                  )}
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
                              onChange={(e) => {
                                const nextVal = activeSub
                                  ? e.target.value
                                  : e.target.value.replace(/[^A-Za-z\s]/g, '').replace(/\s{2,}/g, ' ');
                                setTutForm((p) => ({ ...p, category: nextVal, subject: nextVal }));
                              }}
                              placeholder={
                                activeSub
                                  ? 'Enter custom subject or skill'
                                  : 'Enter subject or skill (letters only)'
                              }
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

                {activeSub ? (
                  <>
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
                  </>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#60A5FA] bg-[#F1F6FF] p-5 space-y-3">
                    <div className="flex items-start gap-3">
                      <Lock className="w-5 h-5 text-[#0B47A1] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172B4D]">
                          Descriptions, skills &amp; keywords are locked on the Free plan
                        </p>
                        <p className="text-xs text-[#4A5A73] mt-1 leading-relaxed">
                          To keep learners connected safely on Grobaax, these fields stay disabled until you upgrade to <strong>Starter</strong> or <strong>Pro</strong>:
                        </p>
                        <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-medium text-[#4A5A73]">
                          <li className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-[#1769E8] shrink-0" /> Short Description</li>
                          <li className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-[#1769E8] shrink-0" /> Detailed Description</li>
                          <li className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-[#1769E8] shrink-0" /> Skills or Topics Covered</li>
                          <li className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-[#1769E8] shrink-0" /> Search Keywords</li>
                        </ul>
                        <p className="text-xs text-[#4A5A73] mt-2">
                          Once you upgrade, all 4 fields unlock immediately so you can fill them in and make them visible to learners.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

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

              {!activeSub && (
                <div className="rounded-2xl border border-[#BFDBFE] bg-[#F1F6FF] p-5 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-extrabold text-[#172B4D]">
                        Upgrade to grow faster &amp; get direct learners
                      </p>
                      <p className="text-xs sm:text-sm text-[#4A5A73] mt-1 leading-relaxed">
                        You can publish your tutorial for free above. Upgrading anytime gives your listing major advantages:
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchTab('subscription')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs sm:text-sm font-bold hover:bg-[#0B47A1] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Upgrade Plan
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium text-[#172B4D]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#1769E8] shrink-0" />
                      <span>Show your full name &amp; profile photo</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#1769E8] shrink-0" />
                      <span>Direct WhatsApp &amp; lesson bookings</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#1769E8] shrink-0" />
                      <span>Full descriptions, skills &amp; keywords</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#1769E8] shrink-0" />
                      <span>More tutorial slots as you grow</span>
                    </li>
                  </ul>
                </div>
              )}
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

              {tutorialLimit > 0 && (
                <div className="rounded-2xl border border-[#D8E6FF] bg-[#F1F6FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0B47A1]">
                      <span>{currentPlanLabel} Plan Allowance</span>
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
                    {!activeSub && (
                      <p className="text-xs text-[#4A5A73] mt-2">
                        Preview mode: learners cannot see your identity, book lessons, or message you on WhatsApp until you upgrade to Starter or Pro.
                      </p>
                    )}
                  </div>
                  {(!activeSub || tutorialsUsed >= tutorialLimit) && (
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
                  title="No tutorials yet — learners can't see you"
                  description="Your tutor account is active, but learners only discover tutors who have published at least one tutorial. Add your first tutorial to appear in search results (Free plan shows a preview; Starter or Pro unlocks your full profile, booking, and WhatsApp)."
                  action={
                    <button
                      type="button"
                      onClick={() => goToAddTutorial(true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add Your First Tutorial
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
                            {!activeSub && tut.status === 'published' && (
                              <>
                                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                                <span className="text-[#64748B] font-medium">Preview only (identity hidden)</span>
                              </>
                            )}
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
                                skillsCovered: Array.isArray(tut.skillsCovered) ? tut.skillsCovered.join(', ') : '',
                                keywords: Array.isArray(tut.keywords) ? tut.keywords.join(', ') : '',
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
                          disabled={respondingRequestId === req.id}
                          onClick={() => handleRespondBookingRequest(req.id, 'accepted')}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] disabled:opacity-70 cursor-pointer"
                        >
                          {respondingRequestId === req.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Saving...
                            </>
                          ) : (
                            'Accept Learner'
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={respondingRequestId === req.id}
                          onClick={() => handleRespondBookingRequest(req.id, 'declined')}
                          className="px-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-[#4A5A73] text-xs font-semibold hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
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
                              disabled={completingRecordId === rec.id}
                              onClick={() => handleDoneTutoring(rec)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] disabled:opacity-70 cursor-pointer"
                            >
                              {completingRecordId === rec.id ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Saving...
                                </>
                              ) : (
                                'Done Tutoring'
                              )}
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
                  Start on the Free plan to list preview tutorials, or upgrade to Starter or Pro so learners can see your full profile, book lessons, and connect with you on WhatsApp.
                </p>
              </div>

              {activeSub ? (
                <div className="rounded-2xl bg-[#F1F6FF] border border-[#60A5FA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#0B47A1] flex items-center gap-2 flex-wrap">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Active: {activeSub.planName} Plan ({formatNaira(activeSub.priceNgn)})</span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white text-[#1769E8] border border-[#BFDBFE] tabular-nums">
                        {Math.max(1, Math.ceil((new Date(activeSub.expiresAt).getTime() - Date.now()) / 86400000))} days left
                      </span>
                    </p>
                    <p className="text-xs text-[#334155] mt-1">
                      Valid until {formatDate(activeSub.expiresAt)} · Full profile, booking, and WhatsApp connections are active. Once expired, your account automatically switches to the Free plan. Renewing early adds time onto your current expiration date.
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
              ) : (
                <div className="rounded-2xl bg-[#F8FAFF] dark:bg-transparent border border-[#BFDBFE] p-5">
                  <p className="text-sm font-bold text-[#0B47A1]">Current Plan: Free (Limited Preview)</p>
                  <p className="text-xs text-[#4A5A73] mt-1 leading-relaxed">
                    You can add tutorials on the Free plan ({tutorialsUsed} / {tutorialLimit || 3} used), but learners <strong>cannot see your name, photo, or profile</strong> and <strong>cannot book or contact you on WhatsApp</strong> until you upgrade to Starter or Pro.
                  </p>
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

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {plans.map((plan) => {
                  const isFree = Number(plan.priceNgn) <= 0 || plan.id === 'plan_free';
                  const isCurrentFree = isFree && !activeSub;
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-2xl p-6 flex flex-col ${
                        plan.isRecommended
                          ? 'bg-white border-2 border-[#1769E8] shadow-sm'
                          : isFree
                          ? 'bg-[#F8FAFF] dark:bg-transparent border border-[#D8E6FF]'
                          : 'bg-white border border-[#E2E8F0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <h3 className="text-lg font-bold text-[#172B4D]">{plan.name}</h3>
                        {plan.isRecommended ? (
                          <span className="text-xs font-bold text-[#1769E8]">Most Popular</span>
                        ) : isCurrentFree ? (
                          <span className="text-xs font-bold text-[#0B47A1]">Current Plan</span>
                        ) : null}
                      </div>
                      <p className="text-3xl font-extrabold text-[#172B4D] font-mono tabular-nums mt-1">
                        {isFree ? 'Free' : formatNaira(plan.priceNgn)}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {isFree ? 'Always free · Preview only' : `per ${plan.durationDays} days`}
                      </p>
                      <p className="text-sm font-bold text-[#1769E8] mt-2">
                        Up to {plan.maxTutorials || (isFree ? 3 : 5)} tutorials
                      </p>

                      <ul className="mt-5 space-y-2.5 flex-1">
                        {(Array.isArray(plan.features) ? plan.features : []).map((f) => (
                          <li key={f} className="flex items-start gap-2 text-xs text-[#334155]">
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 mt-0.5 ${isFree ? 'text-[#64748B]' : 'text-[#1769E8]'}`}
                            />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>

                      {isFree ? (
                        <button
                          type="button"
                          disabled
                          className="mt-6 w-full py-3 rounded-xl text-sm font-bold bg-[#E8F1FF] text-[#4A5A73] border border-[#BFDBFE] dark:bg-[#1769E8]/15 dark:text-[#93C5FD] dark:border-[#2E4266] cursor-not-allowed"
                        >
                          {isCurrentFree ? 'Active Free Plan' : 'Default Free Tier'}
                        </button>
                      ) : (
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
                          {activeSub ? `Select ${plan.name}` : `Upgrade to ${plan.name}`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-[#F3F5F8] p-4 text-xs text-[#4A5A73] leading-relaxed">
                When a paid plan expires, your tutorials are <strong>never deleted</strong> — they switch to limited Free preview mode (your identity, WhatsApp, and booking links stay hidden) until you renew Starter or Pro.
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
                    try {
                      const res = await apiRequest<{ user?: any }>('/api/auth/profile', {
                        method: 'PUT',
                        body: JSON.stringify({ avatarUrl: url }),
                      });
                      setProfForm((p) => ({ ...p, avatarUrl: url }));
                      setProfile((prev) => (prev ? { ...prev, avatarUrl: url || undefined } : prev));
                      if (res?.user) {
                        applyUserUpdate(res.user);
                      } else {
                        await refreshMe();
                      }
                      toast(url ? 'Profile photo saved.' : 'Profile photo removed.', 'success');
                    } catch (err: any) {
                      toast(err?.message || 'Unable to save profile photo. Please try again.', 'error');
                    }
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
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Phone Number</label>
                    <input
                      value={profForm.phone}
                      onChange={(e) => setProfForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="e.g. 0803..."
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
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">
                      Years of Experience {!activeSub && <span className="text-xs font-medium text-[#64748B]">(Locked)</span>}
                    </label>
                    {activeSub ? (
                      <input
                        value={profForm.experience}
                        onChange={(e) => setProfForm((p) => ({ ...p, experience: e.target.value }))}
                        placeholder="e.g. 5 years"
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                      />
                    ) : (
                      <input
                        disabled
                        value="Not available on Free plan"
                        className="w-full rounded-xl border border-[#DCE6F5] bg-[#F1F5F9] px-3.5 py-2.5 text-sm text-[#64748B] cursor-not-allowed"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Lesson Format</label>
                    <select
                      value={profForm.teachingMode}
                      onChange={(e) => setProfForm((p) => ({ ...p, teachingMode: e.target.value as TeachingMode }))}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    >
                      <option value="both">Online &amp; In-person</option>
                      <option value="online">Online only</option>
                      <option value="physical">In-person only</option>
                    </select>
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2">
                  <p className="text-xs font-bold text-[#0B47A1]">Public Tutoring Location (City, LGA, State)</p>
                  <LocationSelector
                    compact
                    value={{ state: profForm.state, lga: profForm.lga, city: profForm.city }}
                    onChange={(next) =>
                      setProfForm((p) => ({
                        ...p,
                        ...next,
                        location: [next.city, next.lga, next.state].filter(Boolean).join(', ') || p.location,
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Areas of Expertise</label>
                  <input
                    value={profForm.expertise}
                    onChange={(e) => setProfForm((p) => ({ ...p, expertise: e.target.value }))}
                    placeholder="Comma-separated, e.g. Mathematics, Physics, JAMB"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">
                    About Me (Biography) {!activeSub && <span className="text-xs font-medium text-[#64748B]">(Locked)</span>}
                  </label>
                  {activeSub ? (
                    <textarea
                      rows={4}
                      value={profForm.bio}
                      onChange={(e) => setProfForm((p) => ({ ...p, bio: e.target.value }))}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[#60A5FA] bg-[#F1F6FF] p-4 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <Lock className="w-4 h-4 text-[#0B47A1] shrink-0 mt-0.5" />
                        <div className="text-xs text-[#4A5A73] leading-relaxed">
                          <p className="font-bold text-[#172B4D]">Not available on the Free plan</p>
                          <p className="mt-0.5">
                            <strong>About Me</strong> and <strong>Teaching Experience</strong> are disabled until you upgrade to <strong>Starter</strong> or <strong>Pro</strong>. Learners currently see <strong>Not available</strong> on your profile.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => switchTab('subscription')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                      >
                        Upgrade to Unlock
                      </button>
                    </div>
                  )}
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

      {/* Subscription Checkout Modal: Direct Bank Transfer + Pay on Paystack + local Sandbox */}
      <Modal
        open={Boolean(checkoutInfo)}
        title={
          checkoutInfo?.activeMethod === 'sandbox'
            ? 'Complete Sandbox Checkout'
            : checkoutInfo?.activeMethod === 'hosted'
            ? 'Pay on Paystack'
            : 'Complete Payment by Transfer'
        }
        onClose={closeCheckoutModal}
      >
        {checkoutInfo && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#F1F6FF] border border-[#D8E6FF] p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#172B4D]">{checkoutInfo.planName} Plan</p>
                <p className="text-2xl font-extrabold font-mono text-[#1769E8] tabular-nums mt-0.5">
                  {formatNaira(checkoutInfo.amountNgn)}
                </p>
                {checkoutInfo.reference && (
                  <p className="text-[11px] font-mono text-[#5A6B85] mt-1 break-all">
                    Ref: {checkoutInfo.reference}
                  </p>
                )}
              </div>
              {checkoutInfo.activeMethod === 'transfer' &&
                checkoutInfo.transfer &&
                remainingSeconds !== null && (
                  <div
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${
                      remainingSeconds <= 0
                        ? 'bg-[#FEF2F2] text-[#B91C1C]'
                        : remainingSeconds <= 180
                        ? 'bg-[#FFFBEB] text-[#B45309]'
                        : 'bg-white text-[#0B47A1] border border-[#D8E6FF]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{remainingSeconds <= 0 ? 'Expired' : formatCountdown(remainingSeconds)}</span>
                  </div>
                )}
            </div>

            {checkoutInfo.activeMethod !== 'sandbox' && (
              <div
                className="grid grid-cols-2 gap-1 rounded-xl bg-[#F3F5F8] p-1"
                role="tablist"
                aria-label="Payment method"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={checkoutInfo.activeMethod === 'transfer'}
                  onClick={() => {
                    if (checkoutInfo.activeMethod === 'transfer') return;
                    setCheckoutInfo((prev) =>
                      prev
                        ? {
                            ...prev,
                            activeMethod: 'transfer',
                            reference: prev.transferReference || prev.reference,
                          }
                        : prev
                    );
                    if (!checkoutInfo.transfer && !checkoutInfo.transferLoading) {
                      requestBankTransferAccount(checkoutInfo.planId, checkoutSessionRef.current);
                    }
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    checkoutInfo.activeMethod === 'transfer'
                      ? 'bg-white text-[#1769E8] shadow-xs'
                      : 'text-[#4A5A73] hover:text-[#172B4D]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Bank Transfer</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={checkoutInfo.activeMethod === 'hosted'}
                  onClick={() => handleLoadHostedPaystack(checkoutInfo.planId)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    checkoutInfo.activeMethod === 'hosted'
                      ? 'bg-white text-[#1769E8] shadow-xs'
                      : 'text-[#4A5A73] hover:text-[#172B4D]'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Pay on Paystack</span>
                </button>
              </div>
            )}

            {checkoutInfo.activeMethod === 'sandbox' && (
              <>
                <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
                  Demo Sandbox Mode — No real money is charged. Confirming verifies the pending server payment reference and activates your subscription immediately.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeCheckoutModal}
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
            )}

            {checkoutInfo.activeMethod === 'transfer' && (
              <div className="space-y-3">
                {checkoutInfo.transferLoading ? (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-8 px-4 flex flex-col items-center justify-center gap-2.5 text-center">
                    <Loader2 className="w-6 h-6 text-[#1769E8] animate-spin" />
                    <p className="text-sm font-semibold text-[#172B4D]">Generating your transfer account...</p>
                    <p className="text-xs text-[#5A6B85]">
                      Paystack is creating a temporary bank account for this payment.
                    </p>
                  </div>
                ) : checkoutInfo.transfer ? (
                  <>
                    {remainingSeconds !== null && remainingSeconds <= 0 ? (
                      <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-3 text-center">
                        <p className="text-sm font-semibold text-[#991B1B]">
                          This temporary transfer account has expired.
                        </p>
                        <p className="text-xs text-[#7F1D1D]">
                          If you already sent the transfer, click Check Now below. Otherwise, generate a fresh account.
                        </p>
                        <button
                          type="button"
                          onClick={() => requestBankTransferAccount(checkoutInfo.planId, checkoutSessionRef.current)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-bold hover:bg-[#0B47A1] cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Generate New Account</span>
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#DCE6F5] bg-white divide-y divide-[#EEF2F7]">
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-[#5A6B85]">Bank Name</span>
                          <span className="text-sm font-bold text-[#172B4D] text-right">
                            {checkoutInfo.transfer.bankName}
                          </span>
                        </div>
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="block text-xs font-medium text-[#5A6B85]">Account Number</span>
                            <span className="block text-xl font-extrabold font-mono tracking-wide text-[#1769E8] tabular-nums mt-0.5">
                              {checkoutInfo.transfer.accountNumber}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyValue('account', checkoutInfo.transfer!.accountNumber)}
                            className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#F1F6FF] hover:bg-[#DCEAFE] text-[#0B47A1] px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                          >
                            {copiedField === 'account' ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-[#5A6B85]">Account Name</span>
                          <span className="text-sm font-semibold text-[#172B4D] text-right">
                            {checkoutInfo.transfer.accountName}
                          </span>
                        </div>
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <div>
                            <span className="block text-xs font-medium text-[#5A6B85]">Exact Amount</span>
                            <span className="block text-base font-extrabold font-mono text-[#172B4D] tabular-nums mt-0.5">
                              {formatNaira(checkoutInfo.amountNgn)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyValue('amount', String(Math.round(checkoutInfo.amountNgn)))}
                            className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#F3F5F8] hover:bg-[#E2E8F0] text-[#172B4D] px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                          >
                            {copiedField === 'amount' ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl bg-[#F5F8FF] border border-[#DCE6F5] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#0B47A1]">
                      <span
                        className={`w-2 h-2 rounded-full bg-[#1769E8] shrink-0 ${
                          remainingSeconds !== null && remainingSeconds > 0 ? 'animate-pulse' : 'opacity-40'
                        }`}
                      />
                      <span>
                        {checkingTransfer
                          ? 'Checking for your transfer now...'
                          : 'Waiting for your transfer — your subscription activates automatically once received.'}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={processingSub}
                      onClick={() => handleVerifyPayment(checkoutInfo.transfer!.reference)}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
                    >
                      {processingSub && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{processingSub ? 'Checking Payment...' : 'I Have Transferred — Check Now'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleLoadHostedPaystack(checkoutInfo.planId)}
                      className="w-full px-5 py-2.5 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-xs font-bold hover:bg-[#DCEAFE] cursor-pointer"
                    >
                      Prefer Card or USSD? Pay on Paystack Website
                    </button>
                  </>
                ) : (
                  <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 space-y-3">
                    <p className="text-xs text-[#92400E] leading-relaxed">
                      {checkoutInfo.transferError ||
                        'Direct bank transfer is temporarily unavailable. You can complete your payment on Paystack instead.'}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        onClick={() => requestBankTransferAccount(checkoutInfo.planId, checkoutSessionRef.current)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#FCD34D] text-[#92400E] text-xs font-bold hover:bg-[#FEF3C7] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry Transfer Account</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadHostedPaystack(checkoutInfo.planId)}
                        className="flex-1 px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs font-bold hover:bg-[#0B47A1] cursor-pointer"
                      >
                        Pay on Paystack Website
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {checkoutInfo.activeMethod === 'hosted' && (
              <div className="space-y-3">
                {checkoutInfo.hostedLoading ? (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-8 px-4 flex flex-col items-center justify-center gap-2.5 text-center">
                    <Loader2 className="w-6 h-6 text-[#1769E8] animate-spin" />
                    <p className="text-sm font-semibold text-[#172B4D]">Preparing Paystack checkout...</p>
                  </div>
                ) : checkoutInfo.hostedError ? (
                  <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-3">
                    <p className="text-xs text-[#991B1B]">{checkoutInfo.hostedError}</p>
                    <button
                      type="button"
                      onClick={() => handleLoadHostedPaystack(checkoutInfo.planId)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#1769E8] text-white text-xs font-bold hover:bg-[#0B47A1] cursor-pointer"
                    >
                      Try Again
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-[#4A5A73]">
                      Proceed to Paystack to pay by card, transfer, USSD, or bank app. Your subscription activates automatically once verified.
                    </p>
                    {checkoutInfo.authorizationUrl &&
                      /^https:\/\/([a-z0-9-]+\.)*paystack\.(com|co)\//i.test(checkoutInfo.authorizationUrl) && (
                        <a
                          href={checkoutInfo.authorizationUrl}
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 w-full text-center px-5 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1]"
                        >
                          <span>Pay {formatNaira(checkoutInfo.amountNgn)} on Paystack</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    {checkoutInfo.hostedReference && (
                      <button
                        type="button"
                        disabled={processingSub}
                        onClick={() => handleVerifyPayment(checkoutInfo.hostedReference!)}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] disabled:opacity-60 cursor-pointer"
                      >
                        {processingSub && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{processingSub ? 'Verifying...' : 'I Have Paid — Verify Now'}</span>
                      </button>
                    )}
                  </>
                )}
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
