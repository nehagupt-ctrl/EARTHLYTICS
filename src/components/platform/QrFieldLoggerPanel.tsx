import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Check, CloudOff, Loader2, MapPin, Mic, MicOff, Printer, QrCode, X } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { buildQrDeepLinkUrl } from '../../lib/campusUpgrades';
import { verifyCampusGeofence } from '../../lib/campusGeo';
import { parseVoiceMeterTranscript } from '../../lib/voiceParser';
import {
  captureCurrentGeoTag,
  formatGeoTag,
  prepareEvidenceFile,
  type PreparedEvidenceAsset,
} from '../../lib/evidenceStorage';
import type { GeoTag, ResourceType } from '../../types/earthlytics';

export function QrFieldLoggerPanel() {
  const {
    buildings,
    fieldReadings,
    submitFieldReading,
    reviewFieldReading,
    runSpikeScan,
    roleMode,
    isOnline,
    offlineQueue,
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
  const [evidence, setEvidence] = useState<PreparedEvidenceAsset | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [geoTag, setGeoTag] = useState<GeoTag | null>(null);
  const [capturingGeo, setCapturingGeo] = useState(false);
  const [geoStatusNote, setGeoStatusNote] = useState<string | null>(null);
  const [voiceSummary, setVoiceSummary] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const unitForResource = resource === 'electricity' ? 'kWh' : resource === 'water' ? 'kL' : 'kg';
  const geofenceCheck = useMemo(() => verifyCampusGeofence(buildingId, geoTag), [buildingId, geoTag]);

  const voice = useVoiceCapture({
    onTranscript: (transcript) => {
      const parsed = parseVoiceMeterTranscript(transcript, nonConcept);
      if (parsed.buildingId) setBuildingId(parsed.buildingId);
      if (parsed.resource) setResource(parsed.resource);
      if (parsed.month) setMonth(parsed.month);
      if (parsed.value !== undefined) setValue(String(parsed.value));
      if (parsed.notes) setNotes(parsed.notes);
      setVoiceSummary(
        `Heard "${transcript}" → ${parsed.buildingCode || 'keep block'} · ${parsed.resource || 'keep resource'} · ${parsed.value ?? 'value pending'}`
      );
    },
  });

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
      setSubmittedMsg(err instanceof Error ? err.message : 'Could not prepare selected photo.');
      setEvidence(null);
    } finally {
      setPreparingPhoto(false);
    }
  };

  const handleCaptureGeo = async () => {
    setCapturingGeo(true);
    setGeoStatusNote(null);
    try {
      const captured = await captureCurrentGeoTag(5000);
      if (captured) {
        setGeoTag(captured);
        const geoCheck = verifyCampusGeofence(buildingId, captured);
        setGeoStatusNote(`${formatGeoTag(captured)} · ${geoCheck.message}`);
      } else {
        setGeoTag(null);
        setGeoStatusNote('Location unavailable or denied — you can still submit without GPS.');
      }
    } finally {
      setCapturingGeo(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittedMsg(null);
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return;
    const target = nonConcept.find((b) => b.id === buildingId);
    if (!target) return;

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
        hasPhotoProof: Boolean(evidence),
        photoFileName: evidence?.fileName,
        photoMimeType: evidence?.mimeType,
        geoTag: geoTag || undefined,
        capturedAt: new Date().toISOString(),
        source: 'qr_scan',
        evidenceBlob: evidence?.blob,
        evidenceDataUrl: evidence?.dataUrl,
      });
      if (entry.approvalStatus === 'approved') {
        runSpikeScan();
      }
      setValue('');
      setNotes('');
      setEvidence(null);
      setGeoTag(null);
      setGeoStatusNote(null);
      setSubmittedMsg(
        !isOnline
          ? `Saved ${num.toLocaleString()} ${unitForResource} for ${target.code} offline — it will upload automatically once Wi-Fi returns.`
          : entry.approvalStatus === 'approved'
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
            Print QR stickers for meters, hostels, or compost bins so volunteers can scan on a phone, attach compressed GPS-tagged proof photos, and log even offline in basements.
          </p>
        </div>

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

      {!isOnline && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#fef9e7] border border-[#e6ad3a]/70 text-xs text-[#4a3208]">
          <CloudOff className="w-4 h-4 shrink-0" />
          <span>
            <strong>Offline logging active:</strong> Meter values and compressed evidence photos are cached on this device ({offlineQueue.length} queued) and sync cleanly when you regain campus Wi-Fi.
          </span>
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#10201a]">Submit Meter or Bin Reading</h2>
            {voice.supported && (
              <button
                type="button"
                disabled={voice.isTranscribing}
                onClick={() => void (voice.isListening ? voice.stopListening() : voice.startListening())}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  voice.isListening
                    ? 'bg-[#a63d32] text-white border-[#a63d32]'
                    : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
                }`}
              >
                {voice.isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" /> Stop Listening
                  </>
                ) : voice.isTranscribing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Transcribing...
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-[#1b4d3a]" /> Voice Meter Entry
                  </>
                )}
              </button>
            )}
          </div>

          {(voiceSummary || voice.voiceError) && (
            <div
              className={`px-3 py-2 rounded-lg border text-[11px] ${
                voice.voiceError
                  ? 'bg-[#fdf2f2] border-[#f5c2c0] text-[#a63d32]'
                  : 'bg-[#eef6f1] border-[#b9d7c5] text-[#1b4d3a]'
              }`}
            >
              {voice.voiceError || voiceSummary}
            </div>
          )}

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

          {/* Evidence Photo (Compressed for Firebase Storage + Offline Sync) & GPS Geo-Tag */}
          <div className="space-y-2.5 p-3.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            <div>
              <label htmlFor="qr-photo" className="block font-semibold text-[#10201a] mb-1">
                Meter Photo Proof (auto-compressed for NAAC verification)
              </label>
              <input
                id="qr-photo"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handlePhotoChange(e)}
                className="w-full text-xs text-[#52635b] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#d9e2dc] file:bg-white file:text-[#10201a] file:font-semibold"
              />
              {preparingPhoto && (
                <div className="flex items-center gap-1.5 text-[11px] text-[#52635b] mt-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Compressing meter image...
                </div>
              )}
              {evidence && (
                <div className="mt-2 flex items-center gap-3">
                  {evidence.dataUrl && (
                    <img
                      src={evidence.dataUrl}
                      alt="Compressed meter proof preview"
                      className="w-12 h-12 rounded border border-[#d9e2dc] object-cover"
                    />
                  )}
                  <div className="text-[11px] text-[#1b4d3a]">
                    Ready: <strong>{evidence.fileName}</strong> ({Math.max(1, Math.round(evidence.byteSize / 1024))} KB)
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[#e2eae5] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={capturingGeo}
                  onClick={() => void handleCaptureGeo()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a] cursor-pointer"
                >
                  {capturingGeo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5 text-[#145b68]" />}
                  {geoTag ? 'Refresh GPS Tag' : 'Tag GPS Location'}
                </button>
                <span
                  className={`text-[11px] font-mono-tabular font-semibold ${
                    geofenceCheck.status === 'verified_on_site'
                      ? 'text-[#1b4d3a]'
                      : geofenceCheck.status === 'off_site'
                        ? 'text-[#a63d32]'
                        : 'text-[#52635b]'
                  }`}
                >
                  {geofenceCheck.status === 'verified_on_site'
                    ? `On-Site Verified · ${geofenceCheck.distanceMeters} m`
                    : geofenceCheck.status === 'off_site'
                      ? `Outside Zone · ${geofenceCheck.distanceMeters} m (limit ${geofenceCheck.allowedRadiusMeters} m)`
                      : `Geofence ready (${geofenceCheck.allowedRadiusMeters} m zone)`}
                </span>
              </div>
              {geoStatusNote && (
                <div className="text-[11px] font-mono-tabular text-[#52635b]">{geoStatusNote}</div>
              )}
            </div>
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
            disabled={submitting || preparingPhoto}
            className="w-full py-2.5 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Saving Reading...'
              : !isOnline
                ? 'Save Offline to Sync Queue'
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
                  <th className="py-2.5 px-4">Evidence &amp; GPS</th>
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
                      <div className="flex items-center gap-2">
                        {r.photoUrl && r.photoMimeType !== 'application/pdf' && (
                          <img
                            src={r.photoUrl}
                            alt={`Proof for ${r.buildingCode}`}
                            className="w-7 h-7 rounded border border-[#d9e2dc] object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate max-w-[160px]">{r.hasPhotoProof ? r.photoFileName || 'Attached' : '—'}</div>
                          {r.geoTag && (
                            <div className="text-[10px] font-mono-tabular text-[#145b68]">
                              {formatGeoTag(r.geoTag)}
                            </div>
                          )}
                          {r.geofenceStatus && r.geofenceStatus !== 'unverified' && (
                            <div
                              className={`text-[10px] font-semibold ${
                                r.geofenceStatus === 'verified_on_site' ? 'text-[#1b4d3a]' : 'text-[#a63d32]'
                              }`}
                            >
                              {r.geofenceStatus === 'verified_on_site' ? 'On-site' : 'Off-site'}
                              {typeof r.geofenceDistanceMeters === 'number' ? ` · ${r.geofenceDistanceMeters} m` : ''}
                            </div>
                          )}
                        </div>
                      </div>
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
