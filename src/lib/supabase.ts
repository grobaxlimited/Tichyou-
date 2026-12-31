import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabasePublicConfig {
  configured: boolean;
  url: string | null;
  publishableKey: string | null;
  missingVars: string[];
  error?: string;
}

let cachedConfig: SupabasePublicConfig | null = null;
let configPromise: Promise<SupabasePublicConfig> | null = null;
let cachedClient: SupabaseClient | null = null;

function readStaticViteConfig(): SupabasePublicConfig | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '');
  const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim();
  if (url && publishableKey) {
    return {
      configured: true,
      url,
      publishableKey,
      missingVars: [],
    };
  }
  return null;
}

/**
 * Fetches public Supabase configuration from the Node.js backend, which reads
 * SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY safely from server environment variables.
 * Secret or service-role keys are never exposed to the browser.
 */
export async function getSupabaseConfig(forceRefresh = false): Promise<SupabasePublicConfig> {
  if (!forceRefresh && cachedConfig) return cachedConfig;
  if (!forceRefresh && configPromise) return configPromise;

  const viteConfig = readStaticViteConfig();
  if (viteConfig) {
    cachedConfig = viteConfig;
    return viteConfig;
  }

  configPromise = fetch('/api/supabase/config', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        return {
          configured: false,
          url: null,
          publishableKey: null,
          missingVars: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
          error: `Could not load Supabase configuration (HTTP ${res.status}).`,
        } satisfies SupabasePublicConfig;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          configured: false,
          url: null,
          publishableKey: null,
          missingVars: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
          error: 'API server route is not reachable (received HTML instead of JSON).',
        } satisfies SupabasePublicConfig;
      }
      const data = (await res.json()) as SupabasePublicConfig;
      cachedConfig = data;
      return data;
    })
    .catch(() => ({
      configured: false,
      url: null,
      publishableKey: null,
      missingVars: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
      error: 'Unable to reach server for Supabase configuration.',
    }))
    .finally(() => {
      configPromise = null;
    });

  return configPromise;
}

/**
 * Returns a reusable browser Supabase client configured for email authentication
 * and future PostgreSQL queries with Row Level Security. Returns null when
 * SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY are not yet configured.
 */
export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;

  const config = await getSupabaseConfig();
  if (!config.configured || !config.url || !config.publishableKey) {
    return null;
  }

  cachedClient = createClient(config.url, config.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'grobaax-supabase-auth',
    },
  });

  return cachedClient;
}

/**
 * Convenience helper that throws a clear configuration error if Supabase env vars
 * are not set yet.
 */
export async function requireSupabaseClient(): Promise<SupabaseClient> {
  const client = await getSupabaseClient();
  if (!client) {
    const cfg = await getSupabaseConfig();
    throw new Error(
      cfg.error || 'Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings -> Secrets.'
    );
  }
  return client;
}

export async function isSupabaseConfigured(): Promise<boolean> {
  const cfg = await getSupabaseConfig();
  return cfg.configured;
}
