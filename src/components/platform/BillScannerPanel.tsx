import { useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, FileScan, Loader2, LogIn, Upload } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { standardizeReadingValue } from '../../lib/auditWorkflow';
import { prepareEvidenceFile, type PreparedEvidenceAsset } from '../../lib/evidenceStorage';
import type { ResourceType } from '../../types/earthlytics';

interface ScannedBillResult {
  utilityProvider: string;
  resource: ResourceType;
  billingMonth: string;
  consumptionValue: number;
  consumptionUnit: 'kWh' | 'MWh' | 'kL' | 'L' | 'kg' | 'tonnes';
  totalAmountInr?: number;
  tariffSlab?: string;
  accountOrMeterId?: string;
  confidence: 'high' | 'medium' | 'low';
  notes?: string;
}

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

export function BillScannerPanel() {
  const {
    buildings,
    submitFieldReading,
    runSpikeScan,
    roleMode,
    user,
    signInWithGoogle,
    fieldReadings,
  } = useEarthlytics();

  const nonConcept = buildings.filter((b) => !b.isConcept);
  const [selectedBuildingId, setSelectedBuildingId] = useState(nonConcept[0]?.id || 'adm');
  const [fileName, setFileName] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('');
  const [fileBase64, setFileBase64] = useState<string>('');
  const [preparedAsset, setPreparedAsset] = useState<PreparedEvidenceAsset | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);

  // Editable confirmation form (works both post-OCR and for direct manual bill entry)
  const [provider, setProvider] = useState('BESCOM');
  const [resource, setResource] = useState<ResourceType>('electricity');
  const [billingMonth, setBillingMonth] = useState('2026-12');
  const [rawValue, setRawValue] = useState('');
  const [rawUnit, setRawUnit] = useState<'kWh' | 'MWh' | 'kL' | 'L' | 'kg' | 'tonnes'>('kWh');
  const [amountInr, setAmountInr] = useState('');
  const [tariffSlab, setTariffSlab] = useState('HT-2b / LT-3a');
  const [meterId, setMeterId] = useState('');
  const [notes, setNotes] = useState('');
  const [confidence, setConfidence] = useState<'high' | 'medium' | 'low' | null>(null);
  const [saving, setSaving] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setScanError(null);
    setScanSuccess(null);
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setScanError('Please upload a PNG, JPEG, WebP image, or PDF bill.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setScanError('File must be 4 MB or smaller.');
      return;
    }

    setFileName(file.name);
    setMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setFileBase64(result);
      setPreviewUrl(file.type.startsWith('image/') ? result : null);
    };
    reader.readAsDataURL(file);

    void prepareEvidenceFile(file)
      .then((asset) => setPreparedAsset(asset))
      .catch(() => setPreparedAsset(null));
  };

  const handleScanBill = async () => {
    if (!user) {
      setScanError('Please sign in with your Google account to extract bill details automatically, or enter values manually on the right.');
      return;
    }
    if (!fileBase64 || !mimeType) {
      setScanError('Select a bill photo or PDF first.');
      return;
    }
    setScanning(true);
    setScanError(null);
    setScanSuccess(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/scan-bill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ fileBase64, mimeType, fileName }),
      });
      const data = (await res.json()) as { extracted?: ScannedBillResult; error?: string };
      if (!res.ok || !data.extracted) {
        if (res.status === 401 || res.status === 403) {
          setScanError(data.error || 'Please sign in with Google to use AI bill extraction.');
        } else {
          setScanError(data.error || 'Could not extract details from this bill.');
        }
        return;
      }
      const ext = data.extracted;
      setProvider(ext.utilityProvider || 'Utility Bill');
      setResource(ext.resource);
      setBillingMonth(ext.billingMonth);
      setRawValue(String(ext.consumptionValue));
      setRawUnit(ext.consumptionUnit);
      setAmountInr(ext.totalAmountInr ? String(ext.totalAmountInr) : '');
      setTariffSlab(ext.tariffSlab || '');
      setMeterId(ext.accountOrMeterId || '');
      setNotes(ext.notes || '');
      setConfidence(ext.confidence);
      setScanSuccess(`Extracted ${ext.consumptionValue} ${ext.consumptionUnit} from ${ext.utilityProvider} (${ext.confidence} confidence). Please confirm and save.`);
    } catch {
      setScanError('Network error reaching the bill scanner service. You can still enter values manually.');
    } finally {
      setScanning(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setScanError(null);
    const num = Number(rawValue);
    if (!Number.isFinite(num) || num <= 0) {
      setScanError('Enter a valid positive reading value.');
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(billingMonth)) {
      setScanError('Billing month must use YYYY-MM format.');
      return;
    }
    const standardized = standardizeReadingValue(resource, num, rawUnit);
    if (standardized.error) {
      setScanError(standardized.error);
      return;
    }
    const building = buildings.find((b) => b.id === selectedBuildingId);
    if (!building) return;

    setSaving(true);
    try {
      const noteParts = [
        provider && `Provider: ${provider}`,
        tariffSlab && `Slab: ${tariffSlab}`,
        amountInr && `Bill ₹${Number(amountInr).toLocaleString()}`,
        meterId && `Meter: ${meterId}`,
        standardized.conversionNote,
        notes.trim(),
      ]
        .filter(Boolean)
        .join(' · ');

      const entry = await submitFieldReading({
        buildingId: building.id,
        buildingCode: building.code,
        resource,
        month: billingMonth,
        value: standardized.value,
        unit: standardized.unit,
        notes: noteParts,
        hasPhotoProof: Boolean(fileName),
        photoFileName: preparedAsset?.fileName || fileName || undefined,
        photoMimeType: preparedAsset?.mimeType || mimeType || undefined,
        capturedAt: new Date().toISOString(),
        source: 'bill_scan',
        evidenceBlob: preparedAsset?.blob,
        evidenceDataUrl: preparedAsset?.dataUrl,
      });

      if (entry.approvalStatus === 'approved') {
        runSpikeScan();
      }
      setRawValue('');
      setAmountInr('');
      setNotes('');
      setConfidence(null);
      setScanSuccess(
        entry.approvalStatus === 'approved'
          ? `Logged ${standardized.value.toLocaleString()} ${standardized.unit} for ${building.code} (${billingMonth}) and checked for spikes.`
          : `Submitted ${standardized.value.toLocaleString()} ${standardized.unit} for ${building.code} (${billingMonth}) — waiting for faculty approval.`
      );
    } finally {
      setSaving(false);
    }
  };

  const recentBillLogs = fieldReadings.filter((r) => r.source === 'bill_scan').slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#10201a]">Utility Bill Scanner</h1>
        <p className="text-sm text-[#52635b] mt-0.5">
          Upload a BESCOM electricity, BWSSB water, or waste bill (PNG, JPEG, WebP, or PDF) to extract consumption, tariff slab, and cost directly into the campus audit.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Upload & Extract Panel */}
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#10201a]">1. Upload Bill Image or PDF</h2>

          {!user && (
            <div
              role="region"
              aria-label="Sign in required for AI bill OCR"
              className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-lg bg-[#fef9e7] border border-[#e6ad3a]/70 text-xs text-[#4a3208]"
            >
              <span>
                <strong>Sign in required for AI OCR:</strong> Verify with Google to auto-read bills, or use Section 2 manually.
              </span>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign in with Google
              </button>
            </div>
          )}

          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#c7d3cc] rounded-xl p-6 text-center cursor-pointer hover:border-[#1b4d3a] bg-[#f6f8f5] transition-colors">
            <Upload className="w-6 h-6 text-[#1b4d3a]" />
            <span className="text-sm font-semibold text-[#10201a]">
              {fileName || 'Choose BESCOM / BWSSB bill file'}
            </span>
            <span className="text-xs text-[#52635b]">PNG, JPEG, WebP, or PDF · Max 4 MB</span>
            <input
              type="file"
              accept={ALLOWED_TYPES.join(',')}
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Upload utility bill file"
            />
          </label>

          {previewUrl && (
            <div className="border border-[#d9e2dc] rounded-lg overflow-hidden bg-[#f6f8f5] max-h-64 flex items-center justify-center">
              <img
                src={previewUrl}
                alt={`Preview of ${fileName}`}
                className="max-h-64 w-auto object-contain"
              />
            </div>
          )}

          <button
            type="button"
            disabled={!user || !fileBase64 || scanning}
            onClick={() => void handleScanBill()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileScan className="w-4 h-4" />}
            {scanning ? 'Reading Bill Fields...' : 'Extract Bill Details'}
          </button>

          {scanError && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-lg bg-[#fdf2f2] border border-[#f5c2c0] text-xs text-[#7f1d1d]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{scanError}</span>
            </div>
          )}

          {scanSuccess && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-[#eef6f1] border border-[#b9d7c5] text-xs text-[#1b4d3a]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{scanSuccess}</span>
            </div>
          )}

          <p className="text-xs text-[#52635b] leading-relaxed">
            Evidence note: OCR extraction runs transiently over TLS. Confirmed bills from signed-in auditors upload to private campus Storage for faculty verification; guest submissions stay local.
          </p>
        </section>

        {/* Confirm & Log Form */}
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#10201a]">2. Confirm &amp; Log to Campus Audit</h2>
            {confidence && (
              <span className="text-xs text-[#52635b]">
                Confidence: <strong className="text-[#10201a] capitalize">{confidence}</strong>
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bill-building" className="block font-semibold text-[#52635b] mb-1">
                  Building
                </label>
                <select
                  id="bill-building"
                  value={selectedBuildingId}
                  onChange={(e) => setSelectedBuildingId(e.target.value)}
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
                <label htmlFor="bill-month" className="block font-semibold text-[#52635b] mb-1">
                  Billing Month
                </label>
                <input
                  id="bill-month"
                  type="text"
                  required
                  placeholder="YYYY-MM"
                  value={billingMonth}
                  onChange={(e) => setBillingMonth(e.target.value)}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="bill-resource" className="block font-semibold text-[#52635b] mb-1">
                  Utility Type
                </label>
                <select
                  id="bill-resource"
                  value={resource}
                  onChange={(e) => {
                    const next = e.target.value as ResourceType;
                    setResource(next);
                    setRawUnit(next === 'electricity' ? 'kWh' : next === 'water' ? 'kL' : 'kg');
                  }}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                >
                  <option value="electricity">Electricity</option>
                  <option value="water">Water</option>
                  <option value="waste">Waste</option>
                </select>
              </div>
              <div>
                <label htmlFor="bill-value" className="block font-semibold text-[#52635b] mb-1">
                  Consumption
                </label>
                <input
                  id="bill-value"
                  type="number"
                  step="0.01"
                  required
                  placeholder="e.g. 14250"
                  value={rawValue}
                  onChange={(e) => setRawValue(e.target.value)}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
                />
              </div>
              <div>
                <label htmlFor="bill-unit" className="block font-semibold text-[#52635b] mb-1">
                  Unit
                </label>
                <select
                  id="bill-unit"
                  value={rawUnit}
                  onChange={(e) => setRawUnit(e.target.value as typeof rawUnit)}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                >
                  {resource === 'electricity' && (
                    <>
                      <option value="kWh">kWh</option>
                      <option value="MWh">MWh</option>
                    </>
                  )}
                  {resource === 'water' && (
                    <>
                      <option value="kL">kL</option>
                      <option value="L">Litres (L)</option>
                    </>
                  )}
                  {resource === 'waste' && (
                    <>
                      <option value="kg">kg</option>
                      <option value="tonnes">tonnes</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="bill-provider" className="block font-semibold text-[#52635b] mb-1">
                  Provider
                </label>
                <input
                  id="bill-provider"
                  type="text"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  placeholder="BESCOM / BWSSB"
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                />
              </div>
              <div>
                <label htmlFor="bill-slab" className="block font-semibold text-[#52635b] mb-1">
                  Tariff Slab
                </label>
                <input
                  id="bill-slab"
                  type="text"
                  value={tariffSlab}
                  onChange={(e) => setTariffSlab(e.target.value)}
                  placeholder="LT-2a / HT-2b"
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                />
              </div>
              <div>
                <label htmlFor="bill-amount" className="block font-semibold text-[#52635b] mb-1">
                  Total Bill (₹)
                </label>
                <input
                  id="bill-amount"
                  type="number"
                  step="1"
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  placeholder="121125"
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bill-meter" className="block font-semibold text-[#52635b] mb-1">
                  Account / Meter ID (optional)
                </label>
                <input
                  id="bill-meter"
                  type="text"
                  value={meterId}
                  onChange={(e) => setMeterId(e.target.value)}
                  placeholder="RR / Account No."
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
                />
              </div>
              <div>
                <label htmlFor="bill-notes" className="block font-semibold text-[#52635b] mb-1">
                  Note (optional)
                </label>
                <input
                  id="bill-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Verified against meter photo"
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-[#52635b]">
                {roleMode === 'manage' || user
                  ? 'Signed-in submissions sync cleanly to audit workflow.'
                  : 'Submitting as guest saves locally as pending review.'}
              </span>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold bg-[#10201a] text-white rounded-lg hover:bg-[#1b4d3a] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : roleMode === 'manage' ? 'Log Reading & Check Spikes' : 'Submit for Faculty Review'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {recentBillLogs.length > 0 && (
        <section className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#edf2ee]">
            <h2 className="text-sm font-bold text-[#10201a]">Recent Bill Entries</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2.5 px-4">Block</th>
                  <th className="py-2.5 px-4">Month</th>
                  <th className="py-2.5 px-4">Resource</th>
                  <th className="py-2.5 px-4 text-right">Reading</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {recentBillLogs.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#10201a]">{r.buildingCode}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-[#52635b]">{r.month}</td>
                    <td className="py-2.5 px-4 capitalize text-[#10201a]">{r.resource}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[#10201a]">
                      {r.value.toLocaleString()} {r.unit}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-[#52635b]">{r.approvalStatus}</td>
                    <td className="py-2.5 px-4 text-[#52635b] max-w-xs truncate">{r.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
