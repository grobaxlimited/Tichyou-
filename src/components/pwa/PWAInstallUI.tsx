import React, { useEffect, useState } from 'react';
import { ChevronRight, Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { Modal } from '../ui/Primitives';

interface InstallGuideModalProps {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}

function InstallGuideModal({ open, isIOS, onClose }: InstallGuideModalProps) {
  return (
    <Modal open={open} title="Install Grobaax App" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#F1F6FF] dark:bg-[#172541] border border-[#D8E6FF] dark:border-[#243350]">
          <img
            src="/pwa-192x192.png"
            alt="Grobaax"
            className="w-12 h-12 rounded-xl shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#172B4D] dark:text-[#F1F5F9]">Grobaax</p>
            <p className="text-xs text-[#5A6B85] dark:text-[#94A3B8]">grobaax.com · Fast home-screen access</p>
          </div>
        </div>

        {isIOS ? (
          <ol className="space-y-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#1769E8] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Tap the{' '}
                <strong className="inline-flex items-center gap-1 text-[#172B4D] dark:text-white">
                  <Share className="w-3.5 h-3.5 text-[#1769E8]" /> Share
                </strong>{' '}
                button in your Safari toolbar.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#1769E8] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Scroll down and tap{' '}
                <strong className="inline-flex items-center gap-1 text-[#172B4D] dark:text-white">
                  <PlusSquare className="w-3.5 h-3.5 text-[#1769E8]" /> Add to Home Screen
                </strong>
                .
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#1769E8] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Tap <strong className="text-[#172B4D] dark:text-white">Add</strong> in the top-right corner to install Grobaax on your phone.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#1769E8] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Open your browser menu (<strong className="text-[#172B4D] dark:text-white">⋮</strong> on Chrome/Android or the install icon in your desktop address bar).
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#1769E8] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Tap <strong className="text-[#172B4D] dark:text-white">Install app</strong> or <strong className="text-[#172B4D] dark:text-white">Add to Home screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#1769E8] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Launch <strong className="text-[#172B4D] dark:text-white">Grobaax</strong> directly from your home screen or apps menu anytime.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </Modal>
  );
}

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer' | 'footer';
  onAction?: () => void;
}

export function PWAInstallButton({ variant = 'header', onAction }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Never show install controls once running inside the installed app
  if (isInstalled) return null;

  // In the compact desktop header, only show when the browser natively supports install or on iOS
  if (variant === 'header' && !isInstallable && !isIOS) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setGuideOpen(true);
      } else {
        onAction?.();
      }
      return;
    }
    setGuideOpen(true);
  };

  if (variant === 'drawer') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#F1F6FF] dark:bg-[#172541] border border-[#D8E6FF] dark:border-[#243350] text-sm font-semibold text-[#0B47A1] dark:text-[#60A5FA] hover:bg-[#DCEAFE] dark:hover:bg-[#1E3156] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3">
            <Download className="w-4 h-4 text-[#1769E8] dark:text-[#60A5FA]" />
            Install Grobaax App
          </span>
          <ChevronRight className="w-4 h-4 opacity-70" />
        </button>
        <InstallGuideModal open={guideOpen} isIOS={isIOS} onClose={() => setGuideOpen(false)} />
      </>
    );
  }

  if (variant === 'footer') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1769E8] dark:text-[#60A5FA] hover:text-[#0B47A1] transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download App
        </button>
        <InstallGuideModal open={guideOpen} isIOS={isIOS} onClose={() => setGuideOpen(false)} />
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D8E6FF] dark:border-[#243350] bg-[#F1F6FF] dark:bg-[#172541] text-[#0B47A1] dark:text-[#60A5FA] text-xs font-bold hover:bg-[#DCEAFE] dark:hover:bg-[#1E3156] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
      <InstallGuideModal open={guideOpen} isIOS={isIOS} onClose={() => setGuideOpen(false)} />
    </>
  );
}

export function PWAInstallBanner() {
  const { isInstallable, isInstalled, isIOS, bannerDismissed, install, dismissBanner } = usePWAInstall();
  const [ready, setReady] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  // Show smoothly after initial paint so first impression stays calm
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  // Hide if already installed, dismissed, or not ready yet
  if (isInstalled || bannerDismissed || !ready) return null;

  // Show banner automatically when Chromium offers native install OR on iOS Safari
  if (!isInstallable && !isIOS) return null;

  const handleInstall = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setGuideOpen(true);
      } else if (outcome === 'dismissed') {
        dismissBanner();
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <div
        role="dialog"
        aria-label="Install Grobaax app"
        className="fixed bottom-20 md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:w-[360px] z-40 rounded-2xl bg-white dark:bg-[#111A2E] border border-[#D8E6FF] dark:border-[#243350] shadow-xl p-4"
      >
        <div className="flex items-start gap-3">
          <img
            src="/pwa-192x192.png"
            alt="Grobaax"
            className="w-11 h-11 rounded-xl shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-bold text-[#172B4D] dark:text-[#F1F5F9]">
                Install Grobaax App
              </p>
              <button
                type="button"
                onClick={dismissBanner}
                aria-label="Dismiss install banner"
                className="text-[#94A3B8] hover:text-[#475569] dark:hover:text-white -mt-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5A6B85] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
              {isIOS
                ? 'Add Grobaax to your iPhone or iPad home screen for faster access.'
                : 'Download Grobaax on your device for instant app-like access anytime.'}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1769E8] text-white text-xs font-bold hover:bg-[#0B47A1] transition-colors cursor-pointer"
              >
                {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                {isIOS ? 'How to Install' : 'Download App'}
              </button>
              <button
                type="button"
                onClick={dismissBanner}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-[#5A6B85] dark:text-[#94A3B8] hover:bg-[#F3F5F8] dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      </div>
      <InstallGuideModal open={guideOpen} isIOS={isIOS} onClose={() => setGuideOpen(false)} />
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#0B47A1] text-white px-3.5 py-2 text-xs font-semibold shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — showing saved pages.</span>
    </div>
  );
}
