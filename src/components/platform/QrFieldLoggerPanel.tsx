import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Check, CloudOff, Printer, QrCode, RefreshCw, X } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { PWAInstallButton } from '../PWAInstallButton';
import { buildQrDeepLinkUrl } from '../../lib/campusUpgrades';
import type { ResourceType } from '../../types/earthlytics';

const OFFLINE_QUEUE_KEY = 'earthlytics_offline_qr_queue_v1';

interface QueuedReading {
  localId: string;
  buildingId: string;
  buildingCode: string;
  resource: ResourceType;
  month: string;
  value: number;
  unit: 'kWh' | 'kL' | 'kg';
  notes: string;
  hasPhotoProof: boolean;
  photoFileName?: string;
  photoDataUrl?: string;
  queuedAt: string;
}

function loadOfflineQueue(): QueuedReading[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QueuedReading[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function compressPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxWidth = 640;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function QrFieldLoggerPanel() {
  const {
    buildings,
    fieldReadings,
    submitFieldReading,
    reviewFieldReading,
    runSpikeScan,
    roleMode,
    qrPresetBuildingCode,
    qrPresetResource,
  } = useEarthlytics();

  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const initialBuilding = useMemo(() => {
    if (qrPresetBuildingCode) {
      const match = nonConcept.find((b) => b.code.toUpperCase() === qrPresetBuildingCode);
      if (match) return match.id;
    }
    return nonConcept[0]?.id || 'adm';
  }, [nonConcept, qrPresetBuildingCode]);

  const [tab, setTab] = useState<'log' | 'stickers'>(qrPresetBuildingCode ? 'log' : 'stickers');
  const [stickerResource, setStickerResource] = useState<ResourceType>(qrPresetResource || 'electricity');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  // Mobile quick log form
  const [buildingId, setBuildingId] = useState(initialBuilding);
  const [resource, setResource] = useState<ResourceType>(qrPresetResource || 'electricity');
  const [month, setMonth] = useState('2026-12');
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  const isOnline = useOnlineStatus();
  const [photoName, setPhotoName] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<QueuedReading[]>(loadOfflineQueue);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // Ignore storage quota errors
    }
  }, [offlineQueue]);

  const unitForResource = resource === 'electricity' ? 'kWh' : resource === 'water' ? 'kL' : 'kg';

  useEffect(() => {
    let active = true;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    async function generateAll() {
      const next: Record<string, string> = {};
      for (const b of nonConcept) {
        const url = buildQrDeepLinkUrl(origin, b.code, stickerResource);
        try {
          next[b.id] = await QRCode.toDataURL(url, {
            width: 180,
            margin: 1,
            color: { dark: '#10201a', light: '#ffffff' },
          });
        } catch {
          // Ignore individual QR generation error
        }
      }
      if (active) setQrMap(next);
    }
    void generateAll();
    return () => {
      active = false;
    };
  }, [nonConcept, stickerResource]);

  const flushQueue = useCallback(async () => {
    if (!isOnline || syncingQueue || offlineQueue.length === 0) return;
    setSyncingQueue(true);
    const remaining: QueuedReading[] = [];
    let syncedCount = 0;
    try {
      for (const item of offlineQueue) {
        try {
          const entry = await submitFieldReading({
            buildingId: item.buildingId,
            buildingCode: item.buildingCode,
            resource: item.resource,
            month: item.month,
            value: item.value,
            unit: item.unit,
            notes: item.notes,
            hasPhotoProof: item.hasPhotoProof,
            photoFileName: item.photoFileName,
            photoDataUrl: item.photoDataUrl,
            source: 'qr_scan',
          });
          if (entry.approvalStatus === 'approved') {
            runSpikeScan();
          }
          syncedCount += 1;
        } catch {
          remaining.push(item);
        }
      }
      setOfflineQueue(remaining);
      if (syncedCount > 0) {
        setSubmittedMsg(`Synced ${syncedCount} queued offline reading(s).`);
      }
    } finally {
      setSyncingQueue(false);
    }
  }, [isOnline, offlineQueue, runSpikeScan, submitFieldReading, syncingQueue]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && !syncingQueue) {
      void flushQueue();
    }
  }, [flushQueue, isOnline, offlineQueue.length, syncingQueue]);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setPhotoError(null);
    if (!file) {
      setPhotoName('');
      setPhotoDataUrl('');
      return;
    }
    setPhotoName(file.name.slice(0, 100));
    try {
      const compressed = await compressPhotoFile(file);
      setPhotoDataUrl(compressed);
    } catch {
      setPhotoDataUrl('');
      setPhotoError('Attached filename, but preview compression failed.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittedMsg(null);
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return;
    const target = nonConcept.find((b) => b.id === buildingId);
    if (!target) return;

    if (!isOnline) {
      const queued: QueuedReading = {
        localId: `off-${Date.now()}`,
        buildingId: target.id,
        buildingCode: target.code,
        resource,
        month,
        value: num,
        unit: unitForResource,
        notes: notes.trim(),
        hasPhotoProof: Boolean(photoName || photoDataUrl),
        photoFileName: photoName || undefined,
        photoDataUrl: photoDataUrl || undefined,
        queuedAt: new Date().toISOString(),
      };
      setOfflineQueue((prev) => [queued, ...prev]);
      setValue('');
      setNotes('');
      setPhotoName('');
      setPhotoDataUrl('');
      setSubmittedMsg(`Saved ${num.toLocaleString()} ${unitForResource} for ${target.code} offline — it will auto-sync when online.`);
      return;
    }

    setSubmitting(true);
    try {
      const entry = await submitFieldReading({
        buildingId: target.id,
        buildingCode: target.code,
        resource,
        month,
        value: num,
        unit: unitForResource,
        notes: notes.trim(),
        hasPhotoProof: Boolean(photoName || photoDataUrl),
        photoFileName: photoName || undefined,
        photoDataUrl: photoDataUrl || undefined,
        source: 'qr_scan',
      });
      if (entry.approvalStatus === 'approved') {
        runSpikeScan();
      }
      setValue('');
      setNotes('');
      setPhotoName('');
      setPhotoDataUrl('');
      setSubmittedMsg(
        entry.approvalStatus === 'approved'
          ? `Recorded ${num.toLocaleString()} ${unitForResource} for ${target.code} (${month}).`
          : `Submitted ${num.toLocaleString()} ${unitForResource} for ${target.code} — awaiting faculty approval.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const pendingReadings = fieldReadings.filter((r) => r.approvalStatus === 'pending');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">QR-Code Field Logging</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Print QR stickers for meters, hostels, or compost bins so volunteers can scan on a phone and submit readings with proof.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton />
          <div className="flex items-center gap-1 p-1 bg-[#edf2ee] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('stickers')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'stickers' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
              }`}
            >
              QR Stickers
            </button>
            <button
              type="button"
              onClick={() => setTab('log')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'log' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
              }`}
            >
              Quick Meter Log
            </button>
          </div>
        </div>
      </div>

      {(!isOnline || offlineQueue.length > 0) && (
        <div className="rounded-xl border border-[#e6ad3a]/50 bg-[#fefce8] px-4 py-3 text-xs text-[#524317] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              {!isOnline
                ? 'Offline Field Mode active — new readings are safely queued on this device.'
                : `${offlineQueue.length} offline reading(s) ready to sync.`}
              {!isOnline && offlineQueue.length > 0 ? ` (${offlineQueue.length} queued)` : ''}
            </span>
          </div>
          {isOnline && offlineQueue.length > 0 && (
            <button
              type="button"
              disabled={syncingQueue}
              onClick={() => void flushQueue()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
              {syncingQueue ? 'Syncing...' : 'Sync Now'}
            </button>
          )}
        </div>
      )}

      {tab === 'stickers' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-semibold text-[#52635b]">Sticker Resource:</span>
              {(['electricity', 'water', 'waste'] as ResourceType[]).map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setStickerResource(res)}
                  className={`px-3 py-1.5 rounded-lg capitalize font-semibold cursor-pointer ${
                    stickerResource === res
                      ? 'bg-[#1b4d3a] text-white'
                      : 'bg-[#f6f8f5] text-[#10201a] border border-[#d9e2dc]'
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#10201a] text-white rounded-lg cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" /> Print Sticker Sheet
            </button>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {nonConcept.map((b) => (
              <div
                key={b.id}
                className="bg-white border border-[#d9e2dc] rounded-xl p-4 flex flex-col items-center text-center gap-2"
              >
                <div className="text-[11px] font-semibold text-[#52635b] capitalize">
                  {b.code} · {stickerResource}
                </div>
                {qrMap[b.id] ? (
                  <img
                    src={qrMap[b.id]}
                    alt={`QR code for ${b.name} ${stickerResource} meter`}
                    className="w-32 h-32 rounded border border-[#edf2ee]"
                  />
                ) : (
                  <div className="w-32 h-32 bg-[#f6f8f5] flex items-center justify-center rounded">
                    <QrCode className="w-8 h-8 text-[#9db0a5]" />
                  </div>
                )}
                <div className="text-xs font-bold text-[#10201a] leading-tight">{b.shortName}</div>
                <button
                  type="button"
                  onClick={() => {
                    setBuildingId(b.id);
                    setResource(stickerResource);
                    setTab('log');
                  }}
                  className="text-[11px] font-semibold text-[#1b4d3a] underline cursor-pointer print:hidden"
                >
                  Open quick logger
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'log' && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-[#d9e2dc] rounded-xl p-5 max-w-xl space-y-4 text-xs"
        >
          <h2 className="text-sm font-bold text-[#10201a]">Submit Meter or Bin Reading</h2>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="qr-bldg" className="block font-semibold text-[#52635b] mb-1">
                Building / Zone
              </label>
              <select
                id="qr-bldg"
                value={buildingId}
                onChange={(e) => setBuildingId(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                {nonConcept.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.shortName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="qr-res" className="block font-semibold text-[#52635b] mb-1">
                Resource
              </label>
              <select
                id="qr-res"
                value={resource}
                onChange={(e) => setResource(e.target.value as ResourceType)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                <option value="electricity">Electricity (kWh)</option>
                <option value="water">Water (kL)</option>
                <option value="waste">Waste (kg)</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="qr-month" className="block font-semibold text-[#52635b] mb-1">
                Month
              </label>
              <input
                id="qr-month"
                type="text"
                required
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="qr-val" className="block font-semibold text-[#52635b] mb-1">
                Reading ({unitForResource})
              </label>
              <input
                id="qr-val"
                type="number"
                step="0.01"
                required
                placeholder={`Enter ${unitForResource}`}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="qr-photo" className="block font-semibold text-[#52635b] mb-1">
              Meter Dial Photo Proof (compressed &amp; previewed)
            </label>
            <input
              id="qr-photo"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handlePhotoChange(e)}
              className="w-full text-xs text-[#52635b] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#d9e2dc] file:bg-[#f6f8f5] file:text-[#10201a] file:font-semibold"
            />
            {photoError && <div className="text-[11px] text-[#a63d32] mt-1">{photoError}</div>}
            {photoDataUrl && (
              <div className="mt-2 flex items-center gap-3 p-2 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
                <img
                  src={photoDataUrl}
                  alt="Meter proof preview"
                  className="w-16 h-16 object-cover rounded border border-[#d9e2dc]"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-[#1b4d3a] truncate">{photoName || 'meter-photo.jpg'}</div>
                  <div className="text-[10px] text-[#52635b]">Compressed for fast offline logging</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoName('');
                    setPhotoDataUrl('');
                  }}
                  className="text-[11px] font-semibold text-[#a63d32] cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
            {!photoDataUrl && photoName && (
              <div className="text-[11px] text-[#1b4d3a] mt-1">Attached proof: {photoName}</div>
            )}
          </div>

          <div>
            <label htmlFor="qr-notes" className="block font-semibold text-[#52635b] mb-1">
              Notes
            </label>
            <input
              id="qr-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Checked morning meter dial at 8:30 AM"
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          {submittedMsg && (
            <div className="p-3 rounded-lg bg-[#eef6f1] border border-[#b9d7c5] text-[#1b4d3a] font-medium">
              {submittedMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Submitting...'
              : roleMode === 'manage'
                ? 'Log Reading Now'
                : 'Submit for Faculty Approval'}
          </button>
        </form>
      )}

      {/* Approval Queue */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#edf2ee] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#10201a]">Field Submission &amp; Approval Queue</h2>
          <span className="text-xs text-[#52635b] font-mono-tabular">
            {pendingReadings.length} pending review
          </span>
        </div>
        {fieldReadings.length === 0 ? (
          <p className="px-5 py-6 text-xs text-[#52635b]">
            No field readings submitted yet. Open Quick Meter Log or scan a sticker to record your first reading.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2.5 px-4">Block · Source</th>
                  <th className="py-2.5 px-4">Period</th>
                  <th className="py-2.5 px-4 text-right">Reading</th>
                  <th className="py-2.5 px-4">Proof</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {fieldReadings.slice(0, 12).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#10201a]">
                      {r.buildingCode} · <span className="font-normal text-[#52635b]">{r.source.replace('_', ' ')}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-[#52635b]">{r.month}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[#10201a]">
                      {r.value.toLocaleString()} {r.unit}
                    </td>
                    <td className="py-2.5 px-4 text-[#52635b]">
                      {r.photoDataUrl ? (
                        <img
                          src={r.photoDataUrl}
                          alt={`Meter proof for ${r.buildingCode}`}
                          className="w-9 h-9 object-cover rounded border border-[#d9e2dc]"
                        />
                      ) : r.hasPhotoProof ? (
                        r.photoFileName || 'Yes'
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-[#10201a]">{r.approvalStatus}</td>
                    <td className="py-2.5 px-4 text-right">
                      {r.approvalStatus === 'pending' && roleMode === 'manage' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void reviewFieldReading(r.id, 'approved')}
                            aria-label={`Approve ${r.buildingCode} reading`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#1b4d3a] text-white rounded cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void reviewFieldReading(r.id, 'rejected')}
                            aria-label={`Reject ${r.buildingCode} reading`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#fdf2f2] text-[#a63d32] border border-[#f5c2c0] rounded cursor-pointer"
                          >
                            <X className="w-3 h-3" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[#52635b]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
