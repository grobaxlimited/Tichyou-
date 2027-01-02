import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Header, MobileBottomNav, ToastContainer } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { TutorialDetailPage } from './pages/TutorialDetailPage';
import { TutorProfilePublicPage } from './pages/TutorProfilePublicPage';
import { AuthPage } from './pages/AuthPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { TakeExamPage } from './pages/TakeExamPage';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage';
import { TutorDashboardPage, type TutorTab } from './pages/TutorDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { applySeoMetadata, getRouteSeo } from './lib/seo';
import { OfflineIndicator, PWAInstallPopup } from './components/pwa/PWAInstallUI';

function RouterView() {
  const { route } = useApp();
  const [rawPath, rawQuery = ''] = route.split('?');
  const path = rawPath.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(rawQuery);

  useEffect(() => {
    // Detail pages refine their metadata and JSON-LD once data loads.
    applySeoMetadata(getRouteSeo(path, new URLSearchParams(rawQuery)));
  }, [path, rawQuery]);

  if (path === '/') return <HomePage />;

  if (path === '/about') return <AboutPage />;

  if (path === '/contact') return <ContactPage />;

  if (path === '/search') {
    return (
      <SearchPage
        initialQuery={params.get('q') || ''}
        initialCategory={params.get('category') || ''}
        initialLevel={params.get('level') || ''}
        initialExam={params.get('exam') || ''}
        initialSubject={params.get('subject') || ''}
        initialState={params.get('state') || ''}
        initialLga={params.get('lga') || ''}
        initialCity={params.get('city') || ''}
        initialScope={(params.get('scope') as 'city' | 'lga' | 'state' | 'anywhere') || undefined}
        initialMode={params.get('mode') || ''}
      />
    );
  }

  if (path.startsWith('/tutorials/')) {
    return <TutorialDetailPage tutorialId={decodeURIComponent(path.slice('/tutorials/'.length))} />;
  }

  if (path.startsWith('/tutors/')) {
    return <TutorProfilePublicPage profileId={decodeURIComponent(path.slice('/tutors/'.length))} />;
  }

  if (path === '/auth/reset') {
    return <AuthPage initialMode="reset" nextRoute={params.get('next') || '/profile'} />;
  }

  if (path === '/auth') {
    const rawMode = params.get('mode');
    const mode =
      rawMode === 'register'
        ? 'register'
        : rawMode === 'forgot'
          ? 'forgot'
          : rawMode === 'reset'
            ? 'reset'
            : 'login';
    return <AuthPage initialMode={mode} nextRoute={params.get('next') || '/profile'} />;
  }

  if (path === '/notifications') return <NotificationsPage />;

  if (path === '/verify') return <VerifyCertificatePage initialCode={params.get('code') || ''} />;
  if (path.startsWith('/verify/')) {
    return <VerifyCertificatePage initialCode={decodeURIComponent(path.slice('/verify/'.length))} />;
  }

  if (path.startsWith('/exams/')) {
    return <TakeExamPage examId={decodeURIComponent(path.slice('/exams/'.length))} />;
  }

  if (path === '/profile') return <ProfilePage initialTab="overview" />;
  if (path === '/profile/apply') return <ProfilePage initialTab="apply" />;
  if (path === '/profile/learning') return <ProfilePage initialTab="learning" />;
  if (path === '/profile/exams') return <ProfilePage initialTab="exams" />;
  if (path === '/profile/certificates') return <ProfilePage initialTab="certificates" />;
  if (path === '/profile/settings') return <ProfilePage initialTab="settings" />;

  if (path === '/tutor' || path.startsWith('/tutor/')) {
    const seg = path.slice('/tutor/'.length) as TutorTab | '';
    const allowed: TutorTab[] = [
      'dashboard',
      'profile',
      'add',
      'tutorials',
      'learners',
      'examinations',
      'certificates',
      'subscription',
      'settings',
    ];
    const initialTab: TutorTab = allowed.includes(seg as TutorTab) ? (seg as TutorTab) : 'dashboard';
    return <TutorDashboardPage initialTab={initialTab} />;
  }

  if (path === '/admin/login') return <AdminLoginPage />;
  if (path === '/admin') return <AdminDashboardPage />;

  return <HomePage />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <div className="min-h-screen flex flex-col bg-[#F5F8FF] text-[#172B4D]">
          <Header />
          <div className="flex-1 pb-24 md:pb-8">
            <RouterView />
          </div>
          <MobileBottomNav />
          <PWAInstallPopup />
          <OfflineIndicator />
          <ToastContainer />
        </div>
      </AppProvider>
    </ThemeProvider>
  );
}
