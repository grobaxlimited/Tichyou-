import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

/**
 * Single authorized Grobaax administrator Supabase Auth UID.
 * No other user account may access admin login or admin endpoints.
 */
export const ALLOWED_ADMIN_SUPABASE_UID = 'a748c38c-3f2e-428d-bbd9-4ebedfd08907';

export function isAllowedAdminUid(uid: string | undefined | null): boolean {
  if (!uid) return false;
  return uid.trim().toLowerCase() === ALLOWED_ADMIN_SUPABASE_UID.toLowerCase();
}

export interface SupabaseEnvStatus {
  configured: boolean;
  hasUrl: boolean;
  hasPublishableKey: boolean;
  urlValid: boolean;
  keyRejectedAsSecret: boolean;
  missingVars: string[];
  error?: string;
}

export interface SupabaseConnectionCheck {
  configured: boolean;
  connected: boolean;
  authReachable: boolean;
  restReachable: boolean;
  authStatusCode: number | null;
  restStatusCode: number | null;
  missingVars: string[];
  checkedAt: string;
  error?: string;
}

function normalizeUrl(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .replace(/^(?:VITE_|NEXT_PUBLIC_)?SUPABASE_URL\s*=\s*/i, '')
    .trim()
    .replace(/\/+$/, '');
}

function normalizeKey(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .replace(/^(?:VITE_|NEXT_PUBLIC_)?SUPABASE_(?:PUBLISHABLE|ANON)_KEY\s*=\s*/i, '')
    .trim();
}

export function isValidSupabaseUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Guardrail to ensure a server-only secret or service-role key is never
 * accidentally placed in SUPABASE_PUBLISHABLE_KEY or returned to browsers.
 */
export function isLikelySecretKey(key: string): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
      const payload = JSON.parse(payloadJson) as { role?: string };
      if (payload?.role === 'service_role') return true;
    } catch {
      // Non-JWT publishable key format (e.g. sb_publishable_...) is allowed.
    }
  }
  return false;
}

function diagnoseInvalidUrl(rawUrl: string): string {
  const looksMultiLine = /[\r\n]/.test(rawUrl);
  if (looksMultiLine) {
    return 'SUPABASE_URL contains multiple lines. Paste only the single URL: https://<project-ref>.supabase.co.';
  }
  if (/^['"“”‘’].*['"“”‘’]$/.test(rawUrl)) {
    return 'SUPABASE_URL is wrapped in quotes. Remove the quotes and enter only https://<project-ref>.supabase.co.';
  }
  if (/^SUPABASE_URL\s*=/i.test(rawUrl)) {
    return 'SUPABASE_URL includes the variable name prefix ("SUPABASE_URL="). Enter only the URL itself.';
  }
  if (rawUrl.startsWith('sb_publishable_') || rawUrl.startsWith('sb_secret_') || rawUrl.startsWith('eyJ')) {
    return 'SUPABASE_URL looks like a Supabase API key instead of a URL. It may be swapped with SUPABASE_PUBLISHABLE_KEY.';
  }
  if (/^postgresql?:\/\//i.test(rawUrl) || /^postgres:/i.test(rawUrl) || /db\.[a-z0-9-]+\.supabase\.co/i.test(rawUrl)) {
    return 'SUPABASE_URL contains a PostgreSQL database address or connection string. Use the HTTPS Project URL instead: https://<project-ref>.supabase.co (no "db." prefix, no password, no :5432 port).';
  }
  if (/supabase\.com\/dashboard/i.test(rawUrl)) {
    return 'SUPABASE_URL is a Supabase dashboard page link. Use the Project API URL instead: https://<project-ref>.supabase.co.';
  }
  if (/^[a-z0-9]{15,30}$/i.test(rawUrl)) {
    return 'SUPABASE_URL appears to be only a project ID/ref (or short key) without https:// and .supabase.co.';
  }
  if (/^(MY_|YOUR_|<|\[)/i.test(rawUrl) || /placeholder/i.test(rawUrl)) {
    return 'SUPABASE_URL still contains a placeholder value instead of your real Supabase Project URL.';
  }
  if (/^[a-z0-9-]+\.supabase\.co(\/.*)?$/i.test(rawUrl)) {
    return 'SUPABASE_URL is missing the "https://" prefix. Enter https://<project-ref>.supabase.co.';
  }
  if (/^ht+p?s?:?\/*/i.test(rawUrl) && !/^https?:\/\//i.test(rawUrl)) {
    return 'SUPABASE_URL has a typo in the "https://" prefix. It must start with exactly https://.';
  }
  if (/https?:\/\/[^\s]+/i.test(rawUrl) && !/^https?:\/\//i.test(rawUrl)) {
    return 'SUPABASE_URL has extra text or characters before "https://". Remove everything before https:// and keep only https://<project-ref>.supabase.co.';
  }
  if (/^http:\/\//i.test(rawUrl)) {
    return 'SUPABASE_URL must use https:// (not http://) for hosted Supabase projects.';
  }
  if (/\s/.test(rawUrl)) {
    return 'SUPABASE_URL contains unexpected spaces inside the value.';
  }
  if (!/^https?:\/\//i.test(rawUrl)) {
    return 'SUPABASE_URL must start with https:// (for example, https://<project-ref>.supabase.co).';
  }
  return 'SUPABASE_URL must be a valid https:// Supabase project URL.';
}

export function getSupabaseEnvStatus(): SupabaseEnvStatus {
  const url = normalizeUrl(process.env.SUPABASE_URL);
  const key = normalizeKey(process.env.SUPABASE_PUBLISHABLE_KEY);
  const missingVars: string[] = [];

  if (!url) missingVars.push('SUPABASE_URL');
  if (!key) missingVars.push('SUPABASE_PUBLISHABLE_KEY');

  if (missingVars.length > 0) {
    return {
      configured: false,
      hasUrl: Boolean(url),
      hasPublishableKey: Boolean(key),
      urlValid: url ? isValidSupabaseUrl(url) : false,
      keyRejectedAsSecret: false,
      missingVars,
      error: `Missing required environment variable(s): ${missingVars.join(', ')}.`,
    };
  }

  if (!isValidSupabaseUrl(url)) {
    return {
      configured: false,
      hasUrl: true,
      hasPublishableKey: true,
      urlValid: false,
      keyRejectedAsSecret: false,
      missingVars: [],
      error: diagnoseInvalidUrl(url),
    };
  }

  if (isLikelySecretKey(key)) {
    return {
      configured: false,
      hasUrl: true,
      hasPublishableKey: true,
      urlValid: true,
      keyRejectedAsSecret: true,
      missingVars: [],
      error:
        'SUPABASE_PUBLISHABLE_KEY appears to be a secret/service-role key. Replace it with your project publishable (anon) key.',
    };
  }

  if (/^https?:\/\//i.test(key) || /^postgresql?:\/\//i.test(key)) {
    return {
      configured: false,
      hasUrl: true,
      hasPublishableKey: true,
      urlValid: true,
      keyRejectedAsSecret: false,
      missingVars: [],
      error:
        'SUPABASE_PUBLISHABLE_KEY looks like a URL instead of a Supabase publishable key. Check that SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are not swapped.',
    };
  }

  return {
    configured: true,
    hasUrl: true,
    hasPublishableKey: true,
    urlValid: true,
    keyRejectedAsSecret: false,
    missingVars: [],
  };
}

/**
 * Returns only browser-safe public configuration (never returns secrets or service-role keys).
 */
export function getPublicSupabaseConfig(): {
  configured: boolean;
  url: string | null;
  publishableKey: string | null;
  missingVars: string[];
  error?: string;
} {
  const status = getSupabaseEnvStatus();
  if (!status.configured) {
    return {
      configured: false,
      url: null,
      publishableKey: null,
      missingVars: status.missingVars,
      error: status.error,
    };
  }
  return {
    configured: true,
    url: normalizeUrl(process.env.SUPABASE_URL),
    publishableKey: normalizeKey(process.env.SUPABASE_PUBLISHABLE_KEY),
    missingVars: [],
  };
}

let cachedServerClient: SupabaseClient | null = null;
let cachedClientFingerprint = '';

/**
 * Reusable server-side Supabase client configured with SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.
 * Does not persist user sessions across requests.
 */
export function getServerSupabaseClient(): SupabaseClient | null {
  const status = getSupabaseEnvStatus();
  if (!status.configured) {
    cachedServerClient = null;
    cachedClientFingerprint = '';
    return null;
  }

  const url = normalizeUrl(process.env.SUPABASE_URL);
  const key = normalizeKey(process.env.SUPABASE_PUBLISHABLE_KEY);
  const fingerprint = `${url}|${key.length}`;

  if (!cachedServerClient || cachedClientFingerprint !== fingerprint) {
    cachedServerClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedClientFingerprint = fingerprint;
  }

  return cachedServerClient;
}

/**
 * Creates a request-scoped Supabase client acting on behalf of a signed-in user's JWT
 * so future PostgreSQL queries strictly obey Row Level Security (RLS) policies.
 */
export function createSupabaseClientForToken(accessToken: string): SupabaseClient | null {
  const status = getSupabaseEnvStatus();
  if (!status.configured || !accessToken.trim()) return null;

  const url = normalizeUrl(process.env.SUPABASE_URL);
  const key = normalizeKey(process.env.SUPABASE_PUBLISHABLE_KEY);

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken.trim()}`,
      },
    },
  });
}

/**
 * Validates a Supabase Auth Bearer access token on the server using getUser().
 */
export async function verifySupabaseAccessToken(accessToken: string): Promise<User | null> {
  const client = getServerSupabaseClient();
  if (!client || !accessToken.trim()) return null;

  const { data, error } = await client.auth.getUser(accessToken.trim());
  if (error || !data?.user) return null;
  return data.user;
}

/**
 * Performs a live non-destructive connectivity check against the configured Supabase project
 * (Auth health endpoint + PostgREST gateway) without creating or querying any tables.
 */
export async function testSupabaseConnection(timeoutMs = 8000): Promise<SupabaseConnectionCheck> {
  const checkedAt = new Date().toISOString();
  const status = getSupabaseEnvStatus();

  if (!status.configured) {
    return {
      configured: false,
      connected: false,
      authReachable: false,
      restReachable: false,
      authStatusCode: null,
      restStatusCode: null,
      missingVars: status.missingVars,
      checkedAt,
      error: status.error,
    };
  }

  const url = normalizeUrl(process.env.SUPABASE_URL);
  const key = normalizeKey(process.env.SUPABASE_PUBLISHABLE_KEY);

  const authController = new AbortController();
  const authTimer = setTimeout(() => authController.abort(), timeoutMs);
  let authReachable = false;
  let authStatusCode: number | null = null;
  let authError: string | undefined;

  try {
    // /auth/v1/settings verifies both Auth reachability and that the publishable key is accepted.
    const authRes = await fetch(`${url}/auth/v1/settings`, {
      method: 'GET',
      headers: { apikey: key },
      signal: authController.signal,
    });
    authStatusCode = authRes.status;
    authReachable = authRes.ok;
    if (!authRes.ok) {
      const bodyText = await authRes.text().catch(() => '');
      authError = bodyText
        ? `Supabase Auth check returned HTTP ${authRes.status}: ${bodyText.slice(0, 180)}`
        : `Supabase Auth check returned HTTP ${authRes.status}.`;
    }
  } catch (err) {
    authError = err instanceof Error ? err.message : 'Unable to reach Supabase Auth endpoint.';
  } finally {
    clearTimeout(authTimer);
  }

  const restController = new AbortController();
  const restTimer = setTimeout(() => restController.abort(), timeoutMs);
  let restReachable = false;
  let restStatusCode: number | null = null;
  let restError: string | undefined;

  try {
    // New-format Supabase publishable keys (sb_publishable_...) are not JWTs, so
    // sending them as Authorization: Bearer causes PostgREST to reject them with 401.
    const restHeaders: Record<string, string> = { apikey: key };
    if (key.split('.').length === 3) {
      restHeaders.Authorization = `Bearer ${key}`;
    }
    const restRes = await fetch(`${url}/rest/v1/`, {
      method: 'GET',
      headers: restHeaders,
      signal: restController.signal,
    });
    restStatusCode = restRes.status;
    if (restRes.ok) {
      restReachable = true;
    } else {
      const bodyText = await restRes.text().catch(() => '');
      // On newer Supabase projects, the root OpenAPI schema (/rest/v1/) requires a secret key,
      // so a 401 with "Secret API key required" confirms the publishable key reached PostgREST safely.
      if (restRes.status === 401 && /Secret API key required/i.test(bodyText)) {
        restReachable = true;
      } else {
        restError = bodyText
          ? `Supabase REST API returned HTTP ${restRes.status}: ${bodyText.slice(0, 180)}`
          : `Supabase REST API returned HTTP ${restRes.status}.`;
      }
    }
  } catch (err) {
    restError = err instanceof Error ? err.message : 'Unable to reach Supabase REST API.';
  } finally {
    clearTimeout(restTimer);
  }

  const connected = authReachable && restReachable;
  return {
    configured: true,
    connected,
    authReachable,
    restReachable,
    authStatusCode,
    restStatusCode,
    missingVars: [],
    checkedAt,
    ...(connected ? {} : { error: authError || restError || 'Supabase connectivity check failed.' }),
  };
}
