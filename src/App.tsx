import { ErrorBoundary } from './components/ErrorBoundary';
import { EarthlyticsProvider, useEarthlytics } from './context/EarthlyticsContext';
import { HomeScreen } from './components/HomeScreen';
import { CampusExplorer } from './components/CampusExplorer';
import { PlatformShell } from './components/platform/PlatformShell';
import { BuildingTerminal } from './components/BuildingTerminal';
import { EcoHubModal } from './components/EcoHubModal';
import { AccessPortalModal } from './components/AccessPortalModal';

function EarthlyticsRouter() {
  const { activePage, toast } = useEarthlytics();

  return (
    <>
      {activePage === 'home' && <HomeScreen />}
      {activePage === 'explore' && <CampusExplorer />}
      {activePage === 'platform' && <PlatformShell />}

      <BuildingTerminal />
      <EcoHubModal />
      <AccessPortalModal />

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-18 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl bg-[#10231c]/92 backdrop-blur-md text-white text-xs font-medium border border-white/15 shadow-lg whitespace-nowrap max-w-[92vw] truncate"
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
