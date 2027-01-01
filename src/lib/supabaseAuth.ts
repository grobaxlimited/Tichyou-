import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, requireSupabaseClient } from './supabase';

export interface SupabaseSignUpInput {
  email: string;
  password: string;
  fullName?: string;
  phone?: string;
  state?: string;
  lga?: string;
  city?: string;
  emailRedirectTo?: string;
}

export interface SupabaseAuthResult {
  user: User | null;
  session: Session | null;
  requiresEmailConfirmation: boolean;
}

/**
 * Registers a new Grobaax user with Supabase Authentication (email + password).
 * Stores basic profile metadata in user_metadata; database tables will be wired separately.
 */
export async function signUpWithEmail(input: SupabaseSignUpInput): Promise<SupabaseAuthResult> {
  const supabase = await requireSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      emailRedirectTo: input.emailRedirectTo,
      data: {
        full_name: input.fullName?.trim() || undefined,
        phone: input.phone?.trim() || undefined,
        state: input.state?.trim() || undefined,
        lga: input.lga?.trim() || undefined,
        city: input.city?.trim() || undefined,
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  return {
    user: data.user ?? null,
    session: data.session ?? null,
    requiresEmailConfirmation: Boolean(data.user && !data.session),
  };
}

/**
 * Signs in an existing Grobaax user with Supabase Authentication (email + password).
 */
export async function signInWithEmail(email: string, password: string): Promise<SupabaseAuthResult> {
  const supabase = await requireSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  return {
    user: data.user ?? null,
    session: data.session ?? null,
    requiresEmailConfirmation: false,
  };
}

/**
 * Signs out the active Supabase session from this browser.
 */
export async function signOutFromSupabase(): Promise<void> {
  const supabase = await getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Retrieves the current Supabase session if configured and signed in.
 */
export async function getSupabaseSession(): Promise<Session | null> {
  const supabase = await getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session ?? null;
}

/**
 * Retrieves a valid, non-expired Supabase session, refreshing it automatically
 * if the cached access token has expired or is within 60 seconds of expiry.
 */
export async function getFreshSupabaseSession(forceRefresh = false): Promise<Session | null> {
  const supabase = await getSupabaseClient();
  if (!supabase) return null;

  if (!forceRefresh) {
    const { data, error } = await supabase.auth.getSession();
    const session = !error ? data.session ?? null : null;
    if (session) {
      const expiresAtMs = session.expires_at ? session.expires_at * 1000 : 0;
      if (!expiresAtMs || expiresAtMs - Date.now() > 60_000) {
        return session;
      }
    }
  }

  try {
    const { data, error } = await supabase.auth.refreshSession();
    if (error) return null;
    return data.session ?? null;
  } catch {
    return null;
  }
}

/**
 * Retrieves the currently authenticated Supabase user, verifying with the Auth server.
 */
export async function getSupabaseUser(): Promise<User | null> {
  const supabase = await getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user ?? null;
}

/**
 * Sends a password reset email via Supabase Auth.
 */
export async function sendSupabasePasswordReset(email: string, redirectTo?: string): Promise<void> {
  const supabase = await requireSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
  });
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Updates the signed-in (or password-recovery) user's password in Supabase Auth.
 */
export async function updateSupabasePassword(newPassword: string): Promise<void> {
  const supabase = await requireSupabaseClient();
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Resends the Supabase email confirmation link for a newly registered user.
 */
export async function resendSupabaseConfirmation(email: string, emailRedirectTo?: string): Promise<void> {
  const supabase = await requireSupabaseClient();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo },
  });
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Subscribes to Supabase auth state changes (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, etc.).
 * Returns an unsubscribe cleanup function safe to use inside React useEffect.
 */
export async function subscribeToSupabaseAuthChanges(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): Promise<() => void> {
  const supabase = await getSupabaseClient();
  if (!supabase) {
    return () => {};
  }

  const { data } = supabase.auth.onAuthStateChange(callback);
  return () => {
    data.subscription.unsubscribe();
  };
}
