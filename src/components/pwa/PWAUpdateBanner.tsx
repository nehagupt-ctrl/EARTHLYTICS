import { Suspense, lazy, useEffect } from 'react';

const ProductionPWAUpdater = import.meta.env.PROD
  ? lazy(() =>
      import('./ProductionPWAUpdater').then((m) => ({ default: m.ProductionPWAUpdater }))
    )
  : null;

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

  if (!ProductionPWAUpdater) return null;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;

  return (
    <Suspense fallback={null}>
      <ProductionPWAUpdater />
    </Suspense>
  );
}
