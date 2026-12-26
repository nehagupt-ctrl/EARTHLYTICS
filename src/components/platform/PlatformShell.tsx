import { useMemo, useState } from 'react';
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
  Gauge,
  Globe2,
  History,
  Home,
  LayoutDashboard,
  Lock,
  Menu,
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
  X,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { exportAuditExcel, exportAuditPdf } from '../../lib/exports';
import { ROLE_CONFIG, canAccessModule } from '../../lib/rolePermissions';
import { ResourceAuditView } from './ResourceAuditView';
import { ResourceAuditWorkflow } from './ResourceAuditWorkflow';
import { BillScannerPanel } from './BillScannerPanel';
import { SolarRainwaterPanel } from './SolarRainwaterPanel';
import { NetZeroSimulatorPanel } from './NetZeroSimulatorPanel';
import { QrFieldLoggerPanel } from './QrFieldLoggerPanel';
import { ApprovalQueueView } from './ApprovalQueueView';
import { ImpactStudioView } from './ImpactStudioView';
import { CampusTwin3DView } from './CampusTwin3DView';
import { EcoMindPanel } from './EcoMindPanel';
import { OperationsViews } from './OperationsViews';
import type { PlatformModule } from '../../types/earthlytics';

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: PlatformModule; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: 'Campus',
    items: [
      { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
      { id: 'campus_3d', label: '3D Campus Twin', icon: Box },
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
      { id: 'interventions', label: 'Impact Tracker', icon: TrendingUp },
      { id: 'gamification', label: 'Campus Gamification', icon: Award },
      { id: 'achievements', label: 'Achievements & Ranks', icon: Trophy },
    ],
  },
  {
    title: 'Management',
    items: [
      { id: 'reports', label: 'Audit Reports', icon: FileText },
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
    setAccessModalOpen,
    buildings,
    logs,
    anomalies,
    tasks,
    settings,
    notifications,
    changeRecords,
    fieldReadings,
    ecoProgress,
    auditAssumptions,
    setSelectedBuildingId,
  } = useEarthlytics();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const roleCfg = ROLE_CONFIG[roleMode];
  const isModuleAllowed = canAccessModule(roleMode, activeModule);

  const visibleNavGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        title: group.title,
        items: group.items
          .filter((item) => canAccessModule(roleMode, item.id))
          .map((item) =>
            item.id === 'approvals' && roleMode === 'explore'
              ? { ...item, label: 'My Submissions' }
              : item
          ),
      })).filter((group) => group.items.length > 0),
    [roleMode]
  );

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);
  const totalE = latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
  const totalW = latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
  const totalS = latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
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

  const trendData = useMemo(
    () =>
      months.map((m) => ({
        month: m.slice(5),
        kwh: logs.filter((l) => l.month === m && l.resource === 'electricity').reduce((s, l) => s + l.value, 0),
      })),
    [months, logs]
  );

  const moduleHeading = useMemo(() => {
    if (activeModule === 'approvals') {
      return roleMode === 'explore' ? 'My Submissions' : 'Approvals Queue';
    }
    if (activeModule === 'campus_3d') return '3D Campus Twin';
    if (activeModule === 'impact_studio') return 'Impact Studio';
    return activeModule.replace(/_/g, ' ');
  }, [activeModule, roleMode]);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#10201a] text-white">
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActivePage('home')}
          className="text-left cursor-pointer"
        >
          <div className="font-pixel-title text-xs text-[#facc15]">EARTHLYTICS</div>
          <div className="text-[11px] text-[#d9e2dc] mt-1">
            ABBS Bengaluru · {roleCfg.shortLabel}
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
          className="inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-semibold bg-[#1b4d3a] text-[#facc15] hover:bg-[#226048] rounded-lg cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5" /> Explore
        </button>
      </div>

      {/* Role-Filtered Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {visibleNavGroups.map((group) => (
          <div key={group.title}>
            <div className="px-2.5 text-[10px] font-semibold tracking-wider text-[#9db0a5] mb-1.5">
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
                        ? 'bg-[#1b4d3a] text-[#facc15] font-semibold'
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

      {/* Standalone Any Campus Launcher + Role Mode Switcher */}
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
          <span>Role: {roleCfg.shortLabel}</span>
          <span className="text-[#facc15]">Switch</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f6f8f5] text-[#10201a]">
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
        <header className="sticky top-0 z-30 h-14 px-5 bg-white border-b border-[#d9e2dc] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded hover:bg-[#f6f8f5]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#52635b] truncate">
              Acharya Bangalore B-School ·{' '}
              <span className="text-[#10201a] font-semibold capitalize">{moduleHeading}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${roleCfg.accentBg} ${roleCfg.accentText}`}
            >
              {roleMode === 'manage' ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : roleMode === 'monitor' ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {roleCfg.shortLabel} · {roleCfg.tagline}
            </button>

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
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
              >
                PDF Report
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveModule('ecomind')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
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
          {/* Role-Specific Context Banners */}
          {activeModule === 'overview' && roleMode === 'manage' && pendingApprovals > 0 && (
            <div className="mb-5 rounded-xl border border-[#e6ad3a]/50 bg-[#fefce8] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#524317] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#b45309] shrink-0" />
                <span>
                  <strong className="font-mono-tabular">{pendingApprovals}</strong> pending submission
                  {pendingApprovals === 1 ? '' : 's'} ({pendingReadingsCount} meter reading
                  {pendingReadingsCount === 1 ? '' : 's'}, {pendingChangesCount} change proposal
                  {pendingChangesCount === 1 ? '' : 's'}) waiting for admin review.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('approvals')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
              >
                Review Queue <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeModule === 'overview' && roleMode === 'monitor' && (
            <div className="mb-5 rounded-xl border border-[#145b68]/25 bg-[#f0f9ff] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#0f3f49] flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#145b68] shrink-0" />
                <span>
                  Read-only Viewer Mode · Inspect verified dashboards, anomalies, and NAAC reports. Edits, imports, and approvals are disabled.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAccessModalOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-[#bae6fd] text-[#145b68] hover:border-[#145b68] cursor-pointer whitespace-nowrap"
              >
                Switch Role
              </button>
            </div>
          )}

          {activeModule === 'overview' && roleMode === 'explore' && (
            <div className="mb-5 rounded-xl border border-[#d9e2dc] bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5">
                <div>
                  <div className="text-[11px] text-[#52635b]">Student Eco XP</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#10201a]">{ecoProgress.xp.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#52635b]">Daily Streak</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">{ecoProgress.streakDays}d</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#52635b]">Orbs Found</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#b45309]">{ecoProgress.orbsFound.length}/5</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#52635b]">Pending Review</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#145b68]">{pendingApprovals}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModule('qr_log')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5" /> Submit QR Reading
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule('approvals')}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                >
                  My Submissions
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule('campus_3d')}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                >
                  Open 3D Twin
                </button>
              </div>
            </div>
          )}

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
                  Return to Overview
                </button>
                <button
                  type="button"
                  onClick={() => setAccessModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Switch Role
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeModule === 'overview' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h1 className="text-2xl font-bold text-[#10201a]">Campus Sustainability Overview</h1>
                      <p className="text-sm text-[#52635b] mt-0.5">
                        {settings.campusName} · Latest period {latestMonth}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {roleMode === 'explore' ? (
                        <button
                          type="button"
                          onClick={() => setActiveModule('tasks')}
                          className="px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
                        >
                          Conservation Tasks
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveModule('audit_workflow')}
                          className="px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
                        >
                          Open Audit Workflow
                        </button>
                      )}
                      {roleCfg.canExportReports && (
                        <button
                          type="button"
                          onClick={() =>
                            exportAuditExcel(buildings, logs, tasks, changeRecords, auditAssumptions)
                          }
                          className="px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                        >
                          Export Excel
                        </button>
                      )}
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
                      {canAccessModule(roleMode, 'anomalies') ? (
                        <button
                          type="button"
                          onClick={() => setActiveModule('anomalies')}
                          className="text-[11px] font-semibold text-[#1b4d3a] underline mt-1 cursor-pointer"
                        >
                          Inspect alerts
                        </button>
                      ) : (
                        <div className="text-[11px] text-[#52635b] mt-1">Tracked by campus admins</div>
                      )}
                    </div>
                  </div>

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
                </div>
              )}

              {activeModule === 'approvals' && <ApprovalQueueView />}
              {activeModule === 'impact_studio' && <ImpactStudioView />}
              {activeModule === 'campus_3d' && <CampusTwin3DView />}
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
