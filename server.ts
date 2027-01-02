import 'dotenv/config';
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  addAuditLog,
  addNotification,
  buildTutorialCardView,
  enforceSingleAdminUid,
  ensureEducationalTaxonomyAndLocations,
  ensureStarterAndProPlans,
  getActiveSubscription,
  getDb,
  getPublicVisibleTutorials,
  getTutorTutorialUsage,
  sanitizeLettersOnly,
  containsBlockedContactHint,
  hasAdminConfigured,
  purgeAllMockUserData,
  reactivateEligibleTutorTutorials,
  registerDbSaveListener,
  restoreOrphanedApprovedTutorProfiles,
  runSubscriptionLifecycleSweep,
  saveDb,
  toPublicUser,
  type UserEntity,
} from './server/db';
import {
  ALLOWED_ADMIN_SUPABASE_UID,
  getPublicSupabaseConfig,
  getSupabaseEnvStatus,
  isAllowedAdminUid,
  testSupabaseConnection,
  verifySupabaseAccessToken,
} from './server/supabase';
import {
  checkSupabaseSchemaReady,
  deleteSupabaseRow,
  hydrateFromSupabaseIfAvailable,
  insertNotificationToSupabase,
  markAllNotificationsReadInSupabase,
  markNotificationReadInSupabase,
  refreshAdminCoreDataFromSupabase,
  refreshLearnerLearningRecordsFromSupabase,
  refreshPaymentByReferenceFromSupabase,
  refreshPlatformSettingsFromSupabase,
  refreshPublicCertificatesFromSupabase,
  refreshSubscriptionPlansFromSupabase,
  refreshTutorBootstrapDataFromSupabase,
  refreshTutorialsFromSupabase,
  refreshUserNotificationsFromSupabase,
  refreshUserTutorStateFromSupabase,
  scheduleSupabaseSync,
  syncDatabaseToSupabase,
  upsertCategoryToSupabase,
  upsertConnectionToSupabase,
  upsertLearningRecordToSupabase,
  upsertPaymentToSupabase,
  upsertProfileToSupabase,
  upsertSettingsToSupabase,
  upsertSubscriptionPlanToSupabase,
  upsertSubscriptionToSupabase,
  upsertTutorialToSupabase,
  upsertTutorApplicationToSupabase,
  upsertTutorProfileToSupabase,
} from './server/supabaseStore';
import {
  checkPaymentRateLimit,
  getPaystackStatus,
  initializePaystackBankTransfer,
  initializePaystackTransaction,
  isSandboxPaymentsAllowed,
  resolveSafeCallbackOrigin,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from './server/paystack';
import {
  downloadImageFromSupabaseStorage,
  ensureMediaBucket,
  getSupabaseStorageStatus,
  uploadImageToSupabaseStorage,
} from './server/supabaseStorage';
import {
  UPLOADS_DIR,
  ensureDirectories,
  generateCertificateNumber,
  generateId,
  hashPassword,
  isValidSafeImageUrl,
  safeEmail,
  safeStringList,
  safeText,
  sanitizePhoneDigits,
  saveImageBufferLocally,
  saveValidatedImageBase64,
  signSessionToken,
  timingSafeEqualStrings,
  validateImageBase64,
  verifyPassword,
  verifySessionToken,
} from './server/security';
import type {
  AcademicTutorStatus,
  BillingCycle,
  Category,
  Certificate,
  EducationLevel,
  Examination,
  ExaminationQuestion,
  LocationScope,
  PaymentRecord,
  TeachingMode,
  TutorApplication,
  TutorProfile,
  Tutorial,
} from './src/types';

function isSafeHttpUrl(val: unknown): boolean {
  if (typeof val !== 'string' || !val.trim()) return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatPublicLocation(city?: string, lga?: string, state?: string, fallback?: string): string {
  const parts = [city, lga, state].map((p) => (p || '').trim()).filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return (fallback || '').trim();
}

interface AuthedRequest extends Request {
  user?: UserEntity;
  supabaseAccessToken?: string;
}

const requestAuthStore = new AsyncLocalStorage<{ supabaseAccessToken?: string }>();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);

// Security headers suitable for AI Studio iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Paystack webhook needs raw body for strict HMAC-SHA512 verification
app.post('/api/webhooks/paystack', express.raw({ type: 'application/json', limit: '2mb' }), async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const paystackStatus = getPaystackStatus();
  if (!paystackStatus.configured) {
    res.status(503).json({ error: 'Paystack secret key is not configured.' });
    return;
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    res.status(400).json({ error: 'Raw webhook body is required.' });
    return;
  }

  const signature = String(req.headers['x-paystack-signature'] || '');
  if (!verifyPaystackWebhookSignature(req.body, signature)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  try {
    const event = JSON.parse(req.body.toString('utf8')) as {
      event?: string;
      data?: {
        reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
        metadata?: Record<string, unknown>;
      };
    };

    if (event?.event === 'charge.success' && event?.data?.reference) {
      const ref = String(event.data.reference).trim();
      const eventStatus = String(event.data.status || '').toLowerCase();
      const eventCurrency = String(event.data.currency || '').toUpperCase();
      if (eventStatus !== 'success' || eventCurrency !== 'NGN') {
        res.status(200).json({ received: true, ignored: true });
        return;
      }

      const db = getDb();
      await refreshPaymentByReferenceFromSupabase(db, ref);
      const payment = db.payments.find((p) => p.reference === ref);
      if (!payment || payment.gateway !== 'paystack') {
        res.status(200).json({ received: true, ignored: true });
        return;
      }

      if (payment.status === 'verified') {
        res.status(200).json({ received: true, duplicate: true });
        return;
      }

      // Double-verify directly with Paystack's API before activating any subscription
      const verified = await verifyPaystackTransaction(ref);
      if (!verified.ok) {
        res.status(502).json({ error: 'Unable to confirm transaction with Paystack.' });
        return;
      }
      const expectedKobo = Math.round(payment.amountNgn * 100);
      const metaUser = verified.tx.metadata?.tutorUserId;
      const metaPlan = verified.tx.metadata?.planId;
      if (
        verified.tx.status !== 'success' ||
        verified.tx.currency !== 'NGN' ||
        verified.tx.reference !== ref ||
        verified.tx.amountKobo < expectedKobo ||
        (typeof metaUser === 'string' && metaUser !== payment.tutorUserId) ||
        (typeof metaPlan === 'string' && metaPlan !== payment.planId)
      ) {
        res.status(400).json({ error: 'Transaction verification details did not match.' });
        return;
      }

      activateVerifiedPayment(ref, verified.tx.amountNgn, 'paystack');
    }

    res.status(200).json({ received: true });
  } catch {
    res.status(400).json({ error: 'Invalid webhook payload.' });
  }
});

app.use(express.json({ limit: '10mb' }));

// Reusable helper: sync a verified Supabase Auth user into the local store
// Strictly enforces single ALLOWED_ADMIN_SUPABASE_UID for admin role.
function upsertUserFromSupabase(
  supabaseUser: {
    id: string;
    email?: string;
    created_at?: string;
    user_metadata?: Record<string, unknown>;
  },
  extraProfile?: {
    fullName?: string;
    phone?: string;
    state?: string;
    lga?: string;
    city?: string;
  },
  recordLoginAudit = false
): { user: UserEntity } | { error: string; status: number } {
  const email = safeEmail(supabaseUser.email || '');
  if (!email) {
    return { error: 'Verified account email is required.', status: 401 };
  }

  const db = getDb();
  const meta = (supabaseUser.user_metadata || {}) as {
    full_name?: string;
    phone?: string;
    state?: string;
    lga?: string;
    city?: string;
  };
  const isAdmin = isAllowedAdminUid(supabaseUser.id);
  const fullName =
    safeText(extraProfile?.fullName, 120) ||
    safeText(meta.full_name, 120) ||
    (isAdmin ? 'Grobaax Administrator' : email.split('@')[0]);
  const phone = safeText(extraProfile?.phone, 30) || safeText(meta.phone, 30) || undefined;
  const state = safeText(extraProfile?.state, 60) || safeText(meta.state, 60) || undefined;
  const lga = safeText(extraProfile?.lga, 80) || safeText(meta.lga, 80) || undefined;
  const city = safeText(extraProfile?.city, 80) || safeText(meta.city, 80) || undefined;
  const location = formatPublicLocation(city, lga, state, '');

  if (isAdmin) {
    enforceSingleAdminUid(ALLOWED_ADMIN_SUPABASE_UID);
  }

  let user = db.users.find((u) => u.id.toLowerCase() === supabaseUser.id.toLowerCase());
  if (!user && !isAdmin) {
    const emailMatch = db.users.find((u) => u.email.toLowerCase() === email && u.role !== 'admin');
    if (emailMatch && !isAllowedAdminUid(emailMatch.id)) {
      user = emailMatch;
    }
  }

  if (!user) {
    user = {
      id: supabaseUser.id,
      fullName,
      email,
      passwordHash: 'supabase-auth',
      role: isAdmin ? 'admin' : 'learner',
      status: 'active',
      phone,
      state,
      lga,
      city,
      location: location || undefined,
      createdAt: supabaseUser.created_at || new Date().toISOString(),
    };
    db.users.push(user);
    if (isAdmin) {
      if (!db.adminUsers.some((a) => isAllowedAdminUid(a.userId))) {
        db.adminUsers.push({
          id: 'admr_supabase_primary',
          userId: ALLOWED_ADMIN_SUPABASE_UID,
          email,
          fullName: user.fullName,
          createdAt: new Date().toISOString(),
          source: 'supabase_uid',
        });
      }
      if (recordLoginAudit) {
        addAuditLog(user, 'ADMIN_SUPABASE_LOGIN', 'admin', user.id, 'Authorized administrator signed in via Supabase Auth.');
      }
    } else {
      addNotification(
        user.id,
        'welcome',
        'Welcome to Grobaax',
        'Find tutors near your location for primary school, secondary school, exam preparation, or practical skills.',
        '/search'
      );
    }
    saveDb();
  } else {
    let dirty = false;
    if (user.status === 'suspended' && !isAdmin) {
      return { error: 'Your account has been suspended. Please contact support.', status: 403 };
    }
    if (isAdmin) {
      if (user.role !== 'admin') { user.role = 'admin'; dirty = true; }
      if (user.status !== 'active') { user.status = 'active'; dirty = true; }
      if (!db.adminUsers.some((a) => isAllowedAdminUid(a.userId))) {
        db.adminUsers.push({
          id: 'admr_supabase_primary',
          userId: ALLOWED_ADMIN_SUPABASE_UID,
          email,
          fullName: user.fullName,
          createdAt: new Date().toISOString(),
          source: 'supabase_uid',
        });
        dirty = true;
      }
    } else if (user.role === 'admin' && !isAllowedAdminUid(user.id)) {
      user.role = 'learner';
      dirty = true;
    }
    if (user.email !== email) { user.email = email; dirty = true; }
    if (!user.fullName && fullName) { user.fullName = fullName; dirty = true; }
    if (!user.phone && phone) { user.phone = phone; dirty = true; }
    if (!user.state && state) { user.state = state; dirty = true; }
    if (!user.lga && lga) { user.lga = lga; dirty = true; }
    if (!user.city && city) { user.city = city; dirty = true; }
    if (!user.location && location) { user.location = location; dirty = true; }
    if (user.passwordHash !== 'supabase-auth') { user.passwordHash = 'supabase-auth'; dirty = true; }
    if (dirty) saveDb();
  }

  return { user };
}

// Attach user if Bearer token is a valid local session token OR a verified Supabase Auth JWT.
// Verifying Supabase JWTs as fallback ensures logged-in users remain recognized seamlessly
// even after server restarts.
async function parseAuth(req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ') && req.path.startsWith('/api/')) {
      const token = header.slice(7).trim();
      if (!token) {
        next();
        return;
      }
      const verified = verifySessionToken(token);
      if (verified) {
        const db = getDb();
        const user = db.users.find((u) => u.id === verified.sub);
        if (user && user.status === 'active') {
          // Never allow any non-matching UID to carry an admin session
          if (user.role === 'admin' && !isAllowedAdminUid(user.id)) {
            next();
            return;
          }
          req.user = user;
          next();
          return;
        }
      }

      // Fallback: if token looks like a JWT (3 segments), verify directly with Supabase Auth
      if (token.split('.').length === 3) {
        const supabaseUser = await verifySupabaseAccessToken(token);
        if (supabaseUser && supabaseUser.id) {
          const synced = upsertUserFromSupabase(supabaseUser);
          if ('user' in synced && synced.user.status === 'active') {
            if (synced.user.role === 'admin' && !isAllowedAdminUid(synced.user.id)) {
              next();
              return;
            }
            req.user = synced.user;
            req.supabaseAccessToken = token;
            requestAuthStore.run({ supabaseAccessToken: token }, () => next());
            return;
          }
        }
      }
    }
  } catch {
    // Treat failed verification as unauthenticated; protected routes return 401
  }
  next();
}

app.use(parseAuth);

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin' || !isAllowedAdminUid(req.user.id)) {
    res.status(403).json({ error: 'Administrator access is required.' });
    return;
  }
  next();
}

function activateVerifiedPayment(
  reference: string,
  paidAmountNgn: number,
  gateway: 'paystack' | 'sandbox'
): { ok: true; subscriptionId: string; reactivatedCount: number } | { ok: false; error: string } {
  const db = getDb();
  const payment = db.payments.find((p) => p.reference === reference);
  if (!payment) return { ok: false, error: 'Payment reference not found.' };
  if (payment.status === 'verified') {
    const existingSub = db.subscriptions.find((s) => s.lastPaymentRef === reference);
    return { ok: true, subscriptionId: existingSub?.id || '', reactivatedCount: 0 };
  }
  if (paidAmountNgn < payment.amountNgn) {
    payment.status = 'failed';
    saveDb();
    return { ok: false, error: 'Verified payment amount does not match plan price.' };
  }

  const plan = db.subscriptionPlans.find((pl) => pl.id === payment.planId);
  const profile = db.tutorProfiles.find((pr) => pr.userId === payment.tutorUserId);
  if (!plan || !profile) return { ok: false, error: 'Associated plan or tutor profile missing.' };

  const nowIso = new Date().toISOString();
  payment.status = 'verified';
  payment.gateway = gateway;
  payment.paidAt = nowIso;
  payment.verifiedAt = nowIso;

  // Extend from current active expiry if renewing early
  const durationDays = Math.max(1, Math.round(Number(plan.durationDays) || 30));
  const currentActive = getActiveSubscription(payment.tutorUserId);
  const baseMs = currentActive ? new Date(currentActive.expiresAt).getTime() : Date.now();
  const expiresAt = new Date(baseMs + durationDays * 24 * 60 * 60 * 1000).toISOString();

  if (currentActive) {
    currentActive.status = 'cancelled';
    currentActive.updatedAt = nowIso;
  }

  const subId = generateId('sub');
  db.subscriptions.unshift({
    id: subId,
    tutorUserId: payment.tutorUserId,
    tutorProfileId: profile.id,
    planId: plan.id,
    planName: plan.name,
    billingCycle: plan.billingCycle,
    priceNgn: payment.amountNgn,
    maxTutorials: Math.max(1, plan.maxTutorials || 5),
    status: 'active',
    startedAt: nowIso,
    expiresAt,
    lastPaymentRef: reference,
    source: gateway,
    remindersSent: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const reactivatedCount = reactivateEligibleTutorTutorials(payment.tutorUserId);

  addNotification(
    payment.tutorUserId,
    currentActive ? 'subscription_renewed' : 'subscription_activated',
    currentActive ? 'Subscription renewed' : 'Subscription activated',
    `Your ${plan.name} plan (₦${payment.amountNgn.toLocaleString()}) is active until ${new Date(expiresAt).toLocaleDateString()}.${reactivatedCount > 0 ? ` ${reactivatedCount} tutorial${reactivatedCount === 1 ? '' : 's'} reactivated automatically.` : ''}`,
    '/tutor/tutorials'
  );

  saveDb();
  return { ok: true, subscriptionId: subId, reactivatedCount };
}

// ---------- FILE UPLOADS ----------
app.post('/api/uploads/image', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { dataUrl } = req.body || {};
  const validated = validateImageBase64(dataUrl);
  if ('error' in validated) {
    res.status(400).json({ error: validated.error });
    return;
  }

  // Primary: persist permanently in Supabase Storage (survives server restarts & redeploys)
  const cloud = await uploadImageToSupabaseStorage(
    validated.filename,
    validated.buffer,
    validated.mime
  );
  if (cloud.ok) {
    res.json({ url: cloud.url, filename: validated.filename, storage: 'supabase' });
    return;
  }

  // Fallback: only save locally if Supabase secret key isn't available yet
  if (!getSupabaseStorageStatus().configured) {
    const local = saveImageBufferLocally(validated.filename, validated.buffer);
    if ('error' in local) {
      res.status(400).json({ error: local.error });
      return;
    }
    res.json({ ...local, storage: 'local' });
    return;
  }

  console.error('Supabase Storage upload failed:', cloud.error);
  res.status(502).json({
    error: `Could not store image permanently in Supabase Storage: ${cloud.error}`,
  });
});

app.get('/api/uploads/:filename', async (req: Request, res: Response) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  };
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    if (mimeMap[ext]) {
      res.setHeader('Content-Type', mimeMap[ext]);
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
    return;
  }

  const cloudFile = await downloadImageFromSupabaseStorage(filename);
  if (cloudFile) {
    res.setHeader('Content-Type', mimeMap[ext] || cloudFile.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(cloudFile.buffer);
    return;
  }

  res.status(404).json({ error: 'File not found.' });
});

app.get('/api/storage/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getSupabaseStorageStatus());
});

// ---------- SUPABASE CONFIG & CONNECTIVITY ROUTES ----------
app.get('/api/supabase/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getPublicSupabaseConfig());
});

app.get('/api/supabase/health', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const result = await testSupabaseConnection();
    res.status(result.connected ? 200 : result.configured ? 503 : 200).json(result);
  } catch (err) {
    res.status(500).json({
      configured: false,
      connected: false,
      authReachable: false,
      restReachable: false,
      authStatusCode: null,
      restStatusCode: null,
      missingVars: [],
      checkedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : 'Unexpected error testing Supabase connection.',
    });
  }
});

app.get('/api/supabase/schema-status', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const status = await checkSupabaseSchemaReady(true);
    res.json(status);
  } catch (err) {
    res.status(500).json({
      configured: false,
      connected: false,
      tablesReady: false,
      existingTables: [],
      missingTables: [],
      hasServerKey: false,
      storageMode: 'local_atomic_mirror',
      checkedAt: new Date().toISOString(),
      lastSyncAt: null,
      lastSyncError: err instanceof Error ? err.message : 'Unable to check Supabase schema status.',
    });
  }
});

app.post('/api/admin/supabase/sync-all', requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    const result = await syncDatabaseToSupabase(getDb(), req.supabaseAccessToken);
    res.status(result.tablesReady ? 200 : 409).json(result);
  } catch (err) {
    res.status(500).json({
      tablesReady: false,
      mode: 'none',
      syncedTables: [],
      errors: [{ table: 'sync', message: err instanceof Error ? err.message : 'Unexpected sync error.' }],
    });
  }
});

// ---------- PUBLIC DISCOVERY ROUTES ----------
app.get('/api/payments/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getPaystackStatus());
});

app.get('/api/meta', async (_req, res) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  await Promise.all([
    refreshSubscriptionPlansFromSupabase(db),
    refreshPlatformSettingsFromSupabase(db),
  ]);
  const paystack = getPaystackStatus();
  res.json({
    settings: {
      ...db.settings,
      paystackConfigured: paystack.configured,
    },
    demoModeEnabled: false,
    demoAdminEnabled: false,
    categories: db.categories,
    plans: db.subscriptionPlans
      .filter((p) => p.isActive)
      .slice()
      .sort((a, b) => Number(a.priceNgn) - Number(b.priceNgn)),
  });
});

app.get('/api/categories', (_req, res) => {
  const db = getDb();
  const visible = getPublicVisibleTutorials();
  const enriched = db.categories.map((cat) => ({
    ...cat,
    tutorialCount: visible.filter(
      (t) => t.category.toLowerCase() === cat.name.toLowerCase()
    ).length,
  }));
  res.json({ categories: enriched });
});

app.get('/api/taxonomies', (_req, res) => {
  const db = getDb();
  const visible = getPublicVisibleTutorials();
  const categories = db.categories.map((cat) => ({
    ...cat,
    tutorialCount: visible.filter(
      (t) => t.category.toLowerCase() === cat.name.toLowerCase()
    ).length,
  }));
  res.json({
    categories,
    subjects: db.subjects || [],
    examTypes: db.examTypes || [],
  });
});

app.get('/api/tutorials', async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  await refreshTutorialsFromSupabase(getDb());
  const q = safeText(req.query.q, 120).toLowerCase();
  const category = safeText(req.query.category, 80).toLowerCase();
  const level = safeText(req.query.level, 40).toLowerCase();
  const exam = safeText(req.query.exam, 60).toLowerCase();
  const subject = safeText(req.query.subject, 80).toLowerCase();
  const mode = safeText(req.query.mode, 20).toLowerCase();

  const rawState = safeText(req.query.state, 60);
  const rawLga = safeText(req.query.lga, 80);
  const rawCity = safeText(req.query.city, 80);
  const rawScope = safeText(req.query.scope, 20).toLowerCase() as LocationScope | '';

  const hasExplicitLoc = Boolean(rawState || rawLga || rawCity || rawScope === 'anywhere');
  const effectiveState = (rawState || (!hasExplicitLoc ? req.user?.state || '' : '')).trim();
  const effectiveLga = (rawLga || (!hasExplicitLoc ? req.user?.lga || '' : '')).trim();
  const effectiveCity = (rawCity || (!hasExplicitLoc ? req.user?.city || '' : '')).trim();
  const effectiveScope: LocationScope =
    rawScope === 'city' || rawScope === 'lga' || rawScope === 'state' || rawScope === 'anywhere'
      ? rawScope
      : 'anywhere';

  const visible = getPublicVisibleTutorials();

  let filtered = visible;
  if (category && category !== 'all') {
    filtered = filtered.filter((t) => t.category.toLowerCase() === category);
  }
  if (level && level !== 'all') {
    filtered = filtered.filter((t) => (t.educationLevel || '').toLowerCase() === level);
  }
  if (exam && exam !== 'all') {
    filtered = filtered.filter((t) => {
      const list = (t.examTypes || []).map((e) => e.toLowerCase());
      if (list.some((e) => e.includes(exam) || exam.includes(e))) return true;
      const text = `${t.title} ${t.shortDescription} ${t.keywords.join(' ')}`.toLowerCase();
      return text.includes(exam.split('/')[0].trim());
    });
  }
  if (subject && subject !== 'all') {
    filtered = filtered.filter((t) => {
      const matchSub = (t.subject || '').toLowerCase() === subject || (t.subject || '').toLowerCase().includes(subject);
      const matchCat = t.category.toLowerCase().includes(subject);
      const matchTitle = t.title.toLowerCase().includes(subject);
      const matchSkills = t.skillsCovered.some((s) => s.toLowerCase().includes(subject));
      const matchKeywords = t.keywords.some((k) => k.toLowerCase().includes(subject));
      return matchSub || matchCat || matchTitle || matchSkills || matchKeywords;
    });
  }
  if (mode === 'online' || mode === 'physical') {
    filtered = filtered.filter((t) => t.teachingMode === mode || t.teachingMode === 'both');
  }

  // Keyword relevance score
  const scoreMap = new Map<string, number>();
  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    filtered = filtered
      .map((t) => {
        const haystack = [
          t.title,
          t.category,
          t.subject || '',
          t.educationLevel || '',
          (t.examTypes || []).join(' '),
          t.shortDescription,
          t.detailedDescription,
          t.tutorName,
          t.location,
          t.tutorCity || '',
          t.tutorLga || '',
          t.tutorState || '',
          ...t.skillsCovered,
          ...t.keywords,
          ...t.tutorExpertise,
        ]
          .join(' ')
          .toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (t.title.toLowerCase().includes(term)) score += 6;
          if ((t.subject || '').toLowerCase().includes(term)) score += 5;
          if (t.category.toLowerCase().includes(term)) score += 5;
          if ((t.examTypes || []).some((e) => e.toLowerCase().includes(term))) score += 5;
          if (t.keywords.some((k) => k.toLowerCase().includes(term))) score += 4;
          if (t.skillsCovered.some((s) => s.toLowerCase().includes(term))) score += 3;
          if (haystack.includes(term)) score += 1;
        }
        return { tutorial: t, score };
      })
      .filter((entry) => entry.score > 0)
      .map((entry) => {
        scoreMap.set(entry.tutorial.id, entry.score);
        return entry.tutorial;
      });
  }

  // Compute location priority matchTier (City -> LGA -> State -> Other)
  const stL = effectiveState.toLowerCase();
  const lgL = effectiveLga.toLowerCase();
  const ctL = effectiveCity.toLowerCase();

  const withTier = filtered.map((t) => {
    const tState = (t.state || t.tutorState || '').toLowerCase();
    const tLga = (t.lga || t.tutorLga || '').toLowerCase();
    const tCity = (t.city || t.tutorCity || '').toLowerCase();

    let matchTier: 'city' | 'lga' | 'state' | 'other' = 'other';
    if (stL && tState === stL) {
      matchTier = 'state';
      if (lgL && tLga === lgL) {
        matchTier = 'lga';
        if (ctL && tCity === ctL) {
          matchTier = 'city';
        }
      }
    }
    return { ...t, matchTier };
  });

  // Apply explicit location scope filter if requested (never trapping user — frontend shows "Search outside my location")
  const totalBeforeScope = withTier.length;
  let scoped = withTier;
  if (effectiveScope === 'city' && ctL) {
    scoped = withTier.filter((t) => t.matchTier === 'city');
  } else if (effectiveScope === 'lga' && lgL) {
    scoped = withTier.filter((t) => t.matchTier === 'city' || t.matchTier === 'lga');
  } else if (effectiveScope === 'state' && stL) {
    scoped = withTier.filter((t) => t.matchTier !== 'other');
  }

  const tierRank = { city: 0, lga: 1, state: 2, other: 3 };
  scoped.sort((a, b) => {
    if (stL) {
      const rankDiff = tierRank[a.matchTier || 'other'] - tierRank[b.matchTier || 'other'];
      if (rankDiff !== 0) return rankDiff;
    }
    // Paid tutors (Starter / Pro) always appear before Free preview listings
    const aPaid = a.isPaidPlan ? 0 : 1;
    const bPaid = b.isPaidPlan ? 0 : 1;
    if (aPaid !== bPaid) return aPaid - bPaid;
    if (q) {
      const sDiff = (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0);
      if (sDiff !== 0) return sDiff;
    }
    // Academic tutors prioritized gently over skills when browsing generally
    const aAcademic = a.educationLevel && a.educationLevel !== 'skills_vocational' ? 0 : 1;
    const bAcademic = b.educationLevel && b.educationLevel !== 'skills_vocational' ? 0 : 1;
    if (!q && !level && !category && aAcademic !== bAcademic) return aAcademic - bAcademic;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const nearbyCount = withTier.filter((t) => t.matchTier !== 'other').length;
  res.json({
    tutorials: scoped,
    total: scoped.length,
    totalAllLocations: totalBeforeScope,
    nearbyCount,
    effectiveLocation: { state: effectiveState, lga: effectiveLga, city: effectiveCity, scope: effectiveScope },
  });
});

app.get('/api/tutorials/:id', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshTutorialsFromSupabase(db);
  const tutorial = db.tutorials.find((t) => t.id === req.params.id);
  if (!tutorial) {
    res.status(404).json({ error: 'Tutorial not found.' });
    return;
  }
  const profile = db.tutorProfiles.find((p) => p.id === tutorial.tutorProfileId);
  const isPublic = tutorial.status === 'published' && profile?.status === 'approved';
  if (!isPublic) {
    res.status(404).json({ error: 'This tutorial is currently unavailable.' });
    return;
  }
  runSubscriptionLifecycleSweep();
  const view = buildTutorialCardView(tutorial);
  if (!view) {
    res.status(404).json({ error: 'This tutorial is currently unavailable.' });
    return;
  }
  const moreFromTutor = view.isPaidPlan
    ? getPublicVisibleTutorials().filter(
        (t) => t.isPaidPlan && t.tutorProfileId === tutorial.tutorProfileId && t.id !== tutorial.id
      )
    : [];
  res.json({ tutorial: view, moreFromTutor });
});

app.get('/api/tutors/:profileId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.params.profileId === 'locked') {
    res.status(403).json({
      locked: true,
      available: false,
      error: 'This tutor profile is hidden on the Free plan. Connections and bookings open once the tutor upgrades to Starter or Pro.',
    });
    return;
  }
  const db = getDb();
  await refreshTutorialsFromSupabase(db);
  const profile = db.tutorProfiles.find((p) => p.id === req.params.profileId);
  if (!profile || profile.status === 'suspended' || profile.status === 'rejected') {
    res.status(404).json({ error: 'Tutor profile not found.' });
    return;
  }
  const user = db.users.find((u) => u.id === profile.userId);
  if (user && user.status === 'suspended') {
    res.status(404).json({ error: 'Tutor profile is unavailable.' });
    return;
  }
  runSubscriptionLifecycleSweep();
  const activeSub = getActiveSubscription(profile.userId);
  if (!activeSub) {
    res.status(403).json({
      locked: true,
      available: false,
      error: 'This tutor is currently on the Free plan. Their profile, photo, WhatsApp contact, and bookings remain hidden until they upgrade to Starter or Pro.',
    });
    return;
  }
  const tutorials = getPublicVisibleTutorials().filter(
    (t) => t.isPaidPlan && t.tutorProfileId === profile.id
  );
  const learnerCount = db.tutorLearnerConnections.filter(
    (c) => c.tutorProfileId === profile.id && c.status === 'accepted'
  ).length;
  const certificateCount = db.certificates.filter(
    (c) => c.tutorProfileId === profile.id && c.status === 'valid'
  ).length;

  res.json({
    profile: {
      ...profile,
      avatarUrl: profile.avatarUrl || user?.avatarUrl,
    },
    tutorials,
    learnerCount,
    certificateCount,
    available: profile.status === 'approved' && Boolean(activeSub),
    locked: false,
  });
});

app.get('/api/certificates/recent', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  try {
    await refreshPublicCertificatesFromSupabase(db, 50);
  } catch {
    // Fall back to in-memory certificates if Supabase refresh fails transiently
  }
  const userById = new Map(db.users.map((u) => [u.id, u]));
  const certificates = db.certificates
    .filter((c) => c.status === 'valid')
    .sort((a, b) => new Date(b.issuedAt || 0).getTime() - new Date(a.issuedAt || 0).getTime())
    .slice(0, 50)
    .map((c) => ({
      id: c.id,
      certificateNumber: c.certificateNumber,
      type: c.type,
      learnerName: c.learnerName,
      learnerAvatarUrl: userById.get(c.learnerUserId)?.avatarUrl || undefined,
      tutorName: c.tutorName,
      organizationName: c.organizationName,
      tutorLogoUrl: c.tutorLogoUrl,
      tutorialTitle: c.tutorialTitle,
      certificateTitle: c.certificateTitle,
      template: c.template || 'classic_blue',
      issuedAt: c.issuedAt,
    }));
  res.json({ certificates });
});

app.get('/api/certificates/verify/:code', (req, res) => {
  const db = getDb();
  const code = safeText(req.params.code, 64).toUpperCase();
  const cert = db.certificates.find(
    (c) => c.certificateNumber.toUpperCase() === code || c.id === req.params.code
  );
  if (!cert) {
    res.status(404).json({ found: false, error: 'No certificate found with that ID.' });
    return;
  }
  // Publicly safe fields only — no email, phone, or private account IDs
  res.json({
    found: true,
    certificate: {
      id: cert.id,
      certificateNumber: cert.certificateNumber,
      type: cert.type,
      status: cert.status,
      learnerName: cert.learnerName,
      tutorName: cert.tutorName,
      organizationName: cert.organizationName,
      tutorLogoUrl: cert.tutorLogoUrl,
      tutorSignatureUrl: cert.tutorSignatureUrl,
      tutorialTitle: cert.tutorialTitle,
      certificateTitle: cert.certificateTitle,
      description: cert.description,
      template: cert.template,
      issuedAt: cert.issuedAt,
      revokedAt: cert.revokedAt,
      revokeReason: cert.revokeReason,
    },
  });
});

app.post('/api/reports', (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const targetType = safeText(req.body?.targetType, 20) as 'tutorial' | 'tutor' | 'certificate' | 'user';
  const targetId = safeText(req.body?.targetId, 80);
  const targetLabel = safeText(req.body?.targetLabel, 140);
  const reason = safeText(req.body?.reason, 500);
  if (!['tutorial', 'tutor', 'certificate', 'user'].includes(targetType) || !targetId || !reason) {
    res.status(400).json({ error: 'Please provide a valid report reason.' });
    return;
  }
  const report = {
    id: generateId('rpt'),
    reporterUserId: req.user?.id,
    reporterName: req.user?.fullName || 'Visitor',
    targetType,
    targetId,
    targetLabel: targetLabel || targetId,
    reason,
    status: 'open' as const,
    createdAt: new Date().toISOString(),
  };
  db.reports.unshift(report);
  saveDb();
  res.status(201).json({ report });
});

// ---------- AUTH ROUTES ----------
app.post('/api/auth/register', (req, res) => {
  const db = getDb();
  const fullName = safeText(req.body?.fullName, 120);
  const email = safeEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phone = safeText(req.body?.phone, 30);
  const state = safeText(req.body?.state, 60);
  const lga = safeText(req.body?.lga, 80);
  const city = safeText(req.body?.city, 80);
  const location = formatPublicLocation(city, lga, state, safeText(req.body?.location, 100));

  if (!fullName || !email || password.length < 6) {
    res.status(400).json({ error: 'Full name, valid email, and password (min 6 characters) are required.' });
    return;
  }
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const user: UserEntity = {
    id: generateId('usr'),
    fullName,
    email,
    passwordHash: hashPassword(password),
    role: 'learner',
    status: 'active',
    phone,
    state: state || undefined,
    lga: lga || undefined,
    city: city || undefined,
    location,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  addNotification(
    user.id,
    'welcome',
    'Welcome to Grobaax',
    'Find tutors near your location for primary school, secondary school, exam preparation, or practical skills.',
    '/search'
  );
  saveDb();

  const token = signSessionToken(user.id, user.role);
  res.status(201).json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const db = getDb();
  const email = safeEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Please enter your email and password.' });
    return;
  }
  const user = db.users.find((u) => u.email === email);
  if (
    !user ||
    user.role === 'admin' ||
    isAllowedAdminUid(user.id) ||
    user.passwordHash === 'seed-non-login' ||
    !verifyPassword(password, user.passwordHash)
  ) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    return;
  }
  const token = signSessionToken(user.id, user.role);
  res.json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ ok: true });
});

/**
 * Exchanges a verified Supabase Auth access token for a server-verified Grobaax session.
 * Strictly enforces that ONLY ALLOWED_ADMIN_SUPABASE_UID may receive the admin role.
 */
app.post('/api/auth/supabase/sync', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }

  const supabaseToken = authHeader.slice(7).trim();
  if (!supabaseToken) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }

  let supabaseUser;
  try {
    supabaseUser = await verifySupabaseAccessToken(supabaseToken);
  } catch {
    res.status(503).json({ error: 'Unable to reach Supabase authentication right now.' });
    return;
  }

  if (!supabaseUser || !supabaseUser.email) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  const result = upsertUserFromSupabase(
    supabaseUser,
    {
      fullName: req.body?.fullName,
      phone: req.body?.phone,
      state: req.body?.state,
      lga: req.body?.lga,
      city: req.body?.city,
    },
    true
  );

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  await Promise.all([
    refreshUserTutorStateFromSupabase(getDb(), result.user.id),
    refreshUserNotificationsFromSupabase(getDb(), result.user.id),
  ]);
  const unreadNotifications = getDb().notifications.filter(
    (n) => n.userId === result.user.id && !n.isRead
  ).length;
  const token = signSessionToken(result.user.id, result.user.role);
  res.json({ token, user: toPublicUser(result.user), unreadNotifications });
});

app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  await Promise.all([
    refreshUserTutorStateFromSupabase(db, req.user!.id),
    refreshUserNotificationsFromSupabase(db, req.user!.id),
  ]);
  const unreadNotifications = db.notifications.filter((n) => n.userId === req.user!.id && !n.isRead).length;
  res.json({ user: toPublicUser(req.user!), unreadNotifications });
});

app.put('/api/auth/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  await refreshUserTutorStateFromSupabase(db, user.id);

  const prevUser = { ...user };
  const tutorProfile = db.tutorProfiles.find((p) => p.userId === user.id);
  const prevTutorProfile = tutorProfile ? { ...tutorProfile } : null;

  const fullName = safeText(req.body?.fullName, 120);
  const phone = safeText(req.body?.phone, 30);
  const avatarUrl = req.body?.avatarUrl;

  if (fullName) user.fullName = fullName;
  if (req.body?.phone !== undefined) user.phone = phone;
  if (req.body?.state !== undefined) user.state = safeText(req.body.state, 60) || undefined;
  if (req.body?.lga !== undefined) user.lga = safeText(req.body.lga, 80) || undefined;
  if (req.body?.city !== undefined) user.city = safeText(req.body.city, 80) || undefined;
  if (req.body?.state !== undefined || req.body?.lga !== undefined || req.body?.city !== undefined) {
    user.location = formatPublicLocation(user.city, user.lga, user.state, safeText(req.body?.location, 100));
  } else if (req.body?.location !== undefined) {
    user.location = safeText(req.body?.location, 100);
  }
  let tutorAvatarChanged = false;
  if (avatarUrl !== undefined) {
    if (avatarUrl === '' || isValidSafeImageUrl(avatarUrl)) {
      user.avatarUrl = avatarUrl || undefined;
      // Keep tutor profile photo aligned when a user updates their account photo
      if (tutorProfile) {
        tutorProfile.avatarUrl = avatarUrl || undefined;
        tutorProfile.updatedAt = new Date().toISOString();
        tutorAvatarChanged = true;
      }
    } else {
      res.status(400).json({ error: 'Invalid avatar image URL.' });
      return;
    }
  }

  const profileSave = await upsertProfileToSupabase(user, req.supabaseAccessToken);
  if (!profileSave.ok) {
    Object.assign(user, prevUser);
    if (tutorProfile && prevTutorProfile) Object.assign(tutorProfile, prevTutorProfile);
    res.status(500).json({ error: profileSave.error || 'Unable to save profile right now. Please try again.' });
    return;
  }

  if (tutorAvatarChanged && tutorProfile) {
    const tutorSave = await upsertTutorProfileToSupabase(tutorProfile, req.supabaseAccessToken);
    if (!tutorSave.ok) {
      Object.assign(tutorProfile, prevTutorProfile!);
      res.status(500).json({ error: tutorSave.error || 'Unable to update tutor photo right now. Please try again.' });
      return;
    }
  }

  saveDb();
  res.json({ user: toPublicUser(user) });
});

// ---------- ADMIN AUTH (LOCKED STRICTLY TO AUTHORIZED SUPABASE UID) ----------
app.get('/api/admin/status', (_req, res) => {
  const status = getSupabaseEnvStatus();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    authMethod: 'supabase',
    configured: status.configured,
  });
});

app.post('/api/auth/admin/verify-session', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }

  const supabaseToken = authHeader.slice(7).trim();
  if (!supabaseToken) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }

  let supabaseUser;
  try {
    supabaseUser = await verifySupabaseAccessToken(supabaseToken);
  } catch {
    res.status(503).json({ error: 'Unable to verify authentication session right now.' });
    return;
  }

  if (!supabaseUser) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  // Strictly block every user except the single authorized admin UID
  if (!isAllowedAdminUid(supabaseUser.id)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const db = getDb();
  const adminEmail = safeEmail(supabaseUser.email || '') || 'admin@grobaax.com';
  const adminName =
    safeText((supabaseUser.user_metadata as { full_name?: string } | undefined)?.full_name, 120) ||
    'Grobaax Administrator';

  enforceSingleAdminUid(ALLOWED_ADMIN_SUPABASE_UID);

  let adminUser = db.users.find((u) => isAllowedAdminUid(u.id));
  if (!adminUser) {
    adminUser = {
      id: ALLOWED_ADMIN_SUPABASE_UID,
      fullName: adminName,
      email: adminEmail,
      passwordHash: 'supabase-auth',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    db.users.push(adminUser);
  } else {
    adminUser.role = 'admin';
    adminUser.status = 'active';
    adminUser.email = adminEmail;
    adminUser.passwordHash = 'supabase-auth';
    if (adminName) adminUser.fullName = adminName;
  }

  if (!db.adminUsers.some((a) => isAllowedAdminUid(a.userId))) {
    db.adminUsers.push({
      id: 'admr_supabase_primary',
      userId: ALLOWED_ADMIN_SUPABASE_UID,
      email: adminEmail,
      fullName: adminUser.fullName,
      createdAt: new Date().toISOString(),
      source: 'supabase_uid',
    });
  }

  addAuditLog(adminUser, 'ADMIN_SUPABASE_LOGIN', 'admin', adminUser.id, 'Authorized administrator signed in via Supabase Auth.');
  saveDb();

  const token = signSessionToken(adminUser.id, 'admin');
  res.json({ token, user: toPublicUser(adminUser) });
});

// ---------- NOTIFICATIONS ----------
app.get('/api/notifications', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshUserNotificationsFromSupabase(db, req.user!.id);
  const list = db.notifications
    .filter((n) => n.userId === req.user!.id)
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 60);
  res.json({ notifications: list });
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const item = db.notifications.find((n) => n.id === req.params.id && n.userId === req.user!.id);
  if (item) {
    item.isRead = true;
    saveDb();
  }
  await markNotificationReadInSupabase(req.params.id, req.user!.id);
  const unreadNotifications = db.notifications.filter(
    (n) => n.userId === req.user!.id && !n.isRead
  ).length;
  res.json({ ok: true, unreadNotifications });
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  let changed = false;
  for (const n of db.notifications) {
    if (n.userId === req.user!.id && !n.isRead) {
      n.isRead = true;
      changed = true;
    }
  }
  if (changed) saveDb();
  await markAllNotificationsReadInSupabase(req.user!.id);
  res.json({ ok: true, unreadNotifications: 0 });
});

// ---------- TUTOR APPLICATIONS (FREE) ----------
async function autoApproveApplicationInSupabase(
  db: ReturnType<typeof getDb>,
  application: TutorApplication,
  applicant: UserEntity | undefined,
  accessToken?: string,
  adminNote = 'Automatically approved.'
): Promise<{ ok: boolean; error?: string; profile: TutorProfile }> {
  const nowIso = new Date().toISOString();
  const prevApp = { ...application };
  const prevRole = applicant?.role;
  application.status = 'approved';
  application.adminNote = adminNote;
  application.reviewedAt = nowIso;
  application.reviewedBy = 'system_auto';

  let profile = db.tutorProfiles.find((p) => p.userId === application.userId);
  const prevProfile = profile ? { ...profile } : null;
  let createdNewProfile = false;

  if (!profile) {
    profile = {
      id: generateId('tprof'),
      userId: application.userId,
      fullName: application.fullName,
      avatarUrl: application.avatarUrl || applicant?.avatarUrl,
      phone: application.phone,
      whatsappNumber: application.whatsappNumber,
      state: application.state,
      lga: application.lga,
      city: application.city,
      location: application.location,
      educationLevels: application.educationLevel ? [application.educationLevel] : undefined,
      examTypes: application.examTypes,
      academicStatus: application.academicStatus,
      portfolioUrl: application.portfolioUrl,
      bio: application.bio,
      experience: application.experience,
      expertise: application.expertise,
      teachingMode: application.teachingMode,
      status: 'approved',
      organizationName: application.fullName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.tutorProfiles.unshift(profile);
    createdNewProfile = true;
  } else {
    profile.status = 'approved';
    profile.fullName = application.fullName || profile.fullName;
    profile.avatarUrl = application.avatarUrl || profile.avatarUrl || applicant?.avatarUrl;
    profile.phone = application.phone || profile.phone;
    profile.whatsappNumber = application.whatsappNumber || profile.whatsappNumber;
    profile.state = application.state || profile.state;
    profile.lga = application.lga || profile.lga;
    profile.city = application.city || profile.city;
    profile.location = application.location || profile.location;
    if (application.educationLevel && !(profile.educationLevels || []).includes(application.educationLevel)) {
      profile.educationLevels = [...(profile.educationLevels || []), application.educationLevel];
    }
    profile.examTypes = application.examTypes || profile.examTypes;
    profile.academicStatus = application.academicStatus || profile.academicStatus;
    profile.portfolioUrl = application.portfolioUrl || profile.portfolioUrl;
    profile.bio = application.bio || profile.bio;
    profile.experience = application.experience || profile.experience;
    if (application.expertise?.length) profile.expertise = application.expertise;
    profile.teachingMode = application.teachingMode || profile.teachingMode;
    profile.updatedAt = nowIso;
  }

  if (applicant && applicant.role === 'learner') {
    applicant.role = 'tutor';
  }

  const appSave = await upsertTutorApplicationToSupabase(application, accessToken);
  if (!appSave.ok) {
    Object.assign(application, prevApp);
    if (applicant && prevRole) applicant.role = prevRole;
    if (createdNewProfile) {
      db.tutorProfiles = db.tutorProfiles.filter((p) => p.id !== profile!.id);
    } else if (prevProfile) {
      Object.assign(profile, prevProfile);
    }
    return { ok: false, error: appSave.error, profile };
  }

  const profSave = await upsertTutorProfileToSupabase(profile, accessToken);
  if (!profSave.ok) {
    Object.assign(application, prevApp);
    if (applicant && prevRole) applicant.role = prevRole;
    if (createdNewProfile) {
      db.tutorProfiles = db.tutorProfiles.filter((p) => p.id !== profile!.id);
    } else if (prevProfile) {
      Object.assign(profile, prevProfile);
    }
    return { ok: false, error: profSave.error, profile };
  }

  if (applicant && applicant.role !== prevRole) {
    await upsertProfileToSupabase(applicant, accessToken);
  }

  const notif = addNotification(
    application.userId,
    'application_approved',
    'Your tutor profile is approved!',
    'Next step: add your first tutorial so learners can find and see your listing on Grobaax.',
    '/tutor/add'
  );
  await insertNotificationToSupabase(notif, accessToken);

  return { ok: true, profile };
}

app.get('/api/tutor-applications/mine', requireAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  await refreshUserTutorStateFromSupabase(db, req.user!.id);
  const applications = db.tutorApplications
    .filter((a) => a.userId === req.user!.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  let profile = db.tutorProfiles.find((p) => p.userId === req.user!.id) || null;
  const latest = applications[0];
  if (latest && latest.status === 'pending' && profile?.status !== 'suspended' && req.user!.status !== 'suspended') {
    const approved = await autoApproveApplicationInSupabase(db, latest, req.user!, req.supabaseAccessToken);
    if (approved.ok) {
      profile = approved.profile;
      saveDb();
    }
  }
  res.json({
    applications,
    latestApplication: applications[0] || null,
    tutorProfile: profile,
    allowReapplyAfterRejection: db.settings.allowReapplyAfterRejection,
  });
});

app.post('/api/tutor-applications', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  await refreshUserTutorStateFromSupabase(db, user.id);

  const existingProfile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (existingProfile && existingProfile.status === 'approved') {
    res.status(400).json({ error: 'You are already an approved tutor.' });
    return;
  }
  if (existingProfile && existingProfile.status === 'suspended') {
    res.status(403).json({ error: 'Your tutor profile is currently suspended.' });
    return;
  }
  const latest = db.tutorApplications
    .filter((a) => a.userId === user.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())[0];
  if (latest && latest.status === 'pending') {
    const approved = await autoApproveApplicationInSupabase(db, latest, user, req.supabaseAccessToken);
    if (!approved.ok) {
      res.status(500).json({ error: `Could not approve application: ${approved.error || 'Database error.'}` });
      return;
    }
    saveDb();
    res.status(200).json({
      application: latest,
      profile: approved.profile,
      user: toPublicUser(user),
      autoApproved: true,
    });
    return;
  }
  if (latest && latest.status === 'rejected' && !db.settings.allowReapplyAfterRejection) {
    res.status(403).json({ error: 'Reapplying after rejection is currently disabled.' });
    return;
  }

  const fullName = safeText(req.body?.fullName, 120);
  const phone = safeText(req.body?.phone, 30);
  const whatsappNumber = safeText(req.body?.whatsappNumber || phone, 30);
  const state = safeText(req.body?.state, 60);
  const lga = safeText(req.body?.lga, 80);
  const city = safeText(req.body?.city, 80);
  const location = formatPublicLocation(city, lga, state, safeText(req.body?.location, 120));
  const bio = safeText(req.body?.bio, 1200);
  const experience = safeText(req.body?.experience, 300);
  const expertise = safeStringList(req.body?.expertise, 15, 60);
  const rawTeachingMode = safeText(req.body?.teachingMode, 20) as TeachingMode;
  const teachingMode: TeachingMode = ['online', 'physical', 'both'].includes(rawTeachingMode)
    ? rawTeachingMode
    : 'both';
  const avatarUrl = req.body?.avatarUrl;

  const validLevels: EducationLevel[] = ['primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational'];
  const rawLevel = safeText(req.body?.educationLevel, 40) as EducationLevel;
  const educationLevel = validLevels.includes(rawLevel) ? rawLevel : 'secondary_school';
  const examTypes = safeStringList(req.body?.examTypes, 10, 40);
  const rawAcademicStatus = safeText(req.body?.academicStatus, 40) as AcademicTutorStatus;
  const academicStatus: AcademicTutorStatus | undefined =
    rawAcademicStatus === 'current_student' || rawAcademicStatus === 'graduate' || rawAcademicStatus === 'professional_tutor'
      ? rawAcademicStatus
      : undefined;
  const portfolioUrlRaw = safeText(req.body?.portfolioUrl, 300);
  if (portfolioUrlRaw && !isSafeHttpUrl(portfolioUrlRaw)) {
    res.status(400).json({ error: 'Portfolio link must start with https:// or http://.' });
    return;
  }

  if (!fullName || !phone || !whatsappNumber || !location) {
    res.status(400).json({ error: 'Please complete all required fields including your name, phone, WhatsApp number, and location.' });
    return;
  }
  if (avatarUrl && !isValidSafeImageUrl(avatarUrl)) {
    res.status(400).json({ error: 'Invalid profile picture URL.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const application: TutorApplication = {
    id: generateId('tapp'),
    userId: user.id,
    fullName,
    avatarUrl: avatarUrl || user.avatarUrl,
    phone,
    whatsappNumber: `+${sanitizePhoneDigits(whatsappNumber)}`,
    state: state || undefined,
    lga: lga || undefined,
    city: city || undefined,
    location,
    educationLevel,
    examTypes: examTypes.length > 0 ? examTypes : undefined,
    academicStatus,
    portfolioUrl: portfolioUrlRaw || undefined,
    bio,
    experience,
    expertise,
    teachingMode,
    status: 'approved',
    adminNote: 'Automatically approved.',
    submittedAt: nowIso,
    reviewedAt: nowIso,
    reviewedBy: 'system_auto',
  };

  // Persist uploaded profile picture onto the user's account so it shows everywhere immediately
  const prevAvatar = user.avatarUrl;
  if (avatarUrl && isValidSafeImageUrl(avatarUrl)) {
    user.avatarUrl = avatarUrl;
  }

  db.tutorApplications.unshift(application);
  const approved = await autoApproveApplicationInSupabase(db, application, user, req.supabaseAccessToken);
  if (!approved.ok) {
    db.tutorApplications = db.tutorApplications.filter((a) => a.id !== application.id);
    user.avatarUrl = prevAvatar;
    res.status(500).json({ error: `Could not complete tutor activation: ${approved.error || 'Database error.'}` });
    return;
  }
  if (user.avatarUrl !== prevAvatar) {
    await upsertProfileToSupabase(user, req.supabaseAccessToken);
  }
  saveDb();

  res.status(201).json({
    application,
    profile: approved.profile,
    user: toPublicUser(user),
    autoApproved: true,
  });
});

// ---------- SUBSCRIPTIONS & PAYSTACK ----------
app.get('/api/subscription-plans', async (_req, res) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  await refreshSubscriptionPlansFromSupabase(db);
  const paystack = getPaystackStatus();
  res.json({
    plans: db.subscriptionPlans
      .filter((p) => p.isActive)
      .slice()
      .sort((a, b) => Number(a.priceNgn) - Number(b.priceNgn)),
    paystackConfigured: paystack.configured,
    paystackMode: paystack.mode,
    sandboxAllowed: paystack.sandboxAllowed,
  });
});

app.get('/api/tutor/subscription', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await Promise.all([
    refreshSubscriptionPlansFromSupabase(db),
    refreshUserTutorStateFromSupabase(db, req.user!.id),
  ]);
  const sweep = runSubscriptionLifecycleSweep();
  if (sweep.expiredSubscriptions.length > 0) {
    await Promise.all(sweep.expiredSubscriptions.map((s) => upsertSubscriptionToSupabase(s)));
  }
  const profile = db.tutorProfiles.find((p) => p.userId === req.user!.id);
  const usage = getTutorTutorialUsage(req.user!.id);
  const activeSub = usage.activeSub;
  const daysRemaining = activeSub
    ? Math.max(0, Math.ceil((new Date(activeSub.expiresAt).getTime() - Date.now()) / 86400000))
    : 0;
  const history = db.subscriptions.filter((s) => s.tutorUserId === req.user!.id);
  const payments = db.payments
    .filter((p) => p.tutorUserId === req.user!.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const paystack = getPaystackStatus();

  res.json({
    tutorProfile: profile || null,
    activeSubscription: activeSub,
    isPaidPlan: usage.isPaidPlan,
    currentPlanName: usage.planName,
    tutorialLimit: usage.limit,
    tutorialsUsed: usage.used,
    tutorialsRemaining: usage.remaining,
    daysRemaining,
    subscriptionHistory: history,
    payments,
    plans: db.subscriptionPlans
      .filter((p) => p.isActive)
      .slice()
      .sort((a, b) => Number(a.priceNgn) - Number(b.priceNgn)),
    paystackConfigured: paystack.configured,
    paystackMode: paystack.mode,
    sandboxAllowed: paystack.sandboxAllowed,
  });
});

app.post('/api/subscriptions/initialize', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;

  if (!checkPaymentRateLimit(`init:${user.id}`, 10, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many checkout attempts. Please wait a few minutes and try again.' });
    return;
  }

  await Promise.all([
    refreshSubscriptionPlansFromSupabase(db),
    refreshUserTutorStateFromSupabase(db, user.id),
  ]);
  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile || profile.status !== 'approved') {
    res.status(403).json({
      error: 'Your tutor application must be approved by an administrator before subscribing.',
    });
    return;
  }

  const planId = safeText(req.body?.planId, 80);
  const plan = db.subscriptionPlans.find((p) => p.id === planId && p.isActive);
  if (!plan || !Number.isFinite(plan.priceNgn)) {
    res.status(404).json({ error: 'Selected subscription plan not found.' });
    return;
  }
  if (plan.priceNgn <= 0) {
    res.status(400).json({ error: 'The Free plan is already active with no payment required.' });
    return;
  }

  const reference = `TCH-${Date.now()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const paystack = getPaystackStatus();

  if (paystack.configured) {
    const origin = resolveSafeCallbackOrigin(req);
    const init = await initializePaystackTransaction({
      email: user.email,
      amountNgn: plan.priceNgn,
      reference,
      callbackUrl: `${origin}/?route=/tutor/subscription&reference=${encodeURIComponent(reference)}`,
      metadata: {
        tutorUserId: user.id,
        planId: plan.id,
        planName: plan.name,
      },
    });

    if (!init.ok) {
      res.status(502).json({ error: init.error });
      return;
    }

    const payment: PaymentRecord = {
      id: generateId('pay'),
      reference: init.reference,
      tutorUserId: user.id,
      planId: plan.id,
      planName: plan.name,
      amountNgn: plan.priceNgn,
      currency: 'NGN',
      gateway: 'paystack',
      status: 'pending',
      authorizationUrl: init.authorizationUrl,
      createdAt: new Date().toISOString(),
    };
    db.payments.unshift(payment);
    await upsertPaymentToSupabase(payment, req.supabaseAccessToken);
    saveDb();

    res.json({
      mode: 'paystack',
      paystackMode: paystack.mode,
      reference: payment.reference,
      authorizationUrl: init.authorizationUrl,
      amountNgn: plan.priceNgn,
      planName: plan.name,
      durationDays: plan.durationDays,
    });
    return;
  }

  // Never allow free sandbox subscriptions in production when Paystack key is missing
  if (!isSandboxPaymentsAllowed()) {
    res.status(503).json({
      error: 'Live payment gateway is not configured yet. Please contact support or try again shortly.',
    });
    return;
  }

  // Local development only: clearly labeled sandbox mode when PAYSTACK_SECRET_KEY is unset
  const payment: PaymentRecord = {
    id: generateId('pay'),
    reference,
    tutorUserId: user.id,
    planId: plan.id,
    planName: plan.name,
    amountNgn: plan.priceNgn,
    currency: 'NGN',
    gateway: 'sandbox',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  db.payments.unshift(payment);
  saveDb();

  res.json({
    mode: 'sandbox',
    reference,
    amountNgn: plan.priceNgn,
    planName: plan.name,
    durationDays: plan.durationDays,
    message: 'Paystack secret key is not set locally. Complete verification below in clearly labeled Sandbox Mode.',
  });
});

app.post('/api/subscriptions/bank-transfer', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;

  if (!checkPaymentRateLimit(`bt:${user.id}`, 10, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many transfer account requests. Please wait a few minutes and try again.' });
    return;
  }

  await Promise.all([
    refreshSubscriptionPlansFromSupabase(db),
    refreshUserTutorStateFromSupabase(db, user.id),
  ]);
  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile || profile.status !== 'approved') {
    res.status(403).json({
      error: 'Your tutor application must be approved by an administrator before subscribing.',
    });
    return;
  }

  const planId = safeText(req.body?.planId, 80);
  const plan = db.subscriptionPlans.find((p) => p.id === planId && p.isActive);
  if (!plan || !Number.isFinite(plan.priceNgn)) {
    res.status(404).json({ error: 'Selected subscription plan not found.' });
    return;
  }
  if (plan.priceNgn <= 0) {
    res.status(400).json({ error: 'The Free plan is already active with no payment required.' });
    return;
  }

  const paystack = getPaystackStatus();
  if (!paystack.configured) {
    res.status(503).json({
      error: 'Direct bank transfer requires live Paystack configuration on the server.',
    });
    return;
  }

  const reference = `TCH-${Date.now()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const init = await initializePaystackBankTransfer({
    email: user.email,
    amountNgn: plan.priceNgn,
    reference,
    expiresInMinutes: 30,
    metadata: {
      tutorUserId: user.id,
      planId: plan.id,
      planName: plan.name,
    },
  });

  if (!init.ok) {
    res.status(502).json({ error: init.error });
    return;
  }

  const payment: PaymentRecord = {
    id: generateId('pay'),
    reference: init.transfer.reference,
    tutorUserId: user.id,
    planId: plan.id,
    planName: plan.name,
    amountNgn: plan.priceNgn,
    currency: 'NGN',
    gateway: 'paystack',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  db.payments.unshift(payment);
  await upsertPaymentToSupabase(payment, req.supabaseAccessToken);
  saveDb();

  res.json({
    mode: 'paystack_transfer',
    paystackMode: paystack.mode,
    planId: plan.id,
    planName: plan.name,
    amountNgn: plan.priceNgn,
    durationDays: plan.durationDays,
    reference: payment.reference,
    transfer: init.transfer,
  });
});

app.post('/api/subscriptions/verify', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;

  // Generous limit to support automatic background polling while awaiting bank transfer confirmation
  if (!checkPaymentRateLimit(`verify:${user.id}`, 120, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many verification attempts. Please wait a moment and try again.' });
    return;
  }

  const reference = safeText(req.body?.reference, 120);
  if (!reference || !/^TCH-[A-Z0-9-]+$/i.test(reference)) {
    res.status(400).json({ error: 'A valid payment reference is required.' });
    return;
  }

  await refreshPaymentByReferenceFromSupabase(db, reference);
  const payment = db.payments.find((p) => p.reference === reference && p.tutorUserId === user.id);
  if (!payment) {
    res.status(404).json({ error: 'Payment reference not found for your account.' });
    return;
  }

  // Already verified (idempotent response)
  if (payment.status === 'verified') {
    res.json({
      ok: true,
      mode: payment.gateway,
      alreadyVerified: true,
      user: toPublicUser(user),
      activeSubscription: getActiveSubscription(user.id),
      reactivatedCount: 0,
    });
    return;
  }

  const paystack = getPaystackStatus();
  if (payment.gateway === 'paystack') {
    if (!paystack.configured) {
      res.status(503).json({ error: 'Paystack payment verification is temporarily unavailable.' });
      return;
    }

    const verified = await verifyPaystackTransaction(reference);
    if (!verified.ok) {
      res.status(verified.statusCode || 502).json({ error: verified.error });
      return;
    }

    const expectedKobo = Math.round(payment.amountNgn * 100);
    const metaUser = verified.tx.metadata?.tutorUserId;
    const metaPlan = verified.tx.metadata?.planId;
    const emailMatches =
      !verified.tx.customerEmail ||
      verified.tx.customerEmail.toLowerCase() === user.email.toLowerCase();

    if (verified.tx.status !== 'success') {
      res.status(402).json({
        error: `Payment is not completed yet (status: ${verified.tx.status || 'pending'}).`,
      });
      return;
    }
    if (
      verified.tx.currency !== 'NGN' ||
      verified.tx.reference !== reference ||
      verified.tx.amountKobo < expectedKobo ||
      !emailMatches ||
      (typeof metaUser === 'string' && metaUser !== user.id) ||
      (typeof metaPlan === 'string' && metaPlan !== payment.planId)
    ) {
      payment.status = 'failed';
      saveDb();
      res.status(400).json({ error: 'Verified payment details did not match this subscription order.' });
      return;
    }

    const result = activateVerifiedPayment(reference, verified.tx.amountNgn, 'paystack');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({
      ok: true,
      mode: 'paystack',
      paystackMode: paystack.mode,
      user: toPublicUser(user),
      activeSubscription: getActiveSubscription(user.id),
      reactivatedCount: result.reactivatedCount,
    });
    return;
  }

  // Strictly forbid sandbox verification whenever Paystack is configured or in production
  if (payment.gateway === 'sandbox' && isSandboxPaymentsAllowed()) {
    const result = activateVerifiedPayment(reference, payment.amountNgn, 'sandbox');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      mode: 'sandbox',
      user: toPublicUser(user),
      activeSubscription: getActiveSubscription(user.id),
      reactivatedCount: result.reactivatedCount,
    });
    return;
  }

  res.status(403).json({ error: 'Sandbox payment verification is disabled when live payments are active.' });
});

// ---------- TUTOR DASHBOARD & MANAGEMENT ----------
// Combined fast bootstrap endpoint: loads the entire Tutor Dashboard in one roundtrip
app.get('/api/tutor/bootstrap', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  await refreshTutorBootstrapDataFromSupabase(db, user.id);
  const sweep = runSubscriptionLifecycleSweep();
  if (sweep.expiredSubscriptions.length > 0) {
    await Promise.all(sweep.expiredSubscriptions.map((s) => upsertSubscriptionToSupabase(s)));
  }

  const profile = db.tutorProfiles.find((p) => p.userId === user.id) || null;
  const activeSub = getActiveSubscription(user.id);
  const usage = getTutorTutorialUsage(user.id);
  const myTutorials = db.tutorials
    .filter((t) => t.tutorUserId === user.id)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  const connections = db.tutorLearnerConnections
    .filter((c) => c.tutorUserId === user.id)
    .sort((a, b) => new Date(b.invitedAt).getTime() - new Date(a.invitedAt).getTime());
  const records = db.learningRecords
    .filter((r) => r.tutorUserId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const exams = db.examinations
    .filter((e) => e.tutorUserId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((e) => {
      const myResults = db.examinationResults
        .filter((r) => r.examinationId === e.id)
        .sort((a, b) => b.percentage - a.percentage);
      const hasCertificate = db.certificates.some(
        (c) => c.examinationId === e.id && c.status === 'valid'
      );
      return {
        ...e,
        bestResult: myResults[0] || null,
        attemptCount: db.examinationAttempts.filter((a) => a.examinationId === e.id).length,
        hasCertificate,
      };
    });
  const certificates = db.certificates
    .filter((c) => c.tutorUserId === user.id)
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  const payments = db.payments
    .filter((p) => p.tutorUserId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const subscriptionHistory = db.subscriptions.filter((s) => s.tutorUserId === user.id);
  const paystack = getPaystackStatus();

  res.json({
    profile,
    activeSubscription: activeSub,
    stats: {
      publishedTutorials: myTutorials.filter((t) => t.status === 'published').length,
      totalTutorials: myTutorials.length,
      hiddenExpiredTutorials: myTutorials.filter((t) => t.status === 'inactive_expired').length,
      learners: connections.filter((c) => c.status === 'accepted').length,
      completedTutorials: records.filter((r) => r.status === 'completed').length,
      examinations: exams.length,
      certificatesIssued: certificates.length,
    },
    recentTutorials: myTutorials.slice(0, 5),
    tutorials: myTutorials,
    hasActiveSubscription: Boolean(usage.activeSub),
    isPaidPlan: usage.isPaidPlan,
    currentPlanName: usage.planName,
    tutorialLimit: usage.limit,
    tutorialsUsed: usage.used,
    tutorialsRemaining: usage.remaining,
    daysRemaining: usage.activeSub
      ? Math.max(0, Math.ceil((new Date(usage.activeSub.expiresAt).getTime() - Date.now()) / 86400000))
      : 0,
    connections,
    records,
    examinations: exams,
    certificates,
    plans: db.subscriptionPlans
      .filter((p) => p.isActive)
      .slice()
      .sort((a, b) => Number(a.priceNgn) - Number(b.priceNgn)),
    payments,
    subscriptionHistory,
    paystackConfigured: paystack.configured,
    paystackMode: paystack.mode,
    sandboxAllowed: paystack.sandboxAllowed,
  });
});

app.get('/api/tutor/dashboard', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  await Promise.all([
    refreshUserTutorStateFromSupabase(db, user.id),
    refreshTutorialsFromSupabase(db),
  ]);
  const sweep = runSubscriptionLifecycleSweep();
  if (sweep.expiredSubscriptions.length > 0) {
    await Promise.all(sweep.expiredSubscriptions.map((s) => upsertSubscriptionToSupabase(s)));
  }
  const profile = db.tutorProfiles.find((p) => p.userId === user.id) || null;
  const activeSub = getActiveSubscription(user.id);
  const myTutorials = db.tutorials.filter((t) => t.tutorUserId === user.id);
  const myConnections = db.tutorLearnerConnections.filter((c) => c.tutorUserId === user.id && c.status === 'accepted');
  const myRecords = db.learningRecords.filter((r) => r.tutorUserId === user.id);
  const myExams = db.examinations.filter((e) => e.tutorUserId === user.id);
  const myCertificates = db.certificates.filter((c) => c.tutorUserId === user.id);

  res.json({
    profile,
    activeSubscription: activeSub,
    stats: {
      publishedTutorials: myTutorials.filter((t) => t.status === 'published').length,
      totalTutorials: myTutorials.length,
      hiddenExpiredTutorials: myTutorials.filter((t) => t.status === 'inactive_expired').length,
      learners: myConnections.length,
      completedTutorials: myRecords.filter((r) => r.status === 'completed').length,
      examinations: myExams.length,
      certificatesIssued: myCertificates.length,
    },
    recentTutorials: myTutorials
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 5),
  });
});

app.put('/api/tutor/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  await refreshUserTutorStateFromSupabase(db, user.id);

  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile) {
    res.status(404).json({ error: 'Tutor profile not found.' });
    return;
  }

  const isPaidPlan = Boolean(getActiveSubscription(user.id));
  const prevProfile = {
    ...profile,
    expertise: [...(profile.expertise || [])],
    examTypes: [...(profile.examTypes || [])],
    educationLevels: [...(profile.educationLevels || [])],
  };
  const prevUser = { ...user };

  const fields: Array<keyof TutorProfile> = [
    'fullName',
    'phone',
    'whatsappNumber',
    'location',
    'bio',
    'experience',
    'organizationName',
    'state',
    'lga',
    'city',
  ];
  for (const field of fields) {
    if (!isPaidPlan && (field === 'bio' || field === 'experience')) {
      continue;
    }
    if (typeof req.body?.[field] === 'string') {
      const val = safeText(req.body[field], field === 'bio' ? 1200 : 200);
      if (field === 'whatsappNumber') {
        const digits = sanitizePhoneDigits(val);
        profile.whatsappNumber = digits ? `+${digits}` : '';
      } else {
        (profile as unknown as Record<string, string>)[field] = val;
      }
    }
  }
  if (req.body?.state !== undefined || req.body?.lga !== undefined || req.body?.city !== undefined) {
    profile.location = formatPublicLocation(profile.city, profile.lga, profile.state, profile.location);
  }
  if (req.body?.expertise !== undefined) {
    profile.expertise = safeStringList(req.body.expertise, 15, 60);
  }
  if (req.body?.examTypes !== undefined) {
    profile.examTypes = safeStringList(req.body.examTypes, 10, 40);
  }
  if (req.body?.educationLevels !== undefined) {
    const validLevels: EducationLevel[] = ['primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational'];
    profile.educationLevels = safeStringList(req.body.educationLevels, 5, 40).filter((l): l is EducationLevel => validLevels.includes(l as EducationLevel));
  }
  if (req.body?.academicStatus && ['current_student', 'graduate', 'professional_tutor'].includes(req.body.academicStatus)) {
    profile.academicStatus = req.body.academicStatus;
  }
  if (['online', 'physical', 'both'].includes(req.body?.teachingMode)) {
    profile.teachingMode = req.body.teachingMode;
  }
  if (req.body?.portfolioUrl !== undefined) {
    const pv = safeText(req.body.portfolioUrl, 300);
    if (pv && !isSafeHttpUrl(pv)) {
      res.status(400).json({ error: 'Portfolio link must start with https:// or http://.' });
      return;
    }
    profile.portfolioUrl = pv || undefined;
  }
  let shouldSyncUser = false;
  for (const urlField of ['avatarUrl', 'logoUrl', 'signatureUrl'] as const) {
    if (req.body?.[urlField] !== undefined) {
      const v = req.body[urlField];
      if (v === '' || isValidSafeImageUrl(v)) {
        profile[urlField] = v || undefined;
        if (urlField === 'avatarUrl') {
          user.avatarUrl = v || undefined;
          shouldSyncUser = true;
        }
      } else {
        res.status(400).json({ error: `Invalid ${urlField}.` });
        return;
      }
    }
  }
  if (typeof req.body?.fullName === 'string' && profile.fullName) {
    user.fullName = profile.fullName;
    shouldSyncUser = true;
  }
  if (typeof req.body?.phone === 'string') {
    user.phone = profile.phone;
    shouldSyncUser = true;
  }
  if (req.body?.state !== undefined || req.body?.lga !== undefined || req.body?.city !== undefined) {
    user.state = profile.state || undefined;
    user.lga = profile.lga || undefined;
    user.city = profile.city || undefined;
    user.location = profile.location;
    shouldSyncUser = true;
  }

  profile.updatedAt = new Date().toISOString();

  const savedTutor = await upsertTutorProfileToSupabase(profile, req.supabaseAccessToken);
  if (!savedTutor.ok) {
    Object.assign(profile, prevProfile);
    Object.assign(user, prevUser);
    res.status(500).json({ error: savedTutor.error || 'Unable to save tutor profile right now. Please try again.' });
    return;
  }

  if (shouldSyncUser) {
    await upsertProfileToSupabase(user, req.supabaseAccessToken);
  }

  saveDb();
  res.json({ profile, user: toPublicUser(user) });
});

app.get('/api/tutor/tutorials', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await Promise.all([
    refreshUserTutorStateFromSupabase(db, req.user!.id),
    refreshTutorialsFromSupabase(db),
  ]);
  runSubscriptionLifecycleSweep();
  const usage = getTutorTutorialUsage(req.user!.id);
  const list = db.tutorials
    .filter((t) => t.tutorUserId === req.user!.id)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  res.json({
    tutorials: list,
    hasActiveSubscription: Boolean(usage.activeSub),
    isPaidPlan: usage.isPaidPlan,
    currentPlanName: usage.planName,
    tutorialLimit: usage.limit,
    tutorialsUsed: usage.used,
    tutorialsRemaining: usage.remaining,
  });
});

app.post('/api/tutor/tutorials', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  await Promise.all([
    refreshUserTutorStateFromSupabase(db, user.id),
    refreshTutorialsFromSupabase(db),
  ]);
  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile || profile.status !== 'approved') {
    res.status(403).json({
      code: 'TUTOR_NOT_APPROVED',
      error: 'Only admin-approved tutors can create and publish tutorials.',
    });
    return;
  }

  const desiredStatus = req.body?.status === 'draft' ? 'draft' : 'published';
  const usage = getTutorTutorialUsage(user.id);
  if (usage.used >= usage.limit) {
    res.status(403).json({
      code: 'TUTORIAL_LIMIT_REACHED',
      error: `Your ${usage.planName} plan allows up to ${usage.limit} tutorial${usage.limit === 1 ? '' : 's'}. Upgrade to Starter or Pro to list more.`,
      limit: usage.limit,
      used: usage.used,
    });
    return;
  }

  const title = safeText(req.body?.title, 140);
  const category = safeText(req.body?.category, 80);
  const isPaidPlan = usage.isPaidPlan;
  const shortDescription = isPaidPlan ? safeText(req.body?.shortDescription, 280) : '';
  const detailedDescription = isPaidPlan ? safeText(req.body?.detailedDescription, 3000) : '';
  const skillsCovered = isPaidPlan ? safeStringList(req.body?.skillsCovered, 20, 80) : [];
  const keywords = isPaidPlan ? safeStringList(req.body?.keywords, 20, 50) : [];
  const teachingMode = safeText(req.body?.teachingMode, 20) as TeachingMode;
  const validLevels: EducationLevel[] = ['primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational'];
  const rawLevel = safeText(req.body?.educationLevel, 40) as EducationLevel;
  const educationLevel: EducationLevel = validLevels.includes(rawLevel) ? rawLevel : (profile.educationLevels?.[0] || 'secondary_school');
  const examTypes = safeStringList(req.body?.examTypes, 10, 40);
  const subject = safeText(req.body?.subject, 80) || category;
  const state = safeText(req.body?.state, 60) || profile.state;
  const lga = safeText(req.body?.lga, 80) || profile.lga;
  const city = safeText(req.body?.city, 80) || profile.city;
  const location = formatPublicLocation(city, lga, state, safeText(req.body?.location, 120) || (teachingMode === 'online' ? 'Online' : profile.location));

  if (!title || !category || (isPaidPlan && !shortDescription)) {
    res.status(400).json({
      error: isPaidPlan
        ? 'Title, subject/category, and short description are required.'
        : 'Title and subject/category are required.',
    });
    return;
  }
  if (!isPaidPlan) {
    if (!/^[A-Za-z\s]+$/.test(title)) {
      res.status(400).json({
        error: 'On the Free plan, the tutorial title can contain letters and spaces only (no numbers or symbols).',
      });
      return;
    }
    if (containsBlockedContactHint(title)) {
      res.status(400).json({
        error: 'Contact details, spelled-out numbers, and social media terms are not allowed in the tutorial title on the Free plan.',
      });
      return;
    }
    const isExistingCategory = db.categories.some((c) => c.name.toLowerCase() === category.toLowerCase());
    if (!isExistingCategory && (!/^[A-Za-z\s]+$/.test(category) || containsBlockedContactHint(category))) {
      res.status(400).json({
        error: 'On the Free plan, a custom subject or category can contain letters and spaces only (no numbers, symbols, or contact words).',
      });
      return;
    }
  }
  if (!['online', 'physical', 'both'].includes(teachingMode)) {
    res.status(400).json({ error: 'Please select online, physical, or both.' });
    return;
  }

  // Allow tutors to introduce new subjects/categories seamlessly
  let createdCategory: Category | null = null;
  if (!db.categories.some((c) => c.name.toLowerCase() === category.toLowerCase())) {
    createdCategory = {
      id: generateId('cat'),
      name: category,
      slug: category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      educationLevel,
      description: `Lessons and tutoring in ${category}`,
      iconName: 'book',
      isPopular: false,
      createdAt: new Date().toISOString(),
    };
    db.categories.push(createdCategory);
  }

  const nowIso = new Date().toISOString();
  const tutorial: Tutorial = {
    id: generateId('tut'),
    tutorProfileId: profile.id,
    tutorUserId: user.id,
    title,
    category,
    educationLevel,
    examTypes: examTypes.length > 0 ? examTypes : undefined,
    subject,
    shortDescription,
    detailedDescription: isPaidPlan ? (detailedDescription || shortDescription) : '',
    skillsCovered,
    keywords,
    teachingMode,
    state,
    lga,
    city,
    location,
    status: desiredStatus,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (createdCategory) {
    await upsertCategoryToSupabase(createdCategory, req.supabaseAccessToken);
  }

  const persisted = await upsertTutorialToSupabase(tutorial, req.supabaseAccessToken);
  if (!persisted.ok) {
    if (createdCategory) {
      db.categories = db.categories.filter((c) => c.id !== createdCategory!.id);
    }
    res.status(500).json({ error: `Could not save tutorial to the database: ${persisted.error || 'Please try again.'}` });
    return;
  }

  db.tutorials.unshift(tutorial);
  saveDb();
  res.status(201).json({ tutorial, isFreePlanPreview: !usage.isPaidPlan });
});

app.put('/api/tutor/tutorials/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await Promise.all([
    refreshUserTutorStateFromSupabase(db, req.user!.id),
    refreshTutorialsFromSupabase(db),
  ]);
  const tut = db.tutorials.find((t) => t.id === req.params.id && t.tutorUserId === req.user!.id);
  if (!tut) {
    res.status(404).json({ error: 'Tutorial not found.' });
    return;
  }
  const isPaidPlan = Boolean(getActiveSubscription(req.user!.id));
  const previous = { ...tut };
  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    const nextTitle = safeText(req.body.title, 140);
    if (!isPaidPlan) {
      if (!/^[A-Za-z\s]+$/.test(nextTitle)) {
        res.status(400).json({
          error: 'On the Free plan, the tutorial title can contain letters and spaces only (no numbers or symbols).',
        });
        return;
      }
      if (containsBlockedContactHint(nextTitle)) {
        res.status(400).json({
          error: 'Contact details, spelled-out numbers, and social media terms are not allowed in the tutorial title on the Free plan.',
        });
        return;
      }
    }
    tut.title = isPaidPlan ? nextTitle : sanitizeLettersOnly(nextTitle);
  }
  if (typeof req.body?.category === 'string' && req.body.category.trim()) {
    const nextCat = safeText(req.body.category, 80);
    const isExistingCategory = db.categories.some((c) => c.name.toLowerCase() === nextCat.toLowerCase());
    if (!isPaidPlan && !isExistingCategory && (!/^[A-Za-z\s]+$/.test(nextCat) || containsBlockedContactHint(nextCat))) {
      res.status(400).json({
        error: 'On the Free plan, a custom subject or category can contain letters and spaces only (no numbers, symbols, or contact words).',
      });
      return;
    }
    tut.category = nextCat;
  }
  if (typeof req.body?.subject === 'string') tut.subject = safeText(req.body.subject, 80) || undefined;
  const validLevels: EducationLevel[] = ['primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational'];
  if (req.body?.educationLevel && validLevels.includes(req.body.educationLevel)) tut.educationLevel = req.body.educationLevel;
  if (req.body?.examTypes !== undefined) tut.examTypes = safeStringList(req.body.examTypes, 10, 40);
  if (isPaidPlan) {
    if (typeof req.body?.shortDescription === 'string') tut.shortDescription = safeText(req.body.shortDescription, 280);
    if (typeof req.body?.detailedDescription === 'string') tut.detailedDescription = safeText(req.body.detailedDescription, 3000);
    if (req.body?.skillsCovered !== undefined) tut.skillsCovered = safeStringList(req.body.skillsCovered, 20, 80);
    if (req.body?.keywords !== undefined) tut.keywords = safeStringList(req.body.keywords, 20, 50);
  }
  if (['online', 'physical', 'both'].includes(req.body?.teachingMode)) tut.teachingMode = req.body.teachingMode;
  if (req.body?.state !== undefined) tut.state = safeText(req.body.state, 60) || undefined;
  if (req.body?.lga !== undefined) tut.lga = safeText(req.body.lga, 80) || undefined;
  if (req.body?.city !== undefined) tut.city = safeText(req.body.city, 80) || undefined;
  if (req.body?.state !== undefined || req.body?.lga !== undefined || req.body?.city !== undefined) {
    tut.location = formatPublicLocation(tut.city, tut.lga, tut.state, tut.location);
  } else if (typeof req.body?.location === 'string') {
    tut.location = safeText(req.body.location, 120);
  }
  tut.updatedAt = new Date().toISOString();

  const persisted = await upsertTutorialToSupabase(tut, req.supabaseAccessToken);
  if (!persisted.ok) {
    Object.assign(tut, previous);
    res.status(500).json({ error: `Could not update tutorial in the database: ${persisted.error || 'Please try again.'}` });
    return;
  }

  saveDb();
  res.json({ tutorial: tut });
});

app.patch('/api/tutor/tutorials/:id/status', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  await Promise.all([
    refreshUserTutorStateFromSupabase(db, user.id),
    refreshTutorialsFromSupabase(db),
  ]);
  const tut = db.tutorials.find((t) => t.id === req.params.id && t.tutorUserId === user.id);
  if (!tut) {
    res.status(404).json({ error: 'Tutorial not found.' });
    return;
  }
  if (tut.status === 'suspended') {
    res.status(403).json({ error: 'This tutorial was suspended by an administrator.' });
    return;
  }
  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile || profile.status !== 'approved') {
    res.status(403).json({ error: 'Your tutor profile is not approved to publish.' });
    return;
  }
  const action = req.body?.status === 'published' ? 'published' : 'unpublished';
  if (action === 'published') {
    const usage = getTutorTutorialUsage(user.id);
    if (tut.status !== 'published' && usage.publishedCount >= usage.limit) {
      res.status(403).json({
        code: 'TUTORIAL_LIMIT_REACHED',
        error: `Your ${usage.planName} plan allows up to ${usage.limit} published tutorial${usage.limit === 1 ? '' : 's'}. Upgrade to Starter or Pro to publish more.`,
      });
      return;
    }
  }
  const previousStatus = tut.status;
  const previousUpdatedAt = tut.updatedAt;
  tut.status = action;
  tut.updatedAt = new Date().toISOString();

  const persisted = await upsertTutorialToSupabase(tut, req.supabaseAccessToken);
  if (!persisted.ok) {
    tut.status = previousStatus;
    tut.updatedAt = previousUpdatedAt;
    res.status(500).json({ error: `Could not update tutorial status: ${persisted.error || 'Please try again.'}` });
    return;
  }

  saveDb();
  res.json({ tutorial: tut });
});

app.delete('/api/tutor/tutorials/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshTutorialsFromSupabase(db);
  const tutId = String(req.params.id);
  const idx = db.tutorials.findIndex((t) => t.id === tutId && t.tutorUserId === req.user!.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Tutorial not found.' });
    return;
  }
  await deleteSupabaseRow('tutorials', tutId, req.supabaseAccessToken);
  db.tutorials.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

// ---------- MY LEARNERS & TUTORIAL COMPLETION ----------
app.get('/api/tutor/learners', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const connections = db.tutorLearnerConnections
    .filter((c) => c.tutorUserId === req.user!.id)
    .sort((a, b) => new Date(b.invitedAt).getTime() - new Date(a.invitedAt).getTime());
  const records = db.learningRecords
    .filter((r) => r.tutorUserId === req.user!.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const exams = db.examinations.filter((e) => e.tutorUserId === req.user!.id);
  const results = db.examinationResults.filter((r) => r.tutorUserId === req.user!.id);
  const certificates = db.certificates.filter((c) => c.tutorUserId === req.user!.id);

  res.json({ connections, records, exams, results, certificates });
});

app.post('/api/tutor/learners/invite', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const user = req.user!;
  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile || profile.status !== 'approved') {
    res.status(403).json({ error: 'Only approved tutors can invite learners.' });
    return;
  }
  const learnerEmail = safeEmail(req.body?.learnerEmail);
  const tutorialId = safeText(req.body?.tutorialId, 80);
  if (!learnerEmail) {
    res.status(400).json({ error: 'Please enter the learner’s Grobaax account email.' });
    return;
  }
  const learner = db.users.find((u) => u.email === learnerEmail);
  if (!learner) {
    res.status(404).json({ error: 'No Grobaax account found with that email. Ask the learner to register first.' });
    return;
  }
  if (learner.id === user.id) {
    res.status(400).json({ error: 'You cannot invite yourself as a learner.' });
    return;
  }
  const tutorial = tutorialId
    ? db.tutorials.find((t) => t.id === tutorialId && t.tutorUserId === user.id)
    : undefined;
  const dup = db.tutorLearnerConnections.find(
    (c) =>
      c.tutorUserId === user.id &&
      c.learnerUserId === learner.id &&
      (c.tutorialId || '') === (tutorial?.id || '') &&
      c.status !== 'declined'
  );
  if (dup) {
    res.status(409).json({ error: 'An invitation or active connection already exists for this learner and tutorial.' });
    return;
  }

  const connection = {
    id: generateId('conn'),
    tutorUserId: user.id,
    tutorProfileId: profile.id,
    tutorName: profile.fullName,
    learnerUserId: learner.id,
    learnerName: learner.fullName,
    learnerEmail: learner.email,
    tutorialId: tutorial?.id,
    tutorialTitle: tutorial?.title || 'General Tutoring',
    initiatedBy: 'tutor' as const,
    status: 'pending' as const,
    invitedAt: new Date().toISOString(),
  };
  db.tutorLearnerConnections.unshift(connection);

  const savedConn = await upsertConnectionToSupabase(connection, req.supabaseAccessToken);
  if (!savedConn.ok) {
    db.tutorLearnerConnections = db.tutorLearnerConnections.filter((c) => c.id !== connection.id);
    res.status(500).json({ error: `Could not send invitation: ${savedConn.error || 'Database error.'}` });
    return;
  }

  const notif = addNotification(
    learner.id,
    'connection_invite',
    'New tutor connection request',
    `${profile.fullName} invited you to connect for "${connection.tutorialTitle}". Accept to track your learning, take exams, and receive certificates.`,
    '/profile/learning'
  );
  await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  saveDb();
  res.status(201).json({ connection });
});

app.post('/api/tutor/learners/:recordId/complete', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  let record = db.learningRecords.find(
    (r) => r.id === req.params.recordId && r.tutorUserId === req.user!.id
  );
  if (!record) {
    await refreshTutorBootstrapDataFromSupabase(db, req.user!.id);
    record = db.learningRecords.find(
      (r) => r.id === req.params.recordId && r.tutorUserId === req.user!.id
    );
  }
  if (!record) {
    res.status(404).json({ error: 'Learning record not found.' });
    return;
  }

  // Completion is irreversible: once completed, never revert or duplicate notifications.
  if (record.status === 'completed') {
    await upsertLearningRecordToSupabase(record, req.supabaseAccessToken);
    res.json({ record, alreadyCompleted: true });
    return;
  }

  const prevState = {
    status: record.status,
    completedAt: record.completedAt,
    updatedAt: record.updatedAt,
  };
  const nowIso = new Date().toISOString();
  record.status = 'completed';
  record.completedAt = nowIso;
  record.updatedAt = nowIso;

  const saved = await upsertLearningRecordToSupabase(record, req.supabaseAccessToken);
  if (!saved.ok) {
    record.status = prevState.status;
    record.completedAt = prevState.completedAt;
    record.updatedAt = prevState.updatedAt;
    res.status(500).json({ error: `Could not save tutoring completion: ${saved.error || 'Database error.'}` });
    return;
  }

  const notif = addNotification(
    record.learnerUserId,
    'tutorial_completed',
    'Tutoring marked as completed',
    `${record.tutorName} marked "${record.tutorialTitle}" as completed. Your tutor can now assign an examination or award a certificate.`,
    '/profile/learning'
  );
  await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  saveDb();
  res.json({ record, alreadyCompleted: false });
});

app.get('/api/learner/dashboard', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const uid = req.user!.id;
  await refreshLearnerLearningRecordsFromSupabase(db, uid);
  const connections = db.tutorLearnerConnections
    .filter((c) => c.learnerUserId === uid)
    .sort((a, b) => new Date(b.invitedAt).getTime() - new Date(a.invitedAt).getTime());
  const learningRecords = db.learningRecords
    .filter((r) => r.learnerUserId === uid)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const exams = db.examinations
    .filter((e) => e.learnerUserId === uid)
    .map((e) => {
      const attempts = db.examinationAttempts.filter((a) => a.examinationId === e.id && a.learnerUserId === uid);
      const myResults = db.examinationResults
        .filter((r) => r.examinationId === e.id && r.learnerUserId === uid)
        .sort((a, b) => b.percentage - a.percentage);
      const hasCertificate = db.certificates.some(
        (c) => c.examinationId === e.id && c.learnerUserId === uid && c.status === 'valid'
      );
      return {
        ...e,
        attemptCount: attempts.length,
        bestResult: myResults[0] || null,
        hasCertificate,
      };
    });
  const certificates = db.certificates
    .filter((c) => c.learnerUserId === uid)
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());

  res.json({ connections, learningRecords, examinations: exams, certificates });
});

app.post('/api/learner/connections/request', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const learner = req.user!;
  const tutorProfileId = safeText(req.body?.tutorProfileId, 80);
  const tutorialId = safeText(req.body?.tutorialId, 80);
  const source = req.body?.source === 'whatsapp' ? 'whatsapp' : 'booking';
  const rawMessage = safeText(req.body?.message, 400);
  const learnerMessage =
    rawMessage || (source === 'whatsapp' ? 'Contacted you via WhatsApp.' : '');

  if (!tutorProfileId) {
    res.status(400).json({ error: 'Please select a tutor to book.' });
    return;
  }

  const profile = db.tutorProfiles.find((p) => p.id === tutorProfileId && p.status === 'approved');
  if (!profile) {
    res.status(404).json({ error: 'Tutor profile not found or currently unavailable.' });
    return;
  }
  if (profile.userId === learner.id) {
    res.status(400).json({ error: 'You cannot book your own tutorial.' });
    return;
  }
  if (!getActiveSubscription(profile.userId)) {
    res.status(403).json({
      code: 'FREE_PLAN_CONNECTIONS_DISABLED',
      error: 'This tutor is currently on the Free plan. Bookings and WhatsApp connections are unavailable until they upgrade to Starter or Pro.',
    });
    return;
  }

  let tutorial = undefined;
  if (tutorialId) {
    tutorial = db.tutorials.find(
      (t) => t.id === tutorialId && t.tutorProfileId === profile.id && t.status === 'published'
    );
    if (!tutorial) {
      res.status(404).json({ error: 'Selected tutorial is no longer available.' });
      return;
    }
  }

  const existing = db.tutorLearnerConnections.find(
    (c) =>
      c.tutorUserId === profile.userId &&
      c.learnerUserId === learner.id &&
      (c.tutorialId || '') === (tutorial?.id || '') &&
      c.status !== 'declined'
  );
  if (existing) {
    if (source === 'whatsapp') {
      res.status(200).json({ connection: existing, alreadyExists: true });
      return;
    }
    res.status(409).json({
      error:
        existing.status === 'accepted'
          ? 'You are already connected with this tutor for this tutorial.'
          : 'A booking request or invitation is already pending for this tutorial.',
      connection: existing,
    });
    return;
  }

  const connection = {
    id: generateId('conn'),
    tutorUserId: profile.userId,
    tutorProfileId: profile.id,
    tutorName: profile.fullName,
    learnerUserId: learner.id,
    learnerName: learner.fullName,
    learnerEmail: learner.email,
    tutorialId: tutorial?.id,
    tutorialTitle: tutorial?.title || 'General Tutoring',
    initiatedBy: 'learner' as const,
    learnerMessage: learnerMessage || undefined,
    status: 'pending' as const,
    invitedAt: new Date().toISOString(),
  };
  db.tutorLearnerConnections.unshift(connection);

  const savedReq = await upsertConnectionToSupabase(connection, req.supabaseAccessToken);
  if (!savedReq.ok) {
    db.tutorLearnerConnections = db.tutorLearnerConnections.filter((c) => c.id !== connection.id);
    res.status(500).json({ error: `Could not save booking request: ${savedReq.error || 'Database error.'}` });
    return;
  }

  const reqNotif = addNotification(
    profile.userId,
    source === 'whatsapp' ? 'whatsapp_inquiry' : 'booking_request',
    source === 'whatsapp' ? 'New WhatsApp inquiry — approve learner' : 'New learner booking request',
    source === 'whatsapp'
      ? `${learner.fullName} clicked Contact on WhatsApp for "${connection.tutorialTitle}". Accept them in My Learners to add them to your list.`
      : `${learner.fullName} requested to book "${connection.tutorialTitle}". Review and accept in My Learners to add them to your list.`,
    '/tutor/learners'
  );
  await insertNotificationToSupabase(reqNotif, req.supabaseAccessToken);
  saveDb();
  res.status(201).json({ connection, alreadyExists: false });
});

app.post('/api/tutor/learners/requests/:id/respond', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  let conn = db.tutorLearnerConnections.find(
    (c) => c.id === req.params.id && c.tutorUserId === req.user!.id
  );
  if (!conn) {
    await refreshTutorBootstrapDataFromSupabase(db, req.user!.id);
    conn = db.tutorLearnerConnections.find(
      (c) => c.id === req.params.id && c.tutorUserId === req.user!.id
    );
  }
  if (!conn) {
    res.status(404).json({ error: 'Booking request not found.' });
    return;
  }
  if (conn.initiatedBy !== 'learner') {
    res.status(403).json({ error: 'Only learner booking requests can be approved by the tutor.' });
    return;
  }

  // Idempotent if already handled: ensure database is synced and return existing state.
  if (conn.status !== 'pending') {
    await upsertConnectionToSupabase(conn, req.supabaseAccessToken);
    const existingRecord = db.learningRecords.find((r) => r.connectionId === conn!.id) || null;
    if (existingRecord) {
      await upsertLearningRecordToSupabase(existingRecord, req.supabaseAccessToken);
    }
    res.json({ connection: conn, learningRecord: existingRecord, alreadyHandled: true });
    return;
  }

  const prevStatus = conn.status;
  const prevRespondedAt = conn.respondedAt;
  const decision = req.body?.decision === 'accepted' ? 'accepted' : 'declined';
  const nowIso = new Date().toISOString();
  conn.status = decision;
  conn.respondedAt = nowIso;

  const savedConn = await upsertConnectionToSupabase(conn, req.supabaseAccessToken);
  if (!savedConn.ok) {
    conn.status = prevStatus;
    conn.respondedAt = prevRespondedAt;
    res.status(500).json({ error: `Could not save booking decision: ${savedConn.error || 'Database error.'}` });
    return;
  }

  let record = null;
  let notif;
  if (decision === 'accepted') {
    record = db.learningRecords.find((r) => r.connectionId === conn!.id) || null;
    let createdNewRecord = false;
    if (!record) {
      record = {
        id: generateId('lrec'),
        connectionId: conn.id,
        tutorUserId: conn.tutorUserId,
        tutorProfileId: conn.tutorProfileId,
        tutorName: conn.tutorName,
        learnerUserId: conn.learnerUserId,
        learnerName: conn.learnerName,
        tutorialId: conn.tutorialId || 'general',
        tutorialTitle: conn.tutorialTitle || 'General Tutoring',
        status: 'active' as const,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.learningRecords.unshift(record);
      createdNewRecord = true;
    }
    const savedRec = await upsertLearningRecordToSupabase(record, req.supabaseAccessToken);
    if (!savedRec.ok) {
      if (createdNewRecord) {
        db.learningRecords = db.learningRecords.filter((r) => r.id !== record!.id);
      }
      conn.status = prevStatus;
      conn.respondedAt = prevRespondedAt;
      await upsertConnectionToSupabase(conn, req.supabaseAccessToken);
      res.status(500).json({ error: `Could not add learner record: ${savedRec.error || 'Database error.'}` });
      return;
    }
    notif = addNotification(
      conn.learnerUserId,
      'booking_accepted',
      'Booking request accepted!',
      `${conn.tutorName} added you as a learner for "${conn.tutorialTitle}". Your progress, exams, and certificates will appear in My Tutorials.`,
      '/profile/learning'
    );
  } else {
    notif = addNotification(
      conn.learnerUserId,
      'booking_declined',
      'Booking request update',
      `${conn.tutorName} was unable to accept your booking request for "${conn.tutorialTitle}" at this time.`,
      '/profile/learning'
    );
  }

  await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  saveDb();
  res.json({ connection: conn, learningRecord: record });
});

app.post('/api/learner/connections/:id/respond', requireAuth, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  let conn = db.tutorLearnerConnections.find(
    (c) => c.id === req.params.id && c.learnerUserId === req.user!.id
  );
  if (!conn) {
    await refreshLearnerLearningRecordsFromSupabase(db, req.user!.id);
    conn = db.tutorLearnerConnections.find(
      (c) => c.id === req.params.id && c.learnerUserId === req.user!.id
    );
  }
  if (!conn) {
    res.status(404).json({ error: 'Invitation not found.' });
    return;
  }
  if (conn.initiatedBy === 'learner') {
    res.status(403).json({ error: 'Waiting for your tutor to confirm this booking request.' });
    return;
  }
  if (conn.status !== 'pending') {
    await upsertConnectionToSupabase(conn, req.supabaseAccessToken);
    const existingRecord = db.learningRecords.find((r) => r.connectionId === conn!.id) || null;
    if (existingRecord) {
      await upsertLearningRecordToSupabase(existingRecord, req.supabaseAccessToken);
    }
    res.json({ connection: conn, learningRecord: existingRecord, alreadyHandled: true });
    return;
  }

  const prevStatus = conn.status;
  const prevRespondedAt = conn.respondedAt;
  const decision = req.body?.decision === 'accepted' ? 'accepted' : 'declined';
  const nowIso = new Date().toISOString();
  conn.status = decision;
  conn.respondedAt = nowIso;

  const savedConn = await upsertConnectionToSupabase(conn, req.supabaseAccessToken);
  if (!savedConn.ok) {
    conn.status = prevStatus;
    conn.respondedAt = prevRespondedAt;
    res.status(500).json({ error: `Could not save invitation response: ${savedConn.error || 'Database error.'}` });
    return;
  }

  let record = null;
  if (decision === 'accepted') {
    record = db.learningRecords.find((r) => r.connectionId === conn!.id) || null;
    let createdNewRecord = false;
    if (!record) {
      record = {
        id: generateId('lrec'),
        connectionId: conn.id,
        tutorUserId: conn.tutorUserId,
        tutorProfileId: conn.tutorProfileId,
        tutorName: conn.tutorName,
        learnerUserId: conn.learnerUserId,
        learnerName: conn.learnerName,
        tutorialId: conn.tutorialId || 'general',
        tutorialTitle: conn.tutorialTitle || 'General Tutoring',
        status: 'active' as const,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.learningRecords.unshift(record);
      createdNewRecord = true;
    }
    const savedRec = await upsertLearningRecordToSupabase(record, req.supabaseAccessToken);
    if (!savedRec.ok) {
      if (createdNewRecord) {
        db.learningRecords = db.learningRecords.filter((r) => r.id !== record!.id);
      }
      conn.status = prevStatus;
      conn.respondedAt = prevRespondedAt;
      await upsertConnectionToSupabase(conn, req.supabaseAccessToken);
      res.status(500).json({ error: `Could not create learning record: ${savedRec.error || 'Database error.'}` });
      return;
    }
    const notif = addNotification(
      conn.tutorUserId,
      'connection_accepted',
      'Learner accepted your invitation',
      `${conn.learnerName} connected with you for "${conn.tutorialTitle}".`,
      '/tutor/learners'
    );
    await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  }
  saveDb();
  res.json({ connection: conn, learningRecord: record });
});

// ---------- EXAMINATIONS (MAX 10 QUESTIONS, SERVER-SIDE MARKING) ----------
app.get('/api/tutor/examinations', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const exams = db.examinations
    .filter((e) => e.tutorUserId === req.user!.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((e) => {
      const myResults = db.examinationResults
        .filter((r) => r.examinationId === e.id)
        .sort((a, b) => b.percentage - a.percentage);
      const hasCertificate = db.certificates.some(
        (c) => c.examinationId === e.id && c.status === 'valid'
      );
      return {
        ...e,
        bestResult: myResults[0] || null,
        attemptCount: db.examinationAttempts.filter((a) => a.examinationId === e.id).length,
        hasCertificate,
      };
    });
  res.json({ examinations: exams });
});

app.post('/api/tutor/examinations', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile || profile.status !== 'approved') {
    res.status(403).json({ error: 'Only approved tutors can create examinations.' });
    return;
  }

  const learningRecordId = safeText(req.body?.learningRecordId, 80);
  const record = db.learningRecords.find(
    (r) => r.id === learningRecordId && r.tutorUserId === user.id
  );
  if (!record) {
    res.status(404).json({ error: 'Learning record not found.' });
    return;
  }
  if (record.status !== 'completed') {
    res.status(400).json({ error: 'Click "Done Tutoring" on this learner first before assigning an examination.' });
    return;
  }

  const title = safeText(req.body?.title, 140);
  const description = safeText(req.body?.description, 500);
  const passMarkPercent = Math.min(100, Math.max(10, Number(req.body?.passMarkPercent) || 50));
  const durationMinutes = req.body?.durationMinutes ? Math.min(180, Math.max(5, Number(req.body.durationMinutes))) : undefined;
  const maxAttempts = Math.min(10, Math.max(1, Number(req.body?.maxAttempts) || 2));
  const certificateEnabled = req.body?.certificateEnabled !== false;
  const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];

  if (!title) {
    res.status(400).json({ error: 'Examination title is required.' });
    return;
  }
  if (rawQuestions.length < 1 || rawQuestions.length > 10) {
    res.status(400).json({ error: 'Each examination must have between 1 and 10 questions.' });
    return;
  }

  const examId = generateId('exm');
  const validatedQuestions: ExaminationQuestion[] = [];
  let totalMarks = 0;

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const rq = rawQuestions[i] || {};
    const type = rq.type === 'fill_in_gap' ? 'fill_in_gap' : 'objective';
    const prompt = safeText(rq.prompt, 400);
    const marks = Math.min(100, Math.max(1, Number(rq.marks) || 1));
    const correctAnswer = safeText(rq.correctAnswer, 180);

    if (!prompt || !correctAnswer) {
      res.status(400).json({ error: `Question ${i + 1} requires a prompt and correct answer.` });
      return;
    }

    if (type === 'objective') {
      const options = safeStringList(rq.options, 6, 160);
      if (options.length < 2) {
        res.status(400).json({ error: `Question ${i + 1} needs at least 2 answer options.` });
        return;
      }
      validatedQuestions.push({
        id: generateId('qst'),
        examinationId: examId,
        orderIndex: i + 1,
        type,
        prompt,
        options,
        correctAnswer,
        marks,
      });
    } else {
      const acceptableAnswers = safeStringList(rq.acceptableAnswers, 10, 120);
      validatedQuestions.push({
        id: generateId('qst'),
        examinationId: examId,
        orderIndex: i + 1,
        type,
        prompt,
        correctAnswer,
        acceptableAnswers,
        marks,
      });
    }
    totalMarks += marks;
  }

  const nowIso = new Date().toISOString();
  const exam: Examination = {
    id: examId,
    tutorUserId: user.id,
    tutorProfileId: profile.id,
    tutorName: profile.fullName,
    tutorialId: record.tutorialId,
    tutorialTitle: record.tutorialTitle,
    learningRecordId: record.id,
    learnerUserId: record.learnerUserId,
    learnerName: record.learnerName,
    title,
    description,
    passMarkPercent,
    durationMinutes,
    maxAttempts,
    certificateEnabled,
    questionCount: validatedQuestions.length,
    totalMarks,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.examinations.unshift(exam);
  db.examinationQuestions.push(...validatedQuestions);

  addNotification(
    record.learnerUserId,
    'exam_assigned',
    'New examination assigned',
    `${profile.fullName} assigned "${title}" (${validatedQuestions.length} question${validatedQuestions.length === 1 ? '' : 's'}) for "${record.tutorialTitle}".`,
    '/profile/exams'
  );
  saveDb();

  res.status(201).json({ examination: { ...exam, questions: validatedQuestions } });
});

app.get('/api/examinations/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const exam = db.examinations.find((e) => e.id === req.params.id);
  if (!exam) {
    res.status(404).json({ error: 'Examination not found.' });
    return;
  }
  const isTutor = exam.tutorUserId === user.id;
  const isLearner = exam.learnerUserId === user.id;
  const isAdmin = user.role === 'admin';
  if (!isTutor && !isLearner && !isAdmin) {
    res.status(403).json({ error: 'You do not have access to this examination.' });
    return;
  }

  const rawQuestions = db.examinationQuestions
    .filter((q) => q.examinationId === exam.id)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const attempts = db.examinationAttempts.filter(
    (a) => a.examinationId === exam.id && a.learnerUserId === exam.learnerUserId
  );
  const myResults = db.examinationResults
    .filter((r) => r.examinationId === exam.id && r.learnerUserId === exam.learnerUserId)
    .sort((a, b) => b.attemptNumber - a.attemptNumber);

  // CRITICAL: Hide correct answers from learners BEFORE they submit (and while attempts remain without passing)
  const questions = rawQuestions.map((q) => {
    if (isTutor || isAdmin) return q;
    const { correctAnswer: _omit1, acceptableAnswers: _omit2, ...safeQ } = q;
    return safeQ;
  });

  res.json({
    examination: exam,
    questions,
    attemptsCount: attempts.length,
    results: myResults,
    bestResult: [...myResults].sort((a, b) => b.percentage - a.percentage)[0] || null,
  });
});

app.post('/api/examinations/:id/submit', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const exam = db.examinations.find((e) => e.id === req.params.id);
  if (!exam || exam.learnerUserId !== user.id) {
    res.status(403).json({ error: 'You are not assigned to this examination.' });
    return;
  }

  const previousAttempts = db.examinationAttempts.filter(
    (a) => a.examinationId === exam.id && a.learnerUserId === user.id
  );
  if (previousAttempts.length >= exam.maxAttempts) {
    res.status(400).json({ error: `You have reached the maximum number of attempts (${exam.maxAttempts}).` });
    return;
  }

  const questions = db.examinationQuestions
    .filter((q) => q.examinationId === exam.id)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const submittedMap = new Map<string, string>();
  const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  for (const item of rawAnswers) {
    if (item?.questionId && typeof item.answer === 'string') {
      submittedMap.set(String(item.questionId), safeText(item.answer, 300));
    }
  }

  // Server-side automated grading engine
  let score = 0;
  let maxScore = 0;
  const attemptAnswers: Array<{ questionId: string; answer: string }> = [];

  for (const q of questions) {
    const learnerAnswer = (submittedMap.get(q.id) || '').trim();
    attemptAnswers.push({ questionId: q.id, answer: learnerAnswer });
    maxScore += q.marks;

    const normalizedLearner = learnerAnswer.toLowerCase().replace(/\s+/g, ' ');
    const normalizedCorrect = (q.correctAnswer || '').trim().toLowerCase().replace(/\s+/g, ' ');

    if (q.type === 'objective') {
      if (normalizedLearner && normalizedLearner === normalizedCorrect) {
        score += q.marks;
      }
    } else {
      const acceptable = [
        normalizedCorrect,
        ...(q.acceptableAnswers || []).map((a) => a.trim().toLowerCase().replace(/\s+/g, ' ')),
      ].filter(Boolean);
      if (normalizedLearner && acceptable.includes(normalizedLearner)) {
        score += q.marks;
      }
    }
  }

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const passed = percentage >= exam.passMarkPercent;
  const nowIso = new Date().toISOString();
  const attemptNumber = previousAttempts.length + 1;
  const attemptId = generateId('att');

  db.examinationAttempts.push({
    id: attemptId,
    examinationId: exam.id,
    learnerUserId: user.id,
    attemptNumber,
    answers: attemptAnswers,
    startedAt: safeText(req.body?.startedAt, 40) || nowIso,
    submittedAt: nowIso,
  });

  const result = {
    id: generateId('res'),
    examinationId: exam.id,
    examinationTitle: exam.title,
    attemptId,
    learnerUserId: user.id,
    learnerName: user.fullName,
    tutorUserId: exam.tutorUserId,
    score,
    maxScore,
    percentage,
    passed,
    attemptNumber,
    gradedAt: nowIso,
  };
  db.examinationResults.unshift(result);

  addNotification(
    user.id,
    'exam_result',
    passed ? 'Examination passed!' : 'Examination graded',
    `You scored ${score}/${maxScore} (${percentage}%) on "${exam.title}". Status: ${passed ? 'Passed' : 'Not passed'}.`,
    '/profile/exams'
  );
  addNotification(
    exam.tutorUserId,
    'exam_result',
    `${user.fullName} completed "${exam.title}"`,
    `Score: ${score}/${maxScore} (${percentage}%) — ${passed ? 'Passed! You can now award an examination certificate.' : 'Did not meet pass mark.'}`,
    '/tutor/examinations'
  );
  saveDb();

  res.status(201).json({
    result,
    attemptsRemaining: Math.max(0, exam.maxAttempts - attemptNumber),
  });
});

// ---------- CERTIFICATES ----------
app.get('/api/tutor/certificates', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const certs = db.certificates
    .filter((c) => c.tutorUserId === req.user!.id)
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  res.json({ certificates: certs });
});

app.get('/api/learner/certificates', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const certs = db.certificates
    .filter((c) => c.learnerUserId === req.user!.id)
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  res.json({ certificates: certs });
});

app.get('/api/certificates/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const cert = db.certificates.find((c) => c.id === req.params.id);
  if (!cert) {
    res.status(404).json({ error: 'Certificate not found.' });
    return;
  }
  const user = req.user!;
  if (cert.learnerUserId !== user.id && cert.tutorUserId !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  res.json({ certificate: cert });
});

app.post('/api/tutor/certificates/award', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const profile = db.tutorProfiles.find((p) => p.userId === user.id);
  if (!profile || profile.status !== 'approved') {
    res.status(403).json({ error: 'Only approved tutors can award certificates.' });
    return;
  }

  const type = req.body?.type === 'manual' ? 'manual' : 'examination';
  const learnerUserId = safeText(req.body?.learnerUserId, 80);
  const tutorialTitle = safeText(req.body?.tutorialTitle, 160);
  const certificateTitle = safeText(req.body?.certificateTitle, 140) || (type === 'manual' ? 'Certificate of Participation' : 'Certificate of Achievement');
  const description = safeText(req.body?.description, 400);
  const organizationName = safeText(req.body?.organizationName, 140) || profile.organizationName || profile.fullName;
  const template = (['classic_blue', 'modern_minimal', 'executive_navy'].includes(req.body?.template)
    ? req.body.template
    : 'classic_blue') as Certificate['template'];

  const learner = db.users.find((u) => u.id === learnerUserId);
  if (!learner) {
    res.status(404).json({ error: 'Learner account not found.' });
    return;
  }
  // Ensure tutor is connected with this learner
  const connected = db.tutorLearnerConnections.some(
    (c) => c.tutorUserId === user.id && c.learnerUserId === learner.id && c.status === 'accepted'
  );
  if (!connected) {
    res.status(403).json({ error: 'You can only award certificates to learners connected in My Learners.' });
    return;
  }

  let examinationId: string | undefined;
  let examinationResultId: string | undefined;
  let resolvedTutorialTitle = tutorialTitle;

  if (type === 'examination') {
    examinationId = safeText(req.body?.examinationId, 80);
    const exam = db.examinations.find(
      (e) => e.id === examinationId && e.tutorUserId === user.id && e.learnerUserId === learner.id
    );
    if (!exam) {
      res.status(404).json({ error: 'Associated examination not found.' });
      return;
    }
    const passingResult = db.examinationResults
      .filter((r) => r.examinationId === exam.id && r.learnerUserId === learner.id && r.passed)
      .sort((a, b) => b.percentage - a.percentage)[0];
    if (!passingResult) {
      res.status(400).json({
        error: 'Examination-based certificates can only be awarded after the learner passes the examination.',
      });
      return;
    }
    examinationResultId = passingResult.id;
    resolvedTutorialTitle = resolvedTutorialTitle || exam.tutorialTitle;
  }

  if (!resolvedTutorialTitle) {
    res.status(400).json({ error: 'Course or tutorial name is required.' });
    return;
  }

  const logoUrl = req.body?.tutorLogoUrl !== undefined
    ? (isValidSafeImageUrl(req.body.tutorLogoUrl) ? req.body.tutorLogoUrl : undefined)
    : profile.logoUrl;
  const signatureUrl = req.body?.tutorSignatureUrl !== undefined
    ? (isValidSafeImageUrl(req.body.tutorSignatureUrl) ? req.body.tutorSignatureUrl : undefined)
    : profile.signatureUrl;

  const cert: Certificate = {
    id: generateId('cert'),
    certificateNumber: generateCertificateNumber(),
    type,
    status: 'valid',
    tutorUserId: user.id,
    tutorProfileId: profile.id,
    tutorName: profile.fullName,
    organizationName,
    tutorLogoUrl: logoUrl,
    tutorSignatureUrl: signatureUrl,
    learnerUserId: learner.id,
    learnerName: learner.fullName,
    tutorialId: safeText(req.body?.tutorialId, 80) || undefined,
    tutorialTitle: resolvedTutorialTitle,
    certificateTitle,
    description:
      description ||
      (type === 'manual'
        ? `Manually awarded by ${organizationName} via Grobaax in recognition of completing "${resolvedTutorialTitle}".`
        : `Awarded for completing "${resolvedTutorialTitle}" and passing the required assessment on Grobaax.`),
    template,
    examinationId,
    examinationResultId,
    issuedAt: new Date().toISOString(),
  };
  db.certificates.unshift(cert);

  addNotification(
    learner.id,
    'certificate_awarded',
    'You received a new certificate!',
    `${profile.fullName} awarded you "${certificateTitle}" for "${resolvedTutorialTitle}". Download your PDF or share the verification ID anytime.`,
    '/profile/certificates'
  );
  saveDb();

  res.status(201).json({ certificate: cert });
});

// ---------- ADMIN ROUTES (RBAC PROTECTED) ----------
app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const sweep = runSubscriptionLifecycleSweep();
  if (sweep.expiredSubscriptions.length > 0) {
    await Promise.all(sweep.expiredSubscriptions.map((s) => upsertSubscriptionToSupabase(s)));
  }
  const verifiedRevenue = db.payments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + p.amountNgn, 0);
  const manualRevenue = db.subscriptions
    .filter((s) => s.source === 'admin_manual' && !String(s.lastPaymentRef || '').startsWith('SEED-REF'))
    .reduce((sum, s) => sum + s.priceNgn, 0);

  res.json({
    metrics: {
      totalUsers: db.users.length,
      approvedTutors: db.tutorProfiles.filter((p) => p.status === 'approved').length,
      pendingApplications: db.tutorApplications.filter((a) => a.status === 'pending').length,
      activeSubscriptions: db.subscriptions.filter((s) => s.status === 'active' && s.planId !== 'plan_free' && new Date(s.expiresAt).getTime() > Date.now()).length,
      expiredSubscriptions: db.subscriptions.filter((s) => s.status === 'expired').length,
      publishedTutorials: db.tutorials.filter((t) => t.status === 'published').length,
      disabledTutorials: db.tutorials.filter((t) => t.status === 'inactive_expired' || t.status === 'suspended' || t.status === 'unpublished').length,
      totalExaminations: db.examinations.length,
      certificatesIssued: db.certificates.length,
      subscriptionRevenueNgn: verifiedRevenue + manualRevenue,
      openReports: db.reports.filter((r) => r.status === 'open').length,
    },
    pendingApplications: db.tutorApplications.filter((a) => a.status === 'pending').slice(0, 6),
    recentAuditLogs: db.auditLogs.slice(0, 8),
  });
});

app.get('/api/admin/tutor-applications', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const pendingApps = db.tutorApplications.filter((a) => a.status === 'pending');
  let autoApprovedAny = false;
  for (const pending of pendingApps) {
    const applicant = db.users.find((u) => u.id === pending.userId);
    const existingProfile = db.tutorProfiles.find((p) => p.userId === pending.userId);
    if (applicant?.status === 'suspended' || existingProfile?.status === 'suspended') continue;
    const approved = await autoApproveApplicationInSupabase(db, pending, applicant, req.supabaseAccessToken);
    if (approved.ok) autoApprovedAny = true;
  }
  if (autoApprovedAny) saveDb();
  const applications = [...db.tutorApplications].sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  );
  res.json({ applications });
});

app.post('/api/admin/tutor-applications/:id/review', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const application = db.tutorApplications.find((a) => a.id === req.params.id);
  if (!application) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  const decision = safeText(req.body?.decision, 20);
  const adminNote = safeText(req.body?.adminNote, 400);
  if (!['approved', 'rejected', 'suspended'].includes(decision)) {
    res.status(400).json({ error: 'Decision must be approved, rejected, or suspended.' });
    return;
  }

  const prevApp = { ...application };
  const nowIso = new Date().toISOString();
  application.status = decision as TutorApplication['status'];
  application.adminNote = adminNote;
  application.reviewedAt = nowIso;
  application.reviewedBy = req.user!.id;

  const applicant = db.users.find((u) => u.id === application.userId);
  const prevApplicantRole = applicant?.role;
  let profile = db.tutorProfiles.find((p) => p.userId === application.userId);
  const prevProfile = profile ? { ...profile } : null;
  let createdNewProfile = false;

  if (decision === 'approved') {
    if (!profile) {
      profile = {
        id: generateId('tprof'),
        userId: application.userId,
        fullName: application.fullName,
        avatarUrl: application.avatarUrl,
        phone: application.phone,
        whatsappNumber: application.whatsappNumber,
        state: application.state,
        lga: application.lga,
        city: application.city,
        location: application.location,
        educationLevels: application.educationLevel ? [application.educationLevel] : undefined,
        examTypes: application.examTypes,
        academicStatus: application.academicStatus,
        portfolioUrl: application.portfolioUrl,
        bio: application.bio,
        experience: application.experience,
        expertise: application.expertise,
        teachingMode: application.teachingMode,
        status: 'approved',
        organizationName: application.fullName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.tutorProfiles.unshift(profile);
      createdNewProfile = true;
    } else {
      profile.status = 'approved';
      profile.state = application.state || profile.state;
      profile.lga = application.lga || profile.lga;
      profile.city = application.city || profile.city;
      profile.location = application.location || profile.location;
      if (application.educationLevel && !(profile.educationLevels || []).includes(application.educationLevel)) {
        profile.educationLevels = [...(profile.educationLevels || []), application.educationLevel];
      }
      profile.examTypes = application.examTypes || profile.examTypes;
      profile.academicStatus = application.academicStatus || profile.academicStatus;
      profile.portfolioUrl = application.portfolioUrl || profile.portfolioUrl;
      profile.updatedAt = nowIso;
    }
    if (applicant && applicant.role === 'learner') {
      applicant.role = 'tutor';
    }
  } else if (decision === 'rejected') {
    if (profile) {
      profile.status = 'rejected';
      profile.updatedAt = nowIso;
    }
  } else if (decision === 'suspended' && profile) {
    profile.status = 'suspended';
    profile.updatedAt = nowIso;
  }

  // Persist directly to Supabase BEFORE responding so approvals survive refreshes & Vercel instances
  const appSave = await upsertTutorApplicationToSupabase(application, req.supabaseAccessToken);
  if (!appSave.ok) {
    Object.assign(application, prevApp);
    if (applicant && prevApplicantRole) applicant.role = prevApplicantRole;
    if (createdNewProfile && profile) {
      db.tutorProfiles = db.tutorProfiles.filter((p) => p.id !== profile!.id);
    } else if (profile && prevProfile) {
      Object.assign(profile, prevProfile);
    }
    res.status(500).json({ error: `Could not save application decision: ${appSave.error || 'Database error.'}` });
    return;
  }

  if (profile) {
    const profSave = await upsertTutorProfileToSupabase(profile, req.supabaseAccessToken);
    if (!profSave.ok) {
      Object.assign(application, prevApp);
      if (applicant && prevApplicantRole) applicant.role = prevApplicantRole;
      if (createdNewProfile) {
        db.tutorProfiles = db.tutorProfiles.filter((p) => p.id !== profile!.id);
      } else if (prevProfile) {
        Object.assign(profile, prevProfile);
      }
      res.status(500).json({ error: `Could not save tutor profile status: ${profSave.error || 'Database error.'}` });
      return;
    }
  }

  if (applicant && applicant.role !== prevApplicantRole) {
    await upsertProfileToSupabase(applicant, req.supabaseAccessToken);
  }

  if (decision === 'approved') {
    const notif = addNotification(
      application.userId,
      'application_approved',
      'Your tutor profile is approved!',
      'Welcome to the Grobaax tutor community. Open your Tutor Dashboard to set up your profile and add tutorials.',
      '/tutor'
    );
    await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  } else if (decision === 'rejected') {
    const notif = addNotification(
      application.userId,
      'application_rejected',
      'Update on your tutor application',
      `Your tutor application was not approved.${adminNote ? ` Note: ${adminNote}` : ''}`,
      '/profile'
    );
    await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  }

  addAuditLog(
    req.user!,
    `TUTOR_APPLICATION_${decision.toUpperCase()}`,
    'tutorApplication',
    application.id,
    `${application.fullName} marked as ${decision}. ${adminNote}`
  );
  saveDb();
  res.json({ application, profile: profile || null });
});

app.get('/api/admin/tutors', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const list = db.tutorProfiles.map((p) => ({
    ...p,
    hasActiveSubscription: Boolean(getActiveSubscription(p.userId)),
    tutorialCount: db.tutorials.filter((t) => t.tutorProfileId === p.id).length,
    publishedCount: db.tutorials.filter((t) => t.tutorProfileId === p.id && t.status === 'published').length,
  }));
  res.json({ tutors: list });
});

app.post('/api/admin/tutors/:profileId/status', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const profile = db.tutorProfiles.find((p) => p.id === req.params.profileId);
  if (!profile) {
    res.status(404).json({ error: 'Tutor profile not found.' });
    return;
  }
  const prevStatus = profile.status;
  const prevUpdatedAt = profile.updatedAt;
  const newStatus = req.body?.status === 'approved' ? 'approved' : 'suspended';
  profile.status = newStatus;
  profile.updatedAt = new Date().toISOString();

  const saved = await upsertTutorProfileToSupabase(profile, req.supabaseAccessToken);
  if (!saved.ok) {
    profile.status = prevStatus;
    profile.updatedAt = prevUpdatedAt;
    res.status(500).json({ error: `Could not update tutor status: ${saved.error || 'Database error.'}` });
    return;
  }

  // Keep latest matching tutor application status aligned when reactivating/suspending
  const latestApp = db.tutorApplications
    .filter((a) => a.userId === profile.userId)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())[0];
  if (latestApp && (newStatus === 'approved' || newStatus === 'suspended')) {
    latestApp.status = newStatus;
    latestApp.reviewedAt = profile.updatedAt;
    latestApp.reviewedBy = req.user!.id;
    await upsertTutorApplicationToSupabase(latestApp, req.supabaseAccessToken);
  }

  // Suspension overrides active subscription — immediately hides listings
  if (newStatus === 'suspended') {
    const notif = addNotification(
      profile.userId,
      'tutor_suspended',
      'Tutor account suspended',
      'Your tutor profile has been suspended by an administrator. Your listings are hidden until reactivated.',
      '/tutor'
    );
    await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  } else {
    const notif = addNotification(
      profile.userId,
      'tutor_reactivated',
      'Tutor account reactivated',
      'Your tutor profile has been reactivated. Open your Tutor Dashboard to manage your tutorials.',
      '/tutor'
    );
    await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  }

  addAuditLog(
    req.user!,
    newStatus === 'suspended' ? 'TUTOR_SUSPENDED' : 'TUTOR_REACTIVATED',
    'tutorProfile',
    profile.id,
    `${profile.fullName} set to ${newStatus}.`
  );
  saveDb();
  res.json({ profile });
});

app.get('/api/admin/tutorials', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshTutorialsFromSupabase(db);
  const list = db.tutorials.map((t) => {
    const profile = db.tutorProfiles.find((p) => p.id === t.tutorProfileId);
    return {
      ...t,
      tutorName: profile?.fullName || 'Unknown tutor',
      tutorStatus: profile?.status || 'pending',
    };
  });
  res.json({ tutorials: list });
});

app.post('/api/admin/tutorials/:id/status', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshTutorialsFromSupabase(db);
  const tut = db.tutorials.find((t) => t.id === req.params.id);
  if (!tut) {
    res.status(404).json({ error: 'Tutorial not found.' });
    return;
  }
  const action = safeText(req.body?.status, 20);
  const note = safeText(req.body?.note, 300);
  if (action === 'delete') {
    await deleteSupabaseRow('tutorials', tut.id, req.supabaseAccessToken);
    db.tutorials = db.tutorials.filter((t) => t.id !== tut.id);
    addAuditLog(req.user!, 'TUTORIAL_DELETED', 'tutorial', tut.id, `Removed "${tut.title}". ${note}`);
    saveDb();
    res.json({ deleted: true });
    return;
  }
  if (!['published', 'unpublished', 'suspended'].includes(action)) {
    res.status(400).json({ error: 'Invalid status action.' });
    return;
  }
  const previousStatus = tut.status;
  const previousNote = tut.adminFlagNote;
  const previousUpdatedAt = tut.updatedAt;
  tut.status = action as Tutorial['status'];
  if (note) tut.adminFlagNote = note;
  tut.updatedAt = new Date().toISOString();

  const persisted = await upsertTutorialToSupabase(tut, req.supabaseAccessToken);
  if (!persisted.ok) {
    tut.status = previousStatus;
    tut.adminFlagNote = previousNote;
    tut.updatedAt = previousUpdatedAt;
    res.status(500).json({ error: `Could not update tutorial status: ${persisted.error || 'Please try again.'}` });
    return;
  }

  addAuditLog(req.user!, `TUTORIAL_${action.toUpperCase()}`, 'tutorial', tut.id, `"${tut.title}" set to ${action}. ${note}`);
  saveDb();
  res.json({ tutorial: tut });
});

app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  res.json({ users: db.users.map((u) => toPublicUser(u)) });
});

app.post('/api/admin/users/:id/status', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.role === 'admin') {
    res.status(400).json({ error: 'Admin accounts cannot be suspended here.' });
    return;
  }
  const prevStatus = target.status;
  target.status = req.body?.status === 'suspended' ? 'suspended' : 'active';

  const saved = await upsertProfileToSupabase(target, req.supabaseAccessToken);
  if (!saved.ok) {
    target.status = prevStatus;
    res.status(500).json({ error: `Could not update account status: ${saved.error || 'Database error.'}` });
    return;
  }

  addAuditLog(req.user!, `USER_${target.status.toUpperCase()}`, 'user', target.id, `${target.email} set to ${target.status}.`);
  saveDb();
  res.json({ user: toPublicUser(target) });
});

app.get('/api/admin/subscriptions', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const sweep = runSubscriptionLifecycleSweep();
  if (sweep.expiredSubscriptions.length > 0) {
    await Promise.all(sweep.expiredSubscriptions.map((s) => upsertSubscriptionToSupabase(s)));
  }
  const list = db.subscriptions.map((s) => {
    const profile = db.tutorProfiles.find((p) => p.userId === s.tutorUserId);
    return { ...s, tutorName: profile?.fullName || 'Unknown' };
  });
  res.json({ subscriptions: list });
});

app.post('/api/admin/subscriptions/manual', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const tutorUserId = safeText(req.body?.tutorUserId, 80);
  const action = req.body?.action === 'deactivate' ? 'deactivate' : 'activate';
  const planId = safeText(req.body?.planId, 80);
  const note = safeText(req.body?.note, 300);

  const profile = db.tutorProfiles.find((p) => p.userId === tutorUserId || p.id === tutorUserId);
  if (!profile) {
    res.status(404).json({ error: 'Tutor profile not found.' });
    return;
  }
  const nowIso = new Date().toISOString();

  if (action === 'deactivate') {
    const updatedSubs: typeof db.subscriptions = [];
    for (const sub of db.subscriptions) {
      if (sub.tutorUserId === profile.userId && sub.status === 'active') {
        sub.status = 'expired';
        sub.updatedAt = nowIso;
        updatedSubs.push(sub);
      }
    }
    await Promise.all(updatedSubs.map((s) => upsertSubscriptionToSupabase(s, req.supabaseAccessToken)));
    addAuditLog(
      req.user!,
      'SUBSCRIPTION_MANUAL_DEACTIVATE',
      'subscription',
      profile.userId,
      `Manually moved ${profile.fullName} to Free plan. ${note}`
    );
    saveDb();
    res.json({ ok: true });
    return;
  }

  const plan = db.subscriptionPlans.find((p) => p.id === planId) || db.subscriptionPlans.find((p) => Number(p.priceNgn) > 0) || db.subscriptionPlans[0];
  if (!plan) {
    res.status(400).json({ error: 'No subscription plan available.' });
    return;
  }
  if (plan.id === 'plan_free' || Number(plan.priceNgn) <= 0) {
    const expiredSubs: typeof db.subscriptions = [];
    for (const sub of db.subscriptions) {
      if (sub.tutorUserId === profile.userId && sub.status === 'active') {
        sub.status = 'expired';
        sub.updatedAt = nowIso;
        expiredSubs.push(sub);
      }
    }
    await Promise.all(expiredSubs.map((s) => upsertSubscriptionToSupabase(s, req.supabaseAccessToken)));
    addAuditLog(
      req.user!,
      'SUBSCRIPTION_MANUAL_FREE',
      'subscription',
      profile.userId,
      `Moved ${profile.fullName} to Free plan. ${note}`
    );
    saveDb();
    res.json({ ok: true, movedToFree: true });
    return;
  }
  const cancelledSubs: typeof db.subscriptions = [];
  for (const sub of db.subscriptions) {
    if (sub.tutorUserId === profile.userId && sub.status === 'active') {
      sub.status = 'cancelled';
      sub.updatedAt = nowIso;
      cancelledSubs.push(sub);
    }
  }
  const durationDays = Math.max(1, Math.round(Number(plan.durationDays) || 30));
  const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
  const sub = {
    id: generateId('sub'),
    tutorUserId: profile.userId,
    tutorProfileId: profile.id,
    planId: plan.id,
    planName: plan.name,
    billingCycle: plan.billingCycle,
    priceNgn: plan.priceNgn,
    maxTutorials: Math.max(1, plan.maxTutorials || 5),
    status: 'active' as const,
    startedAt: nowIso,
    expiresAt,
    lastPaymentRef: `ADMIN-MANUAL-${Date.now()}`,
    source: 'admin_manual' as const,
    remindersSent: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.subscriptions.unshift(sub);
  await Promise.all([
    ...cancelledSubs.map((s) => upsertSubscriptionToSupabase(s, req.supabaseAccessToken)),
    upsertSubscriptionToSupabase(sub, req.supabaseAccessToken),
  ]);
  const reactivatedCount = reactivateEligibleTutorTutorials(profile.userId);
  const notif = addNotification(
    profile.userId,
    'subscription_activated',
    'Subscription activated by admin',
    `Your ${plan.name} plan is active until ${new Date(expiresAt).toLocaleDateString()}.${reactivatedCount > 0 ? ` ${reactivatedCount} tutorial(s) reactivated.` : ''}`,
    '/tutor/subscription'
  );
  await insertNotificationToSupabase(notif, req.supabaseAccessToken);
  addAuditLog(
    req.user!,
    'SUBSCRIPTION_MANUAL_ACTIVATE',
    'subscription',
    sub.id,
    `Manually activated ${plan.name} for ${profile.fullName}. ${note}`
  );
  saveDb();
  res.json({ subscription: sub, reactivatedCount });
});

app.get('/api/admin/payments', requireAdmin, (_req, res) => {
  const db = getDb();
  const payments = db.payments.map((p) => {
    const user = db.users.find((u) => u.id === p.tutorUserId);
    return { ...p, tutorName: user?.fullName || 'Unknown', tutorEmail: user?.email || '' };
  });
  res.json({ payments });
});

app.get('/api/admin/plans', requireAdmin, async (_req, res) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  await refreshSubscriptionPlansFromSupabase(db);
  res.json({
    plans: db.subscriptionPlans
      .slice()
      .sort((a, b) => Number(a.priceNgn) - Number(b.priceNgn)),
  });
});

app.post('/api/admin/plans', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  const name = safeText(req.body?.name, 80);
  const billingCycle = (['monthly', 'quarterly', 'annual'].includes(req.body?.billingCycle)
    ? req.body.billingCycle
    : 'monthly') as BillingCycle;
  const parsedPrice = Number(req.body?.priceNgn);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 100) {
    res.status(400).json({ error: 'Please enter a valid price of at least ₦100.' });
    return;
  }
  const priceNgn = Math.round(parsedPrice);
  const durationDays = Math.max(1, Math.round(Number(req.body?.durationDays) || 30));
  const maxTutorials = Math.max(1, Math.min(1000, Math.round(Number(req.body?.maxTutorials) || 5)));
  const features = safeStringList(req.body?.features, 10, 120);
  const isActive = req.body?.isActive !== false;
  const isRecommended = Boolean(req.body?.isRecommended);

  if (!name) {
    res.status(400).json({ error: 'Plan name is required.' });
    return;
  }
  const nowIso = new Date().toISOString();
  const plan = {
    id: generateId('plan'),
    name,
    billingCycle,
    priceNgn,
    durationDays,
    maxTutorials,
    features: features.length ? features : [`List up to ${maxTutorials} different tutorials in ${durationDays} days`],
    isActive,
    isRecommended,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.subscriptionPlans.push(plan);
  const cloudSave = await upsertSubscriptionPlanToSupabase(plan, req.supabaseAccessToken);
  if (!cloudSave.ok) {
    db.subscriptionPlans = db.subscriptionPlans.filter((p) => p.id !== plan.id);
    res.status(502).json({ error: `Could not save plan to database: ${cloudSave.error}` });
    return;
  }
  addAuditLog(req.user!, 'PLAN_CREATED', 'subscriptionPlan', plan.id, `Created plan ${name} (₦${priceNgn}, ${maxTutorials} tutorials / ${durationDays} days).`);
  saveDb();
  res.status(201).json({ plan });
});

app.put('/api/admin/plans/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  await refreshSubscriptionPlansFromSupabase(db);
  const plan = db.subscriptionPlans.find((p) => p.id === req.params.id);
  if (!plan) {
    res.status(404).json({ error: 'Plan not found.' });
    return;
  }
  const prevSnapshot = { ...plan, features: [...plan.features] };
  if (typeof req.body?.name === 'string' && req.body.name.trim()) plan.name = safeText(req.body.name, 80);
  if (['monthly', 'quarterly', 'annual'].includes(req.body?.billingCycle)) plan.billingCycle = req.body.billingCycle;
  if (req.body?.priceNgn !== undefined) {
    const parsedPrice = Number(req.body.priceNgn);
    const isFreePlan = plan.id === 'plan_free';
    if (!Number.isFinite(parsedPrice) || (isFreePlan ? parsedPrice < 0 : parsedPrice < 100)) {
      res.status(400).json({
        error: isFreePlan
          ? 'Free plan price must be ₦0 or higher.'
          : 'Please enter a valid price of at least ₦100.',
      });
      return;
    }
    plan.priceNgn = Math.round(parsedPrice);
  }
  if (req.body?.durationDays !== undefined) {
    const parsedDuration = Number(req.body.durationDays);
    if (!Number.isFinite(parsedDuration) || parsedDuration < 1) {
      res.status(400).json({ error: 'Duration must be at least 1 day.' });
      return;
    }
    plan.durationDays = Math.round(parsedDuration);
  }
  if (req.body?.maxTutorials !== undefined) {
    const parsedMax = Number(req.body.maxTutorials);
    if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 1000) {
      res.status(400).json({ error: 'Tutorial limit must be between 1 and 1000.' });
      return;
    }
    plan.maxTutorials = Math.round(parsedMax);
  }
  if (req.body?.features !== undefined) {
    plan.features = safeStringList(req.body.features, 10, 120);
  }
  if (req.body?.isActive !== undefined) plan.isActive = Boolean(req.body.isActive);
  if (req.body?.isRecommended !== undefined) plan.isRecommended = Boolean(req.body.isRecommended);
  plan.updatedAt = new Date().toISOString();

  const cloudSave = await upsertSubscriptionPlanToSupabase(plan, req.supabaseAccessToken);
  if (!cloudSave.ok) {
    Object.assign(plan, prevSnapshot);
    res.status(502).json({ error: `Could not save plan update to database: ${cloudSave.error}` });
    return;
  }

  addAuditLog(req.user!, 'PLAN_UPDATED', 'subscriptionPlan', plan.id, `Updated plan ${plan.name} (₦${plan.priceNgn}, ${plan.maxTutorials || 5} tutorials / ${plan.durationDays} days).`);
  saveDb();
  res.json({ plan });
});

app.get('/api/admin/examinations', requireAdmin, (_req, res) => {
  const db = getDb();
  const examinations = db.examinations.map((e) => ({
    ...e,
    attemptsCount: db.examinationAttempts.filter((a) => a.examinationId === e.id).length,
    bestResult: db.examinationResults
      .filter((r) => r.examinationId === e.id)
      .sort((a, b) => b.percentage - a.percentage)[0] || null,
  }));
  res.json({ examinations });
});

app.get('/api/admin/certificates', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({ certificates: db.certificates });
});

app.post('/api/admin/certificates/:id/revoke', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const cert = db.certificates.find((c) => c.id === req.params.id);
  if (!cert) {
    res.status(404).json({ error: 'Certificate not found.' });
    return;
  }
  const reason = safeText(req.body?.reason, 300) || 'Revoked by administrator review.';
  cert.status = 'revoked';
  cert.revokedAt = new Date().toISOString();
  cert.revokeReason = reason;
  addNotification(
    cert.learnerUserId,
    'certificate_revoked',
    'Certificate status updated',
    `Certificate ${cert.certificateNumber} for "${cert.tutorialTitle}" has been revoked. Reason: ${reason}`,
    '/profile/certificates'
  );
  addAuditLog(req.user!, 'CERTIFICATE_REVOKED', 'certificate', cert.id, `Revoked ${cert.certificateNumber}. ${reason}`);
  saveDb();
  res.json({ certificate: cert });
});

app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({ reports: db.reports });
});

app.post('/api/admin/reports/:id/resolve', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const report = db.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  report.status = req.body?.status === 'reviewed' ? 'reviewed' : 'resolved';
  report.adminNote = safeText(req.body?.adminNote, 300);
  report.resolvedAt = new Date().toISOString();
  addAuditLog(req.user!, 'REPORT_RESOLVED', 'report', report.id, `Marked report ${report.id} as ${report.status}.`);
  saveDb();
  res.json({ report });
});

app.get('/api/admin/categories', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({ categories: db.categories });
});

app.post('/api/admin/categories', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const name = safeText(req.body?.name, 80);
  const description = safeText(req.body?.description, 200);
  const iconName = safeText(req.body?.iconName, 30) || 'book';
  const isPopular = Boolean(req.body?.isPopular);
  if (!name) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    res.status(409).json({ error: 'Category already exists.' });
    return;
  }
  const cat = {
    id: generateId('cat'),
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    description: description || `Lessons in ${name}`,
    iconName,
    isPopular,
    createdAt: new Date().toISOString(),
  };
  db.categories.push(cat);
  addAuditLog(req.user!, 'CATEGORY_CREATED', 'category', cat.id, `Added category ${name}.`);
  saveDb();
  res.status(201).json({ category: cat });
});

app.delete('/api/admin/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const catId = String(req.params.id);
  db.categories = db.categories.filter((c) => c.id !== catId);
  addAuditLog(req.user!, 'CATEGORY_DELETED', 'category', catId, `Deleted category ${catId}.`);
  saveDb();
  void deleteSupabaseRow('categories', catId, req.supabaseAccessToken);
  res.json({ ok: true });
});

// Admin CRUD: Subjects
app.get('/api/admin/subjects', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({ subjects: db.subjects || [] });
});

app.post('/api/admin/subjects', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const name = safeText(req.body?.name, 80);
  const validLevels: EducationLevel[] = ['primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational'];
  const educationLevel = validLevels.includes(req.body?.educationLevel) ? req.body.educationLevel : 'secondary_school';
  if (!name) {
    res.status(400).json({ error: 'Subject name is required.' });
    return;
  }
  const item = { id: generateId('sub'), name, educationLevel, createdAt: new Date().toISOString() };
  db.subjects = db.subjects || [];
  db.subjects.push(item);
  addAuditLog(req.user!, 'SUBJECT_CREATED', 'subject', item.id, `Added subject ${name} (${educationLevel}).`);
  saveDb();
  res.status(201).json({ subject: item });
});

app.delete('/api/admin/subjects/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const subId = String(req.params.id);
  db.subjects = (db.subjects || []).filter((s) => s.id !== subId);
  saveDb();
  void deleteSupabaseRow('subjects', subId, req.supabaseAccessToken);
  res.json({ ok: true });
});

// Admin CRUD: Exam Types
app.get('/api/admin/exam-types', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({ examTypes: db.examTypes || [] });
});

app.post('/api/admin/exam-types', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const name = safeText(req.body?.name, 60);
  const fullTitle = safeText(req.body?.fullTitle, 100) || `${name} Preparation`;
  const description = safeText(req.body?.description, 220) || `Exam preparation tutoring for ${name}.`;
  if (!name) {
    res.status(400).json({ error: 'Exam type name is required.' });
    return;
  }
  const item = { id: generateId('ext'), name, fullTitle, description, createdAt: new Date().toISOString() };
  db.examTypes = db.examTypes || [];
  db.examTypes.push(item);
  addAuditLog(req.user!, 'EXAM_TYPE_CREATED', 'examType', item.id, `Added exam type ${name}.`);
  saveDb();
  res.status(201).json({ examType: item });
});

app.delete('/api/admin/exam-types/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const extId = String(req.params.id);
  db.examTypes = (db.examTypes || []).filter((e) => e.id !== extId);
  saveDb();
  void deleteSupabaseRow('exam_types', extId, req.supabaseAccessToken);
  res.json({ ok: true });
});

app.get('/api/admin/settings', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshPlatformSettingsFromSupabase(db);
  const paystack = getPaystackStatus();
  res.json({
    settings: {
      ...db.settings,
      paystackConfigured: paystack.configured,
    },
  });
});

app.put('/api/admin/settings', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  const prevSettings = { ...db.settings };
  if (typeof req.body?.platformName === 'string' && req.body.platformName.trim()) {
    db.settings.platformName = safeText(req.body.platformName, 60);
  }
  if (typeof req.body?.slogan === 'string' && req.body.slogan.trim()) {
    db.settings.slogan = safeText(req.body.slogan, 140);
  }
  if (typeof req.body?.supportEmail === 'string') {
    const email = safeEmail(req.body.supportEmail);
    if (email) db.settings.supportEmail = email;
  }
  if (req.body?.supportWhatsapp !== undefined) {
    db.settings.supportWhatsapp = safeText(req.body.supportWhatsapp, 180);
  }
  if (req.body?.supportTelegram !== undefined) {
    db.settings.supportTelegram = safeText(req.body.supportTelegram, 180);
  }
  if (req.body?.supportPhone !== undefined) {
    db.settings.supportPhone = safeText(req.body.supportPhone, 40);
  }
  if (req.body?.supportHours !== undefined) {
    db.settings.supportHours = safeText(req.body.supportHours, 120);
  }
  if (req.body?.allowReapplyAfterRejection !== undefined) {
    db.settings.allowReapplyAfterRejection = Boolean(req.body.allowReapplyAfterRejection);
  }

  const saved = await upsertSettingsToSupabase(db.settings, req.supabaseAccessToken);
  if (!saved.ok) {
    db.settings = prevSettings;
    res.status(500).json({ error: `Could not save settings: ${saved.error || 'Database error.'}` });
    return;
  }

  const configuredChannels = [
    db.settings.supportEmail ? 'Email' : null,
    db.settings.supportWhatsapp ? 'WhatsApp' : null,
    db.settings.supportTelegram ? 'Telegram' : null,
    db.settings.supportPhone ? 'Phone' : null,
    db.settings.supportHours ? 'Hours' : null,
  ].filter(Boolean);
  addAuditLog(
    req.user!,
    'SETTINGS_UPDATED',
    'settings',
    'platform',
    `Updated platform and contact settings (channels set: ${configuredChannels.length ? configuredChannels.join(', ') : 'none'}).`
  );
  saveDb({ skipSync: true });
  const paystack = getPaystackStatus();
  res.json({
    settings: {
      ...db.settings,
      paystackConfigured: paystack.configured,
    },
  });
});

app.get('/api/admin/audit-logs', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({ auditLogs: db.auditLogs.slice(0, 200) });
});

app.post('/api/admin/run-expiry-sweep', requireAdmin, async (req: AuthedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const db = getDb();
  await refreshAdminCoreDataFromSupabase(db);
  const result = runSubscriptionLifecycleSweep();
  if (result.expiredSubscriptions.length > 0) {
    await Promise.all(
      result.expiredSubscriptions.map((s) => upsertSubscriptionToSupabase(s, req.supabaseAccessToken))
    );
  }
  addAuditLog(
    req.user!,
    'EXPIRY_SWEEP_RUN',
    'subscription',
    'all',
    `Expired: ${result.expiredCount}, Reminders: ${result.remindersSentCount}`
  );
  saveDb();
  res.json({ expiredCount: result.expiredCount, remindersSentCount: result.remindersSentCount });
});

// Unknown API routes return clean JSON 404
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

function getPublicSiteOrigin(req: express.Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : req.protocol || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`.replace(/\/+$/, '');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

app.get('/robots.txt', (req, res) => {
  const origin = getPublicSiteOrigin(req);
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Allow: /about',
    'Allow: /search',
    'Allow: /tutorials/',
    'Allow: /tutors/',
    'Allow: /verify',
    'Disallow: /api/',
    'Disallow: /admin',
    'Disallow: /tutor/',
    'Disallow: /profile',
    'Disallow: /auth',
    'Disallow: /notifications',
    'Disallow: /exams/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ];
  res.type('text/plain').send(lines.join('\n'));
});

app.get('/sitemap.xml', (req, res) => {
  const origin = getPublicSiteOrigin(req);
  const db = getDb();
  const visibleTutorials = getPublicVisibleTutorials();

  interface SitemapEntry {
    loc: string;
    lastmod?: string;
    changefreq: 'daily' | 'weekly' | 'monthly';
    priority: string;
  }

  const today = new Date().toISOString().slice(0, 10);
  const entries: SitemapEntry[] = [
    { loc: `${origin}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/search`, lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/about`, lastmod: today, changefreq: 'monthly', priority: '0.7' },
    { loc: `${origin}/verify`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
  ];

  // Key academic level and Nigerian school exam landing searches
  for (const level of ['primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational']) {
    entries.push({
      loc: `${origin}/search?level=${encodeURIComponent(level)}`,
      lastmod: today,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }
  for (const exam of db.examTypes) {
    entries.push({
      loc: `${origin}/search?exam=${encodeURIComponent(exam.name)}`,
      lastmod: today,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  // Live published tutorials on paid plans (exclude Free locked previews)
  const paidVisibleTutorials = visibleTutorials.filter((t) => t.isPaidPlan);
  for (const tutorial of paidVisibleTutorials) {
    const lastmod = (tutorial.updatedAt || tutorial.createdAt || today).slice(0, 10);
    entries.push({
      loc: `${origin}/tutorials/${encodeURIComponent(tutorial.id)}`,
      lastmod,
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  // Approved, non-suspended tutors with active paid subscriptions
  const activeProfileIds = new Set(paidVisibleTutorials.map((t) => t.tutorProfileId));
  for (const profile of db.tutorProfiles) {
    if (profile.status !== 'approved') continue;
    const owner = db.users.find((u) => u.id === profile.userId);
    if (owner?.status === 'suspended') continue;
    if (!activeProfileIds.has(profile.id) && !getActiveSubscription(profile.userId)) continue;
    const lastmod = (profile.updatedAt || profile.createdAt || today).slice(0, 10);
    entries.push({
      loc: `${origin}/tutors/${encodeURIComponent(profile.id)}`,
      lastmod,
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  const xmlBody = entries
    .map((e) =>
      [
        '  <url>',
        `    <loc>${escapeXml(e.loc)}</loc>`,
        e.lastmod ? `    <lastmod>${escapeXml(e.lastmod)}</lastmod>` : '',
        `    <changefreq>${e.changefreq}</changefreq>`,
        `    <priority>${e.priority}</priority>`,
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlBody}\n</urlset>\n`;
  res.type('application/xml').send(xml);
});

// Idempotent backend initialization (works both on persistent Node servers & Vercel serverless cold starts)
let backendInitPromise: Promise<void> | null = null;

export function initializeBackend(): Promise<void> {
  if (backendInitPromise) return backendInitPromise;
  backendInitPromise = (async () => {
    ensureDirectories();
    const db = getDb();
    purgeAllMockUserData();
    const restoredProfiles = restoreOrphanedApprovedTutorProfiles();
    if (restoredProfiles > 0) {
      console.log(`Restored ${restoredProfiles} approved tutor profile(s) from application records.`);
    }
    enforceSingleAdminUid(ALLOWED_ADMIN_SUPABASE_UID);
    ensureEducationalTaxonomyAndLocations();
    ensureStarterAndProPlans();
    runSubscriptionLifecycleSweep();

    // Wire automatic write-through persistence to Supabase PostgreSQL whenever tables are live
    registerDbSaveListener((snapshot) => {
      const token = requestAuthStore.getStore()?.supabaseAccessToken;
      scheduleSupabaseSync(snapshot, token);
    });

    const syncFromCloud = async () => {
      try {
        const hydration = await hydrateFromSupabaseIfAvailable(db);
        if (hydration.hydrated && hydration.mergedCount > 0) {
          restoreOrphanedApprovedTutorProfiles();
          ensureStarterAndProPlans();
          const pendingOnBoot = db.tutorApplications.filter((a) => a.status === 'pending');
          for (const pending of pendingOnBoot) {
            const applicant = db.users.find((u) => u.id === pending.userId);
            const existingProfile = db.tutorProfiles.find((p) => p.userId === pending.userId);
            if (applicant?.status === 'suspended' || existingProfile?.status === 'suspended') continue;
            await autoApproveApplicationInSupabase(db, pending, applicant);
          }
          const bootSweep = runSubscriptionLifecycleSweep();
          if (bootSweep.expiredSubscriptions.length > 0) {
            await Promise.all(bootSweep.expiredSubscriptions.map((s) => upsertSubscriptionToSupabase(s)));
          }
          saveDb({ skipSync: true });
          console.log(`Hydrated ${hydration.mergedCount} record(s) from Supabase PostgreSQL.`);
        } else if (!hydration.hydrated && process.env.VERCEL) {
          // Allow the next serverless request to retry hydration if Supabase was briefly unreachable
          backendInitPromise = null;
        }
        const schemaStatus = await checkSupabaseSchemaReady(false);
        if (schemaStatus.tablesReady) {
          console.log(`Supabase PostgreSQL persistence active (${schemaStatus.storageMode}).`);
          if (schemaStatus.hasServerKey) {
            if (!process.env.VERCEL) {
              await syncDatabaseToSupabase(db);
            }
            const bucket = await ensureMediaBucket();
            if (bucket.ok) {
              console.log('Supabase Storage bucket ready for permanent image uploads.');
            } else if (bucket.error) {
              console.warn('Supabase Storage bucket check:', bucket.error);
            }
          }
        } else if (schemaStatus.configured) {
          console.log(
            `Supabase connected — waiting for supabase/schema.sql (${schemaStatus.missingTables.length} table(s) not yet created). Local atomic mirror is active.`
          );
        }
      } catch {
        if (process.env.VERCEL) {
          backendInitPromise = null;
        }
        // Never block server startup if Supabase is unreachable
      }
    };

    if (process.env.VERCEL) {
      // On serverless cold starts, hydrate from Supabase before handling the first API request
      await syncFromCloud();
    } else {
      void syncFromCloud();
    }
  })();

  return backendInitPromise;
}

export { app };

// Boot & Vite middleware / static serving (skipped inside Vercel serverless)
async function startServer() {
  await initializeBackend();

  // Automated subscription lifecycle scheduler (runs every 60 seconds)
  setInterval(() => {
    try {
      runSubscriptionLifecycleSweep();
    } catch {
      // Keep scheduler resilient
    }
  }, 60 * 1000).unref();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Grobaax server running on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}
