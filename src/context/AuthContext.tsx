import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setSessionToken } from '../lib/api';
import type { Category, PlatformSettings, SubscriptionPlan, UserPublic } from '../types';

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'error';
  text: string;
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
  }) => Promise<UserPublic>;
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
  const routeParam = params.get('route');
  if (routeParam && routeParam.startsWith('/')) return routeParam;
  const verifyParam = params.get('verify');
  if (verifyParam) return `/verify/${verifyParam}`;
  return '/';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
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
    } catch {
      setUser(null);
      setUnreadNotifications(0);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

  const setSession = useCallback((token: string, nextUser: UserPublic) => {
    setSessionToken(token);
    setUser(nextUser);
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setSessionToken(data.token);
    setUser(data.user);
    refreshMe();
    return data.user;
  }, [refreshMe]);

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
    }) => {
      const data = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSessionToken(data.token);
      setUser(data.user);
      refreshMe();
      return data.user;
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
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
