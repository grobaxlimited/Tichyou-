import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  Home,
  Info,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  Plus,
  Search,
  Shield,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Avatar, BrandLogo } from './ui/Primitives';
import { PWAInstallButton } from './pwa/PWAInstallUI';

export function Header() {
  const { user, authLoading, route, navigate, logout, unreadNotifications } = useApp();
  const { theme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const go = (path: string) => {
    setDrawerOpen(false);
    navigate(path);
  };

  // Lock body scroll and listen for Escape while slide-out menu is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  const navLinkCls = (active: boolean) =>
    `text-sm font-semibold whitespace-nowrap shrink-0 transition-colors pb-0.5 cursor-pointer ${
      active
        ? 'text-[#1769E8] border-b-2 border-[#1769E8]'
        : 'text-[#4A5A73] hover:text-[#172B4D]'
    }`;

  const drawerItemCls = (active: boolean) =>
    `w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
      active
        ? 'bg-[#F1F6FF] text-[#1769E8]'
        : 'text-[#172B4D] hover:bg-[#F5F8FF]'
    }`;

  const cleanPath = route.split('?')[0].replace(/\/+$/, '') || '/';

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => go('/')}
            className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1769E8] rounded-lg"
            aria-label="Grobaax Home"
          >
            <BrandLogo />
          </button>

          {/* Zone 2: Clean single-line desktop navigation links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            <button type="button" onClick={() => go('/')} className={navLinkCls(cleanPath === '/')}>
              Home
            </button>
            <button type="button" onClick={() => go('/search')} className={navLinkCls(cleanPath.startsWith('/search'))}>
              Find Tutors
            </button>
            {user?.isApprovedTutor ? (
              <button type="button" onClick={() => go('/tutor')} className={navLinkCls(cleanPath.startsWith('/tutor'))}>
                Tutor Dashboard
              </button>
            ) : user?.tutorStatus === 'pending' ? (
              <button type="button" onClick={() => go('/profile/apply')} className={navLinkCls(cleanPath === '/profile/apply')}>
                Tutor Status
              </button>
            ) : !authLoading || user ? (
              <button
                type="button"
                onClick={() => go(user ? '/profile/apply' : '/auth?mode=register&next=/profile/apply')}
                className={navLinkCls(cleanPath === '/profile/apply')}
              >
                Become a Tutor
              </button>
            ) : null}
            <button type="button" onClick={() => go('/about')} className={navLinkCls(cleanPath.startsWith('/about'))}>
              About
            </button>
            <button type="button" onClick={() => go('/contact')} className={navLinkCls(cleanPath.startsWith('/contact'))}>
              Contact
            </button>
            {user?.role === 'admin' && (
              <button type="button" onClick={() => go('/admin')} className={navLinkCls(cleanPath.startsWith('/admin'))}>
                Admin
              </button>
            )}
          </nav>

          {/* Zone 3: Account Controls & Slide Menu Trigger */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton variant="header" />
            {user ? (
              <>
                {user.isApprovedTutor && (
                  <button
                    type="button"
                    onClick={() => go('/tutor/add')}
                    aria-label="Add Tutorial"
                    title="Add Tutorial"
                    className={`w-9 h-9 rounded-full bg-[#1769E8] text-white hover:bg-[#0B47A1] flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                      (user.publishedTutorialCount ?? 0) === 0 ? 'ring-2 ring-[#1769E8]/25' : ''
                    }`}
                  >
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => go('/notifications')}
                  aria-label="Notifications"
                  className="relative p-2 rounded-lg text-[#4A5A73] hover:bg-[#F5F8FF] hover:text-[#1769E8] transition-colors cursor-pointer"
                >
                  <Bell className="w-5 h-5" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1769E8] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => go('/profile')}
                  aria-label="My Profile"
                  title={`My Profile (${user.fullName})`}
                  className={`inline-flex items-center gap-2 p-0.5 sm:pl-1 sm:pr-3 sm:py-1 rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    cleanPath.startsWith('/profile')
                      ? 'border-[#1769E8] bg-[#F1F6FF]'
                      : 'border-[#DCE6F5] hover:border-[#60A5FA] hover:bg-[#F5F8FF]'
                  }`}
                >
                  <Avatar name={user.fullName} src={user.avatarUrl} size="xs" />
                  <span className="hidden sm:inline text-sm font-semibold text-[#172B4D] max-w-[120px] truncate">
                    {user.fullName.split(' ')[0]}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => go('/auth')}
                className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Login / Sign Up
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              className="md:hidden p-2 rounded-lg text-[#172B4D] hover:bg-[#F5F8FF] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Slide-Out Side Drawer Menu (never pushes page content down) */}
      <div
        className={`fixed inset-0 z-50 md:hidden transition-opacity duration-200 ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!drawerOpen}
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-[#0B1220]/50 backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
        />

        {/* Drawer Panel */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className={`absolute top-0 right-0 h-full w-[300px] max-w-[86vw] bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col transition-transform duration-250 ease-out ${
            drawerOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {/* Drawer Header */}
          <div className="px-4 h-16 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
            <button
              type="button"
              onClick={() => go('/')}
              className="cursor-pointer rounded-lg"
              aria-label="Grobaax Home"
            >
              <BrandLogo size="sm" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="p-2 rounded-lg text-[#64748B] hover:bg-[#F5F8FF] hover:text-[#172B4D] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            {user && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => go('/profile')}
                  className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] text-left cursor-pointer"
                >
                  <Avatar name={user.fullName} src={user.avatarUrl} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#172B4D] truncate">{user.fullName}</p>
                    <p className="text-xs text-[#5A6B85] truncate">{user.email}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#1769E8] shrink-0" />
                </button>
                {user.isApprovedTutor && (
                  <button
                    type="button"
                    onClick={() => go('/tutor/add')}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-[#1769E8] text-white hover:bg-[#0B47A1] text-left transition-colors cursor-pointer"
                  >
                    <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block text-sm font-bold">Add Tutorial</span>
                      <span className="block text-[11px] text-white/85">
                        {(user.publishedTutorialCount ?? 0) === 0
                          ? 'Publish so learners can find you'
                          : 'List another subject or skill'}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-white/80 shrink-0" />
                  </button>
                )}
              </div>
            )}

            <nav className="space-y-1" aria-label="Slide menu navigation">
              <button type="button" onClick={() => go('/')} className={drawerItemCls(cleanPath === '/')}>
                <span className="inline-flex items-center gap-3">
                  <Home className="w-4 h-4 text-[#1769E8]" />
                  Home
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </button>

              <button type="button" onClick={() => go('/search')} className={drawerItemCls(cleanPath.startsWith('/search'))}>
                <span className="inline-flex items-center gap-3">
                  <Search className="w-4 h-4 text-[#1769E8]" />
                  Find Tutors
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </button>

              {user?.isApprovedTutor ? (
                <button type="button" onClick={() => go('/tutor')} className={drawerItemCls(cleanPath.startsWith('/tutor'))}>
                  <span className="inline-flex items-center gap-3">
                    <LayoutDashboard className="w-4 h-4 text-[#1769E8]" />
                    Tutor Dashboard
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              ) : user?.tutorStatus === 'pending' ? (
                <button type="button" onClick={() => go('/profile/apply')} className={drawerItemCls(cleanPath === '/profile/apply')}>
                  <span className="inline-flex items-center gap-3">
                    <GraduationCap className="w-4 h-4 text-[#1769E8]" />
                    Tutor Status
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              ) : !authLoading || user ? (
                <button
                  type="button"
                  onClick={() => go(user ? '/profile/apply' : '/auth?mode=register&next=/profile/apply')}
                  className={drawerItemCls(cleanPath === '/profile/apply')}
                >
                  <span className="inline-flex items-center gap-3">
                    <GraduationCap className="w-4 h-4 text-[#1769E8]" />
                    Become a Tutor
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              ) : null}

              {user && (
                <>
                  <button type="button" onClick={() => go('/notifications')} className={drawerItemCls(cleanPath.startsWith('/notifications'))}>
                    <span className="inline-flex items-center gap-3">
                      <Bell className="w-4 h-4 text-[#1769E8]" />
                      Notifications
                    </span>
                    {unreadNotifications > 0 ? (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#1769E8] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                        {unreadNotifications > 9 ? '9+' : unreadNotifications}
                      </span>
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                    )}
                  </button>

                  <button type="button" onClick={() => go('/profile')} className={drawerItemCls(cleanPath === '/profile')}>
                    <span className="inline-flex items-center gap-3">
                      <User className="w-4 h-4 text-[#1769E8]" />
                      My Profile
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                  </button>
                </>
              )}

              <button type="button" onClick={() => go('/verify')} className={drawerItemCls(cleanPath.startsWith('/verify'))}>
                <span className="inline-flex items-center gap-3">
                  <Award className="w-4 h-4 text-[#1769E8]" />
                  Verify Certificate
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </button>

              <button type="button" onClick={() => go('/about')} className={drawerItemCls(cleanPath.startsWith('/about'))}>
                <span className="inline-flex items-center gap-3">
                  <Info className="w-4 h-4 text-[#1769E8]" />
                  About Grobaax
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </button>

              <button type="button" onClick={() => go('/contact')} className={drawerItemCls(cleanPath.startsWith('/contact'))}>
                <span className="inline-flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#1769E8]" />
                  Contact Us
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </button>

              {user?.role === 'admin' && (
                <button type="button" onClick={() => go('/admin')} className={drawerItemCls(cleanPath.startsWith('/admin'))}>
                  <span className="inline-flex items-center gap-3">
                    <Shield className="w-4 h-4 text-[#1769E8]" />
                    Admin Dashboard
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              )}
            </nav>

            {/* Install App & Appearance Toggle */}
            <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
              <PWAInstallButton variant="drawer" onAction={() => setDrawerOpen(false)} />
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#F5F8FF] border border-[#DCE6F5] text-sm font-semibold text-[#172B4D] cursor-pointer"
              >
                <span className="inline-flex items-center gap-3">
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-[#60A5FA]" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#1769E8]" />
                  )}
                  {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </span>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    theme === 'dark' ? 'bg-[#1769E8] justify-end' : 'bg-[#CBD5E1] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                </span>
              </button>
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="p-4 border-t border-[#E2E8F0] shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  logout();
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => go('/auth')}
                className="w-full flex items-center justify-center px-4 py-3 rounded-xl text-sm font-semibold text-white bg-[#1769E8] hover:bg-[#0B47A1] transition-colors cursor-pointer"
              >
                Login / Sign Up
              </button>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

export function MobileBottomNav() {
  const { user, route, navigate, unreadNotifications } = useApp();
  const cleanPath = route.split('?')[0].replace(/\/+$/, '') || '/';

  // Keep exam attempt screen distraction-free on mobile
  if (cleanPath.startsWith('/exams/')) return null;

  const isHome = cleanPath === '/';
  const isSearch = cleanPath.startsWith('/search') || cleanPath.startsWith('/tutorials/') || cleanPath.startsWith('/tutors/');
  const isTeach = user?.isApprovedTutor ? cleanPath.startsWith('/tutor') : cleanPath === '/profile/apply';
  const isAlerts = cleanPath.startsWith('/notifications');
  const isProfile = user
    ? cleanPath.startsWith('/profile') && cleanPath !== '/profile/apply'
    : cleanPath.startsWith('/auth');

  const tabCls = (active: boolean) =>
    `relative flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
      active ? 'text-[#1769E8]' : 'text-[#64748B] hover:text-[#172B4D]'
    }`;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        <button type="button" onClick={() => navigate('/')} className={tabCls(isHome)} aria-current={isHome ? 'page' : undefined}>
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button type="button" onClick={() => navigate('/search')} className={tabCls(isSearch)} aria-current={isSearch ? 'page' : undefined}>
          <Search className="w-5 h-5" />
          <span>Find</span>
        </button>

        <button
          type="button"
          onClick={() =>
            navigate(
              user?.isApprovedTutor
                ? '/tutor'
                : user
                  ? '/profile/apply'
                  : '/auth?mode=register&next=/profile/apply'
            )
          }
          className={tabCls(isTeach)}
          aria-current={isTeach ? 'page' : undefined}
        >
          <span className="relative">
            {user?.isApprovedTutor ? <LayoutDashboard className="w-5 h-5" /> : <GraduationCap className="w-5 h-5" />}
            {user?.isApprovedTutor && (user.publishedTutorialCount ?? 0) === 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-2 w-4 h-4 rounded-full bg-[#1769E8] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#111A2E]"
              >
                <Plus className="w-2.5 h-2.5 stroke-[3]" />
              </span>
            )}
          </span>
          <span>{user?.isApprovedTutor ? 'Tutor' : user?.tutorStatus === 'pending' ? 'Status' : 'Teach'}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate(user ? '/notifications' : '/auth?next=/notifications')}
          className={tabCls(isAlerts)}
          aria-current={isAlerts ? 'page' : undefined}
        >
          <span className="relative">
            <Bell className="w-5 h-5" />
            {user && unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#1769E8] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </span>
          <span>Alerts</span>
        </button>

        <button
          type="button"
          onClick={() => navigate(user ? '/profile' : '/auth')}
          className={tabCls(isProfile)}
          aria-current={isProfile ? 'page' : undefined}
        >
          {user ? (
            <Avatar
              name={user.fullName}
              src={user.avatarUrl}
              size="xs"
              className={`w-5 h-5 text-[9px] ${isProfile ? 'ring-2 ring-[#1769E8] ring-offset-1' : ''}`}
            />
          ) : (
            <User className="w-5 h-5" />
          )}
          <span>{user ? 'Profile' : 'Sign In'}</span>
        </button>
      </div>
    </nav>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-20 md:bottom-5 right-0 md:right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 md:px-0">
      {toasts.map((t) => {
        const cls =
          t.tone === 'error'
            ? 'bg-white border-[#FCA5A5] text-[#991B1B]'
            : t.tone === 'success'
              ? 'bg-white border-[#93C5FD] text-[#0B47A1]'
              : 'bg-white border-[#CBD5E1] text-[#172B4D]';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-xl border shadow-lg text-sm font-medium ${cls}`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1769E8]" />
            <span className="flex-1">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[#64748B] hover:text-[#172B4D]"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
