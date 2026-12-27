import { useMemo, useState } from 'react';
import {
  Check,
  CloudOff,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Inbox,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { formatGeoTag } from '../../lib/evidenceStorage';
import {
  buildUnifiedReviewInbox,
  filterReviewInbox,
  summarizeReviewCounts,
  type ReviewFilterKind,
  type ReviewFilterStatus,
  type ReviewInboxItem,
} from '../../lib/reviewQueue';

const KIND_LABELS: Record<ReviewInboxItem['kind'], string> = {
  qr_scan: 'QR Field Log',
  bill_scan: 'Scanned Bill',
  change_record: 'Before / After Change',
};

export function FacultyReviewInbox() {
  const {
    buildings,
    fieldReadings,
    changeRecords,
    reviewFieldReading,
    reviewChangeRecord,
    roleMode,
    isAdminVerified,
    setAccessModalOpen,
    offlineQueue,
    isOnline,
    syncingOfflineQueue,
    syncOfflineQueueNow,
  } = useEarthlytics();

  const [statusFilter, setStatusFilter] = useState<ReviewFilterStatus>('pending');
  const [kindFilter, setKindFilter] = useState<ReviewFilterKind>('all');
  const [noteByKey, setNoteByKey] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');

  const buildingCodeById = useMemo(
    () => Object.fromEntries(buildings.map((b) => [b.id, b.code])),
    [buildings]
  );

  const allItems = useMemo(
    () => buildUnifiedReviewInbox(fieldReadings, changeRecords, buildingCodeById),
    [buildingCodeById, changeRecords, fieldReadings]
  );

  const counts = useMemo(() => summarizeReviewCounts(allItems), [allItems]);
  const visibleItems = useMemo(
    () => filterReviewInbox(allItems, statusFilter, kindFilter),
    [allItems, kindFilter, statusFilter]
  );

  const canApprove = isAdminVerified || roleMode === 'manage';

  const handleDecision = async (item: ReviewInboxItem, decision: 'approved' | 'rejected') => {
    setBusyKey(item.key);
    const note = noteByKey[item.key] || '';
    try {
      if (item.kind === 'change_record') {
        await reviewChangeRecord(item.id, decision, note);
      } else {
        await reviewFieldReading(item.id, decision, note);
      }
      setNoteByKey((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Faculty Review Inbox</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Single verification queue combining student QR meter logs, OCR utility bills, and before-and-after conservation records for NAAC sign-off.
          </p>
        </div>

        {!canApprove && (
          <button
            type="button"
            onClick={() => setAccessModalOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
          >
            Sign in / Switch to Manage Mode
          </button>
        )}
      </div>

      {/* Offline Queue Callout inside Review Inbox */}
      {offlineQueue.length > 0 && (
        <div className="bg-[#fef9e7] border border-[#e6ad3a]/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4a3208]">
          <div className="flex items-center gap-2.5">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              <strong>{offlineQueue.length} reading(s)</strong> were logged offline on this device and are queued to upload automatically once Wi-Fi returns.
            </span>
          </div>
          {isOnline && (
            <button
              type="button"
              disabled={syncingOfflineQueue}
              onClick={() => void syncOfflineQueueNow()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOfflineQueue ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          )}
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b]">Awaiting Faculty Review</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">{counts.pending}</div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            {counts.approved} approved · {counts.rejected} rejected
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b]">Pending QR Meter Logs</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">{counts.pendingQr}</div>
          <div className="text-[11px] text-[#52635b] mt-1">Student field meter scans</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b]">Pending Scanned Bills</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#145b68] mt-1">{counts.pendingBills}</div>
          <div className="text-[11px] text-[#52635b] mt-1">BESCOM / BWSSB / SWM</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b]">Pending Change Records</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#d99b26] mt-1">{counts.pendingChanges}</div>
          <div className="text-[11px] text-[#52635b] mt-1">Before &amp; after claims</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['pending', 'approved', 'rejected', 'all'] as ReviewFilterStatus[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer ${
                statusFilter === status
                  ? 'bg-[#1b4d3a] text-white'
                  : 'bg-[#f6f8f5] text-[#52635b] border border-[#d9e2dc] hover:text-[#10201a]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="review-kind-filter" className="font-semibold text-[#52635b]">
            Source:
          </label>
          <select
            id="review-kind-filter"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as ReviewFilterKind)}
            className="px-3 py-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
          >
            <option value="all">All Submissions</option>
            <option value="qr_scan">QR Field Logs</option>
            <option value="bill_scan">Scanned Utility Bills</option>
            <option value="change_record">Before/After Change Records</option>
          </select>
        </div>
      </div>

      {/* Unified Queue List */}
      {visibleItems.length === 0 ? (
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-8 text-center space-y-2">
          <Inbox className="w-8 h-8 text-[#9db0a5] mx-auto" />
          <h2 className="text-sm font-bold text-[#10201a]">No {statusFilter === 'all' ? '' : statusFilter} submissions here</h2>
          <p className="text-xs text-[#52635b] max-w-md mx-auto">
            New QR meter scans, utility bill uploads, and student before-and-after conservation records appear here for single-click approval.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const isPdf =
              item.evidenceMimeType === 'application/pdf' ||
              item.evidenceName?.toLowerCase().endsWith('.pdf');
            const isBusy = busyKey === item.key;

            return (
              <article
                key={item.key}
                className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  {/* Evidence Thumbnail / Icon */}
                  {item.evidenceUrl && !isPdf ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewUrl(item.evidenceUrl || null);
                        setPreviewTitle(`${item.title} (${item.periodLabel})`);
                      }}
                      className="w-16 h-16 shrink-0 rounded-lg border border-[#d9e2dc] overflow-hidden bg-[#f6f8f5] hover:border-[#1b4d3a] cursor-pointer"
                      title="Inspect meter/bill photo"
                    >
                      <img
                        src={item.evidenceUrl}
                        alt={`Evidence for ${item.title}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-12 h-12 shrink-0 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] flex items-center justify-center text-[#1b4d3a]">
                      {isPdf ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5 text-[#52635b]" />}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#52635b]">
                      <span className="font-semibold text-[#1b4d3a]">{KIND_LABELS[item.kind]}</span>
                      <span>·</span>
                      <span className="font-mono-tabular font-semibold text-[#10201a]">{item.buildingCode}</span>
                      <span>·</span>
                      <span className="capitalize">{item.resource}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">{item.periodLabel}</span>
                      <span>·</span>
                      <span
                        className={`font-semibold capitalize ${
                          item.approvalStatus === 'approved'
                            ? 'text-[#1b4d3a]'
                            : item.approvalStatus === 'rejected'
                              ? 'text-[#a63d32]'
                              : 'text-[#b45309]'
                        }`}
                      >
                        {item.approvalStatus}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#10201a]">{item.title}</h2>
                      <div className="font-mono-tabular text-sm font-bold text-[#10201a]">
                        {item.primaryMetric}
                        {item.secondaryMetric && (
                          <span className="text-xs font-normal text-[#52635b] ml-2">({item.secondaryMetric})</span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-[#52635b]">{item.notes}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-[#52635b]">
                      <span>Submitted by {item.submittedByName}</span>
                      {item.submittedAt && (
                        <span className="font-mono-tabular">{item.submittedAt.slice(0, 16).replace('T', ' ')}</span>
                      )}
                      {item.geoTag && (
                        <span className="inline-flex items-center gap-1 font-mono-tabular text-[#145b68]">
                          <MapPin className="w-3 h-3" /> {formatGeoTag(item.geoTag)}
                        </span>
                      )}
                      {item.evidenceUrl && isPdf && (
                        <a
                          href={item.evidenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#1b4d3a] underline"
                        >
                          Open PDF Bill <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {!item.evidenceUrl && item.hasEvidence && item.evidenceName && (
                        <span>Attachment: {item.evidenceName}</span>
                      )}
                    </div>

                    {item.reviewedNote && (
                      <div className="text-[11px] text-[#10201a] bg-[#f6f8f5] border border-[#edf2ee] rounded-md px-2.5 py-1.5 mt-1">
                        <strong>Reviewer Note{item.reviewedBy ? ` (${item.reviewedBy})` : ''}:</strong> {item.reviewedNote}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Controls */}
                {item.approvalStatus === 'pending' && canApprove && (
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0 lg:w-64">
                    <input
                      type="text"
                      value={noteByKey[item.key] || ''}
                      onChange={(e) => setNoteByKey((prev) => ({ ...prev, [item.key]: e.target.value }))}
                      placeholder="Optional verification note..."
                      aria-label={`Verification note for ${item.title}`}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                    />
                    <div className="flex items-center gap-2 w-full justify-end">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDecision(item, 'approved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDecision(item, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#fdf2f2] text-[#a63d32] border border-[#f5c2c0] rounded-lg hover:bg-[#fee2e2] disabled:opacity-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox for Photo Proof */}
      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Evidence photo preview"
          className="fixed inset-0 z-50 bg-[#10201a]/75 flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-white border border-[#d9e2dc] rounded-xl max-w-2xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#edf2ee] flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-[#10201a] truncate">{previewTitle}</span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                aria-label="Close evidence preview"
                className="p-1 text-[#52635b] hover:text-[#10201a] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#10201a] flex items-center justify-center max-h-[75vh]">
              <img src={previewUrl} alt={previewTitle} className="max-h-[75vh] w-auto object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
