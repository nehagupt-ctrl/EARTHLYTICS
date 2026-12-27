import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Box,
  Building2,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Compass,
  Droplets,
  Eye,
  FileScan,
  FileSpreadsheet,
  FileText,
  Flag,
  Flame,
  Gauge,
  Globe2,
  History,
  Home,
  LayoutDashboard,
  Leaf,
  Lock,
  Mail,
  Menu,
  Monitor,
  QrCode,
  Recycle,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { exportAuditPdf } from '../../lib/exports';
import { ROLE_CONFIG, canAccessModule } from '../../lib/rolePermissions';
import {
  AdminHomeDashboard,
  StudentHomeDashboard,
  ViewerHomeDashboard,
} from './RoleDashboards';
import { ResourceAuditView } from './ResourceAuditView';
import { ResourceAuditWorkflow } from './ResourceAuditWorkflow';
import { BillScannerPanel } from './BillScannerPanel';
import { SolarRainwaterPanel } from './SolarRainwaterPanel';
import { NetZeroSimulatorPanel } from './NetZeroSimulatorPanel';
import { QrFieldLoggerPanel } from './QrFieldLoggerPanel';
import { ApprovalQueueView } from './ApprovalQueueView';
import { ImpactStudioView } from './ImpactStudioView';
import { CampusTwin3DView } from './CampusTwin3DView';
import { CampusHeatmapView } from './CampusHeatmapView';
import { AuditDigestView } from './AuditDigestView';
import { EcoCampaignsView } from './EcoCampaignsView';
import { CarbonLedgerView } from './CarbonLedgerView';
import { TariffOptimizerView } from './TariffOptimizerView';
import { LobbyKioskView } from './LobbyKioskView';
import { CapexPlannerView } from './CapexPlannerView';
import { EcoMindPanel } from './EcoMindPanel';
import { OperationsViews } from './OperationsViews';
import { PWAInstallButton } from '../PWAInstallButton';
import { ThemeToggle } from '../ThemeToggle';
import type { PlatformModule, RoleMode } from '../../types/earthlytics';

const ROLE_THEMES: Record<
  RoleMode,
  {
    sidebarBg: string;
    activeItemBg: string;
    activeItemText: string;
    pageBg: string;
    headerBorder: string;
    brandSub: string;
  }
> = {
  manage: {
    sidebarBg: 'bg-[#0d1f18]',
    activeItemBg: 'bg-[#1b4d3a]',
    activeItemText: 'text-[#facc15]',
    pageBg: 'bg-[#f4f7f3]',
    headerBorder: 'border-[#d6e0d9]',
    brandSub: 'ADMIN COMMAND CENTER',
  },
  monitor: {
    sidebarBg: 'bg-[#102a36]',
    activeItemBg: 'bg-[#1a495c]',
    activeItemText: 'text-[#7dd3fc]',
    pageBg: 'bg-[#f0f7fa]',
    headerBorder: 'border-[#cce0e8]',
    brandSub: 'OVERSIGHT · READ-ONLY',
  },
  explore: {
    sidebarBg: 'bg-[#173026]',
    activeItemBg: 'bg-[#265441]',
    activeItemText: 'text-[#facc15]',
    pageBg: 'bg-[#faf8f2]',
    headerBorder: 'border-[#e3dfd2]',
    brandSub: 'STUDENT ACTION HUB',
  },
};

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: PlatformModule; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: 'Campus',
    items: [
      { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
      { id: 'campus_3d', label: '3D Campus Twin', icon: Box },
      { id: 'heatmap', label: 'Campus Heatmap', icon: Flame },
      { id: 'kiosk', label: 'Lobby TV Kiosk', icon: Monitor },
      { id: 'impact_studio', label: 'Impact Studio', icon: Sparkles },
      { id: 'buildings', label: 'Building Management', icon: Building2 },
    ],
  },
  {
    title: 'Resource Auditing',
    items: [
      { id: 'approvals', label: 'Approvals Queue', icon: CheckCircle2 },
      { id: 'audit_workflow', label: 'Audit Workflow', icon: ClipboardCheck },
      { id: 'bill_scanner', label: 'Bill Scanner (OCR)', icon: FileScan },
      { id: 'qr_log', label: 'QR Field Logging', icon: QrCode },
      { id: 'electricity', label: 'Electricity Audit', icon: Zap },
      { id: 'water', label: 'Water Audit', icon: Droplets },
      { id: 'waste', label: 'Waste Management', icon: Recycle },
      { id: 'data_manager', label: 'Data Manager (CSV/XLSX)', icon: Upload },
      { id: 'occupancy', label: 'Occupancy Management', icon: Users },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { id: 'analytics', label: 'Resource Analytics', icon: BarChart3 },
      { id: 'normalization', label: 'Normalization', icon: Gauge },
      { id: 'carbon_ledger', label: 'Scope 1-2-3 Carbon', icon: Leaf },
      { id: 'tariff_optimizer', label: 'Tariff Optimizer', icon: Zap },
      { id: 'capex_planner', label: 'CapEx & Payback', icon: Wallet },
      { id: 'solar_rainwater', label: 'Solar & Rainwater', icon: Sun },
      { id: 'net_zero', label: 'Net-Zero Simulator', icon: SlidersHorizontal },
      { id: 'ecomind', label: 'EcoMind AI Assistant', icon: Bot },
      { id: 'anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
    ],
  },
  {
    title: 'Conservation',
    items: [
      { id: 'tasks', label: 'Conservation Tasks', icon: CheckSquare },
      { id: 'campaigns', label: 'Eco Campaigns', icon: Flag },
      { id: 'interventions', label: 'Impact Tracker', icon: TrendingUp },
      { id: 'gamification', label: 'Campus Gamification', icon: Award },
      { id: 'achievements', label: 'Achievements & Ranks', icon: Trophy },
    ],
  },
  {
    title: 'Management',
    items: [
      { id: 'reports', label: 'Audit Reports', icon: FileText },
      { id: 'digest', label: 'Monthly Digest', icon: Mail },
      { id: 'history', label: 'Data History', icon: History },
      { id: 'users', label: 'User Management', icon: ShieldCheck },
      { id: 'departments', label: 'Departments', icon: FileSpreadsheet },
      { id: 'guidebook', label: 'Knowledge Base', icon: BookOpen },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function PlatformShell() {
  const {
    activeModule,
    setActiveModule,
    setActivePage,
    roleMode,
    setRoleMode,
    setAccessModalOpen,
    buildings,
    logs,
    anomalies,
    tasks,
    settings,
    notifications,
    changeRecords,
    fieldReadings,
    auditAssumptions,
  } = useEarthlytics();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const roleCfg = ROLE_CONFIG[roleMode];
  const theme = ROLE_THEMES[roleMode];
  const isModuleAllowed = canAccessModule(roleMode, activeModule);

  const handleInstantSwitch = (nextRole: RoleMode) => {
    setRoleMode(nextRole);
    if (!canAccessModule(nextRole, activeModule)) {
      setActiveModule('overview');
    }
  };

  const visibleNavGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        title: group.title,
        items: group.items
          .filter((item) => canAccessModule(roleMode, item.id))
          .map((item) => {
            if (item.id === 'overview') {
              return {
                ...item,
                label:
                  roleMode === 'manage'
                    ? 'Command Center'
                    : roleMode === 'monitor'
                      ? 'Oversight Brief'
                      : 'Action Hub',
              };
            }
            if (item.id === 'approvals' && roleMode === 'explore') {
              return { ...item, label: 'My Submissions' };
            }
            return item;
          }),
      })).filter((group) => group.items.length > 0),
    [roleMode]
  );

  const openAnomalies = anomalies.filter((a) => a.status !== 'resolved').length;
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const pendingReadingsCount = useMemo(
    () => fieldReadings.filter((r) => r.approvalStatus === 'pending').length,
    [fieldReadings]
  );
  const pendingChangesCount = useMemo(
    () => changeRecords.filter((c) => (c.approvalStatus ?? 'approved') === 'pending').length,
    [changeRecords]
  );
  const pendingApprovals = pendingReadingsCount + pendingChangesCount;

  const moduleHeading = useMemo(() => {
    if (activeModule === 'overview') {
      return roleMode === 'manage'
        ? 'Command Center'
        : roleMode === 'monitor'
          ? 'Oversight Brief'
          : 'Action Hub';
    }
    if (activeModule === 'approvals') {
      return roleMode === 'explore' ? 'My Submissions' : 'Approvals Queue';
    }
    if (activeModule === 'campus_3d') return '3D Campus Twin';
    if (activeModule === 'heatmap') return 'Campus Heatmap';
    if (activeModule === 'kiosk') return 'Lobby TV Kiosk';
    if (activeModule === 'carbon_ledger') return 'Scope 1, 2 & 3 Carbon Ledger';
    if (activeModule === 'tariff_optimizer') return 'Peak-Demand Tariff Optimizer';
    if (activeModule === 'capex_planner') return 'CapEx & Payback Planner';
    if (activeModule === 'digest') return 'Monthly Digest & Alerts';
    if (activeModule === 'campaigns') return 'Eco Campaigns & Certificates';
    if (activeModule === 'impact_studio') return 'Impact Studio';
    return activeModule.replace(/_/g, ' ');
  }, [activeModule, roleMode]);

  const sidebarContent = (
    <div className={`flex flex-col h-full ${theme.sidebarBg} text-white transition-colors duration-200`}>
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActivePage('home')}
          className="text-left cursor-pointer"
        >
          <div className="font-pixel-title text-xs text-[#facc15]">EARTHLYTICS</div>
          <div className={`text-[10px] font-semibold tracking-wider mt-1.5 ${theme.activeItemText}`}>
            {theme.brandSub}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-white/80"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Quick switch to pixel world */}
      <div className="px-3 py-3 border-b border-white/10 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setActivePage('home')}
          className="inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-semibold bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" /> Home
        </button>
        <button
          type="button"
          onClick={() => setActivePage('explore')}
          className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-semibold rounded-lg cursor-pointer ${theme.activeItemBg} ${theme.activeItemText}`}
        >
          <Compass className="w-3.5 h-3.5" /> Explore
        </button>
      </div>

      {/* Role-Filtered Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {visibleNavGroups.map((group) => (
          <div key={group.title}>
            <div className="px-2.5 text-[10px] font-semibold tracking-wider text-white/55 mb-1.5">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      active
                        ? `${theme.activeItemBg} ${theme.activeItemText} font-semibold`
                        : 'text-[#d9e2dc] hover:bg-white/8'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'approvals' && pendingApprovals > 0 && (
                      <span className="font-mono-tabular text-[10px] text-[#facc15] font-bold">
                        {pendingApprovals}
                      </span>
                    )}
                    {item.id === 'anomalies' && openAnomalies > 0 && (
                      <span className="font-mono-tabular text-[10px] text-[#fca5a5] font-bold">
                        {openAnomalies}
                      </span>
                    )}
                    {item.id === 'notifications' && unreadNotifs > 0 && (
                      <span className="font-mono-tabular text-[10px] text-[#facc15] font-bold">
                        {unreadNotifs}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Standalone Any Campus Launcher + Role Portal */}
      <div className="p-3 border-t border-white/10 space-y-2">
        <button
          type="button"
          onClick={() => {
            setActivePage('any_campus');
            setMobileMenuOpen(false);
          }}
          className="w-full px-3 py-2 text-xs font-semibold bg-[#145b68]/85 hover:bg-[#145b68] text-[#e0f2fe] rounded-lg flex items-center justify-between cursor-pointer transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Globe2 className="w-3.5 h-3.5 text-[#7dd3fc]" />
            Any Campus Suite
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-[#7dd3fc]" />
        </button>

        <button
          type="button"
          onClick={() => setAccessModalOpen(true)}
          className="w-full px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 rounded-lg flex items-center justify-between cursor-pointer"
        >
          <span>Role Permissions</span>
          <span className={theme.activeItemText}>{roleCfg.shortLabel}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen flex ${theme.pageBg} text-[#10201a] transition-colors duration-200`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[82vw] h-full">{sidebarContent}</div>
          <div className="flex-1 bg-[#10201a]/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className={`sticky top-0 z-30 h-14 px-4 sm:px-5 bg-white border-b ${theme.headerBorder} flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded hover:bg-[#f6f8f5]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#52635b] truncate hidden sm:block">
              ABBS Bengaluru ·{' '}
              <span className="text-[#10201a] font-semibold capitalize">{moduleHeading}</span>
            </div>
          </div>

          {/* Instant 1-Click Role Switcher Segmented Control */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="inline-flex p-0.5 rounded-lg bg-[#f1f4f2] border border-[#d9e2dc]"
              role="group"
              aria-label="Switch workspace role"
            >
              {([
                { id: 'manage' as const, label: 'Admin', icon: ShieldCheck, activeClass: 'bg-[#0d1f18] text-[#facc15]' },
                { id: 'monitor' as const, label: 'Viewer', icon: Eye, activeClass: 'bg-[#102a36] text-[#7dd3fc]' },
                { id: 'explore' as const, label: 'Student', icon: Sparkles, activeClass: 'bg-[#173026] text-[#86efac]' },
              ]).map((r) => {
                const Icon = r.icon;
                const active = roleMode === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleInstantSwitch(r.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active ? r.activeClass : 'text-[#52635b] hover:text-[#10201a]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {r.label}
                  </button>
                );
              })}
            </div>

            <ThemeToggle />

            <div className="hidden xl:inline-flex">
              <PWAInstallButton />
            </div>

            {roleCfg.canExportReports && (
              <button
                type="button"
                onClick={() =>
                  exportAuditPdf({
                    buildings,
                    logs,
                    anomalies,
                    tasks,
                    settings,
                    changeRecords,
                    assumptions: auditAssumptions,
                  })
                }
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
              >
                PDF Report
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveModule('ecomind')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5" /> EcoMind AI
            </button>
          </div>
        </header>

        <main
          className={
            activeModule === 'campus_3d'
              ? 'flex-1 p-3 sm:p-4 w-full'
              : 'flex-1 p-5 sm:p-7 max-w-6xl w-full mx-auto'
          }
        >
          {/* Restricted Module Guard */}
          {!isModuleAllowed ? (
            <div className="max-w-lg mx-auto my-12 bg-white border border-[#d9e2dc] rounded-2xl p-8 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-xl bg-[#f6f8f5] border border-[#d9e2dc] flex items-center justify-center">
                <Lock className="w-5 h-5 text-[#52635b]" />
              </div>
              <div className="space-y-1">
                <h1 className="text-lg font-bold text-[#10201a]">Access Restricted</h1>
                <p className="text-sm text-[#52635b]">
                  <span className="capitalize font-semibold text-[#10201a]">{moduleHeading}</span> is not available in{' '}
                  <strong>{roleCfg.shortLabel}</strong> mode ({roleCfg.tagline}).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModule('overview')}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
                >
                  Return to {roleCfg.shortLabel} Home
                </button>
                <button
                  type="button"
                  onClick={() => setAccessModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Role Permissions
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeModule === 'overview' && roleMode === 'manage' && <AdminHomeDashboard />}
              {activeModule === 'overview' && roleMode === 'monitor' && <ViewerHomeDashboard />}
              {activeModule === 'overview' && roleMode === 'explore' && <StudentHomeDashboard />}

              {activeModule === 'approvals' && <ApprovalQueueView />}
              {activeModule === 'impact_studio' && <ImpactStudioView />}
              {activeModule === 'campus_3d' && <CampusTwin3DView />}
              {activeModule === 'heatmap' && <CampusHeatmapView />}
              {activeModule === 'kiosk' && <LobbyKioskView />}
              {activeModule === 'carbon_ledger' && <CarbonLedgerView />}
              {activeModule === 'tariff_optimizer' && <TariffOptimizerView />}
              {activeModule === 'capex_planner' && <CapexPlannerView />}
              {activeModule === 'digest' && <AuditDigestView />}
              {activeModule === 'campaigns' && <EcoCampaignsView />}
              {activeModule === 'audit_workflow' && <ResourceAuditWorkflow />}
              {activeModule === 'bill_scanner' && <BillScannerPanel />}
              {activeModule === 'solar_rainwater' && <SolarRainwaterPanel />}
              {activeModule === 'net_zero' && <NetZeroSimulatorPanel />}
              {activeModule === 'qr_log' && <QrFieldLoggerPanel />}

              {(activeModule === 'electricity' ||
                activeModule === 'water' ||
                activeModule === 'waste' ||
                activeModule === 'data_manager') && <ResourceAuditView mode={activeModule} />}

              {activeModule === 'ecomind' && <EcoMindPanel />}

              {activeModule !== 'overview' &&
                activeModule !== 'approvals' &&
                activeModule !== 'impact_studio' &&
                activeModule !== 'campus_3d' &&
                activeModule !== 'heatmap' &&
                activeModule !== 'kiosk' &&
                activeModule !== 'carbon_ledger' &&
                activeModule !== 'tariff_optimizer' &&
                activeModule !== 'capex_planner' &&
                activeModule !== 'digest' &&
                activeModule !== 'campaigns' &&
                activeModule !== 'audit_workflow' &&
                activeModule !== 'bill_scanner' &&
                activeModule !== 'solar_rainwater' &&
                activeModule !== 'net_zero' &&
                activeModule !== 'qr_log' &&
                activeModule !== 'electricity' &&
                activeModule !== 'water' &&
                activeModule !== 'waste' &&
                activeModule !== 'data_manager' &&
                activeModule !== 'ecomind' && <OperationsViews module={activeModule} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
