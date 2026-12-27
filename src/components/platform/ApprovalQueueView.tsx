import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Image as ImageIcon,
  Lock,
  QrCode,
  RotateCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { ROLE_CONFIG } from '../../lib/rolePermissions';
import { ApprovalGovernancePanel } from './ApprovalGovernancePanel';

type QueueTab = 'readings' | 'changes';
type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

export function ApprovalQueueView() {
  const {
    roleMode,
    isAdminVerified,
    fieldReadings,
    reviewFieldReading,
    changeRecords,
    reviewChangeRecord,
    setAccessModalOpen,
    setActiveModule,
  } = useEarthlytics();

  const canApprove = ROLE_CONFIG[roleMode].canApproveSubmissions;
  const [tab, setTab] = useState<QueueTab>('readings');
  const [filter, setFilter] = useState<StatusFilter>(canApprove ? 'pending' : 'all');
  const [queryText, setQueryText] = useState('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const { t } = useTranslation();
  const [bulkBusy, setBulkBusy] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; title: string; subtitle: string; fileName?: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (!previewPhoto) return;
    setZoom(1);
    setRotation(0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewPhoto(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewPhoto]);

  const pendingReadingsCount = useMemo(
    () => fieldReadings.filter((r) => r.approvalStatus === 'pending').length,
    [fieldReadings]
  );
  const pendingChangesCount = useMemo(
    () => changeRecords.filter((c) => (c.approvalStatus ?? 'approved') === 'pending').length,
    [changeRecords]
  );

  const q = queryText.trim().toLowerCase();

  const visibleReadings = useMemo(
    () =>
      fieldReadings.filter((r) => {
        if (filter !== 'all' && r.approvalStatus !== filter) return false;
        if (!q) return true;
        return `${r.buildingCode} ${r.resource} ${r.submittedByName} ${r.month} ${r.notes || ''}`
          .toLowerCase()
          .includes(q);
      }),
    [fieldReadings, filter, q]
  );

  const visibleChanges = useMemo(
    () =>
      changeRecords.filter((c) => {
        const st = c.approvalStatus ?? 'approved';
        if (filter !== 'all' && st !== filter) return false;
        if (!q) return true;
        return `${c.title} ${c.buildingId} ${c.resource} ${c.submittedByName || c.ownerName} ${c.actionSummary}`
          .toLowerCase()
          .includes(q);
      }),
    [changeRecords, filter, q]
  );

  const handleBulkApprove = async () => {
    if (!canApprove || bulkBusy) return;
    setBulkBusy(true);
    try {
      if (tab === 'readings') {
        const pending = fieldReadings.filter((r) => r.approvalStatus === 'pending');
        for (const r of pending) {
          await reviewFieldReading(r.id, 'approved');
        }
      } else {
        const pending = changeRecords.filter((c) => (c.approvalStatus ?? 'approved') === 'pending');
        for (const c of pending) {
          await reviewChangeRecord(c.id, 'approved', notesById[c.id] || 'Bulk approved by Admin');
        }
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows =
      tab === 'readings'
        ? [
            ['ID', 'Building', 'Resource', 'Month', 'Value', 'Unit', 'Source', 'Submitted By', 'Status', 'Notes'],
            ...visibleReadings.map((r) => [
              r.id, r.buildingCode, r.resource, r.month, r.value, r.unit, r.source, r.submittedByName, r.approvalStatus, r.notes || '',
            ]),
          ]
        : [
            ['ID', 'Title', 'Building', 'Resource', 'Before', 'After', 'Unit', 'Submitted By', 'Status', 'Review Note'],
            ...visibleChanges.map((c) => [
              c.id, c.title, c.buildingId.toUpperCase(), c.resource, c.beforeValue, c.afterValue, c.unit, c.submittedByName || c.ownerName, c.approvalStatus ?? 'approved', c.reviewedNote || '',
            ]),
          ];
    const blob = new Blob([rows.map((r) => r.map(csvEscape).join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-${tab}-queue.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusTone = (status: 'pending' | 'approved' | 'rejected') => {
    if (status === 'approved') return 'text-[#15803d]';
    if (status === 'rejected') return 'text-[#a63d32]';
    return 'text-[#b45309]';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#52635b]">
            {canApprove
              ? `Admin Review Center · ${isAdminVerified ? 'Cloud Sync Active' : 'Local Session Review'}`
              : 'Submission Tracker · Read-Only View'}
          </p>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">
            {canApprove ? t('platform.approvals.titleAdmin') : t('platform.approvals.titleReadOnly')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canApprove &&
            ((tab === 'readings' ? pendingReadingsCount : pendingChangesCount) > 0) && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkApprove()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {bulkBusy
                  ? 'Approving...'
                  : t('platform.approvals.approveAll', {
                      count: tab === 'readings' ? pendingReadingsCount : pendingChangesCount,
                    })}
              </button>
            )}
          {canApprove && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t('platform.approvals.exportCsv')}
            </button>
          )}
          {roleMode === 'explore' && (
            <button
              type="button"
              onClick={() => setActiveModule('qr_log')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              Submit New Reading
            </button>
          )}
          {!canApprove && (
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#1b4d3a]" />
              Switch to Admin
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">{t('platform.approvals.pendingReadings')}</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#b45309] mt-1">{pendingReadingsCount}</div>
          <div className="text-[11px] text-[#52635b] mt-0.5">From QR logs &amp; bill scans</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">{t('platform.approvals.pendingChanges')}</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#b45309] mt-1">{pendingChangesCount}</div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Before/after student records</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">{t('platform.approvals.accessLevel')}</div>
          <div className="text-lg font-bold text-[#10201a] mt-1">{ROLE_CONFIG[roleMode].shortLabel}</div>
          <div className="text-[11px] text-[#52635b] mt-0.5">
            {canApprove ? 'Can approve, reject & publish' : 'Cannot approve or modify records'}
          </div>
        </div>
      </div>

      {!canApprove && (
        <div className="rounded-xl border border-[#e6ad3a]/45 bg-[#fefce8] px-4 py-3 text-xs text-[#524317] flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            You are viewing in <strong>{ROLE_CONFIG[roleMode].shortLabel}</strong> mode. Only Admins can approve or reject pending items.
          </span>
        </div>
      )}

      {/* Tabs & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#d9e2dc] rounded-xl p-3">
        <div className="inline-flex p-0.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
          <button
            type="button"
            onClick={() => setTab('readings')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'readings' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
            }`}
          >
            {t('platform.approvals.readingsTab', { count: fieldReadings.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab('changes')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'changes' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
            }`}
          >
            {t('platform.approvals.changesTab', { count: changeRecords.length })}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[240px]">
          <div className="relative flex-1 max-w-xs min-w-[170px]">
            <Search className="w-3.5 h-3.5 text-[#9db0a5] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search block, resource, name..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </div>
          <div className="inline-flex p-0.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`px-2.5 py-1 text-xs font-semibold capitalize rounded-md cursor-pointer ${
                  filter === st ? 'bg-[#1b4d3a] text-[#facc15]' : 'text-[#52635b] hover:text-[#10201a]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Field Readings List */}
      {tab === 'readings' && (
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          {visibleReadings.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <ClipboardCheck className="w-7 h-7 mx-auto text-[#9db0a5]" />
              <div className="text-sm font-semibold text-[#10201a]">No {filter === 'all' ? '' : filter} field readings</div>
              <p className="text-xs text-[#52635b]">
                Student QR logs and utility bill submissions will appear here for faculty review.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#edf2ee]">
              {visibleReadings.map((r) => (
                <div key={r.id} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 flex items-start gap-3">
                    {(r.photoDataUrl || r.photoUrl) ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPhoto({
                            src: (r.photoDataUrl || r.photoUrl)!,
                            title: `${r.buildingCode} · ${r.value.toLocaleString()} ${r.unit} (${r.resource})`,
                            subtitle: `Submitted by ${r.submittedByName} · Period ${r.month}`,
                            fileName: r.photoFileName || `${r.buildingCode}_${r.month}.jpg`,
                          })
                        }
                        className="shrink-0 w-14 h-14 rounded-lg overflow-hidden border border-[#d9e2dc] hover:border-[#1b4d3a] cursor-pointer"
                        aria-label={`Inspect meter photo for ${r.buildingCode}`}
                      >
                        <img src={(r.photoDataUrl || r.photoUrl)!} alt={`Proof for ${r.buildingCode}`} className="w-full h-full object-cover" />
                      </button>
                    ) : r.hasPhotoProof ? (
                      <div className="shrink-0 w-12 h-12 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] flex items-center justify-center text-[#52635b]" title={r.photoFileName || 'Photo metadata logged'}>
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#10201a]">{r.buildingCode}</span>
                        <span className="text-[#9db0a5]">·</span>
                        <span className="capitalize text-[#52635b]">{r.resource}</span>
                        <span className="text-[#9db0a5]">·</span>
                        <span className="font-mono-tabular font-bold text-[#10201a]">
                          {r.value.toLocaleString()} {r.unit}
                        </span>
                        <span className="text-[#9db0a5]">·</span>
                        <span className={`font-semibold capitalize ${statusTone(r.approvalStatus)}`}>
                          {r.approvalStatus}
                        </span>
                      </div>
                      <div className="text-xs text-[#52635b]">
                        Period {r.month} · Submitted by <span className="text-[#10201a] font-medium">{r.submittedByName}</span> via{' '}
                        {r.source.replace('_', ' ')}
                        {r.photoDataUrl ? ' · Click photo to inspect' : r.hasPhotoProof ? ' · Photo metadata logged' : ''}
                      </div>
                      {r.notes && <p className="text-xs text-[#3b5146]">{r.notes}</p>}
                    </div>
                  </div>

                  {canApprove && r.approvalStatus === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void reviewFieldReading(r.id, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve &amp; Publish
                      </button>
                      <button
                        type="button"
                        onClick={() => void reviewFieldReading(r.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#d9e2dc] text-[#a63d32] hover:bg-[#fee2e2]/40 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}

                  {!canApprove && r.approvalStatus === 'pending' && (
                    <span className="inline-flex items-center gap-1 text-xs text-[#b45309] font-medium">
                      <Clock className="w-3.5 h-3.5" /> Awaiting admin review
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Before/After Change Proposals */}
      {tab === 'changes' && (
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          {visibleChanges.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <ClipboardCheck className="w-7 h-7 mx-auto text-[#9db0a5]" />
              <div className="text-sm font-semibold text-[#10201a]">No {filter === 'all' ? '' : filter} change proposals</div>
              <p className="text-xs text-[#52635b]">
                Before-and-after records logged in Audit Workflow or Impact Studio show up here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#edf2ee]">
              {visibleChanges.map((c) => {
                const status = c.approvalStatus ?? 'approved';
                return (
                  <div key={c.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#10201a] text-sm">{c.title}</span>
                          <span className={`font-semibold capitalize ${statusTone(status)}`}>{status}</span>
                        </div>
                        <div className="text-xs text-[#52635b] font-mono-tabular">
                          {c.buildingId.toUpperCase()} · {c.resource} · {c.beforeValue.toLocaleString()} → {c.afterValue.toLocaleString()} {c.unit}
                          {' · '}Submitted by {c.submittedByName || c.ownerName}
                        </div>
                        <p className="text-xs text-[#3b5146]">{c.actionSummary}</p>
                        {c.reviewedNote && (
                          <p className="text-[11px] text-[#52635b]">
                            Review note ({c.reviewedBy || 'Admin'}): {c.reviewedNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {canApprove && status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#edf2ee]">
                        <input
                          type="text"
                          placeholder="Optional review note (e.g., Verified against BESCOM bill)"
                          value={notesById[c.id] || ''}
                          onChange={(e) => setNotesById((prev) => ({ ...prev, [c.id]: e.target.value }))}
                          className="flex-1 min-w-[220px] px-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => void reviewChangeRecord(c.id, 'approved', notesById[c.id] || '')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewChangeRecord(c.id, 'rejected', notesById[c.id] || '')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#d9e2dc] text-[#a63d32] hover:bg-[#fee2e2]/40 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#10201a]/82 flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d9e2dc] max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-[#edf2ee] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#10201a] truncate">{previewPhoto.title}</div>
                <div className="text-xs text-[#52635b] truncate">
                  {previewPhoto.subtitle} · {t('platform.approvals.compressedTag')}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.75).toFixed(2))))}
                  disabled={zoom <= 1}
                  title={t('platform.approvals.zoomOut')}
                  aria-label={t('platform.approvals.zoomOut')}
                  className="p-1.5 rounded-lg border border-[#d9e2dc] hover:bg-[#f6f8f5] text-[#10201a] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="font-mono-tabular text-[11px] font-semibold text-[#52635b] min-w-[36px] text-center">
                  {zoom}x
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.75).toFixed(2))))}
                  disabled={zoom >= 2.5}
                  title={t('platform.approvals.zoomIn')}
                  aria-label={t('platform.approvals.zoomIn')}
                  className="p-1.5 rounded-lg border border-[#d9e2dc] hover:bg-[#f6f8f5] text-[#10201a] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((rot) => (rot + 90) % 360)}
                  title={t('platform.approvals.rotate')}
                  aria-label={t('platform.approvals.rotate')}
                  className="p-1.5 rounded-lg border border-[#d9e2dc] hover:bg-[#f6f8f5] text-[#10201a] cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <a
                  href={previewPhoto.src}
                  download={previewPhoto.fileName || 'meter-proof.jpg'}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('platform.approvals.downloadPhoto')}
                  aria-label={t('platform.approvals.downloadPhoto')}
                  className="p-1.5 rounded-lg border border-[#d9e2dc] hover:bg-[#f6f8f5] text-[#1b4d3a]"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="p-1.5 rounded-lg hover:bg-[#f6f8f5] text-[#52635b] cursor-pointer"
                  aria-label={t('platform.approvals.closePreview')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#f6f8f5] overflow-auto max-h-[72vh] flex items-center justify-center">
              <img
                src={previewPhoto.src}
                alt={previewPhoto.title}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                }}
                className="max-h-[65vh] w-auto rounded-lg border border-[#d9e2dc] transition-transform duration-200"
              />
            </div>
          </div>
        </div>
      )}

      <ApprovalGovernancePanel />
    </div>
  );
}
