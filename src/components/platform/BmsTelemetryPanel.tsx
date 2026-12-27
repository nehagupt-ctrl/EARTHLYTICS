import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Copy,
  KeyRound,
  LogIn,
  Radio,
  RefreshCw,
  RotateCw,
  Send,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { auth } from '../../lib/firebase';
import { GatewayToolkitCard } from './GatewayToolkitCard';
import type {
  ResourceType,
  TelemetryDeviceRecord,
  TelemetryIngestRecord,
  UnattendedSpikeRule,
} from '../../types/earthlytics';

export function BmsTelemetryPanel() {
  const {
    buildings,
    user,
    signInWithGoogle,
    syncTelemetryReadings,
    telemetryDevices,
    registerTelemetryDevice,
    revokeTelemetryDevice,
    alertChannelConfig,
    alertEmail,
    showToast,
  } = useEarthlytics();
  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const [feed, setFeed] = useState<TelemetryIngestRecord[]>([]);
  const [serverDevices, setServerDevices] = useState<TelemetryDeviceRecord[]>([]);
  const [hasStaticToken, setHasStaticToken] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Device token mint form
  const [deviceId, setDeviceId] = useState('cpl-meter-01');
  const [deviceLabel, setDeviceLabel] = useState('CPL Computer Labs Main Meter');
  const [buildingScope, setBuildingScope] = useState('');
  const [mintedToken, setMintedToken] = useState<string | null>(null);
  const [minting, setMinting] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  // Unattended spike trigger rule state
  const [spikeRule, setSpikeRule] = useState<UnattendedSpikeRule>({
    enabled: false,
    thresholdPct: 15,
    channelType: alertChannelConfig.channelType,
    webhookUrl: alertChannelConfig.webhookUrl || '',
    emailTo: alertEmail || '',
    updatedAt: '',
  });
  const [savingRule, setSavingRule] = useState(false);

  // Test telemetry push form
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
        devices?: TelemetryDeviceRecord[];
        spikeRule?: UnattendedSpikeRule;
        hasStaticTokenConfigured?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setFeedError(data.error || 'Could not load telemetry feed.');
        return;
      }
      setFeed(Array.isArray(data.readings) ? data.readings : []);
      if (Array.isArray(data.devices)) setServerDevices(data.devices);
      if (data.spikeRule) setSpikeRule(data.spikeRule);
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

  const mergedDevices = useMemo(() => {
    const map = new Map<string, TelemetryDeviceRecord>();
    for (const d of serverDevices) map.set(d.deviceId, d);
    for (const d of telemetryDevices) {
      const existing = map.get(d.deviceId);
      if (!existing) {
        map.set(d.deviceId, d);
      } else {
        map.set(d.deviceId, {
          ...d,
          status: existing.status === 'revoked' || d.status === 'revoked' ? 'revoked' : d.status,
          lastSeenAt: existing.lastSeenAt || d.lastSeenAt,
          lastReadingSummary: existing.lastReadingSummary || d.lastReadingSummary,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }, [serverDevices, telemetryDevices]);

  const mintOrRotateDeviceToken = async (targetDeviceId: string, label: string, scopeCode: string) => {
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
          deviceId: targetDeviceId.trim(),
          label: label.trim() || targetDeviceId.trim(),
          buildingCode: scopeCode || undefined,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        device?: TelemetryDeviceRecord;
        buildingCode?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setFeedError(data.error || 'Could not generate telemetry token.');
        return;
      }
      setMintedToken(data.token);
      setDeviceId(targetDeviceId);
      if (data.device) {
        await registerTelemetryDevice(data.device);
      }
      if (data.buildingCode && data.buildingCode !== 'ANY') {
        setPushBuildingCode(data.buildingCode);
      }
      showToast(`Issued 90-day rotatable key for ${targetDeviceId}`);
      await loadFeed();
    } catch {
      setFeedError('Token generation failed.');
    } finally {
      setMinting(false);
    }
  };

  const handleMintToken = async (e: FormEvent) => {
    e.preventDefault();
    await mintOrRotateDeviceToken(deviceId, deviceLabel, buildingScope);
  };

  const handleSaveSpikeRule = async (e: FormEvent) => {
    e.preventDefault();
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setSavingRule(true);
    setFeedError(null);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/telemetry/rules', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          enabled: spikeRule.enabled,
          thresholdPct: spikeRule.thresholdPct,
          channelType: spikeRule.channelType,
          webhookUrl: spikeRule.webhookUrl || '',
          emailTo: spikeRule.emailTo || '',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; rule?: UnattendedSpikeRule; error?: string };
      if (!res.ok || !data.rule) {
        setFeedError(data.error || 'Could not save unattended spike rule.');
        return;
      }
      setSpikeRule(data.rule);
      showToast(
        data.rule.enabled
          ? `Auto-alert rule active (>= +${data.rule.thresholdPct}% via ${data.rule.channelType.toUpperCase()})`
          : 'Unattended spike trigger paused'
      );
    } catch {
      setFeedError('Could not update unattended spike trigger.');
    } finally {
      setSavingRule(false);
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
      const data = (await res.json()) as {
        ok?: boolean;
        reading?: TelemetryIngestRecord;
        error?: string;
      };
      if (!res.ok || !data.reading) {
        setFeedError(data.error || 'Telemetry push rejected.');
        return;
      }
      const alertSuffix = data.reading.autoAlertTriggered
        ? ` · Auto-alert triggered (${data.reading.autoAlertStatus})`
        : '';
      showToast(
        `Ingested ${data.reading.value.toLocaleString()} ${data.reading.unit} from ${data.reading.deviceId}${alertSuffix}`
      );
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

  const unsyncedCount = feed.filter((r) => !r.syncedToAudit).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Smart-Meter &amp; BMS Telemetry Gateway</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Persistent disk ingestion with automatic spike alerts, rotatable HMAC keys, and revocable device registry synced to Firestore.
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
                  const targets = unsyncedCount > 0 ? feed.filter((r) => !r.syncedToAudit) : feed;
                  void syncTelemetryReadings(targets)
                    .then(() => loadFeed())
                    .finally(() => setSyncingAll(false));
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" /> Sync {unsyncedCount > 0 ? unsyncedCount : feed.length} to Ledger
              </button>
            )}
          </div>
        )}
      </div>

      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-[#fef9e7] border border-[#e6ad3a]/70 text-xs text-[#4a3208]">
          <div>
            <strong className="text-[#10201a]">Google Sign-In required:</strong> Sign in with your verified campus account to mint or revoke device tokens, configure unattended spike alerts, and sync BMS packets.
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
              <KeyRound className="w-4 h-4 text-[#1b4d3a]" /> Provision or Rotate Device Key
            </div>
            <span className="text-[11px] font-mono-tabular text-[#52635b]">
              Static key: {hasStaticToken ? 'Active' : 'Not set'}
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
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
              <label htmlFor="bms-device-label" className="block font-semibold text-[#52635b] mb-1">
                Meter Label
              </label>
              <input
                id="bms-device-label"
                type="text"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="CPL Solar / Main"
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="bms-scope" className="block font-semibold text-[#52635b] mb-1">
                Building Scope
              </label>
              <select
                id="bms-scope"
                value={buildingScope}
                onChange={(e) => setBuildingScope(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                <option value="">All campus blocks</option>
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
            className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            {minting ? 'Signing Token...' : 'Issue 90-Day HMAC Device Token'}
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
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" /> {pushingTest ? 'Pushing Telemetry...' : 'Send Live Test Reading to /api/ingest-meter'}
              </button>
            </div>
          )}
        </form>

        {/* Unattended Auto-Spike Trigger Rules */}
        <form
          onSubmit={(e) => void handleSaveSpikeRule(e)}
          className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <BellRing className="w-4 h-4 text-[#a63d32]" /> Unattended Server Spike Trigger
            </div>
            <label className="inline-flex items-center gap-2 font-semibold text-[#10201a] cursor-pointer">
              <input
                type="checkbox"
                checked={spikeRule.enabled}
                onChange={(e) => setSpikeRule((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="accent-[#1b4d3a]"
              />
              {spikeRule.enabled ? 'Auto-Trigger Active' : 'Paused'}
            </label>
          </div>
          <p className="text-[#52635b] leading-relaxed">
            Evaluates every incoming BMS packet on arrival against the building baseline. Spikes exceeding the threshold automatically fire an alert even when no browser is open.
          </p>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="auto-rule-threshold" className="block font-semibold text-[#52635b] mb-1">
                Spike Threshold (+%)
              </label>
              <input
                id="auto-rule-threshold"
                type="number"
                min={5}
                max={100}
                value={spikeRule.thresholdPct}
                onChange={(e) => setSpikeRule((prev) => ({ ...prev, thresholdPct: Number(e.target.value) || 15 }))}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="auto-rule-channel" className="block font-semibold text-[#52635b] mb-1">
                Auto-Alert Destination
              </label>
              <select
                id="auto-rule-channel"
                value={spikeRule.channelType}
                onChange={(e) =>
                  setSpikeRule((prev) => ({
                    ...prev,
                    channelType: e.target.value as UnattendedSpikeRule['channelType'],
                  }))
                }
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                <option value="slack">Slack Incoming Webhook</option>
                <option value="teams">Microsoft Teams Webhook</option>
                <option value="webhook">Custom HTTPS Webhook</option>
                <option value="email">Server Email (Resend / SMTP)</option>
              </select>
            </div>
          </div>

          {spikeRule.channelType === 'email' ? (
            <div>
              <label htmlFor="auto-rule-email" className="block font-semibold text-[#52635b] mb-1">
                Escalation Recipient Email
              </label>
              <input
                id="auto-rule-email"
                type="email"
                value={spikeRule.emailTo || ''}
                onChange={(e) => setSpikeRule((prev) => ({ ...prev, emailTo: e.target.value }))}
                placeholder="estate@abbs.edu.in"
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="auto-rule-url" className="block font-semibold text-[#52635b] mb-1">
                HTTPS Webhook Endpoint
              </label>
              <input
                id="auto-rule-url"
                type="url"
                value={spikeRule.webhookUrl || ''}
                onChange={(e) => setSpikeRule((prev) => ({ ...prev, webhookUrl: e.target.value }))}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-[#52635b]">
              {spikeRule.updatedAt ? `Saved ${spikeRule.updatedAt.slice(0, 16).replace('T', ' ')}` : 'Not saved yet'}
            </span>
            <button
              type="submit"
              disabled={!user || savingRule}
              className="px-4 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {savingRule ? 'Saving Rule...' : 'Save Auto-Alert Rule'}
            </button>
          </div>
        </form>
      </div>

      {/* Revocable Device Registry */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#edf2ee] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
            <ShieldAlert className="w-4 h-4 text-[#145b68]" /> Revocable Smart-Meter Registry (Firestore + Server)
          </div>
          <span className="text-xs font-mono-tabular text-[#52635b]">{mergedDevices.length} registered device(s)</span>
        </div>
        {mergedDevices.length === 0 ? (
          <p className="px-5 py-5 text-xs text-[#52635b]">
            No device keys provisioned yet. Issue a 90-day HMAC device token above to register your first meter or solar inverter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2.5 px-4">Device ID</th>
                  <th className="py-2.5 px-4">Scope</th>
                  <th className="py-2.5 px-4">Key Status</th>
                  <th className="py-2.5 px-4">Last Packet</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {mergedDevices.map((d) => (
                  <tr key={d.deviceId}>
                    <td className="py-2.5 px-4">
                      <div className="font-mono-tabular font-semibold text-[#10201a]">{d.deviceId}</div>
                      <div className="text-[11px] text-[#52635b]">{d.label}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-[#52635b]">{d.buildingCode || 'ANY'}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`font-semibold capitalize ${
                          d.status === 'active' ? 'text-[#1b4d3a]' : 'text-[#a63d32]'
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-[#52635b]">
                      {d.lastReadingSummary ? (
                        <div>
                          <div className="font-mono-tabular text-[#10201a]">{d.lastReadingSummary}</div>
                          <div className="text-[10px]">{d.lastSeenAt?.slice(0, 16).replace('T', ' ')}</div>
                        </div>
                      ) : (
                        'Awaiting first push'
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!user || minting}
                          onClick={() => void mintOrRotateDeviceToken(d.deviceId, d.label, d.buildingCode || '')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                        >
                          <RotateCw className="w-3 h-3" /> Rotate Key
                        </button>
                        {d.status === 'active' && (
                          <button
                            type="button"
                            disabled={!user}
                            onClick={() => void revokeTelemetryDevice(d.deviceId)}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-[#fdf2f2] text-[#a63d32] border border-[#f5c2c0] rounded hover:bg-[#fbe3e3] cursor-pointer whitespace-nowrap"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
        <pre className="p-3.5 rounded-lg bg-[#10201a] text-[#d9e2dc] font-mono-tabular text-[11px] overflow-x-auto leading-relaxed">
          {curlSnippet}
        </pre>
      </section>

      {/* Incoming Telemetry Feed */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#edf2ee] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#10201a]">Persisted Smart-Meter Telemetry Feed</h2>
          <span className="text-xs font-mono-tabular text-[#52635b]">{feed.length} reading(s)</span>
        </div>
        {feed.length === 0 ? (
          <p className="px-5 py-6 text-xs text-[#52635b]">
            No automated telemetry packets received yet. Provision a device token above and click{' '}
            <strong>Send Live Test Reading</strong> or push from your campus script to see persisted packets appear here.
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
                  <th className="py-2.5 px-4">Auto-Alert</th>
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
                    <td className="py-2.5 px-4 text-[11px]">
                      {r.autoAlertTriggered ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#a63d32]">
                          <AlertTriangle className="w-3 h-3" />
                          {r.autoAlertStatus === 'sent'
                            ? 'Alert sent'
                            : r.autoAlertStatus === 'failed'
                              ? 'Delivery failed'
                              : 'Logged only'}
                        </span>
                      ) : (
                        <span className="text-[#52635b]">Normal</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-[#52635b]">
                      {r.receivedAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {r.syncedToAudit ? (
                        <span className="text-[11px] font-semibold text-[#1b4d3a]">Synced</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void syncTelemetryReadings([r]).then(() => loadFeed())
                          }
                          className="px-2.5 py-1 text-[11px] font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
                        >
                          Sync Row
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <GatewayToolkitCard devices={mergedDevices} />
    </div>
  );
}
