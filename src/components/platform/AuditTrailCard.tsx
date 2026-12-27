import { useMemo, useState } from 'react';
import { Download, History, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';

type TrailCategory = 'all' | 'approve' | 'reject' | 'import' | 'edit' | 'restore';

interface UnifiedTrailEvent {
  id: string;
  timestamp: string;
  action: string;
  entity: string;
  actor: string;
  summary: string;
  category: Exclude<TrailCategory, 'all'>;
}

function classifyAction(action: string, summary: string): Exclude<TrailCategory, 'all'> {
  const text = `${action} ${summary}`.toLowerCase();
  if (text.includes('reject')) return 'reject';
  if (text.includes('approv') || text.includes('verif')) return 'approve';
  if (text.includes('import') || text.includes('bulk') || text.includes('csv')) return 'import';
  if (text.includes('restore') || text.includes('backup') || text.includes('snapshot')) return 'restore';
  return 'edit';
}

function safeCsv(val: string): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function AuditTrailCard() {
  const { history, fieldReadings, changeRecords, showToast } = useEarthlytics();
  const { t } = useTranslation();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TrailCategory>('all');

  const events = useMemo<UnifiedTrailEvent[]>(() => {
    const out: UnifiedTrailEvent[] = [];

    for (const h of history) {
      out.push({
        id: `hist-${h.id}`,
        timestamp: h.timestamp || '',
        action: h.action,
        entity: h.entity,
        actor: h.actorName,
        summary: h.summary,
        category: classifyAction(h.action, h.summary),
      });
    }

    for (const r of fieldReadings) {
      if (r.approvalStatus === 'pending') continue;
      out.push({
        id: `fr-${r.id}`,
        timestamp: r.capturedAt || `${r.month}-28T12:00:00Z`,
        action: r.approvalStatus === 'approved' ? 'Reading Approved' : 'Reading Rejected',
        entity: `${r.buildingCode} · ${r.resource}`,
        actor: r.reviewedBy || 'Faculty Reviewer',
        summary: `${r.value.toLocaleString()} ${r.unit} (${r.month})${r.reviewedNote ? ` — ${r.reviewedNote}` : ''}`,
        category: r.approvalStatus === 'approved' ? 'approve' : 'reject',
      });
    }

    for (const c of changeRecords) {
      if (!c.approvalStatus || c.approvalStatus === 'pending') continue;
      out.push({
        id: `cr-${c.id}`,
        timestamp: c.updatedAt || '',
        action: c.approvalStatus === 'approved' ? 'Change Verified' : 'Change Rejected',
        entity: c.buildingId.toUpperCase(),
        actor: c.reviewedBy || c.ownerName,
        summary: `${c.title}${c.reviewedNote ? ` — ${c.reviewedNote}` : ''}`,
        category: c.approvalStatus === 'approved' ? 'approve' : 'reject',
      });
    }

    return out.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }, [changeRecords, fieldReadings, history]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (filter !== 'all' && e.category !== filter) return false;
      if (!q) return true;
      return (
        e.action.toLowerCase().includes(q) ||
        e.entity.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q)
      );
    });
  }, [events, filter, query]);

  const handleExportCsv = () => {
    const header = ['Timestamp', 'Category', 'Action', 'Entity', 'Actor', 'Summary'].join(',');
    const body = filtered.map((e) =>
      [e.timestamp, e.category, e.action, e.entity, e.actor, e.summary].map(safeCsv).join(',')
    );
    const blob = new Blob([[header, ...body].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} audit trail event(s)`);
  };

  const badgeClass = (cat: Exclude<TrailCategory, 'all'>) =>
    cat === 'approve'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : cat === 'reject'
        ? 'bg-rose-50 text-rose-800 border-rose-200'
        : cat === 'import'
          ? 'bg-sky-50 text-sky-800 border-sky-200'
          : cat === 'restore'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-[#f1f7f3] text-[#1b4d3a] border-[#dce8e0]';

  const tabs: Array<{ id: TrailCategory; label: string }> = [
    { id: 'all', label: t('trail.filterAll') },
    { id: 'approve', label: t('trail.filterApprove') },
    { id: 'reject', label: t('trail.filterReject') },
    { id: 'import', label: t('trail.filterImport') },
    { id: 'edit', label: t('trail.filterEdit') },
    { id: 'restore', label: t('trail.filterRestore') },
  ];

  return (
    <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#10201a] flex items-center gap-2">
            <History className="w-4 h-4 text-[#1b4d3a]" />
            {t('trail.title')}
          </h2>
          <p className="text-xs text-[#52635b] mt-0.5">{t('trail.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono-tabular text-[#52635b]">
            {t('trail.totalEvents', { count: filtered.length })}
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] disabled:opacity-45 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t('trail.exportCsv')}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#52635b] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('trail.searchPlaceholder')}
            className="w-full pl-8 pr-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#1b4d3a] text-white border-[#1b4d3a]'
                  : 'bg-[#f6f8f5] text-[#52635b] border-[#d9e2dc] hover:border-[#1b4d3a]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-[#edf2ee] rounded-xl divide-y divide-[#edf2ee] max-h-96 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#52635b]">{t('trail.empty')}</div>
        ) : (
          filtered.map((ev) => (
            <div key={ev.id} className="p-3.5 flex flex-wrap items-start justify-between gap-2 text-xs">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${badgeClass(ev.category)}`}>
                    {ev.category}
                  </span>
                  <span className="font-bold text-[#10201a]">{ev.action}</span>
                  <span className="text-[#52635b]">· {ev.entity}</span>
                  <span className="text-[#1b4d3a] font-medium">· {ev.actor}</span>
                </div>
                <p className="text-[#52635b] leading-relaxed">{ev.summary}</p>
              </div>
              <span className="font-mono-tabular text-[11px] text-[#52635b] shrink-0">
                {ev.timestamp ? ev.timestamp.slice(0, 16).replace('T', ' ') : '—'}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
