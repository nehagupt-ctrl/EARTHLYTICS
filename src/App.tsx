import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EarthlyticsProvider, useEarthlytics } from './context/EarthlyticsContext';
import { HomeScreen } from './components/HomeScreen';
import { CampusExplorer } from './components/CampusExplorer';
import { PlatformShell } from './components/platform/PlatformShell';
import { PublicScorecardView } from './components/platform/PublicScorecardView';
import { MobileFieldAuditMode } from './components/field/MobileFieldAuditMode';
import { BuildingTerminal } from './components/BuildingTerminal';
import { EcoHubModal } from './components/EcoHubModal';
import { AccessPortalModal } from './components/AccessPortalModal';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';

function EarthlyticsRouter() {
  const { activePage, toast } = useEarthlytics();
  const [standaloneScorecard, setStandaloneScorecard] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('scorecard') === '1';
    } catch {
      return false;
    }
  });

  if (standaloneScorecard) {
    return (
      <PublicScorecardView
        standalone
        onExitStandalone={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('scorecard');
          window.history.replaceState({}, '', url.toString());
          setStandaloneScorecard(false);
        }}
      />
    );
  }

  return (
    <>
      <OfflineIndicator />
      {activePage === 'home' && <HomeScreen />}
      {activePage === 'explore' && <CampusExplorer />}
      {activePage === 'platform' && <PlatformShell />}
      {activePage === 'field_mode' && <MobileFieldAuditMode />}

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
