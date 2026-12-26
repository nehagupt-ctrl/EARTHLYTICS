import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { AlertTriangle, ArrowRight, CheckCircle2, Download, Pencil, Plus, Upload } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { getActiveOccupancyFactor } from '../../lib/auditMetrics';
import { exportAuditExcel, parseResourceImportFile } from '../../lib/exports';
import { AuditWorkflowStepper } from './AuditWorkflowStepper';
import type { AnomalyAlert, ResourceType } from '../../types/earthlytics';

export function ResourceAuditView({ mode }: { mode: ResourceType | 'data_manager' }) {
  const {
    buildings,
    logs,
    tasks,
    occupancyPeriods,
    isAdminVerified,
    setActiveModule,
    addOrUpdateAuditLog,
    bulkImportLogs,
    showToast,
  } = useEarthlytics();
  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const [selectedMonth, setSelectedMonth] = useState<string>(months[months.length - 1] || '2026-12');
  const [resourceFilter, setResourceFilter] = useState<ResourceType>(mode === 'data_manager' ? 'electricity' : mode);
  const [useActivePeriodOcc, setUseActivePeriodOcc] = useState(true);

  // Add / edit log form
  const [formBuildingId, setFormBuildingId] = useState(buildings[0]?.id || 'adm');
  const [formMonth, setFormMonth] = useState(months[months.length - 1] || '2026-12');
  const [formResource, setFormResource] = useState<ResourceType>(mode === 'data_manager' ? 'electricity' : mode);
  const [formValue, setFormValue] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<{
    code: string;
    month: string;
    resource: ResourceType;
    value: number;
    unit: string;
    flagged: AnomalyAlert | null;
  } | null>(null);

  useEffect(() => {
    if (mode !== 'data_manager') {
      setFormResource(mode);
    }
  }, [mode]);

  const activeResource: ResourceType = mode === 'data_manager' ? resourceFilter : mode;
  const unit = activeResource === 'electricity' ? 'kWh' : activeResource === 'water' ? 'kL' : 'kg';
  const barColor = activeResource === 'electricity' ? '#d99b26' : activeResource === 'water' ? '#145b68' : '#1b4d3a';

  const occContext = useMemo(
    () => getActiveOccupancyFactor(selectedMonth, occupancyPeriods),
    [selectedMonth, occupancyPeriods]
  );

  const chartData = useMemo(
    () =>
      buildings.map((b) => {
        const entry = logs.find(
          (l) => l.buildingId === b.id && l.month === selectedMonth && l.resource === activeResource
        );
        const value = entry?.value ?? 0;
        const effectiveOcc = Math.max(
          1,
          Math.round(b.occupancy * (useActivePeriodOcc ? occContext.factor : 1))
        );
        const perSqm = Number((value / Math.max(1, b.floorAreaSqm)).toFixed(2));
        const perOcc = Number((value / effectiveOcc).toFixed(2));
        return {
          buildingId: b.id,
          code: b.code,
          name: b.name,
          value,
          floorAreaSqm: b.floorAreaSqm,
          effectiveOcc,
          perSqm,
          perOcc,
          isConcept: Boolean(b.isConcept),
          isNearCampusRef: Boolean(b.isNearCampusRef),
          notes: entry?.notes || '—',
        };
      }),
    [buildings, logs, selectedMonth, activeResource, occContext.factor, useActivePeriodOcc]
  );

  const campusNonConcept = chartData.filter((d) => !d.isConcept);
  const totalForMonth = chartData.reduce((sum, d) => sum + d.value, 0);
  const totalSqm = campusNonConcept.reduce((sum, d) => sum + d.floorAreaSqm, 0);
  const totalOcc = campusNonConcept.reduce((sum, d) => sum + d.effectiveOcc, 0);
  const rawNonConcept = campusNonConcept.reduce((sum, d) => sum + d.value, 0);
  const avgPerSqm = (rawNonConcept / Math.max(1, totalSqm)).toFixed(2);
  const avgPerOcc = (rawNonConcept / Math.max(1, totalOcc)).toFixed(2);

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(formValue);
    if (!Number.isFinite(numeric) || numeric < 0) {
      showToast('Enter a valid non-negative reading');
      return;
    }
    const targetUnit = formResource === 'electricity' ? 'kWh' : formResource === 'water' ? 'kL' : 'kg';
    const b = buildings.find((item) => item.id === formBuildingId);
    const { flaggedAnomaly } = await addOrUpdateAuditLog({
      buildingId: formBuildingId,
      month: formMonth,
      resource: formResource,
      value: numeric,
      unit: targetUnit,
      notes: formNotes.trim() || `Logged via ${mode === 'data_manager' ? 'Data Manager' : `${formResource} audit`}`,
      verified: !b?.isConcept,
    });
    setSelectedMonth(formMonth);
    if (mode === 'data_manager') {
      setResourceFilter(formResource);
    }
    setLastSaved({
      code: b?.code || formBuildingId.toUpperCase(),
      month: formMonth,
      resource: formResource,
      value: numeric,
      unit: targetUnit,
      flagged: flaggedAnomaly,
    });
    setFormValue('');
    setFormNotes('');
  };

  const handleLoadRow = (row: (typeof chartData)[number]) => {
    setFormBuildingId(row.buildingId);
    setFormMonth(selectedMonth);
    setFormResource(activeResource);
    setFormValue(String(row.value));
    setFormNotes(row.notes === '—' ? '' : row.notes);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseResourceImportFile(file);
      if (rows.length === 0) {
        setImportStatus('No valid rows found. Expected columns: BuildingCode, Month (YYYY-MM), Resource, Value.');
        return;
      }
      const imported = await bulkImportLogs(rows);
      setImportStatus(`Successfully imported ${imported} readings from ${file.name}.`);
    } catch {
      setImportStatus('Could not parse file. Upload a valid .csv or .xlsx workbook.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <AuditWorkflowStepper currentStep={1} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a] capitalize">
            {mode === 'data_manager' ? 'Resource Data Manager' : `${mode} Audit`}
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Period <span className="font-mono-tabular font-semibold text-[#10201a]">{selectedMonth}</span> · Raw{' '}
            <span className="font-mono-tabular font-semibold text-[#10201a]">
              {totalForMonth.toLocaleString()} {unit}
            </span>{' '}
            · Normalized{' '}
            <span className="font-mono-tabular font-semibold text-[#145b68]">
              {avgPerSqm} {unit}/m²
            </span>{' '}
            ·{' '}
            <span className="font-mono-tabular font-semibold text-[#1b4d3a]">
              {avgPerOcc} {unit}/occ
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg font-mono-tabular"
            aria-label="Filter month"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          {mode === 'data_manager' && (
            <div className="flex bg-[#e8efe9] p-1 rounded-lg">
              {(['electricity', 'water', 'waste'] as ResourceType[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setResourceFilter(r);
                    setFormResource(r);
                  }}
                  className={`px-3 py-1 text-xs font-semibold capitalize rounded-md cursor-pointer ${
                    resourceFilter === r ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => exportAuditExcel(buildings, logs, tasks)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Live Working Data Entry + CSV/Excel Import (always accessible) */}
      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={handleLogSubmit} className="bg-white border border-[#1b4d3a]/30 rounded-xl p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <Plus className="w-4 h-4 text-[#1b4d3a]" /> Enter / Update Reading
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-[#f0f6f2] border-[#b7d6c2] text-[#166534]">
              {isAdminVerified ? 'Cloud Sync (Admin)' : 'Live Session Entry (Saved locally)'}
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              value={formBuildingId}
              onChange={(e) => setFormBuildingId(e.target.value)}
              className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              aria-label="Building"
            >
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.shortName}
                </option>
              ))}
            </select>
            <input
              type="month"
              value={formMonth}
              onChange={(e) => setFormMonth(e.target.value)}
              required
              className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
              aria-label="Audit month"
            />
            <select
              value={formResource}
              onChange={(e) => setFormResource(e.target.value as ResourceType)}
              className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              aria-label="Resource type"
            >
              <option value="electricity">Electricity (kWh)</option>
              <option value="water">Water (kL)</option>
              <option value="waste">Waste (kg)</option>
            </select>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={formValue}
              onChange={(e) => setFormValue(e.target.value)}
              placeholder={`Enter ${formResource === 'electricity' ? 'kWh' : formResource === 'water' ? 'kL' : 'kg'} reading`}
              className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
              aria-label="Reading value"
            />
          </div>
          <input
            type="text"
            value={formNotes}
            onChange={(e) => setFormNotes(e.target.value)}
            placeholder="Meter reference, bill #, or reading note (optional)"
            className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
            >
              Save &amp; Run Anomaly Check
            </button>
            <span className="text-[11px] text-[#52635b]">
              Spikes &gt;15% (12% water) auto-flag an explained anomaly
            </span>
          </div>

          {lastSaved && (
            <div
              className={`rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2 border ${
                lastSaved.flagged
                  ? 'bg-[#fef2f2] border-[#fca5a5] text-[#991b1b]'
                  : 'bg-[#f0f6f2] border-[#b7d6c2] text-[#166534]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {lastSaved.flagged ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
                Saved {lastSaved.code} · {lastSaved.value.toLocaleString()} {lastSaved.unit} ({lastSaved.month})
                {lastSaved.flagged ? ` — Flagged +${lastSaved.flagged.deviationPct}% vs baseline` : ''}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModule('normalization')}
                  className="inline-flex items-center gap-1 underline font-semibold cursor-pointer"
                >
                  Normalize <ArrowRight className="w-3 h-3" />
                </button>
                {lastSaved.flagged && (
                  <button
                    type="button"
                    onClick={() => setActiveModule('anomalies')}
                    className="inline-flex items-center gap-1 underline font-bold cursor-pointer"
                  >
                    View Alert <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}
        </form>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a] mb-2">
              <Upload className="w-4 h-4 text-[#145b68]" /> Bulk CSV / Excel Import
            </div>
            <p className="text-xs text-[#52635b] leading-relaxed">
              Upload a <span className="font-mono-tabular">.csv</span> or <span className="font-mono-tabular">.xlsx</span> spreadsheet with columns{' '}
              <span className="font-mono-tabular text-[#10201a]">BuildingCode, Month, Resource, Value, Notes</span>.
              Values are validated before merging into live charts and normalized tables.
            </p>
          </div>
          <label className="inline-flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[#1b4d3a]/40 bg-[#f6f8f5] rounded-lg text-xs font-semibold text-[#1b4d3a] hover:bg-[#e8efe9] cursor-pointer">
            <Upload className="w-4 h-4" /> Choose CSV or Excel Workbook
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFileImport} className="sr-only" />
          </label>
          {importStatus && <div className="text-xs text-[#10201a] bg-[#e8efe9] px-3 py-2 rounded">{importStatus}</div>}
        </div>
      </div>

      {/* Normalization Assumptions Strip */}
      <div className="bg-[#f0f6f2] border border-[#cde0d3] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5">
          <div className="font-semibold text-[#10201a]">
            Assumptions for {selectedMonth}:{' '}
            <span className="font-normal text-[#3b5146]">
              {occContext.period?.label || 'Standard academic term'} ({occContext.period?.operatingDays ?? 26} operating days)
            </span>
          </div>
          <div className="text-[#52635b] font-mono-tabular">
            Non-concept area: {totalSqm.toLocaleString()} m² · Effective occupants:{' '}
            {totalOcc.toLocaleString()} ({Math.round((useActivePeriodOcc ? occContext.factor : 1) * 100)}% of peak design load)
          </div>
        </div>
        <div className="flex bg-white border border-[#d9e2dc] p-0.5 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setUseActivePeriodOcc(true)}
            className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
              useActivePeriodOcc ? 'bg-[#1b4d3a] text-white' : 'text-[#52635b]'
            }`}
          >
            Active Period Occ.
          </button>
          <button
            type="button"
            onClick={() => setUseActivePeriodOcc(false)}
            className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
              !useActivePeriodOcc ? 'bg-[#1b4d3a] text-white' : 'text-[#52635b]'
            }`}
          >
            Design Capacity
          </button>
        </div>
      </div>

      {/* Building Comparison Bar Chart */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-[#10201a] capitalize">
            Raw {activeResource} by Campus Building ({unit})
          </h2>
          <span className="text-xs text-[#52635b]">ENK, WTK, WSK denote proposed concept estimates</span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
              <Tooltip
                formatter={(val: unknown) => [`${Number(val).toLocaleString()} ${unit}`, activeResource]}
              />
              <Bar dataKey="value" fill={barColor} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Readings Table (Raw + Normalized side by side + inline Edit trigger) */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#d9e2dc] bg-[#f6f8f5] text-[11px] font-semibold text-[#52635b]">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Building</th>
                <th className="py-3 px-4 text-right">Raw ({unit})</th>
                <th className="py-3 px-3 text-right">Area (m²)</th>
                <th className="py-3 px-3 text-right">Occ.</th>
                <th className="py-3 px-3 text-right">{unit} / m²</th>
                <th className="py-3 px-3 text-right">{unit} / Occ</th>
                <th className="py-3 px-3">Record Type</th>
                <th className="py-3 px-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee] text-xs">
              {chartData.map((row) => (
                <tr key={row.code} className="hover:bg-[#f6f8f5]/70">
                  <td className="py-2.5 px-4 font-mono-tabular font-bold text-[#10201a]">{row.code}</td>
                  <td className="py-2.5 px-4 font-medium text-[#10201a]">
                    <div>{row.name}</div>
                    {row.notes !== '—' && <div className="text-[11px] text-[#52635b] font-normal">{row.notes}</div>}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[#10201a]">
                    {row.value.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular text-[#52635b]">
                    {row.floorAreaSqm.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular text-[#52635b]">
                    {row.effectiveOcc.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#145b68]">
                    {row.perSqm}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#1b4d3a]">
                    {row.perOcc}
                  </td>
                  <td className="py-2.5 px-3 text-[#52635b] whitespace-nowrap">
                    {row.isConcept ? 'Concept estimate' : row.isNearCampusRef ? 'Near-campus ref' : 'Verified baseline'}
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => handleLoadRow(row)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded hover:border-[#1b4d3a] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" /> Edit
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
