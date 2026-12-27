import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, LogIn, Radio, RefreshCw, Send, Upload } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { auth } from '../../lib/firebase';
import type { ResourceType, TelemetryIngestRecord } from '../../types/earthlytics';

export function BmsTelemetryPanel() {
  const { buildings, user, signInWithGoogle, syncTelemetryReadings, showToast } = useEarthlytics();
  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const [feed, setFeed] = useState<TelemetryIngestRecord[]>([]);
  const [hasStaticToken, setHasStaticToken] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Device token mint form
  const [deviceId, setDeviceId] = useState('cpl-meter-01');
  const [buildingScope, setBuildingScope] = useState('');
  const [mintedToken, setMintedToken] = useState<string | null>(null);
  const [minting, setMinting] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  // Test telemetry push form (verifies /api/ingest-meter with generated token)
  const [pushBuildingCode, setPushBuildingCode] = useState('CPL');
  const [pushResource, setPushResource] = useState<ResourceType>('electricity');
  const [pushValue, setPushValue] = useState('15420');
  const [pushingTest, setPushingTest] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  const loadFeed = useCallback(async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setLoadingFeed(true);
    setFeedError(null);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/telemetry/feed', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json()) as {
        readings?: TelemetryIngestRecord[];
        hasStaticTokenConfigured?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setFeedError(data.error || 'Could not load telemetry feed.');
        return;
      }
      setFeed(Array.isArray(data.readings) ? data.readings : []);
      setHasStaticToken(Boolean(data.hasStaticTokenConfigured));
    } catch {
      setFeedError('Failed to connect to telemetry gateway.');
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadFeed();
    }
  }, [loadFeed, user]);

  const handleMintToken = async (e: FormEvent) => {
    e.preventDefault();
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setMinting(true);
    setFeedError(null);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/telemetry/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          deviceId: deviceId.trim(),
          buildingCode: buildingScope || undefined,
        }),
      });
      const data = (await res.json()) as { token?: string; buildingCode?: string; error?: string };
      if (!res.ok || !data.token) {
        setFeedError(data.error || 'Could not generate telemetry token.');
        return;
      }
      setMintedToken(data.token);
      if (data.buildingCode && data.buildingCode !== 'ANY') {
        setPushBuildingCode(data.buildingCode);
      }
      showToast(`Generated 90-day device token for ${deviceId}`);
    } catch {
      setFeedError('Token generation failed.');
    } finally {
      setMinting(false);
    }
  };

  const handleSendSamplePush = async () => {
    if (!mintedToken) return;
    const numericVal = Number(pushValue);
    if (!Number.isFinite(numericVal) || numericVal < 0) return;

    setPushingTest(true);
    setFeedError(null);
    try {
      const res = await fetch('/api/ingest-meter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mintedToken}`,
        },
        body: JSON.stringify({
          deviceId: deviceId.trim(),
          buildingCode: pushBuildingCode,
          resource: pushResource,
          month: '2026-12',
          value: numericVal,
          notes: 'Verified gateway push from Smart-Meter API console',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; reading?: TelemetryIngestRecord; error?: string };
      if (!res.ok || !data.reading) {
        setFeedError(data.error || 'Telemetry push rejected.');
        return;
      }
      showToast(`Ingested ${data.reading.value.toLocaleString()} ${data.reading.unit} from ${data.reading.deviceId}`);
      await loadFeed();
    } catch {
      setFeedError('Sample push request failed.');
    } finally {
      setPushingTest(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-app-url';
  const curlSnippet = `curl -X POST "${origin}/api/ingest-meter" \\
  -H "Authorization: Bearer ${mintedToken || '<YOUR_DEVICE_TOKEN>'}" \\
  -H "Content-Type: application/json" \\
  -d '{"buildingCode":"${pushBuildingCode}","resource":"${pushResource}","month":"2026-12","value":${Number(pushValue) || 15420}}'`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Smart-Meter &amp; BMS Telemetry Gateway</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Connect rooftop solar inverters, sub-meters, or scheduled Python/cron scripts to push live readings into{' '}
            <code className="font-mono-tabular text-[#1b4d3a]">POST /api/ingest-meter</code>.
          </p>
        </div>

        {user && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loadingFeed}
              onClick={() => void loadFeed()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingFeed ? 'animate-spin' : ''}`} /> Refresh Feed
            </button>
            {feed.length > 0 && (
              <button
                type="button"
                disabled={syncingAll}
                onClick={() => {
                  setSyncingAll(true);
                  void syncTelemetryReadings(feed).finally(() => setSyncingAll(false));
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" /> Import All ({feed.length}) to Audit Ledger
              </button>
            )}
          </div>
        )}
      </div>

      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-[#fef9e7] border border-[#e6ad3a]/70 text-xs text-[#4a3208]">
          <div>
            <strong className="text-[#10201a]">Google Sign-In required:</strong> Sign in with your verified campus account to mint device tokens and inspect live BMS telemetry readings.
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" /> Sign in with Google
          </button>
        </div>
      )}

      {feedError && (
        <div className="px-4 py-3 rounded-lg bg-[#fdf2f2] border border-[#f5c2c0] text-xs text-[#a63d32]">
          {feedError}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Mint Scoped Device Token */}
        <form
          onSubmit={(e) => void handleMintToken(e)}
          className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <KeyRound className="w-4 h-4 text-[#1b4d3a]" /> Generate Scoped Meter Token
            </div>
            <span className="text-[11px] font-mono-tabular text-[#52635b]">
              Env static token: {hasStaticToken ? 'Active' : 'Not set'}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="bms-device-id" className="block font-semibold text-[#52635b] mb-1">
                Device / Inverter ID
              </label>
              <input
                id="bms-device-id"
                type="text"
                required
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="cpl-meter-01"
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="bms-scope" className="block font-semibold text-[#52635b] mb-1">
                Restrict to Building (optional)
              </label>
              <select
                id="bms-scope"
                value={buildingScope}
                onChange={(e) => setBuildingScope(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                <option value="">All campus buildings</option>
                {nonConcept.map((b) => (
                  <option key={b.id} value={b.code}>
                    {b.code} — {b.shortName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={!user || minting}
            className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-45 cursor-pointer"
          >
            {minting ? 'Signing Token...' : 'Mint 90-Day HMAC Device Token'}
          </button>

          {mintedToken && (
            <div className="space-y-3 pt-3 border-t border-[#edf2ee]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#1b4d3a]">Issued Bearer Token (copy once):</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(mintedToken);
                    setCopiedToken(true);
                    window.setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10201a] underline cursor-pointer"
                >
                  {copiedToken ? <Check className="w-3 h-3 text-[#1b4d3a]" /> : <Copy className="w-3 h-3" />}
                  {copiedToken ? 'Copied' : 'Copy Token'}
                </button>
              </div>
              <div className="p-2.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] font-mono-tabular text-[11px] break-all text-[#10201a]">
                {mintedToken}
              </div>

              <div className="grid sm:grid-cols-3 gap-2 pt-1">
                <select
                  aria-label="Test push building"
                  value={pushBuildingCode}
                  onChange={(e) => setPushBuildingCode(e.target.value)}
                  className="px-2.5 py-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  {nonConcept.map((b) => (
                    <option key={b.id} value={b.code}>
                      {b.code}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Test push resource"
                  value={pushResource}
                  onChange={(e) => setPushResource(e.target.value as ResourceType)}
                  className="px-2.5 py-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  <option value="electricity">Electricity (kWh)</option>
                  <option value="water">Water (kL)</option>
                  <option value="waste">Waste (kg)</option>
                </select>
                <input
                  type="number"
                  aria-label="Test push numeric value"
                  value={pushValue}
                  onChange={(e) => setPushValue(e.target.value)}
                  className="px-2.5 py-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
                />
              </div>
              <button
                type="button"
                disabled={pushingTest}
                onClick={() => void handleSendSamplePush()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> {pushingTest ? 'Pushing Telemetry...' : 'Send Live Test Reading to /api/ingest-meter'}
              </button>
            </div>
          )}
        </form>

        {/* Webhook Integration Snippet */}
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <Radio className="w-4 h-4 text-[#145b68]" /> BMS &amp; Solar Inverter Integration Guide
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(curlSnippet);
                setCopiedCurl(true);
                window.setTimeout(() => setCopiedCurl(false), 2000);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1b4d3a] underline cursor-pointer"
            >
              {copiedCurl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedCurl ? 'Copied curl' : 'Copy curl'}
            </button>
          </div>
          <p className="text-[#52635b] leading-relaxed">
            Configure rooftop inverters, Modbus/BACnet bridge scripts, or campus cron jobs to send authenticated JSON payloads with either a minted device token or{' '}
            <code className="font-mono-tabular text-[#10201a]">BMS_INGEST_TOKEN</code>.
          </p>
          <pre className="p-3.5 rounded-lg bg-[#10201a] text-[#d9e2dc] font-mono-tabular text-[11px] overflow-x-auto leading-relaxed">
            {curlSnippet}
          </pre>
          <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-[#52635b]">
            <div className="p-2.5 rounded-lg bg-[#f6f8f5] border border-[#edf2ee]">
              <div className="font-semibold text-[#10201a]">Resources</div>
              <div>electricity, water, waste</div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#f6f8f5] border border-[#edf2ee]">
              <div className="font-semibold text-[#10201a]">Scope Lock</div>
              <div>Optional block-code binding</div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#f6f8f5] border border-[#edf2ee]">
              <div className="font-semibold text-[#10201a]">Buffer</div>
              <div>Latest 100 verified pushes</div>
            </div>
          </div>
        </section>
      </div>

      {/* Incoming Telemetry Feed */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#edf2ee] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#10201a]">Incoming Smart-Meter Telemetry Feed</h2>
          <span className="text-xs font-mono-tabular text-[#52635b]">{feed.length} reading(s)</span>
        </div>
        {feed.length === 0 ? (
          <p className="px-5 py-6 text-xs text-[#52635b]">
            No automated telemetry packets received since server boot. Mint a device token above and click{' '}
            <strong>Send Live Test Reading</strong> or push from your campus script to see live packets appear here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2.5 px-4">Device ID</th>
                  <th className="py-2.5 px-4">Block · Resource</th>
                  <th className="py-2.5 px-4">Month</th>
                  <th className="py-2.5 px-4 text-right">Reading</th>
                  <th className="py-2.5 px-4">Received</th>
                  <th className="py-2.5 px-4 text-right">Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {feed.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono-tabular font-semibold text-[#10201a]">{r.deviceId}</td>
                    <td className="py-2.5 px-4">
                      {r.buildingCode} · <span className="capitalize text-[#52635b]">{r.resource}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular">{r.month}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[#1b4d3a]">
                      {r.value.toLocaleString()} {r.unit}
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-[#52635b]">
                      {r.receivedAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void syncTelemetryReadings([r])}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded hover:border-[#1b4d3a] cursor-pointer"
                      >
                        Sync Row
                      </button>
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
