import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileCheck2,
  Info,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../../data/assets';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeRollingBaseline, getActiveOccupancyFactor } from '../../lib/auditMetrics';
import { exportAuditExcel, exportAuditPdf } from '../../lib/exports';
import { computeLevel } from '../../lib/ecoState';
import { BuildingPortrait } from '../PixelArt';
import { AuditWorkflowStepper } from './AuditWorkflowStepper';
import type {
  DepartmentCode,
  EvidenceType,
  Intervention,
  PlatformModule,
  UserRole,
  VerificationStatus,
} from '../../types/earthlytics';

const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  utility_bill: 'Utility Bill',
  sub_meter: 'Sub-Meter Log',
  photo_log: 'Photo / Timer Log',
  weigh_slip: 'Weigh Slip Register',
  proposal_model: 'Proposal Model (Unmetered)',
};

const VERIFICATION_BADGE_STYLES: Record<VerificationStatus, string> = {
  verified: 'bg-[#dcfce7] text-[#166534] border-[#86efac]',
  pending_review: 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d]',
  unverified: 'bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]',
  rejected: 'bg-[#fee2e2] text-[#991b1b] border-[#fca5a5]',
};

const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  verified: 'Verified',
  pending_review: 'Pending Review',
  unverified: 'Unverified',
  rejected: 'Rejected',
};

export function OperationsViews({ module }: { module: PlatformModule }) {
  const {
    buildings,
    logs,
    tasks,
    interventions,
    departments,
    occupancyPeriods,
    anomalies,
    history,
    notifications,
    settings,
    directoryUsers,
    roleMode,
    isAdminVerified,
    ecoProgress,
    setActiveModule,
    taskDraft,
    setTaskDraft,
    interventionDraft,
    setInterventionDraft,
    setSelectedBuildingId,
    addTask,
    updateTaskStatus,
    addIntervention,
    updateInterventionVerification,
    updateAnomalyStatus,
    markNotificationRead,
    markAllNotificationsRead,
    updateSettings,
    addOccupancyPeriod,
    updateDirectoryUserRole,
    openEcoHub,
    resetDemoState,
  } = useEarthlytics();

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);

  // Normalization view controls
  const [normMonth, setNormMonth] = useState<string>(latestMonth);
  const [normBasis, setNormBasis] = useState<'active' | 'design'>('active');

  // Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskBuilding, setTaskBuilding] = useState(buildings[0]?.id || 'adm');
  const [taskDept, setTaskDept] = useState<DepartmentCode>('ENV');
  const [taskSavings, setTaskSavings] = useState('');

  // Intervention creation form state
  const [intTitle, setIntTitle] = useState('');
  const [intBuilding, setIntBuilding] = useState(buildings[0]?.id || 'ary');
  const [intCategory, setIntCategory] = useState<Intervention['category']>('energy');
  const [intSavingInr, setIntSavingInr] = useState('');
  const [intCo2, setIntCo2] = useState('');
  const [intBasePeriod, setIntBasePeriod] = useState('2026-07 to 2026-09');
  const [intBaseRecord, setIntBaseRecord] = useState('');
  const [intFollowPeriod, setIntFollowPeriod] = useState('2026-10 to 2026-12');
  const [intFollowRecord, setIntFollowRecord] = useState('');
  const [intEvidenceType, setIntEvidenceType] = useState<EvidenceType>('sub_meter');
  const [intEvidenceRef, setIntEvidenceRef] = useState('');
  const [intVerifierName, setIntVerifierName] = useState('');
  const [editingIntId, setEditingIntId] = useState<string | null>(null);
  const [editVerifyStatus, setEditVerifyStatus] = useState<VerificationStatus>('pending_review');
  const [editVerifier, setEditVerifier] = useState('');
  const [editFollowRecord, setEditFollowRecord] = useState('');
  const [editEvidenceRef, setEditEvidenceRef] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Occupancy form
  const [occLabel, setOccLabel] = useState('');

  // Auto-populate Tasks form when routed from an Anomaly Alert
  useEffect(() => {
    if (module === 'tasks' && taskDraft) {
      setTaskTitle(taskDraft.title);
      setTaskBuilding(taskDraft.buildingId);
      setTaskDept(taskDraft.departmentCode);
      setTaskSavings(taskDraft.estimatedSavings);
      setTaskDraft(null);
    }
  }, [module, taskDraft, setTaskDraft]);

  // Auto-populate Impact Tracker form when routed from a Conservation Task
  useEffect(() => {
    if (module === 'interventions' && interventionDraft) {
      setIntTitle(interventionDraft.title);
      setIntBuilding(interventionDraft.buildingId);
      setIntCategory(interventionDraft.category);
      setIntBasePeriod(interventionDraft.baselinePeriod);
      setIntBaseRecord(interventionDraft.baselineRecord);
      setIntFollowPeriod(interventionDraft.followUpPeriod);
      setIntFollowRecord(interventionDraft.followUpRecord);
      setIntEvidenceRef(interventionDraft.evidenceRef);
      setInterventionDraft(null);
    }
  }, [module, interventionDraft, setInterventionDraft]);
  const [occStudents, setOccStudents] = useState('2100');
  const [occStaff, setOccStaff] = useState('160');

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState(settings);

  if (module === 'buildings') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Building Management</h1>
            <p className="text-sm text-[#52635b]">10 ABBS campus & reference blocks · 3 proposed concept lawn kiosks</p>
          </div>
          <a
            href={CAMPUS_ASSETS.turiya360Url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 bg-[#1e3a8a] text-white rounded-lg"
          >
            Real 360° Campus Tour <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {buildings.map((b) => {
            const e = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
            const w = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
            const openCount = anomalies.filter((a) => a.buildingId === b.id && a.status !== 'resolved').length;
            return (
              <div
                key={b.id}
                className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="h-36 relative bg-[#10201a]">
                    <BuildingPortrait building={b} className="w-full h-full" />
                    <span className="absolute bottom-2.5 left-2.5 font-mono-tabular text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#10201a]/82 backdrop-blur-sm text-[#f0c869] border border-white/15">
                      {b.code}
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-[#52635b] mb-1">
                      {b.isConcept ? 'Concept Kiosk' : b.isNearCampusRef ? 'Near-Campus Ref' : b.category.replace('_', ' ')}
                      {openCount > 0 ? ` · ${openCount} open alert` : ''}
                    </div>
                    <h2 className="text-sm font-bold text-[#10201a]">{b.name}</h2>
                    <div className="mt-3 flex items-center justify-between text-xs font-mono-tabular text-[#52635b]">
                      <span>{e.toLocaleString()} kWh</span>
                      <span>{w.toLocaleString()} kL</span>
                      <span>{b.floorAreaSqm.toLocaleString()} m²</span>
                    </div>
                  </div>
                </div>
                <div className="px-4 pb-4">
                  <button
                    type="button"
                    onClick={() => setSelectedBuildingId(b.id)}
                    className="w-full py-2 text-xs font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a] cursor-pointer"
                  >
                    {roleMode === 'manage' ? 'Inspect & Edit Terminal' : 'Open Building Terminal'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (module === 'analytics') {
    const monthlySeries = months.map((m) => {
      const mLogs = logs.filter((l) => l.month === m);
      return {
        month: m,
        electricity: Math.round(mLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0) / 1000),
        water: mLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0),
        waste: mLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0),
      };
    });
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Resource Analytics</h1>
          <p className="text-sm text-[#52635b]">Six-month campus-wide trajectory across electricity (MWh), water (kL), and waste (kg)</p>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-4">Multi-Resource Trend</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="electricity" name="Electricity (MWh)" stroke="#d99b26" strokeWidth={2.5} />
                <Line type="monotone" dataKey="water" name="Water (kL)" stroke="#145b68" strokeWidth={2.5} />
                <Line type="monotone" dataKey="waste" name="Waste (kg)" stroke="#1b4d3a" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  if (module === 'normalization') {
    const activePeriod = normMonth || latestMonth;
    const periodLogs = logs.filter((l) => l.month === activePeriod);
    const occInfo = getActiveOccupancyFactor(activePeriod, occupancyPeriods);
    const factor = normBasis === 'active' ? occInfo.factor : 1;

    const normRows = buildings
      .filter((b) => !b.isConcept)
      .map((b) => {
        const rawE = periodLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
        const rawW = periodLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
        const rawS = periodLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? 0;
        const effOcc = Math.max(1, Math.round(b.occupancy * factor));
        return {
          code: b.code,
          name: b.name,
          isRef: Boolean(b.isNearCampusRef),
          floorAreaSqm: b.floorAreaSqm,
          designOcc: b.occupancy,
          effOcc,
          rawE,
          rawW,
          rawS,
          kwhPerSqm: Number((rawE / Math.max(1, b.floorAreaSqm)).toFixed(2)),
          kwhPerOcc: Number((rawE / effOcc).toFixed(1)),
          klPerOcc: Number((rawW / effOcc).toFixed(2)),
          kgPerOcc: Number((rawS / effOcc).toFixed(2)),
        };
      });

    const sumRawE = normRows.reduce((s, r) => s + r.rawE, 0);
    const sumRawW = normRows.reduce((s, r) => s + r.rawW, 0);
    const sumRawS = normRows.reduce((s, r) => s + r.rawS, 0);
    const sumSqm = normRows.reduce((s, r) => s + r.floorAreaSqm, 0);
    const sumOcc = normRows.reduce((s, r) => s + r.effOcc, 0);

    return (
      <div className="space-y-5">
        <AuditWorkflowStepper currentStep={2} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Consumption Normalization</h1>
            <p className="text-sm text-[#52635b] mt-0.5">
              Raw consumption alongside normalized intensity (per m² and per occupant) with explicit assumptions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activePeriod}
              onChange={(e) => setNormMonth(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg font-mono-tabular"
              aria-label="Select reporting period"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  Period: {m}
                </option>
              ))}
            </select>
            <div className="flex bg-[#e8efe9] p-1 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => setNormBasis('active')}
                className={`px-3 py-1 rounded-md cursor-pointer ${
                  normBasis === 'active' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                }`}
              >
                Active Period Occ.
              </button>
              <button
                type="button"
                onClick={() => setNormBasis('design')}
                className={`px-3 py-1 rounded-md cursor-pointer ${
                  normBasis === 'design' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                }`}
              >
                Design Capacity
              </button>
            </div>
          </div>
        </div>

        {/* Reporting Period & Assumptions Card */}
        <div className="bg-[#f0f6f2] border border-[#cde0d3] rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-[#52635b] font-semibold">Reporting Period</div>
            <div className="text-[#10201a] font-bold font-mono-tabular mt-0.5">{activePeriod}</div>
            <div className="text-[#3b5146] mt-0.5">{occInfo.period?.label || 'Academic Term'}</div>
          </div>
          <div>
            <div className="text-[#52635b] font-semibold">Occupancy Assumption</div>
            <div className="text-[#10201a] font-bold font-mono-tabular mt-0.5">
              {sumOcc.toLocaleString()} effective occupants
            </div>
            <div className="text-[#3b5146] mt-0.5">
              {normBasis === 'active'
                ? `${Math.round(occInfo.factor * 100)}% of peak term (${occInfo.activeTotal.toLocaleString()} / ${occInfo.peakTotal.toLocaleString()} campus-wide)`
                : '100% rated building design capacity'}
            </div>
          </div>
          <div>
            <div className="text-[#52635b] font-semibold">Floor-Area Assumption</div>
            <div className="text-[#10201a] font-bold font-mono-tabular mt-0.5">
              {sumSqm.toLocaleString()} m² gross built area
            </div>
            <div className="text-[#3b5146] mt-0.5">
              Excludes 3 unmetered concept kiosks (ENK, WTK, WSK)
            </div>
          </div>
          <div>
            <div className="text-[#52635b] font-semibold">Operating Schedule</div>
            <div className="text-[#10201a] font-bold font-mono-tabular mt-0.5">
              {occInfo.period?.operatingDays ?? 26} operating days
            </div>
            <div className="text-[#3b5146] mt-0.5">Formula: Raw ÷ m² and Raw ÷ Effective Occ.</div>
          </div>
        </div>

        {/* Campus Summary: Raw vs Normalized */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
            <div className="text-xs text-[#52635b]">Electricity ({activePeriod})</div>
            <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
              {sumRawE.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWh raw</span>
            </div>
            <div className="text-xs font-mono-tabular text-[#145b68] mt-1.5 flex justify-between">
              <span>{(sumRawE / Math.max(1, sumSqm)).toFixed(2)} kWh/m²</span>
              <span>{(sumRawE / Math.max(1, sumOcc)).toFixed(1)} kWh/occ</span>
            </div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
            <div className="text-xs text-[#52635b]">Water ({activePeriod})</div>
            <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
              {sumRawW.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kL raw</span>
            </div>
            <div className="text-xs font-mono-tabular text-[#145b68] mt-1.5 flex justify-between">
              <span>{(sumRawW / Math.max(1, sumSqm)).toFixed(3)} kL/m²</span>
              <span>{(sumRawW / Math.max(1, sumOcc)).toFixed(2)} kL/occ</span>
            </div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
            <div className="text-xs text-[#52635b]">Waste ({activePeriod})</div>
            <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
              {sumRawS.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kg raw</span>
            </div>
            <div className="text-xs font-mono-tabular text-[#1b4d3a] mt-1.5 flex justify-between">
              <span>{(sumRawS / Math.max(1, sumSqm)).toFixed(3)} kg/m²</span>
              <span>{(sumRawS / Math.max(1, sumOcc)).toFixed(2)} kg/occ</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-4">
            Normalized Electricity Intensity (kWh / m²) · {activePeriod}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={normRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip />
                <Bar dataKey="kwhPerSqm" name="kWh / m²" fill="#145b68" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-3 px-4">Building</th>
                  <th className="py-3 px-3 text-right">Area (m²)</th>
                  <th className="py-3 px-3 text-right">Occ.</th>
                  <th className="py-3 px-3 text-right">Raw kWh</th>
                  <th className="py-3 px-3 text-right">kWh / m²</th>
                  <th className="py-3 px-3 text-right">kWh / Occ</th>
                  <th className="py-3 px-3 text-right">Raw kL</th>
                  <th className="py-3 px-3 text-right">kL / Occ</th>
                  <th className="py-3 px-3 text-right">Raw kg</th>
                  <th className="py-3 px-3 text-right">kg / Occ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {normRows.map((r) => (
                  <tr key={r.code} className="hover:bg-[#f6f8f5]/70">
                    <td className="py-2.5 px-4 font-semibold text-[#10201a] whitespace-nowrap">
                      {r.code} · {r.name}
                      {r.isRef && <span className="ml-1.5 text-[10px] font-normal text-[#52635b]">(Ref)</span>}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#52635b]">{r.floorAreaSqm.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#52635b]" title={`Design capacity: ${r.designOcc}`}>
                      {r.effOcc.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#10201a]">{r.rawE.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#145b68]">{r.kwhPerSqm}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#145b68]">{r.kwhPerOcc}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#10201a]">{r.rawW.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#145b68]">{r.klPerOcc}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#10201a]">{r.rawS.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#1b4d3a]">{r.kgPerOcc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (module === 'anomalies') {
    return (
      <div className="space-y-5">
        <AuditWorkflowStepper currentStep={3} />
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Anomaly Detection &amp; Diagnostics</h1>
          <p className="text-sm text-[#52635b]">
            Every flagged alert explains the exact threshold triggered, rolling baseline comparison, likely causes, and recommended first checks
          </p>
        </div>
        <div className="space-y-4">
          {anomalies.map((a) => {
            const b = buildings.find((x) => x.id === a.buildingId);
            const liveStats = computeRollingBaseline(logs, a.buildingId, a.resource, a.month || latestMonth);
            const actualVal = liveStats.hasActual ? liveStats.actualValue : a.actualValue;
            const baselineVal = liveStats.hasActual && liveStats.baselineMean > 0 ? liveStats.baselineMean : a.baselineMean;
            const devPct = liveStats.hasActual ? liveStats.deviationPct : a.deviationPct;
            const windowLabel =
              liveStats.windowMonths.length > 0
                ? `${liveStats.windowMonths[0]} to ${liveStats.windowMonths[liveStats.windowMonths.length - 1]} (${liveStats.windowMonths.length} prior months)`
                : a.baselineWindow;
            const barMax = Math.max(actualVal, baselineVal, 1);

            return (
              <div key={a.id} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#52635b]">
                      <AlertTriangle className={`w-4 h-4 ${a.severity === 'high' ? 'text-[#a63d32]' : 'text-[#d99b26]'}`} />
                      <span
                        className={`font-bold uppercase px-2 py-0.5 rounded border text-[10px] ${
                          a.severity === 'high'
                            ? 'bg-[#fee2e2] text-[#991b1b] border-[#fca5a5]'
                            : 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d]'
                        }`}
                      >
                        {a.severity}
                      </span>
                      <span className="font-bold text-[#10201a]">
                        {b?.code || a.buildingId.toUpperCase()} — {b?.shortName || a.buildingId}
                      </span>
                      <span>·</span>
                      <span className="capitalize">{a.resource}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">Period {a.month}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">Detected {a.detectedAt}</span>
                    </div>
                    <h2 className="text-sm font-bold text-[#10201a]">{a.summary}</h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={a.status}
                      onChange={(e) => void updateAnomalyStatus(a.id, e.target.value as typeof a.status)}
                      aria-label={`Status for ${a.id}`}
                      className="px-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-semibold"
                    >
                      <option value="open">Open</option>
                      <option value="investigating">Investigating</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                {/* Why This Record Was Flagged */}
                <div className="bg-[#f8faf8] border border-[#d9e2dc] rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#10201a]">
                    <Info className="w-3.5 h-3.5 text-[#145b68]" /> Why this record was flagged
                  </div>
                  <p className="text-xs text-[#3b5146] leading-relaxed">{a.reasonFlagged}</p>

                  {/* Actual vs Rolling Baseline comparison */}
                  <div className="grid sm:grid-cols-4 gap-3 pt-1">
                    <div className="bg-white border border-[#d9e2dc] rounded-lg p-2.5">
                      <div className="text-[10px] text-[#52635b]">Recorded Reading</div>
                      <div className="font-mono-tabular text-sm font-bold text-[#a63d32]">
                        {actualVal.toLocaleString()} {a.unit}
                      </div>
                    </div>
                    <div className="bg-white border border-[#d9e2dc] rounded-lg p-2.5">
                      <div className="text-[10px] text-[#52635b]">Rolling Baseline Mean</div>
                      <div className="font-mono-tabular text-sm font-bold text-[#10201a]">
                        {baselineVal.toLocaleString()} {a.unit}
                      </div>
                    </div>
                    <div className="bg-white border border-[#d9e2dc] rounded-lg p-2.5">
                      <div className="text-[10px] text-[#52635b]">Variance vs Baseline</div>
                      <div className="font-mono-tabular text-sm font-bold text-[#a63d32]">
                        {devPct >= 0 ? '+' : ''}
                        {devPct}% ({actualVal - baselineVal >= 0 ? '+' : ''}
                        {(actualVal - baselineVal).toLocaleString()} {a.unit})
                      </div>
                    </div>
                    <div className="bg-white border border-[#d9e2dc] rounded-lg p-2.5">
                      <div className="text-[10px] text-[#52635b]">Z-Score (Std. Dev.)</div>
                      <div className="font-mono-tabular text-sm font-bold text-[#10201a]">
                        {liveStats.zScore >= 0 ? '+' : ''}
                        {liveStats.zScore}σ (σ={liveStats.baselineStdDev})
                      </div>
                    </div>
                  </div>

                  {/* Visual comparison bars */}
                  <div className="space-y-1.5 text-[11px] font-mono-tabular">
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-[#52635b]">Baseline</span>
                      <div className="flex-1 h-2 bg-[#e8efe9] rounded overflow-hidden">
                        <div
                          className="h-full bg-[#1b4d3a]"
                          style={{ width: `${Math.round((baselineVal / barMax) * 100)}%` }}
                        />
                      </div>
                      <span className="w-20 text-right">{baselineVal.toLocaleString()} {a.unit}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-[#a63d32] font-semibold">Actual</span>
                      <div className="flex-1 h-2 bg-[#fee2e2] rounded overflow-hidden">
                        <div
                          className="h-full bg-[#a63d32]"
                          style={{ width: `${Math.round((actualVal / barMax) * 100)}%` }}
                        />
                      </div>
                      <span className="w-20 text-right font-semibold text-[#a63d32]">
                        {actualVal.toLocaleString()} {a.unit}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-[#52635b] pt-1 border-t border-[#e8efe9]">
                    <strong className="text-[#10201a]">Trigger rule:</strong> {a.thresholdRule} ·{' '}
                    <strong className="text-[#10201a]">Baseline window:</strong> {windowLabel}
                    {b?.isNearCampusRef && ' · Note: Near-campus reference block (tanker/sub-meter reconciliation applies).'}
                  </div>
                </div>

                {/* Contributing Factors + Recommended First Checks */}
                <div className="grid md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-bold text-[#10201a]">Likely Contributing Factors</div>
                    <ul className="space-y-1 text-[#52635b] list-disc pl-4 leading-relaxed">
                      {a.contributingFactors.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-bold text-[#10201a]">Recommended First Checks</div>
                    <ul className="space-y-1 text-[#3b5146] list-disc pl-4 leading-relaxed">
                      {a.recommendedChecks.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* HLT-EI-15 Handoff: Anomaly -> Conservation Task */}
                <div className="pt-3 border-t border-[#edf2ee] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-[#52635b]">
                    Next stage: Convert this diagnosed alert into an assigned departmental action item.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const deptMap: Record<string, DepartmentCode> = {
                        electricity: a.buildingId === 'cpl' ? 'CSE' : 'MEC',
                        water: 'MEC',
                        waste: 'ENV',
                      };
                      const delta = Math.max(0, Math.round(actualVal - baselineVal));
                      setTaskDraft({
                        title: `Investigate & reduce ${b?.code || a.buildingId.toUpperCase()} ${a.resource} spike (${a.month})`,
                        buildingId: a.buildingId,
                        departmentCode: deptMap[a.resource] || 'ENV',
                        estimatedSavings: delta > 0 ? `~${delta.toLocaleString()} ${a.unit} / month` : 'TBD',
                        priority: a.severity === 'high' ? 'high' : 'medium',
                        sourceAnomalyId: a.id,
                      });
                      setActiveModule('tasks');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer"
                  >
                    Create Conservation Task <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (module === 'tasks') {
    return (
      <div className="space-y-5">
        <AuditWorkflowStepper currentStep={4} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Conservation Tasks</h1>
            <p className="text-sm text-[#52635b]">Assign action items from anomalies and promote them to Before &amp; After impact records</p>
          </div>
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded border bg-[#f0f6f2] border-[#b7d6c2] text-[#166534]">
            {isAdminVerified ? 'Cloud Sync (Admin)' : 'Live Session Entry (Saved locally)'}
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!taskTitle.trim()) return;
            await addTask({
              title: taskTitle.trim(),
              buildingId: taskBuilding,
              departmentCode: taskDept,
              priority: 'medium',
              status: 'planned',
              ownerName: isAdminVerified ? 'Campus Admin' : 'Audit Team',
              estimatedSavings: taskSavings.trim() || 'TBD',
              dueDate: '2027-02-15',
            });
            setTaskTitle('');
            setTaskSavings('');
          }}
          className="bg-white border border-[#1b4d3a]/25 rounded-xl p-4 grid sm:grid-cols-4 gap-3 shadow-sm"
        >
          <input
            type="text"
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="New conservation task title"
            className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <select value={taskBuilding} onChange={(e) => setTaskBuilding(e.target.value)} className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg">
            {buildings.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.shortName}</option>)}
          </select>
          <select value={taskDept} onChange={(e) => setTaskDept(e.target.value as DepartmentCode)} className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg">
            {departments.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
          </select>
          <input
            type="text"
            value={taskSavings}
            onChange={(e) => setTaskSavings(e.target.value)}
            placeholder="Estimated savings (e.g. 400 kWh/mo)"
            className="sm:col-span-3 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Task
          </button>
        </form>

        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Block · Dept</th>
                  <th className="py-3 px-4">Est. Savings</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Next Step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-[#f6f8f5]/60">
                    <td className="py-3 px-4 font-semibold text-[#10201a]">{t.title}</td>
                    <td className="py-3 px-4 text-[#52635b] whitespace-nowrap">{t.buildingId.toUpperCase()} · {t.departmentCode}</td>
                    <td className="py-3 px-4 font-mono-tabular text-[#1b4d3a] whitespace-nowrap">{t.estimatedSavings}</td>
                    <td className="py-3 px-4">
                      <select
                        value={t.status}
                        onChange={(e) => void updateTaskStatus(t.id, e.target.value as typeof t.status)}
                        aria-label={`Status for ${t.title}`}
                        className="px-2 py-1 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                      >
                        <option value="planned">Planned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          const cat: Intervention['category'] = t.estimatedSavings.toLowerCase().includes('kl')
                            ? 'water'
                            : t.estimatedSavings.toLowerCase().includes('kg')
                              ? 'waste'
                              : 'energy';
                          setInterventionDraft({
                            title: t.title,
                            buildingId: t.buildingId,
                            category: cat,
                            baselinePeriod: '2026-07 to 2026-12',
                            baselineRecord: `Pre-action baseline (${t.estimatedSavings} target)`,
                            followUpPeriod: '2027-01 to 2027-03',
                            followUpRecord: 'Pending post-action reading',
                            evidenceRef: `Linked from Task ${t.id} (${t.departmentCode})`,
                          });
                          setActiveModule('interventions');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[#f0f6f2] border border-[#b7d6c2] text-[#1b4d3a] rounded-lg hover:bg-[#1b4d3a] hover:text-white transition-colors cursor-pointer"
                      >
                        Log Impact <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (module === 'interventions') {
    const totalInr = interventions.reduce((s, i) => s + i.annualSavingInr, 0);
    const verifiedInr = interventions
      .filter((i) => i.verificationStatus === 'verified')
      .reduce((s, i) => s + i.annualSavingInr, 0);
    const totalCo2 = interventions.reduce((s, i) => s + i.co2SavedKg, 0);
    const verifiedCount = interventions.filter((i) => i.verificationStatus === 'verified').length;

    const startEdit = (i: Intervention) => {
      setEditingIntId(i.id);
      setEditVerifyStatus(i.verificationStatus);
      setEditVerifier(i.verifierName);
      setEditFollowRecord(i.followUpRecord);
      setEditEvidenceRef(i.evidenceRef);
      setEditNotes(i.verificationNotes || '');
    };

    return (
      <div className="space-y-5">
        <AuditWorkflowStepper currentStep={5} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Impact Tracker &amp; Evidence Verification</h1>
            <p className="text-sm text-[#52635b] mt-0.5">
              Verified savings{' '}
              <span className="font-mono-tabular font-semibold text-[#166534]">
                ₹{verifiedInr.toLocaleString()}/yr ({verifiedCount}/{interventions.length} verified)
              </span>{' '}
              · Total pipeline{' '}
              <span className="font-mono-tabular font-semibold text-[#10201a]">
                ₹{totalInr.toLocaleString()}/yr
              </span>{' '}
              ·{' '}
              <span className="font-mono-tabular font-semibold text-[#1b4d3a]">
                {totalCo2.toLocaleString()} kg CO2e/yr
              </span>
            </p>
          </div>
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded border bg-[#f0f6f2] border-[#b7d6c2] text-[#166534]">
            {isAdminVerified ? 'Cloud Sync (Admin)' : 'Live Session Entry (Saved locally)'}
          </span>
        </div>

        <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!intTitle.trim()) return;
              const isConceptBldg = Boolean(buildings.find((b) => b.id === intBuilding)?.isConcept);
              await addIntervention({
                title: intTitle.trim(),
                buildingId: intBuilding,
                category: intCategory,
                status: isConceptBldg ? 'proposed' : 'active',
                beforeMetric: intBaseRecord.trim() || 'Baseline pending',
                afterMetric: intFollowRecord.trim() || 'Follow-up pending',
                annualSavingInr: Number(intSavingInr) || 0,
                co2SavedKg: Number(intCo2) || 0,
                baselinePeriod: intBasePeriod.trim() || 'TBD',
                baselineRecord: intBaseRecord.trim() || 'Pending baseline meter reading',
                followUpPeriod: intFollowPeriod.trim() || 'TBD',
                followUpRecord: intFollowRecord.trim() || 'Pending post-intervention follow-up',
                evidenceType: isConceptBldg ? 'proposal_model' : intEvidenceType,
                evidenceRef: intEvidenceRef.trim() || 'Pending document upload',
                verifierName: intVerifierName.trim() || 'Unassigned',
                verificationStatus: isConceptBldg ? 'unverified' : 'pending_review',
                verificationNotes: 'Newly logged intervention awaiting verifier sign-off.',
              });
              setIntTitle('');
              setIntSavingInr('');
              setIntCo2('');
              setIntBaseRecord('');
              setIntFollowRecord('');
              setIntEvidenceRef('');
              setIntVerifierName('');
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <Plus className="w-4 h-4 text-[#1b4d3a]" /> Log Conservation Intervention with Evidence
            </div>
            <div className="grid sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={intTitle}
                onChange={(e) => setIntTitle(e.target.value)}
                placeholder="Intervention title"
                className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <select
                value={intBuilding}
                onChange={(e) => setIntBuilding(e.target.value)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.shortName}
                  </option>
                ))}
              </select>
              <select
                value={intCategory}
                onChange={(e) => setIntCategory(e.target.value as Intervention['category'])}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              >
                <option value="energy">Energy</option>
                <option value="water">Water</option>
                <option value="waste">Waste</option>
                <option value="mobility">Mobility</option>
              </select>
              <input
                type="text"
                value={intBasePeriod}
                onChange={(e) => setIntBasePeriod(e.target.value)}
                placeholder="Baseline period (e.g. 2026-07 to 2026-09)"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <input
                type="text"
                value={intBaseRecord}
                onChange={(e) => setIntBaseRecord(e.target.value)}
                placeholder="Baseline record (e.g. 14,500 kWh/mo)"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <input
                type="text"
                value={intFollowPeriod}
                onChange={(e) => setIntFollowPeriod(e.target.value)}
                placeholder="Follow-up period"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <input
                type="text"
                value={intFollowRecord}
                onChange={(e) => setIntFollowRecord(e.target.value)}
                placeholder="Follow-up record (e.g. 12,100 kWh/mo)"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <select
                value={intEvidenceType}
                onChange={(e) => setIntEvidenceType(e.target.value as EvidenceType)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              >
                <option value="utility_bill">Utility Bill</option>
                <option value="sub_meter">Sub-Meter Log</option>
                <option value="photo_log">Photo / Timer Log</option>
                <option value="weigh_slip">Weigh Slip Register</option>
                <option value="proposal_model">Proposal Model</option>
              </select>
              <input
                type="text"
                value={intEvidenceRef}
                onChange={(e) => setIntEvidenceRef(e.target.value)}
                placeholder="Supporting evidence doc / ref #"
                className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <input
                type="text"
                value={intVerifierName}
                onChange={(e) => setIntVerifierName(e.target.value)}
                placeholder="Assigned verifier"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <input
                type="number"
                value={intSavingInr}
                onChange={(e) => setIntSavingInr(e.target.value)}
                placeholder="Annual saving (INR)"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
              />
              <input
                type="number"
                value={intCo2}
                onChange={(e) => setIntCo2(e.target.value)}
                placeholder="CO2e saved (kg/yr)"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer"
              >
                Log Upgrade &amp; Evidence Record
              </button>
            </div>
        </form>

        <div className="space-y-4">
          {interventions.map((i) => {
            const isEditing = editingIntId === i.id;
            const VerifyIcon = i.verificationStatus === 'verified' ? ShieldCheck : i.verificationStatus === 'rejected' ? ShieldAlert : ClipboardCheck;
            return (
              <div key={i.id} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#52635b] capitalize">
                      <span>{i.category}</span>
                      <span>·</span>
                      <span className="font-mono-tabular font-semibold text-[#10201a]">{i.buildingId.toUpperCase()}</span>
                      <span>·</span>
                      <span>Stage: {i.status}</span>
                    </div>
                    <h2 className="text-sm font-bold text-[#10201a] mt-0.5">{i.title}</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold border rounded-lg ${VERIFICATION_BADGE_STYLES[i.verificationStatus]}`}
                    >
                      <VerifyIcon className="w-3.5 h-3.5" />
                      {VERIFICATION_LABELS[i.verificationStatus]}
                    </span>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(i)}
                        className="px-2.5 py-1 text-xs font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
                      >
                        Verify / Edit
                      </button>
                    )}
                  </div>
                </div>

                {/* Structured Evidence Ledger */}
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-[#f8faf8] border border-[#d9e2dc] rounded-lg p-3.5">
                  <div>
                    <div className="text-[10px] font-semibold text-[#52635b] uppercase">Baseline Record</div>
                    <div className="font-semibold text-[#10201a] mt-0.5">{i.baselineRecord}</div>
                    <div className="text-[11px] font-mono-tabular text-[#52635b] mt-0.5">{i.baselinePeriod}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-[#52635b] uppercase">Follow-Up Record</div>
                    <div className="font-semibold text-[#1b4d3a] mt-0.5">{i.followUpRecord}</div>
                    <div className="text-[11px] font-mono-tabular text-[#52635b] mt-0.5">{i.followUpPeriod}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-[#52635b] uppercase flex items-center gap-1">
                      <FileCheck2 className="w-3 h-3 text-[#145b68]" /> Supporting Evidence
                    </div>
                    <div className="font-semibold text-[#10201a] mt-0.5">{EVIDENCE_TYPE_LABELS[i.evidenceType]}</div>
                    <div className="text-[11px] text-[#52635b] mt-0.5 break-words">{i.evidenceRef}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-[#52635b] uppercase">Verifier &amp; Date</div>
                    <div className="font-semibold text-[#10201a] mt-0.5">{i.verifierName}</div>
                    <div className="text-[11px] font-mono-tabular text-[#52635b] mt-0.5">
                      {i.verifiedAt ? `Verified ${i.verifiedAt}` : 'Not signed off yet'}
                    </div>
                  </div>
                </div>

                {i.verificationNotes && (
                  <p className="text-xs text-[#52635b]">
                    <strong className="text-[#10201a]">Verifier Notes:</strong> {i.verificationNotes}
                  </p>
                )}

                {isEditing && (
                  <div className="bg-[#f0f6f2] border border-[#1b4d3a]/30 rounded-lg p-3.5 space-y-2.5 text-xs">
                    <div className="font-bold text-[#10201a]">Update Evidence &amp; Verification Record</div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <select
                        value={editVerifyStatus}
                        onChange={(e) => setEditVerifyStatus(e.target.value as VerificationStatus)}
                        className="px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded-lg"
                      >
                        <option value="unverified">Unverified</option>
                        <option value="pending_review">Pending Review</option>
                        <option value="verified">Verified</option>
                        <option value="rejected">Rejected</option>
                      </select>
                      <input
                        type="text"
                        value={editVerifier}
                        onChange={(e) => setEditVerifier(e.target.value)}
                        placeholder="Verifier name & title"
                        className="px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded-lg"
                      />
                      <input
                        type="text"
                        value={editFollowRecord}
                        onChange={(e) => setEditFollowRecord(e.target.value)}
                        placeholder="Follow-up record"
                        className="px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded-lg"
                      />
                      <input
                        type="text"
                        value={editEvidenceRef}
                        onChange={(e) => setEditEvidenceRef(e.target.value)}
                        placeholder="Supporting evidence ref"
                        className="px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded-lg"
                      />
                    </div>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Verification notes or caveats"
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded-lg"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateInterventionVerification(i.id, {
                            verificationStatus: editVerifyStatus,
                            verifierName: editVerifier.trim() || i.verifierName,
                            followUpRecord: editFollowRecord.trim() || i.followUpRecord,
                            evidenceRef: editEvidenceRef.trim() || i.evidenceRef,
                            verificationNotes: editNotes.trim(),
                          });
                          setEditingIntId(null);
                        }}
                        className="px-3 py-1.5 bg-[#1b4d3a] text-white font-semibold rounded-lg cursor-pointer"
                      >
                        Save Verification
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingIntId(null)}
                        className="px-3 py-1.5 bg-white border border-[#d9e2dc] rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-[#edf2ee] flex flex-wrap justify-between gap-2 text-xs font-mono-tabular">
                  <span className="text-[#52635b]">
                    Summary: {i.beforeMetric} → <strong className="text-[#10201a]">{i.afterMetric}</strong>
                  </span>
                  <div className="flex gap-4">
                    <span className="text-[#d99b26] font-semibold">₹{i.annualSavingInr.toLocaleString()} / yr</span>
                    <span className="text-[#1b4d3a] font-semibold">{i.co2SavedKg.toLocaleString()} kg CO2e / yr</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (module === 'gamification' || module === 'achievements') {
    const levelInfo = computeLevel(ecoProgress.xp);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">
              {module === 'gamification' ? 'Campus Gamification' : 'Achievements & Leaderboard'}
            </h1>
            <p className="text-sm text-[#52635b]">Level {levelInfo.level} · {levelInfo.title} · {ecoProgress.xp} XP</p>
          </div>
          <button
            type="button"
            onClick={() => openEcoHub('pledge')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg cursor-pointer"
          >
            <Award className="w-4 h-4" /> Open Eco Hub & Certificate
          </button>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <div className="text-xs text-[#52635b]">Hidden Eco Orbs</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#d99b26] mt-1">{ecoProgress.orbsFound.length} / 5</div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <div className="text-xs text-[#52635b]">Buildings Explored</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#145b68] mt-1">{ecoProgress.visitedBuildings.length} / 13</div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <div className="text-xs text-[#52635b]">Quiz Best Score</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">{ecoProgress.quizBestScore} / 3</div>
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
            <Trophy className="w-4 h-4 text-[#d99b26]" /> Department Standings
          </div>
          {[...departments].sort((a, b) => b.points - a.points).map((d, idx) => (
            <div key={d.code} className="flex items-center justify-between py-2 border-b border-[#edf2ee] last:border-b-0 text-xs">
              <span className="font-semibold text-[#10201a]">#{idx + 1} · {d.code} — {d.name}</span>
              <span className="font-mono-tabular font-bold text-[#1b4d3a]">{d.points.toLocaleString()} pts</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'reports') {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Audit Reports</h1>
          <p className="text-sm text-[#52635b]">Generate downloadable PDF executive reports and multi-sheet Excel workbooks</p>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#10201a]">PDF Sustainability Audit Report</h2>
              <p className="text-xs text-[#52635b] mt-1 leading-relaxed">
                Formatted executive summary via jsPDF including electricity, water, waste totals, estimated CO2e, building breakdown table, and open anomalies.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportAuditPdf({ buildings, logs, anomalies, tasks, settings })}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download PDF Report
            </button>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#10201a]">Excel Data Workbook (.xlsx)</h2>
              <p className="text-xs text-[#52635b] mt-1 leading-relaxed">
                Multi-sheet SheetJS export containing full monthly AuditLogs, Buildings metadata, and Conservation Tasks ready for committee review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportAuditExcel(buildings, logs, tasks)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#145b68] text-white rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download Excel Workbook
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (module === 'occupancy') {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[#10201a]">Occupancy Management</h1>
        {roleMode === 'manage' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!occLabel.trim()) return;
              addOccupancyPeriod({
                label: occLabel.trim(),
                dateRange: '2027-01-01 to 2027-04-30',
                activeStudents: Number(occStudents) || 0,
                activeStaff: Number(occStaff) || 0,
                operatingDays: 90,
                notes: 'Added via Occupancy Manager',
              });
              setOccLabel('');
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-4 gap-3"
          >
            <input type="text" required value={occLabel} onChange={(e) => setOccLabel(e.target.value)} placeholder="Period label" className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg" />
            <input type="number" value={occStudents} onChange={(e) => setOccStudents(e.target.value)} placeholder="Students" className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">Add Period</button>
          </form>
        )}
        <div className="space-y-3">
          {occupancyPeriods.map((p) => (
            <div key={p.id} className="bg-white border border-[#d9e2dc] rounded-xl p-4 flex flex-wrap justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#10201a]">{p.label}</h2>
                <p className="text-xs text-[#52635b] mt-0.5">{p.dateRange} · {p.notes}</p>
              </div>
              <div className="text-xs font-mono-tabular text-right text-[#10201a]">
                <div>{p.activeStudents.toLocaleString()} students</div>
                <div className="text-[#52635b]">{p.activeStaff} staff · {p.operatingDays} days</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'history') {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[#10201a]">Data History & Audit Trail</h1>
        <div className="bg-white border border-[#d9e2dc] rounded-xl divide-y divide-[#edf2ee]">
          {history.map((h) => (
            <div key={h.id} className="p-4 flex flex-wrap justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-[#10201a]">{h.action}</span>
                <span className="text-[#52635b]"> · {h.entity} · {h.actorName}</span>
                <p className="text-[#52635b] mt-0.5">{h.summary}</p>
              </div>
              <span className="font-mono-tabular text-[#52635b]">{h.timestamp.slice(0, 16).replace('T', ' ')}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'users') {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[#10201a]">User Management</h1>
        <p className="text-xs text-[#52635b]">Production Cloud Admin access is controlled strictly via Firestore <span className="font-mono-tabular">/admins</span>.</p>
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {directoryUsers.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 px-4 font-semibold text-[#10201a]">{u.displayName}</td>
                  <td className="py-3 px-4 text-[#52635b]">{u.departmentCode}</td>
                  <td className="py-3 px-4">
                    {roleMode === 'manage' ? (
                      <select
                        value={u.role}
                        onChange={(e) => updateDirectoryUserRole(u.uid, e.target.value as UserRole)}
                        className="px-2 py-1 bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                      >
                        <option value="student">student</option>
                        <option value="viewer">viewer</option>
                        <option value="admin">admin</option>
                      </select>
                    ) : (
                      <span className="capitalize">{u.role}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[#1b4d3a]">{u.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (module === 'departments') {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[#10201a]">Department Management</h1>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((d) => (
            <div key={d.code} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-2">
              <div className="text-xs font-mono-tabular font-bold text-[#1b4d3a]">{d.code}</div>
              <h2 className="text-sm font-bold text-[#10201a]">{d.name}</h2>
              <p className="text-xs text-[#52635b]">{d.head} · {d.membersCount} members</p>
              <p className="text-xs text-[#10201a] pt-2 border-t border-[#edf2ee]">{d.focusArea}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'notifications') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-[#10201a]">Notifications</h1>
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="text-xs font-semibold px-3 py-1.5 bg-white border border-[#d9e2dc] rounded-lg cursor-pointer"
          >
            Mark all read
          </button>
        </div>
        <div className="space-y-3">
          {notifications.map((n) => (
            <div key={n.id} className={`bg-white border rounded-xl p-4 flex justify-between gap-4 ${n.read ? 'border-[#d9e2dc] opacity-75' : 'border-[#1b4d3a]'}`}>
              <div>
                <h2 className="text-sm font-bold text-[#10201a]">{n.title}</h2>
                <p className="text-xs text-[#52635b] mt-1">{n.body}</p>
                <span className="text-[11px] font-mono-tabular text-[#52635b]">{n.createdAt}</span>
              </div>
              {!n.read && (
                <button type="button" onClick={() => markNotificationRead(n.id)} className="text-xs text-[#1b4d3a] font-semibold shrink-0 cursor-pointer">
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'settings') {
    return (
      <div className="space-y-5 max-w-2xl">
        <h1 className="text-2xl font-bold text-[#10201a]">Platform Settings</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateSettings(settingsDraft);
          }}
          className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-[#52635b] mb-1">Campus Name</label>
            <input type="text" value={settingsDraft.campusName} onChange={(e) => setSettingsDraft({ ...settingsDraft, campusName: e.target.value })} className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg" />
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#52635b] mb-1">Electricity (INR/kWh)</label>
              <input type="number" step="0.1" value={settingsDraft.electricityTariffInr} onChange={(e) => setSettingsDraft({ ...settingsDraft, electricityTariffInr: Number(e.target.value) })} className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52635b] mb-1">Water (INR/kL)</label>
              <input type="number" step="1" value={settingsDraft.waterTariffInr} onChange={(e) => setSettingsDraft({ ...settingsDraft, waterTariffInr: Number(e.target.value) })} className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52635b] mb-1">CO2 Factor (kg/kWh)</label>
              <input type="number" step="0.01" value={settingsDraft.gridEmissionFactorKgPerKwh} onChange={(e) => setSettingsDraft({ ...settingsDraft, gridEmissionFactorKgPerKwh: Number(e.target.value) })} className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">Save Settings</button>
            <button type="button" onClick={resetDemoState} className="px-4 py-2 text-xs font-semibold text-[#a63d32] border border-[#d9e2dc] rounded-lg cursor-pointer">Restore Baseline Demo Data</button>
          </div>
        </form>
      </div>
    );
  }

  // Guidebook / Manual
  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="text-2xl font-bold text-[#10201a]">Earthlytics Guidebook & Manual</h1>
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4 text-sm text-[#10201a] leading-relaxed">
        <section>
          <h2 className="font-bold text-base mb-1">1. Campus Scope & Data Labels</h2>
          <p className="text-[#52635b]">
            Earthlytics tracks Acharya Bangalore B-School (ABBS), Andrahalli Main Road, Off Magadi Road, Bengaluru. Ten campus and residential buildings (ADM, ARY, CHN, CPL, LIB, BMR, CAF, RAT, SPT, HST) include 6 months of realistic baseline demo readings. The Hostel Zone (HST) is marked as a near-campus residential reference. The 3 green-lawn kiosks (ENK, WTK, WSK) are clearly labeled as proposed concept stations — not verified installed campus hardware.
          </p>
        </section>
        <section className="pt-3 border-t border-[#edf2ee]">
          <h2 className="font-bold text-base mb-1">2. Role-Based Access Modes</h2>
          <p className="text-[#52635b]">
            <strong>Manage Mode (Admin):</strong> Inline building edits, manual audit logging, CSV/Excel bulk imports, task updates, and anomaly triage. Cloud writes require Google Sign-In with an allowlisted UID in Firestore <span className="font-mono-tabular">/admins</span>.
            <br />
            <strong>Monitor Mode (Faculty / Viewer):</strong> Read-only access to live charts, verified indicators, normalized metrics, and PDF/Excel report downloads.
            <br />
            <strong>Explore Mode (Student / Guest):</strong> Playable 16-bit campus map, guide NPCs, scavenger orbs, Eco Quiz, Avatar customizer, Pledge Wall, and EcoMind AI Q&amp;A.
          </p>
        </section>
        <section className="pt-3 border-t border-[#edf2ee]">
          <h2 className="font-bold text-base mb-1">3. Interactive Campus Controls</h2>
          <p className="text-[#52635b]">
            Inside <strong>Explore Campus</strong>, use WASD or Arrow keys, click any walkway to walk, or use the virtual D-pad on mobile. Press <span className="font-mono-tabular">[E]</span>, <span className="font-mono-tabular">Space</span>, or <span className="font-mono-tabular">Enter</span> near a building, NPC guide, or the EcoMind AI courtyard kiosk to interact. Use the Atlas overlay for fast travel and to open the real Turiya 360° campus tour.
          </p>
        </section>
      </div>
    </div>
  );
}
