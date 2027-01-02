import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DatabaseSchema, UserEntity } from './db';
import {
  createSupabaseClientForToken,
  getServerSupabaseClient,
  getSupabaseEnvStatus,
} from './supabase';
import type {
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
  ReportRecord,
  SubjectItem,
  SubscriptionPlan,
  SubscriptionRecord,
  TutorApplication,
  TutorLearnerConnection,
  TutorProfile,
  Tutorial,
} from '../src/types';

export const REQUIRED_SUPABASE_TABLES = [
  'platform_settings',
  'categories',
  'subjects',
  'exam_types',
  'subscription_plans',
  'profiles',
  'tutor_applications',
  'tutor_profiles',
  'tutorials',
  'subscriptions',
  'payments',
  'tutor_learner_connections',
  'learning_records',
  'examinations',
  'examination_questions',
  'examination_attempts',
  'examination_results',
  'certificates',
  'notifications',
  'reports',
  'audit_logs',
] as const;

export type SupabaseTableName = (typeof REQUIRED_SUPABASE_TABLES)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val: string | undefined | null): boolean {
  return Boolean(val && UUID_RE.test(val.trim()));
}

function nullableUuid(val: string | undefined | null): string | null {
  return isUuid(val) ? val!.trim() : null;
}

function nullableTutorialId(val: string | undefined | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'general') return null;
  return trimmed;
}

function normalizeUrl(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .replace(/^(?:VITE_|NEXT_PUBLIC_)?SUPABASE_URL\s*=\s*/i, '')
    .trim()
    .replace(/\/+$/, '');
}

function normalizeSecretKey(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .replace(/^SUPABASE_(?:SECRET|SERVICE_ROLE)_KEY\s*=\s*/i, '')
    .trim();
}

function getRawServerSecretKey(): string {
  return normalizeSecretKey(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function hasServerSecretKey(): boolean {
  return Boolean(getRawServerSecretKey() && getSupabaseEnvStatus().configured);
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminFingerprint = '';

/**
 * Server-only Supabase client using SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY).
 * Never exposed to frontend code or API responses.
 */
export function getServerAdminSupabaseClient(): SupabaseClient | null {
  const status = getSupabaseEnvStatus();
  const secretKey = getRawServerSecretKey();
  if (!status.configured || !secretKey) {
    cachedAdminClient = null;
    cachedAdminFingerprint = '';
    return null;
  }

  const url = normalizeUrl(process.env.SUPABASE_URL);
  const fingerprint = `${url}|${secretKey.length}`;
  if (!cachedAdminClient || cachedAdminFingerprint !== fingerprint) {
    cachedAdminClient = createClient(url, secretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedAdminFingerprint = fingerprint;
  }
  return cachedAdminClient;
}

function getWriteClient(accessToken?: string): { client: SupabaseClient | null; mode: 'secret' | 'user_jwt' | 'none' } {
  const adminClient = getServerAdminSupabaseClient();
  if (adminClient) return { client: adminClient, mode: 'secret' };
  if (accessToken && accessToken.split('.').length === 3) {
    const userClient = createSupabaseClientForToken(accessToken);
    if (userClient) return { client: userClient, mode: 'user_jwt' };
  }
  return { client: null, mode: 'none' };
}

export interface SupabaseSchemaStatus {
  configured: boolean;
  connected: boolean;
  tablesReady: boolean;
  existingTables: string[];
  missingTables: string[];
  hasServerKey: boolean;
  storageMode: 'supabase_plus_mirror' | 'supabase_rls_plus_mirror' | 'local_atomic_mirror';
  checkedAt: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

let cachedSchemaStatus: SupabaseSchemaStatus | null = null;
let cachedSchemaAt = 0;
let schemaProbePromise: Promise<SupabaseSchemaStatus> | null = null;
let lastSyncAt: string | null = null;
let lastSyncError: string | null = null;
const SCHEMA_READY_CACHE_MS = 5 * 60_000;
const SCHEMA_RETRY_CACHE_MS = 15_000;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === 'PGRST205' || error.code === '42P01') return true;
  const msg = (error.message || '').toLowerCase();
  return msg.includes('could not find the table') || msg.includes('does not exist');
}

/**
 * Probes all required Supabase tables using GET (select('id').limit(1)) — never head: true,
 * because PostgREST can return empty 204 responses on HEAD even when a table is missing.
 */
export async function checkSupabaseSchemaReady(force = false): Promise<SupabaseSchemaStatus> {
  const now = Date.now();
  const cacheTtl = cachedSchemaStatus?.tablesReady ? SCHEMA_READY_CACHE_MS : SCHEMA_RETRY_CACHE_MS;
  if (!force && cachedSchemaStatus && now - cachedSchemaAt < cacheTtl) {
    return {
      ...cachedSchemaStatus,
      lastSyncAt,
      lastSyncError,
    };
  }
  if (!force && schemaProbePromise) {
    return schemaProbePromise;
  }

  const runProbe = async (): Promise<SupabaseSchemaStatus> => {

  const envStatus = getSupabaseEnvStatus();
  const hasKey = hasServerSecretKey();
  const checkedAt = new Date().toISOString();

  if (!envStatus.configured) {
    cachedSchemaStatus = {
      configured: false,
      connected: false,
      tablesReady: false,
      existingTables: [],
      missingTables: [...REQUIRED_SUPABASE_TABLES],
      hasServerKey: false,
      storageMode: 'local_atomic_mirror',
      checkedAt,
      lastSyncAt,
      lastSyncError: envStatus.error || 'Supabase is not configured.',
    };
    cachedSchemaAt = now;
    return cachedSchemaStatus;
  }

  const client = getServerAdminSupabaseClient() || getServerSupabaseClient();
  if (!client) {
    cachedSchemaStatus = {
      configured: true,
      connected: false,
      tablesReady: false,
      existingTables: [],
      missingTables: [...REQUIRED_SUPABASE_TABLES],
      hasServerKey: hasKey,
      storageMode: 'local_atomic_mirror',
      checkedAt,
      lastSyncAt,
      lastSyncError: 'Unable to initialize Supabase client.',
    };
    cachedSchemaAt = now;
    return cachedSchemaStatus;
  }

  const existingTables: string[] = [];
  const missingTables: string[] = [];

  await Promise.all(
    REQUIRED_SUPABASE_TABLES.map(async (table) => {
      try {
        const { error } = await client.from(table).select('id').limit(1);
        if (!error) {
          existingTables.push(table);
        } else if (isMissingTableError(error)) {
          missingTables.push(table);
        } else {
          // RLS permission error (42501) or auth requirement still proves the table exists.
          existingTables.push(table);
        }
      } catch {
        missingTables.push(table);
      }
    })
  );

  const tablesReady = missingTables.length === 0;
  const connected = existingTables.length > 0 || tablesReady;
  const storageMode: SupabaseSchemaStatus['storageMode'] = tablesReady
    ? hasKey
      ? 'supabase_plus_mirror'
      : 'supabase_rls_plus_mirror'
    : 'local_atomic_mirror';

  cachedSchemaStatus = {
    configured: true,
    connected,
    tablesReady,
    existingTables,
    missingTables,
    hasServerKey: hasKey,
    storageMode,
    checkedAt,
    lastSyncAt,
    lastSyncError,
  };
    cachedSchemaAt = Date.now();
    return cachedSchemaStatus;
  };

  schemaProbePromise = runProbe().finally(() => {
    schemaProbePromise = null;
  });
  return schemaProbePromise;
}

// ==================== ROW MAPPERS (LOCAL -> SUPABASE) ====================

function toSettingsRow(settings: DatabaseSchema['settings']) {
  return {
    id: 'global',
    platform_name: settings.platformName,
    slogan: settings.slogan,
    primary_color: settings.primaryColor,
    deep_color: settings.deepColor,
    light_color: settings.lightColor,
    ice_color: settings.iceColor,
    support_email: settings.supportEmail,
    support_whatsapp: settings.supportWhatsapp || '',
    support_telegram: settings.supportTelegram || '',
    support_phone: settings.supportPhone || '',
    support_hours: settings.supportHours || '',
    allow_reapply_after_rejection: Boolean(settings.allowReapplyAfterRejection),
    updated_at: new Date().toISOString(),
  };
}

function toSettingsBaseRow(settings: DatabaseSchema['settings']) {
  return {
    id: 'global',
    platform_name: settings.platformName,
    slogan: settings.slogan,
    primary_color: settings.primaryColor,
    deep_color: settings.deepColor,
    light_color: settings.lightColor,
    ice_color: settings.iceColor,
    support_email: settings.supportEmail,
    allow_reapply_after_rejection: Boolean(settings.allowReapplyAfterRejection),
    updated_at: new Date().toISOString(),
  };
}

function toContactInfoSettingsRow(settings: DatabaseSchema['settings']) {
  return {
    id: 'contact_info',
    platform_name: settings.platformName || 'Grobaax',
    slogan: JSON.stringify({
      supportEmail: settings.supportEmail || '',
      supportWhatsapp: settings.supportWhatsapp || '',
      supportTelegram: settings.supportTelegram || '',
      supportPhone: settings.supportPhone || '',
      supportHours: settings.supportHours || '',
    }),
    primary_color: settings.primaryColor || '#1769E8',
    deep_color: settings.deepColor || '#0B47A1',
    light_color: settings.lightColor || '#60A5FA',
    ice_color: settings.iceColor || '#F5F8FF',
    support_email: settings.supportEmail || 'support@grobaax.com',
    allow_reapply_after_rejection: Boolean(settings.allowReapplyAfterRejection),
    updated_at: new Date().toISOString(),
  };
}

function toCategoryRow(c: Category) {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    education_level: c.educationLevel || null,
    description: c.description || '',
    icon_name: c.iconName || 'book',
    is_popular: Boolean(c.isPopular),
    created_at: c.createdAt,
  };
}

function toSubjectRow(s: SubjectItem) {
  return {
    id: s.id,
    name: s.name,
    education_level: s.educationLevel || null,
    created_at: s.createdAt,
  };
}

function toExamTypeRow(e: ExamTypeItem) {
  return {
    id: e.id,
    name: e.name,
    full_title: e.fullTitle,
    description: e.description || '',
    created_at: e.createdAt,
  };
}

function toPlanRow(p: SubscriptionPlan) {
  return {
    id: p.id,
    name: p.name,
    billing_cycle: p.billingCycle,
    price_ngn: Math.round(Number(p.priceNgn) || 0),
    duration_days: Math.max(1, Math.round(Number(p.durationDays) || 30)),
    max_tutorials: Math.max(1, Math.round(Number(p.maxTutorials) || 5)),
    features: p.features || [],
    is_active: Boolean(p.isActive),
    is_recommended: Boolean(p.isRecommended),
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

function toProfileRow(u: UserEntity) {
  return {
    id: u.id,
    full_name: u.fullName,
    email: u.email.toLowerCase(),
    phone: u.phone || null,
    avatar_url: u.avatarUrl || null,
    role: u.role,
    status: u.status,
    state: u.state || '',
    lga: u.lga || '',
    city: u.city || '',
    location: u.location || [u.city, u.lga, u.state].filter(Boolean).join(', '),
    created_at: u.createdAt,
    updated_at: new Date().toISOString(),
  };
}

function toTutorApplicationRow(a: TutorApplication) {
  return {
    id: a.id,
    user_id: a.userId,
    full_name: a.fullName,
    avatar_url: a.avatarUrl || null,
    phone: a.phone,
    whatsapp_number: a.whatsappNumber,
    state: a.state || '',
    lga: a.lga || '',
    city: a.city || '',
    location: a.location || [a.city, a.lga, a.state].filter(Boolean).join(', '),
    education_level: a.educationLevel || null,
    exam_types: a.examTypes || [],
    subjects: a.expertise || [],
    academic_status: a.academicStatus || null,
    portfolio_url: a.portfolioUrl || null,
    bio: a.bio,
    experience: a.experience || '',
    teaching_mode: a.teachingMode,
    status: a.status,
    admin_note: a.adminNote || null,
    submitted_at: a.submittedAt,
    reviewed_at: a.reviewedAt || null,
    reviewed_by: nullableUuid(a.reviewedBy),
  };
}

function toTutorProfileRow(p: TutorProfile) {
  return {
    id: p.id,
    user_id: p.userId,
    full_name: p.fullName,
    avatar_url: p.avatarUrl || null,
    phone: p.phone,
    whatsapp_number: p.whatsappNumber,
    state: p.state || '',
    lga: p.lga || '',
    city: p.city || '',
    location: p.location || [p.city, p.lga, p.state].filter(Boolean).join(', '),
    education_levels: p.educationLevels || [],
    exam_types: p.examTypes || [],
    expertise: p.expertise || [],
    academic_status: p.academicStatus || null,
    portfolio_url: p.portfolioUrl || null,
    bio: p.bio,
    experience: p.experience || '',
    teaching_mode: p.teachingMode,
    status: p.status,
    organization_name: p.organizationName || null,
    logo_url: p.logoUrl || null,
    signature_url: p.signatureUrl || null,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

function toTutorialRow(t: Tutorial) {
  return {
    id: t.id,
    tutor_profile_id: t.tutorProfileId,
    tutor_user_id: t.tutorUserId,
    title: t.title,
    category: t.category,
    education_level: t.educationLevel || null,
    exam_types: t.examTypes || [],
    subject: t.subject || null,
    short_description: t.shortDescription,
    detailed_description: t.detailedDescription,
    skills_covered: t.skillsCovered || [],
    keywords: t.keywords || [],
    teaching_mode: t.teachingMode,
    state: t.state || '',
    lga: t.lga || '',
    city: t.city || '',
    location: t.location || [t.city, t.lga, t.state].filter(Boolean).join(', '),
    status: t.status,
    admin_flag_note: t.adminFlagNote || null,
    created_at: t.createdAt,
    updated_at: t.updatedAt,
  };
}

function toSubscriptionRow(s: SubscriptionRecord) {
  return {
    id: s.id,
    tutor_user_id: s.tutorUserId,
    tutor_profile_id: s.tutorProfileId,
    plan_id: s.planId,
    plan_name: s.planName || '',
    billing_cycle: s.billingCycle || null,
    price_ngn: Math.round(Number(s.priceNgn) || 0),
    max_tutorials: Math.max(1, Math.round(Number(s.maxTutorials) || 5)),
    status: s.status,
    started_at: s.startedAt,
    expires_at: s.expiresAt,
    last_payment_ref: s.lastPaymentRef || null,
    source: s.source,
    reminders_sent: s.remindersSent || [],
    created_at: s.createdAt,
    updated_at: s.updatedAt,
  };
}

function toPaymentRow(p: PaymentRecord) {
  return {
    id: p.id,
    reference: p.reference,
    tutor_user_id: p.tutorUserId,
    plan_id: p.planId,
    plan_name: p.planName || '',
    amount_ngn: Math.round(Number(p.amountNgn) || 0),
    currency: p.currency || 'NGN',
    gateway: p.gateway,
    status: p.status,
    authorization_url: p.authorizationUrl || null,
    paid_at: p.paidAt || null,
    verified_at: p.verifiedAt || null,
    created_at: p.createdAt,
  };
}

function toConnectionRow(c: TutorLearnerConnection) {
  return {
    id: c.id,
    tutor_user_id: c.tutorUserId,
    tutor_profile_id: c.tutorProfileId,
    tutor_name: c.tutorName || '',
    learner_user_id: c.learnerUserId,
    learner_name: c.learnerName || '',
    learner_email: c.learnerEmail || '',
    tutorial_id: nullableTutorialId(c.tutorialId),
    tutorial_title: c.tutorialTitle || null,
    initiated_by: c.initiatedBy === 'learner' ? 'learner' : 'tutor',
    learner_message: c.learnerMessage || null,
    status: c.status,
    invited_at: c.invitedAt,
    responded_at: c.respondedAt || null,
  };
}

function toLearningRecordRow(r: LearningRecord) {
  return {
    id: r.id,
    connection_id: r.connectionId,
    tutor_user_id: r.tutorUserId,
    tutor_profile_id: r.tutorProfileId || null,
    tutor_name: r.tutorName || '',
    learner_user_id: r.learnerUserId,
    learner_name: r.learnerName || '',
    tutorial_id: nullableTutorialId(r.tutorialId),
    tutorial_title: r.tutorialTitle || '',
    status: r.status,
    completed_at: r.completedAt || null,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

function toExaminationRow(e: Examination) {
  return {
    id: e.id,
    tutor_user_id: e.tutorUserId,
    tutor_profile_id: e.tutorProfileId || null,
    tutor_name: e.tutorName || '',
    learner_user_id: e.learnerUserId,
    learner_name: e.learnerName || '',
    learning_record_id: e.learningRecordId,
    tutorial_id: nullableTutorialId(e.tutorialId),
    tutorial_title: e.tutorialTitle || '',
    title: e.title,
    description: e.description || '',
    pass_mark_percent: Math.round(Number(e.passMarkPercent) || 50),
    duration_minutes: e.durationMinutes ?? null,
    max_attempts: Math.round(Number(e.maxAttempts) || 2),
    certificate_enabled: Boolean(e.certificateEnabled),
    question_count: Math.round(Number(e.questionCount) || 0),
    total_marks: Math.round(Number(e.totalMarks) || 0),
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  };
}

function toQuestionRow(q: ExaminationQuestion) {
  return {
    id: q.id,
    examination_id: q.examinationId,
    order_index: Math.max(1, Math.min(10, Math.round(Number(q.orderIndex) || 1))),
    type: q.type,
    prompt: q.prompt,
    options: q.options || [],
    correct_answer: q.correctAnswer || '',
    acceptable_answers: q.acceptableAnswers || [],
    marks: Math.max(1, Math.round(Number(q.marks) || 1)),
  };
}

function toAttemptRow(
  a: DatabaseSchema['examinationAttempts'][number],
  resultMap: Map<string, ExaminationResult>
) {
  const res = resultMap.get(a.id);
  return {
    id: a.id,
    examination_id: a.examinationId,
    learner_user_id: a.learnerUserId,
    attempt_number: a.attemptNumber,
    answers: a.answers || [],
    score: res?.score ?? 0,
    max_score: res?.maxScore ?? 0,
    percentage: res?.percentage ?? 0,
    passed: res?.passed ?? false,
    started_at: a.startedAt || null,
    submitted_at: a.submittedAt,
  };
}

function toResultRow(r: ExaminationResult) {
  return {
    id: r.id,
    examination_id: r.examinationId,
    examination_title: r.examinationTitle || '',
    attempt_id: r.attemptId,
    learner_user_id: r.learnerUserId,
    learner_name: r.learnerName || '',
    tutor_user_id: r.tutorUserId,
    score: r.score,
    max_score: r.maxScore,
    percentage: r.percentage,
    passed: Boolean(r.passed),
    attempt_number: r.attemptNumber,
    graded_at: r.gradedAt,
  };
}

function toCertificateRow(c: Certificate) {
  return {
    id: c.id,
    certificate_number: c.certificateNumber,
    type: c.type,
    status: c.status,
    tutor_user_id: c.tutorUserId,
    tutor_profile_id: c.tutorProfileId,
    tutor_name: c.tutorName || '',
    learner_user_id: c.learnerUserId,
    learner_name: c.learnerName || '',
    tutorial_id: nullableTutorialId(c.tutorialId),
    examination_id: c.examinationId || null,
    examination_result_id: c.examinationResultId || null,
    tutorial_title: c.tutorialTitle,
    certificate_title: c.certificateTitle,
    organization_name: c.organizationName || null,
    tutor_logo_url: c.tutorLogoUrl || null,
    tutor_signature_url: c.tutorSignatureUrl || null,
    description: c.description || null,
    template: c.template || 'classic_blue',
    issued_at: c.issuedAt,
    revoked_at: c.revokedAt || null,
    revoke_reason: c.revokeReason || null,
  };
}

function toNotificationRow(n: NotificationItem) {
  return {
    id: n.id,
    user_id: n.userId,
    type: n.type,
    title: n.title,
    message: n.message,
    action_route: n.actionRoute || null,
    is_read: Boolean(n.isRead),
    created_at: n.createdAt,
  };
}

function toReportRow(r: ReportRecord) {
  return {
    id: r.id,
    reporter_user_id: nullableUuid(r.reporterUserId),
    reporter_name: r.reporterName || null,
    target_type: r.targetType,
    target_id: r.targetId,
    target_label: r.targetLabel,
    reason: r.reason,
    status: r.status,
    admin_note: r.adminNote || null,
    created_at: r.createdAt,
    resolved_at: r.resolvedAt || null,
  };
}

function toAuditLogRow(a: AuditLog) {
  return {
    id: a.id,
    actor_user_id: nullableUuid(a.actorUserId),
    actor_name: a.actorName,
    actor_role: a.actorRole,
    action: a.action,
    entity_type: a.entityType,
    entity_id: a.entityId,
    details: a.details,
    created_at: a.createdAt,
  };
}

// ==================== SYNC & DELETE OPERATIONS ====================

export interface SupabaseSyncSummary {
  tablesReady: boolean;
  mode: 'secret' | 'user_jwt' | 'none';
  syncedTables: string[];
  errors: Array<{ table: string; message: string }>;
}

let activeSyncPromise: Promise<SupabaseSyncSummary> | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let pendingToken: string | undefined;
let latestDbRef: DatabaseSchema | null = null;

async function upsertBatch(
  client: SupabaseClient,
  table: SupabaseTableName,
  rows: Record<string, unknown>[],
  syncedTables: string[],
  errors: Array<{ table: string; message: string }>
): Promise<void> {
  if (rows.length === 0) return;
  try {
    const { error } = await client.from(table).upsert(rows, { onConflict: 'id' });
    if (error) {
      // Backwards-compatible fallback when live Postgres table has not added max_tutorials yet
      if (
        (error.code === 'PGRST204' || /max_tutorials/i.test(error.message || '')) &&
        (table === 'subscription_plans' || table === 'subscriptions')
      ) {
        const stripped = rows.map(({ max_tutorials: _ignored, ...rest }) => rest);
        const retry = await client.from(table).upsert(stripped, { onConflict: 'id' });
        if (!retry.error) {
          syncedTables.push(table);
          return;
        }
      }
      if (
        (error.code === 'PGRST204' || /support_(whatsapp|telegram|phone|hours)/i.test(error.message || '')) &&
        table === 'platform_settings'
      ) {
        const stripped = rows.map((r) => {
          const {
            support_whatsapp: _w,
            support_telegram: _t,
            support_phone: _p,
            support_hours: _h,
            ...rest
          } = r;
          return rest;
        });
        const retry = await client.from(table).upsert(stripped, { onConflict: 'id' });
        if (!retry.error) {
          syncedTables.push(table);
          return;
        }
      }
      errors.push({ table, message: error.message });
    } else {
      syncedTables.push(table);
    }
  } catch (err) {
    errors.push({
      table,
      message: err instanceof Error ? err.message : 'Unexpected upsert failure.',
    });
  }
}

/**
 * Safely upserts local database state into Supabase PostgreSQL in strict foreign-key order.
 * Never throws or wipes local data. When tables are not yet created, exits cleanly.
 */
export async function syncDatabaseToSupabase(
  db: DatabaseSchema,
  accessToken?: string
): Promise<SupabaseSyncSummary> {
  const { client, mode } = getWriteClient(accessToken);
  if (!client) {
    return {
      tablesReady: false,
      mode: 'none',
      syncedTables: [],
      errors: [],
    };
  }

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) {
    return {
      tablesReady: false,
      mode,
      syncedTables: [],
      errors: status.missingTables.length
        ? [{ table: 'schema', message: `Missing tables: ${status.missingTables.slice(0, 5).join(', ')}${status.missingTables.length > 5 ? '…' : ''}. Run supabase/schema.sql in Supabase SQL Editor.` }]
        : [],
    };
  }

  const syncedTables: string[] = [];
  const errors: Array<{ table: string; message: string }> = [];

  const validTutorialIds = new Set(db.tutorials.map((t) => t.id));
  const sanitizeTutRef = (id?: string | null): string | null => {
    const cleaned = nullableTutorialId(id);
    if (!cleaned || !validTutorialIds.has(cleaned)) return null;
    return cleaned;
  };

  // 1. Reference & configuration tables
  await upsertBatch(
    client,
    'platform_settings',
    [toSettingsRow(db.settings), toContactInfoSettingsRow(db.settings)],
    syncedTables,
    errors
  );
  await upsertBatch(client, 'categories', db.categories.map(toCategoryRow), syncedTables, errors);
  await upsertBatch(client, 'subjects', (db.subjects || []).map(toSubjectRow), syncedTables, errors);
  await upsertBatch(client, 'exam_types', (db.examTypes || []).map(toExamTypeRow), syncedTables, errors);
  await upsertBatch(client, 'subscription_plans', db.subscriptionPlans.map(toPlanRow), syncedTables, errors);

  // 2. Users & profiles (only UUID IDs matching auth.users)
  const uuidUsers = db.users.filter((u) => isUuid(u.id));
  const validUserIds = new Set(uuidUsers.map((u) => u.id));
  await upsertBatch(client, 'profiles', uuidUsers.map(toProfileRow), syncedTables, errors);

  // 3. Tutor applications & profiles
  await upsertBatch(
    client,
    'tutor_applications',
    db.tutorApplications.filter((a) => validUserIds.has(a.userId)).map(toTutorApplicationRow),
    syncedTables,
    errors
  );
  const validTutorProfiles = db.tutorProfiles.filter((p) => validUserIds.has(p.userId));
  const validProfileIds = new Set(validTutorProfiles.map((p) => p.id));
  await upsertBatch(
    client,
    'tutor_profiles',
    validTutorProfiles.map(toTutorProfileRow),
    syncedTables,
    errors
  );

  // 4. Tutorials
  await upsertBatch(
    client,
    'tutorials',
    db.tutorials
      .filter((t) => validUserIds.has(t.tutorUserId) && validProfileIds.has(t.tutorProfileId))
      .map(toTutorialRow),
    syncedTables,
    errors
  );

  // 5. Subscriptions & payments
  const validPlanIds = new Set(db.subscriptionPlans.map((p) => p.id));
  await upsertBatch(
    client,
    'subscriptions',
    db.subscriptions
      .filter(
        (s) =>
          validUserIds.has(s.tutorUserId) &&
          validProfileIds.has(s.tutorProfileId) &&
          validPlanIds.has(s.planId)
      )
      .map(toSubscriptionRow),
    syncedTables,
    errors
  );
  await upsertBatch(
    client,
    'payments',
    db.payments
      .filter((p) => validUserIds.has(p.tutorUserId) && validPlanIds.has(p.planId))
      .map(toPaymentRow),
    syncedTables,
    errors
  );

  // 6. Connections & learning records
  const validConns = db.tutorLearnerConnections.filter(
    (c) =>
      validUserIds.has(c.tutorUserId) &&
      validUserIds.has(c.learnerUserId) &&
      validProfileIds.has(c.tutorProfileId)
  );
  const validConnIds = new Set(validConns.map((c) => c.id));
  await upsertBatch(
    client,
    'tutor_learner_connections',
    validConns.map((c) => ({ ...toConnectionRow(c), tutorial_id: sanitizeTutRef(c.tutorialId) })),
    syncedTables,
    errors
  );

  const validRecords = db.learningRecords.filter(
    (r) =>
      validConnIds.has(r.connectionId) &&
      validUserIds.has(r.tutorUserId) &&
      validUserIds.has(r.learnerUserId)
  );
  const validRecordIds = new Set(validRecords.map((r) => r.id));
  await upsertBatch(
    client,
    'learning_records',
    validRecords.map((r) => ({ ...toLearningRecordRow(r), tutorial_id: sanitizeTutRef(r.tutorialId) })),
    syncedTables,
    errors
  );

  // 7. Examinations, questions, attempts & results
  const validExams = db.examinations.filter(
    (e) =>
      validUserIds.has(e.tutorUserId) &&
      validUserIds.has(e.learnerUserId) &&
      validRecordIds.has(e.learningRecordId)
  );
  const validExamIds = new Set(validExams.map((e) => e.id));
  await upsertBatch(
    client,
    'examinations',
    validExams.map((e) => ({ ...toExaminationRow(e), tutorial_id: sanitizeTutRef(e.tutorialId) })),
    syncedTables,
    errors
  );
  await upsertBatch(
    client,
    'examination_questions',
    db.examinationQuestions.filter((q) => validExamIds.has(q.examinationId)).map(toQuestionRow),
    syncedTables,
    errors
  );

  const resultByAttemptId = new Map(db.examinationResults.map((r) => [r.attemptId, r]));
  const validAttempts = db.examinationAttempts.filter(
    (a) => validExamIds.has(a.examinationId) && validUserIds.has(a.learnerUserId)
  );
  const validAttemptIds = new Set(validAttempts.map((a) => a.id));
  await upsertBatch(
    client,
    'examination_attempts',
    validAttempts.map((a) => toAttemptRow(a, resultByAttemptId)),
    syncedTables,
    errors
  );
  const validResults = db.examinationResults.filter(
    (r) =>
      validExamIds.has(r.examinationId) &&
      validAttemptIds.has(r.attemptId) &&
      validUserIds.has(r.learnerUserId) &&
      validUserIds.has(r.tutorUserId)
  );
  const validResultIds = new Set(validResults.map((r) => r.id));
  await upsertBatch(
    client,
    'examination_results',
    validResults.map(toResultRow),
    syncedTables,
    errors
  );

  // 8. Certificates, notifications, reports & audit logs
  await upsertBatch(
    client,
    'certificates',
    db.certificates
      .filter(
        (c) =>
          validUserIds.has(c.tutorUserId) &&
          validUserIds.has(c.learnerUserId) &&
          validProfileIds.has(c.tutorProfileId)
      )
      .map((c) => ({
        ...toCertificateRow(c),
        tutorial_id: sanitizeTutRef(c.tutorialId),
        examination_id: c.examinationId && validExamIds.has(c.examinationId) ? c.examinationId : null,
        examination_result_id:
          c.examinationResultId && validResultIds.has(c.examinationResultId) ? c.examinationResultId : null,
      })),
    syncedTables,
    errors
  );
  {
    const notifRows = db.notifications.filter((n) => validUserIds.has(n.userId));
    if (notifRows.length > 0) {
      try {
        const { error: insertErr } = await client
          .from('notifications')
          .upsert(notifRows.map(toNotificationRow), {
            onConflict: 'id',
            ignoreDuplicates: true,
          });
        if (insertErr) {
          errors.push({ table: 'notifications', message: insertErr.message });
        } else {
          syncedTables.push('notifications');
        }
        const readIds = notifRows.filter((n) => n.isRead).map((n) => n.id);
        for (let i = 0; i < readIds.length; i += 200) {
          const chunk = readIds.slice(i, i + 200);
          await client
            .from('notifications')
            .update({ is_read: true })
            .in('id', chunk)
            .eq('is_read', false);
        }
      } catch (err) {
        errors.push({
          table: 'notifications',
          message: err instanceof Error ? err.message : 'Unexpected notifications sync failure.',
        });
      }
    }
  }
  await upsertBatch(client, 'reports', db.reports.map(toReportRow), syncedTables, errors);
  await upsertBatch(client, 'audit_logs', db.auditLogs.map(toAuditLogRow), syncedTables, errors);

  if (syncedTables.length > 0) {
    lastSyncAt = new Date().toISOString();
  }
  if (errors.length === 0) {
    lastSyncError = null;
  } else {
    lastSyncError = `${errors[0].table}: ${errors[0].message}`;
  }

  return {
    tablesReady: true,
    mode,
    syncedTables,
    errors,
  };
}

export function scheduleSupabaseSync(db: DatabaseSchema, accessToken?: string): void {
  latestDbRef = db;
  if (accessToken) pendingToken = accessToken;

  // Skip scheduling when neither server secret key nor a user JWT is available
  if (!hasServerSecretKey() && !pendingToken) return;

  if (syncTimer) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const snap = latestDbRef;
    const tok = pendingToken;
    pendingToken = undefined;
    if (!snap) return;

    if (activeSyncPromise) {
      activeSyncPromise.finally(() => {
        if (latestDbRef) scheduleSupabaseSync(latestDbRef, tok);
      });
      return;
    }

    activeSyncPromise = syncDatabaseToSupabase(snap, tok)
      .catch(() => ({ tablesReady: false, mode: 'none' as const, syncedTables: [], errors: [] }))
      .finally(() => {
        activeSyncPromise = null;
      });
  }, 400);
  syncTimer.unref?.();
}

export async function flushSupabaseSync(accessToken?: string): Promise<void> {
  const hadPendingTimer = Boolean(syncTimer);
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }

  if (activeSyncPromise) {
    await activeSyncPromise.catch(() => {});
  }

  if (!hadPendingTimer) return;
  const snap = latestDbRef;
  const tok = accessToken || pendingToken;
  pendingToken = undefined;
  if (!snap) return;
  if (!hasServerSecretKey() && !tok) return;

  activeSyncPromise = syncDatabaseToSupabase(snap, tok)
    .catch(() => ({ tablesReady: false, mode: 'none' as const, syncedTables: [], errors: [] }))
    .finally(() => {
      activeSyncPromise = null;
    });
  await activeSyncPromise;
}

export async function deleteSupabaseRow(
  table: SupabaseTableName,
  id: string,
  accessToken?: string
): Promise<boolean> {
  const { client } = getWriteClient(accessToken);
  if (!client) return false;
  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return false;

  try {
    const { error } = await client.from(table).delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

// ==================== HYDRATION (SUPABASE -> LOCAL MIRROR ON BOOT) ====================

function getRecordTimestamp(item: unknown): number {
  if (!item || typeof item !== 'object') return 0;
  const rec = item as Record<string, unknown>;
  const raw = rec.updatedAt || rec.reviewedAt || rec.submittedAt || rec.createdAt;
  if (typeof raw !== 'string') return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function mergeById<T extends { id: string }>(
  localItems: T[],
  remoteItems: T[],
  options?: { updateIfNewer?: boolean }
): number {
  const byId = new Map<string, { index: number; item: T }>();
  for (let i = 0; i < localItems.length; i += 1) {
    byId.set(localItems[i].id, { index: i, item: localItems[i] });
  }
  let changed = 0;
  for (const remote of remoteItems) {
    const existing = byId.get(remote.id);
    if (!existing) {
      localItems.push(remote);
      byId.set(remote.id, { index: localItems.length - 1, item: remote });
      changed += 1;
    } else if (options?.updateIfNewer) {
      const localTs = getRecordTimestamp(existing.item);
      const remoteTs = getRecordTimestamp(remote);
      if (remoteTs > localTs) {
        localItems[existing.index] = { ...existing.item, ...remote };
        byId.set(remote.id, { index: existing.index, item: localItems[existing.index] });
        changed += 1;
      }
    }
  }
  return changed;
}

function mergeLearningRecords(
  localItems: LearningRecord[],
  remoteItems: LearningRecord[]
): number {
  const byId = new Map<string, { index: number; item: LearningRecord }>();
  for (let i = 0; i < localItems.length; i += 1) {
    byId.set(localItems[i].id, { index: i, item: localItems[i] });
  }
  let changed = 0;
  for (const remote of remoteItems) {
    const existing = byId.get(remote.id);
    if (!existing) {
      localItems.push(remote);
      byId.set(remote.id, { index: localItems.length - 1, item: remote });
      changed += 1;
      continue;
    }
    const local = existing.item;
    // Once a learning record is completed, never let a stale 'active' copy revert it.
    if (local.status === 'completed' && remote.status !== 'completed') {
      continue;
    }
    if (remote.status === 'completed' && local.status !== 'completed') {
      localItems[existing.index] = {
        ...local,
        ...remote,
        status: 'completed',
        completedAt: remote.completedAt || local.completedAt || remote.updatedAt,
      };
      byId.set(remote.id, { index: existing.index, item: localItems[existing.index] });
      changed += 1;
      continue;
    }
    if (getRecordTimestamp(remote) > getRecordTimestamp(local)) {
      localItems[existing.index] = {
        ...local,
        ...remote,
        completedAt: remote.completedAt || local.completedAt,
      };
      byId.set(remote.id, { index: existing.index, item: localItems[existing.index] });
      changed += 1;
    }
  }
  return changed;
}

function mergeConnections(
  localItems: TutorLearnerConnection[],
  remoteItems: TutorLearnerConnection[]
): number {
  const byId = new Map<string, { index: number; item: TutorLearnerConnection }>();
  for (let i = 0; i < localItems.length; i += 1) {
    byId.set(localItems[i].id, { index: i, item: localItems[i] });
  }
  let changed = 0;
  for (const remote of remoteItems) {
    const existing = byId.get(remote.id);
    if (!existing) {
      localItems.push(remote);
      byId.set(remote.id, { index: localItems.length - 1, item: remote });
      changed += 1;
      continue;
    }
    const local = existing.item;
    // Once a connection is accepted or declined, never let a stale 'pending' copy revert it.
    if (local.status !== 'pending' && remote.status === 'pending') {
      continue;
    }
    if (remote.status !== 'pending' && local.status === 'pending') {
      localItems[existing.index] = { ...local, ...remote };
      byId.set(remote.id, { index: existing.index, item: localItems[existing.index] });
      changed += 1;
      continue;
    }
    const localTs = Date.parse(local.respondedAt || local.invitedAt || '') || 0;
    const remoteTs = Date.parse(remote.respondedAt || remote.invitedAt || '') || 0;
    if (remoteTs > localTs) {
      localItems[existing.index] = { ...local, ...remote };
      byId.set(remote.id, { index: existing.index, item: localItems[existing.index] });
      changed += 1;
    }
  }
  return changed;
}

/**
 * When SUPABASE_SECRET_KEY is configured and Supabase tables exist, merges remote rows
 * into the local mirror on startup so data persists seamlessly across container restarts
 * without erasing any local rows that have not been pushed yet.
 */
export async function hydrateFromSupabaseIfAvailable(db: DatabaseSchema): Promise<{ hydrated: boolean; mergedCount: number }> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return { hydrated: false, mergedCount: 0 };

  let mergedCount = 0;

  try {
    const [settingsRes, profilesRes, appsRes, tutorProfilesRes, tutorialsRes, subsRes, payRes, connsRes, recsRes, examsRes, qsRes, attemptsRes, resultsRes, certsRes, notifsRes, catsRes, subjRes, examTypesRes, plansRes, reportsRes, auditRes] =
      await Promise.all([
        adminClient.from('platform_settings').select('*').in('id', ['global', 'contact_info']),
        adminClient.from('profiles').select('*'),
        adminClient.from('tutor_applications').select('*'),
        adminClient.from('tutor_profiles').select('*'),
        adminClient.from('tutorials').select('*'),
        adminClient.from('subscriptions').select('*'),
        adminClient.from('payments').select('*'),
        adminClient.from('tutor_learner_connections').select('*'),
        adminClient.from('learning_records').select('*'),
        adminClient.from('examinations').select('*'),
        adminClient.from('examination_questions').select('*'),
        adminClient.from('examination_attempts').select('*'),
        adminClient.from('examination_results').select('*'),
        adminClient.from('certificates').select('*'),
        adminClient.from('notifications').select('*').order('created_at', { ascending: false }),
        adminClient.from('categories').select('*'),
        adminClient.from('subjects').select('*'),
        adminClient.from('exam_types').select('*'),
        adminClient.from('subscription_plans').select('*'),
        adminClient.from('reports').select('*'),
        adminClient.from('audit_logs').select('*'),
      ]);

    if (settingsRes.data && settingsRes.data.length > 0) {
      applySettingsRowsToDb(db, settingsRes.data as Record<string, any>[]);
      mergedCount += settingsRes.data.length;
    }

    if (catsRes.data) {
      mergedCount += mergeById(
        db.categories,
        catsRes.data.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          educationLevel: c.education_level || undefined,
          description: c.description || '',
          iconName: c.icon_name || 'book',
          isPopular: Boolean(c.is_popular),
          createdAt: c.created_at,
        }))
      );
    }
    if (subjRes.data) {
      mergedCount += mergeById(
        db.subjects,
        subjRes.data.map((s) => ({
          id: s.id,
          name: s.name,
          educationLevel: (s.education_level || 'secondary_school') as EducationLevel,
          createdAt: s.created_at,
        }))
      );
    }
    if (examTypesRes.data) {
      mergedCount += mergeById(
        db.examTypes,
        examTypesRes.data.map((e) => ({
          id: e.id,
          name: e.name,
          fullTitle: e.full_title,
          description: e.description || '',
          createdAt: e.created_at,
        }))
      );
    }
    if (plansRes.data) {
      mergedCount += mergeById(
        db.subscriptionPlans,
        plansRes.data.map((p) => ({
          id: p.id,
          name: p.name,
          billingCycle: p.billing_cycle,
          priceNgn: p.price_ngn,
          durationDays: p.duration_days,
          maxTutorials: typeof p.max_tutorials === 'number' && p.max_tutorials >= 1 ? p.max_tutorials : (p.id === 'plan_pro' ? 10 : p.id === 'plan_free' ? 3 : 5),
          features: p.features || [],
          isActive: Boolean(p.is_active),
          isRecommended: Boolean(p.is_recommended),
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        })),
        { updateIfNewer: true }
      );
    }
    if (profilesRes.data) {
      const localUsersById = new Map(db.users.map((item) => [item.id, item]));
      for (const u of profilesRes.data) {
        const mapped: UserEntity = {
          id: u.id,
          fullName: u.full_name,
          email: u.email,
          passwordHash: 'supabase-auth',
          role: u.role,
          status: u.status,
          avatarUrl: u.avatar_url || undefined,
          phone: u.phone || undefined,
          state: u.state || undefined,
          lga: u.lga || undefined,
          city: u.city || undefined,
          location: u.location || undefined,
          createdAt: u.created_at,
        };
        const existing = localUsersById.get(mapped.id);
        if (!existing) {
          db.users.push(mapped);
          localUsersById.set(mapped.id, mapped);
          mergedCount += 1;
        } else {
          let dirty = false;
          if (existing.avatarUrl !== mapped.avatarUrl) { existing.avatarUrl = mapped.avatarUrl; dirty = true; }
          if (mapped.fullName && existing.fullName !== mapped.fullName) { existing.fullName = mapped.fullName; dirty = true; }
          if (mapped.role && existing.role !== mapped.role) { existing.role = mapped.role; dirty = true; }
          if (mapped.status && existing.status !== mapped.status) { existing.status = mapped.status; dirty = true; }
          if (existing.phone !== mapped.phone) { existing.phone = mapped.phone; dirty = true; }
          if (existing.state !== mapped.state) { existing.state = mapped.state; dirty = true; }
          if (existing.lga !== mapped.lga) { existing.lga = mapped.lga; dirty = true; }
          if (existing.city !== mapped.city) { existing.city = mapped.city; dirty = true; }
          if (existing.location !== mapped.location) { existing.location = mapped.location; dirty = true; }
          if (dirty) mergedCount += 1;
        }
      }
    }
    if (appsRes.data) {
      mergedCount += mergeById(
        db.tutorApplications,
        appsRes.data.map((a) => ({
          id: a.id,
          userId: a.user_id,
          fullName: a.full_name,
          avatarUrl: a.avatar_url || undefined,
          phone: a.phone,
          whatsappNumber: a.whatsapp_number,
          state: a.state || undefined,
          lga: a.lga || undefined,
          city: a.city || undefined,
          location: a.location || [a.city, a.lga, a.state].filter(Boolean).join(', '),
          educationLevel: a.education_level || undefined,
          examTypes: a.exam_types || [],
          academicStatus: a.academic_status || undefined,
          portfolioUrl: a.portfolio_url || undefined,
          bio: a.bio,
          experience: a.experience || '',
          expertise: a.subjects || [],
          teachingMode: a.teaching_mode,
          status: a.status,
          adminNote: a.admin_note || undefined,
          submittedAt: a.submitted_at,
          reviewedAt: a.reviewed_at || undefined,
          reviewedBy: a.reviewed_by || undefined,
        })),
        { updateIfNewer: true }
      );
    }
    if (tutorProfilesRes.data) {
      mergedCount += mergeById(
        db.tutorProfiles,
        tutorProfilesRes.data.map((p) => ({
          id: p.id,
          userId: p.user_id,
          fullName: p.full_name,
          avatarUrl: p.avatar_url || undefined,
          phone: p.phone,
          whatsappNumber: p.whatsapp_number,
          state: p.state || undefined,
          lga: p.lga || undefined,
          city: p.city || undefined,
          location: p.location || [p.city, p.lga, p.state].filter(Boolean).join(', '),
          educationLevels: p.education_levels || [],
          examTypes: p.exam_types || [],
          expertise: p.expertise || [],
          academicStatus: p.academic_status || undefined,
          portfolioUrl: p.portfolio_url || undefined,
          bio: p.bio,
          experience: p.experience || '',
          teachingMode: p.teaching_mode,
          status: p.status,
          organizationName: p.organization_name || undefined,
          logoUrl: p.logo_url || undefined,
          signatureUrl: p.signature_url || undefined,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        })),
        { updateIfNewer: true }
      );
    }
    if (tutorialsRes.data) {
      mergedCount += mergeById(
        db.tutorials,
        tutorialsRes.data.map((t) => ({
          id: t.id,
          tutorProfileId: t.tutor_profile_id,
          tutorUserId: t.tutor_user_id,
          title: t.title,
          category: t.category,
          educationLevel: t.education_level || undefined,
          examTypes: t.exam_types || [],
          subject: t.subject || undefined,
          shortDescription: t.short_description,
          detailedDescription: t.detailed_description,
          skillsCovered: t.skills_covered || [],
          keywords: t.keywords || [],
          teachingMode: t.teaching_mode,
          state: t.state || undefined,
          lga: t.lga || undefined,
          city: t.city || undefined,
          location: t.location || [t.city, t.lga, t.state].filter(Boolean).join(', '),
          status: t.status,
          adminFlagNote: t.admin_flag_note || undefined,
          createdAt: t.created_at,
          updatedAt: t.updated_at,
        })),
        { updateIfNewer: true }
      );
    }
    if (subsRes.data) {
      mergedCount += mergeById(
        db.subscriptions,
        subsRes.data.map((s) => ({
          id: s.id,
          tutorUserId: s.tutor_user_id,
          tutorProfileId: s.tutor_profile_id,
          planId: s.plan_id,
          planName: s.plan_name || '',
          billingCycle: s.billing_cycle || 'monthly',
          priceNgn: s.price_ngn,
          maxTutorials: typeof s.max_tutorials === 'number' && s.max_tutorials >= 1 ? s.max_tutorials : undefined,
          status: s.status,
          startedAt: s.started_at,
          expiresAt: s.expires_at,
          lastPaymentRef: s.last_payment_ref || undefined,
          source: s.source,
          remindersSent: s.reminders_sent || [],
          createdAt: s.created_at,
          updatedAt: s.updated_at,
        })),
        { updateIfNewer: true }
      );
    }
    if (payRes.data) {
      mergedCount += mergeById(
        db.payments,
        payRes.data.map((p) => ({
          id: p.id,
          reference: p.reference,
          tutorUserId: p.tutor_user_id,
          planId: p.plan_id,
          planName: p.plan_name || '',
          amountNgn: p.amount_ngn,
          currency: 'NGN' as const,
          gateway: p.gateway,
          status: p.status,
          authorizationUrl: p.authorization_url || undefined,
          paidAt: p.paid_at || undefined,
          verifiedAt: p.verified_at || undefined,
          createdAt: p.created_at,
        }))
      );
    }
    if (connsRes.data) {
      mergedCount += mergeConnections(
        db.tutorLearnerConnections,
        connsRes.data.map((c) => ({
          id: c.id,
          tutorUserId: c.tutor_user_id,
          tutorProfileId: c.tutor_profile_id,
          tutorName: c.tutor_name || '',
          learnerUserId: c.learner_user_id,
          learnerName: c.learner_name || '',
          learnerEmail: c.learner_email || '',
          tutorialId: c.tutorial_id || undefined,
          tutorialTitle: c.tutorial_title || undefined,
          initiatedBy: c.initiated_by === 'learner' ? 'learner' : 'tutor',
          learnerMessage: c.learner_message || undefined,
          status: c.status,
          invitedAt: c.invited_at,
          respondedAt: c.responded_at || undefined,
        }))
      );
    }
    if (recsRes.data) {
      mergedCount += mergeLearningRecords(
        db.learningRecords,
        recsRes.data.map((r) => ({
          id: r.id,
          connectionId: r.connection_id,
          tutorUserId: r.tutor_user_id,
          tutorProfileId: r.tutor_profile_id || '',
          tutorName: r.tutor_name || '',
          learnerUserId: r.learner_user_id,
          learnerName: r.learner_name || '',
          tutorialId: r.tutorial_id || 'general',
          tutorialTitle: r.tutorial_title || '',
          status: r.status,
          completedAt: r.completed_at || undefined,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }))
      );
    }
    if (examsRes.data) {
      mergedCount += mergeById(
        db.examinations,
        examsRes.data.map((e) => ({
          id: e.id,
          tutorUserId: e.tutor_user_id,
          tutorProfileId: e.tutor_profile_id || '',
          tutorName: e.tutor_name || '',
          tutorialId: e.tutorial_id || 'general',
          tutorialTitle: e.tutorial_title || '',
          learningRecordId: e.learning_record_id,
          learnerUserId: e.learner_user_id,
          learnerName: e.learner_name || '',
          title: e.title,
          description: e.description || '',
          passMarkPercent: e.pass_mark_percent,
          durationMinutes: e.duration_minutes || undefined,
          maxAttempts: e.max_attempts,
          certificateEnabled: Boolean(e.certificate_enabled),
          questionCount: e.question_count || 0,
          totalMarks: e.total_marks || 0,
          createdAt: e.created_at,
          updatedAt: e.updated_at,
        }))
      );
    }
    if (qsRes.data) {
      mergedCount += mergeById(
        db.examinationQuestions,
        qsRes.data.map((q) => ({
          id: q.id,
          examinationId: q.examination_id,
          orderIndex: q.order_index,
          type: q.type,
          prompt: q.prompt,
          options: q.options || [],
          correctAnswer: q.correct_answer,
          acceptableAnswers: q.acceptable_answers || [],
          marks: q.marks,
        }))
      );
    }
    if (attemptsRes.data) {
      mergedCount += mergeById(
        db.examinationAttempts,
        attemptsRes.data.map((a) => ({
          id: a.id,
          examinationId: a.examination_id,
          learnerUserId: a.learner_user_id,
          attemptNumber: a.attempt_number,
          answers: Array.isArray(a.answers) ? a.answers : [],
          startedAt: a.started_at || a.submitted_at,
          submittedAt: a.submitted_at,
        }))
      );
    }
    if (resultsRes.data) {
      mergedCount += mergeById(
        db.examinationResults,
        resultsRes.data.map((r) => ({
          id: r.id,
          examinationId: r.examination_id,
          examinationTitle: r.examination_title || '',
          attemptId: r.attempt_id,
          learnerUserId: r.learner_user_id,
          learnerName: r.learner_name || '',
          tutorUserId: r.tutor_user_id,
          score: r.score,
          maxScore: r.max_score,
          percentage: r.percentage,
          passed: Boolean(r.passed),
          attemptNumber: r.attempt_number,
          gradedAt: r.graded_at,
        }))
      );
    }
    if (certsRes.data) {
      mergedCount += mergeById(
        db.certificates,
        certsRes.data.map((c) => ({
          id: c.id,
          certificateNumber: c.certificate_number,
          type: c.type,
          status: c.status,
          tutorUserId: c.tutor_user_id,
          tutorProfileId: c.tutor_profile_id,
          tutorName: c.tutor_name || '',
          organizationName: c.organization_name || undefined,
          tutorLogoUrl: c.tutor_logo_url || undefined,
          tutorSignatureUrl: c.tutor_signature_url || undefined,
          learnerUserId: c.learner_user_id,
          learnerName: c.learner_name || '',
          tutorialId: c.tutorial_id || undefined,
          tutorialTitle: c.tutorial_title,
          certificateTitle: c.certificate_title,
          description: c.description || undefined,
          template: (c.template || 'classic_blue') as Certificate['template'],
          examinationId: c.examination_id || undefined,
          examinationResultId: c.examination_result_id || undefined,
          issuedAt: c.issued_at,
          revokedAt: c.revoked_at || undefined,
          revokeReason: c.revoke_reason || undefined,
        }))
      );
    }
    if (notifsRes.data) {
      const localById = new Map(db.notifications.map((item) => [item.id, item]));
      for (const n of notifsRes.data) {
        const mapped: NotificationItem = {
          id: n.id,
          userId: n.user_id,
          type: n.type,
          title: n.title,
          message: n.message,
          isRead: Boolean(n.is_read),
          actionRoute: n.action_route || undefined,
          createdAt: n.created_at,
        };
        const existing = localById.get(mapped.id);
        if (!existing) {
          db.notifications.push(mapped);
          localById.set(mapped.id, mapped);
          mergedCount += 1;
        } else if (mapped.isRead && !existing.isRead) {
          existing.isRead = true;
          mergedCount += 1;
        }
      }
      db.notifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    if (reportsRes.data) {
      mergedCount += mergeById(
        db.reports,
        reportsRes.data.map((r) => ({
          id: r.id,
          reporterUserId: r.reporter_user_id || undefined,
          reporterName: r.reporter_name || undefined,
          targetType: r.target_type,
          targetId: r.target_id,
          targetLabel: r.target_label,
          reason: r.reason,
          status: r.status,
          adminNote: r.admin_note || undefined,
          createdAt: r.created_at,
          resolvedAt: r.resolved_at || undefined,
        }))
      );
    }
    if (auditRes.data) {
      mergedCount += mergeById(
        db.auditLogs,
        auditRes.data.map((a) => ({
          id: a.id,
          actorUserId: a.actor_user_id || '',
          actorName: a.actor_name,
          actorRole: a.actor_role,
          action: a.action,
          entityType: a.entity_type,
          entityId: a.entity_id,
          details: a.details,
          createdAt: a.created_at,
        }))
      );
    }

    // Hydration succeeded directly from Supabase — mark schema cache ready so cold starts skip 42 redundant probe queries
    if (!profilesRes.error && !tutorProfilesRes.error && !tutorialsRes.error && !plansRes.error) {
      cachedSchemaStatus = {
        configured: true,
        connected: true,
        tablesReady: true,
        existingTables: [...REQUIRED_SUPABASE_TABLES],
        missingTables: [],
        hasServerKey: hasServerSecretKey(),
        storageMode: hasServerSecretKey() ? 'supabase_plus_mirror' : 'supabase_rls_plus_mirror',
        checkedAt: new Date().toISOString(),
        lastSyncAt,
        lastSyncError,
      };
      cachedSchemaAt = Date.now();
    }

    return { hydrated: true, mergedCount };
  } catch {
    return { hydrated: false, mergedCount: 0 };
  }
}

/**
 * Lightweight per-user refresh so every serverless instance immediately reflects
 * approved tutor profiles, applications, and active subscriptions from Supabase.
 */
export async function refreshUserTutorStateFromSupabase(
  db: DatabaseSchema,
  userId: string
): Promise<boolean> {
  if (!userId) return false;
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return false;

  try {
    const [profileRes, appsRes, tutorProfilesRes, subsRes] = await Promise.all([
      adminClient
        .from('profiles')
        .select('id, full_name, phone, avatar_url, state, lga, city, location, updated_at')
        .eq('id', userId)
        .maybeSingle(),
      adminClient.from('tutor_applications').select('*').eq('user_id', userId),
      adminClient.from('tutor_profiles').select('*').eq('user_id', userId),
      adminClient.from('subscriptions').select('*').eq('tutor_user_id', userId),
    ]);

    let changed = 0;
    if (!profileRes.error && profileRes.data) {
      const p = profileRes.data;
      const localUser = db.users.find((u) => u.id === userId);
      if (localUser) {
        const nextAvatar = p.avatar_url || undefined;
        if (localUser.avatarUrl !== nextAvatar) {
          localUser.avatarUrl = nextAvatar;
          changed += 1;
        }
        if (p.full_name && localUser.fullName !== p.full_name) {
          localUser.fullName = p.full_name;
          changed += 1;
        }
        if (p.phone !== undefined && localUser.phone !== (p.phone || '')) {
          localUser.phone = p.phone || '';
          changed += 1;
        }
        const nextState = p.state || undefined;
        const nextLga = p.lga || undefined;
        const nextCity = p.city || undefined;
        const nextLocation = p.location || [p.city, p.lga, p.state].filter(Boolean).join(', ');
        if (localUser.state !== nextState) { localUser.state = nextState; changed += 1; }
        if (localUser.lga !== nextLga) { localUser.lga = nextLga; changed += 1; }
        if (localUser.city !== nextCity) { localUser.city = nextCity; changed += 1; }
        if (localUser.location !== nextLocation) { localUser.location = nextLocation; changed += 1; }
      }
    }
    if (appsRes.data) {
      changed += mergeById(
        db.tutorApplications,
        appsRes.data.map((a) => ({
          id: a.id,
          userId: a.user_id,
          fullName: a.full_name,
          avatarUrl: a.avatar_url || undefined,
          phone: a.phone,
          whatsappNumber: a.whatsapp_number,
          state: a.state || undefined,
          lga: a.lga || undefined,
          city: a.city || undefined,
          location: a.location || [a.city, a.lga, a.state].filter(Boolean).join(', '),
          educationLevel: a.education_level || undefined,
          examTypes: a.exam_types || [],
          academicStatus: a.academic_status || undefined,
          portfolioUrl: a.portfolio_url || undefined,
          bio: a.bio,
          experience: a.experience || '',
          expertise: a.subjects || [],
          teachingMode: a.teaching_mode,
          status: a.status,
          adminNote: a.admin_note || undefined,
          submittedAt: a.submitted_at,
          reviewedAt: a.reviewed_at || undefined,
          reviewedBy: a.reviewed_by || undefined,
        })),
        { updateIfNewer: true }
      );
    }
    if (tutorProfilesRes.data) {
      changed += mergeById(
        db.tutorProfiles,
        tutorProfilesRes.data.map((p) => ({
          id: p.id,
          userId: p.user_id,
          fullName: p.full_name,
          avatarUrl: p.avatar_url || undefined,
          phone: p.phone,
          whatsappNumber: p.whatsapp_number,
          state: p.state || undefined,
          lga: p.lga || undefined,
          city: p.city || undefined,
          location: p.location || [p.city, p.lga, p.state].filter(Boolean).join(', '),
          educationLevels: p.education_levels || [],
          examTypes: p.exam_types || [],
          expertise: p.expertise || [],
          academicStatus: p.academic_status || undefined,
          portfolioUrl: p.portfolio_url || undefined,
          bio: p.bio,
          experience: p.experience || '',
          teachingMode: p.teaching_mode,
          status: p.status,
          organizationName: p.organization_name || undefined,
          logoUrl: p.logo_url || undefined,
          signatureUrl: p.signature_url || undefined,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        })),
        { updateIfNewer: true }
      );
    }
    if (subsRes.data) {
      changed += mergeById(
        db.subscriptions,
        subsRes.data.map((s) => ({
          id: s.id,
          tutorUserId: s.tutor_user_id,
          tutorProfileId: s.tutor_profile_id,
          planId: s.plan_id,
          planName: s.plan_name || '',
          billingCycle: s.billing_cycle || 'monthly',
          priceNgn: s.price_ngn,
          maxTutorials: typeof s.max_tutorials === 'number' && s.max_tutorials >= 1 ? s.max_tutorials : (s.plan_id === 'plan_pro' ? 10 : 5),
          status: s.status,
          startedAt: s.started_at,
          expiresAt: s.expires_at,
          lastPaymentRef: s.last_payment_ref || undefined,
          source: s.source,
          remindersSent: s.reminders_sent || [],
          createdAt: s.created_at,
          updatedAt: s.updated_at,
        })),
        { updateIfNewer: true }
      );
    }
    return changed > 0;
  } catch {
    return false;
  }
}

/**
 * Fetches a single payment record by reference from Supabase so webhooks and
 * verify callbacks work seamlessly across stateless Vercel serverless instances.
 */
export async function refreshPaymentByReferenceFromSupabase(
  db: DatabaseSchema,
  reference: string
): Promise<boolean> {
  if (!reference) return false;
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return false;

  try {
    const { data } = await adminClient
      .from('payments')
      .select('*')
      .eq('reference', reference)
      .limit(1);
    if (!data || data.length === 0) return false;

    const p = data[0];
    const mapped = {
      id: p.id,
      reference: p.reference,
      tutorUserId: p.tutor_user_id,
      planId: p.plan_id,
      planName: p.plan_name || '',
      amountNgn: p.amount_ngn,
      currency: 'NGN' as const,
      gateway: p.gateway,
      status: p.status,
      authorizationUrl: p.authorization_url || undefined,
      paidAt: p.paid_at || undefined,
      verifiedAt: p.verified_at || undefined,
      createdAt: p.created_at,
    };

    const existingIdx = db.payments.findIndex((item) => item.id === mapped.id || item.reference === mapped.reference);
    if (existingIdx === -1) {
      db.payments.unshift(mapped);
    } else if (mapped.status === 'verified' || db.payments[existingIdx].status !== 'verified') {
      db.payments[existingIdx] = { ...db.payments[existingIdx], ...mapped };
    }

    // Also pull the owning tutor's profile and active subscriptions so activation is fully up-to-date
    await refreshUserTutorStateFromSupabase(db, mapped.tutorUserId);
    return true;
  } catch {
    return false;
  }
}

/**
 * Refreshes subscription plans straight from Supabase so Admin edits immediately
 * reflect on Tutor Billing dashboards, /api/meta, and Paystack checkout across all instances.
 */
export async function refreshSubscriptionPlansFromSupabase(db: DatabaseSchema): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return false;

  try {
    const { data, error } = await adminClient
      .from('subscription_plans')
      .select('*')
      .order('created_at', { ascending: true });
    if (error || !data || data.length === 0) return false;

    const remotePlans: SubscriptionPlan[] = data.map((p) => ({
      id: p.id,
      name: p.name,
      billingCycle: p.billing_cycle,
      priceNgn: Number(p.price_ngn) || 0,
      durationDays: Math.max(1, Number(p.duration_days) || 30),
      maxTutorials:
        typeof p.max_tutorials === 'number' && p.max_tutorials >= 1
          ? p.max_tutorials
          : p.id === 'plan_pro'
            ? 10
            : p.id === 'plan_free'
              ? 3
              : 5,
      features: Array.isArray(p.features) ? p.features : [],
      isActive: Boolean(p.is_active),
      isRecommended: Boolean(p.is_recommended),
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));

    const byId = new Map<string, number>();
    for (let i = 0; i < db.subscriptionPlans.length; i += 1) {
      byId.set(db.subscriptionPlans[i].id, i);
    }
    let changed = false;
    for (const remote of remotePlans) {
      const idx = byId.get(remote.id);
      if (idx === undefined) {
        db.subscriptionPlans.push(remote);
        byId.set(remote.id, db.subscriptionPlans.length - 1);
        changed = true;
      } else {
        const local = db.subscriptionPlans[idx];
        const remoteTs = getRecordTimestamp(remote);
        const localTs = getRecordTimestamp(local);
        if (remoteTs >= localTs) {
          db.subscriptionPlans[idx] = remote;
          changed = true;
        }
      }
    }
    return changed;
  } catch {
    return false;
  }
}

/**
 * Persists a single subscription plan change straight to Supabase PostgreSQL
 * before returning success to the admin dashboard.
 */
export async function upsertSubscriptionPlanToSupabase(
  plan: SubscriptionPlan,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return { ok: true, skipped: true };

  const row = toPlanRow(plan);
  try {
    const { error } = await client.from('subscription_plans').upsert(row, { onConflict: 'id' });
    if (!error) return { ok: true };

    if (error.code === 'PGRST204' || /max_tutorials/i.test(error.message || '')) {
      const { max_tutorials: _ignored, ...stripped } = row;
      const retry = await client.from('subscription_plans').upsert(stripped, { onConflict: 'id' });
      if (!retry.error) return { ok: true };
      return { ok: false, error: retry.error.message };
    }
    return { ok: false, error: error.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save plan to database.' };
  }
}

/**
 * Persists a single payment record immediately to Supabase so cross-instance
 * polling and webhooks on Vercel always find the pending transfer reference.
 */
export async function upsertPaymentToSupabase(
  payment: PaymentRecord,
  accessToken?: string
): Promise<boolean> {
  const { client } = getWriteClient(accessToken);
  if (!client) return false;
  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return false;

  try {
    const { error } = await client
      .from('payments')
      .upsert(toPaymentRow(payment), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

function mapRemoteTutorialRow(t: Record<string, any>): Tutorial {
  return {
    id: String(t.id),
    tutorProfileId: String(t.tutor_profile_id),
    tutorUserId: String(t.tutor_user_id),
    title: String(t.title || ''),
    category: String(t.category || ''),
    educationLevel: t.education_level || undefined,
    examTypes: Array.isArray(t.exam_types) ? t.exam_types : [],
    subject: t.subject || undefined,
    shortDescription: String(t.short_description || ''),
    detailedDescription: String(t.detailed_description || ''),
    skillsCovered: Array.isArray(t.skills_covered) ? t.skills_covered : [],
    keywords: Array.isArray(t.keywords) ? t.keywords : [],
    teachingMode: t.teaching_mode,
    state: t.state || undefined,
    lga: t.lga || undefined,
    city: t.city || undefined,
    location: t.location || [t.city, t.lga, t.state].filter(Boolean).join(', '),
    status: t.status,
    adminFlagNote: t.admin_flag_note || undefined,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  };
}

/**
 * Pulls latest tutorials (and linked approved tutor profiles + active subscriptions)
 * from Supabase PostgreSQL so AI Studio and every Vercel serverless instance always
 * stay in sync on both public listings and tutor dashboards.
 */
export async function refreshTutorialsFromSupabase(db: DatabaseSchema): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return false;

  try {
    const [tutRes, tpRes, subRes] = await Promise.all([
      adminClient.from('tutorials').select('*'),
      adminClient.from('tutor_profiles').select('*'),
      adminClient.from('subscriptions').select('*'),
    ]);

    let changed = false;

    if (!tpRes.error && tpRes.data) {
      const merged = mergeById(
        db.tutorProfiles,
        tpRes.data.map((p) => ({
          id: p.id,
          userId: p.user_id,
          fullName: p.full_name,
          avatarUrl: p.avatar_url || undefined,
          phone: p.phone,
          whatsappNumber: p.whatsapp_number,
          state: p.state || undefined,
          lga: p.lga || undefined,
          city: p.city || undefined,
          location: p.location || [p.city, p.lga, p.state].filter(Boolean).join(', '),
          educationLevels: p.education_levels || [],
          examTypes: p.exam_types || [],
          expertise: p.expertise || [],
          academicStatus: p.academic_status || undefined,
          portfolioUrl: p.portfolio_url || undefined,
          bio: p.bio,
          experience: p.experience || '',
          teachingMode: p.teaching_mode,
          status: p.status,
          organizationName: p.organization_name || undefined,
          logoUrl: p.logo_url || undefined,
          signatureUrl: p.signature_url || undefined,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        })),
        { updateIfNewer: true }
      );
      if (merged > 0) changed = true;
    }

    if (!subRes.error && subRes.data) {
      const merged = mergeById(
        db.subscriptions,
        subRes.data.map((s) => ({
          id: s.id,
          tutorUserId: s.tutor_user_id,
          tutorProfileId: s.tutor_profile_id,
          planId: s.plan_id,
          planName: s.plan_name || '',
          billingCycle: s.billing_cycle || 'monthly',
          priceNgn: s.price_ngn,
          maxTutorials: typeof s.max_tutorials === 'number' && s.max_tutorials >= 1 ? s.max_tutorials : undefined,
          status: s.status,
          startedAt: s.started_at,
          expiresAt: s.expires_at,
          lastPaymentRef: s.last_payment_ref || undefined,
          source: s.source,
          remindersSent: s.reminders_sent || [],
          createdAt: s.created_at,
          updatedAt: s.updated_at,
        })),
        { updateIfNewer: true }
      );
      if (merged > 0) changed = true;
    }

    if (!tutRes.error && tutRes.data) {
      const remoteTutorials = tutRes.data.map(mapRemoteTutorialRow);
      const remoteIds = new Set(remoteTutorials.map((t) => t.id));
      const merged = mergeById(db.tutorials, remoteTutorials, { updateIfNewer: true });
      if (merged > 0) changed = true;

      // Remove stale tutorials deleted from another instance (spare brand-new writes < 30s old)
      const nowMs = Date.now();
      const beforeLen = db.tutorials.length;
      db.tutorials = db.tutorials.filter((t) => {
        if (remoteIds.has(t.id)) return true;
        const createdMs = Date.parse(t.updatedAt || t.createdAt || '');
        if (!Number.isNaN(createdMs) && nowMs - createdMs < 30_000) return true;
        return false;
      });
      if (db.tutorials.length !== beforeLen) changed = true;
    }

    return changed;
  } catch {
    return false;
  }
}

/**
 * Persists a single tutorial immediately to Supabase PostgreSQL before responding
 * to the client so saves never get dropped on Vercel serverless termination.
 */
export async function upsertTutorialToSupabase(
  tutorial: Tutorial,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return { ok: true, skipped: true };

  try {
    const { error } = await client
      .from('tutorials')
      .upsert(toTutorialRow(tutorial), { onConflict: 'id' });
    if (!error) return { ok: true };
    return { ok: false, error: error.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save tutorial to database.' };
  }
}

/**
 * Persists a newly created custom category straight to Supabase PostgreSQL.
 */
export async function upsertCategoryToSupabase(
  category: Category,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return { ok: true, skipped: true };

  try {
    const { error } = await client
      .from('categories')
      .upsert(toCategoryRow(category), { onConflict: 'id' });
    if (!error) return { ok: true };
    return { ok: false, error: error.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save category to database.' };
  }
}

/**
 * Persists an account profile straight to Supabase PostgreSQL before responding
 * so profile and avatar updates are never dropped on Vercel serverless termination.
 */
export async function upsertProfileToSupabase(
  user: UserEntity,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!isUuid(user.id)) return { ok: true, skipped: true };
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return { ok: true, skipped: true };

  try {
    const { error } = await client
      .from('profiles')
      .upsert(toProfileRow(user), { onConflict: 'id' });
    if (!error) return { ok: true };
    return { ok: false, error: error.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save account profile to database.' };
  }
}

/**
 * Persists a tutor profile straight to Supabase PostgreSQL before responding
 * so tutor profile, location, and certificate branding edits survive across Vercel instances.
 */
export async function upsertTutorProfileToSupabase(
  profile: TutorProfile,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!isUuid(profile.userId)) return { ok: true, skipped: true };
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  const status = await checkSupabaseSchemaReady();
  if (!status.tablesReady) return { ok: true, skipped: true };

  try {
    const { error } = await client
      .from('tutor_profiles')
      .upsert(toTutorProfileRow(profile), { onConflict: 'id' });
    if (!error) return { ok: true };
    return { ok: false, error: error.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save tutor profile to database.' };
  }
}

/**
 * Loads all tutor dashboard data for a single signed-in tutor in one parallel Supabase batch
 * so the dashboard displays immediately after login without spinning up 6 separate cold requests.
 */
export async function refreshTutorBootstrapDataFromSupabase(
  db: DatabaseSchema,
  userId: string
): Promise<boolean> {
  if (!userId) return false;
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;

  try {
    const [
      appsRes,
      tutorProfilesRes,
      subsRes,
      tutRes,
      payRes,
      plansRes,
      connsRes,
      recsRes,
      examsRes,
      resultsRes,
      certsRes,
    ] = await Promise.all([
      adminClient.from('tutor_applications').select('*').eq('user_id', userId),
      adminClient.from('tutor_profiles').select('*').eq('user_id', userId),
      adminClient.from('subscriptions').select('*').eq('tutor_user_id', userId),
      adminClient.from('tutorials').select('*').eq('tutor_user_id', userId),
      adminClient.from('payments').select('*').eq('tutor_user_id', userId),
      adminClient.from('subscription_plans').select('*'),
      adminClient.from('tutor_learner_connections').select('*').eq('tutor_user_id', userId),
      adminClient.from('learning_records').select('*').eq('tutor_user_id', userId),
      adminClient.from('examinations').select('*').eq('tutor_user_id', userId),
      adminClient.from('examination_results').select('*').eq('tutor_user_id', userId),
      adminClient.from('certificates').select('*').eq('tutor_user_id', userId),
    ]);

    if (appsRes.data) {
      mergeById(
        db.tutorApplications,
        appsRes.data.map((a) => ({
          id: a.id,
          userId: a.user_id,
          fullName: a.full_name,
          avatarUrl: a.avatar_url || undefined,
          phone: a.phone,
          whatsappNumber: a.whatsapp_number,
          state: a.state || undefined,
          lga: a.lga || undefined,
          city: a.city || undefined,
          location: a.location || [a.city, a.lga, a.state].filter(Boolean).join(', '),
          educationLevel: a.education_level || undefined,
          examTypes: a.exam_types || [],
          academicStatus: a.academic_status || undefined,
          portfolioUrl: a.portfolio_url || undefined,
          bio: a.bio,
          experience: a.experience || '',
          expertise: a.subjects || [],
          teachingMode: a.teaching_mode,
          status: a.status,
          adminNote: a.admin_note || undefined,
          submittedAt: a.submitted_at,
          reviewedAt: a.reviewed_at || undefined,
          reviewedBy: a.reviewed_by || undefined,
        })),
        { updateIfNewer: true }
      );
    }

    if (tutorProfilesRes.data) {
      mergeById(
        db.tutorProfiles,
        tutorProfilesRes.data.map((p) => ({
          id: p.id,
          userId: p.user_id,
          fullName: p.full_name,
          avatarUrl: p.avatar_url || undefined,
          phone: p.phone,
          whatsappNumber: p.whatsapp_number,
          state: p.state || undefined,
          lga: p.lga || undefined,
          city: p.city || undefined,
          location: p.location || [p.city, p.lga, p.state].filter(Boolean).join(', '),
          educationLevels: p.education_levels || [],
          examTypes: p.exam_types || [],
          expertise: p.expertise || [],
          academicStatus: p.academic_status || undefined,
          portfolioUrl: p.portfolio_url || undefined,
          bio: p.bio,
          experience: p.experience || '',
          teachingMode: p.teaching_mode,
          status: p.status,
          organizationName: p.organization_name || undefined,
          logoUrl: p.logo_url || undefined,
          signatureUrl: p.signature_url || undefined,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        })),
        { updateIfNewer: true }
      );
    }

    if (subsRes.data) {
      mergeById(
        db.subscriptions,
        subsRes.data.map((s) => ({
          id: s.id,
          tutorUserId: s.tutor_user_id,
          tutorProfileId: s.tutor_profile_id,
          planId: s.plan_id,
          planName: s.plan_name || '',
          billingCycle: s.billing_cycle || 'monthly',
          priceNgn: s.price_ngn,
          maxTutorials: typeof s.max_tutorials === 'number' && s.max_tutorials >= 1 ? s.max_tutorials : undefined,
          status: s.status,
          startedAt: s.started_at,
          expiresAt: s.expires_at,
          lastPaymentRef: s.last_payment_ref || undefined,
          source: s.source,
          remindersSent: s.reminders_sent || [],
          createdAt: s.created_at,
          updatedAt: s.updated_at,
        })),
        { updateIfNewer: true }
      );
    }

    if (!tutRes.error && tutRes.data) {
      const remoteTuts = tutRes.data.map(mapRemoteTutorialRow);
      const remoteIds = new Set(remoteTuts.map((t) => t.id));
      mergeById(db.tutorials, remoteTuts, { updateIfNewer: true });
      const nowMs = Date.now();
      db.tutorials = db.tutorials.filter((t) => {
        if (t.tutorUserId !== userId) return true;
        if (remoteIds.has(t.id)) return true;
        const createdMs = Date.parse(t.updatedAt || t.createdAt || '');
        return !Number.isNaN(createdMs) && nowMs - createdMs < 30_000;
      });
    }

    if (payRes.data) {
      mergeById(
        db.payments,
        payRes.data.map((p) => ({
          id: p.id,
          reference: p.reference,
          tutorUserId: p.tutor_user_id,
          planId: p.plan_id,
          planName: p.plan_name || '',
          amountNgn: p.amount_ngn,
          currency: 'NGN' as const,
          gateway: p.gateway,
          status: p.status,
          authorizationUrl: p.authorization_url || undefined,
          paidAt: p.paid_at || undefined,
          verifiedAt: p.verified_at || undefined,
          createdAt: p.created_at,
        })),
        { updateIfNewer: true }
      );
    }

    if (!plansRes.error && plansRes.data && plansRes.data.length > 0) {
      mergeById(
        db.subscriptionPlans,
        plansRes.data.map((p) => ({
          id: p.id,
          name: p.name,
          slug: p.slug,
          billingCycle: p.billing_cycle,
          durationDays: p.duration_days,
          priceNgn: p.price_ngn,
          maxTutorials: typeof p.max_tutorials === 'number' && p.max_tutorials >= 1 ? p.max_tutorials : (p.id === 'plan_pro' ? 10 : p.id === 'plan_free' ? 3 : 5),
          description: p.description || '',
          features: Array.isArray(p.features) ? p.features : [],
          isActive: Boolean(p.is_active),
          isRecommended: Boolean(p.is_recommended),
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        })),
        { updateIfNewer: true }
      );
    }

    if (connsRes.data) {
      mergeConnections(
        db.tutorLearnerConnections,
        connsRes.data.map((c) => ({
          id: c.id,
          tutorUserId: c.tutor_user_id,
          tutorProfileId: c.tutor_profile_id,
          tutorName: c.tutor_name || '',
          learnerUserId: c.learner_user_id,
          learnerName: c.learner_name || '',
          learnerEmail: c.learner_email || '',
          tutorialId: c.tutorial_id || undefined,
          tutorialTitle: c.tutorial_title || undefined,
          initiatedBy: c.initiated_by === 'learner' ? 'learner' : 'tutor',
          learnerMessage: c.learner_message || undefined,
          status: c.status,
          invitedAt: c.invited_at,
          respondedAt: c.responded_at || undefined,
        }))
      );
    }

    if (recsRes.data) {
      mergeLearningRecords(
        db.learningRecords,
        recsRes.data.map((r) => ({
          id: r.id,
          connectionId: r.connection_id,
          tutorUserId: r.tutor_user_id,
          tutorProfileId: r.tutor_profile_id || '',
          tutorName: r.tutor_name || '',
          learnerUserId: r.learner_user_id,
          learnerName: r.learner_name || '',
          tutorialId: r.tutorial_id || 'general',
          tutorialTitle: r.tutorial_title || '',
          status: r.status,
          completedAt: r.completed_at || undefined,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }))
      );
    }

    if (examsRes.data) {
      mergeById(
        db.examinations,
        examsRes.data.map((e) => ({
          id: e.id,
          tutorUserId: e.tutor_user_id,
          tutorProfileId: e.tutor_profile_id || '',
          tutorName: e.tutor_name || '',
          tutorialId: e.tutorial_id || 'general',
          tutorialTitle: e.tutorial_title || '',
          learningRecordId: e.learning_record_id,
          learnerUserId: e.learner_user_id,
          learnerName: e.learner_name || '',
          title: e.title,
          description: e.description || '',
          passMarkPercent: e.pass_mark_percent,
          durationMinutes: e.duration_minutes || undefined,
          maxAttempts: e.max_attempts,
          certificateEnabled: Boolean(e.certificate_enabled),
          questionCount: e.question_count || 0,
          totalMarks: e.total_marks || 0,
          createdAt: e.created_at,
          updatedAt: e.updated_at,
        }))
      );
    }

    if (resultsRes.data) {
      mergeById(
        db.examinationResults,
        resultsRes.data.map((r) => ({
          id: r.id,
          examinationId: r.examination_id,
          examinationTitle: r.examination_title || '',
          attemptId: r.attempt_id,
          learnerUserId: r.learner_user_id,
          learnerName: r.learner_name || '',
          tutorUserId: r.tutor_user_id,
          score: r.score,
          maxScore: r.max_score,
          percentage: r.percentage,
          passed: Boolean(r.passed),
          attemptNumber: r.attempt_number,
          gradedAt: r.graded_at,
        }))
      );
    }

    if (certsRes.data) {
      mergeById(
        db.certificates,
        certsRes.data.map((c) => ({
          id: c.id,
          certificateNumber: c.certificate_number,
          type: c.type,
          status: c.status,
          tutorUserId: c.tutor_user_id,
          tutorProfileId: c.tutor_profile_id,
          tutorName: c.tutor_name || '',
          organizationName: c.organization_name || undefined,
          tutorLogoUrl: c.tutor_logo_url || undefined,
          tutorSignatureUrl: c.tutor_signature_url || undefined,
          learnerUserId: c.learner_user_id,
          learnerName: c.learner_name || '',
          tutorialId: c.tutorial_id || undefined,
          tutorialTitle: c.tutorial_title,
          certificateTitle: c.certificate_title,
          description: c.description || undefined,
          template: (c.template || 'classic_blue') as Certificate['template'],
          examinationId: c.examination_id || undefined,
          examinationResultId: c.examination_result_id || undefined,
          issuedAt: c.issued_at,
          revokedAt: c.revoked_at || undefined,
          revokeReason: c.revoke_reason || undefined,
        }))
      );
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Fetches the most recent valid issued certificates from Supabase PostgreSQL
 * so the home page certificate carousel always reflects live newly issued certificates
 * across local and Vercel serverless deployments.
 */
export async function refreshPublicCertificatesFromSupabase(
  db: DatabaseSchema,
  limit = 50
): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;
  try {
    const safeLimit = Math.max(1, Math.min(100, limit));
    const { data, error } = await adminClient
      .from('certificates')
      .select('*')
      .eq('status', 'valid')
      .order('issued_at', { ascending: false })
      .limit(safeLimit);

    if (error || !data) return false;

    const remoteCerts: Certificate[] = data.map((c) => ({
      id: c.id,
      certificateNumber: c.certificate_number,
      type: c.type,
      status: c.status,
      tutorUserId: c.tutor_user_id,
      tutorProfileId: c.tutor_profile_id,
      tutorName: c.tutor_name || '',
      organizationName: c.organization_name || undefined,
      tutorLogoUrl: c.tutor_logo_url || undefined,
      tutorSignatureUrl: c.tutor_signature_url || undefined,
      learnerUserId: c.learner_user_id,
      learnerName: c.learner_name || '',
      tutorialId: c.tutorial_id || undefined,
      tutorialTitle: c.tutorial_title,
      certificateTitle: c.certificate_title,
      description: c.description || undefined,
      template: (c.template || 'classic_blue') as Certificate['template'],
      examinationId: c.examination_id || undefined,
      examinationResultId: c.examination_result_id || undefined,
      issuedAt: c.issued_at,
      revokedAt: c.revoked_at || undefined,
      revokeReason: c.revoke_reason || undefined,
    }));

    mergeById(db.certificates, remoteCerts);
    // Keep statuses in sync if a previously cached certificate was revoked elsewhere
    const remoteStatusById = new Map(remoteCerts.map((c) => [c.id, c.status]));
    for (const existing of db.certificates) {
      const remoteStatus = remoteStatusById.get(existing.id);
      if (remoteStatus && existing.status !== remoteStatus) {
        existing.status = remoteStatus;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Fetches a user's latest notifications directly from Supabase PostgreSQL.
 * Preserves read state monotonically so a notification marked read never flips back to unread.
 */
export async function refreshUserNotificationsFromSupabase(
  db: DatabaseSchema,
  userId: string
): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient || !userId) return false;
  try {
    const { data, error } = await adminClient
      .from('notifications')
      .select('id, user_id, type, title, message, is_read, action_route, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error || !data) return false;

    const localById = new Map(db.notifications.map((item) => [item.id, item]));
    for (const n of data) {
      const mapped: NotificationItem = {
        id: n.id,
        userId: n.user_id,
        type: n.type,
        title: n.title,
        message: n.message,
        isRead: Boolean(n.is_read),
        actionRoute: n.action_route || undefined,
        createdAt: n.created_at,
      };
      const existing = localById.get(mapped.id);
      if (!existing) {
        db.notifications.push(mapped);
        localById.set(mapped.id, mapped);
      } else if (mapped.isRead && !existing.isRead) {
        existing.isRead = true;
      }
    }
    db.notifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return true;
  } catch {
    return false;
  }
}

/**
 * Immediately marks a single notification as read in Supabase PostgreSQL
 * so serverless cold starts and cross-device refreshes keep it read permanently.
 */
export async function markNotificationReadInSupabase(
  notificationId: string,
  userId: string
): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient || !notificationId || !userId) return false;
  try {
    const { error } = await adminClient
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Immediately marks all unread notifications for a user as read in Supabase PostgreSQL.
 */
export async function markAllNotificationsReadInSupabase(userId: string): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient || !userId) return false;
  try {
    const { error } = await adminClient
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);
    return !error;
  } catch {
    return false;
  }
}

function applySettingsRowsToDb(db: DatabaseSchema, rows: Record<string, any>[]): void {
  const globalRow = rows.find((r) => r.id === 'global');
  const contactRow = rows.find((r) => r.id === 'contact_info');

  const globalHasContactCols = Boolean(
    globalRow &&
      (Object.prototype.hasOwnProperty.call(globalRow, 'support_whatsapp') ||
        Object.prototype.hasOwnProperty.call(globalRow, 'support_telegram') ||
        Object.prototype.hasOwnProperty.call(globalRow, 'support_phone') ||
        Object.prototype.hasOwnProperty.call(globalRow, 'support_hours'))
  );

  if (globalRow) {
    if (globalRow.platform_name) db.settings.platformName = globalRow.platform_name;
    if (globalRow.slogan) db.settings.slogan = globalRow.slogan;
    if (globalRow.primary_color) db.settings.primaryColor = globalRow.primary_color;
    if (globalRow.deep_color) db.settings.deepColor = globalRow.deep_color;
    if (globalRow.light_color) db.settings.lightColor = globalRow.light_color;
    if (globalRow.ice_color) db.settings.iceColor = globalRow.ice_color;
    if (globalRow.support_email) db.settings.supportEmail = globalRow.support_email;
    if (globalRow.allow_reapply_after_rejection !== undefined) {
      db.settings.allowReapplyAfterRejection = Boolean(globalRow.allow_reapply_after_rejection);
    }
    if (typeof globalRow.support_whatsapp === 'string') db.settings.supportWhatsapp = globalRow.support_whatsapp;
    if (typeof globalRow.support_telegram === 'string') db.settings.supportTelegram = globalRow.support_telegram;
    if (typeof globalRow.support_phone === 'string') db.settings.supportPhone = globalRow.support_phone;
    if (typeof globalRow.support_hours === 'string') db.settings.supportHours = globalRow.support_hours;
  }

  if (contactRow && typeof contactRow.slogan === 'string') {
    const globalTs = globalRow?.updated_at ? Date.parse(String(globalRow.updated_at)) : 0;
    const contactTs = contactRow.updated_at ? Date.parse(String(contactRow.updated_at)) : 0;
    const shouldApplyContactRow = !globalHasContactCols || !globalTs || contactTs >= globalTs;

    if (shouldApplyContactRow) {
      try {
        const parsed = JSON.parse(contactRow.slogan) as Record<string, unknown>;
        if (typeof parsed.supportEmail === 'string' && parsed.supportEmail.trim()) {
          db.settings.supportEmail = parsed.supportEmail.trim();
        }
        if (typeof parsed.supportWhatsapp === 'string') db.settings.supportWhatsapp = parsed.supportWhatsapp;
        if (typeof parsed.supportTelegram === 'string') db.settings.supportTelegram = parsed.supportTelegram;
        if (typeof parsed.supportPhone === 'string') db.settings.supportPhone = parsed.supportPhone;
        if (typeof parsed.supportHours === 'string') db.settings.supportHours = parsed.supportHours;
      } catch {
        // Ignore malformed JSON
      }
    }
  }
}

/**
 * Fetches live platform & contact settings from Supabase PostgreSQL so Admin changes
 * reflect immediately on the Contact page and /api/meta across all instances.
 */
export async function refreshPlatformSettingsFromSupabase(db: DatabaseSchema): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;
  try {
    const { data, error } = await adminClient
      .from('platform_settings')
      .select('*')
      .in('id', ['global', 'contact_info']);
    if (error || !data || data.length === 0) return false;
    applySettingsRowsToDb(db, data as Record<string, any>[]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Persists platform settings & Contact page details immediately to Supabase PostgreSQL
 * and verifies the saved contact_info record by reading it back.
 */
export async function upsertSettingsToSupabase(
  settings: DatabaseSchema['settings'],
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean; savedContactRow?: boolean; savedGlobalColumns?: boolean }> {
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  try {
    let savedGlobalColumns = true;
    const fullRow = toSettingsRow(settings);
    let { error } = await client.from('platform_settings').upsert(fullRow, { onConflict: 'id' });
    if (error && (error.code === 'PGRST204' || error.code === '42703' || /support_(whatsapp|telegram|phone|hours)/i.test(error.message || ''))) {
      savedGlobalColumns = false;
      const baseRetry = await client.from('platform_settings').upsert(toSettingsBaseRow(settings), { onConflict: 'id' });
      error = baseRetry.error;
    }
    if (error) {
      return { ok: false, error: error.message };
    }

    const contactPayload = toContactInfoSettingsRow(settings);
    const { data: savedContact, error: contactErr } = await client
      .from('platform_settings')
      .upsert(contactPayload, { onConflict: 'id' })
      .select('id, slogan, updated_at')
      .maybeSingle();
    if (contactErr) {
      return { ok: false, error: contactErr.message };
    }

    if (!savedContact || savedContact.id !== 'contact_info') {
      return {
        ok: false,
        error: 'Contact settings row could not be confirmed in database. Please verify platform_settings policies.',
      };
    }

    return { ok: true, savedContactRow: true, savedGlobalColumns };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save settings to database.' };
  }
}

/**
 * Immediately persists a tutor application decision (approved/rejected/suspended) to Supabase.
 */
export async function upsertTutorApplicationToSupabase(
  application: TutorApplication,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!isUuid(application.userId)) return { ok: true, skipped: true };
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  try {
    const { error } = await client
      .from('tutor_applications')
      .upsert(toTutorApplicationRow(application), { onConflict: 'id' });
    if (!error) return { ok: true };
    return { ok: false, error: error.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save application to database.' };
  }
}

/**
 * Immediately persists a subscription status/expiry update to Supabase PostgreSQL.
 */
export async function upsertSubscriptionToSupabase(
  sub: SubscriptionRecord,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!isUuid(sub.tutorUserId)) return { ok: true, skipped: true };
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  try {
    let { error } = await client
      .from('subscriptions')
      .upsert(toSubscriptionRow(sub), { onConflict: 'id' });
    if (error && (error.code === 'PGRST204' || /max_tutorials/i.test(error.message || ''))) {
      const { max_tutorials: _ignored, ...rest } = toSubscriptionRow(sub);
      const retry = await client.from('subscriptions').upsert(rest, { onConflict: 'id' });
      error = retry.error;
    }
    if (!error) return { ok: true };
    return { ok: false, error: error.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save subscription to database.' };
  }
}

/**
 * Immediately inserts a newly created notification to Supabase PostgreSQL.
 */
export async function insertNotificationToSupabase(
  notification: NotificationItem,
  accessToken?: string
): Promise<{ ok: boolean; skipped?: boolean }> {
  if (!isUuid(notification.userId)) return { ok: true, skipped: true };
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  try {
    const { error } = await client
      .from('notifications')
      .upsert(toNotificationRow(notification), { onConflict: 'id', ignoreDuplicates: true });
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

/**
 * Refreshes core admin collections directly from Supabase PostgreSQL so admin lists
 * always show authoritative live statuses (approved, suspended, reactivated, expired).
 */
export async function refreshAdminCoreDataFromSupabase(db: DatabaseSchema): Promise<boolean> {
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;

  try {
    const [profilesRes, appsRes, tutorProfilesRes, subsRes] = await Promise.all([
      adminClient.from('profiles').select('*'),
      adminClient.from('tutor_applications').select('*'),
      adminClient.from('tutor_profiles').select('*'),
      adminClient.from('subscriptions').select('*'),
    ]);

    if (!profilesRes.error && profilesRes.data) {
      const localById = new Map(db.users.map((u) => [u.id, u]));
      for (const u of profilesRes.data) {
        const existing = localById.get(u.id);
        if (!existing) {
          db.users.push({
            id: u.id,
            fullName: u.full_name,
            email: u.email,
            passwordHash: 'supabase-auth',
            role: u.role,
            status: u.status,
            avatarUrl: u.avatar_url || undefined,
            phone: u.phone || undefined,
            state: u.state || undefined,
            lga: u.lga || undefined,
            city: u.city || undefined,
            location: u.location || undefined,
            createdAt: u.created_at,
          });
        } else {
          if (u.role) existing.role = u.role;
          if (u.status) existing.status = u.status;
          if (u.full_name) existing.fullName = u.full_name;
          existing.avatarUrl = u.avatar_url || undefined;
          existing.phone = u.phone || undefined;
          existing.state = u.state || undefined;
          existing.lga = u.lga || undefined;
          existing.city = u.city || undefined;
          existing.location = u.location || undefined;
        }
      }
    }

    if (!appsRes.error && appsRes.data) {
      mergeById(
        db.tutorApplications,
        appsRes.data.map((a) => ({
          id: a.id,
          userId: a.user_id,
          fullName: a.full_name,
          avatarUrl: a.avatar_url || undefined,
          phone: a.phone,
          whatsappNumber: a.whatsapp_number,
          state: a.state || undefined,
          lga: a.lga || undefined,
          city: a.city || undefined,
          location: a.location || [a.city, a.lga, a.state].filter(Boolean).join(', '),
          educationLevel: a.education_level || undefined,
          examTypes: a.exam_types || [],
          academicStatus: a.academic_status || undefined,
          portfolioUrl: a.portfolio_url || undefined,
          bio: a.bio,
          experience: a.experience || '',
          expertise: a.subjects || [],
          teachingMode: a.teaching_mode,
          status: a.status,
          adminNote: a.admin_note || undefined,
          submittedAt: a.submitted_at,
          reviewedAt: a.reviewed_at || undefined,
          reviewedBy: a.reviewed_by || undefined,
        })),
        { updateIfNewer: true }
      );
    }

    if (!tutorProfilesRes.error && tutorProfilesRes.data) {
      mergeById(
        db.tutorProfiles,
        tutorProfilesRes.data.map((p) => ({
          id: p.id,
          userId: p.user_id,
          fullName: p.full_name,
          avatarUrl: p.avatar_url || undefined,
          phone: p.phone,
          whatsappNumber: p.whatsapp_number,
          state: p.state || undefined,
          lga: p.lga || undefined,
          city: p.city || undefined,
          location: p.location || [p.city, p.lga, p.state].filter(Boolean).join(', '),
          educationLevels: p.education_levels || [],
          examTypes: p.exam_types || [],
          expertise: p.expertise || [],
          academicStatus: p.academic_status || undefined,
          portfolioUrl: p.portfolio_url || undefined,
          bio: p.bio,
          experience: p.experience || '',
          teachingMode: p.teaching_mode,
          status: p.status,
          organizationName: p.organization_name || undefined,
          logoUrl: p.logo_url || undefined,
          signatureUrl: p.signature_url || undefined,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        })),
        { updateIfNewer: true }
      );
    }

    if (!subsRes.error && subsRes.data) {
      mergeById(
        db.subscriptions,
        subsRes.data.map((s) => ({
          id: s.id,
          tutorUserId: s.tutor_user_id,
          tutorProfileId: s.tutor_profile_id,
          planId: s.plan_id,
          planName: s.plan_name || '',
          billingCycle: s.billing_cycle || undefined,
          priceNgn: Number(s.price_ngn) || 0,
          maxTutorials: Number(s.max_tutorials) || (s.plan_id === 'plan_pro' ? 10 : s.plan_id === 'plan_free' ? 3 : 5),
          status: s.status,
          startedAt: s.started_at,
          expiresAt: s.expires_at,
          lastPaymentRef: s.last_payment_ref || undefined,
          source: s.source,
          remindersSent: s.reminders_sent || [],
          createdAt: s.created_at,
          updatedAt: s.updated_at,
        })),
        { updateIfNewer: true }
      );
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Immediately persists a learning record (e.g. Done Tutoring completion) to Supabase PostgreSQL
 * with read-back verification so the completed status cannot revert on reload or serverless calls.
 */
export async function upsertLearningRecordToSupabase(
  record: LearningRecord,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!isUuid(record.tutorUserId) || !isUuid(record.learnerUserId)) {
    return { ok: true, skipped: true };
  }
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  try {
    const row = toLearningRecordRow(record);
    let { data, error } = await client
      .from('learning_records')
      .upsert(row, { onConflict: 'id' })
      .select('id, status, completed_at')
      .maybeSingle();

    if (error && row.tutorial_id && /foreign key|tutorial_id|23503/i.test(error.message || '')) {
      const retry = await client
        .from('learning_records')
        .upsert({ ...row, tutorial_id: null }, { onConflict: 'id' })
        .select('id, status, completed_at')
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return { ok: false, error: error.message };
    }
    if (!data) {
      return { ok: false, error: 'Database did not confirm saving the learning record.' };
    }
    if (record.status === 'completed' && data.status !== 'completed') {
      return { ok: false, error: 'Completed status was not persisted by the database.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save learning record to database.',
    };
  }
}

/**
 * Immediately persists a tutor-learner connection (booking request, invite, accept, or decline)
 * to Supabase PostgreSQL with read-back verification so decisions cannot revert.
 */
export async function upsertConnectionToSupabase(
  connection: TutorLearnerConnection,
  accessToken?: string
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!isUuid(connection.tutorUserId) || !isUuid(connection.learnerUserId)) {
    return { ok: true, skipped: true };
  }
  const { client } = getWriteClient(accessToken);
  if (!client) return { ok: true, skipped: true };

  try {
    const row = toConnectionRow(connection);
    let { data, error } = await client
      .from('tutor_learner_connections')
      .upsert(row, { onConflict: 'id' })
      .select('id, status, responded_at')
      .maybeSingle();

    if (error && row.tutorial_id && /foreign key|tutorial_id|23503/i.test(error.message || '')) {
      const retry = await client
        .from('tutor_learner_connections')
        .upsert({ ...row, tutorial_id: null }, { onConflict: 'id' })
        .select('id, status, responded_at')
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return { ok: false, error: error.message };
    }
    if (!data) {
      return { ok: false, error: 'Database did not confirm saving the booking connection.' };
    }
    if (data.status !== connection.status) {
      return { ok: false, error: 'Connection decision was not persisted by the database.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save connection to database.',
    };
  }
}

/**
 * Refreshes a learner's connections and learning records from Supabase PostgreSQL so accepted/declined
 * requests, completed tutoring, and unlocked examinations reflect immediately across devices.
 */
export async function refreshLearnerLearningRecordsFromSupabase(
  db: DatabaseSchema,
  learnerUserId: string
): Promise<boolean> {
  if (!isUuid(learnerUserId)) return false;
  const adminClient = getServerAdminSupabaseClient();
  if (!adminClient) return false;

  try {
    const [connsRes, recsRes] = await Promise.all([
      adminClient
        .from('tutor_learner_connections')
        .select('*')
        .eq('learner_user_id', learnerUserId),
      adminClient
        .from('learning_records')
        .select('*')
        .eq('learner_user_id', learnerUserId),
    ]);

    if (!connsRes.error && connsRes.data) {
      mergeConnections(
        db.tutorLearnerConnections,
        connsRes.data.map((c) => ({
          id: c.id,
          tutorUserId: c.tutor_user_id,
          tutorProfileId: c.tutor_profile_id,
          tutorName: c.tutor_name || '',
          learnerUserId: c.learner_user_id,
          learnerName: c.learner_name || '',
          learnerEmail: c.learner_email || '',
          tutorialId: c.tutorial_id || undefined,
          tutorialTitle: c.tutorial_title || undefined,
          initiatedBy: c.initiated_by === 'learner' ? 'learner' : 'tutor',
          learnerMessage: c.learner_message || undefined,
          status: c.status,
          invitedAt: c.invited_at,
          respondedAt: c.responded_at || undefined,
        }))
      );
    }

    if (!recsRes.error && recsRes.data) {
      mergeLearningRecords(
        db.learningRecords,
        recsRes.data.map((r) => ({
          id: r.id,
          connectionId: r.connection_id,
          tutorUserId: r.tutor_user_id,
          tutorProfileId: r.tutor_profile_id || '',
          tutorName: r.tutor_name || '',
          learnerUserId: r.learner_user_id,
          learnerName: r.learner_name || '',
          tutorialId: r.tutorial_id || 'general',
          tutorialTitle: r.tutorial_title || '',
          status: r.status,
          completedAt: r.completed_at || undefined,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }))
      );
    }
    return true;
  } catch {
    return false;
  }
}



