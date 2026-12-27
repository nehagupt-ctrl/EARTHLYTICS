import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardList,
  CloudOff,
  Droplets,
  Gauge,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Recycle,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { verifyCampusGeofence } from '../../lib/campusGeo';
import {
  captureCurrentGeoTag,
  formatGeoTag,
  prepareEvidenceFile,
  type PreparedEvidenceAsset,
} from '../../lib/evidenceStorage';
import { parseVoiceMeterTranscript } from '../../lib/voiceParser';
import type { GeoTag, ResourceType } from '../../types/earthlytics';

type FieldTab = 'log' | 'queue' | 'walk';

const RESOURCE_META: Record<
  ResourceType,
  { label: string; unit: 'kWh' | 'kL' | 'kg'; icon: typeof Zap; activeBg: string }
> = {
  electricity: {
    label: 'Electricity',
    unit: 'kWh',
    icon: Zap,
    activeBg: 'bg-[#d99b26] text-[#10201a]',
  },
  water: {
    label: 'Water',
    unit: 'kL',
    icon: Droplets,
    activeBg: 'bg-[#145b68] text-white',
  },
  waste: {
    label: 'Waste',
    unit: 'kg',
    icon: Recycle,
    activeBg: 'bg-[#1b4d3a] text-[#facc15]',
  },
};

export function MobileFieldAuditMode() {
  const {
    buildings,
    logs,
    anomalies,
    fieldReadings,
    isOnline,
    offlineQueue,
    syncOfflineQueueNow,
    submitFieldReading,
    setActivePage,
    showToast,
  } = useEarthlytics();

  const walkBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const [tab, setTab] = useState<FieldTab>('log');
  const [buildingId, setBuildingId] = useState<string>(() => walkBuildings[0]?.id || 'adm');
  const [resource, setResource] = useState<ResourceType>('electricity');
  const [month, setMonth] = useState<string>(latestMonth);
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  const [evidence, setEvidence] = useState<PreparedEvidenceAsset | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [geoTag, setGeoTag] = useState<GeoTag | null>(null);
  const [capturingGeo, setCapturingGeo] = useState(false);
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSavedBanner, setLastSavedBanner] = useState<string | null>(null);

  const activeBuilding = useMemo(
    () => walkBuildings.find((b) => b.id === buildingId) || walkBuildings[0],
    [buildingId, walkBuildings]
  );
  const resourceMeta = RESOURCE_META[resource];

  const baselineValue = useMemo(() => {
    if (!activeBuilding) return 0;
    const match = logs
      .filter((l) => l.buildingId === activeBuilding.id && l.resource === resource)
      .sort((a, b) => b.month.localeCompare(a.month))[0];
    if (match) return match.value;
    if (resource === 'electricity') return activeBuilding.baselineElectricityKwh;
    if (resource === 'water') return activeBuilding.baselineWaterKl;
    return activeBuilding.baselineWasteKg;
  }, [activeBuilding, logs, resource]);

  const numericValue = Number(value);
  const spikeRatio =
    baselineValue > 0 && Number.isFinite(numericValue) && numericValue > 0
      ? (numericValue - baselineValue) / baselineValue
      : 0;
  const showsSpikeWarning = spikeRatio >= 0.5;

  const geofence = useMemo(() => verifyCampusGeofence(buildingId, geoTag), [buildingId, geoTag]);

  const openAnomalyBuildingIds = useMemo(
    () => new Set(anomalies.filter((a) => a.status !== 'resolved').map((a) => a.buildingId)),
    [anomalies]
  );

  // Track which buildings have a field log for the selected month
  const loggedThisMonthSet = useMemo(() => {
    const s = new Set<string>();
    fieldReadings.filter((r) => r.month === month).forEach((r) => s.add(r.buildingId));
    offlineQueue.filter((q) => q.month === month).forEach((q) => s.add(q.buildingId));
    return s;
  }, [fieldReadings, month, offlineQueue]);

  const walkProgressPct =
    walkBuildings.length > 0
      ? Math.round(
          (walkBuildings.filter((b) => loggedThisMonthSet.has(b.id)).length / walkBuildings.length) *
            100
        )
      : 0;

  const voice = useVoiceCapture({
    onTranscript: (transcript) => {
      const parsed = parseVoiceMeterTranscript(transcript, walkBuildings);
      if (parsed.buildingId) setBuildingId(parsed.buildingId);
      if (parsed.resource) setResource(parsed.resource);
      if (parsed.month) setMonth(parsed.month);
      if (parsed.value !== undefined) setValue(String(parsed.value));
      if (parsed.notes) setNotes(parsed.notes);
      setVoiceNote(
        `Captured "${transcript}" → ${parsed.buildingCode || activeBuilding?.code || ''} ${parsed.value ?? ''}`.trim()
      );
    },
  });

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setEvidence(null);
      return;
    }
    setPreparingPhoto(true);
    try {
      const prepared = await prepareEvidenceFile(file);
      setEvidence(prepared);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load photo');
      setEvidence(null);
    } finally {
      setPreparingPhoto(false);
    }
  };

  const handleTagGps = async () => {
    setCapturingGeo(true);
    setGeoNote(null);
    try {
      const tag = await captureCurrentGeoTag();
      setGeoTag(tag);
      setGeoNote(formatGeoTag(tag));
    } catch (err) {
      setGeoNote(err instanceof Error ? err.message : 'GPS unavailable');
    } finally {
      setCapturingGeo(false);
    }
  };

  const handleSyncNow = async () => {
    if (!isOnline || offlineQueue.length === 0) return;
    setSyncing(true);
    try {
      const count = await syncOfflineQueueNow();
      showToast(count > 0 ? `Synced ${count} offline reading(s)` : 'All queued readings up to date');
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBuilding) return;
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      showToast('Enter a valid meter reading greater than 0');
      return;
    }
    setSubmitting(true);
    try {
      await submitFieldReading({
        buildingId: activeBuilding.id,
        buildingCode: activeBuilding.code,
        resource,
        month,
        value: numericValue,
        unit: resourceMeta.unit,
        notes: notes.trim() || `Field walk reading via Mobile Mode (${activeBuilding.code})`,
        hasPhotoProof: Boolean(evidence),
        photoFileName: evidence?.fileName,
        photoMimeType: evidence?.mimeType,
        geoTag: geoTag || undefined,
        capturedAt: new Date().toISOString(),
        source: 'qr_scan',
        evidenceBlob: evidence?.blob,
        evidenceDataUrl: evidence?.dataUrl,
      });

      const savedMsg = isOnline
        ? `Saved ${activeBuilding.code} · ${numericValue.toLocaleString()} ${resourceMeta.unit}`
        : `Queued offline: ${activeBuilding.code} · ${numericValue.toLocaleString()} ${resourceMeta.unit}`;
      setLastSavedBanner(savedMsg);
      setValue('');
      setNotes('');
      setEvidence(null);
      setVoiceNote(null);

      // Move smoothly to the next unlogged block if one exists
      const nextUnlogged = walkBuildings.find(
        (b) => b.id !== activeBuilding.id && !loggedThisMonthSet.has(b.id)
      );
      if (nextUnlogged) {
        setBuildingId(nextUnlogged.id);
      }
      window.setTimeout(() => setLastSavedBanner(null), 5000);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8f5] text-[#10201a] flex flex-col">
      {/* Compact Sticky Mobile Top Bar */}
      <header className="sticky top-0 z-40 h-14 px-3.5 bg-[#10201a] text-white flex items-center justify-between gap-2 shadow-sm">
        <button
          type="button"
          onClick={() => setActivePage('platform')}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </button>

        <div className="text-center min-w-0">
          <div className="font-pixel-ui text-[11px] text-[#facc15] tracking-wide truncate">
            FIELD AUDIT
          </div>
          <div className="text-[10px] text-[#d9e2dc] truncate">{month} Walk · {walkProgressPct}%</div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {offlineQueue.length > 0 && isOnline ? (
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              disabled={syncing}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#facc15] text-[#10201a] text-[11px] font-bold cursor-pointer min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{offlineQueue.length}</span>
            </button>
          ) : (
            <span
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold ${
                isOnline ? 'bg-[#1b4d3a] text-[#d9f99d]' : 'bg-[#a63d32] text-white'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline">{isOnline ? 'Online' : 'Offline'}</span>
            </span>
          )}
        </div>
      </header>

      {/* Main Content Container (narrow comfortable mobile column centered on desktop) */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
        {lastSavedBanner && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#1b4d3a] text-[#facc15] text-xs font-semibold shadow-sm"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {lastSavedBanner}
            </span>
            <button
              type="button"
              onClick={() => setLastSavedBanner(null)}
              aria-label="Dismiss saved notice"
              className="p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!isOnline && (
          <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#fef3c7] border border-[#d99b26]/40 text-[#78350f] text-xs font-medium">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              Offline mode active — readings save securely on this device and auto-sync when signal returns.
            </span>
          </div>
        )}

        {/* TAB 1: LOG METER */}
        {tab === 'log' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Building Picker Grid */}
            <section className="bg-white border border-[#d9e2dc] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#10201a]">1. Select Building</label>
                <span className="text-[11px] text-[#52635b] truncate">
                  {activeBuilding?.shortName}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {walkBuildings.map((b) => {
                  const selected = b.id === buildingId;
                  const done = loggedThisMonthSet.has(b.id);
                  const hasAlert = openAnomalyBuildingIds.has(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBuildingId(b.id)}
                      className={`relative px-2 py-2.5 rounded-xl border text-center transition-colors cursor-pointer min-h-[48px] ${
                        selected
                          ? 'bg-[#10201a] text-[#facc15] border-[#10201a]'
                          : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
                      }`}
                    >
                      <div className="font-mono-tabular text-xs font-bold">{b.code}</div>
                      <div
                        className={`text-[10px] truncate mt-0.5 ${
                          selected ? 'text-[#d9e2dc]' : 'text-[#52635b]'
                        }`}
                      >
                        {b.shortName.split(' ')[0]}
                      </div>
                      {hasAlert && !selected && (
                        <span
                          className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#a63d32]"
                          title="Open anomaly"
                        />
                      )}
                      {done && !hasAlert && !selected && (
                        <span
                          className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#1b4d3a]"
                          title="Logged this month"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Resource Segmented Selector */}
            <section className="bg-white border border-[#d9e2dc] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#10201a]">2. Utility Meter</span>
                <input
                  type="month"
                  aria-label="Billing month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg px-2 py-1 text-[#10201a]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['electricity', 'water', 'waste'] as ResourceType[]).map((res) => {
                  const meta = RESOURCE_META[res];
                  const Icon = meta.icon;
                  const active = resource === res;
                  return (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setResource(res)}
                      className={`flex flex-col items-center justify-center gap-1 py-3 rounded-xl border text-xs font-bold cursor-pointer min-h-[60px] transition-colors ${
                        active
                          ? `${meta.activeBg} border-transparent`
                          : 'bg-[#f6f8f5] text-[#52635b] border-[#d9e2dc]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Giant Meter Value Input + Voice Dictation */}
            <section className="bg-white border border-[#d9e2dc] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="field-meter-val" className="text-xs font-bold text-[#10201a]">
                  3. Meter Reading ({resourceMeta.unit})
                </label>
                <span className="text-[11px] font-mono-tabular text-[#52635b]">
                  Last: {baselineValue.toLocaleString()} {resourceMeta.unit}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="field-meter-val"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder="0"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    required
                    className="w-full h-16 pl-4 pr-14 rounded-xl bg-[#f6f8f5] border-2 border-[#d9e2dc] focus:border-[#1b4d3a] focus:outline-none font-mono-tabular text-3xl font-bold text-[#10201a]"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#52635b]">
                    {resourceMeta.unit}
                  </span>
                </div>

                {voice.supported && (
                  <button
                    type="button"
                    onClick={() => (voice.isListening ? voice.stopListening() : void voice.startListening())}
                    aria-label={voice.isListening ? 'Stop voice capture' : 'Dictate meter reading'}
                    className={`w-14 h-16 shrink-0 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                      voice.isListening
                        ? 'bg-[#a63d32] text-white animate-pulse'
                        : 'bg-[#10201a] text-[#facc15]'
                    }`}
                  >
                    {voice.isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                  </button>
                )}
              </div>

              {voiceNote && (
                <p className="text-[11px] text-[#1b4d3a] font-medium">{voiceNote}</p>
              )}

              {showsSpikeWarning && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-[#fdf3f2] border border-[#a63d32]/30 text-[#a63d32] text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    This is <strong>+{Math.round(spikeRatio * 100)}%</strong> above last reading (
                    {baselineValue.toLocaleString()} {resourceMeta.unit}). Double-check decimal digits or snap a photo proof.
                  </span>
                </div>
              )}

              <input
                type="text"
                placeholder="Optional note (e.g., basement panel, seal intact)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f6f8f5] border border-[#d9e2dc] text-xs text-[#10201a]"
              />
            </section>

            {/* Camera Proof & GPS Tagging */}
            <section className="grid grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl border-2 border-dashed border-[#d9e2dc] bg-white hover:border-[#1b4d3a] cursor-pointer min-h-[82px] text-center">
                {preparingPhoto ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#1b4d3a]" />
                ) : evidence ? (
                  <CheckCircle2 className="w-5 h-5 text-[#1b4d3a]" />
                ) : (
                  <Camera className="w-5 h-5 text-[#1b4d3a]" />
                )}
                <span className="text-xs font-bold text-[#10201a]">
                  {evidence ? 'Photo Ready' : 'Snap Meter'}
                </span>
                <span className="text-[10px] text-[#52635b] truncate max-w-full">
                  {evidence ? evidence.fileName : 'Rear camera proof'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePhotoChange(e)}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => void handleTagGps()}
                disabled={capturingGeo}
                className={`flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-2xl border-2 bg-white cursor-pointer min-h-[82px] text-center ${
                  geofence.status === 'verified_on_site'
                    ? 'border-[#1b4d3a] bg-[#f1f7f3]'
                    : geofence.status === 'off_site'
                      ? 'border-[#d99b26]'
                      : 'border-dashed border-[#d9e2dc]'
                }`}
              >
                {capturingGeo ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#1b4d3a]" />
                ) : (
                  <MapPin
                    className={`w-5 h-5 ${
                      geofence.status === 'verified_on_site' ? 'text-[#1b4d3a]' : 'text-[#52635b]'
                    }`}
                  />
                )}
                <span className="text-xs font-bold text-[#10201a]">
                  {geofence.status === 'verified_on_site'
                    ? 'On-Site GPS'
                    : geoTag
                      ? 'GPS Tagged'
                      : 'Tag GPS'}
                </span>
                <span className="text-[10px] text-[#52635b] truncate max-w-full">
                  {geoNote || `${geofence.allowedRadiusMeters}m zone`}
                </span>
              </button>
            </section>

            {/* Primary Save CTA */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-14 rounded-2xl bg-[#1b4d3a] hover:bg-[#143b2c] text-[#facc15] font-bold text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isOnline ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <CloudOff className="w-5 h-5" />
              )}
              <span>
                {submitting
                  ? 'Saving Reading...'
                  : isOnline
                    ? `Save ${activeBuilding?.code || ''} Reading`
                    : `Queue Offline (${activeBuilding?.code || ''})`}
              </span>
            </button>
          </form>
        )}

        {/* TAB 2: QUEUE & RECENT */}
        {tab === 'queue' && (
          <div className="space-y-4">
            <section className="bg-white border border-[#d9e2dc] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#10201a]">
                    Offline Sync Queue ({offlineQueue.length})
                  </h2>
                  <p className="text-[11px] text-[#52635b]">
                    Saved locally on this device until uploaded.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isOnline || offlineQueue.length === 0 || syncing}
                  onClick={() => void handleSyncNow()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b4d3a] text-[#facc15] text-xs font-bold disabled:opacity-40 cursor-pointer min-h-[40px]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Sync All
                </button>
              </div>

              {offlineQueue.length === 0 ? (
                <p className="text-xs text-[#52635b] py-3 text-center">
                  Queue is clear — every field log is synced.
                </p>
              ) : (
                <div className="space-y-2">
                  {offlineQueue.map((item) => (
                    <div
                      key={item.queueId}
                      className="p-3 rounded-xl bg-[#fef9e7] border border-[#d99b26]/40 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#10201a]">
                          {item.buildingCode} · {item.resource}
                        </div>
                        <div className="text-[11px] text-[#52635b] font-mono-tabular">
                          {item.month} · {item.value.toLocaleString()} {item.unit}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#b47409]">Queued</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-[#d9e2dc] rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#edf2ee]">
                <h2 className="text-sm font-bold text-[#10201a]">
                  Recent Campus Readings ({fieldReadings.length})
                </h2>
              </div>
              <div className="divide-y divide-[#edf2ee]">
                {fieldReadings.slice(0, 12).map((r) => (
                  <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#10201a]">
                        {r.buildingCode} ·{' '}
                        <span className="font-mono-tabular">
                          {r.value.toLocaleString()} {r.unit}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#52635b] truncate">
                        {r.resource} · {r.month}
                        {r.hasPhotoProof ? ' · Photo' : ''}
                        {r.geofenceStatus === 'verified_on_site' ? ' · On-site GPS' : ''}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold capitalize shrink-0 ${
                        r.approvalStatus === 'approved'
                          ? 'text-[#1b4d3a]'
                          : r.approvalStatus === 'rejected'
                            ? 'text-[#a63d32]'
                            : 'text-[#d99b26]'
                      }`}
                    >
                      {r.approvalStatus}
                    </span>
                  </div>
                ))}
                {fieldReadings.length === 0 && (
                  <div className="p-6 text-center text-xs text-[#52635b]">
                    No field readings logged yet.
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: WALK CHECKLIST */}
        {tab === 'walk' && (
          <section className="bg-white border border-[#d9e2dc] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#edf2ee] space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#10201a]">
                  Campus Walk Progress ({month})
                </h2>
                <span className="font-mono-tabular text-sm font-bold text-[#1b4d3a]">
                  {walkProgressPct}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#edf2ee] overflow-hidden">
                <div
                  className="h-full bg-[#1b4d3a] transition-all"
                  style={{ width: `${walkProgressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-[#52635b]">
                Tap any block below to jump straight to its meter form.
              </p>
            </div>

            <div className="divide-y divide-[#edf2ee]">
              {walkBuildings.map((b) => {
                const done = loggedThisMonthSet.has(b.id);
                const hasAlert = openAnomalyBuildingIds.has(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBuildingId(b.id);
                      setTab('log');
                    }}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#f6f8f5] cursor-pointer min-h-[56px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono-tabular text-[11px] font-bold shrink-0 ${
                          done
                            ? 'bg-[#1b4d3a] text-[#facc15]'
                            : hasAlert
                              ? 'bg-[#fdf3f2] text-[#a63d32]'
                              : 'bg-[#f6f8f5] text-[#52635b]'
                        }`}
                      >
                        {done ? <CheckCircle2 className="w-4 h-4" /> : b.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#10201a] truncate">
                          {b.name}
                        </div>
                        <div className="text-[11px] text-[#52635b]">
                          {done
                            ? 'Logged for this walk'
                            : hasAlert
                              ? 'Needs check · Open spike'
                              : 'Pending meter reading'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#1b4d3a] shrink-0">
                      {done ? 'Update' : 'Log'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Fixed Thumb-Friendly Bottom Nav */}
      <nav
        aria-label="Field audit navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#d9e2dc] shadow-lg"
      >
        <div className="max-w-lg mx-auto grid grid-cols-3">
          {(
            [
              { id: 'log', label: 'Log Meter', icon: Gauge },
              {
                id: 'queue',
                label: offlineQueue.length > 0 ? `Queue (${offlineQueue.length})` : 'Queue',
                icon: RefreshCw,
              },
              { id: 'walk', label: `Walk ${walkProgressPct}%`, icon: ClipboardList },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 min-h-[58px] text-[11px] font-bold cursor-pointer transition-colors ${
                  active
                    ? 'text-[#1b4d3a] bg-[#f1f7f3]'
                    : 'text-[#52635b] hover:text-[#10201a]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
