import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { ApiError, apiRequest, registerAuthTokenRefresher, setSessionToken } from '../lib/api';
import {
  getFreshSupabaseSession,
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
  sessionVersion: number;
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
  applyUserUpdate: (nextUser: UserPublic) => void;
  categories: Category[];
  plans: SubscriptionPlan[];
  settings: PlatformSettings | null;
  applySettingsUpdate: (nextSettings: PlatformSettings) => void;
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
  const pathname = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  if (pathname !== '/' && pathname !== '/index.html') {
    const query = window.location.search || '';
    return `${pathname}${query}`;
  }
  return '/';
}

const USER_CACHE_KEY = 'grobaax-user-cache';

function readCachedUser(): UserPublic | null {
  try {
    const raw = window.localStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserPublic;
    return parsed && typeof parsed.id === 'string' && typeof parsed.email === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedUser(nextUser: UserPublic | null): void {
  try {
    if (nextUser) {
      window.localStorage.setItem(USER_CACHE_KEY, JSON.stringify(nextUser));
    } else {
      window.localStorage.removeItem(USER_CACHE_KEY);
    }
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

function mergeUserPreserveTutorStatus(prev: UserPublic | null, next: UserPublic): UserPublic {
  if (prev && prev.id === next.id && prev.isApprovedTutor && !next.isApprovedTutor && next.tutorStatus !== 'suspended') {
    const merged: UserPublic = {
      ...next,
      isApprovedTutor: true,
      tutorStatus: prev.tutorStatus || 'approved',
    };
    return merged;
  }
  if (
    prev &&
    prev.id === next.id &&
    prev.email === next.email &&
    prev.fullName === next.fullName &&
    prev.role === next.role &&
    prev.status === next.status &&
    prev.avatarUrl === next.avatarUrl &&
    prev.phone === next.phone &&
    prev.state === next.state &&
    prev.lga === next.lga &&
    prev.city === next.city &&
    prev.location === next.location &&
    prev.isApprovedTutor === next.isApprovedTutor &&
    prev.tutorStatus === next.tutorStatus &&
    prev.hasActiveSubscription === next.hasActiveSubscription &&
    prev.tutorTutorialCount === next.tutorTutorialCount &&
    prev.publishedTutorialCount === next.publishedTutorialCount
  ) {
    return prev;
  }
  return next;
}

let inflightSyncToken: string | null = null;
let inflightSyncPromise: Promise<{ token: string; user: UserPublic; unreadNotifications?: number }> | null = null;

async function syncSupabaseSessionWithServer(
  accessToken: string,
  extraProfile?: { fullName?: string; phone?: string; state?: string; lga?: string; city?: string }
): Promise<{ token: string; user: UserPublic; unreadNotifications?: number }> {
  const hasExtra = Boolean(extraProfile && Object.keys(extraProfile).length > 0);
  if (!hasExtra && inflightSyncPromise && inflightSyncToken === accessToken) {
    return inflightSyncPromise;
  }
  const reqPromise = apiRequest<{ token: string; user: UserPublic; unreadNotifications?: number }>(
    '/api/auth/supabase/sync',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(extraProfile || {}),
    }
  );
  if (!hasExtra) {
    inflightSyncToken = accessToken;
    inflightSyncPromise = reqPromise.finally(() => {
      if (inflightSyncToken === accessToken) {
        inflightSyncToken = null;
        inflightSyncPromise = null;
      }
    });
    return inflightSyncPromise;
  }
  return reqPromise;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<UserPublic | null>(() => readCachedUser());
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionVersion, setSessionVersion] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [route, setRoute] = useState<string>(readInitialRoute);
  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const lastSyncedAccessTokenRef = React.useRef<string | null>(null);

  const setUser = useCallback((updater: UserPublic | null | ((prev: UserPublic | null) => UserPublic | null)) => {
    setUserState((prev) => {
      const rawNext = typeof updater === 'function' ? updater(prev) : updater;
      const next = rawNext ? mergeUserPreserveTutorStatus(prev, rawNext) : null;
      writeCachedUser(next);
      return next;
    });
  }, []);

  const applyUserUpdate = useCallback(
    (nextUser: UserPublic) => {
      if (!nextUser || !nextUser.id) return;
      setUser(nextUser);
    },
    [setUser]
  );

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

  const applySettingsUpdate = useCallback((nextSettings: PlatformSettings) => {
    setSettings(nextSettings);
  }, []);

  const refreshMeta = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: PlatformSettings;
        categories: Category[];
        plans: SubscriptionPlan[];
      }>('/api/meta', { cache: 'no-store' });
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

  // Register live Supabase token recovery in useLayoutEffect so it is active BEFORE
  // child page effects (like TutorDashboardPage.loadAll) fire on initial mount / reload.
  useLayoutEffect(() => {
    let inflight: Promise<string | null> | null = null;
    registerAuthTokenRefresher(async () => {
      if (!inflight) {
        inflight = (async () => {
          try {
            let session = await getFreshSupabaseSession(false);
            if (!session?.access_token) return null;
            try {
              const synced = await syncSupabaseSessionWithServer(session.access_token);
              setSessionToken(synced.token);
              setUser(synced.user);
              setSessionVersion((v) => v + 1);
              return synced.token;
            } catch (syncErr) {
              // If the cached access token was rejected (e.g. expired), force-refresh once
              if (syncErr instanceof ApiError && syncErr.status === 401) {
                session = await getFreshSupabaseSession(true);
                if (!session?.access_token) return null;
                const retried = await syncSupabaseSessionWithServer(session.access_token);
                setSessionToken(retried.token);
                setUser(retried.user);
                setSessionVersion((v) => v + 1);
                return retried.token;
              }
              // Fall back to direct Supabase access token (server verifies Supabase JWTs natively)
              return session.access_token;
            }
          } catch {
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
  }, [setUser]);

  // Restore existing Supabase session and listen for sign-in / password recovery / sign-out events
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    async function initAuth() {
      try {
        const isRecoveryUrl = (window.location.hash || '').includes('type=recovery');
        const session = await getFreshSupabaseSession(false);
        if (active && session?.access_token && !isRecoveryUrl) {
          lastSyncedAccessTokenRef.current = session.access_token;
          const synced = await syncSupabaseSessionWithServer(session.access_token);
          if (active) {
            setSessionToken(synced.token);
            setUser(synced.user);
            setSessionVersion((v) => v + 1);
            if (typeof synced.unreadNotifications === 'number') {
              setUnreadNotifications(synced.unreadNotifications);
            }
          }
        } else if (active && !session?.access_token) {
          lastSyncedAccessTokenRef.current = null;
          setSessionToken(null);
          setUser(null);
          setUnreadNotifications(0);
        }
      } catch (err) {
        // Only clear cached user on a real 401 auth rejection; keep cached state on transient errors
        if (active && err instanceof ApiError && err.status === 401) {
          const fresh = await getFreshSupabaseSession(true).catch(() => null);
          if (active && fresh?.access_token) {
            try {
              const retried = await syncSupabaseSessionWithServer(fresh.access_token);
              if (active) {
                lastSyncedAccessTokenRef.current = fresh.access_token;
                setSessionToken(retried.token);
                setUser(retried.user);
                setSessionVersion((v) => v + 1);
                if (typeof retried.unreadNotifications === 'number') {
                  setUnreadNotifications(retried.unreadNotifications);
                }
              }
            } catch {
              // Leave existing state
            }
          } else if (active) {
            setSessionToken(null);
            setUser(null);
            setUnreadNotifications(0);
          }
        }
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
          lastSyncedAccessTokenRef.current = null;
          setSessionToken(null);
          setUser(null);
          setUnreadNotifications(0);
          return;
        }
        if ((event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && session?.access_token) {
          if (event === 'SIGNED_IN' && lastSyncedAccessTokenRef.current === session.access_token) {
            return;
          }
          lastSyncedAccessTokenRef.current = session.access_token;
          try {
            const synced = await syncSupabaseSessionWithServer(session.access_token);
            if (active) {
              setSessionToken(synced.token);
              setUser(synced.user);
              setSessionVersion((v) => v + 1);
              if (typeof synced.unreadNotifications === 'number') {
                setUnreadNotifications(synced.unreadNotifications);
              }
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
  }, [navigate, setUser]);

  const setSession = useCallback(
    (token: string, nextUser: UserPublic) => {
      setSessionToken(token);
      setUser(nextUser);
      refreshMe();
    },
    [refreshMe, setUser]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const authResult = await signInWithEmail(email, password);
      const accessToken = authResult.session?.access_token;
      if (!accessToken) {
        throw new Error('Could not establish a sign-in session. Please verify your email and try again.');
      }
      lastSyncedAccessTokenRef.current = accessToken;
      const synced = await syncSupabaseSessionWithServer(accessToken);
      setSessionToken(synced.token);
      setUser(synced.user);
      if (typeof synced.unreadNotifications === 'number') {
        setUnreadNotifications(synced.unreadNotifications);
      }
      setAuthLoading(false);
      return synced.user;
    },
    [setUser]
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
        lastSyncedAccessTokenRef.current = authResult.session.access_token;
        const synced = await syncSupabaseSessionWithServer(authResult.session.access_token, {
          fullName: payload.fullName,
          phone: payload.phone,
          state: payload.state,
          lga: payload.lga,
          city: payload.city,
        });
        setSessionToken(synced.token);
        setUser(synced.user);
        if (typeof synced.unreadNotifications === 'number') {
          setUnreadNotifications(synced.unreadNotifications);
        }
        setAuthLoading(false);
        return { user: synced.user, requiresEmailConfirmation: false };
      }

      return { user: null, requiresEmailConfirmation: true };
    },
    [setUser]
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
    lastSyncedAccessTokenRef.current = null;
    setSessionToken(null);
    setUser(null);
    setUnreadNotifications(0);
    navigate('/');
    toast('You have been signed out.', 'info');
  }, [navigate, setUser, toast]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        sessionVersion,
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
        applyUserUpdate,
        categories,
        plans,
        settings,
        applySettingsUpdate,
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
