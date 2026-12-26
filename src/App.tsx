import { ErrorBoundary } from './components/ErrorBoundary';
import { EarthlyticsProvider, useEarthlytics } from './context/EarthlyticsContext';
import { HomeScreen } from './components/HomeScreen';
import { CampusExplorer } from './components/CampusExplorer';
import { PlatformShell } from './components/platform/PlatformShell';
import { GeneralCampusWorkspace } from './components/anycampus/GeneralCampusWorkspace';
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
      {activePage === 'any_campus' && <GeneralCampusWorkspace />}

      <BuildingTerminal />
      <EcoHubModal />
      <AccessPortalModal />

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
