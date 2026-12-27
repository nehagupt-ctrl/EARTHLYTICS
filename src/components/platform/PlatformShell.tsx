import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  BarChart3,
  BatteryCharging,
  Bell,
  BookOpen,
  Bot,
  Box,
  Briefcase,
  Building2,
  Calculator,
  CalendarDays,
  Camera,
  Car,
  CheckSquare,
  ClipboardCheck,
  CloudRain,
  Compass,
  Droplets,
  FileScan,
  FileSpreadsheet,
  FileText,
  Flame,
  Gauge,
  Gift,
  GitCompareArrows,
  Globe2,
  History,
  Home,
  Inbox,
  Languages,
  LayoutDashboard,
  Leaf,
  Lock,
  Megaphone,
  Menu,
  MonitorPlay,
  Moon,
  Printer,
  QrCode,
  Radio,
  Recycle,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  Utensils,
  Wallet,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { setAppLanguage, SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../i18n';
import {
  ALL_PLATFORM_MODULES,
  ROLE_CONFIG,
  canAccessModule,
  getRequiredRoleForModule,
} from '../../lib/rolePermissions';
import { summarizeReviewCounts, buildUnifiedReviewInbox } from '../../lib/reviewQueue';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import type { PlatformModule } from '../../types/earthlytics';

const AdminHomeDashboard = lazy(() =>
  import('./RoleDashboards').then((m) => ({ default: m.AdminHomeDashboard }))
);
const StudentHomeDashboard = lazy(() =>
  import('./RoleDashboards').then((m) => ({ default: m.StudentHomeDashboard }))
);
const ViewerHomeDashboard = lazy(() =>
  import('./RoleDashboards').then((m) => ({ default: m.ViewerHomeDashboard }))
);
const ResourceAuditView = lazy(() =>
  import('./ResourceAuditView').then((m) => ({ default: m.ResourceAuditView }))
);
const ResourceAuditWorkflow = lazy(() =>
  import('./ResourceAuditWorkflow').then((m) => ({ default: m.ResourceAuditWorkflow }))
);
const BillScannerPanel = lazy(() =>
  import('./BillScannerPanel').then((m) => ({ default: m.BillScannerPanel }))
);
const SolarRainwaterPanel = lazy(() =>
  import('./SolarRainwaterPanel').then((m) => ({ default: m.SolarRainwaterPanel }))
);
const NetZeroSimulatorPanel = lazy(() =>
  import('./NetZeroSimulatorPanel').then((m) => ({ default: m.NetZeroSimulatorPanel }))
);
const QrFieldLoggerPanel = lazy(() =>
  import('./QrFieldLoggerPanel').then((m) => ({ default: m.QrFieldLoggerPanel }))
);
const BmsTelemetryPanel = lazy(() =>
  import('./BmsTelemetryPanel').then((m) => ({ default: m.BmsTelemetryPanel }))
);
const Scope3YoYPanel = lazy(() =>
  import('./Scope3YoYPanel').then((m) => ({ default: m.Scope3YoYPanel }))
);
const FacultyReviewInbox = lazy(() =>
  import('./FacultyReviewInbox').then((m) => ({ default: m.FacultyReviewInbox }))
);
const EcoMindPanel = lazy(() =>
  import('./EcoMindPanel').then((m) => ({ default: m.EcoMindPanel }))
);
const OperationsViews = lazy(() =>
  import('./OperationsViews').then((m) => ({ default: m.OperationsViews }))
);
const CampusSiteMap = lazy(() =>
  import('./CampusSiteMap').then((m) => ({ default: m.CampusSiteMap }))
);
const BoardBriefView = lazy(() =>
  import('./BoardBriefView').then((m) => ({ default: m.BoardBriefView }))
);
const ApprovalQueueView = lazy(() =>
  import('./ApprovalQueueView').then((m) => ({ default: m.ApprovalQueueView }))
);
const AuditDigestView = lazy(() =>
  import('./AuditDigestView').then((m) => ({ default: m.AuditDigestView }))
);
const CampusHeatmapView = lazy(() =>
  import('./CampusHeatmapView').then((m) => ({ default: m.CampusHeatmapView }))
);
const CampusTwin3DView = lazy(() =>
  import('./CampusTwin3DView').then((m) => ({ default: m.CampusTwin3DView }))
);
const CapexPlannerView = lazy(() =>
  import('./CapexPlannerView').then((m) => ({ default: m.CapexPlannerView }))
);
const CarbonLedgerView = lazy(() =>
  import('./CarbonLedgerView').then((m) => ({ default: m.CarbonLedgerView }))
);
const EcoCampaignsView = lazy(() =>
  import('./EcoCampaignsView').then((m) => ({ default: m.EcoCampaignsView }))
);
const ImpactStudioView = lazy(() =>
  import('./ImpactStudioView').then((m) => ({ default: m.ImpactStudioView }))
);
const LobbyKioskView = lazy(() =>
  import('./LobbyKioskView').then((m) => ({ default: m.LobbyKioskView }))
);
const TariffOptimizerView = lazy(() =>
  import('./TariffOptimizerView').then((m) => ({ default: m.TariffOptimizerView }))
);
const GeneralCampusWorkspace = lazy(() =>
  import('../anycampus/GeneralCampusWorkspace').then((m) => ({ default: m.GeneralCampusWorkspace }))
);
const CommandPaletteModal = lazy(() =>
  import('./CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const BengaluruWeatherWidget = lazy(() =>
  import('./BengaluruWeatherWidget').then((m) => ({ default: m.BengaluruWeatherWidget }))
);
const QrSignageStudioView = lazy(() =>
  import('./QrSignageStudioView').then((m) => ({ default: m.QrSignageStudioView }))
);
const PowerDownChallengeView = lazy(() =>
  import('./PowerDownChallengeView').then((m) => ({ default: m.PowerDownChallengeView }))
);
const CalendarTariffSimulatorView = lazy(() =>
  import('./CalendarTariffSimulatorView').then((m) => ({ default: m.CalendarTariffSimulatorView }))
);
const PublicScorecardView = lazy(() =>
  import('./PublicScorecardView').then((m) => ({ default: m.PublicScorecardView }))
);
const EcoRewardsDeskView = lazy(() =>
  import('./EcoRewardsDeskView').then((m) => ({ default: m.EcoRewardsDeskView }))
);
const WaterSourceSimulatorView = lazy(() =>
  import('./WaterSourceSimulatorView').then((m) => ({ default: m.WaterSourceSimulatorView }))
);
const BillReconciliationView = lazy(() =>
  import('./BillReconciliationView').then((m) => ({ default: m.BillReconciliationView }))
);
const MultiCampusBenchmarkView = lazy(() =>
  import('./MultiCampusBenchmarkView').then((m) => ({ default: m.MultiCampusBenchmarkView }))
);
const CanteenWasteTrackerView = lazy(() =>
  import('./CanteenWasteTrackerView').then((m) => ({ default: m.CanteenWasteTrackerView }))
);
const MobilityPlannerView = lazy(() =>
  import('./MobilityPlannerView').then((m) => ({ default: m.MobilityPlannerView }))
);
const SolarBatterySimulatorView = lazy(() =>
  import('./SolarBatterySimulatorView').then((m) => ({ default: m.SolarBatterySimulatorView }))
);
const WarRoomView = lazy(() =>
  import('./WarRoomView').then((m) => ({ default: m.WarRoomView }))
);
const ForecastingView = lazy(() =>
  import('./ForecastingView').then((m) => ({ default: m.ForecastingView }))
);
const FaultTreeView = lazy(() =>
  import('./FaultTreeView').then((m) => ({ default: m.FaultTreeView }))
);
const AuditVerifierView = lazy(() =>
  import('./AuditVerifierView').then((m) => ({ default: m.AuditVerifierView }))
);
const NaacBinderView = lazy(() =>
  import('./NaacBinderView').then((m) => ({ default: m.NaacBinderView }))
);
const MonteCarloView = lazy(() =>
  import('./MonteCarloView').then((m) => ({ default: m.MonteCarloView }))
);
const PeerBenchmarkView = lazy(() =>
  import('./PeerBenchmarkView').then((m) => ({ default: m.PeerBenchmarkView }))
);
const GreenGradePostersPanel = lazy(() =>
  import('./GreenGradePostersPanel').then((m) => ({ default: m.GreenGradePostersPanel }))
);
const WasteSnapSorterPanel = lazy(() =>
  import('./WasteSnapSorterPanel').then((m) => ({ default: m.WasteSnapSorterPanel }))
);
const ZeroWasteEventsView = lazy(() =>
  import('./ZeroWasteEventsView').then((m) => ({ default: m.ZeroWasteEventsView }))
);
const ShutdownSweepView = lazy(() =>
  import('./ShutdownSweepView').then((m) => ({ default: m.ShutdownSweepView }))
);
const CampusWrappedModal = lazy(() =>
  import('./CampusWrappedModal').then((m) => ({ default: m.CampusWrappedModal }))
);

function ModuleLoadingFallback() {
  return (
    <div className="min-h-[320px] flex flex-col items-center justify-center gap-3 p-8 text-[#52635b]">
      <div className="w-7 h-7 rounded-full border-2 border-[#1b4d3a]/25 border-t-[#1b4d3a] animate-spin" />
      <div className="text-xs font-medium">Loading view...</div>
    </div>
  );
}

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: PlatformModule; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: 'Campus & Executive',
    items: [
      { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
      { id: 'board_brief', label: 'Executive Board Brief', icon: Briefcase },
      { id: 'war_room', label: 'War Room Command', icon: Radio },
      { id: 'campus_3d', label: '3D Campus Twin', icon: Box },
      { id: 'heatmap', label: 'Thermal & Load Heatmap', icon: Flame },
      { id: 'kiosk', label: 'Lobby Kiosk Display', icon: MonitorPlay },
      { id: 'public_scorecard', label: 'Public Scorecard', icon: BadgeCheck },
      { id: 'buildings', label: 'Building Management', icon: Building2 },
      { id: 'general_campus', label: 'Any-Campus Workspace', icon: Globe2 },
      { id: 'multi_campus_bench', label: 'Multi-Campus Benchmark', icon: GitCompareArrows },
    ],
  },
  {
    title: 'Resource Auditing',
    items: [
      { id: 'audit_workflow', label: 'Audit Workflow', icon: ClipboardCheck },
      { id: 'review_inbox', label: 'Faculty Review Inbox', icon: Inbox },
      { id: 'approvals', label: 'Field Approval Queue', icon: ShieldCheck },
      { id: 'bill_scanner', label: 'Bill Scanner (OCR)', icon: FileScan },
      { id: 'bill_reconciliation', label: 'Bill Reconciliation', icon: Scale },
      { id: 'qr_log', label: 'QR Field Logging', icon: QrCode },
      { id: 'qr_signage', label: 'QR Signage Studio', icon: Printer },
      { id: 'green_grades', label: 'Green Grade Posters', icon: Award },
      { id: 'bms_telemetry', label: 'Smart-Meter API', icon: Radio },
      { id: 'electricity', label: 'Electricity Audit', icon: Zap },
      { id: 'water', label: 'Water Audit', icon: Droplets },
      { id: 'waste', label: 'Waste Management', icon: Recycle },
      { id: 'waste_sorter', label: 'Which Bin? AI Sorter', icon: Camera },
      { id: 'canteen_waste', label: 'Canteen Food & Plastic', icon: Utensils },
      { id: 'data_manager', label: 'Data Manager (CSV/XLSX)', icon: Upload },
      { id: 'occupancy', label: 'Occupancy Management', icon: Users },
    ],
  },
  {
    title: 'Intelligence & Finance',
    items: [
      { id: 'analytics', label: 'Resource Analytics', icon: BarChart3 },
      { id: 'impact_studio', label: 'Impact Studio', icon: Sparkles },
      { id: 'carbon_ledger', label: 'Carbon Ledger', icon: Leaf },
      { id: 'scope3', label: 'Scope 3 & YoY Trends', icon: TrendingUp },
      { id: 'tariff_optimizer', label: 'BESCOM Tariff Optimizer', icon: Calculator },
      { id: 'calendar_tariff', label: 'Exam/Holiday Tariff', icon: CalendarDays },
      { id: 'water_simulator', label: 'Water Tanker Simulator', icon: CloudRain },
      { id: 'capex_planner', label: 'CapEx ROI Planner', icon: Wallet },
      { id: 'normalization', label: 'Normalization', icon: Gauge },
      { id: 'solar_rainwater', label: 'Solar & Rainwater', icon: Sun },
      { id: 'solar_battery', label: 'Solar + Battery Sim', icon: BatteryCharging },
      { id: 'net_zero', label: 'Net-Zero Simulator', icon: SlidersHorizontal },
      { id: 'forecasting', label: 'Predictive Forecasting', icon: TrendingUp },
      { id: 'fault_tree', label: 'Fault-Tree Diagnostics', icon: GitCompareArrows },
      { id: 'monte_carlo', label: 'Monte Carlo CAPEX Risk', icon: Wallet },
      { id: 'peer_benchmark', label: 'Peer Outlier Clusters', icon: Award },
      { id: 'ecomind', label: 'EcoMind AI Assistant', icon: Bot },
      { id: 'anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
    ],
  },
  {
    title: 'Conservation & Community',
    items: [
      { id: 'tasks', label: 'Conservation Tasks', icon: CheckSquare },
      { id: 'interventions', label: 'Impact Tracker', icon: TrendingUp },
      { id: 'campaigns', label: 'Eco Campaigns', icon: Megaphone },
      { id: 'zero_waste_events', label: 'Zero-Waste Events', icon: Leaf },
      { id: 'shutdown_sweep', label: '8 PM Shutdown Sweep', icon: Moon },
      { id: 'power_down', label: 'Power-Down Challenge', icon: ZapOff },
      { id: 'eco_rewards', label: 'Eco-Rewards Desk', icon: Gift },
      { id: 'mobility_planner', label: 'Carpool & EV Planner', icon: Car },
      { id: 'gamification', label: 'Campus Gamification', icon: Award },
      { id: 'achievements', label: 'Achievements & Ranks', icon: Trophy },
    ],
  },
  {
    title: 'Management',
    items: [
      { id: 'digest', label: 'Audit Digest', icon: FileText },
      { id: 'naac_binder', label: 'NAAC/NIRF PDF Binder', icon: BookOpen },
      { id: 'audit_verifier', label: 'SHA-256 Bundle Verify', icon: ShieldCheck },
      { id: 'reports', label: 'Compliance & Reports', icon: FileText },
      { id: 'history', label: 'Data History', icon: History },
      { id: 'users', label: 'Role Manager', icon: ShieldCheck },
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
    isAdminVerified,
    themeMode,
    toggleTheme,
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
    offlineQueue,
    setSelectedBuildingId,
    showToast,
    setLang,
  } = useEarthlytics();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [demoShortlist, setDemoShortlist] = useState(false);
  const [workspaceFilter, setWorkspaceFilter] = useState<string>('all');
  const [showClassicOverview, setShowClassicOverview] = useState(false);
  const { t, i18n } = useTranslation();
  const currentLang: SupportedLanguage =
    i18n.language === 'kn' || i18n.language === 'hi' ? i18n.language : 'en';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const roleConfig = ROLE_CONFIG[roleMode];
  const isModuleAllowed = canAccessModule(roleMode, activeModule);

  const WORKSPACE_TABS = [
    { id: 'all', label: 'All' },
    { id: 'Campus & Executive', label: 'Command' },
    { id: 'Resource Auditing', label: 'Audit' },
    { id: 'Intelligence & Finance', label: 'Plan' },
    { id: 'Conservation & Community', label: 'Community' },
    { id: 'Management', label: 'Reports' },
  ];

  const roleFilteredNavGroups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((item) => canAccessModule(roleMode, item.id)),
      })).filter((g) => g.items.length > 0),
    [roleMode]
  );

  const visibleWorkspaceTabs = useMemo(
    () =>
      WORKSPACE_TABS.filter(
        (ws) => ws.id === 'all' || roleFilteredNavGroups.some((g) => g.title === ws.id)
      ),
    [roleFilteredNavGroups]
  );

  useEffect(() => {
    if (
      workspaceFilter !== 'all' &&
      !roleFilteredNavGroups.some((g) => g.title === workspaceFilter)
    ) {
      setWorkspaceFilter('all');
    }
  }, [roleFilteredNavGroups, workspaceFilter]);

  const visibleNavGroups = useMemo(() => {
    const DEMO_IDS = new Set<PlatformModule>([
      'campus_3d',
      'overview',
      'shutdown_sweep',
      'buildings',
      'waste_sorter',
      'zero_waste_events',
      'public_scorecard',
    ]);
    if (demoShortlist) {
      const items = roleFilteredNavGroups
        .flatMap((g) => g.items)
        .filter((item) => DEMO_IDS.has(item.id));
      // Deduplicate in showcase order
      const order = [
        'campus_3d',
        'overview',
        'shutdown_sweep',
        'buildings',
        'waste_sorter',
        'zero_waste_events',
        'public_scorecard',
      ];
      const byId = new Map(items.map((it) => [it.id, it]));
      const ordered = order
        .map((id) => byId.get(id as PlatformModule))
        .filter((it): it is NonNullable<typeof it> => Boolean(it));
      return [{ title: 'PRESENTER SHORTLIST', items: ordered }];
    }
    return workspaceFilter === 'all'
      ? roleFilteredNavGroups
      : roleFilteredNavGroups.filter((g) => g.title === workspaceFilter);
  }, [demoShortlist, roleFilteredNavGroups, workspaceFilter]);

  const paletteModules = useMemo(
    () =>
      NAV_GROUPS.flatMap((g) =>
        g.items.map((item) => ({
          id: item.id,
          label: item.label,
          workspace: g.title,
        }))
      ),
    []
  );

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);
  const totalE = latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
  const totalW = latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
  const totalS = latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
  const openAnomalies = anomalies.filter((a) => a.status !== 'resolved').length;
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const pendingReviewCount = useMemo(
    () => summarizeReviewCounts(buildUnifiedReviewInbox(fieldReadings, changeRecords)).pending,
    [changeRecords, fieldReadings]
  );
  const provenanceSummary = useMemo(() => {
    const conceptIds = new Set(buildings.filter((b) => b.isConcept).map((b) => b.id));
    const refIds = new Set(buildings.filter((b) => b.isNearCampusRef).map((b) => b.id));
    const verified = latestLogs.filter(
      (l) => l.verified && !conceptIds.has(l.buildingId) && !refIds.has(l.buildingId)
    ).length;
    const refs = latestLogs.filter((l) => refIds.has(l.buildingId)).length;
    const concepts = latestLogs.filter((l) => conceptIds.has(l.buildingId)).length;
    return { verified, refs, concepts };
  }, [buildings, latestLogs]);

  const trendData = useMemo(
    () =>
      months.map((m) => ({
        month: m.slice(5),
        kwh: logs.filter((l) => l.month === m && l.resource === 'electricity').reduce((s, l) => s + l.value, 0),
      })),
    [months, logs]
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#10201a] text-white">
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActivePage('home')}
          className="text-left cursor-pointer"
        >
          <div className="font-pixel-title text-xs text-[#facc15]">EARTHLYTICS</div>
          <div className="text-[11px] text-[#d9e2dc] mt-1">ABBS Bengaluru</div>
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

      {/* Quick switch to pixel world & mobile field mode */}
      <div className="px-3 py-3 border-b border-white/10 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-semibold bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" /> {t('platform.sidebar.home')}
          </button>
          <button
            type="button"
            onClick={() => setActivePage('explore')}
            className="inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-semibold bg-[#1b4d3a] text-[#facc15] hover:bg-[#226048] rounded-lg cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" /> {t('platform.sidebar.explore')}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('field_mode')}
          className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-semibold bg-white/8 hover:bg-white/15 text-[#d9f99d] border border-white/10 rounded-lg cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>{t('platform.sidebar.mobileFieldMode')}</span>
          {offlineQueue.length > 0 && (
            <span className="font-mono-tabular text-[10px] font-bold text-[#10201a] bg-[#facc15] px-1.5 rounded">
              {offlineQueue.length}
            </span>
          )}
        </button>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setDemoShortlist((v) => !v)}
            className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[10.5px] font-bold rounded-lg border cursor-pointer transition-colors ${
              demoShortlist
                ? 'bg-[#facc15] text-[#10201a] border-[#facc15]'
                : 'bg-white/6 text-[#facc15] border-[#facc15]/35 hover:bg-white/12'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            {demoShortlist ? 'Show All' : 'Demo Top 7'}
          </button>
          <button
            type="button"
            onClick={async () => {
              const url = `${window.location.origin}/?public=1`;
              try {
                await navigator.clipboard.writeText(url);
                showToast('Copied public Judge Link to clipboard');
              } catch {
                showToast(url);
              }
            }}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[10.5px] font-semibold rounded-lg border border-white/15 bg-white/8 text-[#e6ede9] hover:border-[#facc15] cursor-pointer"
          >
            <BadgeCheck className="w-3 h-3 text-[#86efac]" />
            Copy Judge Link
          </button>
        </div>
      </div>

      {/* 5-Workspace Filter */}
      <div className="px-3 pt-2.5 pb-1.5 border-b border-white/10">
        <div className="grid grid-cols-3 gap-1">
          {visibleWorkspaceTabs.map((ws) => {
            const active = workspaceFilter === ws.id;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => setWorkspaceFilter(ws.id)}
                className={`px-1.5 py-1.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer truncate ${
                  active
                    ? 'bg-[#facc15] text-[#10201a]'
                    : 'bg-white/5 text-[#c7d6ce] hover:bg-white/12'
                }`}
              >
                {t(`platform.tabs.${ws.id}`, { defaultValue: ws.label })}
              </button>
            );
          })}
        </div>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {visibleNavGroups.map((group) => (
          <div key={group.title}>
            <div className="px-2.5 text-[10px] font-semibold tracking-wider text-[#9db0a5] mb-1.5">
              {t(`platform.groups.${group.title}`, { defaultValue: group.title })}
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
                        ? 'bg-[#1b4d3a] text-[#facc15] font-semibold'
                        : 'text-[#d9e2dc] hover:bg-white/8'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'anomalies' && openAnomalies > 0 && (
                      <span className="font-mono-tabular text-[10px] text-[#fca5a5] font-bold">
                        {openAnomalies}
                      </span>
                    )}
                    {item.id === 'review_inbox' && roleMode === 'manage' && pendingReviewCount > 0 && (
                      <span className="font-mono-tabular text-[10px] text-[#facc15] font-bold">
                        {pendingReviewCount}
                      </span>
                    )}
                    {item.id === 'approvals' &&
                      roleMode === 'explore' &&
                      fieldReadings.filter((r) => r.approvalStatus === 'pending').length > 0 && (
                        <span className="font-mono-tabular text-[10px] text-[#facc15] font-bold">
                          {fieldReadings.filter((r) => r.approvalStatus === 'pending').length}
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

      {/* Role Mode Button */}
      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={() => setAccessModalOpen(true)}
          className="w-full px-3 py-2.5 text-xs bg-white/10 hover:bg-white/15 rounded-lg flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="text-left min-w-0">
            <span className="block font-bold text-white truncate">
              {roleConfig.shortLabel} Mode
              {roleMode === 'manage' && (
                <span className="font-normal text-[#facc15]">
                  {isAdminVerified ? ' · Cloud' : ' · Preview'}
                </span>
              )}
            </span>
            <span className="block text-[10px] text-[#c7d6ce] font-mono-tabular">
              {t('platform.sidebar.viewsEnabled', {
                allowed: roleConfig.allowedModules.length,
                total: ALL_PLATFORM_MODULES.length,
              })}
            </span>
          </span>
          <span className="text-[#facc15] font-semibold shrink-0">{t('platform.sidebar.switch')}</span>
        </button>
      </div>
    </div>
  );

  const isPublicMode = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('public') === '1';
    } catch {
      return false;
    }
  }, []);

  if (isPublicMode && activeModule === 'public_scorecard') {
    return (
      <Suspense fallback={<ModuleLoadingFallback />}>
        <PublicScorecardView standalone isPublicOnly />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#f6f8f5] text-[#10201a]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 print:hidden">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div className="w-72 max-w-[82vw] h-full">{sidebarContent}</div>
          <div className="flex-1 bg-[#10201a]/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-3 sm:px-5 bg-white border-b border-[#d9e2dc] flex items-center justify-between gap-2 sm:gap-4 print:hidden">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded hover:bg-[#f6f8f5] shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#52635b] truncate">
              <span className="hidden sm:inline">Acharya Bangalore B-School · </span>
              <span className="text-[#10201a] font-semibold capitalize">{activeModule.replace('_', ' ')}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-2 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#52635b] bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] hover:text-[#10201a] cursor-pointer whitespace-nowrap"
              aria-label="Search modules and buildings"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t('platform.jump')}</span>
              <span className="hidden md:inline font-mono-tabular text-[10px] text-[#7c8f85]">⌘K</span>
            </button>
            <PWAInstallButton compact />
            <label
              className="inline-flex items-center gap-1 px-1.5 sm:px-2 h-8 border border-[#d9e2dc] rounded-lg bg-[#f6f8f5] hover:border-[#1b4d3a] text-[#10201a] cursor-pointer shrink-0"
              aria-label={t('platform.languageLabel')}
            >
              <Languages className="w-3.5 h-3.5 text-[#1b4d3a] shrink-0" />
              <select
                value={currentLang}
                onChange={(e) => {
                  const next = e.target.value as SupportedLanguage;
                  setAppLanguage(next);
                  setLang(next);
                }}
                aria-label={t('platform.languageLabel')}
                className="bg-transparent text-[#10201a] border-0 p-0 text-[11px] font-semibold focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.code.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={toggleTheme}
              title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center justify-center w-8 h-8 border border-[#d9e2dc] rounded-lg bg-[#f6f8f5] hover:border-[#1b4d3a] text-[#10201a] cursor-pointer shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-4 h-4 text-[#facc15]" />
              ) : (
                <Moon className="w-4 h-4 text-[#1b4d3a]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer whitespace-nowrap ${roleConfig.accentBg} ${roleConfig.accentText}`}
              title="Open Role & Access Control Portal"
            >
              {roleConfig.shortLabel}
              {roleMode === 'manage' ? (isAdminVerified ? ' · Cloud' : ' · Preview') : roleMode === 'monitor' ? ' · Read-Only' : ' · Field'}
            </button>
            <button
              type="button"
              onClick={() => setWrappedOpen(true)}
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-semibold border border-[#e6ad3a]/60 bg-[#fdf8ea] text-[#925f08] rounded-lg hover:border-[#d99b26] cursor-pointer whitespace-nowrap"
              title="Open Weekly Campus Wrapped Story Cards"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Campus Wrapped</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePage('field_mode')}
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-semibold border border-[#1b4d3a]/40 bg-[#f1f7f3] text-[#1b4d3a] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('platform.fieldMode')}</span>
            </button>
            {roleConfig.canExportReports && (
              <button
                type="button"
                onClick={() => {
                  void import('../../lib/exports')
                    .then(({ exportAuditPdf }) =>
                      exportAuditPdf({
                        buildings,
                        logs,
                        anomalies,
                        tasks,
                        settings,
                        changeRecords,
                        assumptions: auditAssumptions,
                      })
                    )
                    .catch(() => showToast('Could not generate PDF report'));
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
              >
                {t('platform.pdfReport')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveModule('ecomind')}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">EcoMind AI</span>
            </button>
          </div>
        </header>

        {roleMode === 'monitor' && (
          <div className="bg-[#edf6f9] border-b border-[#cce0e8] px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#102a36] print:hidden">
            <span className="inline-flex items-center gap-2 font-medium">
              <Lock className="w-3.5 h-3.5 text-[#145b68] shrink-0" />
              {t('platform.readOnlyBanner')}
            </span>
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="text-[#145b68] font-bold hover:underline cursor-pointer whitespace-nowrap"
            >
              {t('platform.switchRole')}
            </button>
          </div>
        )}

        <main className="flex-1 p-5 sm:p-7 max-w-6xl w-full mx-auto">
          {!isModuleAllowed && (
            <div className="bg-white border border-[#d9e2dc] rounded-2xl p-8 max-w-xl mx-auto my-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#fdf8ea] border border-[#e6ad3a]/50 text-[#b47a10] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#b47a10]">
                  Role Access Restricted
                </div>
                <h1 className="text-xl font-bold text-[#10201a]">
                  This module requires {ROLE_CONFIG[getRequiredRoleForModule(activeModule)].shortLabel} access
                </h1>
                <p className="text-xs text-[#52635b] leading-relaxed">
                  You are currently browsing in <strong>{roleConfig.title}</strong> ({roleConfig.allowedModules.length}/{ALL_PLATFORM_MODULES.length} views available). Switch roles in the Access Portal or return to your tailored home dashboard.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModule('overview')}
                  className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer"
                >
                  Go to {roleConfig.shortLabel} Home
                </button>
                <button
                  type="button"
                  onClick={() => setAccessModalOpen(true)}
                  className="px-4 py-2 text-xs font-semibold bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
                >
                  Switch Role Mode
                </button>
              </div>
            </div>
          )}

          <Suspense fallback={<ModuleLoadingFallback />}>
          {isModuleAllowed && activeModule === 'overview' && !showClassicOverview && roleMode === 'manage' && (
            <AdminHomeDashboard onShowClassicOverview={() => setShowClassicOverview(true)} />
          )}
          {isModuleAllowed && activeModule === 'overview' && !showClassicOverview && roleMode === 'monitor' && (
            <ViewerHomeDashboard onShowClassicOverview={() => setShowClassicOverview(true)} />
          )}
          {isModuleAllowed && activeModule === 'overview' && !showClassicOverview && roleMode === 'explore' && (
            <StudentHomeDashboard onShowClassicOverview={() => setShowClassicOverview(true)} />
          )}

          {isModuleAllowed && activeModule === 'overview' && showClassicOverview && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-[#10201a]">Campus Sustainability Overview</h1>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#52635b] mt-1">
                    <button
                      type="button"
                      onClick={() => setShowClassicOverview(false)}
                      className="text-[#1b4d3a] font-semibold underline cursor-pointer"
                    >
                      Back to {roleConfig.shortLabel} Home
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>{settings.campusName}</span>
                    <span aria-hidden="true">·</span>
                    <span>Period {latestMonth}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#1b4d3a] font-medium">
                      {provenanceSummary.verified} verified records
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{provenanceSummary.refs} ref (HST)</span>
                    <span aria-hidden="true">·</span>
                    <span>{provenanceSummary.concepts} concept estimates</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModule('board_brief')}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer whitespace-nowrap"
                  >
                    Board Brief
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModule('campus_3d')}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
                  >
                    3D Twin
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModule('impact_studio')}
                    className="px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                  >
                    Impact Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void import('../../lib/exports')
                        .then(({ exportAuditExcel }) =>
                          exportAuditExcel(buildings, logs, tasks, changeRecords, auditAssumptions)
                        )
                        .then(() => showToast('Downloaded Excel Workbook'))
                        .catch(() => showToast('Could not generate Excel workbook'));
                    }}
                    className="px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                  >
                    Export Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('explore')}
                    className="px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                  >
                    Launch Pixel Campus
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Electricity ({latestMonth})</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
                    {totalE.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWh</span>
                  </div>
                  <div className="text-[11px] text-[#d99b26] mt-1 font-mono-tabular">
                    Est. ₹{Math.round(totalE * settings.electricityTariffInr).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Water ({latestMonth})</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
                    {totalW.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kL</span>
                  </div>
                  <div className="text-[11px] text-[#145b68] mt-1 font-mono-tabular">
                    Est. ₹{Math.round(totalW * settings.waterTariffInr).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Waste ({latestMonth})</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
                    {totalS.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kg</span>
                  </div>
                  <div className="text-[11px] text-[#1b4d3a] mt-1">
                    Target {settings.wasteRecyclingTargetPct}% diversion
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Open Anomalies</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#a63d32] mt-1">{openAnomalies}</div>
                  <button
                    type="button"
                    onClick={() => setActiveModule('anomalies')}
                    className="text-[11px] font-semibold text-[#1b4d3a] underline mt-1 cursor-pointer"
                  >
                    Inspect alerts
                  </button>
                </div>
              </div>

              {/* Live Bengaluru Weather & Comfort Overlay */}
              <BengaluruWeatherWidget />

              {/* Trend Chart + Priority Alerts */}
              <div className="grid lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <h2 className="text-sm font-bold text-[#10201a] mb-4">Monthly Campus Electricity Trend (kWh)</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52635b' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                        <Tooltip formatter={(val: unknown) => [`${Number(val).toLocaleString()} kWh`, 'Electricity']} />
                        <Area type="monotone" dataKey="kwh" stroke="#1b4d3a" fill="#1b4d3a" fillOpacity={0.14} strokeWidth={2.5} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-[#10201a] mb-3">Active Flagged Anomalies</h2>
                    <div className="space-y-3">
                      {anomalies
                        .filter((a) => a.status !== 'resolved')
                        .map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setSelectedBuildingId(a.buildingId)}
                            className="w-full text-left p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] hover:border-[#a63d32] cursor-pointer"
                          >
                            <div className="text-xs font-bold text-[#a63d32]">
                              {a.buildingId.toUpperCase()} · {a.resource} (+{a.deviationPct}%)
                            </div>
                            <div className="text-xs text-[#52635b] mt-1 line-clamp-2">{a.summary}</div>
                          </button>
                        ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#52635b]">
                    Note: Kiosks ENK, WTK, and WSK are concept stations. Hostel Zone (HST) is a near-campus reference.
                  </p>
                </div>
              </div>

              <CampusSiteMap />
            </div>
          )}

          {isModuleAllowed && activeModule === 'board_brief' && <BoardBriefView />}
          {isModuleAllowed && activeModule === 'war_room' && <WarRoomView />}
          {isModuleAllowed && activeModule === 'approvals' && <ApprovalQueueView />}
          {isModuleAllowed && activeModule === 'heatmap' && <CampusHeatmapView />}
          {isModuleAllowed && activeModule === 'digest' && <AuditDigestView />}
          {isModuleAllowed && activeModule === 'campaigns' && <EcoCampaignsView />}
          {isModuleAllowed && activeModule === 'power_down' && <PowerDownChallengeView />}
          {isModuleAllowed && activeModule === 'eco_rewards' && <EcoRewardsDeskView />}
          {isModuleAllowed && activeModule === 'carbon_ledger' && <CarbonLedgerView />}
          {isModuleAllowed && activeModule === 'tariff_optimizer' && <TariffOptimizerView />}
          {isModuleAllowed && activeModule === 'calendar_tariff' && <CalendarTariffSimulatorView />}
          {isModuleAllowed && activeModule === 'water_simulator' && <WaterSourceSimulatorView />}
          {isModuleAllowed && activeModule === 'kiosk' && <LobbyKioskView />}
          {isModuleAllowed && activeModule === 'public_scorecard' && <PublicScorecardView />}
          {isModuleAllowed && activeModule === 'capex_planner' && <CapexPlannerView />}
          {isModuleAllowed && activeModule === 'impact_studio' && <ImpactStudioView />}
          {isModuleAllowed && activeModule === 'campus_3d' && <CampusTwin3DView />}
          {isModuleAllowed && activeModule === 'general_campus' && <GeneralCampusWorkspace />}
          {isModuleAllowed && activeModule === 'multi_campus_bench' && <MultiCampusBenchmarkView />}
          {isModuleAllowed && activeModule === 'audit_workflow' && <ResourceAuditWorkflow />}
          {isModuleAllowed && activeModule === 'review_inbox' && <FacultyReviewInbox />}
          {isModuleAllowed && activeModule === 'bill_scanner' && <BillScannerPanel />}
          {isModuleAllowed && activeModule === 'bill_reconciliation' && <BillReconciliationView />}
          {isModuleAllowed && activeModule === 'canteen_waste' && <CanteenWasteTrackerView />}
          {isModuleAllowed && activeModule === 'waste_sorter' && <WasteSnapSorterPanel />}
          {isModuleAllowed && activeModule === 'zero_waste_events' && <ZeroWasteEventsView />}
          {isModuleAllowed && activeModule === 'shutdown_sweep' && <ShutdownSweepView />}
          {isModuleAllowed && activeModule === 'solar_rainwater' && <SolarRainwaterPanel />}
          {isModuleAllowed && activeModule === 'solar_battery' && <SolarBatterySimulatorView />}
          {isModuleAllowed && activeModule === 'net_zero' && <NetZeroSimulatorPanel />}
          {isModuleAllowed && activeModule === 'qr_log' && <QrFieldLoggerPanel />}
          {isModuleAllowed && activeModule === 'qr_signage' && <QrSignageStudioView />}
          {isModuleAllowed && activeModule === 'green_grades' && <GreenGradePostersPanel />}
          {isModuleAllowed && activeModule === 'bms_telemetry' && <BmsTelemetryPanel />}
          {isModuleAllowed && activeModule === 'scope3' && <Scope3YoYPanel />}
          {isModuleAllowed && activeModule === 'mobility_planner' && <MobilityPlannerView />}

          {isModuleAllowed &&
            (activeModule === 'electricity' ||
              activeModule === 'water' ||
              activeModule === 'waste' ||
              activeModule === 'data_manager') && <ResourceAuditView mode={activeModule} />}

          {isModuleAllowed && activeModule === 'ecomind' && <EcoMindPanel />}
          {isModuleAllowed && activeModule === 'forecasting' && <ForecastingView />}
          {isModuleAllowed && activeModule === 'fault_tree' && <FaultTreeView />}
          {isModuleAllowed && activeModule === 'audit_verifier' && <AuditVerifierView />}
          {isModuleAllowed && activeModule === 'naac_binder' && <NaacBinderView />}
          {isModuleAllowed && activeModule === 'monte_carlo' && <MonteCarloView />}
          {isModuleAllowed && activeModule === 'peer_benchmark' && <PeerBenchmarkView />}

          {isModuleAllowed &&
            activeModule !== 'overview' &&
            activeModule !== 'board_brief' &&
            activeModule !== 'war_room' &&
            activeModule !== 'approvals' &&
            activeModule !== 'heatmap' &&
            activeModule !== 'digest' &&
            activeModule !== 'campaigns' &&
            activeModule !== 'power_down' &&
            activeModule !== 'eco_rewards' &&
            activeModule !== 'carbon_ledger' &&
            activeModule !== 'tariff_optimizer' &&
            activeModule !== 'calendar_tariff' &&
            activeModule !== 'water_simulator' &&
            activeModule !== 'kiosk' &&
            activeModule !== 'public_scorecard' &&
            activeModule !== 'capex_planner' &&
            activeModule !== 'impact_studio' &&
            activeModule !== 'campus_3d' &&
            activeModule !== 'general_campus' &&
            activeModule !== 'multi_campus_bench' &&
            activeModule !== 'audit_workflow' &&
            activeModule !== 'review_inbox' &&
            activeModule !== 'bill_scanner' &&
            activeModule !== 'bill_reconciliation' &&
            activeModule !== 'canteen_waste' &&
            activeModule !== 'waste_sorter' &&
            activeModule !== 'zero_waste_events' &&
            activeModule !== 'shutdown_sweep' &&
            activeModule !== 'solar_rainwater' &&
            activeModule !== 'solar_battery' &&
            activeModule !== 'net_zero' &&
            activeModule !== 'qr_log' &&
            activeModule !== 'qr_signage' &&
            activeModule !== 'green_grades' &&
            activeModule !== 'bms_telemetry' &&
            activeModule !== 'scope3' &&
            activeModule !== 'mobility_planner' &&
            activeModule !== 'electricity' &&
            activeModule !== 'water' &&
            activeModule !== 'waste' &&
            activeModule !== 'data_manager' &&
            activeModule !== 'ecomind' &&
            activeModule !== 'forecasting' &&
            activeModule !== 'fault_tree' &&
            activeModule !== 'audit_verifier' &&
            activeModule !== 'naac_binder' &&
            activeModule !== 'monte_carlo' &&
            activeModule !== 'peer_benchmark' && <OperationsViews module={activeModule} />}
          </Suspense>
        </main>
      </div>

      {commandOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            modules={paletteModules}
          />
        </Suspense>
      )}
      {wrappedOpen && (
        <Suspense fallback={null}>
          <CampusWrappedModal open={wrappedOpen} onClose={() => setWrappedOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
