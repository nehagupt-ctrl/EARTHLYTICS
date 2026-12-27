import { createRoot } from 'react-dom/client';
import './index.css';

function renderBootFallback(rootEl: HTMLElement, message: string) {
  rootEl.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.style.cssText =
    'min-height:100vh;background:#0d1f18;color:#eef5f0;display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,-apple-system,sans-serif;';
  const card = document.createElement('div');
  card.style.cssText =
    'max-width:480px;width:100%;background:#13231d;border:1px solid #254035;border-radius:16px;padding:24px;';
  const title = document.createElement('h1');
  title.style.cssText = 'margin:0 0 8px;font-size:18px;font-weight:700;color:#facc15;';
  title.textContent = 'Earthlytics could not finish loading';
  const body = document.createElement('p');
  body.style.cssText =
    'margin:0 0 16px;font-size:13px;line-height:1.5;color:#cbd5d1;word-break:break-word;';
  body.textContent = message;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Clear Cache & Reload';
  btn.style.cssText =
    'background:#facc15;color:#10201a;border:0;border-radius:10px;padding:10px 16px;font-size:13px;font-weight:700;cursor:pointer;';
  btn.onclick = () => {
    const reload = () => window.location.reload();
    if ('serviceWorker' in navigator) {
      Promise.all([
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister()))),
        'caches' in window
          ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          : Promise.resolve(),
      ])
        .catch(() => {})
        .finally(reload);
    } else {
      reload();
    }
  };
  card.appendChild(title);
  card.appendChild(body);
  card.appendChild(btn);
  wrap.appendChild(card);
  rootEl.appendChild(wrap);
}

const rootEl = document.getElementById('root');

if (rootEl) {
  let mounted = false;

  const onBootError = (detail: unknown) => {
    if (mounted && rootEl.childElementCount > 0) return;
    const msg =
      detail instanceof Error
        ? detail.message
        : typeof detail === 'string'
          ? detail
          : 'A browser module failed to load. Clearing cached data usually resolves this.';
    renderBootFallback(rootEl, msg);
  };

  window.addEventListener('error', (event) => {
    onBootError(event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    onBootError(event.reason);
  });

  import('./App.tsx')
    .then(({ default: App }) => {
      createRoot(rootEl).render(<App />);
      mounted = true;
    })
    .catch((err) => {
      console.error('Earthlytics boot error:', err);
      onBootError(err);
    });
}
