import { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BadgeCheck,
  Box,
  Briefcase,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  FileScan,
  FileText,
  Flame,
  Gift,
  GitCompareArrows,
  Lock,
  QrCode,
  Radio,
  Scale,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  Utensils,
  XCircle,
  Zap,
  ZapOff,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { exportAuditExcel, exportAuditPdf } from '../../lib/exports';
import { buildCampusImpactReceipts } from '../../lib/impactReceipts';
import { ImpactReceiptsStrip } from '../ImpactReceiptsStrip';
import type { BuildingCategory } from '../../types/earthlytics';

const NON_CONCEPT_EXCLUDE = new Set<BuildingCategory>(['solar', 'recycling', 'water_zone']);

interface RoleDashboardProps {
  onShowClassicOverview?: () => void;
}

export function AdminHomeDashboard({ onShowClassicOverview }: RoleDashboardProps) {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    settings,
    changeRecords,
    fieldReadings,
    auditAssumptions,
    interventions,
    isAdminVerified,
    cloudSyncStatus,
    reviewFieldReading,
    reviewChangeRecord,
    setActiveModule,
    setSelectedBuildingId,
  } = useEarthlytics();

  const impactReceipts = useMemo(
    () => buildCampusImpactReceipts({ buildings, logs, interventions }),
    [buildings, logs, interventions]
  );

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);

  const totalE = latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
  const totalW = latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
  const totalSpend = Math.round(totalE * settings.electricityTariffInr + totalW * settings.waterTariffInr);
  const openAnomalies = anomalies.filter((a) => a.status !== 'resolved');
  const pendingReadings = useMemo(
    () => fieldReadings.filter((r) => r.approvalStatus === 'pending'),
    [fieldReadings]
  );
  const pendingChanges = useMemo(
    () => changeRecords.filter((c) => (c.approvalStatus ?? 'approved') === 'pending'),
    [changeRecords]
  );
  const totalPending = pendingReadings.length + pendingChanges.length;

  const buildingSpendRanking = useMemo(() => {
    return buildings
      .filter((b) => !b.isConcept && !NON_CONCEPT_EXCLUDE.has(b.category))
      .map((b) => {
        const e = latestLogs
          .filter((l) => l.buildingId === b.id && l.resource === 'electricity')
          .reduce((s, l) => s + l.value, 0);
        const w = latestLogs
          .filter((l) => l.buildingId === b.id && l.resource === 'water')
          .reduce((s, l) => s + l.value, 0);
        const spend = Math.round(e * settings.electricityTariffInr + w * settings.waterTariffInr);
        return { id: b.id, code: b.code, name: b.shortName, e, w, spend };
      })
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 5);
  }, [buildings, latestLogs, settings.electricityTariffInr, settings.waterTariffInr]);

  const trendData = useMemo(
    () =>
      months.map((m) => ({
        month: m.slice(5),
        kwh: logs.filter((l) => l.month === m && l.resource === 'electricity').reduce((s, l) => s + l.value, 0),
      })),
    [months, logs]
  );

  return (
    <div className="space-y-6">
      {/* Dark Executive Admin Command Hero */}
      <section className="rounded-2xl bg-[#0d1f18] text-white p-6 sm:p-7 border border-[#1e3d31]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#facc15]">
              <ShieldCheck className="w-4 h-4" />
              ADMIN COMMAND CENTER · {isAdminVerified ? 'CLOUD VERIFIED' : 'LOCAL ADMIN PREVIEW'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Campus Operations &amp; Approvals
            </h1>
            <p className="text-xs sm:text-sm text-[#c8d8cf] max-w-2xl">
              Full control over {settings.campusName} · Period {latestMonth} · Sync:{' '}
              <span className="capitalize font-semibold text-white">{cloudSyncStatus}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveModule('bill_scanner')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#facc15] text-[#0d1f18] hover:bg-[#fde047] cursor-pointer whitespace-nowrap"
            >
              <FileScan className="w-3.5 h-3.5" /> Scan Utility Bill
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('data_manager')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 text-white border border-white/15 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" /> Bulk CSV Import
            </button>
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 text-white border border-white/15 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" /> Export Audit PDF
            </button>
            {onShowClassicOverview && (
              <button
                type="button"
                onClick={onShowClassicOverview}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 text-[#c8d8cf] border border-white/15 cursor-pointer whitespace-nowrap"
              >
                Site Map View
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6 pt-5 border-t border-white/12">
          <div className="rounded-xl bg-white/6 px-4 py-3">
            <div className="text-[11px] text-[#a7bfb2]">Awaiting Approval</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#facc15] mt-0.5">{totalPending}</div>
            <div className="text-[11px] text-[#a7bfb2] mt-0.5">
              {pendingReadings.length} meter · {pendingChanges.length} change
            </div>
          </div>
          <div className="rounded-xl bg-white/6 px-4 py-3">
            <div className="text-[11px] text-[#a7bfb2]">Open Anomalies</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#fca5a5] mt-0.5">{openAnomalies.length}</div>
            <button
              type="button"
              onClick={() => setActiveModule('anomalies')}
              className="text-[11px] text-[#facc15] underline mt-0.5 cursor-pointer"
            >
              Resolve alerts
            </button>
          </div>
          <div className="rounded-xl bg-white/6 px-4 py-3">
            <div className="text-[11px] text-[#a7bfb2]">Monthly Utility Spend</div>
            <div className="font-mono-tabular text-2xl font-bold text-white mt-0.5">
              ₹{totalSpend.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#a7bfb2] mt-0.5 font-mono-tabular">
              {totalE.toLocaleString()} kWh · {totalW.toLocaleString()} kL
            </div>
          </div>
          <div className="rounded-xl bg-white/6 px-4 py-3">
            <div className="text-[11px] text-[#a7bfb2]">Active Tasks</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#86efac] mt-0.5">
              {tasks.filter((t) => t.status !== 'completed').length}
            </div>
            <div className="text-[11px] text-[#a7bfb2] mt-0.5">
              {tasks.filter((t) => t.status === 'completed').length} completed
            </div>
          </div>
        </div>
      </section>

      <ImpactReceiptsStrip receipts={impactReceipts} />

      {/* Main Split Workbench: Live Approval Inbox + Top Spend Watchlist */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#edf2ee] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#10201a]">Inline Approval Inbox</h2>
              <p className="text-[11px] text-[#52635b]">Approve or reject student submissions right from home</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('approvals')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b4d3a] hover:underline cursor-pointer"
            >
              Full Queue <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {totalPending === 0 ? (
            <div className="p-8 text-center space-y-2 flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-[#15803d]" />
              <div className="text-sm font-semibold text-[#10201a]">All caught up</div>
              <p className="text-xs text-[#52635b] max-w-sm">
                No pending student QR readings or change proposals right now. Switch to Student mode to submit a test reading and see it appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#edf2ee]">
              {pendingReadings.slice(0, 4).map((r) => (
                <div key={r.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#10201a] font-mono-tabular">
                      {r.buildingCode} · {r.resource} · {r.value.toLocaleString()} {r.unit}
                    </div>
                    <div className="text-[11px] text-[#52635b]">
                      {r.month} · Submitted by {r.submittedByName} ({r.source.replace('_', ' ')})
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void reviewFieldReading(r.id, 'approved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void reviewFieldReading(r.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#d9e2dc] text-[#a63d32] hover:bg-[#fee2e2]/40 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              ))}
              {pendingChanges.slice(0, 3).map((c) => (
                <div key={c.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#10201a]">{c.title}</div>
                    <div className="text-[11px] text-[#52635b] font-mono-tabular">
                      {c.buildingId.toUpperCase()} · {c.beforeValue} → {c.afterValue} {c.unit} · {c.submittedByName || c.ownerName}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void reviewChangeRecord(c.id, 'approved', 'Approved from Admin Command Center')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void reviewChangeRecord(c.id, 'rejected', 'Returned from Admin Command Center')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#d9e2dc] text-[#a63d32] hover:bg-[#fee2e2]/40 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Building Spend Ranking */}
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">Highest Utility Spend Blocks</h2>
            <p className="text-[11px] text-[#52635b] mb-3">Period {latestMonth} (Electricity + Water)</p>
            <div className="space-y-2.5">
              {buildingSpendRanking.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBuildingId(b.id)}
                  className="w-full text-left flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#f6f8f5] border border-[#edf2ee] hover:border-[#1b4d3a] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#10201a] truncate">
                      {i + 1}. {b.name}
                    </div>
                    <div className="text-[10px] text-[#52635b] font-mono-tabular">
                      {b.code} · {b.e.toLocaleString()} kWh
                    </div>
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[#10201a] shrink-0">
                    ₹{b.spend.toLocaleString()}
                  </div>
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('buildings')}
            className="text-xs font-semibold text-[#1b4d3a] hover:underline text-left cursor-pointer"
          >
            Manage all buildings →
          </button>
        </div>
      </div>

      {/* Electricity Trend + Admin Management Shortcuts */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#10201a]">Campus Electricity Trend (kWh)</h2>
            <button
              type="button"
              onClick={() => exportAuditExcel(buildings, logs, tasks, changeRecords, auditAssumptions)}
              className="text-xs font-semibold text-[#1b4d3a] hover:underline cursor-pointer"
            >
              Download Excel
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown) => [`${Number(val).toLocaleString()} kWh`, 'Electricity']} />
                <Area type="monotone" dataKey="kwh" stroke="#0d1f18" fill="#1b4d3a" fillOpacity={0.18} strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-bold text-[#10201a] mb-2">Admin Controls &amp; Command Tools</h2>
          {[
            { id: 'war_room' as const, label: 'War Room Command', sub: 'Live campus schematic & anomaly dispatch', icon: Radio },
            { id: 'board_brief' as const, label: 'Executive Board Brief', sub: 'What-If budget optimizer & playbooks', icon: Briefcase },
            { id: 'bill_reconciliation' as const, label: 'Bill Reconciliation', sub: 'Utility bills vs sub-meter variance', icon: Scale },
            { id: 'multi_campus_bench' as const, label: 'Multi-Campus Benchmark', sub: 'Compare saved campuses head-to-head', icon: GitCompareArrows },
            { id: 'eco_rewards' as const, label: 'Eco-Rewards Desk', sub: 'Fulfill redemptions & manage perks', icon: Gift },
            { id: 'users' as const, label: 'User & Role Directory', sub: 'Assign Admin, Viewer or Student', icon: Users },
            { id: 'reports' as const, label: 'Compliance Engine', sub: 'NAAC 7.1, NIRF & ISO dossiers', icon: ClipboardCheck },
            { id: 'settings' as const, label: 'Tariffs & Emission Factors', sub: `₹${settings.electricityTariffInr}/kWh · ₹${settings.waterTariffInr}/kL`, icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModule(item.id)}
                className="w-full text-left flex items-center gap-3 px-3 py-2 rounded-lg bg-[#f6f8f5] border border-[#edf2ee] hover:border-[#1b4d3a] cursor-pointer"
              >
                <Icon className="w-4 h-4 text-[#1b4d3a] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#10201a] truncate">{item.label}</div>
                  <div className="text-[11px] text-[#52635b] truncate">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ViewerHomeDashboard({ onShowClassicOverview }: RoleDashboardProps) {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    settings,
    changeRecords,
    interventions,
    auditAssumptions,
    setActiveModule,
    setAccessModalOpen,
  } = useEarthlytics();

  const impactReceipts = useMemo(
    () => buildCampusImpactReceipts({ buildings, logs, interventions }),
    [buildings, logs, interventions]
  );

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);

  const totalE = latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
  const totalW = latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
  const totalS = latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
  const estCo2Kg = Math.round(totalE * settings.gridEmissionFactorKgPerKwh + totalW * 0.344 + totalS * 0.12);

  // Strictly only verified/approved change records are visible in Viewer Oversight Mode
  const verifiedChanges = useMemo(
    () => changeRecords.filter((c) => (c.approvalStatus ?? 'approved') === 'approved'),
    [changeRecords]
  );

  const dualTrend = useMemo(
    () =>
      months.map((m) => ({
        month: m.slice(5),
        kwh: logs.filter((l) => l.month === m && l.resource === 'electricity').reduce((s, l) => s + l.value, 0),
        kl: logs.filter((l) => l.month === m && l.resource === 'water').reduce((s, l) => s + l.value, 0),
      })),
    [months, logs]
  );

  const buildingShare = useMemo(() => {
    return buildings
      .filter((b) => !b.isConcept && !NON_CONCEPT_EXCLUDE.has(b.category))
      .map((b) => ({
        name: b.shortName,
        kwh: latestLogs
          .filter((l) => l.buildingId === b.id && l.resource === 'electricity')
          .reduce((s, l) => s + l.value, 0),
      }))
      .sort((a, b) => b.kwh - a.kwh)
      .slice(0, 6);
  }, [buildings, latestLogs]);

  return (
    <div className="space-y-6">
      {/* Crisp Slate-Teal Read-Only Executive Brief */}
      <section className="rounded-2xl bg-[#102a36] text-white p-6 sm:p-7 border border-[#1e495c]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#7dd3fc]">
              <Eye className="w-4 h-4" />
              FACULTY &amp; VIEWER OVERSIGHT · READ-ONLY BRIEF
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Verified Campus Performance Report
            </h1>
            <p className="text-xs sm:text-sm text-[#cde2ec] max-w-2xl">
              Showing only approved records and official metrics for {settings.campusName} ({latestMonth}). Editing, imports, and approvals are locked.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                exportAuditPdf({
                  buildings,
                  logs,
                  anomalies,
                  tasks,
                  settings,
                  changeRecords: verifiedChanges,
                  assumptions: auditAssumptions,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#7dd3fc] text-[#102a36] hover:bg-[#bae6fd] cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" /> Export PDF Brief
            </button>
            <button
              type="button"
              onClick={() => exportAuditExcel(buildings, logs, tasks, verifiedChanges, auditAssumptions)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white cursor-pointer whitespace-nowrap"
            >
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('public_scorecard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white cursor-pointer whitespace-nowrap"
            >
              <BadgeCheck className="w-3.5 h-3.5" /> Public Scorecard
            </button>
            {onShowClassicOverview && (
              <button
                type="button"
                onClick={onShowClassicOverview}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[#cde2ec] cursor-pointer whitespace-nowrap"
              >
                Site Map View
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Read-Only Quick Oversight Links */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { id: 'board_brief' as const, label: 'Board Brief', icon: Briefcase },
          { id: 'war_room' as const, label: 'War Room', icon: Radio },
          { id: 'campus_3d' as const, label: '3D Twin', icon: Box },
          { id: 'multi_campus_bench' as const, label: 'Benchmark', icon: GitCompareArrows },
          { id: 'water_simulator' as const, label: 'Water Tankers', icon: CloudRain },
          { id: 'reports' as const, label: 'Compliance', icon: FileText },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveModule(item.id)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white border border-[#cce0e8] hover:border-[#145b68] text-xs font-semibold text-[#102a36] cursor-pointer"
            >
              <Icon className="w-4 h-4 text-[#145b68] shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Read-Only Benchmark Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#cce0e8] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#4b6773]">
            <span>Electricity</span>
            <Zap className="w-4 h-4 text-[#145b68]" />
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#102a36] mt-1">
            {totalE.toLocaleString()} <span className="text-xs font-medium text-[#4b6773]">kWh</span>
          </div>
          <div className="text-[11px] text-[#4b6773] mt-1 font-mono-tabular">
            ₹{Math.round(totalE * settings.electricityTariffInr).toLocaleString()} est.
          </div>
        </div>
        <div className="bg-white border border-[#cce0e8] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#4b6773]">
            <span>Water</span>
            <Droplets className="w-4 h-4 text-[#0284c7]" />
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#102a36] mt-1">
            {totalW.toLocaleString()} <span className="text-xs font-medium text-[#4b6773]">kL</span>
          </div>
          <div className="text-[11px] text-[#4b6773] mt-1 font-mono-tabular">
            ₹{Math.round(totalW * settings.waterTariffInr).toLocaleString()} est.
          </div>
        </div>
        <div className="bg-white border border-[#cce0e8] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#4b6773]">
            <span>Waste Volume</span>
            <TrendingUp className="w-4 h-4 text-[#145b68]" />
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#102a36] mt-1">
            {totalS.toLocaleString()} <span className="text-xs font-medium text-[#4b6773]">kg</span>
          </div>
          <div className="text-[11px] text-[#4b6773] mt-1">Target {settings.wasteRecyclingTargetPct}% diversion</div>
        </div>
        <div className="bg-white border border-[#cce0e8] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-[#4b6773]">
            <span>Carbon Footprint</span>
            <Lock className="w-3.5 h-3.5 text-[#4b6773]" />
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#145b68] mt-1">
            {estCo2Kg.toLocaleString()} <span className="text-xs font-medium text-[#4b6773]">kg CO₂e</span>
          </div>
          <div className="text-[11px] text-[#4b6773] mt-1">Verified baseline estimate</div>
        </div>
      </div>

      <ImpactReceiptsStrip receipts={impactReceipts} />

      {/* Dual Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#cce0e8] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#102a36] mb-4">Monthly Electricity Trend (kWh)</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dualTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2edf2" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#4b6773' }} />
                <YAxis tick={{ fontSize: 11, fill: '#4b6773' }} />
                <Tooltip formatter={(val: unknown) => [`${Number(val).toLocaleString()} kWh`, 'Electricity']} />
                <Area type="monotone" dataKey="kwh" stroke="#145b68" fill="#145b68" fillOpacity={0.16} strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#cce0e8] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#102a36] mb-4">Top Buildings by Electricity ({latestMonth})</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buildingShare} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2edf2" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#4b6773' }} />
                <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 11, fill: '#102a36' }} />
                <Tooltip formatter={(val: unknown) => [`${Number(val).toLocaleString()} kWh`, 'Electricity']} />
                <Bar dataKey="kwh" fill="#0284c7" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Verified Changes Only Table */}
      <section className="bg-white border border-[#cce0e8] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e6f0f5] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#102a36]">Verified Intervention Log</h2>
            <p className="text-[11px] text-[#4b6773]">
              Unverified student drafts are hidden in Viewer Mode — only admin-approved records appear here.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAccessModalOpen(true)}
            className="text-xs font-semibold text-[#145b68] hover:underline cursor-pointer"
          >
            Need edit access? Switch role →
          </button>
        </div>
        {verifiedChanges.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#4b6773]">
            No approved intervention records published yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f0f7fa] border-b border-[#cce0e8] text-[#4b6773]">
                  <th className="py-2.5 px-4">Intervention</th>
                  <th className="py-2.5 px-4">Block</th>
                  <th className="py-2.5 px-4 text-right">Before → After</th>
                  <th className="py-2.5 px-4">Reviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf4f7]">
                {verifiedChanges.slice(0, 8).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#102a36]">{c.title}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-[#4b6773]">{c.buildingId.toUpperCase()}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-[#102a36]">
                      {c.beforeValue.toLocaleString()} → {c.afterValue.toLocaleString()} {c.unit}
                    </td>
                    <td className="py-2.5 px-4 text-[#4b6773]">{c.reviewedBy || 'Admin'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function StudentHomeDashboard({ onShowClassicOverview }: RoleDashboardProps) {
  const {
    user,
    buildings,
    logs,
    interventions,
    ecoProgress,
    fieldReadings,
    tasks,
    departments,
    setActiveModule,
    setActivePage,
  } = useEarthlytics();

  const impactReceipts = useMemo(
    () => buildCampusImpactReceipts({ buildings, logs, interventions }),
    [buildings, logs, interventions]
  );

  const xp = ecoProgress.xp;
  const level =
    xp >= 600
      ? { name: 'Campus Guardian', next: 1000, floor: 600 }
      : xp >= 300
        ? { name: 'Eco Champion', next: 600, floor: 300 }
        : xp >= 120
          ? { name: 'Green Steward', next: 300, floor: 120 }
          : { name: 'Seedling Scout', next: 120, floor: 0 };
  const pct = Math.min(100, Math.round(((xp - level.floor) / (level.next - level.floor)) * 100));

  const sortedDepts = useMemo(
    () => [...departments].sort((a, b) => b.points - a.points).slice(0, 5),
    [departments]
  );

  const myReadings = useMemo(() => {
    if (!user) return fieldReadings;
    const mine = fieldReadings.filter(
      (r) =>
        r.submittedByUid === user.uid ||
        r.submittedByName === (user.displayName || user.email || '')
    );
    return mine.length > 0 ? mine : fieldReadings;
  }, [fieldReadings, user]);

  const myPendingCount = myReadings.filter((r) => r.approvalStatus === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Warm Sunlit Student Action Hero */}
      <section className="rounded-2xl bg-[#173026] text-white p-6 sm:p-7 border border-[#2a5443]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#86efac]">
              <Sparkles className="w-4 h-4 text-[#facc15]" />
              STUDENT ACTION HUB · {level.name.toUpperCase()}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Your Eco Impact Starts Here
            </h1>
            <p className="text-xs sm:text-sm text-[#d4e7dc]">
              Log meter readings around campus, finish sustainability quests, explore the 3D &amp; Pixel Campus, and push your department to #1.
            </p>
            <div className="pt-2 space-y-1.5 max-w-sm">
              <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                <span className="text-[#facc15] font-bold">{xp.toLocaleString()} XP</span>
                <span className="text-[#b8d4c5]">Next rank at {level.next} XP</span>
              </div>
              <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#facc15] rounded-full transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveModule('qr_log')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg bg-[#facc15] text-[#10201a] hover:bg-[#fde047] cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" /> Log QR Meter Reading
            </button>
            <button
              type="button"
              onClick={() => setActivePage('explore')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4" /> Play Pixel Campus
            </button>
            <button
              type="button"
              onClick={() => setActivePage('field_mode')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[#d9f99d] cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" /> Offline Field Mode
            </button>
            {onShowClassicOverview && (
              <button
                type="button"
                onClick={onShowClassicOverview}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[#d4e7dc] cursor-pointer whitespace-nowrap"
              >
                Site Map View
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-white/12">
          <div className="rounded-xl bg-white/8 px-4 py-3 flex items-center gap-3">
            <Flame className="w-5 h-5 text-[#fb923c] shrink-0" />
            <div>
              <div className="text-[11px] text-[#b8d4c5]">Daily Streak</div>
              <div className="font-mono-tabular text-xl font-bold text-white">{ecoProgress.streakDays}d</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-4 py-3 flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#facc15] shrink-0" />
            <div>
              <div className="text-[11px] text-[#b8d4c5]">Orbs Found</div>
              <div className="font-mono-tabular text-xl font-bold text-white">{ecoProgress.orbsFound.length}/5</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-4 py-3 flex items-center gap-3">
            <Clock className="w-5 h-5 text-[#7dd3fc] shrink-0" />
            <div>
              <div className="text-[11px] text-[#b8d4c5]">Pending Review</div>
              <div className="font-mono-tabular text-xl font-bold text-white">{myPendingCount}</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-4 py-3 flex items-center gap-3">
            <Award className="w-5 h-5 text-[#86efac] shrink-0" />
            <div>
              <div className="text-[11px] text-[#b8d4c5]">Open Quests</div>
              <div className="font-mono-tabular text-xl font-bold text-white">
                {tasks.filter((t) => t.status !== 'completed').length}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Student Quick-Action Hub */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {[
          { id: 'eco_rewards' as const, label: 'Eco-Rewards Desk', sub: 'Redeem XP perks', icon: Gift },
          { id: 'power_down' as const, label: 'Power-Down Hour', sub: 'Live campus sprint', icon: ZapOff },
          { id: 'canteen_waste' as const, label: 'Canteen Tracker', sub: 'Food & zero-plastic', icon: Utensils },
          { id: 'mobility_planner' as const, label: 'Carpool & EV', sub: 'Book slots & commutes', icon: Car },
          { id: 'campus_3d' as const, label: '3D Campus Twin', sub: 'Explore live blocks', icon: Box },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveModule(item.id)}
              className="text-left p-3 rounded-xl bg-white border border-[#e3dfd2] hover:border-[#1b4d3a] cursor-pointer space-y-1"
            >
              <Icon className="w-4 h-4 text-[#1b4d3a]" />
              <div className="text-xs font-bold text-[#10201a] truncate">{item.label}</div>
              <div className="text-[11px] text-[#52635b] truncate">{item.sub}</div>
            </button>
          );
        })}
      </div>

      <ImpactReceiptsStrip
        receipts={impactReceipts}
        title="Our Campus Impact So Far"
        subtitle="See how student audits and conservation actions add up every month"
      />

      {/* Main Student Workbench: My Submissions + Department Leaderboard */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#e3dfd2] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#f0ece1] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#10201a]">My Submitted Field Readings</h2>
              <p className="text-[11px] text-[#52635b]">Track whether Admins approved and published your logs</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('approvals')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b4d3a] hover:underline cursor-pointer"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {myReadings.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <QrCode className="w-7 h-7 mx-auto text-[#1b4d3a]" />
              <div className="text-sm font-semibold text-[#10201a]">Submit your first meter reading</div>
              <p className="text-xs text-[#52635b] max-w-sm mx-auto">
                Readings you submit appear right here as Pending until a campus Admin verifies them.
              </p>
              <button
                type="button"
                onClick={() => setActiveModule('qr_log')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
              >
                Open QR Field Logger
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#f0ece1]">
              {myReadings.slice(0, 5).map((r) => (
                <div key={r.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#10201a] font-mono-tabular">
                      {r.buildingCode} · {r.resource} · {r.value.toLocaleString()} {r.unit}
                    </div>
                    <div className="text-[11px] text-[#52635b]">
                      Period {r.month} · {r.source.replace('_', ' ')}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold capitalize ${
                      r.approvalStatus === 'approved'
                        ? 'text-[#15803d]'
                        : r.approvalStatus === 'rejected'
                          ? 'text-[#a63d32]'
                          : 'text-[#b45309]'
                    }`}
                  >
                    {r.approvalStatus}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Department Standings */}
        <div className="bg-white border border-[#e3dfd2] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#10201a]">Department Standings</h2>
              <Trophy className="w-4 h-4 text-[#d99b26]" />
            </div>
            <div className="space-y-2">
              {sortedDepts.map((d, i) => (
                <div
                  key={d.code}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#faf8f2] border border-[#ebe6d8]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#10201a] truncate">
                      #{i + 1} {d.code} · {d.name}
                    </div>
                    <div className="text-[10px] text-[#52635b]">{d.membersCount} students</div>
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[#1b4d3a] shrink-0">
                    {d.points.toLocaleString()} pts
                  </div>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('gamification')}
            className="text-xs font-semibold text-[#1b4d3a] hover:underline text-left cursor-pointer"
          >
            Open full leaderboard &amp; rewards →
          </button>
        </div>
      </div>

      {/* Active Conservation Quests */}
      <section className="bg-white border border-[#e3dfd2] rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">Campus Conservation Quests</h2>
            <p className="text-[11px] text-[#52635b]">Join ongoing student sustainability missions across ABBS blocks</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('tasks')}
            className="text-xs font-semibold text-[#1b4d3a] hover:underline cursor-pointer"
          >
            All Tasks →
          </button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tasks.slice(0, 6).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveModule('tasks')}
              className="text-left p-3.5 rounded-xl bg-[#faf8f2] border border-[#ebe6d8] hover:border-[#1b4d3a] cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono-tabular font-semibold text-[#1b4d3a]">{t.departmentCode}</span>
                <span className="capitalize text-[#52635b]">{t.status.replace('_', ' ')}</span>
              </div>
              <div className="text-xs font-bold text-[#10201a] line-clamp-2">{t.title}</div>
              <div className="text-[11px] text-[#52635b]">{t.estimatedSavings}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
