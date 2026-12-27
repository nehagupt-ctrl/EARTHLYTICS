import { useEffect, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import {
  buildSignedAuditBundle,
  verifyAuditBundle,
  type BundleVerificationResult,
  type SignedAuditBundle,
} from '../../lib/advancedAnalytics';

export function AuditVerifierView() {
  const {
    settings,
    buildings,
    logs,
    fieldReadings,
    anomalies,
    tasks,
    changeRecords,
    user,
    showToast,
  } = useEarthlytics();

  const [bundle, setBundle] = useState<SignedAuditBundle | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [generating, setGenerating] = useState(false);

  const [verification, setVerification] = useState<BundleVerificationResult | null>(null);
  const [verifiedFileName, setVerifiedFileName] = useState<string>('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!bundle) {
      setQrDataUrl('');
      return;
    }
    const payload = JSON.stringify({
      bundleId: bundle.bundleId,
      campus: bundle.campusName,
      sha256: bundle.rootHashSha256.slice(0, 32),
      generatedAt: bundle.generatedAt,
    });
    void QRCode.toDataURL(payload, { width: 180, margin: 1, color: { dark: '#10201a', light: '#ffffff' } })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [bundle]);

  const handleGenerateBundle = async () => {
    setGenerating(true);
    try {
      const signed = await buildSignedAuditBundle({
        campusName: settings.campusName,
        academicYear: settings.academicYear,
        preparedBy: user?.displayName || user?.email || 'ABBS Audit Coordinator',
        buildings,
        logs,
        fieldReadings,
        anomalies,
        tasks,
        changeRecords,
        settings,
      });
      setBundle(signed);
      showToast(`Signed bundle ${signed.bundleId}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadBundle = () => {
    if (!bundle) return;
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bundle.bundleId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyHash = async () => {
    if (!bundle) return;
    try {
      await navigator.clipboard.writeText(bundle.rootHashSha256);
      showToast('Copied SHA-256 root digest');
    } catch {
      showToast('Clipboard unavailable');
    }
  };

  const handleVerifyUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVerifying(true);
    setVerifiedFileName(file.name);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SignedAuditBundle;
      const res = await verifyAuditBundle(parsed);
      setVerification(res);
    } catch {
      setVerification({
        valid: false,
        recomputedRoot: '',
        declaredRoot: '',
        sectionChecks: [],
        error: 'Uploaded file is not a valid JSON audit bundle.',
      });
    } finally {
      setVerifying(false);
      e.target.value = '';
    }
  };

  const handleSelfVerify = async () => {
    if (!bundle) return;
    setVerifiedFileName(`${bundle.bundleId}.json (in-memory)`);
    setVerification(await verifyAuditBundle(bundle));
  };

  const handleSimulateTamperCheck = async () => {
    if (!bundle) return;
    const tampered: SignedAuditBundle = {
      ...bundle,
      payload: {
        ...bundle.payload,
        auditLogs: bundle.payload.auditLogs.map((l, idx) =>
          idx === 0 ? { ...l, value: l.value + 1 } : l
        ),
      },
    };
    setVerifiedFileName(`${bundle.bundleId}-TAMPERED-TEST.json`);
    setVerification(await verifyAuditBundle(tampered));
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
          Cryptographic Integrity Assurance
        </div>
        <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">
          Tamper-Evident Audit Bundles (SHA-256)
        </h1>
        <p className="text-xs text-[#52635b] mt-1 max-w-2xl">
          Sign campus audit snapshots with per-section SHA-256 hashes and a Merkle-style root digest. External NAAC/NIRF assessors can drop any bundle file below to confirm zero post-export edits.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Generator Card */}
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#10201a] inline-flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#1b4d3a]" />
              Generate Signed Audit Bundle
            </h2>
            <button
              type="button"
              onClick={() => void handleGenerateBundle()}
              disabled={generating}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
            >
              {generating ? 'Hashing…' : bundle ? 'Re-Sign Snapshot' : 'Sign Current Data'}
            </button>
          </div>

          {!bundle ? (
            <div className="rounded-xl border border-dashed border-[#b9d7c5] bg-[#f6f8f5] p-8 text-center text-xs text-[#52635b]">
              Click <strong>Sign Current Data</strong> to compute canonical SHA-256 hashes for {buildings.length} buildings, {logs.length} audit logs, {fieldReadings.length} field readings, {anomalies.length} anomalies, and {tasks.length} tasks.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap sm:flex-nowrap items-start gap-4 p-4 rounded-xl bg-[#eef6f1] border border-[#b9d7c5]">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="Audit bundle verification QR"
                    className="w-24 h-24 rounded-lg border border-[#d9e2dc] bg-white p-1 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
                    {bundle.bundleId}
                  </div>
                  <div className="text-xs text-[#10201a]">
                    Signed by <strong>{bundle.preparedBy}</strong> · {new Date(bundle.generatedAt).toLocaleString()}
                  </div>
                  <div className="font-mono-tabular text-[11px] break-all bg-white border border-[#d9e2dc] rounded-lg px-2.5 py-1.5 text-[#10201a]">
                    {bundle.rootHashSha256}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadBundle}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg bg-[#10201a] text-[#facc15] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyHash()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Digest
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[#52635b] uppercase tracking-wider">
                  Section Hashes ({Object.keys(bundle.sectionHashes).length})
                </div>
                <div className="divide-y divide-[#edf2ee] border border-[#d9e2dc] rounded-lg overflow-hidden">
                  {Object.entries(bundle.sectionHashes).map(([section, hash]) => (
                    <div key={section} className="px-3 py-2 flex items-center justify-between gap-3 text-xs bg-white">
                      <span className="font-semibold text-[#10201a]">{section}</span>
                      <span className="font-mono-tabular text-[11px] text-[#52635b] truncate max-w-[200px]">
                        {hash}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Independent Verifier Card */}
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#10201a] inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#145b68]" />
            Verify External Bundle File
          </h2>

          <label className="block rounded-xl border-2 border-dashed border-[#d9e2dc] hover:border-[#1b4d3a] bg-[#f6f8f5] p-6 text-center cursor-pointer transition">
            <Upload className="w-6 h-6 text-[#1b4d3a] mx-auto mb-2" />
            <div className="text-xs font-bold text-[#10201a]">
              {verifying ? 'Verifying SHA-256 digests…' : 'Drop or choose a signed .json audit bundle'}
            </div>
            <div className="text-[11px] text-[#52635b] mt-1">
              Verification runs 100% client-side using Web Crypto SHA-256
            </div>
            <input type="file" accept=".json,application/json" onChange={(e) => void handleVerifyUpload(e)} className="sr-only" />
          </label>

          {bundle && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSelfVerify()}
                className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#eef6f1] border border-[#b9d7c5] text-[#1b4d3a] cursor-pointer"
              >
                Verify Generated Bundle
              </button>
              <button
                type="button"
                onClick={() => void handleSimulateTamperCheck()}
                className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#fee2e2] border border-[#fca5a5] text-[#a63d32] cursor-pointer"
              >
                Test Tamper Detection (+1 kWh edit)
              </button>
            </div>
          )}

          {verification && (
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                verification.valid
                  ? 'bg-[#eef6f1] border-[#1b4d3a] text-[#10201a]'
                  : 'bg-[#fee2e2] border-[#a63d32] text-[#7f1d1d]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {verification.valid ? (
                  <CheckCircle2 className="w-5 h-5 text-[#1b4d3a] shrink-0" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-[#a63d32] shrink-0" />
                )}
                <div>
                  <div className="text-sm font-bold">
                    {verification.valid
                      ? 'INTEGRITY VERIFIED — Untampered Record'
                      : 'TAMPER DETECTED — Hash Mismatch'}
                  </div>
                  <div className="text-[11px] opacity-80">{verifiedFileName}</div>
                  {verification.error && <div className="text-xs mt-1 font-medium">{verification.error}</div>}
                </div>
              </div>

              {verification.sectionChecks.length > 0 && (
                <div className="bg-white rounded-lg border border-[#d9e2dc] divide-y divide-[#edf2ee] overflow-hidden">
                  {verification.sectionChecks.map((c) => (
                    <div key={c.section} className="px-3 py-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#10201a]">{c.section}</span>
                      <span className={`font-bold text-[10px] uppercase ${c.match ? 'text-[#1b4d3a]' : 'text-[#a63d32]'}`}>
                        {c.match ? 'MATCH' : 'MODIFIED'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
