import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download, Plus, Upload } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { exportAuditExcel, parseResourceImportFile } from '../../lib/exports';
import type { ResourceType } from '../../types/earthlytics';

export function ResourceAuditView({ mode }: { mode: ResourceType | 'data_manager' }) {
  const { buildings, logs, tasks, roleMode, addOrUpdateAuditLog, bulkImportLogs, showToast } = useEarthlytics();
  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const [selectedMonth, setSelectedMonth] = useState<string>(months[months.length - 1] || '2026-12');
  const [resourceFilter, setResourceFilter] = useState<ResourceType>(mode === 'data_manager' ? 'electricity' : mode);

  // Add / edit log form
  const [formBuildingId, setFormBuildingId] = useState(buildings[0]?.id || 'adm');
  const [formMonth, setFormMonth] = useState('2026-12');
  const [formResource, setFormResource] = useState<ResourceType>(mode === 'data_manager' ? 'electricity' : mode);
  const [formValue, setFormValue] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const activeResource: ResourceType = mode === 'data_manager' ? resourceFilter : mode;
  const unit = activeResource === 'electricity' ? 'kWh' : activeResource === 'water' ? 'kL' : 'kg';
  const barColor = activeResource === 'electricity' ? '#d99b26' : activeResource === 'water' ? '#145b68' : '#1b4d3a';

  const chartData = useMemo(
    () =>
      buildings.map((b) => {
        const entry = logs.find(
          (l) => l.buildingId === b.id && l.month === selectedMonth && l.resource === activeResource
        );
        return { code: b.code, name: b.name, value: entry?.value ?? 0, isConcept: Boolean(b.isConcept) };
      }),
    [buildings, logs, selectedMonth, activeResource]
  );

  const totalForMonth = chartData.reduce((sum, d) => sum + d.value, 0);

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(formValue);
    if (!Number.isFinite(numeric) || numeric < 0) {
      showToast('Enter a valid non-negative reading');
      return;
    }
    const targetUnit = formResource === 'electricity' ? 'kWh' : formResource === 'water' ? 'kL' : 'kg';
    await addOrUpdateAuditLog({
      buildingId: formBuildingId,
      month: formMonth,
      resource: formResource,
      value: numeric,
      unit: targetUnit,
      notes: formNotes.trim() || 'Manual admin audit log',
      verified: !buildings.find((b) => b.id === formBuildingId)?.isConcept,
    });
    setFormValue('');
    setFormNotes('');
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
    } catch (err) {
      setImportStatus(
        err instanceof Error && err.message
          ? err.message
          : 'Could not parse file. Upload a valid .csv or .xlsx workbook.'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a] capitalize">
            {mode === 'data_manager' ? 'Resource Data Manager' : `${mode} Audit`}
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Period {selectedMonth} · Total{' '}
            <span className="font-mono-tabular font-semibold text-[#10201a]">
              {totalForMonth.toLocaleString()} {unit}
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
                  onClick={() => setResourceFilter(r)}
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
            onClick={() => {
              void exportAuditExcel(buildings, logs, tasks)
                .then(() => showToast('Downloaded Excel Workbook'))
                .catch(() => showToast('Could not generate Excel workbook'));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {/* Building Comparison Bar Chart */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-[#10201a] capitalize">
            {activeResource} by Campus Building ({unit})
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

      {/* Manage Mode Controls: Log Reading + CSV/Excel Import */}
      {roleMode === 'manage' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <form onSubmit={handleLogSubmit} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <Plus className="w-4 h-4 text-[#1b4d3a]" /> Add or Update Audit Reading
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <select
                value={formBuildingId}
                onChange={(e) => setFormBuildingId(e.target.value)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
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
              />
              <select
                value={formResource}
                onChange={(e) => setFormResource(e.target.value as ResourceType)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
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
                placeholder="Reading value"
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
              />
            </div>
            <input
              type="text"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Optional meter note or verification reference"
              className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
            >
              Save Audit Log
            </button>
          </form>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#10201a] mb-2">
                <Upload className="w-4 h-4 text-[#145b68]" /> Bulk CSV / Excel Import
              </div>
              <p className="text-xs text-[#52635b] leading-relaxed">
                Upload a <span className="font-mono-tabular">.csv</span> or <span className="font-mono-tabular">.xlsx</span> spreadsheet with columns{' '}
                <span className="font-mono-tabular text-[#10201a]">BuildingCode, Month, Resource, Value, Notes</span>.
                Values are validated before merging into live charts.
              </p>
            </div>
            <label className="inline-flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[#1b4d3a]/40 bg-[#f6f8f5] rounded-lg text-xs font-semibold text-[#1b4d3a] hover:bg-[#e8efe9] cursor-pointer">
              <Upload className="w-4 h-4" /> Choose CSV or Excel Workbook
              <input type="file" accept=".csv,.xlsx" onChange={handleFileImport} className="sr-only" />
            </label>
            {importStatus && <div className="text-xs text-[#10201a] bg-[#e8efe9] px-3 py-2 rounded">{importStatus}</div>}
          </div>
        </div>
      )}

      {/* Readings Table */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#d9e2dc] bg-[#f6f8f5] text-[11px] font-semibold text-[#52635b]">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Building</th>
                <th className="py-3 px-4 text-right">Reading ({unit})</th>
                <th className="py-3 px-4">Record Type</th>
                <th className="py-3 px-4">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee] text-xs">
              {buildings.map((b) => {
                const entry = logs.find(
                  (l) => l.buildingId === b.id && l.month === selectedMonth && l.resource === activeResource
                );
                return (
                  <tr key={b.id} className="hover:bg-[#f6f8f5]/70">
                    <td className="py-2.5 px-4 font-mono-tabular font-bold text-[#10201a]">{b.code}</td>
                    <td className="py-2.5 px-4 font-medium text-[#10201a]">{b.name}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[#10201a]">
                      {(entry?.value ?? 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-[#52635b]">
                      {b.isConcept ? 'Concept estimate' : b.isNearCampusRef ? 'Near-campus ref' : 'Verified baseline'}
                    </td>
                    <td className="py-2.5 px-4 text-[#52635b]">{entry?.notes || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
