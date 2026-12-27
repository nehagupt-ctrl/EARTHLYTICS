import { useState } from 'react';
import {
  AlertCircle,
  Camera,
  CloudOff,
  ListChecks,
  MapPin,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

export function OfflineIndicator() {
  const {
    isOnline,
    offlineQueue,
    syncingOfflineQueue,
    syncOfflineQueueNow,
    removeOfflineQueueItem,
  } = useEarthlytics();
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (isOnline && offlineQueue.length === 0 && !drawerOpen) return null;

  return (
    <>
      {( !isOnline || offlineQueue.length > 0 ) && (
        <div
          role="status"
          aria-live="polite"
          className={`border-b px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-3 ${
            !isOnline
              ? 'bg-[#fef9e7] border-[#e6ad3a]/70 text-[#4a3208]'
              : 'bg-[#eef6f1] border-[#b9d7c5] text-[#1b4d3a]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span className="font-medium">
              {!isOnline
                ? `Offline mode active${offlineQueue.length > 0 ? ` — ${offlineQueue.length} QR reading(s) queued to sync when Wi-Fi returns.` : ' — QR meter logs will save locally and sync once reconnected.'}`
                : `${offlineQueue.length} offline meter reading(s) waiting to sync to Earthlytics.`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
              >
                <ListChecks className="w-3.5 h-3.5" />
                View Queue ({offlineQueue.length})
              </button>
            )}
            {isOnline && offlineQueue.length > 0 && (
              <button
                type="button"
                disabled={syncingOfflineQueue}
                onClick={() => void syncOfflineQueueNow()}
                className="inline-flex items-center gap-1.5 px-3 py-1 font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingOfflineQueue ? 'animate-spin' : ''}`} />
                {syncingOfflineQueue ? 'Syncing...' : 'Sync Queue Now'}
              </button>
            )}
          </div>
        </div>
      )}

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Offline Sync Queue"
        >
          <div
            className="w-full max-w-md bg-white border-l border-[#d9e2dc] h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#d9e2dc] flex items-center justify-between gap-3 bg-[#f6f8f5]">
              <div>
                <h2 className="text-sm font-bold text-[#10201a]">Offline Field Sync Queue</h2>
                <p className="text-[11px] text-[#52635b] mt-0.5">
                  {offlineQueue.length} item(s) saved on this device ·{' '}
                  {isOnline ? 'Connection online' : 'Waiting for signal'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#52635b] hover:text-[#10201a] hover:bg-[#eef6f1] cursor-pointer"
                aria-label="Close offline queue drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {offlineQueue.length === 0 ? (
                <div className="text-center py-12 text-xs text-[#52635b]">
                  All queued field readings are synced.
                </div>
              ) : (
                offlineQueue.map((item) => (
                  <div
                    key={item.queueId}
                    className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#1b4d3a] text-[#facc15]">
                            {item.buildingCode}
                          </span>
                          <span className="text-xs font-bold text-[#10201a] capitalize">
                            {item.resource}
                          </span>
                          <span className="font-mono-tabular text-xs font-semibold text-[#1b4d3a]">
                            {item.value.toLocaleString()} {item.unit}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
                          Month {item.month} · {item.source.replace('_', ' ')} · Retries: {item.retryCount}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeOfflineQueueItem(item.queueId)}
                        className="p-1.5 text-[#a63d32] hover:bg-[#fee2e2] rounded-lg cursor-pointer shrink-0"
                        title="Discard queued reading"
                        aria-label={`Discard ${item.buildingCode} reading`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {item.notes && (
                      <p className="text-[11px] text-[#52635b] leading-snug">{item.notes}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52635b]">
                      {item.photoDataUrl && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1b4d3a]">
                          <Camera className="w-3 h-3" /> Proof photo attached
                        </span>
                      )}
                      {item.geoTag && (
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          <MapPin className="w-3 h-3" />
                          {item.geoTag.lat.toFixed(4)}, {item.geoTag.lng.toFixed(4)}
                        </span>
                      )}
                    </div>

                    {item.lastError && (
                      <div className="flex items-start gap-1.5 text-[11px] text-[#a63d32] bg-[#fee2e2] px-2.5 py-1.5 rounded-lg">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{item.lastError}</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-[#d9e2dc] bg-[#f6f8f5] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg text-[#10201a] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!isOnline || syncingOfflineQueue || offlineQueue.length === 0}
                onClick={() => void syncOfflineQueueNow()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingOfflineQueue ? 'animate-spin' : ''}`} />
                {syncingOfflineQueue ? 'Syncing...' : 'Retry Sync All'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
