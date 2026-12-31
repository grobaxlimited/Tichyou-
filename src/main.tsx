import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import './index.css';

// Recover automatically once if a browser tab holds an outdated HTML/SW pointing to replaced Vercel assets
const RELOAD_GUARD_KEY = 'grobaax-chunk-reload-at';
const forceReloadPage = () => {
  globalThis.location.reload();
};
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const lastReload = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    if (Date.now() - lastReload > 15_000) {
      window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      if ('caches' in globalThis) {
        void globalThis.caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => globalThis.caches.delete(k))))
          .finally(forceReloadPage);
        return;
      }
      forceReloadPage();
    }
  } catch {
    forceReloadPage();
  }
});

// Register Grobaax service worker for offline support & installability
registerSW({
  immediate: true,
  onRegisterError() {
    // Never interrupt app boot if service worker registration is blocked (e.g. restricted iframe)
  },
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
