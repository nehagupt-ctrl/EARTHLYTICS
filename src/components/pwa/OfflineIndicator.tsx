import { CloudOff, RefreshCw } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

export function OfflineIndicator() {
  const { isOnline, offlineQueue, syncingOfflineQueue, syncOfflineQueueNow } = useEarthlytics();

  if (isOnline && offlineQueue.length === 0) return null;

  return (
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

      {isOnline && offlineQueue.length > 0 && (
        <button
          type="button"
          disabled={syncingOfflineQueue}
          onClick={() => void syncOfflineQueueNow()}
          className="inline-flex items-center gap-1.5 px-3 py-1 font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncingOfflineQueue ? 'animate-spin' : ''}`} />
          {syncingOfflineQueue ? 'Syncing...' : 'Sync Queue Now'}
        </button>
      )}
    </div>
  );
}
