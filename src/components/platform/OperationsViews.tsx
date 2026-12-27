import { useMemo, useState } from 'react';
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
import { AlertTriangle, Award, CheckCircle2, ClipboardCheck, ExternalLink, FileCheck2, Mail, Plus, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import { CAMPUS_ASSETS } from '../../data/assets';
import { GOV_REFERENCE_MAP, GOV_REFERENCE_SOURCES } from '../../data/govReferences';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeLevel } from '../../lib/ecoState';
import { buildMailtoAlertHref, detectMonthlySpikes } from '../../lib/campusUpgrades';
import { exportNaacGreenAuditPdf } from '../../lib/exports';
import { BuildingPortrait } from '../PixelArt';
import { CompostEnergyGuide } from './CompostEnergyGuide';
import { SimpleReportPanel } from './SimpleReportPanel';
import type { DepartmentCode, PlatformModule, UserRole } from '../../types/earthlytics';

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
    ecoProgress,
    setSelectedBuildingId,
    addTask,
    updateTaskStatus,
    addIntervention,
    updateAnomalyStatus,
    markNotificationRead,
    markAllNotificationsRead,
    updateSettings,
    addOccupancyPeriod,
    updateDirectoryUserRole,
    openEcoHub,
    resetDemoState,
    auditAssumptions,
    updateAuditAssumptions,
    runSpikeScan,
    spikeThresholdPct,
    setSpikeThresholdPct,
    alertEmail,
    setAlertEmail,
    lastSpikeScanAt,
    showToast,
  } = useEarthlytics();

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);

  // Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskBuilding, setTaskBuilding] = useState(buildings[0]?.id || 'adm');
  const [taskDept, setTaskDept] = useState<DepartmentCode>('ENV');
  const [taskSavings, setTaskSavings] = useState('');
  const [investigatingId, setInvestigatingId] = useState<string | null>(null);
  const [createdTaskFor, setCreatedTaskFor] = useState<Record<string, boolean>>({});

  // Intervention form state
  const [intTitle, setIntTitle] = useState('');
  const [intBuilding, setIntBuilding] = useState(buildings[0]?.id || 'ary');
  const [intSavingInr, setIntSavingInr] = useState('');
  const [intCo2, setIntCo2] = useState('');

  // Occupancy form
  const [occLabel, setOccLabel] = useState('');
  const [occStudents, setOccStudents] = useState('2100');
  const [occStaff, setOccStaff] = useState('160');

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState(settings);

  // NAAC sign-off names
  const [naacCoordinator, setNaacCoordinator] = useState('Dr. Kavitha Nair (Audit Coordinator)');
  const [naacPrincipal, setNaacPrincipal] = useState('Principal, ABBS Bengaluru');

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
                    <span className="absolute bottom-2 left-2 font-pixel-ui text-[9px] px-2 py-0.5 bg-[#10201a]/90 text-[#facc15] border border-[#facc15]">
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
    const normRows = buildings
      .filter((b) => !b.isConcept)
      .map((b) => {
        const e = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
        const w = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
        return {
          code: b.code,
          name: b.name,
          kwhPerSqm: Number((e / Math.max(1, b.floorAreaSqm)).toFixed(2)),
          kwhPerOcc: Number((e / Math.max(1, b.occupancy)).toFixed(1)),
          klPerOcc: Number((w / Math.max(1, b.occupancy)).toFixed(2)),
        };
      });

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Consumption Normalization</h1>
          <p className="text-sm text-[#52635b]">
            Benchmarking intensity per square meter (EUI) and per occupant ({latestMonth}) ·{' '}
            <a
              href={GOV_REFERENCE_MAP.bee.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-[#1b4d3a] hover:text-[#143b2c]"
            >
              BEE EPI Method
            </a>{' '}
            ·{' '}
            <a
              href={GOV_REFERENCE_MAP.cpheeo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-[#1b4d3a] hover:text-[#143b2c]"
            >
              CPHEEO 135/45 LPCD
            </a>
          </p>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-4">Electricity Intensity (kWh / m²)</h2>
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
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Building</th>
                <th className="py-3 px-4 text-right">kWh / m²</th>
                <th className="py-3 px-4 text-right">kWh / Occupant</th>
                <th className="py-3 px-4 text-right">kL Water / Occupant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {normRows.map((r) => (
                <tr key={r.code}>
                  <td className="py-2.5 px-4 font-semibold text-[#10201a]">{r.code} · {r.name}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.kwhPerSqm}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.kwhPerOcc}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.klPerOcc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (module === 'anomalies') {
    const liveSpikes = detectMonthlySpikes(buildings, logs, spikeThresholdPct);
    const mailtoHref = buildMailtoAlertHref({
      recipientEmail: alertEmail || 'estate@abbs.edu.in',
      campusName: settings.campusName,
      spikes: liveSpikes,
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Anomaly Detection &amp; Live Spike Alerts</h1>
            <p className="text-sm text-[#52635b]">
              Compare the latest month against rolling baselines and notify estate staff whenever consumption spikes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runSpikeScan()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Run Spike Scan
            </button>
            {liveSpikes.length > 0 && (
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a]"
              >
                <Mail className="w-3.5 h-3.5 text-[#1b4d3a]" /> Draft Email Alert ({liveSpikes.length})
              </a>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-3 gap-4 items-end text-xs">
          <div>
            <div className="flex justify-between font-semibold text-[#52635b] mb-1">
              <label htmlFor="spike-threshold">Spike Threshold</label>
              <span className="font-mono-tabular text-[#10201a]">+{spikeThresholdPct}%</span>
            </div>
            <input
              id="spike-threshold"
              type="range"
              min={5}
              max={60}
              step={5}
              value={spikeThresholdPct}
              onChange={(e) => setSpikeThresholdPct(Number(e.target.value))}
              className="w-full accent-[#a63d32]"
            />
          </div>
          <div>
            <label htmlFor="spike-email" className="block font-semibold text-[#52635b] mb-1">
              Alert Recipient Email
            </label>
            <input
              id="spike-email"
              type="email"
              value={alertEmail}
              onChange={(e) => setAlertEmail(e.target.value)}
              placeholder="estate@abbs.edu.in"
              className="w-full px-3 py-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>
          <div className="text-[11px] text-[#52635b] sm:text-right">
            Live check: <strong className="text-[#10201a] font-mono-tabular">{liveSpikes.length}</strong> block(s) ≥ +{spikeThresholdPct}%
            {lastSpikeScanAt ? ` · Last scanned ${lastSpikeScanAt.slice(11, 16)}` : ''}
          </div>
        </div>

        <div className="space-y-3">
          {anomalies.map((a) => {
            const b = buildings.find((x) => x.id === a.buildingId);
            const isOpen = investigatingId === a.id;
            const causes =
              a.resource === 'electricity'
                ? [
                    'HVAC or projector units left running after evening classes',
                    'High compressor draw from clogged AC filters or door leaks',
                    'Simultaneous lab/server load overlap during peak tariff hours',
                  ]
                : a.resource === 'water'
                  ? [
                      'Concealed pipeline or overhead-tank float-valve overflow',
                      'Running flush valves or dripping taps in washroom cores',
                      'Higher canteen/hostel peak cleaning volume than baseline',
                    ]
                  : [
                      'Incomplete wet/dry waste segregation inflating landfill mass',
                      'Unlogged campus event or fest packaging spike',
                      'Compost bin overflow redirecting organic waste to haulage',
                    ];
            const checklist =
              a.resource === 'electricity'
                ? ['Verify night-time meter reading at 9 PM', 'Inspect AC thermostats (target 25°C)', 'Audit projector & lab sleep timers']
                : a.resource === 'water'
                  ? ['Check rooftop tank overflow line', 'Walk-through flush & tap leak check', 'Compare morning vs evening meter dial']
                  : ['Inspect bin segregation signage', 'Weigh cafeteria wet-waste output', 'Log compost pit capacity status'];
            const estSavings =
              a.resource === 'electricity'
                ? `${Math.max(5, Math.round(a.deviationPct * 0.6))}% kWh trim`
                : a.resource === 'water'
                  ? `${Math.max(6, Math.round(a.deviationPct * 0.55))}% kL recovery`
                  : `${Math.max(8, Math.round(a.deviationPct * 0.5))}% landfill cut`;

            return (
              <div key={a.id} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 text-xs text-[#52635b]">
                      <AlertTriangle className={`w-4 h-4 ${a.severity === 'high' ? 'text-[#a63d32]' : 'text-[#d99b26]'}`} />
                      <span className="font-bold text-[#10201a] uppercase">{a.severity}</span>
                      <span>·</span>
                      <span>{b?.code || a.buildingId.toUpperCase()} ({a.resource})</span>
                      <span>·</span>
                      <span className="font-mono-tabular">+{a.deviationPct}%</span>
                      <span>·</span>
                      <span>{a.detectedAt}</span>
                    </div>
                    <p className="text-sm text-[#10201a] leading-relaxed">{a.summary}</p>
                    <div className="text-xs text-[#52635b] capitalize">Status: {a.status}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInvestigatingId(isOpen ? null : a.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#eef6f1] border border-[#b9d7c5] text-[#1b4d3a] hover:bg-[#dfeee5] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {isOpen ? 'Hide Diagnosis' : 'Diagnose & Plan'}
                    </button>
                    {roleMode === 'manage' && (
                      <select
                        value={a.status}
                        onChange={(e) => void updateAnomalyStatus(a.id, e.target.value as typeof a.status)}
                        className="px-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                      >
                        <option value="open">Open</option>
                        <option value="investigating">Investigating</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="pt-3 border-t border-[#edf2ee] grid md:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <div className="font-bold text-[#10201a]">Likely Root Causes</div>
                      <ul className="list-disc pl-4 space-y-1 text-[#3b5146]">
                        {causes.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2.5">
                      <div className="font-bold text-[#10201a] flex items-center gap-1.5">
                        <ClipboardCheck className="w-3.5 h-3.5 text-[#1b4d3a]" />
                        Inspection Checklist
                      </div>
                      <ul className="space-y-1 text-[#3b5146]">
                        {checklist.map((item, idx) => (
                          <li key={idx} className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#1b4d3a] shrink-0" />
                            {item}
                          </li>
                        ))}
                      </ul>
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={Boolean(createdTaskFor[a.id])}
                          onClick={() => {
                            void (async () => {
                              await addTask({
                                title: `Investigate ${a.resource} spike (+${a.deviationPct}%) at ${b?.shortName || a.buildingId.toUpperCase()}`,
                                buildingId: a.buildingId,
                                departmentCode: 'ENV',
                                priority: a.severity === 'high' ? 'high' : 'medium',
                                status: 'planned',
                                ownerName: 'Estate Audit Lead',
                                estimatedSavings: estSavings,
                                dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
                              });
                              if (roleMode === 'manage' && a.status === 'open') {
                                await updateAnomalyStatus(a.id, 'investigating');
                              }
                              setCreatedTaskFor((prev) => ({ ...prev, [a.id]: true }));
                              showToast(`Created investigation task for ${b?.code || a.buildingId.toUpperCase()}`);
                            })();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] font-semibold hover:bg-[#143b2c] disabled:opacity-60 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {createdTaskFor[a.id] ? 'Task Added to Queue ✓' : 'Create Auto-Task'}
                        </button>
                        <span className="text-[11px] text-[#52635b]">Est. recovery: {estSavings}</span>
                      </div>
                    </div>
                  </div>
                )}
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
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Conservation Tasks</h1>
          <p className="text-sm text-[#52635b]">Action items across departments and campus blocks</p>
        </div>
        {roleMode === 'manage' && (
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
                ownerName: 'Campus Admin',
                estimatedSavings: taskSavings.trim() || 'TBD',
                dueDate: '2027-02-15',
              });
              setTaskTitle('');
              setTaskSavings('');
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-4 gap-3"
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
        )}
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Task</th>
                <th className="py-3 px-4">Block · Dept</th>
                <th className="py-3 px-4">Est. Savings</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-semibold text-[#10201a]">{t.title}</td>
                  <td className="py-3 px-4 text-[#52635b]">{t.buildingId.toUpperCase()} · {t.departmentCode}</td>
                  <td className="py-3 px-4 font-mono-tabular text-[#1b4d3a]">{t.estimatedSavings}</td>
                  <td className="py-3 px-4">
                    {roleMode === 'manage' ? (
                      <select
                        value={t.status}
                        onChange={(e) => void updateTaskStatus(t.id, e.target.value as typeof t.status)}
                        className="px-2 py-1 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                      >
                        <option value="planned">Planned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    ) : (
                      <span className="capitalize text-[#10201a]">{t.status.replace('_', ' ')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (module === 'interventions') {
    const totalInr = interventions.reduce((s, i) => s + i.annualSavingInr, 0);
    const totalCo2 = interventions.reduce((s, i) => s + i.co2SavedKg, 0);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Impact Tracker (Interventions)</h1>
            <p className="text-sm text-[#52635b]">
              Annualized savings INR <span className="font-mono-tabular font-semibold text-[#10201a]">{totalInr.toLocaleString()}</span> ·{' '}
              <span className="font-mono-tabular font-semibold text-[#1b4d3a]">{totalCo2.toLocaleString()} kg CO2e/yr</span>
            </p>
          </div>
        </div>
        {roleMode === 'manage' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!intTitle.trim()) return;
              await addIntervention({
                title: intTitle.trim(),
                buildingId: intBuilding,
                category: 'energy',
                status: 'proposed',
                beforeMetric: 'Baseline',
                afterMetric: 'Target pending',
                annualSavingInr: Number(intSavingInr) || 0,
                co2SavedKg: Number(intCo2) || 0,
              });
              setIntTitle('');
              setIntSavingInr('');
              setIntCo2('');
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-5 gap-3"
          >
            <input type="text" required value={intTitle} onChange={(e) => setIntTitle(e.target.value)} placeholder="Intervention title" className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg" />
            <select value={intBuilding} onChange={(e) => setIntBuilding(e.target.value)} className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg">
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
            </select>
            <input type="number" value={intSavingInr} onChange={(e) => setIntSavingInr(e.target.value)} placeholder="INR / yr" className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">Log Upgrade</button>
          </form>
        )}
        <div className="grid md:grid-cols-2 gap-4">
          {interventions.map((i) => (
            <div key={i.id} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-2">
              <div className="text-xs text-[#52635b] capitalize">{i.category} · {i.buildingId.toUpperCase()} · {i.status}</div>
              <h2 className="text-sm font-bold text-[#10201a]">{i.title}</h2>
              <div className="text-xs text-[#52635b]">{i.beforeMetric} → <strong className="text-[#10201a]">{i.afterMetric}</strong></div>
              <div className="pt-2 border-t border-[#edf2ee] flex justify-between text-xs font-mono-tabular">
                <span className="text-[#d99b26] font-semibold">₹{i.annualSavingInr.toLocaleString()} / yr</span>
                <span className="text-[#1b4d3a] font-semibold">{i.co2SavedKg.toLocaleString()} kg CO2e / yr</span>
              </div>
            </div>
          ))}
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
    const monthlyWasteKg = Math.round(
      latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0)
    );
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Audit Reports</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Download plain-language PDF, printable HTML, Excel, CSV, and accreditation-ready NAAC Criterion 7 reports.
          </p>
        </div>

        {/* NAAC Criterion 7 / Green Audit Pack */}
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b4d3a]">
                <FileCheck2 className="w-4 h-4" /> NAAC Criterion 7 · Green Campus Submission Pack
              </div>
              <h2 className="text-base font-bold text-[#10201a]">
                Green Campus, Energy &amp; Water Audit Pack (PDF)
              </h2>
              <p className="text-xs text-[#52635b] leading-relaxed">
                Includes building-wise BEE EPI intensity, CPHEEO water LPCD compliance check, CPCB SWM Bulk Waste Generator assessment, clickable government portal links, and formal Principal &amp; Coordinator sign-off blocks.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportNaacGreenAuditPdf({
                  buildings,
                  logs,
                  tasks,
                  interventions,
                  settings,
                  assumptions: auditAssumptions,
                  coordinatorName: naacCoordinator,
                  principalName: naacPrincipal,
                })
              }
              className="px-4 py-2.5 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer whitespace-nowrap"
            >
              Download NAAC Pack (PDF)
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#edf2ee]">
            <div>
              <label htmlFor="naac-coord" className="block font-semibold text-[#52635b] mb-1">
                Audit Coordinator Sign-Off Name
              </label>
              <input
                id="naac-coord"
                type="text"
                value={naacCoordinator}
                onChange={(e) => setNaacCoordinator(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="naac-principal" className="block font-semibold text-[#52635b] mb-1">
                Principal / Head of Institution Name
              </label>
              <input
                id="naac-principal"
                type="text"
                value={naacPrincipal}
                onChange={(e) => setNaacPrincipal(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
          </div>
        </section>

        <SimpleReportPanel />
        <CompostEnergyGuide
          monthlyCampusWasteKg={monthlyWasteKg}
          assumptions={auditAssumptions}
          onUpdateAssumptions={updateAuditAssumptions}
        />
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
              <label className="block text-xs font-semibold text-[#52635b] mb-1">
                CO₂ Factor (kg/kWh){' '}
                <a
                  href={GOV_REFERENCE_MAP.cea.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-[#1b4d3a] font-normal"
                >
                  CEA v21.0
                </a>
              </label>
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

  // Guidebook / Knowledge Base
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#10201a]">Earthlytics Knowledge Base &amp; Official Sources</h1>
        <p className="text-sm text-[#52635b] mt-1">
          Verified Indian government databases, standards, and formulas behind every calculation in Earthlytics.
        </p>
      </div>

      {/* Official Government Reference Registry */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#edf2ee]">
          <h2 className="font-bold text-base text-[#10201a]">Official Government Websites &amp; Baselines</h2>
          <p className="text-xs text-[#52635b] mt-0.5">
            Click any agency link to open the official government portal directly in a new tab.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Agency &amp; Ministry</th>
                <th className="py-3 px-4">Reference / Rule</th>
                <th className="py-3 px-4">Key Factor / Norm</th>
                <th className="py-3 px-4 text-right">Official Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {GOV_REFERENCE_SOURCES.map((src) => (
                <tr key={src.id} className="hover:bg-[#f6f8f5]/60">
                  <td className="py-3 px-4 align-top">
                    <div className="font-bold text-[#10201a]">{src.shortName}</div>
                    <div className="text-[11px] text-[#52635b] mt-0.5">{src.ministry}</div>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="font-medium text-[#10201a]">{src.title}</div>
                    <div className="text-[11px] text-[#52635b] mt-0.5">{src.usedFor}</div>
                  </td>
                  <td className="py-3 px-4 align-top font-mono-tabular font-semibold text-[#1b4d3a] whitespace-nowrap">
                    {src.keyBenchmark}
                  </td>
                  <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a]"
                    >
                      Visit Site <ExternalLink className="w-3 h-3 text-[#1b4d3a]" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plain-English Calculation Formulas */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4 text-sm text-[#10201a] leading-relaxed">
        <section>
          <h2 className="font-bold text-base mb-2">1. Formulas Used in Calculations</h2>
          <div className="space-y-2 text-xs text-[#52635b]">
            <p>
              <strong className="text-[#10201a]">Grid Carbon Emissions (CEA v21.0):</strong>{' '}
              <span className="font-mono-tabular text-[#10201a]">Electricity (kWh) × 0.710 kg CO₂/kWh</span> (FY 2024–25 weighted average incl. renewables).
            </p>
            <p>
              <strong className="text-[#10201a]">Energy Performance Index (BEE):</strong>{' '}
              <span className="font-mono-tabular text-[#10201a]">Electricity (kWh) ÷ Floor Area (m²)</span> — annualized as kWh/m²/year for fair comparison.
            </p>
            <p>
              <strong className="text-[#10201a]">Daily Water Benchmark (CPHEEO / IS 1172):</strong>{' '}
              <span className="font-mono-tabular text-[#10201a]">(Monthly Water kL × 1,000) ÷ (Occupants × 30 days)</span> compared against 135 LPCD (hostel) or 45 LPCD (day college).
            </p>
            <p>
              <strong className="text-[#10201a]">Solid Waste Compliance (CPCB SWM Rules 2026):</strong>{' '}
              Tracks 4-stream segregation (wet, dry, sanitary, special care) and Bulk Waste Generator thresholds (≥ 100 kg/day, ≥ 20,000 m², or ≥ 40,000 L/day water).
            </p>
            <p>
              <strong className="text-[#10201a]">Bio &amp; Vermi-Compost Energy Equivalent (Illustrative):</strong>{' '}
              Combines avoided diesel haulage (0.08 kWh/kg), avoided synthetic fertilizer manufacturing energy (1.15 kWh/kg, calibrated conservatively against Indian urea LCA of 9–14 kWh-eq/kg), reduced water-pump runtime (0.12 kWh/kg), and optional biogas (0.18 kWh/kg).
            </p>
          </div>
        </section>

        <section className="pt-3 border-t border-[#edf2ee]">
          <h2 className="font-bold text-base mb-1">2. Campus Scope &amp; Data Labels</h2>
          <p className="text-xs text-[#52635b] leading-relaxed">
            Earthlytics tracks Acharya Bangalore B-School (ABBS), Andrahalli Main Road, Off Magadi Road, Bengaluru. Ten campus and residential buildings (ADM, ARY, CHN, CPL, LIB, BMR, CAF, RAT, SPT, HST) include 6 months of illustrative baseline demo readings. The Hostel Zone (HST) is marked as a near-campus residential reference. The 3 green-lawn kiosks (ENK, WTK, WSK) are clearly labeled as proposed concept stations — not verified installed campus hardware.
          </p>
        </section>

        <section className="pt-3 border-t border-[#edf2ee]">
          <h2 className="font-bold text-base mb-1">3. Role-Based Access Modes</h2>
          <p className="text-xs text-[#52635b] leading-relaxed">
            <strong>Manage Mode (Admin):</strong> Inline building edits, manual audit logging, CSV/Excel bulk imports, task updates, and anomaly triage. Cloud writes require Google Sign-In with an allowlisted UID in Firestore <span className="font-mono-tabular">/admins</span>.
            <br />
            <strong>Monitor Mode (Faculty / Viewer):</strong> Read-only access to live charts, verified indicators, normalized metrics, and PDF/Excel report downloads.
            <br />
            <strong>Explore Mode (Student / Guest):</strong> Playable 16-bit campus map, guide NPCs, scavenger orbs, Eco Quiz, Avatar customizer, Pledge Wall, and EcoMind AI Q&amp;A.
          </p>
        </section>
      </div>
    </div>
  );
}
