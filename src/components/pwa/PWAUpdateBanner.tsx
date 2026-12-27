import { useEffect } from 'react';
import { RefreshCw, Wifi, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

function ProductionPWAUpdater() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check for app updates every 30 minutes while open
      window.setInterval(() => {
        void registration.update();
      }, 30 * 60 * 1000);
    },
    onRegisterError(err) {
      console.warn('Earthlytics service worker registration skipped:', err);
    },
  });

  if (!offlineReady && !needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[65] max-w-sm bg-[#10201a] text-white border border-[#1b4d3a] rounded-xl px-4 py-3 shadow-2xl flex items-start gap-3 text-xs"
    >
      {needRefresh ? (
        <RefreshCw className="w-4 h-4 text-[#facc15] shrink-0 mt-0.5" />
      ) : (
        <Wifi className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
      )}
      <div className="flex-1 min-w-0">
        <div className="font-bold text-white">
          {needRefresh ? 'New version ready' : 'Ready for offline use'}
        </div>
        <p className="text-[11px] text-[#cbd5d1] mt-0.5 leading-snug">
          {needRefresh
            ? 'Reload to apply the latest Earthlytics modules and offline caches.'
            : 'App shell and campus assets are cached for offline QR meter logging.'}
        </p>
        {needRefresh && (
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#facc15] text-[#10201a] font-bold hover:bg-[#fde047] cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reload Now
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          setOfflineReady(false);
          setNeedRefresh(false);
        }}
        aria-label="Dismiss notification"
        className="text-[#94a3b8] hover:text-white cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function PWAUpdateBanner() {
  useEffect(() => {
    if (import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    // Unregister any stale dev/legacy service workers so the dev preview always serves fresh modules
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
  }, []);

  if (!import.meta.env.PROD) return null;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  return <ProductionPWAUpdater />;
}
