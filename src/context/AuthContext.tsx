import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiRequest, registerAuthTokenRefresher, setSessionToken } from '../lib/api';
import {
  getSupabaseSession,
  resendSupabaseConfirmation,
  sendSupabasePasswordReset,
  signInWithEmail,
  signOutFromSupabase,
  signUpWithEmail,
  subscribeToSupabaseAuthChanges,
  updateSupabasePassword,
} from '../lib/supabaseAuth';
import type { Category, PlatformSettings, SubscriptionPlan, UserPublic } from '../types';

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'error';
  text: string;
}

export interface RegisterResult {
  user: UserPublic | null;
  requiresEmailConfirmation: boolean;
}

interface AppContextValue {
  user: UserPublic | null;
  authLoading: boolean;
  unreadNotifications: number;
  route: string;
  navigate: (nextRoute: string) => void;
  login: (email: string, password: string) => Promise<UserPublic>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    state?: string;
    lga?: string;
    city?: string;
    location?: string;
  }) => Promise<RegisterResult>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  setSession: (token: string, nextUser: UserPublic) => void;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  categories: Category[];
  plans: SubscriptionPlan[];
  settings: PlatformSettings | null;
  refreshMeta: () => Promise<void>;
  toast: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readInitialRoute(): string {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash || '';
  if (hash.includes('type=recovery')) return '/auth/reset';
  const routeParam = params.get('route');
  if (routeParam && routeParam.startsWith('/')) return routeParam;
  const verifyParam = params.get('verify');
  if (verifyParam) return `/verify/${verifyParam}`;
  return '/';
}

async function syncSupabaseSessionWithServer(
  accessToken: string,
  extraProfile?: { fullName?: string; phone?: string; state?: string; lga?: string; city?: string }
): Promise<{ token: string; user: UserPublic }> {
  return apiRequest<{ token: string; user: UserPublic }>('/api/auth/supabase/sync', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(extraProfile || {}),
  });
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [route, setRoute] = useState<string>(readInitialRoute);
  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const navigate = useCallback((nextRoute: string) => {
    const normalized = nextRoute.startsWith('/') ? nextRoute : `/${nextRoute}`;
    setRoute(normalized);
    const url = new URL(window.location.href);
    if (normalized === '/') {
      url.searchParams.delete('route');
      url.searchParams.delete('verify');
    } else {
      url.searchParams.set('route', normalized);
      url.searchParams.delete('verify');
    }
    window.history.pushState({ route: normalized }, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRoute(readInitialRoute());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshMeta = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: PlatformSettings;
        categories: Category[];
        plans: SubscriptionPlan[];
      }>('/api/meta');
      setSettings(data.settings);
      setCategories(data.categories);
      setPlans(data.plans);
    } catch {
      // Quiet initial load retry handled by views
    }
  }, []);

  const refreshMe = useCallback(async () => {
    setAuthLoading(true);
    try {
      const data = await apiRequest<{ user: UserPublic; unreadNotifications: number }>('/api/auth/me');
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications || 0);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setUnreadNotifications(0);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

  // Register live Supabase token recovery so protected API calls never falsely ask signed-in users to sign in
  useEffect(() => {
    let inflight: Promise<string | null> | null = null;
    registerAuthTokenRefresher(async () => {
      if (!inflight) {
        inflight = (async () => {
          try {
            const session = await getSupabaseSession();
            if (!session?.access_token) return null;
            const synced = await syncSupabaseSessionWithServer(session.access_token);
            setSessionToken(synced.token);
            setUser(synced.user);
            return synced.token;
          } catch {
            // Fall back to direct Supabase access token (server verifies Supabase JWTs natively)
            const session = await getSupabaseSession().catch(() => null);
            return session?.access_token || null;
          } finally {
            inflight = null;
          }
        })();
      }
      return inflight;
    });
    return () => {
      registerAuthTokenRefresher(null);
    };
  }, []);

  // Restore existing Supabase session and listen for sign-in / password recovery / sign-out events
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    async function initAuth() {
      try {
        const isRecoveryUrl = (window.location.hash || '').includes('type=recovery');
        const session = await getSupabaseSession();
        if (active && session?.access_token && !isRecoveryUrl) {
          const synced = await syncSupabaseSessionWithServer(session.access_token);
          if (active) {
            setSessionToken(synced.token);
            setUser(synced.user);
            await refreshMe();
          }
        }
      } catch {
        // Ignore stale or unconfigured session on boot
      } finally {
        if (active) setAuthLoading(false);
      }

      unsubscribe = await subscribeToSupabaseAuthChanges(async (event, session) => {
        if (!active) return;
        if (event === 'PASSWORD_RECOVERY') {
          navigate('/auth/reset');
          return;
        }
        if (event === 'SIGNED_OUT') {
          setSessionToken(null);
          setUser(null);
          setUnreadNotifications(0);
          return;
        }
        if ((event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && session?.access_token) {
          try {
            const synced = await syncSupabaseSessionWithServer(session.access_token);
            if (active) {
              setSessionToken(synced.token);
              setUser(synced.user);
            }
          } catch {
            // Keep existing session state
          }
        }
      });
    }

    initAuth();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [navigate, refreshMe]);

  const setSession = useCallback(
    (token: string, nextUser: UserPublic) => {
      setSessionToken(token);
      setUser(nextUser);
      refreshMe();
    },
    [refreshMe]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const authResult = await signInWithEmail(email, password);
      const accessToken = authResult.session?.access_token;
      if (!accessToken) {
        throw new Error('Could not establish a sign-in session. Please verify your email and try again.');
      }
      const synced = await syncSupabaseSessionWithServer(accessToken);
      setSessionToken(synced.token);
      setUser(synced.user);
      await refreshMe();
      return synced.user;
    },
    [refreshMe]
  );

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      phone?: string;
      state?: string;
      lga?: string;
      city?: string;
      location?: string;
    }): Promise<RegisterResult> => {
      const redirectTo = `${window.location.origin}/?route=/auth`;
      const authResult = await signUpWithEmail({
        email: payload.email,
        password: payload.password,
        fullName: payload.fullName,
        phone: payload.phone,
        state: payload.state,
        lga: payload.lga,
        city: payload.city,
        emailRedirectTo: redirectTo,
      });

      if (authResult.session?.access_token) {
        const synced = await syncSupabaseSessionWithServer(authResult.session.access_token, {
          fullName: payload.fullName,
          phone: payload.phone,
          state: payload.state,
          lga: payload.lga,
          city: payload.city,
        });
        setSessionToken(synced.token);
        setUser(synced.user);
        await refreshMe();
        return { user: synced.user, requiresEmailConfirmation: false };
      }

      return { user: null, requiresEmailConfirmation: true };
    },
    [refreshMe]
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    const redirectTo = `${window.location.origin}/?route=/auth/reset`;
    await sendSupabasePasswordReset(email, redirectTo);
  }, []);

  const updatePassword = useCallback(
    async (newPassword: string) => {
      await updateSupabasePassword(newPassword);
      const session = await getSupabaseSession();
      if (session?.access_token) {
        const synced = await syncSupabaseSessionWithServer(session.access_token);
        setSessionToken(synced.token);
        setUser(synced.user);
        await refreshMe();
      }
    },
    [refreshMe]
  );

  const resendConfirmation = useCallback(async (email: string) => {
    const redirectTo = `${window.location.origin}/?route=/auth`;
    await resendSupabaseConfirmation(email, redirectTo);
  }, []);

  const logout = useCallback(async () => {
    try {
      await signOutFromSupabase();
    } catch {
      // Ignore Supabase sign-out network hiccups
    }
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network hiccups
    }
    setSessionToken(null);
    setUser(null);
    setUnreadNotifications(0);
    navigate('/');
    toast('You have been signed out.', 'info');
  }, [navigate, toast]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        unreadNotifications,
        route,
        navigate,
        login,
        register,
        requestPasswordReset,
        updatePassword,
        resendConfirmation,
        setSession,
        logout,
        refreshMe,
        categories,
        plans,
        settings,
        refreshMeta,
        toast,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
