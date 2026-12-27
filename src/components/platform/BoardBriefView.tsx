import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardPlus,
  Download,
  IndianRupee,
  Leaf,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { exportAuditPdf, exportNaacGreenAuditPdf } from '../../lib/exports';
import type { AnomalyAlert, DepartmentCode, ResourceType } from '../../types/earthlytics';

interface OptimizationLever {
  id: string;
  name: string;
  category: 'Energy' | 'Water' | 'Waste' | 'Controls';
  costInr: number;
  annualSavingInr: number;
  co2SavedTonnes: number;
  paybackMonths: number;
  impactNote: string;
}

const DEFAULT_LEVERS: OptimizationLever[] = [
  {
    id: 'led-hvac',
    name: 'LED Retrofits & 24°C HVAC Controls',
    category: 'Energy',
    costInr: 450_000,
    annualSavingInr: 265_000,
    co2SavedTonnes: 22.4,
    paybackMonths: 20,
    impactNote: 'Immediate reduction across classrooms, labs, and administrative blocks.',
  },
  {
    id: 'smart-meters',
    name: 'IoT Sub-Meters & Spike Alerts',
    category: 'Controls',
    costInr: 320_000,
    annualSavingInr: 168_000,
    co2SavedTonnes: 13.8,
    paybackMonths: 23,
    impactNote: 'Catches after-hours AC loads and overnight water leaks within 30 minutes.',
  },
  {
    id: 'sensor-rwh',
    name: 'Low-Flow Aerators & Rainwater Recharge',
    category: 'Water',
    costInr: 580_000,
    annualSavingInr: 210_000,
    co2SavedTonnes: 6.2,
    paybackMonths: 33,
    impactNote: 'Cuts municipal BWSSB demand and lowers sump pumping energy.',
  },
  {
    id: 'compost-4bin',
    name: 'On-Site Bio-Composting & 4-Bin Station',
    category: 'Waste',
    costInr: 650_000,
    annualSavingInr: 185_000,
    co2SavedTonnes: 15.6,
    paybackMonths: 42,
    impactNote: 'Diverts cafeteria wet waste from landfills and yields campus garden compost.',
  },
  {
    id: 'rooftop-solar-30',
    name: 'Phase-1 Rooftop Solar PV (30 kWp)',
    category: 'Energy',
    costInr: 1_550_000,
    annualSavingInr: 420_000,
    co2SavedTonnes: 34.5,
    paybackMonths: 44,
    impactNote: 'Offsets daytime computer-lab and auditorium BESCOM peak demand.',
  },
  {
    id: 'rooftop-solar-50',
    name: 'Phase-2 Rooftop Solar PV (50 kWp)',
    category: 'Energy',
    costInr: 2_450_000,
    annualSavingInr: 690_000,
    co2SavedTonnes: 57.5,
    paybackMonths: 43,
    impactNote: 'Expands clean generation for Chanakya & Aryabhata rooftop arrays.',
  },
  {
    id: 'stp-reuse',
    name: 'Greywater / STP Irrigation Loop',
    category: 'Water',
    costInr: 1_400_000,
    annualSavingInr: 295_000,
    co2SavedTonnes: 8.4,
    paybackMonths: 57,
    impactNote: 'Reclaims treated water for landscape irrigation and outdoor flushing.',
  },
  {
    id: 'vfd-chillers',
    name: 'VFD Upgrades & Cool-Roof Coating',
    category: 'Energy',
    costInr: 1_800_000,
    annualSavingInr: 365_000,
    co2SavedTonnes: 29.2,
    paybackMonths: 59,
    impactNote: 'Lowers Bengaluru summer cooling peaks during March–May exam weeks.',
  },
];

function getPlaybook(resource: ResourceType, deviationPct: number) {
  if (resource === 'electricity') {
    return {
      likelyCause:
        deviationPct >= 25
          ? 'Possible after-hours HVAC/UPS load, lab server cooling fault, or unscheduled auditorium event.'
          : 'Higher afternoon cooling demand or extended lab operating hours.',
      checklist: [
        'Inspect AC thermostat setpoints (target 24°C) and auto-off timers',
        'Verify evening sweep shutdown for projectors, fans, and lab workstations',
        'Compare peak-hour load against BESCOM bill slab before issuing notice',
      ],
      dept: 'FAC' as DepartmentCode,
      savingsLabel: `~${Math.max(5, Math.round(deviationPct * 0.45))}% block kWh / mo`,
    };
  }
  if (resource === 'water') {
    return {
      likelyCause:
        deviationPct >= 25
          ? 'Likely concealed pipe leak, stuck flush valve, or rooftop tank overflow float failure.'
          : 'Elevated occupancy usage or daytime garden irrigation losses.',
      checklist: [
        'Check overnight baseline meter reading between 1 AM and 4 AM',
        'Inspect washroom cisterns, overhead tank float valves, and RO reject line',
        'Shift landscaping irrigation to early morning (6–7 AM)',
      ],
      dept: 'FAC' as DepartmentCode,
      savingsLabel: `~${Math.max(8, Math.round(deviationPct * 0.5))}% block kL / mo`,
    };
  }
  return {
    likelyCause: 'High single-use packaging or mixed wet/dry waste contamination during peak events.',
    checklist: [
      'Audit 4-bin segregation signage at building exit and cafeteria zone',
      'Separate wet organic waste for composting before pickup weighing',
      'Coordinate reusable bottle/cup reminder with student eco-club',
    ],
    dept: 'ENV' as DepartmentCode,
    savingsLabel: `~${Math.max(10, Math.round(deviationPct * 0.4))}% landfill kg / mo`,
  };
}

function formatLakhs(inr: number): string {
  if (inr >= 10_000_000) return `₹${(inr / 10_000_000).toFixed(2)} Cr`;
  return `₹${(inr / 100_000).toFixed(1)} L`;
}

export function BoardBriefView() {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    interventions,
    settings,
    changeRecords,
    fieldReadings,
    scope3Mobility,
    ewasteManifests,
    auditAssumptions,
    setActiveModule,
    addTask,
    showToast,
  } = useEarthlytics();

  const [budgetLakhs, setBudgetLakhs] = useState(25);
  const [draftedIds, setDraftedIds] = useState<string[]>([]);
  const [priorityMode, setPriorityMode] = useState<'payback' | 'carbon'>('payback');

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const summary = useMemo(() => {
    const monthLogs = logs.filter((l) => l.month === latestMonth);
    const totalE = monthLogs
      .filter((l) => l.resource === 'electricity')
      .reduce((s, l) => s + l.value, 0);
    const totalW = monthLogs
      .filter((l) => l.resource === 'water')
      .reduce((s, l) => s + l.value, 0);
    const totalS = monthLogs
      .filter((l) => l.resource === 'waste')
      .reduce((s, l) => s + l.value, 0);

    const monthlyCost =
      totalE * settings.electricityTariffInr + totalW * settings.waterTariffInr;
    const annualCost = monthlyCost * 12;
    const annualCo2Tonnes = (totalE * settings.gridEmissionFactorKgPerKwh * 12) / 1000;

    const conceptIds = new Set(buildings.filter((b) => b.isConcept).map((b) => b.id));
    const refIds = new Set(buildings.filter((b) => b.isNearCampusRef).map((b) => b.id));

    const verifiedCount = monthLogs.filter(
      (l) => l.verified && !conceptIds.has(l.buildingId) && !refIds.has(l.buildingId)
    ).length;
    const refCount = monthLogs.filter((l) => refIds.has(l.buildingId)).length;
    const conceptCount = monthLogs.filter((l) => conceptIds.has(l.buildingId)).length;
    const unverifiedCount = Math.max(
      0,
      monthLogs.length - verifiedCount - refCount - conceptCount
    );
    const totalCount = Math.max(1, monthLogs.length);

    return {
      totalE: Math.round(totalE),
      totalW: Math.round(totalW),
      totalS: Math.round(totalS),
      monthlyCost: Math.round(monthlyCost),
      annualCost: Math.round(annualCost),
      annualCo2Tonnes: Number(annualCo2Tonnes.toFixed(1)),
      verifiedCount,
      refCount,
      conceptCount,
      unverifiedCount,
      verifiedPct: Math.round((verifiedCount / totalCount) * 100),
      pendingFieldCount: fieldReadings.filter((r) => r.approvalStatus === 'pending').length,
      openTasksCount: tasks.filter((t) => t.status !== 'completed').length,
    };
  }, [buildings, fieldReadings, latestMonth, logs, settings, tasks]);

  const openAnomalies = useMemo(
    () =>
      [...anomalies]
        .filter((a) => a.status !== 'resolved')
        .sort((a, b) => b.deviationPct - a.deviationPct)
        .slice(0, 3),
    [anomalies]
  );

  const optimizer = useMemo(() => {
    const budgetInr = budgetLakhs * 100_000;
    const sorted = [...DEFAULT_LEVERS].sort((a, b) =>
      priorityMode === 'payback'
        ? a.paybackMonths - b.paybackMonths
        : b.co2SavedTonnes / b.costInr - a.co2SavedTonnes / a.costInr
    );

    let spent = 0;
    const selected: OptimizationLever[] = [];
    const deferred: OptimizationLever[] = [];

    for (const lever of sorted) {
      if (spent + lever.costInr <= budgetInr) {
        selected.push(lever);
        spent += lever.costInr;
      } else {
        deferred.push(lever);
      }
    }

    const totalAnnualSavingInr = selected.reduce((s, l) => s + l.annualSavingInr, 0);
    const totalCo2Tonnes = selected.reduce((s, l) => s + l.co2SavedTonnes, 0);
    const blendedPaybackMonths =
      totalAnnualSavingInr > 0 ? Math.round((spent / totalAnnualSavingInr) * 12) : 0;
    const offsetPct =
      summary.annualCo2Tonnes > 0
        ? Math.min(100, Math.round((totalCo2Tonnes / summary.annualCo2Tonnes) * 100))
        : 0;

    return {
      budgetInr,
      spent,
      remaining: Math.max(0, budgetInr - spent),
      selected,
      deferred,
      totalAnnualSavingInr,
      totalCo2Tonnes: Number(totalCo2Tonnes.toFixed(1)),
      blendedPaybackMonths,
      offsetPct,
    };
  }, [budgetLakhs, priorityMode, summary.annualCo2Tonnes]);

  const handleDraftTask = async (anomaly: AnomalyAlert) => {
    const building = buildings.find((b) => b.id === anomaly.buildingId);
    const playbook = getPlaybook(anomaly.resource, anomaly.deviationPct);
    const due = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

    await addTask({
      title: `Investigate ${building?.shortName || anomaly.buildingId.toUpperCase()} ${anomaly.resource} spike (+${anomaly.deviationPct}%)`,
      buildingId: anomaly.buildingId,
      departmentCode: playbook.dept,
      priority: anomaly.severity === 'high' ? 'high' : 'medium',
      status: 'planned',
      ownerName: 'Facilities & Eco-Audit Team',
      estimatedSavings: playbook.savingsLabel,
      dueDate: due,
    });
    setDraftedIds((prev) => [...prev, anomaly.id]);
    showToast('Drafted conservation task from anomaly playbook');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#d9e2dc] pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <span>Executive Board Brief</span>
            <span aria-hidden="true">·</span>
            <span>Period {latestMonth}</span>
            <span aria-hidden="true">·</span>
            <span>{settings.academicYear}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a] tracking-tight">
            {settings.campusName}
          </h1>
          <p className="text-sm text-[#52635b] mt-1">
            {auditAssumptions.occupancyBasisNote} · {auditAssumptions.weatherNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" /> Print Brief
          </button>
          <button
            type="button"
            onClick={() => {
              void exportNaacGreenAuditPdf({
                buildings,
                logs,
                tasks,
                interventions,
                settings,
                assumptions: auditAssumptions,
                scope3Mobility,
                ewasteManifests,
                fieldReadings,
                changeRecords,
              }).then(() => showToast('Downloaded NAAC Criterion 7 PDF Binder'));
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#1b4d3a]/40 text-[#1b4d3a] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> NAAC PDF Binder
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export Audit PDF
          </button>
        </div>
      </div>

      {/* Executive KPI Band */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <IndianRupee className="w-3.5 h-3.5 text-[#1b4d3a]" />
            Annual Utility Spend (Est.)
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1.5">
            {formatLakhs(summary.annualCost)}
          </div>
          <div className="text-xs text-[#52635b] mt-1 font-mono-tabular">
            ₹{summary.monthlyCost.toLocaleString()} / month
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Leaf className="w-3.5 h-3.5 text-[#1b4d3a]" />
            Scope 2 Carbon Footprint
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1.5">
            {summary.annualCo2Tonnes} <span className="text-sm font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-xs text-[#52635b] mt-1 font-mono-tabular">
            {settings.gridEmissionFactorKgPerKwh} kg CO₂ / kWh grid factor
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1b4d3a]" />
            Verified Data Confidence
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1.5">
            {summary.verifiedPct}%
          </div>
          <div className="text-xs text-[#52635b] mt-1">
            {summary.verifiedCount} verified · {summary.pendingFieldCount} pending review
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Sun className="w-3.5 h-3.5 text-[#d99b26]" />
            Projected Budget Cut
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1.5">
            -{optimizer.offsetPct}% <span className="text-sm font-medium text-[#52635b]">CO₂e</span>
          </div>
          <div className="text-xs text-[#1b4d3a] mt-1 font-mono-tabular font-semibold">
            {formatLakhs(optimizer.totalAnnualSavingInr)} saved / yr at {formatLakhs(optimizer.budgetInr)}
          </div>
        </div>
      </div>

      {/* Data Provenance Strip */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">Data Provenance & Audit Confidence</h2>
            <p className="text-xs text-[#52635b] mt-0.5">
              Every figure in period {latestMonth} is classified so leadership and NAAC reviewers can distinguish measured records from estimates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('review_inbox')}
            className="text-xs font-semibold text-[#1b4d3a] hover:underline inline-flex items-center gap-1 cursor-pointer print:hidden"
          >
            Open Review Inbox <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#edf2ee]">
          <div
            className="bg-[#1b4d3a] transition-all"
            style={{
              width: `${(summary.verifiedCount / Math.max(1, summary.verifiedCount + summary.refCount + summary.conceptCount + summary.unverifiedCount)) * 100}%`,
            }}
            title={`Verified campus records: ${summary.verifiedCount}`}
          />
          <div
            className="bg-[#145b68] transition-all"
            style={{
              width: `${(summary.refCount / Math.max(1, summary.verifiedCount + summary.refCount + summary.conceptCount + summary.unverifiedCount)) * 100}%`,
            }}
            title={`Near-campus reference (HST): ${summary.refCount}`}
          />
          <div
            className="bg-[#d99b26] transition-all"
            style={{
              width: `${(summary.conceptCount / Math.max(1, summary.verifiedCount + summary.refCount + summary.conceptCount + summary.unverifiedCount)) * 100}%`,
            }}
            title={`Concept stations (ENK/WTK/WSK): ${summary.conceptCount}`}
          />
          <div
            className="bg-[#9db0a5] transition-all"
            style={{
              width: `${(summary.unverifiedCount / Math.max(1, summary.verifiedCount + summary.refCount + summary.conceptCount + summary.unverifiedCount)) * 100}%`,
            }}
            title={`Unverified / draft entries: ${summary.unverifiedCount}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#52635b]">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1b4d3a]" />
            Verified campus logs: <strong className="text-[#10201a] font-mono-tabular">{summary.verifiedCount}</strong>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#145b68]" />
            Near-campus ref (HST): <strong className="text-[#10201a] font-mono-tabular">{summary.refCount}</strong>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#d99b26]" />
            Concept estimates (ENK/WTK/WSK): <strong className="text-[#10201a] font-mono-tabular">{summary.conceptCount}</strong>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#9db0a5]" />
            Draft / unverified: <strong className="text-[#10201a] font-mono-tabular">{summary.unverifiedCount}</strong>
          </span>
        </div>
      </div>

      {/* Main Split: Budget Optimizer + Anomaly Playbooks */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Interactive What-If Budget Optimizer */}
        <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#10201a] flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#1b4d3a]" />
                What-If Capital Budget Optimizer
              </h2>
              <p className="text-xs text-[#52635b] mt-1">
                Slide your available budget to automatically rank the strongest mix of energy, water, and waste upgrades.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#f6f8f5] rounded-lg border border-[#d9e2dc] print:hidden">
              <button
                type="button"
                onClick={() => setPriorityMode('payback')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  priorityMode === 'payback'
                    ? 'bg-[#1b4d3a] text-[#facc15]'
                    : 'text-[#52635b] hover:text-[#10201a]'
                }`}
              >
                Fastest Payback
              </button>
              <button
                type="button"
                onClick={() => setPriorityMode('carbon')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  priorityMode === 'carbon'
                    ? 'bg-[#1b4d3a] text-[#facc15]'
                    : 'text-[#52635b] hover:text-[#10201a]'
                }`}
              >
                Max CO₂ Cut
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#f6f8f5] border border-[#d9e2dc] space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="capex-budget-slider" className="text-xs font-semibold text-[#10201a]">
                Total Capital Budget
              </label>
              <span className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                {formatLakhs(budgetLakhs * 100_000)}
              </span>
            </div>
            <input
              id="capex-budget-slider"
              type="range"
              min={5}
              max={100}
              step={5}
              value={budgetLakhs}
              onChange={(e) => setBudgetLakhs(Number(e.target.value))}
              className="w-full accent-[#1b4d3a] cursor-pointer print:hidden"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52635b] font-mono-tabular">
              <span>Allocated: {formatLakhs(optimizer.spent)}</span>
              <span>Unspent: {formatLakhs(optimizer.remaining)}</span>
              <span>Est. Payback: {optimizer.blendedPaybackMonths || '—'} mo</span>
              <span className="text-[#1b4d3a] font-semibold">
                {optimizer.totalCo2Tonnes} tCO₂e/yr cut
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#52635b]">
              Recommended Funded Projects ({optimizer.selected.length} of {DEFAULT_LEVERS.length})
            </div>
            {optimizer.selected.map((lever) => (
              <div
                key={lever.id}
                className="flex flex-wrap items-start justify-between gap-3 p-3.5 rounded-lg border border-[#d9e2dc] bg-white"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#10201a]">
                    <CheckCircle2 className="w-4 h-4 text-[#1b4d3a] shrink-0" />
                    <span className="truncate">{lever.name}</span>
                  </div>
                  <div className="text-xs text-[#52635b] mt-0.5 pl-6">
                    {lever.category} · {lever.impactNote}
                  </div>
                </div>
                <div className="text-right font-mono-tabular text-xs shrink-0 pl-6 sm:pl-0">
                  <div className="font-bold text-[#10201a]">{formatLakhs(lever.costInr)}</div>
                  <div className="text-[#1b4d3a]">
                    +{formatLakhs(lever.annualSavingInr)}/yr · {lever.paybackMonths} mo
                  </div>
                </div>
              </div>
            ))}
            {optimizer.selected.length === 0 && (
              <p className="text-xs text-[#52635b] py-4 text-center">
                Increase the budget slider to unlock recommended retrofit projects.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#edf2ee] print:hidden">
            <span className="text-xs text-[#52635b]">
              Illustrative Indian institutional unit costs (BESCOM / MNRE benchmark ranges).
            </span>
            <button
              type="button"
              onClick={() => setActiveModule('capex_planner')}
              className="text-xs font-semibold text-[#1b4d3a] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Open Full CapEx Planner <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Anomaly Root-Cause Action Playbooks */}
        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#10201a] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#a63d32]" />
              Priority Root-Cause Playbooks
            </h2>
            <p className="text-xs text-[#52635b] mt-1">
              Actionable checklists auto-matched to your top open campus spikes.
            </p>
          </div>

          <div className="space-y-3">
            {openAnomalies.map((anomaly) => {
              const building = buildings.find((b) => b.id === anomaly.buildingId);
              const playbook = getPlaybook(anomaly.resource, anomaly.deviationPct);
              const alreadyDrafted = draftedIds.includes(anomaly.id);

              return (
                <div
                  key={anomaly.id}
                  className="p-4 rounded-xl bg-[#f6f8f5] border border-[#d9e2dc] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-[#a63d32] font-bold">
                        {building?.code || anomaly.buildingId.toUpperCase()} · {anomaly.resource.toUpperCase()} (+{anomaly.deviationPct}%)
                      </div>
                      <div className="text-sm font-semibold text-[#10201a] mt-0.5">
                        {building?.shortName || anomaly.buildingId}
                      </div>
                    </div>
                    <span className="text-xs font-mono-tabular text-[#52635b] capitalize">
                      {anomaly.severity}
                    </span>
                  </div>

                  <p className="text-xs text-[#3b5146] leading-relaxed">
                    <strong>Likely cause:</strong> {playbook.likelyCause}
                  </p>

                  <ul className="space-y-1 text-xs text-[#52635b] list-disc pl-4">
                    {playbook.checklist.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>

                  <div className="pt-1 flex items-center justify-between gap-2 print:hidden">
                    <span className="text-[11px] font-mono-tabular text-[#1b4d3a]">
                      Est. {playbook.savingsLabel}
                    </span>
                    <button
                      type="button"
                      disabled={alreadyDrafted}
                      onClick={() => void handleDraftTask(anomaly)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                        alreadyDrafted
                          ? 'bg-[#d9e2dc] text-[#52635b] cursor-default'
                          : 'bg-[#10201a] text-[#facc15] hover:bg-[#1b4d3a]'
                      }`}
                    >
                      <ClipboardPlus className="w-3.5 h-3.5" />
                      {alreadyDrafted ? 'Task Drafted' : 'Draft Task'}
                    </button>
                  </div>
                </div>
              );
            })}

            {openAnomalies.length === 0 && (
              <div className="p-8 text-center rounded-xl bg-[#f6f8f5] border border-[#d9e2dc]">
                <Sparkles className="w-6 h-6 text-[#1b4d3a] mx-auto mb-2" />
                <div className="text-sm font-semibold text-[#10201a]">All buildings within baseline</div>
                <p className="text-xs text-[#52635b] mt-1">
                  No open resource spikes currently require root-cause intervention.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
