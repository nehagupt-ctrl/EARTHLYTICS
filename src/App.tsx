import { ErrorBoundary } from './components/ErrorBoundary';
import { EarthlyticsProvider, useEarthlytics } from './context/EarthlyticsContext';
import { HomeScreen } from './components/HomeScreen';
import { CampusExplorer } from './components/CampusExplorer';
import { PlatformShell } from './components/platform/PlatformShell';
import { BuildingTerminal } from './components/BuildingTerminal';
import { EcoHubModal } from './components/EcoHubModal';
import { AccessPortalModal } from './components/AccessPortalModal';
import { QuickSpotModal } from './components/QuickSpotModal';
import { KioskWallView } from './components/KioskWallView';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { PWAUpdateBanner } from './components/pwa/PWAUpdateBanner';

function EarthlyticsRouter() {
  const { activePage, toast } = useEarthlytics();

  return (
    <>
      <OfflineIndicator />
      <PWAUpdateBanner />
      {activePage === 'home' && <HomeScreen />}
      {activePage === 'explore' && <CampusExplorer />}
      {activePage === 'platform' && <PlatformShell />}
      {activePage === 'kiosk' && <KioskWallView />}

      <BuildingTerminal />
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
