import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register Grobaax service worker for offline support & installability
registerSW({
  immediate: true,
  onRegisterError() {
    // Never interrupt app boot if service worker registration is blocked (e.g. restricted iframe)
  },
});

createRoot(document.getElementById('root')!).render(<App />);
