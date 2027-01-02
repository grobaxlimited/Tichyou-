import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CreditCard,
  Flag,
  LayoutDashboard,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest, formatDate, formatNaira } from '../lib/api';
import type {
  AuditLog,
  Category,
  Certificate,
  EducationLevel,
  ExamTypeItem,
  Examination,
  PaymentRecord,
  PlatformSettings,
  ReportRecord,
  SubjectItem,
  SubscriptionPlan,
  SubscriptionRecord,
  TutorApplication,
  TutorProfile,
  Tutorial,
  UserPublic,
} from '../types';
import { EDUCATION_LEVELS } from '../lib/locations';
import { EmptyState, Modal, StatusText } from '../components/ui/Primitives';

type AdminTab =
  | 'overview'
  | 'applications'
  | 'tutors'
  | 'tutorials'
  | 'subscriptions'
  | 'certificates'
  | 'users'
  | 'settings';

export function AdminDashboardPage() {
  const { user, navigate, toast, refreshMeta, applySettingsUpdate } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const settingsDirtyRef = useRef(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const manualSubPlanInitRef = useRef(false);
  const [metrics, setMetrics] = useState({
    totalUsers: 0,
    approvedTutors: 0,
    pendingApplications: 0,
    activeSubscriptions: 0,
    expiredSubscriptions: 0,
    publishedTutorials: 0,
    disabledTutorials: 0,
    totalExaminations: 0,
    certificatesIssued: 0,
    subscriptionRevenueNgn: 0,
    openReports: 0,
  });
  const [applications, setApplications] = useState<TutorApplication[]>([]);
  const [tutors, setTutors] = useState<Array<TutorProfile & { hasActiveSubscription: boolean; tutorialCount: number; publishedCount: number }>>([]);
  const [tutorials, setTutorials] = useState<Array<Tutorial & { tutorName: string; tutorStatus: string }>>([]);
  const [subscriptions, setSubscriptions] = useState<Array<SubscriptionRecord & { tutorName: string }>>([]);
  const [payments, setPayments] = useState<Array<PaymentRecord & { tutorName: string; tutorEmail: string }>>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [exams, setExams] = useState<Array<Examination & { attemptsCount: number; bestResult: any }>>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [usersList, setUsersList] = useState<UserPublic[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [examTypes, setExamTypes] = useState<ExamTypeItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settingsForm, setSettingsForm] = useState<PlatformSettings | null>(null);

  // Filters & Modals
  const [userSearch, setUserSearch] = useState('');
  const [tutSearch, setTutSearch] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectLevel, setNewSubjectLevel] = useState<EducationLevel>('secondary_school');
  const [newExamName, setNewExamName] = useState('');
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [planForm, setPlanForm] = useState({
    name: '',
    billingCycle: 'monthly' as SubscriptionPlan['billingCycle'],
    priceNgn: 2000,
    durationDays: 30,
    maxTutorials: 5,
    features: '',
    isActive: true,
    isRecommended: false,
  });
  const [savingPlan, setSavingPlan] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [manualSubTutor, setManualSubTutor] = useState<{ userId: string; name: string } | null>(null);
  const [manualSubPlanId, setManualSubPlanId] = useState('');
  const [manualSubNote, setManualSubNote] = useState('');

  const [revokeCert, setRevokeCert] = useState<Certificate | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const loadAdmin = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const [
        ov,
        apps,
        tuts,
        listTuts,
        subs,
        pays,
        pls,
        exms,
        certs,
        usrs,
        rpts,
        cats,
        subsTax,
        examTax,
        logs,
        setRes,
      ] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest('/api/admin/tutor-applications'),
        apiRequest('/api/admin/tutors'),
        apiRequest('/api/admin/tutorials'),
        apiRequest('/api/admin/subscriptions'),
        apiRequest('/api/admin/payments'),
        apiRequest('/api/admin/plans'),
        apiRequest('/api/admin/examinations'),
        apiRequest('/api/admin/certificates'),
        apiRequest('/api/admin/users'),
        apiRequest('/api/admin/reports'),
        apiRequest('/api/admin/categories'),
        apiRequest('/api/admin/subjects'),
        apiRequest('/api/admin/exam-types'),
        apiRequest('/api/admin/audit-logs'),
        apiRequest('/api/admin/settings', { cache: 'no-store' }),
      ]);
      setMetrics(ov.metrics);
      setApplications(apps.applications);
      setTutors(tuts.tutors);
      setTutorials(listTuts.tutorials);
      setSubscriptions(subs.subscriptions);
      setPayments(pays.payments);
      setPlans(pls.plans);
      if (!manualSubPlanInitRef.current && pls.plans[0]) {
        manualSubPlanInitRef.current = true;
        setManualSubPlanId(pls.plans[0].id);
      }
      setExams(exms.examinations);
      setCertificates(certs.certificates);
      setUsersList(usrs.users);
      setReports(rpts.reports);
      setCategories(cats.categories);
      setSubjects(subsTax.subjects || []);
      setExamTypes(examTax.examTypes || []);
      setAuditLogs(logs.auditLogs);
      if (!settingsDirtyRef.current) {
        setSettingsForm(setRes.settings);
      }
    } catch {
      // Errors surfaced via toast on actions
    }
  }, [user]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      navigate('/');
    }
  }, [user, navigate]);

  if (!user || user.role !== 'admin') {
    return null;
  }

  const reviewApp = async (id: string, decision: 'approved' | 'rejected' | 'suspended') => {
    try {
      await apiRequest(`/api/admin/tutor-applications/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setApplications((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: decision } : a))
      );
      toast(`Application marked as ${decision}.`, 'success');
      await loadAdmin();
    } catch (err: any) {
      toast(err?.message || 'Action failed.', 'error');
    }
  };

  const toggleTutorStatus = async (profileId: string, nextStatus: 'approved' | 'suspended') => {
    try {
      await apiRequest(`/api/admin/tutors/${profileId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus }),
      });
      setTutors((prev) =>
        prev.map((t) => (t.id === profileId ? { ...t, status: nextStatus } : t))
      );
      toast(`Tutor ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`, 'success');
      await loadAdmin();
    } catch (err: any) {
      toast(err?.message || 'Action failed.', 'error');
    }
  };

  const updateTutorialStatus = async (id: string, status: 'published' | 'suspended' | 'delete') => {
    try {
      await apiRequest(`/api/admin/tutorials/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      toast(`Tutorial ${status === 'delete' ? 'removed' : `set to ${status}`}.`, 'success');
      await loadAdmin();
    } catch (err: any) {
      toast(err?.message || 'Action failed.', 'error');
    }
  };

  const toggleUserStatus = async (targetId: string, status: 'active' | 'suspended') => {
    try {
      await apiRequest(`/api/admin/users/${targetId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setUsersList((prev) =>
        prev.map((u) => (u.id === targetId ? { ...u, status } : u))
      );
      toast(`User account ${status}.`, 'success');
      await loadAdmin();
    } catch (err: any) {
      toast(err?.message || 'Action failed.', 'error');
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNgn = Math.round(Number(planForm.priceNgn));
    const durationDays = Math.round(Number(planForm.durationDays));
    const maxTutorials = Math.round(Number(planForm.maxTutorials));
    if (!planForm.name.trim()) {
      toast('Plan name is required.', 'error');
      return;
    }
    const isFreePlan = editingPlan?.id === 'plan_free';
    if (!Number.isFinite(priceNgn) || (isFreePlan ? priceNgn < 0 : priceNgn < 100)) {
      toast(isFreePlan ? 'Free plan price must be ₦0 or higher.' : 'Please enter a valid price of at least ₦100.', 'error');
      return;
    }
    if (!Number.isFinite(durationDays) || durationDays < 1) {
      toast('Duration must be at least 1 day.', 'error');
      return;
    }
    if (!Number.isFinite(maxTutorials) || maxTutorials < 1 || maxTutorials > 1000) {
      toast('Tutorial limit must be between 1 and 1000.', 'error');
      return;
    }

    setSavingPlan(true);
    try {
      const payload = {
        ...planForm,
        name: planForm.name.trim(),
        priceNgn,
        durationDays,
        maxTutorials,
      };
      if (editingPlan) {
        const res = await apiRequest<{ plan: SubscriptionPlan }>(`/api/admin/plans/${editingPlan.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setPlans((prev) => prev.map((p) => (p.id === res.plan.id ? res.plan : p)));
        toast(`Saved ${res.plan.name} (${formatNaira(res.plan.priceNgn)}).`, 'success');
      } else {
        const res = await apiRequest<{ plan: SubscriptionPlan }>('/api/admin/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setPlans((prev) => [...prev, res.plan]);
        toast(`Created ${res.plan.name} (${formatNaira(res.plan.priceNgn)}).`, 'success');
      }
      setPlanModalOpen(false);
      setEditingPlan(null);
      await Promise.all([loadAdmin(), refreshMeta()]);
    } catch (err: any) {
      toast(err?.message || 'Save failed.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleManualSub = async (action: 'activate' | 'deactivate') => {
    if (!manualSubTutor) return;
    try {
      await apiRequest('/api/admin/subscriptions/manual', {
        method: 'POST',
        body: JSON.stringify({
          tutorUserId: manualSubTutor.userId,
          action,
          planId: manualSubPlanId,
          note: manualSubNote,
        }),
      });
      toast(`Subscription manually ${action}d for ${manualSubTutor.name}.`, 'success');
      setManualSubTutor(null);
      setManualSubNote('');
      await loadAdmin();
    } catch (err: any) {
      toast(err?.message || 'Failed.', 'error');
    }
  };

  const handleRevokeCert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeCert) return;
    try {
      await apiRequest(`/api/admin/certificates/${revokeCert.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: revokeReason }),
      });
      toast(`Certificate ${revokeCert.certificateNumber} revoked.`, 'success');
      setRevokeCert(null);
      setRevokeReason('');
      await loadAdmin();
    } catch (err: any) {
      toast(err?.message || 'Revoke failed.', 'error');
    }
  };

  const handleRunExpirySweep = async () => {
    try {
      const res = await apiRequest<{ expiredCount: number; remindersSentCount: number }>('/api/admin/run-expiry-sweep', {
        method: 'POST',
      });
      toast(`Expiry check complete: ${res.expiredCount} expired, ${res.remindersSentCount} reminders sent.`, 'success');
      await loadAdmin();
    } catch (err: any) {
      toast(err?.message || 'Sweep failed.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName.trim(), isPopular: true }),
      });
      setNewCatName('');
      toast('Category added.', 'success');
      await loadAdmin();
      await refreshMeta();
    } catch (err: any) {
      toast(err?.message || 'Could not add category.', 'error');
    }
  };

  const updateSettingsField = <K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) => {
    settingsDirtyRef.current = true;
    setSettingsDirty(true);
    setSettingsForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setSavingSettings(true);
    try {
      const payload: PlatformSettings = {
        ...settingsForm,
        platformName: settingsForm.platformName.trim(),
        slogan: settingsForm.slogan.trim(),
        supportEmail: (settingsForm.supportEmail || '').trim(),
        supportWhatsapp: (settingsForm.supportWhatsapp || '').trim(),
        supportTelegram: (settingsForm.supportTelegram || '').trim(),
        supportPhone: (settingsForm.supportPhone || '').trim(),
        supportHours: (settingsForm.supportHours || '').trim(),
      };
      const res = await apiRequest<{ settings: PlatformSettings }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      settingsDirtyRef.current = false;
      setSettingsDirty(false);
      if (res?.settings) {
        setSettingsForm(res.settings);
        applySettingsUpdate(res.settings);
      }
      toast('Platform & contact settings saved to database.', 'success');
      await refreshMeta();
    } catch (err: any) {
      toast(err?.message || 'Save failed.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'applications', label: `Applications (${metrics.pendingApplications})`, icon: <UserCheck className="w-4 h-4" /> },
    { id: 'tutors', label: 'Tutors', icon: <Users className="w-4 h-4" /> },
    { id: 'tutorials', label: 'Tutorials', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'subscriptions', label: 'Plans & Billing', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'certificates', label: 'Exams & Certs', icon: <Award className="w-4 h-4" /> },
    { id: 'users', label: `Users & Reports (${metrics.openReports})`, icon: <Flag className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings & Logs', icon: <Settings className="w-4 h-4" /> },
  ];

  const filteredTutorials = tutorials.filter((t) =>
    `${t.title} ${t.category} ${t.tutorName}`.toLowerCase().includes(tutSearch.toLowerCase())
  );
  const filteredUsers = usersList.filter((u) =>
    `${u.fullName} ${u.email}`.toLowerCase().includes(userSearch.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 space-y-1">
          <div className="px-4 pb-3 mb-2 border-b border-[#E2E8F0]">
            <p className="text-xs font-semibold text-[#1769E8]">Administration</p>
            <p className="text-sm font-bold text-[#172B4D] truncate">{user.fullName}</p>
          </div>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#F1F6FF] text-[#1769E8]'
                  : 'text-[#4A5A73] hover:bg-[#F3F5F8] hover:text-[#172B4D]'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </aside>

        {/* Main Panel */}
        <main className="lg:col-span-9 space-y-6">
          {tab === 'overview' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">Admin Overview</h1>
                  <p className="text-sm text-[#5A6B85] mt-1">Platform-wide management across users, tutors, subscriptions, and certificates.</p>
                </div>
                <button
                  type="button"
                  onClick={handleRunExpirySweep}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold hover:bg-[#DCEAFE] whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Run Expiry Sweep
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  ['Registered Users', metrics.totalUsers],
                  ['Approved Tutors', metrics.approvedTutors],
                  ['Pending Apps', metrics.pendingApplications],
                  ['Active Subs', metrics.activeSubscriptions],
                  ['Expired Subs', metrics.expiredSubscriptions],
                  ['Published Tutorials', metrics.publishedTutorials],
                  ['Disabled Tutorials', metrics.disabledTutorials],
                  ['Examinations', metrics.totalExaminations],
                  ['Certificates Issued', metrics.certificatesIssued],
                  ['Revenue', formatNaira(metrics.subscriptionRevenueNgn)],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                    <p className="text-xs font-semibold text-[#64748B]">{label}</p>
                    <p className="text-xl font-extrabold text-[#172B4D] mt-1 font-mono tabular-nums">{val}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'applications' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-extrabold text-[#172B4D]">Tutor Applications</h1>
              {applications.length === 0 ? (
                <EmptyState
                  icon={<UserCheck className="w-6 h-6" />}
                  title="No tutor applications yet"
                  description="New free tutor applications submitted by users appear here for review."
                />
              ) : (
                <div className="space-y-3">
                  {applications.map((app) => (
                    <div key={app.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#172B4D]">{app.fullName}</h3>
                          <p className="text-xs text-[#5A6B85]">
                            {app.location} · WhatsApp: {app.whatsappNumber} · Applied {formatDate(app.submittedAt)}
                          </p>
                        </div>
                        <StatusText
                          label={app.status.toUpperCase()}
                          tone={app.status === 'approved' ? 'blue' : app.status === 'pending' ? 'amber' : 'red'}
                        />
                      </div>
                      <p className="text-sm text-[#334155]">{app.bio}</p>
                      <div className="text-xs text-[#5A6B85] space-y-1">
                        <p>
                          <strong>Category:</strong> {EDUCATION_LEVELS.find((l) => l.id === app.educationLevel)?.label || 'Academic'} ·{' '}
                          <strong>Status:</strong> {app.academicStatus === 'current_student' ? 'Current Student Tutor' : app.academicStatus === 'graduate' ? 'Graduate Tutor' : 'Professional Tutor'}
                        </p>
                        {app.examTypes && app.examTypes.length > 0 && (
                          <p><strong>Exam Types:</strong> {app.examTypes.join(', ')}</p>
                        )}
                        <p>
                          <strong>Subjects/Skills:</strong> {app.expertise.join(', ')} · <strong>Experience:</strong> {app.experience}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2">
                        {app.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => reviewApp(app.id, 'approved')}
                            className="px-4 py-1.5 rounded-lg bg-[#1769E8] text-white text-xs font-semibold hover:bg-[#0B47A1] cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {app.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => reviewApp(app.id, 'rejected')}
                            className="px-4 py-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                          >
                            Reject
                          </button>
                        )}
                        {app.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => reviewApp(app.id, 'suspended')}
                            className="px-4 py-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
                          >
                            Suspend
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'tutors' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-extrabold text-[#172B4D]">Tutor Management</h1>
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F5F8] text-xs font-semibold text-[#4A5A73]">
                    <tr>
                      <th className="px-4 py-3">Tutor</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Subscription</th>
                      <th className="px-4 py-3">Tutorials</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {tutors.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#172B4D]">{t.fullName}</p>
                          <p className="text-xs text-[#64748B]">{t.location}</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusText
                            label={t.status}
                            tone={t.status === 'approved' ? 'blue' : 'red'}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <StatusText
                            label={t.hasActiveSubscription ? 'Paid Active' : 'Free Plan'}
                            tone={t.hasActiveSubscription ? 'blue' : 'slate'}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs font-mono tabular-nums">
                          {t.publishedCount}/{t.tutorialCount}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setManualSubTutor({ userId: t.userId, name: t.fullName })}
                            className="px-3 py-1 rounded-lg bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold cursor-pointer"
                          >
                            Subscription
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleTutorStatus(t.id, t.status === 'suspended' ? 'approved' : 'suspended')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                              t.status === 'suspended'
                                ? 'bg-[#1769E8] text-white'
                                : 'bg-[#FEF2F2] text-[#B91C1C]'
                            }`}
                          >
                            {t.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'tutorials' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold text-[#172B4D]">Tutorial Management</h1>
                <input
                  value={tutSearch}
                  onChange={(e) => setTutSearch(e.target.value)}
                  placeholder="Search tutorials..."
                  className="rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm outline-none focus:border-[#1769E8]"
                />
              </div>
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F5F8] text-xs font-semibold text-[#4A5A73]">
                    <tr>
                      <th className="px-4 py-3">Title</th>
                      <th className="px-4 py-3">Tutor</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredTutorials.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#172B4D]">{t.title}</p>
                          <p className="text-xs text-[#64748B]">{t.category}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#334155]">{t.tutorName}</td>
                        <td className="px-4 py-3">
                          <StatusText
                            label={t.status}
                            tone={t.status === 'published' ? 'blue' : t.status === 'suspended' ? 'red' : 'amber'}
                          />
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          {t.status !== 'suspended' ? (
                            <button
                              type="button"
                              onClick={() => updateTutorialStatus(t.id, 'suspended')}
                              className="px-3 py-1 rounded-lg bg-[#FFFBEB] text-[#92400E] text-xs font-semibold cursor-pointer"
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => updateTutorialStatus(t.id, 'published')}
                              className="px-3 py-1 rounded-lg bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold cursor-pointer"
                            >
                              Restore
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => updateTutorialStatus(t.id, 'delete')}
                            className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'subscriptions' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h1 className="text-2xl font-extrabold text-[#172B4D]">Subscription Plans & Billing</h1>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlan(null);
                    setPlanForm({
                      name: '',
                      billingCycle: 'monthly',
                      priceNgn: 2000,
                      durationDays: 30,
                      maxTutorials: 5,
                      features: 'List up to 5 different tutorials in 30 days, Connect learners, Issue certificates',
                      isActive: true,
                      isRecommended: false,
                    });
                    setPlanModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold cursor-pointer"
                >
                  New Plan
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {plans.map((p) => (
                  <div key={p.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#172B4D]">{p.name}</h3>
                      <StatusText label={p.isActive ? 'Available' : 'Hidden'} tone={p.isActive ? 'blue' : 'slate'} />
                    </div>
                    <p className="text-2xl font-extrabold font-mono text-[#1769E8] mt-1 tabular-nums">
                      {Number(p.priceNgn) <= 0 ? 'Free (₦0)' : formatNaira(p.priceNgn)}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {p.durationDays} days · Up to {p.maxTutorials || 5} tutorials
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPlan(p);
                        setPlanForm({
                          name: p.name,
                          billingCycle: p.billingCycle,
                          priceNgn: p.priceNgn,
                          durationDays: p.durationDays,
                          maxTutorials: p.maxTutorials || 5,
                          features: p.features.join(', '),
                          isActive: p.isActive,
                          isRecommended: Boolean(p.isRecommended),
                        });
                        setPlanModalOpen(true);
                      }}
                      className="mt-4 w-full py-2 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold cursor-pointer"
                    >
                      Edit Plan
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <h2 className="text-base font-bold text-[#172B4D] mb-2">Recent Subscriptions</h2>
                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F3F5F8] text-xs font-semibold text-[#4A5A73]">
                      <tr>
                        <th className="px-4 py-3">Tutor</th>
                        <th className="px-4 py-3">Plan</th>
                        <th className="px-4 py-3">Expires</th>
                        <th className="px-4 py-3">Source</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {subscriptions.slice(0, 30).map((s) => {
                        const expiresMs = new Date(s.expiresAt).getTime();
                        const msLeft = expiresMs - Date.now();
                        const isFreeRecord = s.planId === 'plan_free' || Number(s.priceNgn) <= 0;
                        const isCurrentlyActive = s.status === 'active' && !isFreeRecord && msLeft > 0;
                        const daysLeft = isCurrentlyActive ? Math.max(1, Math.ceil(msLeft / 86400000)) : 0;
                        const statusLabel = isCurrentlyActive
                          ? `Active · ${daysLeft}d left`
                          : s.status === 'expired' || (s.status === 'active' && msLeft <= 0)
                            ? 'Expired (Free Plan)'
                            : isFreeRecord
                              ? 'Free Plan'
                              : s.status;
                        return (
                          <tr key={s.id}>
                            <td className="px-4 py-3 font-semibold text-[#172B4D]">{s.tutorName}</td>
                            <td className="px-4 py-3 text-xs">{s.planName} ({formatNaira(s.priceNgn)})</td>
                            <td className="px-4 py-3 text-xs tabular-nums">{formatDate(s.expiresAt)}</td>
                            <td className="px-4 py-3 text-xs font-mono text-[#64748B]">{s.source}</td>
                            <td className="px-4 py-3">
                              <StatusText
                                label={statusLabel}
                                tone={isCurrentlyActive ? 'blue' : s.status === 'cancelled' ? 'slate' : 'amber'}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {payments.length > 0 && (
                <div>
                  <h2 className="text-base font-bold text-[#172B4D] mb-2">Payment Transactions</h2>
                  <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F3F5F8] text-xs font-semibold text-[#4A5A73]">
                        <tr>
                          <th className="px-4 py-3">Tutor</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Reference</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-3 text-xs">{p.tutorName}</td>
                            <td className="px-4 py-3 font-mono tabular-nums">{formatNaira(p.amountNgn)}</td>
                            <td className="px-4 py-3 font-mono text-xs text-[#64748B]">{p.reference}</td>
                            <td className="px-4 py-3"><StatusText label={p.status} tone={p.status === 'verified' ? 'blue' : 'amber'} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'certificates' && (
            <div className="space-y-6">
              <h1 className="text-2xl font-extrabold text-[#172B4D]">Examinations & Certificates</h1>

              <div>
                <h2 className="text-base font-bold text-[#172B4D] mb-2">Issued Certificates ({certificates.length})</h2>
                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F3F5F8] text-xs font-semibold text-[#4A5A73]">
                      <tr>
                        <th className="px-4 py-3">ID</th>
                        <th className="px-4 py-3">Learner</th>
                        <th className="px-4 py-3">Tutor</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {certificates.map((c) => (
                        <tr key={c.id}>
                          <td className="px-4 py-3 font-mono text-xs">{c.certificateNumber}</td>
                          <td className="px-4 py-3 font-semibold text-[#172B4D]">{c.learnerName}</td>
                          <td className="px-4 py-3 text-xs">{c.tutorName}</td>
                          <td className="px-4 py-3 text-xs capitalize">{c.type}</td>
                          <td className="px-4 py-3"><StatusText label={c.status} tone={c.status === 'valid' ? 'blue' : 'red'} /></td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/verify/${c.certificateNumber}`)}
                              className="px-3 py-1 rounded-lg bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold cursor-pointer"
                            >
                              Verify
                            </button>
                            {c.status === 'valid' && (
                              <button
                                type="button"
                                onClick={() => setRevokeCert(c)}
                                className="px-3 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h2 className="text-base font-bold text-[#172B4D] mb-2">Examinations ({exams.length})</h2>
                {exams.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No examinations created yet.</p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
                    {exams.map((ex) => (
                      <div key={ex.id} className="px-5 py-3.5 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-bold text-[#172B4D]">{ex.title}</p>
                          <p className="text-xs text-[#64748B]">Tutor: {ex.tutorName} · Learner: {ex.learnerName}</p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[#334155]">
                          {ex.attemptsCount} attempt(s)
                          {ex.bestResult ? ` · Best ${ex.bestResult.percentage}%` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold text-[#172B4D]">Users & Reports</h1>
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search users..."
                  className="rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm outline-none focus:border-[#1769E8]"
                />
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F5F8] text-xs font-semibold text-[#4A5A73]">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#172B4D]">{u.fullName}</p>
                          <p className="text-xs text-[#64748B]">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize">{u.role}</td>
                        <td className="px-4 py-3"><StatusText label={u.status} tone={u.status === 'active' ? 'blue' : 'red'} /></td>
                        <td className="px-4 py-3 text-right">
                          {u.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => toggleUserStatus(u.id, u.status === 'active' ? 'suspended' : 'active')}
                              className="px-3 py-1 rounded-lg bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold cursor-pointer"
                            >
                              {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h2 className="text-base font-bold text-[#172B4D] mb-2">Reports ({reports.length})</h2>
                {reports.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No submitted reports.</p>
                ) : (
                  <div className="space-y-2">
                    {reports.map((r) => (
                      <div key={r.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-bold text-[#172B4D]">{r.targetLabel}</p>
                          <p className="text-xs text-[#4A5A73] mt-0.5">{r.reason}</p>
                        </div>
                        {r.status !== 'resolved' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/reports/${r.id}/resolve`, { method: 'POST', body: JSON.stringify({ status: 'resolved' }) });
                              toast('Report resolved.', 'success');
                              loadAdmin();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#1769E8] text-white text-xs font-semibold cursor-pointer"
                          >
                            Resolve
                          </button>
                        ) : (
                          <StatusText label="Resolved" tone="blue" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'settings' && settingsForm && (
            <div className="space-y-6">
              <h1 className="text-2xl font-extrabold text-[#172B4D]">Platform Settings & Audit Logs</h1>

              <form onSubmit={handleSaveSettings} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5 max-w-2xl">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#172B4D]">General Platform Settings</h2>
                    <p className="text-xs text-[#64748B] mt-0.5">Changes saved here are stored in the database and update across the app immediately.</p>
                  </div>
                  {settingsDirty ? (
                    <span className="text-xs font-semibold text-[#92400E] bg-[#FFFBEB] px-2.5 py-1 rounded-lg">
                      Unsaved changes
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-[#0B47A1] bg-[#F1F6FF] px-2.5 py-1 rounded-lg">
                      Synced
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Platform Name</label>
                    <input
                      value={settingsForm.platformName}
                      onChange={(e) => updateSettingsField('platformName', e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Brand Slogan</label>
                    <input
                      value={settingsForm.slogan}
                      onChange={(e) => updateSettingsField('slogan', e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
                  <div>
                    <h2 className="text-base font-bold text-[#172B4D]">Contact Us Page Channels</h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Anything you enter here reflects live on the public <strong>Contact</strong> page. Leave a field blank to mark it unavailable.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-[#172B4D] mb-1">Support Email</label>
                      <input
                        type="email"
                        placeholder="support@grobaax.com"
                        value={settingsForm.supportEmail || ''}
                        onChange={(e) => updateSettingsField('supportEmail', e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#172B4D] mb-1">WhatsApp Number or Link</label>
                      <input
                        placeholder="+2348012345678 or https://wa.me/..."
                        value={settingsForm.supportWhatsapp || ''}
                        onChange={(e) => updateSettingsField('supportWhatsapp', e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#172B4D] mb-1">Telegram Username or Link</label>
                      <input
                        placeholder="@grobaax or https://t.me/..."
                        value={settingsForm.supportTelegram || ''}
                        onChange={(e) => updateSettingsField('supportTelegram', e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#172B4D] mb-1">Phone Call Number</label>
                      <input
                        placeholder="+2348012345678"
                        value={settingsForm.supportPhone || ''}
                        onChange={(e) => updateSettingsField('supportPhone', e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#172B4D] mb-1">Support Hours (optional)</label>
                    <input
                      placeholder="e.g. Mon – Sat, 8:00 AM – 6:00 PM"
                      value={settingsForm.supportHours || ''}
                      onChange={(e) => updateSettingsField('supportHours', e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-sm text-[#334155]">
                  <input
                    type="checkbox"
                    checked={settingsForm.allowReapplyAfterRejection}
                    onChange={(e) => updateSettingsField('allowReapplyAfterRejection', e.target.checked)}
                  />
                  Allow rejected applicants to reapply
                </label>
                <p className="text-xs text-[#64748B]">
                  Payment Gateway Status: <strong>{settingsForm.paystackConfigured ? 'Paystack Live/Test Key Configured' : 'Sandbox Mode (add PAYSTACK_SECRET_KEY in Secrets to enable live Paystack)'}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
                  >
                    {savingSettings ? 'Saving...' : 'Save Settings'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/contact')}
                    className="px-5 py-2.5 rounded-xl bg-[#F1F6FF] text-[#0B47A1] text-sm font-semibold hover:bg-[#DCEAFE] cursor-pointer"
                  >
                    View Contact Page
                  </button>
                </div>
              </form>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
                <h2 className="text-base font-bold text-[#172B4D]">Categories</h2>
                <form onSubmit={handleAddCategory} className="flex gap-2">
                  <input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Add new category..."
                    className="flex-1 rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm outline-none focus:border-[#1769E8]"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer">
                    Add
                  </button>
                </form>
                <div className="flex flex-wrap gap-3 pt-2">
                  {categories.map((cat) => (
                    <span key={cat.id} className="inline-flex items-center gap-1.5 text-sm text-[#334155]">
                      {cat.name}
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
                          loadAdmin();
                          refreshMeta();
                        }}
                        aria-label={`Remove ${cat.name}`}
                        className="text-[#94A3B8] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Educational Taxonomy Management (Subjects & Exam Types) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 max-w-4xl">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                  <h2 className="text-base font-bold text-[#172B4D]">Subjects ({subjects.length})</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newSubjectName.trim()) return;
                      await apiRequest('/api/admin/subjects', {
                        method: 'POST',
                        body: JSON.stringify({ name: newSubjectName.trim(), educationLevel: newSubjectLevel }),
                      });
                      setNewSubjectName('');
                      toast('Subject added.', 'success');
                      loadAdmin();
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      value={newSubjectName}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      placeholder="New subject..."
                      className="flex-1 rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#1769E8]"
                    />
                    <select
                      value={newSubjectLevel}
                      onChange={(e) => setNewSubjectLevel(e.target.value as EducationLevel)}
                      className="rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs"
                    >
                      {EDUCATION_LEVELS.map((l) => (
                        <option key={l.id} value={l.id}>{l.short}</option>
                      ))}
                    </select>
                    <button type="submit" className="px-3.5 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold">Add</button>
                  </form>
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pt-1">
                    {subjects.map((s) => (
                      <span key={s.id} className="inline-flex items-center gap-1 text-xs text-[#334155] bg-[#F5F8FF] px-2.5 py-1 rounded-lg border border-[#DCE6F5]">
                        {s.name}
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/subjects/${s.id}`, { method: 'DELETE' });
                            loadAdmin();
                          }}
                          className="text-[#94A3B8] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                  <h2 className="text-base font-bold text-[#172B4D]">Exam Types ({examTypes.length})</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newExamName.trim()) return;
                      await apiRequest('/api/admin/exam-types', {
                        method: 'POST',
                        body: JSON.stringify({ name: newExamName.trim() }),
                      });
                      setNewExamName('');
                      toast('Exam type added.', 'success');
                      loadAdmin();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={newExamName}
                      onChange={(e) => setNewExamName(e.target.value)}
                      placeholder="e.g. GCE, Mock Exam..."
                      className="flex-1 rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#1769E8]"
                    />
                    <button type="submit" className="px-3.5 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-semibold">Add</button>
                  </form>
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pt-1">
                    {examTypes.map((ex) => (
                      <span key={ex.id} className="inline-flex items-center gap-1 text-xs text-[#334155] bg-[#F5F8FF] px-2.5 py-1 rounded-lg border border-[#DCE6F5]">
                        {ex.name}
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/exam-types/${ex.id}`, { method: 'DELETE' });
                            loadAdmin();
                          }}
                          className="text-[#94A3B8] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-base font-bold text-[#172B4D] mb-2">Audit Logs</h2>
                <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white max-h-80 overflow-y-auto">
                  {auditLogs.length === 0 ? (
                    <p className="p-4 text-sm text-[#64748B]">No admin actions recorded yet.</p>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={log.id} className="px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span>
                          <strong className="text-[#172B4D]">{log.action}</strong> — {log.details}
                        </span>
                        <span className="text-[#64748B] shrink-0">{log.actorName} · {formatDate(log.createdAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Plan Modal */}
      <Modal open={planModalOpen} title={editingPlan ? 'Edit Subscription Plan' : 'Create Subscription Plan'} onClose={() => setPlanModalOpen(false)}>
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Plan Name</label>
              <input required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Cycle</label>
              <select value={planForm.billingCycle} onChange={(e) => setPlanForm({ ...planForm, billingCycle: e.target.value as SubscriptionPlan['billingCycle'] })} className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm bg-white">
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annual">Annual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Price (₦)</label>
              <input required type="number" min={editingPlan?.id === 'plan_free' ? 0 : 100} value={planForm.priceNgn} onChange={(e) => setPlanForm({ ...planForm, priceNgn: Number(e.target.value) })} className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Duration (days)</label>
              <input required type="number" min={1} value={planForm.durationDays} onChange={(e) => setPlanForm({ ...planForm, durationDays: Number(e.target.value) })} className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm font-mono tabular-nums" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Tutorial Limit (max tutorials)</label>
              <input required type="number" min={1} max={1000} value={planForm.maxTutorials} onChange={(e) => setPlanForm({ ...planForm, maxTutorials: Number(e.target.value) })} className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm font-mono tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Features (comma-separated)</label>
            <textarea rows={2} value={planForm.features} onChange={(e) => setPlanForm({ ...planForm, features: e.target.value })} className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-4 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={planForm.isActive} onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })} /> Active</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={planForm.isRecommended} onChange={(e) => setPlanForm({ ...planForm, isRecommended: e.target.checked })} /> Highlight Popular</label>
          </div>
          <button type="submit" disabled={savingPlan} className="w-full py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer">
            {savingPlan ? 'Saving Plan...' : 'Save Plan'}
          </button>
        </form>
      </Modal>

      {/* Manual Subscription Modal */}
      <Modal open={Boolean(manualSubTutor)} title={manualSubTutor ? `Manage Subscription: ${manualSubTutor.name}` : ''} onClose={() => setManualSubTutor(null)}>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Plan for Manual Activation</label>
            <select value={manualSubPlanId} onChange={(e) => setManualSubPlanId(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm">
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.id === 'plan_free' || Number(p.priceNgn) <= 0 ? 'Free (Default Tier)' : formatNaira(p.priceNgn)} ({p.durationDays} days · up to {p.maxTutorials || 5} tutorials){p.isActive ? '' : ' [Hidden]'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Audit Note</label>
            <input value={manualSubNote} onChange={(e) => setManualSubNote(e.target.value)} placeholder="Reason for manual change..." className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => handleManualSub('activate')} className="flex-1 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer">Activate Plan</button>
            <button type="button" onClick={() => handleManualSub('deactivate')} className="flex-1 py-2.5 rounded-xl bg-[#FEF2F2] text-[#B91C1C] text-sm font-semibold cursor-pointer">Deactivate</button>
          </div>
        </div>
      </Modal>

      {/* Revoke Certificate Modal */}
      <Modal open={Boolean(revokeCert)} title="Revoke Certificate" onClose={() => setRevokeCert(null)}>
        <form onSubmit={handleRevokeCert} className="space-y-4">
          <p className="text-sm text-[#4A5A73]">
            Revoke certificate <strong>{revokeCert?.certificateNumber}</strong> issued to <strong>{revokeCert?.learnerName}</strong>.
          </p>
          <textarea required rows={3} value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} placeholder="Reason for revocation..." className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer">Confirm Revocation</button>
        </form>
      </Modal>
    </div>
  );
}
