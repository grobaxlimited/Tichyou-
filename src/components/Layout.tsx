import React, { useState } from 'react';
import { Bell, CheckCircle2, Menu, X } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { Avatar, BrandLogo } from './ui/Primitives';

export function Header() {
  const { user, route, navigate, unreadNotifications } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (path: string) => {
    setMobileOpen(false);
    navigate(path);
  };

  const navLinkCls = (active: boolean) =>
    `text-sm font-semibold whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
      active
        ? 'text-[#1769E8] border-b-2 border-[#1769E8]'
        : 'text-[#4A5A73] hover:text-[#172B4D]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => go('/')}
          className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1769E8] rounded-lg"
          aria-label="Grobaax Home"
        >
          <BrandLogo />
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          <button type="button" onClick={() => go('/')} className={navLinkCls(route === '/' || route === '')}>
            Home
          </button>
          <button type="button" onClick={() => go('/search')} className={navLinkCls(route.startsWith('/search'))}>
            Find Tutors
          </button>
          {user?.isApprovedTutor ? (
            <button type="button" onClick={() => go('/tutor')} className={navLinkCls(route.startsWith('/tutor'))}>
              Tutor Dashboard
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go(user ? '/profile/apply' : '/auth?mode=register&next=/profile/apply')}
              className={navLinkCls(route === '/profile/apply')}
            >
              Become a Tutor
            </button>
          )}
          <button type="button" onClick={() => go('/about')} className={navLinkCls(route.startsWith('/about'))}>
            About
          </button>
          {user?.role === 'admin' && (
            <button type="button" onClick={() => go('/admin')} className={navLinkCls(route.startsWith('/admin'))}>
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Primary Account Action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => go('/notifications')}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-[#4A5A73] hover:bg-[#F5F8FF] hover:text-[#1769E8] transition-colors"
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
                className="hidden sm:inline-flex items-center gap-2.5 pl-1 pr-3 py-1 rounded-full border border-[#DCE6F5] hover:border-[#60A5FA] hover:bg-[#F5F8FF] transition-colors whitespace-nowrap shrink-0"
              >
                <Avatar name={user.fullName} src={user.avatarUrl} size="xs" />
                <span className="text-sm font-semibold text-[#172B4D] max-w-[120px] truncate">
                  {user.fullName.split(' ')[0]}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => go('/auth')}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] transition-colors whitespace-nowrap shrink-0"
            >
              Login / Sign Up
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle menu"
            className="md:hidden p-2 rounded-lg text-[#172B4D] hover:bg-[#F5F8FF]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E2E8F0] bg-white px-4 py-4 space-y-1.5">
          <button type="button" onClick={() => go('/')} className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#172B4D] hover:bg-[#F5F8FF]">
            Home
          </button>
          <button type="button" onClick={() => go('/search')} className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#172B4D] hover:bg-[#F5F8FF]">
            Find Tutors
          </button>
          {user?.isApprovedTutor ? (
            <button type="button" onClick={() => go('/tutor')} className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#172B4D] hover:bg-[#F5F8FF]">
              Tutor Dashboard
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go(user ? '/profile/apply' : '/auth?mode=register&next=/profile/apply')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#172B4D] hover:bg-[#F5F8FF]"
            >
              Become a Tutor
            </button>
          )}
          <button type="button" onClick={() => go('/about')} className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#172B4D] hover:bg-[#F5F8FF]">
            About
          </button>
          <button type="button" onClick={() => go('/verify')} className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#172B4D] hover:bg-[#F5F8FF]">
            Verify Certificate
          </button>
          {user?.role === 'admin' && (
            <button type="button" onClick={() => go('/admin')} className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#172B4D] hover:bg-[#F5F8FF]">
              Admin Dashboard
            </button>
          )}
          <div className="pt-2 border-t border-[#E2E8F0]">
            {user ? (
              <button type="button" onClick={() => go('/profile')} className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#1769E8] bg-[#F5F8FF]">
                My Profile ({user.fullName})
              </button>
            ) : (
              <button type="button" onClick={() => go('/auth')} className="block w-full text-center px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#1769E8]">
                Login / Sign Up
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  const { navigate, settings } = useApp();
  return (
    <footer className="bg-white border-t border-[#DCE6F5] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <BrandLogo size="sm" />
          <p className="text-sm text-[#5A6B85] mt-2">
            {settings?.slogan || 'Find Your Tutor. Learn Better. Achieve More.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm font-medium text-[#4A5A73]">
          <button type="button" onClick={() => navigate('/search')} className="hover:text-[#1769E8]">
            Find Tutors
          </button>
          <button type="button" onClick={() => navigate('/about')} className="hover:text-[#1769E8]">
            About
          </button>
          <button type="button" onClick={() => navigate('/verify')} className="hover:text-[#1769E8]">
            Verify Certificate
          </button>
          <button type="button" onClick={() => navigate('/profile/apply')} className="hover:text-[#1769E8]">
            Become a Tutor
          </button>
        </div>
      </div>
      <div className="border-t border-[#EEF3FC] bg-[#F5F8FF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>© {new Date().getFullYear()} {settings?.platformName || 'Grobaax'}. All rights reserved.</span>
          <span>Educational tutoring &amp; exam preparation across Nigeria</span>
        </div>
      </div>
    </footer>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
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
