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
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Box,
  Building2,
  CheckSquare,
  Compass,
  Droplets,
  FileSpreadsheet,
  FileText,
  Gauge,
  Globe2,
  History,
  Home,
  LayoutDashboard,
  Menu,
  Recycle,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeRollingBaseline, getActiveOccupancyFactor } from '../../lib/auditMetrics';
import { exportAuditExcel, exportAuditPdf } from '../../lib/exports';
import { ResourceAuditView } from './ResourceAuditView';
import { EcoMindPanel } from './EcoMindPanel';
import { OperationsViews } from './OperationsViews';
import { GeneralCampusView } from './GeneralCampusView';
import { ImpactStudioView } from './ImpactStudioView';
import { CampusTwin3DView } from './CampusTwin3DView';
import { AuditWorkflowStepper } from './AuditWorkflowStepper';
import type { PlatformModule } from '../../types/earthlytics';

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: PlatformModule; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: 'Campus',
    items: [
      { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
      { id: 'impact_studio', label: 'Impact Studio', icon: SlidersHorizontal },
      { id: 'campus_3d', label: '3D Campus Twin', icon: Box },
      { id: 'buildings', label: 'Building Management', icon: Building2 },
      { id: 'general_campus', label: 'General College Audit', icon: Globe2 },
    ],
  },
  {
    title: 'Resource Auditing',
    items: [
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
      { id: 'guidebook', label: 'Guidebook', icon: BookOpen },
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
    occupancyPeriods,
    notifications,
    setSelectedBuildingId,
  } = useEarthlytics();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);
  const occContext = useMemo(
    () => getActiveOccupancyFactor(latestMonth, occupancyPeriods),
    [latestMonth, occupancyPeriods]
  );
  const nonConceptIds = useMemo(
    () => new Set(buildings.filter((b) => !b.isConcept).map((b) => b.id)),
    [buildings]
  );
  const totalSqm = useMemo(
    () => buildings.filter((b) => !b.isConcept).reduce((s, b) => s + b.floorAreaSqm, 0),
    [buildings]
  );
  const totalEffOcc = useMemo(
    () =>
      buildings
        .filter((b) => !b.isConcept)
        .reduce((s, b) => s + Math.max(1, Math.round(b.occupancy * occContext.factor)), 0),
    [buildings, occContext.factor]
  );

  const totalE = latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
  const totalW = latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
  const totalS = latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
  const rawENonConcept = latestLogs
    .filter((l) => l.resource === 'electricity' && nonConceptIds.has(l.buildingId))
    .reduce((s, l) => s + l.value, 0);
  const rawWNonConcept = latestLogs
    .filter((l) => l.resource === 'water' && nonConceptIds.has(l.buildingId))
    .reduce((s, l) => s + l.value, 0);
  const rawSNonConcept = latestLogs
    .filter((l) => l.resource === 'waste' && nonConceptIds.has(l.buildingId))
    .reduce((s, l) => s + l.value, 0);
  const openAnomalies = anomalies.filter((a) => a.status !== 'resolved').length;
  const unreadNotifs = notifications.filter((n) => !n.read).length;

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

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {NAV_GROUPS.map((group) => (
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

      {/* Role Mode Button */}
      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={() => setAccessModalOpen(true)}
          className="w-full px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 rounded-lg flex items-center justify-between cursor-pointer"
        >
          <span>Mode: {roleMode}</span>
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
              Acharya Bangalore B-School · <span className="text-[#10201a] font-semibold capitalize">{activeModule.replace('_', ' ')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportAuditPdf({ buildings, logs, anomalies, tasks, settings })}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
            >
              PDF Report
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('ecomind')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5" /> EcoMind AI
            </button>
          </div>
        </header>

        <main className={activeModule === 'campus_3d' ? 'flex-1 p-3 sm:p-4 w-full' : 'flex-1 p-5 sm:p-7 max-w-6xl w-full mx-auto'}>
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
                  <button
                    type="button"
                    onClick={() => setActiveModule('impact_studio')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Impact Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModule('campus_3d')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#145b68] text-white rounded-lg hover:bg-[#0f454f] cursor-pointer whitespace-nowrap"
                  >
                    <Box className="w-3.5 h-3.5" />
                    3D Twin
                  </button>
                  <button
                    type="button"
                    onClick={() => exportAuditExcel(buildings, logs, tasks)}
                    className="px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                  >
                    Export Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('explore')}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
                  >
                    Launch Pixel Campus
                  </button>
                </div>
              </div>

              {/* HLT-EI-15 End-to-End Workflow Stepper */}
              <AuditWorkflowStepper currentStep={1} compact />

              {/* Reporting period & normalization assumptions */}
              <div className="bg-[#f0f6f2] border border-[#cde0d3] rounded-xl px-4 py-2.5 text-xs text-[#3b5146] flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-[#10201a]">Reporting period {latestMonth}:</strong>{' '}
                  {occContext.period?.label || 'Academic term'} · {totalSqm.toLocaleString()} m² non-concept area ·{' '}
                  {totalEffOcc.toLocaleString()} effective occupants ({occContext.period?.operatingDays ?? 26} operating days)
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModule('normalization')}
                  className="font-semibold text-[#1b4d3a] underline cursor-pointer shrink-0"
                >
                  Open normalization breakdown
                </button>
              </div>

              {/* KPI Strip (Raw + Normalized) */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Electricity ({latestMonth})</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
                    {totalE.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWh</span>
                  </div>
                  <div className="text-[11px] text-[#145b68] mt-1 font-mono-tabular">
                    {(rawENonConcept / Math.max(1, totalSqm)).toFixed(2)} kWh/m² · {(rawENonConcept / Math.max(1, totalEffOcc)).toFixed(1)} kWh/occ
                  </div>
                  <div className="text-[11px] text-[#d99b26] mt-0.5 font-mono-tabular">
                    Est. ₹{Math.round(totalE * settings.electricityTariffInr).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Water ({latestMonth})</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
                    {totalW.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kL</span>
                  </div>
                  <div className="text-[11px] text-[#145b68] mt-1 font-mono-tabular">
                    {(rawWNonConcept / Math.max(1, totalEffOcc)).toFixed(2)} kL/occ
                  </div>
                  <div className="text-[11px] text-[#145b68] mt-0.5 font-mono-tabular">
                    Est. ₹{Math.round(totalW * settings.waterTariffInr).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Waste ({latestMonth})</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
                    {totalS.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kg</span>
                  </div>
                  <div className="text-[11px] text-[#1b4d3a] mt-1 font-mono-tabular">
                    {(rawSNonConcept / Math.max(1, totalEffOcc)).toFixed(2)} kg/occ
                  </div>
                  <div className="text-[11px] text-[#52635b] mt-0.5">
                    Target {settings.wasteRecyclingTargetPct}% diversion
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
                  <div className="text-xs text-[#52635b]">Open Anomalies</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#a63d32] mt-1">{openAnomalies}</div>
                  <div className="text-[11px] text-[#52635b] mt-1">Explained vs 5-month baseline</div>
                  <button
                    type="button"
                    onClick={() => setActiveModule('anomalies')}
                    className="text-[11px] font-semibold text-[#1b4d3a] underline mt-0.5 cursor-pointer"
                  >
                    View diagnostics
                  </button>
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
                        .map((a) => {
                          const stats = computeRollingBaseline(logs, a.buildingId, a.resource, a.month || latestMonth);
                          const actual = stats.hasActual ? stats.actualValue : (a.actualValue ?? stats.actualValue);
                          const base =
                            stats.hasActual && stats.baselineMean > 0
                              ? stats.baselineMean
                              : (a.baselineMean ?? stats.baselineMean);
                          const unit = a.unit ?? (a.resource === 'electricity' ? 'kWh' : a.resource === 'water' ? 'kL' : 'kg');
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => setActiveModule('anomalies')}
                              className="w-full text-left p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] hover:border-[#a63d32] cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#a63d32]">
                                <span>
                                  {a.buildingId.toUpperCase()} · {a.resource} (+{stats.hasActual ? stats.deviationPct : a.deviationPct}%)
                                </span>
                                <span className="font-mono-tabular text-[10px] text-[#52635b]">
                                  {stats.zScore >= 0 ? `+${stats.zScore}` : stats.zScore}σ
                                </span>
                              </div>
                              <div className="text-[11px] font-mono-tabular text-[#10201a] mt-0.5">
                                {actual.toLocaleString()} vs {base.toLocaleString()} {unit} baseline
                              </div>
                              <div className="text-[11px] text-[#52635b] mt-1 line-clamp-2">
                                {a.reasonFlagged || a.summary}
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#52635b]">
                    Note: Kiosks ENK, WTK, and WSK are concept stations. Hostel Zone (HST) is a near-campus reference.
                  </p>
                </div>
              </div>
            </div>
          )}

          {(activeModule === 'electricity' ||
            activeModule === 'water' ||
            activeModule === 'waste' ||
            activeModule === 'data_manager') && <ResourceAuditView mode={activeModule} />}

          {activeModule === 'impact_studio' && <ImpactStudioView />}

          {activeModule === 'campus_3d' && <CampusTwin3DView />}

          {activeModule === 'ecomind' && <EcoMindPanel />}

          {activeModule === 'general_campus' && <GeneralCampusView />}

          {activeModule !== 'overview' &&
            activeModule !== 'impact_studio' &&
            activeModule !== 'campus_3d' &&
            activeModule !== 'electricity' &&
            activeModule !== 'water' &&
            activeModule !== 'waste' &&
            activeModule !== 'data_manager' &&
            activeModule !== 'ecomind' &&
            activeModule !== 'general_campus' && <OperationsViews module={activeModule} />}
        </main>
      </div>
    </div>
  );
}
