import { useRef, useState, type ChangeEvent } from 'react';
import { Database, Download, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type {
  AuditAssumptions,
  CampusSettings,
  ConservationTask,
  EwasteManifest,
  Intervention,
  Scope3MobilityLog,
} from '../../types/earthlytics';

interface BackupPayload {
  format: 'earthlytics_snapshot_v1';
  exportedAt: string;
  campusName: string;
  settings?: Partial<CampusSettings>;
  auditAssumptions?: Partial<AuditAssumptions>;
  logs?: Array<{
    buildingId: string;
    month: string;
    resource: 'electricity' | 'water' | 'waste';
    value: number;
    notes?: string;
  }>;
  tasks?: ConservationTask[];
  interventions?: Intervention[];
  ewasteManifests?: EwasteManifest[];
  scope3Mobility?: Scope3MobilityLog[];
}

export function BackupRestoreCard() {
  const {
    buildings,
    logs,
    tasks,
    interventions,
    ewasteManifests,
    scope3Mobility,
    settings,
    auditAssumptions,
    bulkImportLogs,
    addTask,
    addIntervention,
    addEwasteManifest,
    addMobilityLog,
    updateSettings,
    updateAuditAssumptions,
    showToast,
  } = useEarthlytics();
  const { t } = useTranslation();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleExport = () => {
    const payload: BackupPayload = {
      format: 'earthlytics_snapshot_v1',
      exportedAt: new Date().toISOString(),
      campusName: settings.campusName,
      settings,
      auditAssumptions,
      logs: logs.map((l) => ({
        buildingId: l.buildingId,
        month: l.month,
        resource: l.resource,
        value: l.value,
        notes: l.notes,
      })),
      tasks,
      interventions,
      ewasteManifests,
      scope3Mobility,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `earthlytics-backup-${dateSlug}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('backup.exportToast'));
    setStatus({
      ok: true,
      text: `${t('backup.exportToast')} (${dateSlug})`,
    });
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<BackupPayload>;
      if (!parsed || typeof parsed !== 'object' || parsed.format !== 'earthlytics_snapshot_v1') {
        throw new Error('Invalid snapshot format');
      }

      if (parsed.settings && typeof parsed.settings === 'object') {
        updateSettings(parsed.settings);
      }
      if (parsed.auditAssumptions && typeof parsed.auditAssumptions === 'object') {
        updateAuditAssumptions(parsed.auditAssumptions);
      }

      let logsCount = 0;
      if (Array.isArray(parsed.logs) && parsed.logs.length > 0) {
        const codeById = new Map(buildings.map((b) => [b.id, b.code]));
        const importRows = parsed.logs
          .map((l) => ({
            buildingCode: codeById.get(l.buildingId) || l.buildingId.toUpperCase(),
            month: String(l.month || ''),
            resource: l.resource,
            value: Number(l.value),
            notes: l.notes,
          }))
          .filter(
            (r) =>
              /^\d{4}-\d{2}$/.test(r.month) &&
              ['electricity', 'water', 'waste'].includes(r.resource) &&
              Number.isFinite(r.value) &&
              r.value >= 0
          );
        if (importRows.length > 0) {
          logsCount = await bulkImportLogs(importRows);
        }
      }

      const existingTaskTitles = new Set(tasks.map((item) => item.title.toLowerCase()));
      let tasksCount = 0;
      if (Array.isArray(parsed.tasks)) {
        for (const item of parsed.tasks) {
          if (item?.title && !existingTaskTitles.has(item.title.toLowerCase())) {
            await addTask({
              title: item.title,
              buildingId: item.buildingId || 'adm',
              departmentCode: item.departmentCode || 'ENV',
              priority: item.priority || 'medium',
              status: item.status || 'planned',
              ownerName: item.ownerName || 'Campus Team',
              estimatedSavings: item.estimatedSavings || '',
              dueDate: item.dueDate || '2027-03-31',
            });
            tasksCount += 1;
          }
        }
      }

      const existingUpgradeTitles = new Set(interventions.map((item) => item.title.toLowerCase()));
      let upgradesCount = 0;
      if (Array.isArray(parsed.interventions)) {
        for (const item of parsed.interventions) {
          if (item?.title && !existingUpgradeTitles.has(item.title.toLowerCase())) {
            await addIntervention({
              title: item.title,
              buildingId: item.buildingId || 'adm',
              category: item.category || 'energy',
              status: item.status || 'proposed',
              beforeMetric: item.beforeMetric || '',
              afterMetric: item.afterMetric || '',
              annualSavingInr: Number(item.annualSavingInr) || 0,
              co2SavedKg: Number(item.co2SavedKg) || 0,
            });
            upgradesCount += 1;
          }
        }
      }

      const existingManifests = new Set(ewasteManifests.map((m) => m.manifestCode));
      if (Array.isArray(parsed.ewasteManifests)) {
        for (const m of parsed.ewasteManifests) {
          if (m?.manifestCode && !existingManifests.has(m.manifestCode)) {
            addEwasteManifest({
              manifestCode: m.manifestCode,
              buildingId: m.buildingId || 'adm',
              category: m.category || 'desktops_monitors',
              weightKg: Number(m.weightKg) || 0,
              recyclerName: m.recyclerName || 'Authorized Recycler',
              form6Status: m.form6Status || 'logged',
              disposalDate: m.disposalDate || new Date().toISOString().slice(0, 10),
              hazardousRecoveryNote: m.hazardousRecoveryNote,
            });
          }
        }
      }

      const existingMobility = new Set(
        scope3Mobility.map((m) => `${m.month}-${m.mode}-${m.participants}`)
      );
      if (Array.isArray(parsed.scope3Mobility)) {
        for (const m of parsed.scope3Mobility) {
          const key = `${m.month}-${m.mode}-${m.participants}`;
          if (m?.month && m?.mode && !existingMobility.has(key)) {
            addMobilityLog({
              month: m.month,
              mode: m.mode,
              participants: Number(m.participants) || 0,
              tripsPerWeek: Number(m.tripsPerWeek) || 0,
              avgDistanceKm: Number(m.avgDistanceKm) || 0,
              notes: m.notes,
            });
          }
        }
      }

      const msg = t('backup.importSuccess', {
        logs: logsCount,
        tasks: tasksCount,
        upgrades: upgradesCount,
      });
      setStatus({ ok: true, text: msg });
      showToast(msg);
    } catch {
      const msg = t('backup.importError');
      setStatus({ ok: false, text: msg });
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#eef6f1] text-[#1b4d3a] flex items-center justify-center shrink-0">
          <Database className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#10201a]">{t('backup.title')}</h2>
          <p className="text-xs text-[#52635b] mt-0.5 leading-relaxed">{t('backup.subtitle')}</p>
          <p className="text-[11px] font-mono-tabular text-[#1b4d3a] mt-1.5 font-semibold">
            {t('backup.snapshotMeta', {
              logs: logs.length,
              tasks: tasks.length,
              upgrades: interventions.length,
              manifests: ewasteManifests.length,
            })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {t('backup.exportBtn')}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] disabled:opacity-60 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          {busy ? 'Restoring...' : t('backup.importBtn')}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleImport(e)}
          className="hidden"
          aria-label={t('backup.importBtn')}
        />
      </div>

      {status && (
        <div
          className={`flex items-start gap-2 text-xs px-3.5 py-2.5 rounded-lg border ${
            status.ok
              ? 'bg-[#eef6f1] border-[#b9d7c5] text-[#1b4d3a]'
              : 'bg-[#fee2e2] border-[#fca5a5] text-[#a63d32]'
          }`}
        >
          {status.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{status.text}</span>
        </div>
      )}
    </section>
  );
}
