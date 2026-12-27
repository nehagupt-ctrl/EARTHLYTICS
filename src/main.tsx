import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

try {
  const saved = window.localStorage.getItem('earthlytics_theme_v1');
  const initial =
    saved === 'dark' || saved === 'light'
      ? saved
      : window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
  document.documentElement.setAttribute('data-theme', initial);
  document.documentElement.classList.toggle('dark', initial === 'dark');
  document.documentElement.style.colorScheme = initial;
} catch {
  // Ignore storage access errors
}

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator && typeof window !== 'undefined') {
  window.addEventListener('load', () => {
    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Registration may be blocked in restricted iframe contexts.
      });
    } else {
      // Unregister stale dev service workers and clear old caches to prevent blank screens during development
      navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const reg of regs) {
          void reg.unregister();
        }
      }).catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => {
          for (const key of keys) {
            if (key.startsWith('earthlytics-pwa')) {
              void caches.delete(key);
            }
          }
        }).catch(() => {});
      }
    }
  });
}
