import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { parseResourceImportFile } from '../../lib/exports';
import type { ResourceType } from '../../types/earthlytics';

type RowCheckStatus = 'ok' | 'duplicate' | 'spike' | 'invalid';

interface PreviewRow {
  rowId: number;
  buildingCode: string;
  buildingName: string | null;
  month: string;
  resource: ResourceType;
  value: number;
  notes: string;
  unit: 'kWh' | 'kL' | 'kg';
  status: RowCheckStatus;
  reason: string;
  selected: boolean;
}

const VALID_RESOURCES = new Set<ResourceType>(['electricity', 'water', 'waste']);
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function CsvMeterImportCard() {
  const { buildings, logs, bulkImportLogs, showToast } = useEarthlytics();
  const { t } = useTranslation();

  const [fileName, setFileName] = useState<string>('');
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [importing, setImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const buildingByCode = useMemo(() => {
    const map = new Map<string, (typeof buildings)[number]>();
    for (const b of buildings) map.set(b.code.toUpperCase(), b);
    return map;
  }, [buildings]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);
    try {
      const parsed = await parseResourceImportFile(file);
      if (parsed.length === 0) {
        setRows([]);
        setFileName('');
        setStatusMessage(t('importCsv.emptyRows'));
        return;
      }

      const preview: PreviewRow[] = parsed.map((raw, idx) => {
        const code = String(raw.buildingCode || '').trim().toUpperCase();
        const building = buildingByCode.get(code) ?? null;
        const month = String(raw.month || '').trim();
        const resource = String(raw.resource || '').trim().toLowerCase() as ResourceType;
        const value = Number(raw.value);
        const unit: 'kWh' | 'kL' | 'kg' =
          resource === 'electricity' ? 'kWh' : resource === 'water' ? 'kL' : 'kg';

        let status: RowCheckStatus = 'ok';
        let reason = t('importCsv.statusOk');

        if (!building) {
          status = 'invalid';
          reason = `Unknown code "${code}"`;
        } else if (!MONTH_RE.test(month)) {
          status = 'invalid';
          reason = `Invalid month "${month}"`;
        } else if (!VALID_RESOURCES.has(resource)) {
          status = 'invalid';
          reason = `Invalid resource "${raw.resource}"`;
        } else if (!Number.isFinite(value) || value < 0) {
          status = 'invalid';
          reason = 'Non-numeric or negative value';
        } else {
          const existing = logs.find(
            (l) => l.buildingId === building.id && l.month === month && l.resource === resource
          );
          const baseline =
            resource === 'electricity'
              ? building.baselineElectricityKwh
              : resource === 'water'
                ? building.baselineWaterKl
                : building.baselineWasteKg;

          if (existing) {
            status = 'duplicate';
            reason = `Replaces ${existing.value.toLocaleString()} ${unit}`;
          } else if (baseline > 0 && value > baseline * 1.3) {
            status = 'spike';
            reason = `+${Math.round(((value - baseline) / baseline) * 100)}% vs baseline`;
          }
        }

        return {
          rowId: idx + 1,
          buildingCode: code,
          buildingName: building?.shortName ?? null,
          month,
          resource,
          value,
          notes: raw.notes || '',
          unit,
          status,
          reason,
          selected: status !== 'invalid',
        };
      });

      setRows(preview);
      setFileName(file.name);
    } catch (err) {
      setRows([]);
      setFileName('');
      setStatusMessage(
        err instanceof Error && err.message
          ? err.message
          : 'Could not parse file. Upload a valid .csv or .xlsx workbook.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const counts = useMemo(() => {
    let valid = 0;
    let dups = 0;
    let spikes = 0;
    let invalid = 0;
    for (const r of rows) {
      if (r.status === 'invalid') invalid += 1;
      else if (r.status === 'duplicate') {
        dups += 1;
        valid += 1;
      } else if (r.status === 'spike') {
        spikes += 1;
        valid += 1;
      } else {
        valid += 1;
      }
    }
    return { valid, dups, spikes, invalid };
  }, [rows]);

  const rowsToCommit = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.selected &&
          r.status !== 'invalid' &&
          (!skipDuplicates || r.status !== 'duplicate')
      ),
    [rows, skipDuplicates]
  );

  const toggleRow = (rowId: number) => {
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId && r.status !== 'invalid'
          ? { ...r, selected: !r.selected }
          : r
      )
    );
  };

  const handleCommit = async () => {
    if (rowsToCommit.length === 0) return;
    setImporting(true);
    try {
      const count = await bulkImportLogs(
        rowsToCommit.map((r) => ({
          buildingCode: r.buildingCode,
          month: r.month,
          resource: r.resource,
          value: r.value,
          notes: r.notes || `Batch import (${fileName})`,
        }))
      );
      const msg = t('importCsv.importedToast', { count, file: fileName });
      setStatusMessage(msg);
      showToast(msg);
      setRows([]);
      setFileName('');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col gap-4">
      <div>
        <div className="flex items-center gap-2 text-sm font-bold text-[#10201a] mb-1">
          <FileSpreadsheet className="w-4 h-4 text-[#145b68]" />
          {t('importCsv.title')}
        </div>
        <p className="text-xs text-[#52635b] leading-relaxed">
          {t('importCsv.subtitle')}
        </p>
      </div>

      <label className="inline-flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[#1b4d3a]/40 bg-[#f6f8f5] rounded-lg text-xs font-semibold text-[#1b4d3a] hover:bg-[#e8efe9] cursor-pointer">
        <Upload className="w-4 h-4" />
        {fileName ? `${fileName} (${rows.length} rows)` : t('importCsv.chooseFile')}
        <input type="file" accept=".csv,.xlsx" onChange={handleFile} className="sr-only" />
      </label>

      {rows.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#10201a]">
              {t('importCsv.summaryLine', {
                valid: counts.valid,
                dups: counts.dups,
                spikes: counts.spikes,
                invalid: counts.invalid,
              })}
            </span>
            <label className="inline-flex items-center gap-1.5 text-[#52635b] cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="accent-[#1b4d3a]"
              />
              {t('importCsv.skipDuplicates')}
            </label>
          </div>

          <div className="max-h-56 overflow-auto border border-[#d9e2dc] rounded-lg">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="bg-[#f6f8f5] sticky top-0 border-b border-[#d9e2dc] text-[#52635b]">
                <tr>
                  <th className="py-2 px-2 w-8" />
                  <th className="py-2 px-2">{t('importCsv.colBuilding')}</th>
                  <th className="py-2 px-2">{t('importCsv.colMonth')}</th>
                  <th className="py-2 px-2">{t('importCsv.colResource')}</th>
                  <th className="py-2 px-2 text-right">{t('importCsv.colValue')}</th>
                  <th className="py-2 px-2">{t('importCsv.colStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {rows.map((r) => {
                  const skippedDup = skipDuplicates && r.status === 'duplicate';
                  return (
                    <tr
                      key={r.rowId}
                      className={
                        r.status === 'invalid'
                          ? 'bg-rose-50/70 text-rose-900'
                          : skippedDup
                            ? 'opacity-45 bg-[#f6f8f5]'
                            : ''
                      }
                    >
                      <td className="py-1.5 px-2">
                        <input
                          type="checkbox"
                          disabled={r.status === 'invalid' || skippedDup}
                          checked={r.selected && !skippedDup}
                          onChange={() => toggleRow(r.rowId)}
                          className="accent-[#1b4d3a]"
                        />
                      </td>
                      <td className="py-1.5 px-2 font-mono-tabular font-semibold">
                        {r.buildingCode}
                        {r.buildingName && (
                          <span className="font-sans font-normal text-[#52635b] ml-1">
                            {r.buildingName}
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 font-mono-tabular">{r.month}</td>
                      <td className="py-1.5 px-2 capitalize">{r.resource}</td>
                      <td className="py-1.5 px-2 text-right font-mono-tabular">
                        {Number.isFinite(r.value) ? `${r.value.toLocaleString()} ${r.unit}` : '—'}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        {r.status === 'ok' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> {r.reason}
                          </span>
                        )}
                        {r.status === 'duplicate' && (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <AlertTriangle className="w-3 h-3" /> {r.reason}
                          </span>
                        )}
                        {r.status === 'spike' && (
                          <span className="inline-flex items-center gap-1 text-orange-700 font-semibold">
                            <AlertTriangle className="w-3 h-3" /> {r.reason}
                          </span>
                        )}
                        {r.status === 'invalid' && (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                            <XCircle className="w-3 h-3" /> {r.reason}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setRows([]);
                setFileName('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#d9e2dc] rounded-lg text-[#52635b] hover:text-[#10201a] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> {t('importCsv.clearBtn')}
            </button>
            <button
              type="button"
              disabled={importing || rowsToCommit.length === 0}
              onClick={() => void handleCommit()}
              className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
            >
              {importing
                ? 'Importing...'
                : t('importCsv.commitBtn', { count: rowsToCommit.length })}
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="text-xs text-[#10201a] bg-[#e8efe9] px-3 py-2 rounded-lg">
          {statusMessage}
        </div>
      )}
    </div>
  );
}
