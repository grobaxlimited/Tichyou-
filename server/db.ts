import fs from 'node:fs';
import path from 'node:path';
import type {
  AcademicTutorStatus,
  AccountStatus,
  AuditLog,
  Category,
  Certificate,
  EducationLevel,
  ExamTypeItem,
  Examination,
  ExaminationQuestion,
  ExaminationResult,
  LearningRecord,
  NotificationItem,
  PaymentRecord,
  PlatformSettings,
  ReportRecord,
  SubjectItem,
  SubscriptionPlan,
  SubscriptionRecord,
  TutorApplication,
  TutorLearnerConnection,
  TutorProfile,
  Tutorial,
  TutorialCardView,
  UserPublic,
  UserRole,
} from '../src/types';
import {
  EXAM_TYPES,
  PRIMARY_SUBJECTS,
  SECONDARY_SUBJECTS,
  VOCATIONAL_SKILLS,
} from '../src/lib/locations';
import { DATA_DIR, ensureDirectories, generateId } from './security';

export interface UserEntity {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: AccountStatus;
  avatarUrl?: string;
  phone?: string;
  state?: string;
  lga?: string;
  city?: string;
  location?: string;
  createdAt: string;
}

export interface ExaminationAttemptEntity {
  id: string;
  examinationId: string;
  learnerUserId: string;
  attemptNumber: number;
  answers: Array<{
    questionId: string;
    answer: string;
  }>;
  startedAt: string;
  submittedAt: string;
}

export interface AdminUserEntity {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  createdAt: string;
  source: 'claimed' | 'env_passcode' | 'demo' | 'supabase_uid';
}

export interface DatabaseSchema {
  users: UserEntity[];
  tutorProfiles: TutorProfile[];
  tutorApplications: TutorApplication[];
  tutorials: Tutorial[];
  categories: Category[];
  subjects: SubjectItem[];
  examTypes: ExamTypeItem[];
  subscriptionPlans: SubscriptionPlan[];
  subscriptions: SubscriptionRecord[];
  payments: PaymentRecord[];
  tutorLearnerConnections: TutorLearnerConnection[];
  learningRecords: LearningRecord[];
  examinations: Examination[];
  examinationQuestions: ExaminationQuestion[];
  examinationAttempts: ExaminationAttemptEntity[];
  examinationResults: ExaminationResult[];
  certificates: Certificate[];
  notifications: NotificationItem[];
  reports: ReportRecord[];
  adminUsers: AdminUserEntity[];
  auditLogs: AuditLog[];
  settings: Omit<PlatformSettings, 'paystackConfigured' | 'paystackPublicKeyHint'>;
}

const DB_FILE = path.resolve(DATA_DIR, 'tichyou-db.json');

function createSeedDatabase(): DatabaseSchema {
  const now = new Date().toISOString();
  const oneYearLater = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();

  const categories: Category[] = [
    { id: 'cat_math', name: 'Mathematics', slug: 'mathematics', description: 'Algebra, geometry, calculus, JAMB & WAEC prep', iconName: 'calculator', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_design', name: 'Graphic Design', slug: 'graphic-design', description: 'Photoshop, Canva, brand identity, visual layout', iconName: 'palette', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_prog', name: 'Programming', slug: 'programming', description: 'Python, JavaScript, problem solving & automation', iconName: 'code', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_cook', name: 'Cooking', slug: 'cooking', description: 'Nigerian dishes, continental cuisine & baking', iconName: 'utensils', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_web', name: 'Web Development', slug: 'web-development', description: 'HTML, CSS, React, responsive websites', iconName: 'globe', isPopular: true, createdAt: daysAgo(85) },
    { id: 'cat_photo', name: 'Photography', slug: 'photography', description: 'Portrait lighting, smartphone & DSLR editing', iconName: 'camera', isPopular: true, createdAt: daysAgo(85) },
    { id: 'cat_eng', name: 'English Language', slug: 'english-language', description: 'Grammar, essay writing, IELTS & speaking fluency', iconName: 'book', isPopular: true, createdAt: daysAgo(80) },
    { id: 'cat_biz', name: 'Business', slug: 'business', description: 'Bookkeeping, strategy, sales & small business setup', iconName: 'briefcase', isPopular: true, createdAt: daysAgo(80) },
    { id: 'cat_fashion', name: 'Fashion Design', slug: 'fashion-design', description: 'Pattern drafting, sewing & garment finishing', iconName: 'scissors', isPopular: false, createdAt: daysAgo(75) },
    { id: 'cat_music', name: 'Music', slug: 'music', description: 'Piano, guitar, voice training & music theory', iconName: 'music', isPopular: false, createdAt: daysAgo(75) },
    { id: 'cat_mkt', name: 'Digital Marketing', slug: 'digital-marketing', description: 'Social media growth, SEO, content & ads', iconName: 'megaphone', isPopular: false, createdAt: daysAgo(70) },
    { id: 'cat_chem', name: 'Chemistry', slug: 'chemistry', description: 'Organic, inorganic & lab exam preparation', iconName: 'flask', isPopular: false, createdAt: daysAgo(70) },
  ];

  const subscriptionPlans: SubscriptionPlan[] = [
    {
      id: 'plan_free',
      name: 'Free',
      billingCycle: 'monthly',
      priceNgn: 0,
      durationDays: 30,
      maxTutorials: 3,
      features: [
        'Add up to 3 tutorials (limited preview only)',
        'Tutor identity, name & photo stay hidden',
        'WhatsApp & booking connections disabled',
        'Upgrade to Starter or Pro for full visibility',
      ],
      isActive: true,
      isRecommended: false,
      createdAt: daysAgo(90),
      updatedAt: daysAgo(90),
    },
    {
      id: 'plan_starter',
      name: 'Starter',
      billingCycle: 'monthly',
      priceNgn: 2000,
      durationDays: 30,
      maxTutorials: 5,
      features: [
        'List up to 5 different tutorials in 30 days',
        'Full tutorial visibility & public tutor profile',
        'WhatsApp & booking connections unlocked',
        'Approve learners & issue certificates',
      ],
      isActive: true,
      isRecommended: false,
      createdAt: daysAgo(90),
      updatedAt: daysAgo(90),
    },
    {
      id: 'plan_pro',
      name: 'Pro',
      billingCycle: 'monthly',
      priceNgn: 4000,
      durationDays: 30,
      maxTutorials: 10,
      features: [
        'List up to 10 different tutorials in 30 days',
        'Full tutorial visibility & public tutor profile',
        'WhatsApp & booking connections unlocked',
        'Approve learners, exams & certificates',
        'Priority listing visibility',
      ],
      isActive: true,
      isRecommended: true,
      createdAt: daysAgo(90),
      updatedAt: daysAgo(90),
    },
  ];

  // Zero mock users, tutors, tutorials, certificates, or demo records.
  return {
    users: [],
    tutorProfiles: [],
    tutorApplications: [],
    tutorials: [],
    categories,
    subjects: [],
    examTypes: [],
    subscriptionPlans,
    subscriptions: [],
    payments: [],
    tutorLearnerConnections: [],
    learningRecords: [],
    examinations: [],
    examinationQuestions: [],
    examinationAttempts: [],
    examinationResults: [],
    certificates: [],
    notifications: [],
    reports: [],
    adminUsers: [],
    auditLogs: [],
    settings: {
      platformName: 'Grobaax',
      slogan: 'Find Your Tutor. Learn Better. Achieve More.',
      primaryColor: '#1769E8',
      deepColor: '#0B47A1',
      lightColor: '#60A5FA',
      iceColor: '#F5F8FF',
      supportEmail: 'support@grobaax.com',
      supportWhatsapp: '',
      supportTelegram: '',
      supportPhone: '',
      supportHours: '',
      allowReapplyAfterRejection: true,
    },
  };
}

let dbInstance: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (dbInstance) return dbInstance;
  ensureDirectories();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.tutorials)) {
        dbInstance = parsed;
        return dbInstance;
      }
    } catch {
      // Fall back to fresh seed if corrupted
    }
  }
  dbInstance = createSeedDatabase();
  saveDb();
  return dbInstance;
}

export type DbSaveListener = (db: DatabaseSchema) => void;
const dbSaveListeners = new Set<DbSaveListener>();

export function registerDbSaveListener(listener: DbSaveListener): () => void {
  dbSaveListeners.add(listener);
  return () => {
    dbSaveListeners.delete(listener);
  };
}

let isNotifyingListeners = false;

export function saveDb(options?: { skipSync?: boolean }): void {
  if (!dbInstance) return;
  ensureDirectories();
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(dbInstance, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);

  if (!options?.skipSync && !isNotifyingListeners) {
    isNotifyingListeners = true;
    try {
      for (const listener of dbSaveListeners) {
        try {
          listener(dbInstance);
        } catch {
          // Never allow persistence listener errors to interrupt local atomic saves
        }
      }
    } finally {
      isNotifyingListeners = false;
    }
  }
}

export function addNotification(
  userId: string,
  type: string,
  title: string,
  message: string,
  actionRoute?: string
): NotificationItem {
  const db = getDb();
  const item: NotificationItem = {
    id: generateId('ntf'),
    userId,
    type,
    title,
    message,
    isRead: false,
    actionRoute,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(item);
  // Keep latest 500 notifications overall to stay lean
  if (db.notifications.length > 500) {
    db.notifications = db.notifications.slice(0, 500);
  }
  return item;
}

export function addAuditLog(
  actor: { id: string; fullName: string; role: UserRole },
  action: string,
  entityType: string,
  entityId: string,
  details: string
): void {
  const db = getDb();
  const log: AuditLog = {
    id: generateId('aud'),
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
  if (db.auditLogs.length > 1000) {
    db.auditLogs = db.auditLogs.slice(0, 1000);
  }
}

export function isPaidSubscription(sub: SubscriptionRecord | null | undefined): boolean {
  if (!sub || sub.status !== 'active') return false;
  if (new Date(sub.expiresAt).getTime() <= Date.now()) return false;
  return sub.planId !== 'plan_free' && Number(sub.priceNgn) > 0;
}

export function getFreePlan(): SubscriptionPlan | undefined {
  const db = getDb();
  return (
    db.subscriptionPlans.find((p) => p.id === 'plan_free') ||
    db.subscriptionPlans.find((p) => Number(p.priceNgn) === 0 && p.isActive)
  );
}

export function getActiveSubscription(tutorUserId: string): SubscriptionRecord | null {
  const db = getDb();
  const now = Date.now();
  const subs = db.subscriptions
    .filter(
      (s) =>
        s.tutorUserId === tutorUserId &&
        s.status === 'active' &&
        s.planId !== 'plan_free' &&
        Number(s.priceNgn) > 0
    )
    .sort((a, b) => new Date(b.expiresAt).getTime() - new Date(a.expiresAt).getTime());
  const active = subs.find((s) => new Date(s.expiresAt).getTime() > now);
  return active || null;
}

export function hasActivePaidSubscription(tutorUserId: string): boolean {
  return Boolean(getActiveSubscription(tutorUserId));
}

export function redactContactDetails(text: string): string {
  if (!text) return '';
  return text
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link hidden]')
    .replace(/\bwa\.me\/\S+/gi, '[link hidden]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email hidden]')
    .replace(/(?:\+?234[\s.-]?|0)(?:70|80|81|90|91)\d(?:[\s.-]?\d){7}\b/g, '[number hidden]')
    .replace(/\b\d[\d\s.-]{7,}\d\b/g, '[number hidden]')
    .replace(/@[a-zA-Z0-9_]{3,}/g, '[handle hidden]')
    .trim();
}

export function sanitizeLettersOnly(text: string): string {
  return (text || '')
    .replace(/[^A-Za-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsBlockedContactHint(text: string): boolean {
  const lower = (text || '').toLowerCase();
  const blockedPhrasePattern =
    /\b(?:whatsapp|watsapp|whatsap|watsp|whtsp|telegram|instagram|insta|facebook|tiktok|twitter|snapchat|gmail|yahoo|outlook|hotmail|email|dot\s*com|dot\s*ng|call\s*me|text\s*me|dm\s*me|inbox\s*me|reach\s*me|contact\s*me|message\s*me|my\s*number|phone\s*number|chat\s*me|ping\s*me)\b/i;
  if (blockedPhrasePattern.test(lower)) return true;

  // Catch spelled-out phone numbers (e.g. "zero eight zero three...")
  const digitWords = lower.match(/\b(?:zero|one|two|three|four|five|six|seven|eight|nine|oh|nought)\b/g);
  if (digitWords && digitWords.length >= 3) return true;

  return false;
}

export function toPublicUser(user: UserEntity): UserPublic {
  const db = getDb();
  const tutorProfile = db.tutorProfiles.find((t) => t.userId === user.id);
  const latestApp = db.tutorApplications
    .filter((a) => a.userId === user.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())[0];
  const tutorStatus = tutorProfile?.status || latestApp?.status || null;
  const isApprovedTutor = tutorProfile?.status === 'approved' || (!tutorProfile && latestApp?.status === 'approved');
  const hasActiveSubscription = Boolean(getActiveSubscription(user.id));
  const tutorTutorials = isApprovedTutor
    ? db.tutorials.filter((t) => t.tutorUserId === user.id && t.status !== 'suspended')
    : [];
  const tutorTutorialCount = isApprovedTutor ? tutorTutorials.length : 0;
  const publishedTutorialCount = isApprovedTutor
    ? tutorTutorials.filter((t) => t.status === 'published').length
    : 0;

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
    avatarUrl: user.avatarUrl || tutorProfile?.avatarUrl,
    phone: user.phone,
    state: user.state,
    lga: user.lga,
    city: user.city,
    location: user.location,
    createdAt: user.createdAt,
    isApprovedTutor,
    tutorStatus,
    hasActiveSubscription,
    tutorTutorialCount,
    publishedTutorialCount,
  };
}

/**
 * Automated Subscription Expiry Enforcement & Reminders.
 * Deactivates published tutorials on expiry (without deleting them)
 * and sends threshold reminders (7d, 3d, 1d before expiry).
 */
export function runSubscriptionLifecycleSweep(): {
  expiredCount: number;
  remindersSentCount: number;
  expiredSubscriptions: SubscriptionRecord[];
} {
  const db = getDb();
  const now = Date.now();
  let expiredCount = 0;
  let remindersSentCount = 0;
  const expiredSubscriptions: SubscriptionRecord[] = [];
  let dirty = false;

  for (const sub of db.subscriptions) {
    if (sub.status !== 'active') continue;
    if (sub.planId === 'plan_free' || Number(sub.priceNgn) <= 0) {
      sub.status = 'expired';
      sub.updatedAt = new Date().toISOString();
      expiredSubscriptions.push(sub);
      dirty = true;
      continue;
    }
    const expiryMs = new Date(sub.expiresAt).getTime();
    const diffDays = (expiryMs - now) / (1000 * 60 * 60 * 24);

    if (expiryMs <= now) {
      sub.status = 'expired';
      sub.updatedAt = new Date().toISOString();
      expiredCount += 1;
      expiredSubscriptions.push(sub);
      dirty = true;

      // Notify tutor that their account automatically moved to the Free plan
      addNotification(
        sub.tutorUserId,
        'subscription_expired',
        'Your plan has expired — moved to Free plan',
        `Your ${sub.planName} subscription has ended and your account is now on the Free plan. Your tutorials appear in limited Free preview mode (identity, WhatsApp, and booking are disabled) until you upgrade to Starter or Pro.`,
        '/tutor/subscription'
      );
      continue;
    }

    // Threshold reminders: 7 days, 3 days, 1 day
    const thresholds = [7, 3, 1];
    for (const dayMark of thresholds) {
      if (diffDays <= dayMark && !sub.remindersSent.includes(dayMark)) {
        sub.remindersSent.push(dayMark);
        sub.updatedAt = new Date().toISOString();
        remindersSentCount += 1;
        dirty = true;
        addNotification(
          sub.tutorUserId,
          'subscription_reminder',
          `Subscription expiring in ${Math.max(1, Math.ceil(diffDays))} day${Math.ceil(diffDays) === 1 ? '' : 's'}`,
          `Renew your ${sub.planName} plan before ${new Date(sub.expiresAt).toLocaleDateString()} to keep your tutorials visible to learners.`,
          '/tutor/subscription'
        );
        break;
      }
    }
  }

  if (dirty) {
    saveDb();
  }
  return { expiredCount, remindersSentCount, expiredSubscriptions };
}

export function buildTutorialCardView(tut: Tutorial): TutorialCardView | null {
  const db = getDb();
  const profile = db.tutorProfiles.find((p) => p.id === tut.tutorProfileId);
  if (!profile) return null;
  const user = db.users.find((u) => u.id === profile.userId);
  if (user && user.status === 'suspended') return null;

  const isPaid = hasActivePaidSubscription(tut.tutorUserId);

  if (!isPaid) {
    const safeState = tut.state || profile.state || '';
    return {
      id: tut.id,
      tutorProfileId: 'locked',
      tutorUserId: '',
      title: containsBlockedContactHint(tut.title)
        ? 'Tutorial Preview'
        : sanitizeLettersOnly(tut.title) || 'Tutorial Preview',
      category: tut.category,
      educationLevel: tut.educationLevel,
      examTypes: tut.examTypes,
      subject: tut.subject,
      shortDescription: '',
      detailedDescription: '',
      skillsCovered: [],
      keywords: [],
      teachingMode: tut.teachingMode,
      state: safeState || undefined,
      lga: undefined,
      city: undefined,
      location: safeState || 'Nigeria',
      status: tut.status,
      createdAt: tut.createdAt,
      updatedAt: tut.updatedAt,
      tutorName: 'Tutor (Identity Hidden)',
      tutorAvatarUrl: undefined,
      tutorLocation: safeState || 'Nigeria',
      tutorState: safeState || undefined,
      tutorLga: undefined,
      tutorCity: undefined,
      tutorWhatsappNumber: '',
      tutorTeachingMode: tut.teachingMode,
      tutorBio: '',
      tutorExpertise: [],
      tutorExperience: '',
      tutorOrganizationName: undefined,
      tutorLogoUrl: undefined,
      tutorVerified: false,
      tutorAcademicStatus: undefined,
      isPaidPlan: false,
      isLockedPreview: true,
      connectionsEnabled: false,
    };
  }

  return {
    ...tut,
    tutorName: profile.fullName,
    tutorAvatarUrl: profile.avatarUrl || user?.avatarUrl,
    tutorLocation: profile.location,
    tutorState: profile.state,
    tutorLga: profile.lga,
    tutorCity: profile.city,
    tutorWhatsappNumber: profile.whatsappNumber,
    tutorTeachingMode: profile.teachingMode,
    tutorBio: profile.bio,
    tutorExpertise: profile.expertise,
    tutorExperience: profile.experience,
    tutorOrganizationName: profile.organizationName,
    tutorLogoUrl: profile.logoUrl,
    tutorVerified: profile.status === 'approved',
    tutorAcademicStatus: profile.academicStatus,
    isPaidPlan: true,
    isLockedPreview: false,
    connectionsEnabled: true,
  };
}

export function getPublicVisibleTutorials(): TutorialCardView[] {
  const db = getDb();
  runSubscriptionLifecycleSweep();
  const results: TutorialCardView[] = [];
  for (const tut of db.tutorials) {
    if (tut.status !== 'published') continue;
    const profile = db.tutorProfiles.find((p) => p.id === tut.tutorProfileId);
    if (!profile || profile.status !== 'approved') continue; // Suspension overrides all plans
    const view = buildTutorialCardView(tut);
    if (view) results.push(view);
  }
  return results.sort((a, b) => {
    const aPaid = a.isPaidPlan ? 0 : 1;
    const bPaid = b.isPaidPlan ? 0 : 1;
    if (aPaid !== bPaid) return aPaid - bPaid;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function reactivateEligibleTutorTutorials(tutorUserId: string): number {
  const db = getDb();
  const profile = db.tutorProfiles.find((p) => p.userId === tutorUserId);
  if (!profile || profile.status !== 'approved') return 0; // Suspended tutor cannot have tutorials active
  const user = db.users.find((u) => u.id === tutorUserId);
  if (user && user.status === 'suspended') return 0;

  let count = 0;
  const now = new Date().toISOString();
  for (const tut of db.tutorials) {
    if (tut.tutorUserId === tutorUserId && tut.status === 'inactive_expired') {
      tut.status = 'published';
      tut.updatedAt = now;
      count += 1;
    }
  }
  return count;
}

export function hasAdminConfigured(): { hasClaimedAdmin: boolean; hasEnvPasscode: boolean } {
  const db = getDb();
  const hasClaimedAdmin = db.adminUsers.some((a) => a.source === 'claimed');
  const hasEnvPasscode = Boolean((process.env.ADMIN_PASSCODE || '').trim());
  return { hasClaimedAdmin, hasEnvPasscode };
}

export function isDemoModeEnabled(): boolean {
  return false;
}

export const DEMO_ACCOUNT_IDS = {
  learner: 'usr_demo_learner',
  tutor: 'usr_seed_adewale',
  admin: 'usr_demo_admin',
} as const;

/**
 * Removes all demo/legacy admin accounts and guarantees only the single authorized
 * Supabase Auth UID can hold admin privileges in the local store.
 */
export function enforceSingleAdminUid(allowedAdminUid: string): void {
  const db = getDb();
  const allowedLower = allowedAdminUid.trim().toLowerCase();
  let dirty = false;

  // Delete synthetic demo admin accounts completely
  const beforeUsers = db.users.length;
  db.users = db.users.filter((u) => {
    const isDemoAdmin =
      u.id === DEMO_ACCOUNT_IDS.admin ||
      u.email.toLowerCase() === 'admin.demo@grobaax.com' ||
      (u.role === 'admin' && u.passwordHash === 'seed-non-login' && u.id.toLowerCase() !== allowedLower);
    return !isDemoAdmin;
  });
  if (db.users.length !== beforeUsers) dirty = true;

  // Demote any other non-matching account that somehow had role === 'admin'
  for (const u of db.users) {
    if (u.role === 'admin' && u.id.toLowerCase() !== allowedLower) {
      u.role = 'learner';
      dirty = true;
    }
    // Guarantee demo learner cannot be logged into with a password
    if (u.id === DEMO_ACCOUNT_IDS.learner && u.passwordHash !== 'seed-non-login') {
      u.passwordHash = 'seed-non-login';
      dirty = true;
    }
  }

  const beforeAdmins = db.adminUsers.length;
  db.adminUsers = db.adminUsers.filter((a) => a.userId.toLowerCase() === allowedLower);
  if (db.adminUsers.length !== beforeAdmins) dirty = true;

  if (dirty) saveDb();
}

/**
 * Permanently removes all mock/seeded users, tutors, tutorials, applications,
 * subscriptions, connections, exams, certificates, reports, and notifications
 * while preserving real user accounts and platform configuration/taxonomies.
 */
export function purgeAllMockUserData(): void {
  const db = getDb();
  let dirty = false;

  const isMockUser = (u: UserEntity): boolean => {
    const email = (u.email || '').toLowerCase();
    return (
      u.id.startsWith('usr_seed_') ||
      u.id.startsWith('usr_demo_') ||
      u.id === 'usr_sample_learner' ||
      email.endsWith('@grobaax.demo') ||
      email.endsWith('@tichyou.demo') ||
      email === 'learner.demo@grobaax.com' ||
      email === 'tutor.demo@grobaax.com' ||
      email === 'admin.demo@grobaax.com' ||
      (u.passwordHash === 'seed-non-login' && !u.id.includes('-'))
    );
  };

  const LEGACY_MOCK_PROFILE_IDS = new Set([
    'tprof_adewale',
    'tprof_funmilayo',
    'tprof_kemi',
    'tprof_chidinma',
    'tprof_ibrahim',
    'tprof_amaka',
    'tprof_tunde',
    'tprof_zainab',
    'tprof_tobiloba',
    'tprof_blessing',
    'tprof_musa',
  ]);

  const mockUserIds = new Set(db.users.filter(isMockUser).map((u) => u.id));
  const mockProfileIds = new Set(
    db.tutorProfiles
      .filter((p) => LEGACY_MOCK_PROFILE_IDS.has(p.id) || mockUserIds.has(p.userId))
      .map((p) => p.id)
  );
  const mockTutorialIds = new Set(
    db.tutorials
      .filter(
        (t) =>
          mockUserIds.has(t.tutorUserId) ||
          mockProfileIds.has(t.tutorProfileId) ||
          t.id.startsWith('tut_demo_') ||
          t.id === 'tut_math_jamb' ||
          t.id === 'tut_math_foundation' ||
          t.id === 'tut_web_dev' ||
          t.id === 'tut_graphic_design' ||
          t.id === 'tut_cooking_essentials' ||
          t.id === 'tut_photography' ||
          t.id === 'tut_python_prog' ||
          t.id === 'tut_english' ||
          t.id === 'tut_physics_waec' ||
          t.id === 'tut_chem_bio_nabteb' ||
          t.id === 'tut_ikeja_common_entrance'
      )
      .map((t) => t.id)
  );

  const filterAndTrack = <T,>(arr: T[], keep: (item: T) => boolean): T[] => {
    const next = arr.filter(keep);
    if (next.length !== arr.length) dirty = true;
    return next;
  };

  db.users = filterAndTrack(db.users, (u) => !mockUserIds.has(u.id));
  db.adminUsers = filterAndTrack(db.adminUsers, (a) => !mockUserIds.has(a.userId) && a.source !== 'demo');
  db.tutorProfiles = filterAndTrack(db.tutorProfiles, (p) => !mockProfileIds.has(p.id) && !mockUserIds.has(p.userId));
  db.tutorApplications = filterAndTrack(
    db.tutorApplications,
    (a) => !mockUserIds.has(a.userId) && !a.id.startsWith('tapp_demo_') && !a.reviewedBy?.startsWith('system_seed')
  );
  db.tutorials = filterAndTrack(db.tutorials, (t) => !mockTutorialIds.has(t.id));
  db.subscriptions = filterAndTrack(
    db.subscriptions,
    (s) => !mockUserIds.has(s.tutorUserId) && !s.id.startsWith('sub_seed_') && !(s.lastPaymentRef || '').startsWith('SEED-REF-')
  );
  db.payments = filterAndTrack(db.payments, (p) => !mockUserIds.has(p.tutorUserId));
  db.tutorLearnerConnections = filterAndTrack(
    db.tutorLearnerConnections,
    (c) => !mockUserIds.has(c.tutorUserId) && !mockUserIds.has(c.learnerUserId) && !c.id.startsWith('conn_demo_')
  );
  db.learningRecords = filterAndTrack(
    db.learningRecords,
    (r) => !mockUserIds.has(r.tutorUserId) && !mockUserIds.has(r.learnerUserId) && !r.id.startsWith('lrec_demo_')
  );
  const removedExamIds = new Set(
    db.examinations
      .filter((e) => mockUserIds.has(e.tutorUserId) || mockUserIds.has(e.learnerUserId) || e.id.startsWith('exam_demo_'))
      .map((e) => e.id)
  );
  db.examinations = filterAndTrack(db.examinations, (e) => !removedExamIds.has(e.id));
  db.examinationQuestions = filterAndTrack(db.examinationQuestions, (q) => !removedExamIds.has(q.examinationId));
  db.examinationAttempts = filterAndTrack(
    db.examinationAttempts,
    (a) => !removedExamIds.has(a.examinationId) && !mockUserIds.has(a.learnerUserId)
  );
  db.examinationResults = filterAndTrack(
    db.examinationResults,
    (r) => !removedExamIds.has(r.examinationId) && !mockUserIds.has(r.learnerUserId)
  );
  db.certificates = filterAndTrack(
    db.certificates,
    (c) =>
      c.id !== 'cert_sample_math' &&
      c.certificateNumber !== 'TCH-2026-MATH-8841' &&
      !mockUserIds.has(c.tutorUserId) &&
      !mockUserIds.has(c.learnerUserId)
  );
  db.notifications = filterAndTrack(db.notifications, (n) => !mockUserIds.has(n.userId) && !n.id.startsWith('notif_demo_'));
  db.reports = filterAndTrack(
    db.reports,
    (r) => !r.id.startsWith('rpt_demo_') && (!r.reporterUserId || !mockUserIds.has(r.reporterUserId))
  );

  if (dirty) {
    saveDb({ skipSync: true });
  }
}

/**
 * Restores any approved tutor application whose tutorProfile record is missing
 * (for example, after recovering from the legacy tprof_ cleanup bug), reusing
 * the tutorProfileId referenced by an existing subscription when available so
 * active subscriptions and tutor dashboard links stay intact.
 */
export function restoreOrphanedApprovedTutorProfiles(): number {
  const db = getDb();
  let restored = 0;

  for (const app of db.tutorApplications) {
    if (app.status !== 'approved') continue;
    const existing = db.tutorProfiles.find((p) => p.userId === app.userId);
    if (existing) continue;

    const linkedSub = db.subscriptions.find(
      (s) => s.tutorUserId === app.userId && s.tutorProfileId
    );
    const profileId = linkedSub?.tutorProfileId || generateId('tprof');
    const createdAt = app.reviewedAt || app.submittedAt || new Date().toISOString();
    const location =
      [app.city, app.lga, app.state]
        .map((v) => (v || '').trim())
        .filter(Boolean)
        .join(', ') || app.location;

    const profile: TutorProfile = {
      id: profileId,
      userId: app.userId,
      fullName: app.fullName,
      avatarUrl: app.avatarUrl,
      phone: app.phone,
      whatsappNumber: app.whatsappNumber,
      state: app.state,
      lga: app.lga,
      city: app.city,
      location,
      educationLevels: app.educationLevel ? [app.educationLevel] : [],
      examTypes: app.examTypes || [],
      academicStatus: app.academicStatus,
      portfolioUrl: app.portfolioUrl,
      bio: app.bio,
      experience: app.experience,
      expertise: app.expertise || [],
      teachingMode: app.teachingMode,
      status: 'approved',
      createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.tutorProfiles.push(profile);

    // Ensure owner role stays 'tutor' unless they are the authorized admin
    const owner = db.users.find((u) => u.id === app.userId);
    if (owner && owner.role === 'learner') {
      owner.role = 'tutor';
    }
    if (owner && !owner.avatarUrl && app.avatarUrl) {
      owner.avatarUrl = app.avatarUrl;
    }

    restored += 1;
  }

  if (restored > 0) {
    saveDb();
  }
  return restored;
}

/**
 * Ensures the clean Starter (5 tutorials / 30 days) and Pro (10 tutorials / 30 days)
 * plans exist while hiding legacy Monthly/Quarterly/Annual plans without breaking
 * existing subscription/payment foreign keys.
 */
export function ensureStarterAndProPlans(): void {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const seedIso = '2025-01-01T00:00:00.000Z';
  let dirty = false;

  const hasFree = db.subscriptionPlans.some((p) => p.id === 'plan_free');
  if (!hasFree) {
    db.subscriptionPlans.unshift({
      id: 'plan_free',
      name: 'Free',
      billingCycle: 'monthly',
      priceNgn: 0,
      durationDays: 30,
      maxTutorials: 3,
      features: [
        'Add up to 3 tutorials (limited preview only)',
        'Tutor identity, name & photo stay hidden',
        'WhatsApp & booking connections disabled',
        'Upgrade to Starter or Pro for full visibility',
      ],
      isActive: true,
      isRecommended: false,
      createdAt: seedIso,
      updatedAt: seedIso,
    });
    dirty = true;
  }

  const hasStarter = db.subscriptionPlans.some((p) => p.id === 'plan_starter');
  if (!hasStarter) {
    db.subscriptionPlans.push({
      id: 'plan_starter',
      name: 'Starter',
      billingCycle: 'monthly',
      priceNgn: 2000,
      durationDays: 30,
      maxTutorials: 5,
      features: [
        'List up to 5 different tutorials in 30 days',
        'Public tutor profile & WhatsApp link',
        'Approve learners & mark tutoring done',
        'Create exams & issue certificates',
      ],
      isActive: true,
      isRecommended: false,
      createdAt: seedIso,
      updatedAt: seedIso,
    });
    dirty = true;
  }

  const hasPro = db.subscriptionPlans.some((p) => p.id === 'plan_pro');
  if (!hasPro) {
    db.subscriptionPlans.push({
      id: 'plan_pro',
      name: 'Pro',
      billingCycle: 'monthly',
      priceNgn: 4000,
      durationDays: 30,
      maxTutorials: 10,
      features: [
        'List up to 10 different tutorials in 30 days',
        'Public tutor profile & WhatsApp link',
        'Approve learners & mark tutoring done',
        'Create exams & issue certificates',
        'Priority listing visibility',
      ],
      isActive: true,
      isRecommended: true,
      createdAt: seedIso,
      updatedAt: seedIso,
    });
    dirty = true;
  }

  const legacyIds = new Set(['plan_monthly', 'plan_quarterly', 'plan_annual']);
  for (const plan of db.subscriptionPlans) {
    if (legacyIds.has(plan.id)) {
      if (plan.isActive) {
        plan.isActive = false;
        plan.updatedAt = nowIso;
        dirty = true;
      }
      if (!plan.maxTutorials) {
        plan.maxTutorials = plan.id === 'plan_annual' ? 10 : 5;
        plan.updatedAt = nowIso;
        dirty = true;
      }
    } else if (plan.maxTutorials === undefined || plan.maxTutorials < 1) {
      plan.maxTutorials = plan.id === 'plan_pro' ? 10 : plan.id === 'plan_free' ? 3 : 5;
      plan.updatedAt = nowIso;
      dirty = true;
    }
  }

  // Ensure existing active/expired subscriptions have an explicit maxTutorials value
  for (const sub of db.subscriptions) {
    if (!sub.maxTutorials) {
      const plan = db.subscriptionPlans.find((p) => p.id === sub.planId);
      sub.maxTutorials = plan?.maxTutorials || (sub.planId === 'plan_pro' ? 10 : sub.planId === 'plan_free' ? 3 : 5);
      sub.updatedAt = nowIso;
      dirty = true;
    }
  }

  if (dirty) {
    saveDb();
  }
}

export function getTutorTutorialUsage(userId: string): {
  activeSub: SubscriptionRecord | null;
  isPaidPlan: boolean;
  planName: string;
  limit: number;
  used: number;
  publishedCount: number;
  remaining: number;
} {
  const db = getDb();
  const activeSub = getActiveSubscription(userId);
  const freePlan = getFreePlan();
  const paidPlan = activeSub ? db.subscriptionPlans.find((p) => p.id === activeSub.planId) : undefined;
  const isPaidPlan = Boolean(activeSub);
  const planName = activeSub ? activeSub.planName : freePlan?.name || 'Free';
  const limit = activeSub
    ? Math.max(1, activeSub.maxTutorials || paidPlan?.maxTutorials || 5)
    : Math.max(1, freePlan?.maxTutorials || 3);
  const myTutorials = db.tutorials.filter((t) => t.tutorUserId === userId && t.status !== 'suspended');
  const used = myTutorials.length;
  const publishedCount = myTutorials.filter((t) => t.status === 'published').length;
  const remaining = Math.max(0, limit - used);
  return { activeSub, isPaidPlan, planName, limit, used, publishedCount, remaining };
}

/**
 * Demo login seeding has been permanently disabled.
 */
export function ensureDemoAccounts(): void {
  // No-op: demo logins are removed from Grobaax.
}

function _unusedEnsureDemoAccountsDisabled(): void {
  if (!isDemoModeEnabled()) return;
  const db = getDb();
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
  let dirty = false;

  // 1. Demo Learner: Samuel Olatunji
  let learner = db.users.find((u) => u.id === DEMO_ACCOUNT_IDS.learner);
  if (!learner) {
    learner = {
      id: DEMO_ACCOUNT_IDS.learner,
      fullName: 'Samuel Olatunji',
      email: 'learner.demo@grobaax.com',
      passwordHash: 'seed-non-login',
      role: 'learner',
      status: 'active',
      phone: '+2348091112233',
      location: 'Lagos, Nigeria',
      createdAt: daysAgo(25),
    };
    db.users.push(learner);
    dirty = true;
  }

  // 2. Demo Tutor: Mr. Adewale James (existing approved tutor profile with active Annual plan)
  let tutor = db.users.find((u) => u.id === DEMO_ACCOUNT_IDS.tutor);
  if (tutor && tutor.email !== 'tutor.demo@grobaax.com') {
    tutor.email = 'tutor.demo@grobaax.com';
    dirty = true;
  }
  const tutorProfile = db.tutorProfiles.find((p) => p.userId === DEMO_ACCOUNT_IDS.tutor);
  if (tutorProfile && !db.tutorials.some((t) => t.id === 'tut_demo_further_math')) {
    db.tutorials.unshift({
      id: 'tut_demo_further_math',
      tutorProfileId: tutorProfile.id,
      tutorUserId: tutorProfile.userId,
      title: 'Further Mathematics & Calculus Prep',
      category: 'Mathematics',
      shortDescription: 'Draft tutorial covering differentiation, integration, vectors, and mechanics.',
      detailedDescription:
        'A focused preparation track for students taking Further Mathematics in WAEC, NECO, or university entry exams. Edit this draft and publish whenever ready.',
      skillsCovered: ['Differentiation', 'Integration', 'Vectors', 'Matrices', 'Kinematics'],
      keywords: ['further math', 'calculus', 'vectors', 'mathematics'],
      teachingMode: 'online',
      location: 'Online',
      status: 'draft',
      createdAt: daysAgo(3),
      updatedAt: daysAgo(2),
    });
    dirty = true;
  }

  // 3. Demo Admin
  let admin = db.users.find((u) => u.id === DEMO_ACCOUNT_IDS.admin);
  if (!admin) {
    admin = {
      id: DEMO_ACCOUNT_IDS.admin,
      fullName: 'Grobaax Demo Admin',
      email: 'admin.demo@grobaax.com',
      passwordHash: 'seed-non-login',
      role: 'admin',
      status: 'active',
      location: 'Lagos, Nigeria',
      createdAt: daysAgo(30),
    };
    db.users.push(admin);
    dirty = true;
  }
  if (!db.adminUsers.some((a) => a.userId === DEMO_ACCOUNT_IDS.admin)) {
    db.adminUsers.push({
      id: 'admr_demo',
      userId: DEMO_ACCOUNT_IDS.admin,
      email: 'admin.demo@grobaax.com',
      fullName: 'Grobaax Demo Admin',
      createdAt: daysAgo(30),
      source: 'demo',
    });
    dirty = true;
  }

  // Link sample certificate TCH-2026-MATH-8841 to the Demo Learner
  const sampleCert = db.certificates.find((c) => c.id === 'cert_sample_math');
  if (sampleCert && sampleCert.learnerUserId !== DEMO_ACCOUNT_IDS.learner) {
    sampleCert.learnerUserId = DEMO_ACCOUNT_IDS.learner;
    dirty = true;
  }

  // Accepted tutor-learner connection + completed learning record
  if (tutorProfile && !db.tutorLearnerConnections.some((c) => c.id === 'conn_demo_adewale')) {
    db.tutorLearnerConnections.push({
      id: 'conn_demo_adewale',
      tutorUserId: tutorProfile.userId,
      tutorProfileId: tutorProfile.id,
      tutorName: tutorProfile.fullName,
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      learnerEmail: learner.email,
      tutorialId: 'tut_math_jamb',
      tutorialTitle: 'Secondary School & JAMB Mathematics',
      status: 'accepted',
      invitedAt: daysAgo(18),
      respondedAt: daysAgo(17),
    });
    dirty = true;
  }

  if (tutorProfile && !db.learningRecords.some((r) => r.id === 'lrec_demo_adewale')) {
    db.learningRecords.push({
      id: 'lrec_demo_adewale',
      connectionId: 'conn_demo_adewale',
      tutorUserId: tutorProfile.userId,
      tutorProfileId: tutorProfile.id,
      tutorName: tutorProfile.fullName,
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      tutorialId: 'tut_math_jamb',
      tutorialTitle: 'Secondary School & JAMB Mathematics',
      status: 'completed',
      completedAt: daysAgo(5),
      createdAt: daysAgo(17),
      updatedAt: daysAgo(5),
    });
    dirty = true;
  }

  // Pending invitation from Mrs. Funmilayo Segun so Demo Learner can Accept/Decline
  const funmiProfile = db.tutorProfiles.find((p) => p.id === 'tprof_funmilayo');
  if (funmiProfile && !db.tutorLearnerConnections.some((c) => c.id === 'conn_demo_funmilayo')) {
    db.tutorLearnerConnections.push({
      id: 'conn_demo_funmilayo',
      tutorUserId: funmiProfile.userId,
      tutorProfileId: funmiProfile.id,
      tutorName: funmiProfile.fullName,
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      learnerEmail: learner.email,
      tutorialId: 'tut_math_foundation',
      tutorialTitle: 'Mathematics for All Levels',
      status: 'pending',
      invitedAt: daysAgo(1),
    });
    dirty = true;
  }

  // Ready-to-take demo examination (5 questions: 3 objective + 2 fill-in-gap)
  if (tutorProfile && !db.examinations.some((e) => e.id === 'exm_demo_math')) {
    db.examinations.push({
      id: 'exm_demo_math',
      tutorUserId: tutorProfile.userId,
      tutorProfileId: tutorProfile.id,
      tutorName: tutorProfile.fullName,
      tutorialId: 'tut_math_jamb',
      tutorialTitle: 'Secondary School & JAMB Mathematics',
      learningRecordId: 'lrec_demo_adewale',
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      title: 'Algebra & Geometry Checkpoint',
      description: 'Answer all 5 questions to check your understanding and unlock an examination certificate.',
      passMarkPercent: 60,
      durationMinutes: 15,
      maxAttempts: 3,
      certificateEnabled: true,
      questionCount: 5,
      totalMarks: 10,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(4),
    });

    db.examinationQuestions.push(
      {
        id: 'qst_demo_1',
        examinationId: 'exm_demo_math',
        orderIndex: 1,
        type: 'objective',
        prompt: 'What is 5 × 5?',
        options: ['10', '15', '20', '25'],
        correctAnswer: '25',
        marks: 2,
      },
      {
        id: 'qst_demo_2',
        examinationId: 'exm_demo_math',
        orderIndex: 2,
        type: 'objective',
        prompt: 'Solve for x: 2x + 4 = 12',
        options: ['2', '4', '6', '8'],
        correctAnswer: '4',
        marks: 2,
      },
      {
        id: 'qst_demo_3',
        examinationId: 'exm_demo_math',
        orderIndex: 3,
        type: 'objective',
        prompt: 'How many degrees are in a straight angle?',
        options: ['90', '180', '270', '360'],
        correctAnswer: '180',
        marks: 2,
      },
      {
        id: 'qst_demo_4',
        examinationId: 'exm_demo_math',
        orderIndex: 4,
        type: 'fill_in_gap',
        prompt: 'The sum of interior angles in any triangle is ______ degrees.',
        correctAnswer: '180',
        acceptableAnswers: ['180 degrees', 'one hundred and eighty'],
        marks: 2,
      },
      {
        id: 'qst_demo_5',
        examinationId: 'exm_demo_math',
        orderIndex: 5,
        type: 'fill_in_gap',
        prompt: 'A polygon with six sides is called a ______.',
        correctAnswer: 'hexagon',
        acceptableAnswers: ['Hexagon', 'a hexagon'],
        marks: 2,
      }
    );
    dirty = true;
  }

  // Pending tutor applications for Demo Admin review
  if (!db.tutorApplications.some((a) => a.id === 'tapp_demo_david')) {
    if (!db.users.some((u) => u.id === 'usr_demo_applicant_david')) {
      db.users.push({
        id: 'usr_demo_applicant_david',
        fullName: 'David Okonkwo',
        email: 'david.okonkwo@grobaax.demo',
        passwordHash: 'seed-non-login',
        role: 'learner',
        status: 'active',
        phone: '+2348065432109',
        location: 'Lagos, Nigeria',
        createdAt: daysAgo(6),
      });
    }
    db.tutorApplications.unshift({
      id: 'tapp_demo_david',
      userId: 'usr_demo_applicant_david',
      fullName: 'David Okonkwo',
      phone: '+2348065432109',
      whatsappNumber: '+2348065432109',
      location: 'Lagos, Nigeria',
      bio: 'Session guitarist and music teacher helping beginners play chords, worship progressions, and fingerstyle melodies.',
      experience: '5 years private guitar & theory lessons',
      expertise: ['Music', 'Acoustic Guitar', 'Music Theory'],
      teachingMode: 'both',
      status: 'pending',
      submittedAt: daysAgo(2),
    });
    dirty = true;
  }

  if (!db.tutorApplications.some((a) => a.id === 'tapp_demo_sadiya')) {
    if (!db.users.some((u) => u.id === 'usr_demo_applicant_sadiya')) {
      db.users.push({
        id: 'usr_demo_applicant_sadiya',
        fullName: 'Sadiya Musa',
        email: 'sadiya.musa@grobaax.demo',
        passwordHash: 'seed-non-login',
        role: 'learner',
        status: 'active',
        phone: '+2348039988776',
        location: 'Abuja, Nigeria',
        createdAt: daysAgo(5),
      });
    }
    db.tutorApplications.unshift({
      id: 'tapp_demo_sadiya',
      userId: 'usr_demo_applicant_sadiya',
      fullName: 'Sadiya Musa',
      phone: '+2348039988776',
      whatsappNumber: '+2348039988776',
      location: 'Abuja, Nigeria',
      bio: 'Fashion designer teaching pattern drafting, garment cutting, neat finishing, and ready-to-wear tailoring.',
      experience: '7 years fashion studio & apprentice training',
      expertise: ['Fashion Design', 'Pattern Drafting', 'Sewing'],
      teachingMode: 'physical',
      status: 'pending',
      submittedAt: daysAgo(1),
    });
    dirty = true;
  }

  // Open report for Demo Admin review
  if (!db.reports.some((r) => r.id === 'rpt_demo_1')) {
    db.reports.unshift({
      id: 'rpt_demo_1',
      reporterUserId: DEMO_ACCOUNT_IDS.learner,
      reporterName: learner.fullName,
      targetType: 'tutorial',
      targetId: 'tut_english',
      targetLabel: 'English Fluency & Writing Mastery',
      reason: 'Sample report: confirming whether weekend lesson hours are included in the listing description.',
      status: 'open',
      createdAt: daysAgo(1),
    });
    dirty = true;
  }

  // Helpful starter notifications for demo accounts
  if (!db.notifications.some((n) => n.id === 'ntf_demo_learner_1')) {
    db.notifications.unshift(
      {
        id: 'ntf_demo_learner_1',
        userId: DEMO_ACCOUNT_IDS.learner,
        type: 'exam_assigned',
        title: 'New examination assigned',
        message: 'Mr. Adewale James assigned "Algebra & Geometry Checkpoint" (5 questions) for Secondary School & JAMB Mathematics.',
        isRead: false,
        actionRoute: '/profile/exams',
        createdAt: daysAgo(4),
      },
      {
        id: 'ntf_demo_learner_2',
        userId: DEMO_ACCOUNT_IDS.learner,
        type: 'connection_invite',
        title: 'New tutor connection request',
        message: 'Mrs. Funmilayo Segun invited you to connect for "Mathematics for All Levels".',
        isRead: false,
        actionRoute: '/profile/learning',
        createdAt: daysAgo(1),
      }
    );
    dirty = true;
  }

  if (!db.notifications.some((n) => n.id === 'ntf_demo_tutor_1')) {
    db.notifications.unshift({
      id: 'ntf_demo_tutor_1',
      userId: DEMO_ACCOUNT_IDS.tutor,
      type: 'application_approved',
      title: 'Welcome to your demo Tutor Dashboard',
      message: 'Explore your tutorials, connected learners, examination builder, and certificate generator.',
      isRead: false,
      actionRoute: '/tutor/learners',
      createdAt: daysAgo(2),
    });
    dirty = true;
  }

  if (dirty) {
    saveDb();
  }
}

/**
 * Idempotently upgrades existing data/tichyou-db.json records with Nigerian
 * educational taxonomies, structured locations (State/LGA/City), and academic
 * tutors covering Primary, Secondary, and JAMB/WAEC/NECO/NABTEB/BECE/Common Entrance.
 */
export function ensureEducationalTaxonomyAndLocations(): void {
  const db = getDb();
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
  const oneYearLater = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  let dirty = false;

  // 1. Update platform brand name, slogan & background color token if still legacy
  if (!db.settings.platformName || db.settings.platformName === 'Tichyou') {
    db.settings.platformName = 'Grobaax';
    dirty = true;
  }
  if (db.settings.supportEmail === 'support@tichyou.com') {
    db.settings.supportEmail = 'support@grobaax.com';
    dirty = true;
  }
  if (db.settings.slogan === 'Learn Anything. Find Anyone Who Can Teach.') {
    db.settings.slogan = 'Find Your Tutor. Learn Better. Achieve More.';
    dirty = true;
  }
  if (db.settings.iceColor !== '#F5F8FF') {
    db.settings.iceColor = '#F5F8FF';
    dirty = true;
  }

  // Idempotently update legacy Tichyou references in existing users, admins, notifications, and certificates
  for (const u of db.users) {
    if (u.fullName === 'Tichyou Demo Admin') {
      u.fullName = 'Grobaax Demo Admin';
      dirty = true;
    } else if (u.fullName === 'Tichyou Administrator') {
      u.fullName = 'Grobaax Administrator';
      dirty = true;
    }
    if (u.email.endsWith('@tichyou.com') || u.email.endsWith('@tichyou.demo')) {
      u.email = u.email.replace('@tichyou.com', '@grobaax.com').replace('@tichyou.demo', '@grobaax.demo');
      dirty = true;
    }
  }
  for (const a of db.adminUsers) {
    if (a.fullName === 'Tichyou Demo Admin') {
      a.fullName = 'Grobaax Demo Admin';
      dirty = true;
    } else if (a.fullName === 'Tichyou Administrator') {
      a.fullName = 'Grobaax Administrator';
      dirty = true;
    }
    if (a.email.endsWith('@tichyou.com')) {
      a.email = a.email.replace('@tichyou.com', '@grobaax.com');
      dirty = true;
    }
  }
  for (const n of db.notifications) {
    if (n.title.includes('Tichyou')) {
      n.title = n.title.replace(/Tichyou/g, 'Grobaax');
      dirty = true;
    }
    if (n.message.includes('Tichyou')) {
      n.message = n.message.replace(/Tichyou/g, 'Grobaax');
      dirty = true;
    }
  }
  for (const c of db.certificates) {
    if (c.description && c.description.includes('Tichyou')) {
      c.description = c.description.replace(/Tichyou/g, 'Grobaax');
      dirty = true;
    }
  }

  // 2. Ensure taxonomy arrays exist
  if (!Array.isArray(db.subjects)) {
    db.subjects = [];
    dirty = true;
  }
  if (!Array.isArray(db.examTypes)) {
    db.examTypes = [];
    dirty = true;
  }
  // Purge legacy Higher Institution records from existing DB file idempotently
  const rawDb = db as unknown as Record<string, unknown>;
  if ('institutions' in rawDb) {
    delete rawDb.institutions;
    dirty = true;
  }
  if ('departments' in rawDb) {
    delete rawDb.departments;
    dirty = true;
  }
  const removedTutorIds = new Set(['usr_seed_tobiloba', 'usr_seed_blessing', 'usr_seed_musa']);
  const removedProfileIds = new Set(['tprof_tobiloba', 'tprof_blessing', 'tprof_musa']);
  const removedTutorialIds = new Set(['tut_ui_cs_maths', 'tut_poly_accounting', 'tut_coe_education']);
  const removedSubIds = new Set(['sub_seed_hi_uni', 'sub_seed_hi_poly', 'sub_seed_hi_coe']);

  const beforeCats = db.categories.length;
  db.categories = db.categories.filter(
    (c) =>
      c.id !== 'cat_hi' &&
      c.name.toLowerCase() !== 'higher institution' &&
      (c.educationLevel as string | undefined) !== 'higher_institution'
  );
  if (db.categories.length !== beforeCats) dirty = true;

  const beforeTuts = db.tutorials.length;
  db.tutorials = db.tutorials.filter(
    (t) =>
      !removedTutorialIds.has(t.id) &&
      (t.educationLevel as string | undefined) !== 'higher_institution' &&
      t.category.toLowerCase() !== 'higher institution'
  );
  if (db.tutorials.length !== beforeTuts) dirty = true;

  const beforeProfs = db.tutorProfiles.length;
  db.tutorProfiles = db.tutorProfiles.filter((p) => !removedProfileIds.has(p.id));
  if (db.tutorProfiles.length !== beforeProfs) dirty = true;
  for (const p of db.tutorProfiles) {
    if (Array.isArray(p.educationLevels)) {
      const next = p.educationLevels.filter((lvl) => (lvl as string) !== 'higher_institution');
      if (next.length !== p.educationLevels.length) {
        p.educationLevels = next;
        dirty = true;
      }
    }
  }

  const beforeApps = db.tutorApplications.length;
  db.tutorApplications = db.tutorApplications.filter(
    (a) =>
      !removedTutorIds.has(a.userId) &&
      (a.educationLevel as string | undefined) !== 'higher_institution'
  );
  if (db.tutorApplications.length !== beforeApps) dirty = true;

  const beforeUsers = db.users.length;
  db.users = db.users.filter((u) => !removedTutorIds.has(u.id));
  if (db.users.length !== beforeUsers) dirty = true;

  const beforeSubs = db.subscriptions.length;
  db.subscriptions = db.subscriptions.filter((s) => !removedSubIds.has(s.id));
  if (db.subscriptions.length !== beforeSubs) dirty = true;

  // Seed subjects
  if (db.subjects.length === 0) {
    let idx = 1;
    for (const name of PRIMARY_SUBJECTS) {
      db.subjects.push({ id: `sub_pri_${idx++}`, name, educationLevel: 'primary_school', createdAt: daysAgo(60) });
    }
    idx = 1;
    for (const name of SECONDARY_SUBJECTS) {
      db.subjects.push({ id: `sub_sec_${idx++}`, name, educationLevel: 'secondary_school', createdAt: daysAgo(60) });
    }
    idx = 1;
    for (const name of VOCATIONAL_SKILLS) {
      db.subjects.push({ id: `sub_skl_${idx++}`, name, educationLevel: 'skills_vocational', createdAt: daysAgo(60) });
    }
    dirty = true;
  }

  // Seed exam types
  if (db.examTypes.length === 0) {
    for (const exam of EXAM_TYPES) {
      db.examTypes.push({
        id: `ext_${exam.id}`,
        name: exam.name,
        fullTitle: exam.fullTitle,
        description: exam.description,
        createdAt: daysAgo(60),
      });
    }
    dirty = true;
  }

  // 3. Ensure core educational categories exist (Primary, Secondary & Exam Prep)
  const coreAcademicCats: Array<{ id: string; name: string; slug: string; educationLevel: EducationLevel; description: string; iconName: string; isPopular: boolean }> = [
    { id: 'cat_phys', name: 'Physics', slug: 'physics', educationLevel: 'secondary_school', description: 'Mechanics, waves, electricity, WAEC & JAMB Physics', iconName: 'book', isPopular: true },
    { id: 'cat_bio', name: 'Biology', slug: 'biology', educationLevel: 'secondary_school', description: 'Genetics, ecology, human biology & exam prep', iconName: 'book', isPopular: true },
    { id: 'cat_econ', name: 'Economics', slug: 'economics', educationLevel: 'secondary_school', description: 'Micro, macro, demand & supply, WAEC/JAMB', iconName: 'briefcase', isPopular: true },
    { id: 'cat_gov', name: 'Government', slug: 'government', educationLevel: 'secondary_school', description: 'Nigerian government, politics & civics', iconName: 'book', isPopular: false },
    { id: 'cat_lit', name: 'Literature', slug: 'literature', educationLevel: 'secondary_school', description: 'Prose, drama, poetry & literary analysis', iconName: 'book', isPopular: false },
    { id: 'cat_pri', name: 'Primary School', slug: 'primary-school', educationLevel: 'primary_school', description: 'Foundational primary subjects and Common Entrance prep', iconName: 'book', isPopular: true },
  ];
  for (const c of coreAcademicCats) {
    if (!db.categories.some((existing) => existing.name.toLowerCase() === c.name.toLowerCase())) {
      db.categories.push({ ...c, createdAt: daysAgo(50) });
      dirty = true;
    }
  }

  // Assign educationLevel to existing categories where missing
  for (const cat of db.categories) {
    if (!cat.educationLevel) {
      const n = cat.name.toLowerCase();
      if (['mathematics', 'english language', 'chemistry', 'physics', 'biology', 'economics', 'government', 'literature'].includes(n)) {
        cat.educationLevel = 'secondary_school';
      } else if (n.includes('primary')) {
        cat.educationLevel = 'primary_school';
      } else {
        cat.educationLevel = 'skills_vocational';
      }
      dirty = true;
    }
  }

  // 4. Structured locations & metadata for existing seeded users/profiles/tutorials
  const locPatches: Array<{
    userId: string;
    state: string;
    lga: string;
    city: string;
    educationLevels: EducationLevel[];
    examTypes: string[];
    academicStatus: AcademicTutorStatus;
    subject: string;
    tutorialId?: string;
    tutorialLevel?: EducationLevel;
  }> = [
    {
      userId: 'usr_seed_adewale',
      state: 'Lagos',
      lga: 'Ikeja',
      city: 'Ikeja',
      educationLevels: ['exam_preparation', 'secondary_school'],
      examTypes: ['JAMB / UTME', 'WAEC', 'NECO'],
      academicStatus: 'professional_tutor',
      subject: 'Mathematics',
      tutorialId: 'tut_math_jamb',
      tutorialLevel: 'exam_preparation',
    },
    {
      userId: 'usr_seed_funmilayo',
      state: 'FCT',
      lga: 'Abuja Municipal (AMAC)',
      city: 'Wuse',
      educationLevels: ['primary_school', 'exam_preparation'],
      examTypes: ['Common Entrance', 'BECE / Junior WAEC'],
      academicStatus: 'professional_tutor',
      subject: 'Primary Mathematics',
      tutorialId: 'tut_math_foundation',
      tutorialLevel: 'primary_school',
    },
    {
      userId: 'usr_seed_kemi',
      state: 'Lagos',
      lga: 'Surulere',
      city: 'Surulere',
      educationLevels: ['secondary_school', 'exam_preparation'],
      examTypes: ['BECE / Junior WAEC', 'WAEC', 'NECO'],
      academicStatus: 'professional_tutor',
      subject: 'English Language',
      tutorialId: 'tut_english',
      tutorialLevel: 'secondary_school',
    },
    {
      userId: 'usr_seed_chidinma',
      state: 'Enugu',
      lga: 'Nsukka',
      city: 'Nsukka',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'graduate',
      subject: 'Web Development',
      tutorialId: 'tut_web_dev',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_ibrahim',
      state: 'Kano',
      lga: 'Nassarawa',
      city: 'Kano',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'graduate',
      subject: 'Graphic Design',
      tutorialId: 'tut_graphic_design',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_amaka',
      state: 'Rivers',
      lga: 'Port Harcourt',
      city: 'GRA Phase 2',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'professional_tutor',
      subject: 'Cooking',
      tutorialId: 'tut_cooking_essentials',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_tunde',
      state: 'Oyo',
      lga: 'Ibadan South-West',
      city: 'Ring Road',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'professional_tutor',
      subject: 'Photography',
      tutorialId: 'tut_photography',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_zainab',
      state: 'Kaduna',
      lga: 'Kaduna North',
      city: 'Ungwan Rimi',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'graduate',
      subject: 'Programming',
      tutorialId: 'tut_python_prog',
      tutorialLevel: 'skills_vocational',
    },
  ];

  for (const patch of locPatches) {
    const publicLoc = `${patch.city}, ${patch.lga}, ${patch.state}`;
    const user = db.users.find((u) => u.id === patch.userId);
    if (user && (!user.state || !user.lga || !user.city)) {
      user.state = patch.state;
      user.lga = patch.lga;
      user.city = patch.city;
      user.location = publicLoc;
      dirty = true;
    }
    const profile = db.tutorProfiles.find((p) => p.userId === patch.userId);
    if (profile) {
      if (!profile.state || !profile.lga || !profile.city) {
        profile.state = patch.state;
        profile.lga = patch.lga;
        profile.city = patch.city;
        profile.location = publicLoc;
        dirty = true;
      }
      if (!profile.educationLevels || profile.educationLevels.length === 0) {
        profile.educationLevels = patch.educationLevels;
        dirty = true;
      }
      if (!profile.examTypes) {
        profile.examTypes = patch.examTypes;
        dirty = true;
      }
      if (!profile.academicStatus) {
        profile.academicStatus = patch.academicStatus;
        dirty = true;
      }
    }
    if (patch.tutorialId) {
      const tut = db.tutorials.find((t) => t.id === patch.tutorialId);
      if (tut) {
        if (!tut.educationLevel) {
          tut.educationLevel = patch.tutorialLevel;
          dirty = true;
        }
        if (!tut.examTypes && patch.examTypes.length > 0) {
          tut.examTypes = patch.examTypes;
          dirty = true;
        }
        if (!tut.subject) {
          tut.subject = patch.subject;
          dirty = true;
        }
        if (!tut.state || !tut.lga || !tut.city) {
          tut.state = patch.state;
          tut.lga = patch.lga;
          tut.city = patch.city;
          if (tut.location !== 'Online') tut.location = publicLoc;
          dirty = true;
        }
      }
    }
  }

  // Also patch the draft Further Math tutorial if present
  const draftFurther = db.tutorials.find((t) => t.id === 'tut_demo_further_math');
  if (draftFurther && !draftFurther.educationLevel) {
    draftFurther.educationLevel = 'exam_preparation';
    draftFurther.examTypes = ['WAEC', 'NECO', 'JAMB / UTME'];
    draftFurther.subject = 'Further Mathematics';
    draftFurther.state = 'Lagos';
    draftFurther.lga = 'Ikeja';
    draftFurther.city = 'Ikeja';
    dirty = true;
  }

  if (dirty) {
    saveDb();
  }
}
