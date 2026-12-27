import { Suspense, lazy, type ComponentType } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EarthlyticsProvider, useEarthlytics } from './context/EarthlyticsContext';
import { HomeScreen } from './components/HomeScreen';
import { EcoHubModal } from './components/EcoHubModal';
import { AccessPortalModal } from './components/AccessPortalModal';
import { QuickSpotModal } from './components/QuickSpotModal';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { PWAUpdateBanner } from './components/pwa/PWAUpdateBanner';

function lazyWithRetry<T extends ComponentType<Record<string, never>>>(
  importer: () => Promise<{ default: T }>,
  chunkKey: string
) {
  return lazy(async () => {
    const storageKey = `earthlytics_chunk_retry_${chunkKey}`;
    try {
      const mod = await importer();
      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {
        // Ignore storage errors
      }
      return mod;
    } catch (firstErr) {
      // Retry once after a brief delay for transient network/dev-server glitches
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      try {
        const mod = await importer();
        try {
          window.sessionStorage.removeItem(storageKey);
        } catch {
          // Ignore storage errors
        }
        return mod;
      } catch {
        try {
          if (!window.sessionStorage.getItem(storageKey)) {
            window.sessionStorage.setItem(storageKey, '1');
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
          window.sessionStorage.removeItem(storageKey);
        } catch {
          // Ignore storage errors
        }
        throw firstErr;
      }
    }
  });
}

const CampusExplorer = lazyWithRetry(
  () => import('./components/CampusExplorer').then((m) => ({ default: m.CampusExplorer })),
  'campus-explorer'
);
const PlatformShell = lazyWithRetry(
  () => import('./components/platform/PlatformShell').then((m) => ({ default: m.PlatformShell })),
  'platform-shell'
);
const MobileFieldAuditMode = lazyWithRetry(
  () =>
    import('./components/field/MobileFieldAuditMode').then((m) => ({
      default: m.MobileFieldAuditMode,
    })),
  'field-mode'
);
const KioskWallView = lazyWithRetry(
  () => import('./components/KioskWallView').then((m) => ({ default: m.KioskWallView })),
  'kiosk-wall'
);
const BuildingTerminal = lazyWithRetry(
  () => import('./components/BuildingTerminal').then((m) => ({ default: m.BuildingTerminal })),
  'building-terminal'
);

function ViewLoadingFallback({ label }: { label: string }) {
  return (
    <div className="min-h-screen bg-[#0d1f18] text-[#eef5f0] flex flex-col items-center justify-center p-6 gap-3">
      <div className="w-8 h-8 rounded-full border-2 border-[#facc15]/30 border-t-[#facc15] animate-spin" />
      <div className="text-xs font-semibold tracking-wide text-[#d9e2dc]">{label}</div>
    </div>
  );
}

function EarthlyticsRouter() {
  const { activePage, selectedBuildingId, toast } = useEarthlytics();

  const renderPage = () => {
    switch (activePage) {
      case 'explore':
        return (
          <Suspense fallback={<ViewLoadingFallback label="Loading Campus Explorer..." />}>
            <CampusExplorer />
          </Suspense>
        );
      case 'platform':
        return (
          <Suspense fallback={<ViewLoadingFallback label="Loading Earthlytics Platform..." />}>
            <PlatformShell />
          </Suspense>
        );
      case 'field_mode':
        return (
          <Suspense fallback={<ViewLoadingFallback label="Loading Field Audit Mode..." />}>
            <MobileFieldAuditMode />
          </Suspense>
        );
      case 'kiosk':
        return (
          <Suspense fallback={<ViewLoadingFallback label="Loading Lobby TV Kiosk..." />}>
            <KioskWallView />
          </Suspense>
        );
      case 'home':
      default:
        return <HomeScreen />;
    }
  };

  return (
    <>
      <OfflineIndicator />
      <PWAUpdateBanner />
      {renderPage()}

      {selectedBuildingId && (
        <Suspense fallback={null}>
          <BuildingTerminal />
        </Suspense>
      )}
      <EcoHubModal />
      <AccessPortalModal />
      <QuickSpotModal />

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 bg-[#10201a] text-[#facc15] font-pixel-ui text-[11px] border-2 border-[#facc15] shadow-lg whitespace-nowrap max-w-[92vw] truncate"
        >
          {toast.message}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EarthlyticsProvider>
        <EarthlyticsRouter />
      </EarthlyticsProvider>
    </ErrorBoundary>
  );
}
