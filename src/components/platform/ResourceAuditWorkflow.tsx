import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { GOV_REFERENCE_MAP } from '../../data/govReferences';
import {
  MESSY_SAMPLE_CSV,
  computeChangeDelta,
  computeNormalizedBuildingMetrics,
  standardizeCsvText,
} from '../../lib/auditWorkflow';
import {
  downloadPlainEnglishReportHtml,
  exportAuditPdf,
  parseResourceImportFile,
} from '../../lib/exports';
import { CompostEnergyGuide } from './CompostEnergyGuide';
import { SimpleReportPanel } from './SimpleReportPanel';
import {
  BESCOM_TARIFF_CATALOG,
  CEA_GRID_PRESETS,
  computeBescomMonthlyBill,
} from '../../lib/bescomTariffs';
import type {
  AuditAssumptions,
  BescomTariffCategory,
  CeaGridPresetId,
  DepartmentCode,
  NormalizationBasis,
  ResourceType,
} from '../../types/earthlytics';

type WorkflowStep = 1 | 2 | 3 | 4;

const STEPS: Array<{ id: WorkflowStep; short: string; title: string; subtitle: string }> = [
  { id: 1, short: '1. Standardize', title: 'Standardize Monthly Records', subtitle: 'Merge power, water & waste sheets' },
  { id: 2, short: '2. Normalize', title: 'Normalize & Spot Waste', subtitle: 'Compare per person or per m²' },
  { id: 3, short: '3. Assign Tasks', title: 'Assign Conservation Tasks', subtitle: 'Turn hotspots into action' },
  { id: 4, short: '4. Before & After', title: 'Before & After Report', subtitle: 'Assumptions, compost & downloads' },
];

export function ResourceAuditWorkflow() {
  const {
    buildings,
    logs,
    tasks,
    departments,
    anomalies,
    settings,
    changeRecords,
    auditAssumptions,
    cloudSyncStatus,
    roleMode,
    bulkImportLogs,
    addTask,
    updateTaskStatus,
    addChangeRecord,
    updateChangeRecordStatus,
    reviewChangeRecord,
    deleteChangeRecord,
    updateAuditAssumptions,
    updateSettings,
    resetDemoState,
    showToast,
  } = useEarthlytics();

  const [step, setStep] = useState<WorkflowStep>(1);
  const { t } = useTranslation();

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const [selectedMonth, setSelectedMonth] = useState<string>(months[months.length - 1] || '2026-12');
  const [searchQuery, setSearchQuery] = useState('');

  // Step 1: Standardization inputs
  const [csvDraft, setCsvDraft] = useState('');
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const standardizedPreview = useMemo(
    () => (csvDraft.trim() ? standardizeCsvText(csvDraft, buildings) : []),
    [csvDraft, buildings]
  );

  // Step 2: Normalization controls
  const [basis, setBasis] = useState<NormalizationBasis>('occupancy');
  const [chartResource, setChartResource] = useState<ResourceType>('electricity');

  // Step 3: Task assignment form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskBuildingId, setTaskBuildingId] = useState('cpl');
  const [taskDept, setTaskDept] = useState<DepartmentCode>('CSE');
  const [taskOwner, setTaskOwner] = useState('Prof. Arvind Rao');
  const [taskSavings, setTaskSavings] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'planned' | 'in_progress' | 'completed'>('all');

  // Step 4: New Before-and-After Change Record form
  const [chgTitle, setChgTitle] = useState('');
  const [chgBuildingId, setChgBuildingId] = useState('ary');
  const [chgResource, setChgResource] = useState<ResourceType>('electricity');
  const [chgBeforeVal, setChgBeforeVal] = useState('15500');
  const [chgAfterVal, setChgAfterVal] = useState('13900');
  const [chgActionSummary, setChgActionSummary] = useState('');
  const [chgAssumptionsNote, setChgAssumptionsNote] = useState('');
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);

  const monthLogs = useMemo(() => logs.filter((l) => l.month === selectedMonth), [logs, selectedMonth]);
  const totalWasteKg = useMemo(
    () => Math.round(monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0)),
    [monthLogs]
  );
  const totalElectricityKwh = useMemo(
    () => Math.round(monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0)),
    [monthLogs]
  );

  const bescomBill = useMemo(
    () =>
      computeBescomMonthlyBill({
        monthlyKwh: totalElectricityKwh || 140000,
        assumptions: auditAssumptions,
      }),
    [auditAssumptions, totalElectricityKwh]
  );

  const applyTariffAndEmissionPatch = (patch: Partial<AuditAssumptions>) => {
    const merged: AuditAssumptions = { ...auditAssumptions, ...patch };
    if (merged.tariffCategory && merged.tariffCategory !== 'custom_flat') {
      const nextBill = computeBescomMonthlyBill({
        monthlyKwh: totalElectricityKwh || 140000,
        assumptions: merged,
      });
      merged.electricityTariffInr = nextBill.effectiveRateInrPerKwh;
    }
    updateAuditAssumptions(merged);
    updateSettings({
      electricityTariffInr: merged.electricityTariffInr,
      waterTariffInr: merged.waterTariffInr,
      gridEmissionFactorKgPerKwh: merged.gridEmissionFactorKgPerKwh,
    });
  };

  const normResult = useMemo(
    () => computeNormalizedBuildingMetrics(buildings, logs, selectedMonth, basis),
    [buildings, logs, selectedMonth, basis]
  );

  const filteredNormRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return normResult.rows;
    return normResult.rows.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.shortName.toLowerCase().includes(q)
    );
  }, [normResult.rows, searchQuery]);

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'all') return tasks;
    return tasks.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  const normChartAvg =
    chartResource === 'electricity'
      ? normResult.campusAvgElectricity
      : chartResource === 'water'
        ? normResult.campusAvgWater
        : normResult.campusAvgWaste;

  const normChartUnit =
    chartResource === 'electricity'
      ? basis === 'occupancy'
        ? 'kWh/person'
        : 'kWh/m²'
      : chartResource === 'water'
        ? basis === 'occupancy'
          ? 'L/person'
          : 'L/m²'
        : basis === 'occupancy'
          ? 'kg/person'
          : 'kg/m²';

  const normChartData = useMemo(
    () =>
      normResult.rows.map((r) => ({
        code: r.code,
        value:
          chartResource === 'electricity'
            ? r.electricityIntensity
            : chartResource === 'water'
              ? r.waterIntensity
              : r.wasteIntensity,
      })),
    [normResult.rows, chartResource]
  );

  const beforeAfterChartData = useMemo(
    () =>
      changeRecords.slice(0, 6).map((c) => {
        const bCode = buildings.find((b) => b.id === c.buildingId)?.code ?? c.buildingId.toUpperCase();
        const resName =
          c.resource === 'electricity' ? 'Power' : c.resource === 'water' ? 'Water' : 'Waste';
        const afterPct = c.beforeValue > 0 ? Math.round((c.afterValue / c.beforeValue) * 1000) / 10 : 100;
        return {
          name: `${bCode} · ${resName}`,
          Before: 100,
          After: afterPct,
          rawBefore: `${c.beforeValue.toLocaleString()} ${c.unit}`,
          rawAfter: `${c.afterValue.toLocaleString()} ${c.unit}`,
        };
      }),
    [changeRecords, buildings]
  );

  const handleLoadMessySample = () => {
    setCsvDraft(MESSY_SAMPLE_CSV);
    setImportMessage('Loaded 4 messy sample rows with mixed units (MWh, litres, tonnes, "Dec 2026"). Click Merge to standardize and save.');
  };

  const handleMergeStandardized = async () => {
    const validRows = standardizedPreview.filter(
      (r): r is typeof r & { buildingCode: string; month: string; resource: ResourceType; value: number } =>
        r.valid && Boolean(r.buildingCode && r.month && r.resource && r.value !== undefined)
    );
    if (validRows.length === 0) {
      showToast('No valid rows to merge yet');
      return;
    }
    const count = await bulkImportLogs(
      validRows.map((r) => ({
        buildingCode: r.buildingCode,
        month: r.month,
        resource: r.resource,
        value: r.value,
        notes: `${r.notes}${r.conversions.length > 0 ? ` [${r.conversions.join('; ')}]` : ''}`,
      }))
    );
    setImportMessage(`Standardized and merged ${count} monthly records into the unified campus register.`);
    setCsvDraft('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseResourceImportFile(file);
      if (rows.length === 0) {
        setImportMessage('Could not find valid rows. Use columns: BuildingCode, Month (YYYY-MM), Resource, Value, Notes.');
        return;
      }
      const imported = await bulkImportLogs(rows);
      setImportMessage(`Imported and standardized ${imported} rows from ${file.name}.`);
    } catch (err) {
      setImportMessage(
        err instanceof Error && err.message
          ? err.message
          : 'Could not read file. Upload a valid .csv or .xlsx spreadsheet.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleQuickAssignHotspot = async (row: (typeof normResult.rows)[number]) => {
    const resLabel =
      row.topHotspotResource === 'electricity'
        ? 'electricity load'
        : row.topHotspotResource === 'water'
          ? 'water usage'
          : 'wet waste sorting';
    const defaultDept: DepartmentCode =
      row.topHotspotResource === 'electricity'
        ? 'CSE'
        : row.topHotspotResource === 'water'
          ? 'MEC'
          : 'ENV';
    const estSaving =
      row.topHotspotResource === 'electricity'
        ? `${Math.max(120, Math.round(row.electricityKwh * 0.12)).toLocaleString()} kWh / month`
        : row.topHotspotResource === 'water'
          ? `${Math.max(12, Math.round(row.waterKl * 0.15)).toLocaleString()} kL / month`
          : `${Math.max(30, Math.round(row.wasteKg * 0.35)).toLocaleString()} kg composted / month`;

    await addTask({
      title: `Audit & reduce ${resLabel} in ${row.shortName} (+${row.topHotspotDeviationPct}% vs avg)`,
      buildingId: row.buildingId,
      departmentCode: defaultDept,
      priority: row.hotspotSeverity === 'high' ? 'high' : 'medium',
      status: 'planned',
      ownerName: departments.find((d) => d.code === defaultDept)?.head || 'Campus Team',
      estimatedSavings: estSaving,
      dueDate: '2027-02-15',
    });
  };

  const handleTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await addTask({
      title: taskTitle.trim(),
      buildingId: taskBuildingId,
      departmentCode: taskDept,
      priority: 'medium',
      status: 'planned',
      ownerName: taskOwner.trim() || 'Campus Team',
      estimatedSavings: taskSavings.trim() || 'To be estimated',
      dueDate: '2027-02-20',
    });
    setTaskTitle('');
    setTaskSavings('');
  };

  const handleAddChangeRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const beforeNum = Number(chgBeforeVal);
    const afterNum = Number(chgAfterVal);
    if (!chgTitle.trim() || !Number.isFinite(beforeNum) || !Number.isFinite(afterNum) || beforeNum < 0 || afterNum < 0) {
      showToast('Enter a valid title and non-negative before/after readings');
      return;
    }
    const targetB = buildings.find((b) => b.id === chgBuildingId) || buildings[0];
    const unit = chgResource === 'electricity' ? 'kWh' : chgResource === 'water' ? 'kL' : 'kg';
    addChangeRecord({
      title: chgTitle.trim(),
      buildingId: targetB.id,
      resource: chgResource,
      baselinePeriod: `${selectedMonth} (Before)`,
      afterPeriod: 'Next Month (Measured/Projected)',
      beforeValue: beforeNum,
      afterValue: afterNum,
      unit,
      occupancyAtBaseline: targetB.occupancy,
      occupancyAtAfter: targetB.occupancy,
      floorAreaSqm: targetB.floorAreaSqm,
      actionSummary: chgActionSummary.trim() || 'Corrective conservation action logged via audit workflow.',
      ownerName: 'Campus Audit Team',
      departmentCode: chgResource === 'waste' ? 'ENV' : chgResource === 'water' ? 'MEC' : 'CSE',
      status: 'in_progress',
      assumptionsNote:
        chgAssumptionsNote.trim() ||
        `Normalized using ${targetB.occupancy} occupants and ${targetB.floorAreaSqm} m² floor area; standard campus tariff assumptions apply.`,
      isDemoEvidence: false,
    });
    setChgTitle('');
    setChgActionSummary('');
    setChgAssumptionsNote('');
  };

  const validPreviewCount = standardizedPreview.filter((r) => r.valid).length;
  const openTasksCount = tasks.filter((t) => t.status !== 'completed').length;

  return (
    <div className="space-y-6">
      {/* Top Title Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#1b4d3a]">
            Campus Resource Audit &amp; Conservation Tracking · Demo Evidence (Illustrative)
          </p>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5 text-balance">
            {t('platform.workflow.title')}
          </h1>
          <p className="text-sm text-[#52635b] mt-1 leading-relaxed">
            {t('platform.workflow.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t('platform.workflow.downloadPdf')}
          </button>
          <button
            type="button"
            onClick={() =>
              downloadPlainEnglishReportHtml({
                settings,
                buildings,
                logs,
                tasks,
                changeRecords,
                assumptions: auditAssumptions,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] whitespace-nowrap cursor-pointer"
          >
            {t('platform.workflow.downloadHtml')}
          </button>
          <button
            type="button"
            onClick={resetDemoState}
            title="Restore sample demo baseline"
            aria-label="Restore sample demo baseline"
            className="inline-flex items-center justify-center p-2 bg-white border border-[#d9e2dc] text-[#52635b] rounded-lg hover:text-[#10201a] hover:border-[#10201a] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mandatory Demo Evidence Banner */}
      <div className="bg-[#fef9e7] border border-[#e6ad3a]/70 rounded-xl px-4 py-3 text-xs text-[#4a3208] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Demo Evidence (Illustrative):</strong> Pre-loaded with ABBS campus baseline readings
          ({selectedMonth}), corrective actions (Computer Labs 8 PM Sleep, Hostel Aerators, Hideout Café
          Bio/Vermi-Compost), and an auditable before-and-after report.
        </span>
        <span className="font-mono-tabular font-semibold whitespace-nowrap">
          {logs.length} standardized logs · {openTasksCount} open tasks · {changeRecords.length} change records
        </span>
      </div>

      {/* 4-Step Workflow Navigation Tabs */}
      <nav aria-label="Audit workflow steps" className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {STEPS.map((s) => {
          const active = step === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              aria-current={active ? 'step' : undefined}
              className={`text-left px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#10201a] text-white border-[#10201a]'
                  : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
              }`}
            >
              <div
                className={`text-xs font-bold whitespace-nowrap ${
                  active ? 'text-[#facc15]' : 'text-[#1b4d3a]'
                }`}
              >
                {t(`platform.workflow.steps.${s.id}.short`, { defaultValue: s.short })}
              </div>
              <div className={`text-[11px] mt-0.5 truncate ${active ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                {t(`platform.workflow.steps.${s.id}.subtitle`, { defaultValue: s.subtitle })}
              </div>
            </button>
          );
        })}
      </nav>

      {/* STEP 1: STANDARDIZE MONTHLY RECORDS */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-5 gap-5 items-stretch">
            <div className="lg:col-span-3 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#10201a]">
                    Unify Messy Spreadsheet Rows
                  </h2>
                  <p className="text-xs text-[#52635b] mt-0.5">
                    Paste rows with mixed units (<span className="font-mono-tabular">MWh</span>,{' '}
                    <span className="font-mono-tabular">litres</span>,{' '}
                    <span className="font-mono-tabular">tonnes</span>) or month formats (
                    <span className="font-mono-tabular">Dec 2026</span>) to standardize automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLoadMessySample}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] whitespace-nowrap cursor-pointer"
                >
                  Load Messy Demo Sheet
                </button>
              </div>

              <label htmlFor="messy-csv-input" className="sr-only">
                Paste CSV rows to standardize
              </label>
              <textarea
                id="messy-csv-input"
                rows={5}
                value={csvDraft}
                onChange={(e) => setCsvDraft(e.target.value)}
                placeholder={'Building,Period,Type,Reading,Unit,Note\ncpl,2026-12,power,17.261,MWh,Exam week late lab hours'}
                className="w-full p-3 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg focus:outline-none focus:border-[#1b4d3a]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#52635b]">
                  {standardizedPreview.length > 0
                    ? `${validPreviewCount} of ${standardizedPreview.length} rows ready to merge`
                    : 'Columns: Building, Period, Type, Reading, Unit, Note'}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={validPreviewCount === 0}
                    onClick={() => void handleMergeStandardized()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    Merge {validPreviewCount > 0 ? `${validPreviewCount} Rows` : 'Rows'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] whitespace-nowrap cursor-pointer"
                  >
                    Next Step <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <h2 className="text-sm font-bold text-[#10201a]">Or Upload Spreadsheet</h2>
                <p className="text-xs text-[#52635b] leading-relaxed">
                  Import an existing <span className="font-mono-tabular">.csv</span> or{' '}
                  <span className="font-mono-tabular">.xlsx</span> utility sheet. Readings are validated
                  and stored under one consistent schema: <span className="font-mono-tabular">kWh</span>{' '}
                  (electricity), <span className="font-mono-tabular">kL</span> (water), and{' '}
                  <span className="font-mono-tabular">kg</span> (waste).
                </p>
              </div>
              <label className="inline-flex items-center justify-center gap-2 px-4 py-4 border-2 border-dashed border-[#1b4d3a]/35 bg-[#f6f8f5] rounded-lg text-xs font-semibold text-[#1b4d3a] hover:bg-[#e8efe9] cursor-pointer">
                <Upload className="w-4 h-4" /> Choose .csv or .xlsx File
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => void handleFileUpload(e)}
                  className="sr-only"
                />
              </label>
              {importMessage && (
                <div role="status" className="text-xs text-[#10201a] bg-[#eef6f1] border border-[#b9d7c5] px-3 py-2 rounded-lg">
                  {importMessage}
                </div>
              )}
            </div>
          </div>

          {/* Live Standardization Preview Table */}
          {standardizedPreview.length > 0 && (
            <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#edf2ee] flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#10201a]">
                  Standardization Preview (Automatic Conversions Applied)
                </h3>
                <span className="text-[11px] text-[#52635b]">
                  Review before merging into live charts
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                      <th className="py-2.5 px-4">Line</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Block · Month</th>
                      <th className="py-2.5 px-4">Resource</th>
                      <th className="py-2.5 px-4 text-right">Standardized Value</th>
                      <th className="py-2.5 px-4">Audit Conversion Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf2ee]">
                    {standardizedPreview.map((row) => (
                      <tr key={row.lineNumber}>
                        <td className="py-2.5 px-4 font-mono-tabular text-[#52635b]">{row.lineNumber}</td>
                        <td className="py-2.5 px-4 font-semibold">
                          {row.valid ? (
                            <span className="text-[#1b4d3a]">Ready</span>
                          ) : (
                            <span className="text-[#a63d32]">Fix needed</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular">
                          {row.valid ? `${row.buildingCode} · ${row.month}` : '—'}
                        </td>
                        <td className="py-2.5 px-4 capitalize">{row.resource ?? '—'}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">
                          {row.valid ? `${row.value?.toLocaleString()} ${row.unit}` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-[#52635b]">
                          {row.error ? (
                            <span className="text-[#a63d32]">{row.error}</span>
                          ) : row.conversions.length > 0 ? (
                            row.conversions.join(' · ')
                          ) : (
                            'Already standardized'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Unified Monthly Records Register */}
          <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#edf2ee] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#10201a]">
                  Unified Monthly Register ({selectedMonth})
                </h2>
                <p className="text-xs text-[#52635b]">
                  Electricity (kWh), water (kL), and waste (kg) aligned side-by-side for every campus block
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="audit-month-select" className="sr-only">
                  Select audit month
                </label>
                <select
                  id="audit-month-select"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <label htmlFor="audit-building-search" className="sr-only">
                  Search campus buildings
                </label>
                <input
                  id="audit-building-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter building..."
                  className="px-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg w-44"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                    <th className="py-3 px-4">Building</th>
                    <th className="py-3 px-4 text-right">People</th>
                    <th className="py-3 px-4 text-right">Area (m²)</th>
                    <th className="py-3 px-4 text-right">Electricity (kWh)</th>
                    <th className="py-3 px-4 text-right">Water (kL)</th>
                    <th className="py-3 px-4 text-right">Waste (kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ee]">
                  {filteredNormRows.map((r) => (
                    <tr key={r.buildingId} className="hover:bg-[#f6f8f5]/70">
                      <td className="py-2.5 px-4">
                        <span className="font-mono-tabular font-bold text-[#10201a]">{r.code}</span>
                        <span className="text-[#52635b]"> · {r.name}</span>
                        {r.isNearCampusRef && (
                          <span className="text-[11px] text-[#52635b]"> (near-campus ref)</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{r.occupancy.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{r.floorAreaSqm.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">{r.electricityKwh.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">{r.waterKl.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">{r.wasteKg.toLocaleString()}</td>
                    </tr>
                  ))}
                  {filteredNormRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-[#52635b]">
                        No buildings match &ldquo;{searchQuery}&rdquo;. Clear the filter to view all records.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: NORMALIZE BY OCCUPANCY OR FLOOR AREA */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#10201a]">
                  Fair Comparison Across Buildings ({selectedMonth})
                </h2>
                <p className="text-xs text-[#52635b] mt-0.5">
                  Large blocks naturally use more resources. Dividing by{' '}
                  <strong>{basis === 'occupancy' ? 'occupants' : 'floor area (m²)'}</strong> reveals true
                  efficiency hotspots.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#e8efe9] rounded-lg" role="group" aria-label="Normalization basis">
                  <button
                    type="button"
                    aria-pressed={basis === 'occupancy'}
                    onClick={() => setBasis('occupancy')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      basis === 'occupancy' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                    }`}
                  >
                    Per Occupant
                  </button>
                  <button
                    type="button"
                    aria-pressed={basis === 'floor_area'}
                    onClick={() => setBasis('floor_area')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      basis === 'floor_area' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                    }`}
                  >
                    Per Floor Area (m²)
                  </button>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg" role="group" aria-label="Chart resource">
                  {(['electricity', 'water', 'waste'] as ResourceType[]).map((res) => (
                    <button
                      key={res}
                      type="button"
                      aria-pressed={chartResource === res}
                      onClick={() => setChartResource(res)}
                      className={`px-2.5 py-1 text-xs font-semibold capitalize rounded-md cursor-pointer ${
                        chartResource === res ? 'bg-[#10201a] text-white' : 'text-[#52635b]'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={normChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                  <Tooltip
                    formatter={(val: unknown) => [`${Number(val).toLocaleString()} ${normChartUnit}`, chartResource]}
                  />
                  <ReferenceLine
                    y={normChartAvg}
                    stroke="#a63d32"
                    strokeDasharray="4 4"
                    label={{ value: `Avg ${normChartAvg}`, position: 'insideTopRight', fontSize: 11, fill: '#a63d32' }}
                  />
                  <Bar
                    dataKey="value"
                    fill={chartResource === 'electricity' ? '#d99b26' : chartResource === 'water' ? '#145b68' : '#1b4d3a'}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="text-xs text-[#52635b] flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#edf2ee]">
              <span>
                Campus average ({normChartUnit}):{' '}
                <strong className="font-mono-tabular text-[#10201a]">{normChartAvg}</strong> · Formula:{' '}
                <span className="font-mono-tabular">
                  {chartResource === 'water' ? 'kL × 1,000 ÷ ' : 'Reading ÷ '}
                  {basis === 'occupancy' ? 'Occupants' : 'Floor area (m²)'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1 font-semibold text-[#1b4d3a] hover:underline cursor-pointer"
              >
                Assign tasks from hotspots <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Ranked Hotspot Table */}
          <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                    <th className="py-3 px-4">Building</th>
                    <th className="py-3 px-4 text-right">
                      Electricity ({basis === 'occupancy' ? 'kWh/person' : 'kWh/m²'})
                    </th>
                    <th className="py-3 px-4 text-right">
                      Water ({basis === 'occupancy' ? 'L/person' : 'L/m²'})
                    </th>
                    <th className="py-3 px-4 text-right">
                      Waste ({basis === 'occupancy' ? 'kg/person' : 'kg/m²'})
                    </th>
                    <th className="py-3 px-4">Top Hotspot vs Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ee]">
                  {normResult.rows.map((r) => (
                    <tr key={r.buildingId} className="hover:bg-[#f6f8f5]/70">
                      <td className="py-2.5 px-4 font-semibold text-[#10201a]">
                        {r.code} · {r.shortName}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{r.electricityIntensity}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{r.waterIntensity}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{r.wasteIntensity}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`font-semibold capitalize ${
                            r.hotspotSeverity === 'high'
                              ? 'text-[#a63d32]'
                              : r.hotspotSeverity === 'watch'
                                ? 'text-[#a16207]'
                                : 'text-[#1b4d3a]'
                          }`}
                        >
                          {r.topHotspotResource} ({r.topHotspotDeviationPct > 0 ? '+' : ''}
                          {r.topHotspotDeviationPct}%) ·{' '}
                          {r.hotspotSeverity === 'high'
                            ? 'High priority'
                            : r.hotspotSeverity === 'watch'
                              ? 'Watch'
                              : 'Normal'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: ASSIGN CONSERVATION TASKS */}
      {step === 3 && (
        <div className="space-y-6">
          {/* Quick-Assign Top 3 Hotspots */}
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#10201a]">
                  Top Normalized Hotspots ({basis === 'occupancy' ? 'Per Occupant' : 'Per m²'})
                </h2>
                <p className="text-xs text-[#52635b] mt-0.5">
                  One click turns a detected waste hotspot into a tracked campus conservation task.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b4d3a] hover:underline cursor-pointer"
              >
                Continue to Before &amp; After <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {normResult.rows.slice(0, 3).map((row) => (
                <div
                  key={row.buildingId}
                  className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-xs text-[#52635b] capitalize">
                      {row.code} · {row.topHotspotResource} hotspot
                    </div>
                    <div className="text-sm font-bold text-[#10201a] mt-0.5">{row.name}</div>
                    <div className="font-mono-tabular text-xs text-[#a63d32] font-semibold mt-1">
                      +{row.topHotspotDeviationPct}% above campus avg
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleQuickAssignHotspot(row)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Assign Task for {row.code}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Custom Task Assignment Form */}
          <form
            onSubmit={(e) => void handleTaskSubmit(e)}
            className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#10201a]">Create a Conservation Task</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="wf-task-title" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Action Title
                </label>
                <input
                  id="wf-task-title"
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Set up vermi-compost bin behind Hideout Café"
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="wf-task-building" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Building
                </label>
                <select
                  id="wf-task-building"
                  value={taskBuildingId}
                  onChange={(e) => setTaskBuildingId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.shortName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wf-task-dept" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Department
                </label>
                <select
                  id="wf-task-dept"
                  value={taskDept}
                  onChange={(e) => setTaskDept(e.target.value as DepartmentCode)}
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.head}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wf-task-owner" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Owner
                </label>
                <input
                  id="wf-task-owner"
                  type="text"
                  value={taskOwner}
                  onChange={(e) => setTaskOwner(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="wf-task-savings" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Estimated Savings
                </label>
                <input
                  id="wf-task-savings"
                  type="text"
                  value={taskSavings}
                  onChange={(e) => setTaskSavings(e.target.value)}
                  placeholder="e.g. 600 kWh / month or 250 kg compost / month"
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Task
                </button>
              </div>
            </div>
          </form>

          {/* Active Tasks Table */}
          <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#edf2ee] flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-bold text-[#10201a]">
                Assigned Conservation Tasks ({filteredTasks.length})
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#e8efe9] rounded-lg" role="group" aria-label="Filter task status">
                {(['all', 'planned', 'in_progress', 'completed'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={taskFilter === status}
                    onClick={() => setTaskFilter(status)}
                    className={`px-2.5 py-1 text-xs font-semibold capitalize rounded-md whitespace-nowrap cursor-pointer ${
                      taskFilter === status ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                    }`}
                  >
                    {status.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                    <th className="py-2.5 px-4">Task</th>
                    <th className="py-2.5 px-4">Block · Dept</th>
                    <th className="py-2.5 px-4">Owner</th>
                    <th className="py-2.5 px-4">Est. Savings</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ee]">
                  {filteredTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-[#f6f8f5]/70">
                      <td className="py-2.5 px-4 font-semibold text-[#10201a]">{t.title}</td>
                      <td className="py-2.5 px-4 text-[#52635b] whitespace-nowrap">
                        {t.buildingId.toUpperCase()} · {t.departmentCode}
                      </td>
                      <td className="py-2.5 px-4 text-[#52635b] whitespace-nowrap">{t.ownerName}</td>
                      <td className="py-2.5 px-4 font-mono-tabular text-[#1b4d3a] whitespace-nowrap">
                        {t.estimatedSavings}
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          aria-label={`Status for ${t.title}`}
                          value={t.status}
                          onChange={(e) =>
                            void updateTaskStatus(t.id, e.target.value as typeof t.status)
                          }
                          className="px-2 py-1 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                        >
                          <option value="planned">Planned</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                  {filteredTasks.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-[#52635b]">
                        No tasks in this status yet. Assign a task from a hotspot above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: BEFORE-AND-AFTER CHANGES, ASSUMPTIONS, BIO/VERMI COMPOST & SIMPLE REPORT */}
      {step === 4 && (
        <div className="space-y-6">
          {/* Before vs After Chart */}
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#1b4d3a]">
                  Demo Evidence (Illustrative) · Indexed to Baseline (Before = 100%) · Storage:{' '}
                  {cloudSyncStatus === 'synced'
                    ? 'Synced to Firestore'
                    : cloudSyncStatus === 'syncing'
                      ? 'Syncing...'
                      : 'Local backup'}
                </p>
                <h2 className="text-base font-bold text-[#10201a]">
                  Before-and-After Change Comparison
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAssumptionsOpen((prev) => !prev)}
                className="px-3 py-1.5 text-xs font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
              >
                {assumptionsOpen ? 'Hide Assumptions Editor' : 'Edit Assumptions'}
              </button>
            </div>

            {assumptionsOpen && (
              <div className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] space-y-4 text-xs">
                {/* BESCOM HT/LT Tariff & CEA Grid Presets */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="assump-bescom-cat" className="block font-semibold text-[#52635b] mb-1">
                      BESCOM Tariff Category{' '}
                      <a
                        href={GOV_REFERENCE_MAP.kerc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-[#1b4d3a] font-normal"
                      >
                        KERC Tariff
                      </a>
                    </label>
                    <select
                      id="assump-bescom-cat"
                      value={auditAssumptions.tariffCategory || 'ht2b_institutional'}
                      onChange={(e) =>
                        applyTariffAndEmissionPatch({
                          tariffCategory: e.target.value as BescomTariffCategory,
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded text-[#10201a]"
                    >
                      {Object.values(BESCOM_TARIFF_CATALOG).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="assump-cea-preset" className="block font-semibold text-[#52635b] mb-1">
                      CEA India Grid Emission Preset{' '}
                      <a
                        href={GOV_REFERENCE_MAP.cea.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-[#1b4d3a] font-normal"
                      >
                        CEA v21.0
                      </a>
                    </label>
                    <select
                      id="assump-cea-preset"
                      value={auditAssumptions.ceaPresetId || 'cea_v21_national'}
                      onChange={(e) => {
                        const presetId = e.target.value as CeaGridPresetId;
                        const preset = CEA_GRID_PRESETS.find((p) => p.id === presetId);
                        applyTariffAndEmissionPatch({
                          ceaPresetId: presetId,
                          ...(presetId !== 'custom' && preset
                            ? { gridEmissionFactorKgPerKwh: preset.factorKgPerKwh }
                            : {}),
                        });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded text-[#10201a]"
                    >
                      {CEA_GRID_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="assump-demand" className="block font-semibold text-[#52635b] mb-1">
                      Contract Demand (kVA)
                    </label>
                    <input
                      id="assump-demand"
                      type="number"
                      min="10"
                      max="5000"
                      value={auditAssumptions.contractDemandKva ?? 420}
                      onChange={(e) =>
                        applyTariffAndEmissionPatch({
                          contractDemandKva: Number(e.target.value) || 420,
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>

                  <div>
                    <label htmlFor="assump-pf" className="block font-semibold text-[#52635b] mb-1">
                      Power Factor (0.70–1.00)
                    </label>
                    <input
                      id="assump-pf"
                      type="number"
                      step="0.01"
                      min="0.7"
                      max="1"
                      value={auditAssumptions.powerFactor ?? 0.96}
                      onChange={(e) =>
                        applyTariffAndEmissionPatch({
                          powerFactor: Number(e.target.value) || 0.96,
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>

                  <div>
                    <label htmlFor="assump-peak" className="block font-semibold text-[#52635b] mb-1">
                      Peak ToD Share (%)
                    </label>
                    <input
                      id="assump-peak"
                      type="number"
                      min="0"
                      max="80"
                      value={auditAssumptions.peakSharePct ?? 24}
                      onChange={(e) =>
                        applyTariffAndEmissionPatch({
                          peakSharePct: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>

                  <div>
                    <label htmlFor="assump-offpeak" className="block font-semibold text-[#52635b] mb-1">
                      Off-Peak ToD Share (%)
                    </label>
                    <input
                      id="assump-offpeak"
                      type="number"
                      min="0"
                      max="80"
                      value={auditAssumptions.offPeakSharePct ?? 16}
                      onChange={(e) =>
                        applyTariffAndEmissionPatch({
                          offPeakSharePct: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>
                </div>

                {/* Base numeric overrides */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#e2eae5]">
                  <div>
                    <label htmlFor="assump-elec" className="block font-semibold text-[#52635b] mb-1">
                      Effective Tariff (₹/kWh)
                    </label>
                    <input
                      id="assump-elec"
                      type="number"
                      step="0.1"
                      min="0"
                      value={auditAssumptions.electricityTariffInr}
                      onChange={(e) =>
                        updateAuditAssumptions({
                          tariffCategory: 'custom_flat',
                          electricityTariffInr: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="assump-water" className="block font-semibold text-[#52635b] mb-1">
                      Water Tariff (₹/kL){' '}
                      <a
                        href={GOV_REFERENCE_MAP.cpheeo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-[#1b4d3a] font-normal"
                      >
                        CPHEEO
                      </a>
                    </label>
                    <input
                      id="assump-water"
                      type="number"
                      step="1"
                      min="0"
                      value={auditAssumptions.waterTariffInr}
                      onChange={(e) =>
                        applyTariffAndEmissionPatch({ waterTariffInr: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="assump-co2" className="block font-semibold text-[#52635b] mb-1">
                      CO₂ Factor (kg/kWh)
                    </label>
                    <input
                      id="assump-co2"
                      type="number"
                      step="0.001"
                      min="0"
                      value={auditAssumptions.gridEmissionFactorKgPerKwh}
                      onChange={(e) =>
                        applyTariffAndEmissionPatch({
                          ceaPresetId: 'custom',
                          gridEmissionFactorKgPerKwh: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="assump-wet" className="block font-semibold text-[#52635b] mb-1">
                      Wet Waste Share (%){' '}
                      <a
                        href={GOV_REFERENCE_MAP.sbm.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-[#1b4d3a] font-normal"
                      >
                        SBM-U
                      </a>
                    </label>
                    <input
                      id="assump-wet"
                      type="number"
                      min="5"
                      max="95"
                      value={auditAssumptions.wetWasteSharePct}
                      onChange={(e) =>
                        updateAuditAssumptions({ wetWasteSharePct: Number(e.target.value) || 60 })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded font-mono-tabular"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="assump-weather" className="block font-semibold text-[#52635b] mb-1">
                      Weather / Season Note
                    </label>
                    <input
                      id="assump-weather"
                      type="text"
                      value={auditAssumptions.weatherNote}
                      onChange={(e) => updateAuditAssumptions({ weatherNote: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="assump-occ" className="block font-semibold text-[#52635b] mb-1">
                      Occupancy Basis Note
                    </label>
                    <input
                      id="assump-occ"
                      type="text"
                      value={auditAssumptions.occupancyBasisNote}
                      onChange={(e) => updateAuditAssumptions({ occupancyBasisNote: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded"
                    />
                  </div>
                </div>

                {/* Live BESCOM Monthly Campus Bill Preview */}
                <div className="p-3.5 rounded-lg bg-white border border-[#d9e2dc] grid sm:grid-cols-5 gap-3 items-center">
                  <div>
                    <div className="text-[11px] text-[#52635b]">Est. Monthly Bill ({selectedMonth})</div>
                    <div className="font-mono-tabular text-sm font-bold text-[#10201a]">
                      ₹{bescomBill.totalBillInr.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#52635b]">Blended Rate</div>
                    <div className="font-mono-tabular text-sm font-bold text-[#1b4d3a]">
                      ₹{bescomBill.effectiveRateInrPerKwh}/kWh
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#52635b]">Demand Charge</div>
                    <div className="font-mono-tabular font-semibold text-[#10201a]">
                      ₹{bescomBill.demandChargeInr.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#52635b]">ToD + FPPCA/Duty</div>
                    <div className="font-mono-tabular font-semibold text-[#10201a]">
                      ₹{(bescomBill.todAdjustmentInr + bescomBill.fppcaAndDutyInr).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#52635b]">Power Factor</div>
                    <div
                      className={`font-mono-tabular font-semibold ${
                        bescomBill.pfStatus === 'incentive'
                          ? 'text-[#1b4d3a]'
                          : bescomBill.pfStatus === 'penalty'
                            ? 'text-[#a63d32]'
                            : 'text-[#52635b]'
                      }`}
                    >
                      {bescomBill.pfStatus === 'incentive'
                        ? `Rebate ₹${Math.abs(bescomBill.powerFactorAdjustmentInr).toLocaleString()}`
                        : bescomBill.pfStatus === 'penalty'
                          ? `Penalty +₹${bescomBill.powerFactorAdjustmentInr.toLocaleString()}`
                          : 'Neutral (0.90–0.95)'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={beforeAfterChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#52635b' }} />
                  <YAxis
                    domain={[0, (max: number) => Math.max(110, Math.ceil(max / 10) * 10)]}
                    tick={{ fontSize: 11, fill: '#52635b' }}
                    unit="%"
                  />
                  <Tooltip
                    formatter={(val: unknown, key: unknown, props: { payload?: { rawBefore?: string; rawAfter?: string } }) => {
                      const raw = key === 'Before' ? props?.payload?.rawBefore : props?.payload?.rawAfter;
                      return [`${val}% (${raw ?? ''})`, key === 'Before' ? 'Before (Baseline)' : 'After'];
                    }}
                  />
                  <Legend
                    formatter={(value: string) =>
                      value === 'Before' ? 'Before (Baseline = 100%)' : 'After (% of Baseline)'
                    }
                  />
                  <Bar dataKey="Before" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="After" fill="#1b4d3a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Individual Auditable Change Cards */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {changeRecords.map((rec) => {
              const delta = computeChangeDelta(rec, auditAssumptions);
              const b = buildings.find((item) => item.id === rec.buildingId);
              return (
                <article
                  key={rec.id}
                  className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#52635b]">
                        {b?.code ?? rec.buildingId.toUpperCase()} · {rec.resource}
                        {rec.isDemoEvidence ? ' · Demo Evidence' : ''}
                      </span>
                      {!rec.isDemoEvidence && (
                        <button
                          type="button"
                          onClick={() => deleteChangeRecord(rec.id)}
                          aria-label={`Remove ${rec.title}`}
                          className="text-[#52635b] hover:text-[#a63d32] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[#10201a]">{rec.title}</h3>
                    <p className="text-xs text-[#52635b] leading-relaxed">{rec.actionSummary}</p>
                    <div className="pt-2 border-t border-[#edf2ee] flex items-baseline justify-between font-mono-tabular text-xs">
                      <span className="text-[#52635b]">
                        {rec.beforeValue.toLocaleString()} →{' '}
                        <strong className="text-[#10201a]">
                          {rec.afterValue.toLocaleString()} {rec.unit}
                        </strong>
                      </span>
                      <span
                        className={`font-bold ${
                          delta.direction === 'improved' ? 'text-[#1b4d3a]' : 'text-[#a63d32]'
                        }`}
                      >
                        {delta.percentChange > 0 ? '+' : ''}
                        {delta.percentChange}%
                      </span>
                    </div>
                    <div className="text-[11px] text-[#52635b] font-mono-tabular">
                      Per person: {delta.beforePerOccupant} → {delta.afterPerOccupant} · Est. ₹
                      {delta.estimatedAnnualCostSavedInr.toLocaleString()}/yr
                    </div>
                    <p className="text-[11px] text-[#52635b] leading-relaxed pt-1">
                      <strong>Assumptions:</strong> {rec.assumptionsNote}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#edf2ee]">
                    <div className="text-[11px] font-semibold text-[#1b4d3a] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {delta.estimatedAnnualCo2SavedKg.toLocaleString()} kg CO₂e/yr
                      <span className="text-[#52635b] font-normal ml-1">
                        · Review: <strong className="capitalize text-[#10201a]">{rec.approvalStatus ?? 'approved'}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(rec.approvalStatus === 'pending' && roleMode === 'manage') && (
                        <>
                          <button
                            type="button"
                            onClick={() => void reviewChangeRecord(rec.id, 'approved')}
                            className="px-2 py-1 text-[10px] font-semibold bg-[#1b4d3a] text-white rounded cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void reviewChangeRecord(rec.id, 'rejected')}
                            className="px-2 py-1 text-[10px] font-semibold bg-[#fdf2f2] text-[#a63d32] border border-[#f5c2c0] rounded cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <select
                        aria-label={`Change status for ${rec.title}`}
                        value={rec.status}
                        onChange={(e) =>
                          updateChangeRecordStatus(rec.id, e.target.value as typeof rec.status)
                        }
                        className="px-2 py-1 text-[11px] bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                      >
                        <option value="planned">Planned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="verified">Verified</option>
                      </select>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Add New Before-and-After Change Record */}
          <form
            onSubmit={handleAddChangeRecord}
            className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#10201a]">Log Another Before-and-After Change</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="chg-title" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Corrective Action Title
                </label>
                <input
                  id="chg-title"
                  type="text"
                  required
                  value={chgTitle}
                  onChange={(e) => setChgTitle(e.target.value)}
                  placeholder="e.g. Daylight LED timers in Aryabhata corridors"
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="chg-building" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Building
                </label>
                <select
                  id="chg-building"
                  value={chgBuildingId}
                  onChange={(e) => setChgBuildingId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  {buildings.filter((b) => !b.isConcept).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.shortName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="chg-resource" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Resource
                </label>
                <select
                  id="chg-resource"
                  value={chgResource}
                  onChange={(e) => setChgResource(e.target.value as ResourceType)}
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  <option value="electricity">Electricity (kWh)</option>
                  <option value="water">Water (kL)</option>
                  <option value="waste">Waste (kg)</option>
                </select>
              </div>
              <div>
                <label htmlFor="chg-before" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Before Reading
                </label>
                <input
                  id="chg-before"
                  type="number"
                  min="0"
                  step="0.1"
                  required
                  value={chgBeforeVal}
                  onChange={(e) => setChgBeforeVal(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="chg-after" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  After Reading
                </label>
                <input
                  id="chg-after"
                  type="number"
                  min="0"
                  step="0.1"
                  required
                  value={chgAfterVal}
                  onChange={(e) => setChgAfterVal(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chg-action" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  What Did We Change?
                </label>
                <input
                  id="chg-action"
                  type="text"
                  value={chgActionSummary}
                  onChange={(e) => setChgActionSummary(e.target.value)}
                  placeholder="Short plain-language summary of the action"
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="chg-assump" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Assumptions Used
                </label>
                <input
                  id="chg-assump"
                  type="text"
                  value={chgAssumptionsNote}
                  onChange={(e) => setChgAssumptionsNote(e.target.value)}
                  placeholder="e.g. Same class schedule, 22 active days, no holiday shutdown"
                  className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Save Change
                </button>
              </div>
            </div>
          </form>

          {/* Bio-Compost & Vermi-Compost Energy Conservation Guide */}
          <CompostEnergyGuide
            monthlyCampusWasteKg={totalWasteKg}
            assumptions={auditAssumptions}
            onUpdateAssumptions={updateAuditAssumptions}
          />

          {/* Simple Downloadable Report Panel */}
          <SimpleReportPanel />
        </div>
      )}
    </div>
  );
}
