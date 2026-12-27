import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Mail,
  MessageCircle,
  Send,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';

const DIGEST_PREFS_KEY = 'earthlytics_digest_prefs_v1';

interface DigestPrefs {
  recipientEmail: string;
  ccEmail: string;
  spikeThresholdPct: number;
  overdueDays: number;
  includeResolved: boolean;
}

const DEFAULT_PREFS: DigestPrefs = {
  recipientEmail: 'sustainability@abbs.edu.in',
  ccEmail: '',
  spikeThresholdPct: 12,
  overdueDays: 3,
  includeResolved: false,
};

function loadPrefs(): DigestPrefs {
  try {
    const raw = window.localStorage.getItem(DIGEST_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<DigestPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function AuditDigestView() {
  const {
    buildings,
    logs,
    anomalies,
    fieldReadings,
    tasks,
    settings,
    showToast,
  } = useEarthlytics();

  const [prefs, setPrefs] = useState<DigestPrefs>(loadPrefs);
  const [copied, setCopied] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    try {
      window.localStorage.setItem(DIGEST_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore quota errors
    }
  }, [prefs]);

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const prevMonth = months.length > 1 ? months[months.length - 2] : latestMonth;

  const digest = useMemo(() => {
    const sum = (month: string, resource: 'electricity' | 'water' | 'waste') =>
      logs
        .filter((l) => l.month === month && l.resource === resource)
        .reduce((s, l) => s + l.value, 0);

    const elecNow = sum(latestMonth, 'electricity');
    const elecPrev = sum(prevMonth, 'electricity');
    const waterNow = sum(latestMonth, 'water');
    const waterPrev = sum(prevMonth, 'water');
    const wasteNow = sum(latestMonth, 'waste');
    const wastePrev = sum(prevMonth, 'waste');

    const delta = (now: number, prev: number) =>
      prev > 0 ? Number((((now - prev) / prev) * 100).toFixed(1)) : 0;

    const elecCo2Tonnes = Number(((elecNow * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(2));
    const estCostInr = Math.round(elecNow * settings.electricityTariffInr + waterNow * settings.waterTariffInr);

    const flaggedAnomalies = anomalies.filter((a) => {
      if (!prefs.includeResolved && a.status === 'resolved') return false;
      return Math.abs(a.deviationPct) >= prefs.spikeThresholdPct || a.status !== 'resolved';
    });

    const nowMs = Date.now();
    const overdueReadings = fieldReadings.filter((r) => {
      if (r.approvalStatus !== 'pending') return false;
      const ageDays = (nowMs - new Date(r.createdAt).getTime()) / 86_400_000;
      return Number.isFinite(ageDays) ? ageDays >= prefs.overdueDays : false;
    });

    const allPending = fieldReadings.filter((r) => r.approvalStatus === 'pending');

    const openTasks = tasks.filter((t) => t.status !== 'completed');

    const recommendations: string[] = [];
    if (delta(elecNow, elecPrev) > prefs.spikeThresholdPct) {
      recommendations.push(`Electricity jumped ${delta(elecNow, elecPrev)}% vs ${prevMonth} — audit HVAC schedules and lab loads.`);
    }
    if (delta(waterNow, waterPrev) > prefs.spikeThresholdPct) {
      recommendations.push(`Water use rose ${delta(waterNow, waterPrev)}% vs ${prevMonth} — inspect hostel and canteen valves for leaks.`);
    }
    if (allPending.length > 0) {
      recommendations.push(`Clear ${allPending.length} pending student meter submission(s) in Approvals Queue to keep baselines verified.`);
    }
    if (flaggedAnomalies.length > 0) {
      recommendations.push(`Prioritize ${flaggedAnomalies.length} flagged anomaly alert(s), starting with the highest deviation block.`);
    }
    if (recommendations.length === 0) {
      recommendations.push('All monitored resources are tracking within configured alert thresholds this period.');
    }

    return {
      elecNow,
      elecPrev,
      elecDelta: delta(elecNow, elecPrev),
      waterNow,
      waterPrev,
      waterDelta: delta(waterNow, waterPrev),
      wasteNow,
      wastePrev,
      wasteDelta: delta(wasteNow, wastePrev),
      elecCo2Tonnes,
      estCostInr,
      flaggedAnomalies,
      overdueReadings,
      allPending,
      openTasks,
      recommendations,
    };
  }, [anomalies, fieldReadings, latestMonth, logs, prefs.includeResolved, prefs.overdueDays, prefs.spikeThresholdPct, prevMonth, settings.electricityTariffInr, settings.gridEmissionFactorKgPerKwh, settings.waterTariffInr, tasks]);

  const emailSubject = `${settings.campusName} — Sustainability Audit Digest (${latestMonth})`;

  const emailPlainText = useMemo(() => {
    const bName = (id: string) => buildings.find((b) => b.id === id)?.shortName || id.toUpperCase();
    return [
      `${settings.campusName} — Monthly Sustainability Digest (${latestMonth})`,
      `Compared against: ${prevMonth}`,
      '',
      '1. KEY METRICS',
      `- Electricity: ${digest.elecNow.toLocaleString()} kWh (${digest.elecDelta > 0 ? '+' : ''}${digest.elecDelta}% MoM)`,
      `- Water: ${digest.waterNow.toLocaleString()} kL (${digest.waterDelta > 0 ? '+' : ''}${digest.waterDelta}% MoM)`,
      `- Waste: ${digest.wasteNow.toLocaleString()} kg (${digest.wasteDelta > 0 ? '+' : ''}${digest.wasteDelta}% MoM)`,
      `- Estimated Monthly Utility Cost: INR ${digest.estCostInr.toLocaleString()}`,
      `- Monthly Power Emissions: ${digest.elecCo2Tonnes} tCO2e`,
      '',
      `2. FLAGGED ANOMALIES (${digest.flaggedAnomalies.length}, threshold >= ${prefs.spikeThresholdPct}%)`,
      ...(digest.flaggedAnomalies.length
        ? digest.flaggedAnomalies.map(
            (a) => `- [${a.severity.toUpperCase()}] ${bName(a.buildingId)} (${a.resource}): ${a.summary} (${a.deviationPct > 0 ? '+' : ''}${a.deviationPct}%)`
          )
        : ['- None']),
      '',
      `3. PENDING APPROVALS (${digest.allPending.length} total, ${digest.overdueReadings.length} overdue >= ${prefs.overdueDays} days)`,
      '',
      '4. RECOMMENDED ACTIONS',
      ...digest.recommendations.map((r, i) => `${i + 1}. ${r}`),
    ].join('\n');
  }, [buildings, digest, latestMonth, prefs.overdueDays, prefs.spikeThresholdPct, prevMonth, settings.campusName]);

  const handleCopyBody = async () => {
    try {
      await navigator.clipboard.writeText(emailPlainText);
      setCopied(true);
      showToast('Copied digest email body');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed — select text manually');
    }
  };

  const handleOpenMailto = () => {
    const params = new URLSearchParams();
    if (prefs.ccEmail.trim()) params.set('cc', prefs.ccEmail.trim());
    params.set('subject', emailSubject);
    params.set('body', emailPlainText);
    const link = document.createElement('a');
    link.href = `mailto:${encodeURIComponent(prefs.recipientEmail.trim())}?${params.toString()}`;
    link.click();
  };

  const handleDownloadHtml = () => {
    const esc = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(emailSubject)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #10201a; max-width: 780px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #1b4d3a; }
  .sub { color: #52635b; font-size: 13px; margin-bottom: 24px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
  .card { border: 1px solid #d9e2dc; border-radius: 10px; padding: 14px; }
  .val { font-size: 20px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
  h2 { font-size: 15px; border-bottom: 1px solid #d9e2dc; padding-bottom: 6px; margin-top: 24px; }
  ul { padding-left: 18px; font-size: 13px; }
  @media print { body { margin: 12px auto; } }
</style>
</head>
<body>
  <h1>${esc(settings.campusName)} — Monthly Audit Digest</h1>
  <div class="sub">Period ${esc(latestMonth)} vs ${esc(prevMonth)} · Recipient: ${esc(prefs.recipientEmail)}</div>
  <div class="grid">
    <div class="card"><div>Electricity</div><div class="val">${digest.elecNow.toLocaleString()} kWh</div><div>${digest.elecDelta > 0 ? '+' : ''}${digest.elecDelta}% MoM</div></div>
    <div class="card"><div>Water</div><div class="val">${digest.waterNow.toLocaleString()} kL</div><div>${digest.waterDelta > 0 ? '+' : ''}${digest.waterDelta}% MoM</div></div>
    <div class="card"><div>Waste</div><div class="val">${digest.wasteNow.toLocaleString()} kg</div><div>${digest.wasteDelta > 0 ? '+' : ''}${digest.wasteDelta}% MoM</div></div>
  </div>
  <h2>Flagged Anomalies (${digest.flaggedAnomalies.length})</h2>
  <ul>${digest.flaggedAnomalies.map((a) => `<li><strong>${esc(a.buildingId.toUpperCase())}</strong> (${esc(a.resource)}): ${esc(a.summary)} (${a.deviationPct}%)</li>`).join('') || '<li>No anomalies above threshold.</li>'}</ul>
  <h2>Pending Approvals</h2>
  <p style="font-size:13px">${digest.allPending.length} total pending student submissions (${digest.overdueReadings.length} overdue by ${prefs.overdueDays}+ days).</p>
  <h2>Recommended Actions</h2>
  <ul>${digest.recommendations.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-digest-${latestMonth}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded printable HTML digest');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#52635b]">Executive Briefing · Period {latestMonth}</p>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">Monthly Audit Digest &amp; Alerts</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyBody()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
          >
            {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-[#15803d]" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Email Body'}
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Digest
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(emailPlainText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#15803d] text-white hover:bg-[#166534]"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            {t('share.whatsappDigest')}
          </a>
          <button
            type="button"
            onClick={handleOpenMailto}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Open Email Draft
          </button>
        </div>
      </div>

      {/* Alert Configuration */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
          <BellRing className="w-4 h-4 text-[#1b4d3a]" />
          Alert Rules &amp; Recipient Preferences
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[#52635b] block">Primary Recipient</span>
            <input
              type="email"
              value={prefs.recipientEmail}
              onChange={(e) => setPrefs((p) => ({ ...p, recipientEmail: e.target.value }))}
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#52635b] block">CC (optional)</span>
            <input
              type="email"
              value={prefs.ccEmail}
              onChange={(e) => setPrefs((p) => ({ ...p, ccEmail: e.target.value }))}
              placeholder="principal@abbs.edu.in"
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#52635b] block">Spike Alert Threshold (%)</span>
            <input
              type="number"
              min={1}
              max={100}
              value={prefs.spikeThresholdPct}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, spikeThresholdPct: Math.max(1, Number(e.target.value) || 12) }))
              }
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#52635b] block">Overdue Reading Alert (days)</span>
            <input
              type="number"
              min={1}
              max={30}
              value={prefs.overdueDays}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, overdueDays: Math.max(1, Number(e.target.value) || 3) }))
              }
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
            />
          </label>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[#52635b] cursor-pointer">
          <input
            type="checkbox"
            checked={prefs.includeResolved}
            onChange={(e) => setPrefs((p) => ({ ...p, includeResolved: e.target.checked }))}
            className="accent-[#1b4d3a]"
          />
          Include resolved anomalies in the monthly digest
        </label>
      </div>

      {/* Live Digest Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Electricity ({latestMonth})</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {digest.elecNow.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWh</span>
          </div>
          <div className={`font-mono-tabular text-[11px] mt-0.5 font-semibold ${digest.elecDelta > 0 ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}>
            {digest.elecDelta > 0 ? '+' : ''}{digest.elecDelta}% vs {prevMonth}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Water ({latestMonth})</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {digest.waterNow.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kL</span>
          </div>
          <div className={`font-mono-tabular text-[11px] mt-0.5 font-semibold ${digest.waterDelta > 0 ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}>
            {digest.waterDelta > 0 ? '+' : ''}{digest.waterDelta}% vs {prevMonth}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Est. Utility Cost</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{digest.estCostInr.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            {digest.elecCo2Tonnes} tCO₂e from power
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Pending Queue Status</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#b45309] mt-1">
            {digest.allPending.length}
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            {digest.overdueReadings.length} overdue ≥ {prefs.overdueDays}d
          </div>
        </div>
      </div>

      {/* Preview Cards */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#b45309]" />
            Flagged Anomalies ({digest.flaggedAnomalies.length})
          </h2>
          {digest.flaggedAnomalies.length === 0 ? (
            <p className="text-xs text-[#52635b]">No anomalies exceed your {prefs.spikeThresholdPct}% threshold.</p>
          ) : (
            <div className="divide-y divide-[#edf2ee]">
              {digest.flaggedAnomalies.map((a) => (
                <div key={a.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-[#10201a]">
                      {a.buildingId.toUpperCase()} · <span className="capitalize">{a.resource}</span>
                    </div>
                    <div className="text-[#52635b] mt-0.5">{a.summary}</div>
                  </div>
                  <span className="font-mono-tabular font-bold text-[#b91c1c] shrink-0">
                    {a.deviationPct > 0 ? '+' : ''}{a.deviationPct}%
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="pt-2 border-t border-[#edf2ee]">
            <div className="text-xs font-bold text-[#10201a] mb-1.5">Recommended Actions</div>
            <ul className="space-y-1 text-xs text-[#3b5146] list-disc pl-4">
              {digest.recommendations.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#1b4d3a]" />
            Email Draft Preview
          </h2>
          <div className="text-xs text-[#52635b] space-y-0.5">
            <div><strong>To:</strong> {prefs.recipientEmail || '—'}</div>
            <div><strong>Subject:</strong> {emailSubject}</div>
          </div>
          <pre className="p-3.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[11px] leading-relaxed text-[#10201a] whitespace-pre-wrap font-mono overflow-x-auto max-h-72">
            {emailPlainText}
          </pre>
        </div>
      </div>
    </div>
  );
}
