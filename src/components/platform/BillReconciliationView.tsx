import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Download,
  FileScan,
  Scale,
  Trash2,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type { ResourceType } from '../../types/earthlytics';

interface SavedReconciliation {
  id: string;
  month: string;
  resource: 'electricity' | 'water';
  masterQty: number;
  subMeterSum: number;
  varianceQty: number;
  variancePct: number;
  billedAmountInr: number;
  powerFactor?: number;
  recordedKva?: number;
  contractKva?: number;
  findingsCount: number;
  savedAt: string;
}

interface DiagnosticFinding {
  id: string;
  severity: 'high' | 'medium' | 'ok';
  title: string;
  impactLabel: string;
  detail: string;
  taskTitle: string;
  estimatedSavings: string;
}

const STORAGE_KEY = 'earthlytics_bill_reconciliation_v1';

function loadSaved(): SavedReconciliation[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedReconciliation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function BillReconciliationView() {
  const {
    buildings,
    logs,
    settings,
    auditAssumptions,
    addTask,
    setActiveModule,
    showToast,
  } = useEarthlytics();

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort().reverse(), [logs]);
  const [selectedMonth, setSelectedMonth] = useState<string>(months[0] || '2026-12');
  const [resource, setResource] = useState<'electricity' | 'water'>('electricity');
  const [includeHostelRef, setIncludeHostelRef] = useState<boolean>(true);
  const [savedHistory, setSavedHistory] = useState<SavedReconciliation[]>(loadSaved);

  const scopeBuildings = useMemo(
    () =>
      buildings.filter((b) => {
        if (b.isConcept) return false;
        if (!includeHostelRef && b.isNearCampusRef) return false;
        return true;
      }),
    [buildings, includeHostelRef]
  );

  const scopeData = useMemo(() => {
    const rows = scopeBuildings.map((b) => {
      const log = logs.find(
        (l) => l.buildingId === b.id && l.month === selectedMonth && l.resource === resource
      );
      const fallback = resource === 'electricity' ? b.baselineElectricityKwh : b.baselineWaterKl;
      return {
        buildingId: b.id,
        code: b.code,
        name: b.shortName,
        value: log ? log.value : 0,
        hasLog: Boolean(log),
        verified: Boolean(log?.verified),
        fallback,
        isRef: Boolean(b.isNearCampusRef),
        areaSqm: b.floorAreaSqm,
      };
    });
    const subMeterSum = Math.round(rows.reduce((s, r) => s + r.value, 0));
    const missingBlocks = rows.filter((r) => !r.hasLog);
    const verifiedCount = rows.filter((r) => r.verified).length;
    return { rows, subMeterSum, missingBlocks, verifiedCount };
  }, [logs, resource, scopeBuildings, selectedMonth]);

  const unit = resource === 'electricity' ? 'kWh' : 'kL';
  const expectedTariff =
    resource === 'electricity'
      ? auditAssumptions.electricityTariffInr || settings.electricityTariffInr
      : auditAssumptions.waterTariffInr || settings.waterTariffInr;

  const [masterQty, setMasterQty] = useState<number>(() => Math.round(scopeData.subMeterSum * 1.052) || 12000);
  const [billedAmountInr, setBilledAmountInr] = useState<number>(() =>
    Math.round((scopeData.subMeterSum * 1.052 || 12000) * expectedTariff * 1.06)
  );
  const [contractKva, setContractKva] = useState<number>(auditAssumptions.contractDemandKva || 250);
  const [recordedKva, setRecordedKva] = useState<number>(Math.round((auditAssumptions.contractDemandKva || 250) * 0.88));
  const [powerFactor, setPowerFactor] = useState<number>(auditAssumptions.powerFactor || 0.91);
  const [offHourSharePct, setOffHourSharePct] = useState<number>(24);

  // Sync realistic starting values whenever month/resource/scope switches
  useEffect(() => {
    const seededQty = Math.max(100, Math.round(scopeData.subMeterSum * 1.052));
    setMasterQty(seededQty);
    setBilledAmountInr(Math.round(seededQty * expectedTariff * 1.06));
  }, [selectedMonth, resource, includeHostelRef, scopeData.subMeterSum, expectedTariff]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedHistory));
    } catch {
      // ignore quota errors
    }
  }, [savedHistory]);

  const analysis = useMemo(() => {
    const subMeterSum = scopeData.subMeterSum;
    const varianceQty = Math.round(masterQty - subMeterSum);
    const variancePct =
      masterQty > 0 ? Number(((varianceQty / masterQty) * 100).toFixed(1)) : 0;
    const absDriftPct = Math.abs(variancePct);
    const effectiveRate = masterQty > 0 ? billedAmountInr / masterQty : 0;
    const rateDeltaPct =
      expectedTariff > 0 ? Number((((effectiveRate - expectedTariff) / expectedTariff) * 100).toFixed(1)) : 0;

    const status: 'healthy' | 'warning' | 'critical' =
      absDriftPct <= 3 ? 'healthy' : absDriftPct <= 8 ? 'warning' : 'critical';

    const estimatedLeakCostInr = Math.max(0, Math.round(varianceQty * effectiveRate));
    const findings: DiagnosticFinding[] = [];

    if (varianceQty > 0 && absDriftPct > 3) {
      findings.push({
        id: 'drift-gap',
        severity: absDriftPct > 8 ? 'high' : 'medium',
        title: `Unmetered ${resource === 'electricity' ? 'Line / Common-Area Loss' : 'Distribution / Tank Leak'} (${variancePct}%)`,
        impactLabel: `~₹${estimatedLeakCostInr.toLocaleString()}/mo gap`,
        detail: `Master utility bill exceeds sub-meter sum by ${varianceQty.toLocaleString()} ${unit}. Common causes: unmetered pumps, corridor lights, chiller auxiliary panels, or underground pipe seepage.`,
        taskTitle: `Inspect unmetered ${resource} variance (${variancePct}%) for ${selectedMonth}`,
        estimatedSavings: `Up to ₹${Math.round(estimatedLeakCostInr * 0.6).toLocaleString()}/mo`,
      });
    } else if (varianceQty < 0 && absDriftPct > 3) {
      findings.push({
        id: 'negative-drift',
        severity: 'medium',
        title: `Sub-Meters Exceed Master Bill (${variancePct}%)`,
        impactLabel: `${Math.abs(varianceQty).toLocaleString()} ${unit} over-read`,
        detail: 'Check for double-counted sub-meters, estimated billing cycles from the utility, or solar net-metering exports reducing the master bill.',
        taskTitle: `Reconcile over-reported ${resource} sub-meters (${selectedMonth})`,
        estimatedSavings: 'Improved audit accuracy',
      });
    }

    if (scopeData.missingBlocks.length > 0) {
      const codes = scopeData.missingBlocks.map((b) => b.code).join(', ');
      findings.push({
        id: 'missing-meters',
        severity: scopeData.missingBlocks.length >= 3 ? 'high' : 'medium',
        title: `${scopeData.missingBlocks.length} Active Block${scopeData.missingBlocks.length === 1 ? '' : 's'} Missing Meter Logs`,
        impactLabel: codes,
        detail: `Blocks without a ${selectedMonth} ${resource} entry skew reconciliation variance downward because they contribute 0 ${unit} to the sub-meter total.`,
        taskTitle: `Log missing ${selectedMonth} ${resource} readings for ${codes}`,
        estimatedSavings: '100% reconciliation coverage',
      });
    }

    if (resource === 'electricity') {
      if (powerFactor < 0.9) {
        const penaltyEstimate = Math.round(billedAmountInr * (0.9 - powerFactor) * 0.8);
        findings.push({
          id: 'low-pf',
          severity: 'high',
          title: `Low Power Factor Penalty Risk (PF ${powerFactor.toFixed(2)})`,
          impactLabel: `Est. ₹${penaltyEstimate.toLocaleString()}/mo penalty`,
          detail: 'BESCOM charges penalties below 0.90 PF. Servicing or tuning the campus APFC capacitor bank toward 0.98–0.99 eliminates penalties.',
          taskTitle: `Service APFC capacitor bank to lift PF from ${powerFactor.toFixed(2)} to ≥0.97`,
          estimatedSavings: `~₹${penaltyEstimate.toLocaleString()}/mo`,
        });
      }

      if (recordedKva > contractKva) {
        const excessKva = recordedKva - contractKva;
        const penalty = Math.round(excessKva * 420);
        findings.push({
          id: 'excess-kva',
          severity: 'high',
          title: `Maximum Demand Exceeded Contract (+${excessKva} kVA)`,
          impactLabel: `Est. ₹${penalty.toLocaleString()}/mo surcharge`,
          detail: `Recorded ${recordedKva} kVA surpassed the ${contractKva} kVA sanctioned demand. Staggering lab ACs and pump starts shaves peak demand.`,
          taskTitle: `Stagger peak HVAC & pump schedules to stay under ${contractKva} kVA`,
          estimatedSavings: `~₹${penalty.toLocaleString()}/mo`,
        });
      } else if (contractKva > 0 && recordedKva / contractKva < 0.65) {
        const idleKva = Math.round(contractKva * 0.85 - recordedKva);
        const monthlyFixedWaste = Math.round(Math.max(0, idleKva) * 290);
        findings.push({
          id: 'underutilized-kva',
          severity: 'medium',
          title: `Over-Contracted Demand (${Math.round((recordedKva / contractKva) * 100)}% used)`,
          impactLabel: `~₹${monthlyFixedWaste.toLocaleString()}/mo fixed charge`,
          detail: `Peak recorded demand (${recordedKva} kVA) is well below ${contractKva} kVA. Consider requesting a lower contract demand slab before the next tariff cycle.`,
          taskTitle: `Evaluate reducing BESCOM contract demand from ${contractKva} kVA`,
          estimatedSavings: `~₹${monthlyFixedWaste.toLocaleString()}/mo`,
        });
      }

      if (offHourSharePct > 22) {
        const excessShare = offHourSharePct - 15;
        const phantomInr = Math.round((billedAmountInr * excessShare) / 100);
        findings.push({
          id: 'phantom-baseload',
          severity: 'medium',
          title: `Elevated Off-Hour / Weekend Baseload (${offHourSharePct}%)`,
          impactLabel: `~₹${phantomInr.toLocaleString()}/mo phantom draw`,
          detail: 'More than 22% of monthly electricity occurs outside active lecture hours. Audit UPS standby banks, corridor lighting timers, and server AC setpoints.',
          taskTitle: `Run weekend phantom-load sweep across academic wings`,
          estimatedSavings: `~₹${Math.round(phantomInr * 0.5).toLocaleString()}/mo`,
        });
      }
    }

    if (rateDeltaPct > 10) {
      findings.push({
        id: 'tariff-spike',
        severity: 'medium',
        title: `Effective Tariff Above Benchmark (+${rateDeltaPct}%)`,
        impactLabel: `₹${effectiveRate.toFixed(2)} vs ₹${expectedTariff.toFixed(2)}/${unit}`,
        detail: 'Check bill line items for FPPCA surcharges, late payment interest, or mismatched tariff category classification.',
        taskTitle: `Audit ${selectedMonth} ${resource} bill line items for slab/FPPCA overcharge`,
        estimatedSavings: `Up to ₹${Math.round(billedAmountInr * 0.05).toLocaleString()}/mo`,
      });
    }

    const chartData = [
      ...scopeData.rows
        .filter((r) => r.value > 0)
        .sort((a, b) => b.value - a.value)
        .map((r) => ({ name: r.code, SubMeter: r.value, UnmeteredGap: 0 })),
      ...(varianceQty > 0
        ? [{ name: 'GAP', SubMeter: 0, UnmeteredGap: varianceQty }]
        : []),
    ];

    return {
      subMeterSum,
      varianceQty,
      variancePct,
      effectiveRate,
      rateDeltaPct,
      status,
      estimatedLeakCostInr,
      findings,
      chartData,
    };
  }, [
    billedAmountInr,
    contractKva,
    expectedTariff,
    masterQty,
    offHourSharePct,
    powerFactor,
    recordedKva,
    resource,
    scopeData.missingBlocks,
    scopeData.rows,
    selectedMonth,
    unit,
  ]);

  const handleSaveSnapshot = () => {
    const rec: SavedReconciliation = {
      id: `rec-${Date.now()}`,
      month: selectedMonth,
      resource,
      masterQty,
      subMeterSum: analysis.subMeterSum,
      varianceQty: analysis.varianceQty,
      variancePct: analysis.variancePct,
      billedAmountInr,
      powerFactor: resource === 'electricity' ? powerFactor : undefined,
      recordedKva: resource === 'electricity' ? recordedKva : undefined,
      contractKva: resource === 'electricity' ? contractKva : undefined,
      findingsCount: analysis.findings.length,
      savedAt: new Date().toISOString(),
    };
    setSavedHistory((prev) => [rec, ...prev].slice(0, 24));
    showToast(`Saved ${selectedMonth} ${resource} reconciliation`);
  };

  const handleDraftTask = async (f: DiagnosticFinding) => {
    const topBuilding = [...scopeData.rows].sort((a, b) => b.value - a.value)[0];
    await addTask({
      title: f.taskTitle,
      buildingId: topBuilding?.buildingId || 'adm',
      departmentCode: 'FAC',
      priority: f.severity === 'high' ? 'high' : 'medium',
      status: 'planned',
      ownerName: 'Facilities Audit Team',
      estimatedSavings: f.estimatedSavings,
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    });
    showToast('Corrective audit task created');
  };

  const handleExportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Section', 'Item', 'Metric', 'Value', 'Note'].join(','),
      [esc('Summary'), esc(`${selectedMonth} ${resource}`), esc('Master Bill'), masterQty, esc(unit)].join(','),
      [esc('Summary'), esc(`${selectedMonth} ${resource}`), esc('Sub-Meter Sum'), analysis.subMeterSum, esc(unit)].join(','),
      [esc('Summary'), esc(`${selectedMonth} ${resource}`), esc('Variance %'), analysis.variancePct, esc(`${analysis.varianceQty} ${unit}`)].join(','),
      [esc('Summary'), esc(`${selectedMonth} ${resource}`), esc('Effective Rate'), analysis.effectiveRate.toFixed(2), esc(`INR/${unit}`)].join(','),
      ...scopeData.rows.map((r) =>
        [esc('Building'), esc(r.code), esc(r.name), r.value, esc(r.verified ? 'Verified' : r.hasLog ? 'Unverified' : 'Missing')].join(',')
      ),
      ...analysis.findings.map((f) =>
        [esc('Finding'), esc(f.severity.toUpperCase()), esc(f.title), esc(f.impactLabel), esc(f.detail)].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-reconciliation-${resource}-${selectedMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported reconciliation report CSV');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <Scale className="w-3.5 h-3.5 text-[#1b4d3a]" />
            <span>Utility Bill Audit &amp; Loss Detection</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">
            Bill vs. Sub-Meter Reconciliation
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Compare master BESCOM or BWSSB utility invoices against building sub-meters to pinpoint unmetered losses, PF penalties, and demand overcharges.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModule('bill_scanner')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold hover:border-[#1b4d3a] cursor-pointer"
          >
            <FileScan className="w-3.5 h-3.5 text-[#1b4d3a]" /> Scan Utility Bill
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold hover:border-[#1b4d3a] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold hover:bg-[#1b4d3a] cursor-pointer"
          >
            Save Reconciliation
          </button>
        </div>
      </div>

      {/* KPI Band */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Sub-Meter Sum ({selectedMonth})</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {analysis.subMeterSum.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">{unit}</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">
            {scopeData.rows.length - scopeData.missingBlocks.length}/{scopeData.rows.length} blocks logged · {scopeData.verifiedCount} verified
          </div>
        </div>

        <div
          className={`rounded-xl p-5 border ${
            analysis.status === 'healthy'
              ? 'bg-[#f1f7f3] border-[#1b4d3a]/30'
              : analysis.status === 'warning'
                ? 'bg-[#fef9e7] border-[#d99b26]/40'
                : 'bg-[#fdf2f0] border-[#a63d32]/40'
          }`}
        >
          <div className="text-xs text-[#52635b]">Reconciliation Variance</div>
          <div
            className={`font-mono-tabular text-2xl font-bold mt-1 ${
              analysis.status === 'healthy'
                ? 'text-[#1b4d3a]'
                : analysis.status === 'warning'
                  ? 'text-[#9a6b11]'
                  : 'text-[#a63d32]'
            }`}
          >
            {analysis.variancePct > 0 ? '+' : ''}
            {analysis.variancePct}%
          </div>
          <div className="text-[11px] font-mono-tabular text-[#3b5146] mt-1">
            {analysis.varianceQty >= 0 ? '+' : ''}
            {analysis.varianceQty.toLocaleString()} {unit} (~₹{analysis.estimatedLeakCostInr.toLocaleString()}/mo)
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Effective Billed Rate</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{analysis.effectiveRate.toFixed(2)} <span className="text-xs font-medium text-[#52635b]">/{unit}</span>
          </div>
          <div
            className={`text-[11px] font-mono-tabular mt-1 ${
              analysis.rateDeltaPct > 10 ? 'text-[#a63d32]' : 'text-[#52635b]'
            }`}
          >
            Ref ₹{expectedTariff.toFixed(2)}/{unit} ({analysis.rateDeltaPct >= 0 ? '+' : ''}
            {analysis.rateDeltaPct}%)
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Flagged Audit Findings</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {analysis.findings.length}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">
            {analysis.findings.filter((f) => f.severity === 'high').length} high priority · ready to task
          </div>
        </div>
      </section>

      {/* Controls + Chart */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#10201a]">Master Utility Invoice Inputs</h2>
            <div className="flex gap-1 bg-[#f6f8f5] p-0.5 rounded-lg border border-[#d9e2dc]">
              {(['electricity', 'water'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setResource(r)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                    resource === r ? 'bg-[#10201a] text-[#facc15]' : 'text-[#52635b]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="br-month" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Billing Month
              </label>
              <select
                id="br-month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#3b5146] pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeHostelRef}
                onChange={(e) => setIncludeHostelRef(e.target.checked)}
                className="accent-[#1b4d3a]"
              />
              Include Hostel Ref (HST)
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="br-qty" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Master Bill Consumption ({unit})
              </label>
              <input
                id="br-qty"
                type="number"
                min={0}
                value={masterQty}
                onChange={(e) => setMasterQty(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="br-inr" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Total Invoice Amount (₹)
              </label>
              <input
                id="br-inr"
                type="number"
                min={0}
                value={billedAmountInr}
                onChange={(e) => setBilledAmountInr(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
          </div>

          {resource === 'electricity' && (
            <div className="pt-3 border-t border-[#edf2ee] space-y-3">
              <div className="grid sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="br-contract" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                    Contract (kVA)
                  </label>
                  <input
                    id="br-contract"
                    type="number"
                    min={10}
                    value={contractKva}
                    onChange={(e) => setContractKva(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="br-recorded" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                    Max Rec. (kVA)
                  </label>
                  <input
                    id="br-recorded"
                    type="number"
                    min={0}
                    value={recordedKva}
                    onChange={(e) => setRecordedKva(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="br-pf" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                    Power Factor
                  </label>
                  <input
                    id="br-pf"
                    type="number"
                    min={0.5}
                    max={1}
                    step={0.01}
                    value={powerFactor}
                    onChange={(e) => setPowerFactor(Math.min(1, Math.max(0.5, Number(e.target.value) || 0.9)))}
                    className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#3b5146] font-medium">Off-Hour / Weekend Baseload Share</span>
                  <span className="font-mono-tabular font-bold text-[#10201a]">{offHourSharePct}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={50}
                  step={1}
                  value={offHourSharePct}
                  onChange={(e) => setOffHourSharePct(Number(e.target.value))}
                  className="w-full accent-[#1b4d3a] cursor-pointer"
                />
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">
              Sub-Meter Breakdown &amp; Unmetered Gap ({unit})
            </h2>
            <p className="text-xs text-[#52635b]">
              Individual building meter readings compared with the remaining unexplained master-bill gap.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analysis.chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown) => `${Number(val).toLocaleString()} ${unit}`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="SubMeter" name="Building Meter" fill="#1b4d3a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="UnmeteredGap" name="Unmetered Gap" fill="#a63d32" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-[#52635b]">
            Industry rule of thumb: campus sub-meter reconciliation variance under <strong>3%</strong> is normal transformer/line loss. Above <strong>8%</strong> warrants physical panel inspection or leak detection.
          </p>
        </section>
      </div>

      {/* Diagnostic Findings */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#10201a]">Automated Diagnostic Findings</h2>
          <span className="text-xs text-[#52635b]">One-click drafts corrective audit tasks</span>
        </div>

        {analysis.findings.length === 0 ? (
          <div className="p-5 rounded-xl bg-[#f1f7f3] border border-[#dce8e0] flex items-center gap-3 text-xs text-[#1b4d3a] font-medium">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            All checks healthy! Master utility invoice closely matches building sub-meters with no tariff or PF anomalies.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {analysis.findings.map((f) => (
              <div
                key={f.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  f.severity === 'high'
                    ? 'bg-[#fdf2f0] border-[#a63d32]/30'
                    : 'bg-[#fef9e7] border-[#d99b26]/35'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#10201a]">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          f.severity === 'high' ? 'text-[#a63d32]' : 'text-[#9a6b11]'
                        }`}
                      />
                      {f.title}
                    </div>
                  </div>
                  <div className="font-mono-tabular text-[11px] font-bold text-[#3b5146]">
                    {f.impactLabel}
                  </div>
                  <p className="text-xs text-[#52635b] leading-relaxed">{f.detail}</p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => void handleDraftTask(f)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10201a] text-[#facc15] text-[11px] font-bold hover:bg-[#1b4d3a] cursor-pointer"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" /> Draft Corrective Task
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Building Table + Saved History */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#10201a]">Sub-Meter Coverage ({selectedMonth})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2 pr-3 font-semibold">Block</th>
                  <th className="py-2 pr-3 font-semibold text-right">Reading ({unit})</th>
                  <th className="py-2 pr-3 font-semibold text-right">Share</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {scopeData.rows.map((r) => {
                  const share =
                    analysis.subMeterSum > 0
                      ? ((r.value / analysis.subMeterSum) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <tr key={r.buildingId}>
                      <td className="py-2 pr-3 font-semibold text-[#10201a]">
                        {r.code} · {r.name}
                        {r.isRef && (
                          <span className="text-[10px] text-[#7c8f85] ml-1.5">(Ref)</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono-tabular">
                        {r.value.toLocaleString()}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono-tabular text-[#52635b]">
                        {share}%
                      </td>
                      <td className="py-2 text-[11px] font-semibold">
                        <span
                          className={
                            r.verified
                              ? 'text-[#1b4d3a]'
                              : r.hasLog
                                ? 'text-[#9a6b11]'
                                : 'text-[#a63d32]'
                          }
                        >
                          {r.verified ? 'Verified' : r.hasLog ? 'Unverified' : 'Missing'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#10201a]">Saved Reconciliation Snapshots</h2>
            {savedHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setSavedHistory([])}
                className="text-[11px] text-[#a63d32] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
          {savedHistory.length === 0 ? (
            <p className="text-xs text-[#52635b] py-6 text-center">
              Click <strong>Save Reconciliation</strong> to track monthly drift history across billing cycles.
            </p>
          ) : (
            <div className="divide-y divide-[#edf2ee] max-h-64 overflow-y-auto">
              {savedHistory.map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-[#10201a] capitalize">
                      {h.month} · {h.resource}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#52635b]">
                      Bill {h.masterQty.toLocaleString()} vs Meter {h.subMeterSum.toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div
                      className={`font-bold ${
                        Math.abs(h.variancePct) <= 3
                          ? 'text-[#1b4d3a]'
                          : Math.abs(h.variancePct) <= 8
                            ? 'text-[#9a6b11]'
                            : 'text-[#a63d32]'
                      }`}
                    >
                      {h.variancePct > 0 ? '+' : ''}
                      {h.variancePct}%
                    </div>
                    <div className="text-[10px] text-[#7c8f85]">
                      {h.findingsCount} finding{h.findingsCount === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
