import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Trophy,
  ZapOff,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type { DepartmentCode } from '../../types/earthlytics';

interface ChallengePreset {
  id: string;
  label: string;
  durationMin: number;
  reductionPct: number;
  summary: string;
}

interface CompletedChallengeRecord {
  id: string;
  title: string;
  buildingCode: string;
  buildingName: string;
  departmentCode: DepartmentCode;
  durationMin: number;
  elapsedSec: number;
  reductionPct: number;
  savedKwh: number;
  savedInr: number;
  savedCo2Kg: number;
  completedAt: string;
}

const HISTORY_STORAGE_KEY = 'earthlytics_powerdown_history_v1';

const CHALLENGE_PRESETS: ChallengePreset[] = [
  {
    id: 'lights-off-60',
    label: '60-Min Lights-Off Hour',
    durationMin: 60,
    reductionPct: 35,
    summary: 'Turn off corridor lights, idle fans, and non-essential lab screens for one hour.',
  },
  {
    id: 'ac-26-90',
    label: '90-Min AC 26°C Sprint',
    durationMin: 90,
    reductionPct: 22,
    summary: 'Raise AC setpoints to 26°C with ceiling fans across occupied lecture halls.',
  },
  {
    id: 'lab-standby-45',
    label: '45-Min Lab Shutdown',
    durationMin: 45,
    reductionPct: 48,
    summary: 'Power down idle desktops, projectors, and UPS standby loops between batches.',
  },
  {
    id: 'demo-5',
    label: '5-Min Demo Sprint',
    durationMin: 5,
    reductionPct: 30,
    summary: 'Short live demonstration timer for eco-club meetings and campus events.',
  },
];

function loadHistory(): CompletedChallengeRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CompletedChallengeRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PowerDownChallengeView() {
  const { buildings, logs, departments, settings, showToast } = useEarthlytics();
  const coreBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const [presetId, setPresetId] = useState<string>(CHALLENGE_PRESETS[0].id);
  const [targetId, setTargetId] = useState<string>('all');
  const [departmentCode, setDepartmentCode] = useState<DepartmentCode>('ENV');
  const [customReductionPct, setCustomReductionPct] = useState<number>(35);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [running, setRunning] = useState<boolean>(false);
  const [history, setHistory] = useState<CompletedChallengeRecord[]>(loadHistory);
  const [latestCert, setLatestCert] = useState<CompletedChallengeRecord | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const preset = CHALLENGE_PRESETS.find((p) => p.id === presetId) || CHALLENGE_PRESETS[0];
  const targetSeconds = preset.durationMin * 60;
  const remainingSec = Math.max(0, targetSeconds - elapsedSec);
  const progressPct = Math.min(100, (elapsedSec / Math.max(1, targetSeconds)) * 100);

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  // Average hourly baseline kW for selected building or entire campus (~260 active hrs/month)
  const baselineKw = useMemo(() => {
    const scopeIds =
      targetId === 'all' ? new Set(coreBuildings.map((b) => b.id)) : new Set([targetId]);
    const monthKwh = logs
      .filter((l) => l.month === latestMonth && l.resource === 'electricity' && scopeIds.has(l.buildingId))
      .reduce((sum, l) => sum + l.value, 0);
    const fallbackKwh = coreBuildings
      .filter((b) => scopeIds.has(b.id))
      .reduce((sum, b) => sum + b.baselineElectricityKwh, 0);
    const baseMonthly = monthKwh > 0 ? monthKwh : fallbackKwh;
    // Active daytime operational load factor (~1.45x of 260hr avg)
    return Math.max(2, Number(((baseMonthly / 260) * 1.45).toFixed(2)));
  }, [coreBuildings, latestMonth, logs, targetId]);

  const savedKwRate = baselineKw * (customReductionPct / 100);
  const liveSavedKwh = Number(((savedKwRate * elapsedSec) / 3600).toFixed(3));
  const liveSavedInr = Number((liveSavedKwh * settings.electricityTariffInr).toFixed(1));
  const liveSavedCo2Kg = Number((liveSavedKwh * settings.gridEmissionFactorKgPerKwh).toFixed(2));
  const projectedTotalKwh = Number(((savedKwRate * preset.durationMin) / 60).toFixed(1));

  const targetBuilding =
    targetId === 'all'
      ? { code: 'ALL', name: 'Entire ABBS Campus' }
      : coreBuildings.find((b) => b.id === targetId) || { code: 'ADM', name: 'Admin Wing' };

  const finalizeRun = (secondsRecorded: number) => {
    const sec = Math.max(10, secondsRecorded);
    const savedKwh = Number(((savedKwRate * sec) / 3600).toFixed(2));
    const savedInr = Number((savedKwh * settings.electricityTariffInr).toFixed(0));
    const savedCo2Kg = Number((savedKwh * settings.gridEmissionFactorKgPerKwh).toFixed(2));
    const record: CompletedChallengeRecord = {
      id: `pd-${Date.now()}`,
      title: preset.label,
      buildingCode: targetBuilding.code,
      buildingName: targetBuilding.name,
      departmentCode,
      durationMin: preset.durationMin,
      elapsedSec: sec,
      reductionPct: customReductionPct,
      savedKwh,
      savedInr,
      savedCo2Kg,
      completedAt: new Date().toISOString(),
    };
    setHistory((prev) => [record, ...prev].slice(0, 20));
    setLatestCert(record);
    setRunning(false);
    showToast(`Challenge logged! Saved ~${savedKwh} kWh (${savedCo2Kg} kg CO₂e)`);
  };

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next >= targetSeconds) {
          window.clearInterval(timer);
          window.setTimeout(() => finalizeRun(targetSeconds), 0);
          return targetSeconds;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, targetSeconds]);

  const leaderboard = useMemo(() => {
    const totals = new Map<DepartmentCode, { runs: number; kwh: number; co2: number }>();
    for (const r of history) {
      const cur = totals.get(r.departmentCode) || { runs: 0, kwh: 0, co2: 0 };
      totals.set(r.departmentCode, {
        runs: cur.runs + 1,
        kwh: cur.kwh + r.savedKwh,
        co2: cur.co2 + r.savedCo2Kg,
      });
    }
    return [...totals.entries()]
      .map(([code, stats]) => ({
        code,
        name: departments.find((d) => d.code === code)?.name || code,
        ...stats,
      }))
      .sort((a, b) => b.kwh - a.kwh);
  }, [departments, history]);

  const handleDownloadCertificate = (record: CompletedChallengeRecord) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 760;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#10201a';
    ctx.fillRect(0, 0, 1200, 760);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.strokeRect(32, 32, 1136, 696);
    ctx.strokeStyle = '#1b4d3a';
    ctx.lineWidth = 4;
    ctx.strokeRect(52, 52, 1096, 656);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('EARTHLYTICS · CAMPUS SUSTAINABILITY CHALLENGE', 600, 128);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
    ctx.fillText('Certificate of Power-Down Impact', 600, 212);

    ctx.fillStyle = '#d9e2dc';
    ctx.font = '26px system-ui, -apple-system, sans-serif';
    ctx.fillText('Awarded to Department Team', 600, 286);

    const deptName = departments.find((d) => d.code === record.departmentCode)?.name || record.departmentCode;
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${deptName} (${record.departmentCode})`, 600, 352);

    ctx.fillStyle = '#d9e2dc';
    ctx.font = '24px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `For completing "${record.title}" at ${record.buildingName}`,
      600,
      414
    );

    // Stats boxes
    const stats = [
      { label: 'Energy Saved', val: `${record.savedKwh} kWh` },
      { label: 'Cost Avoided', val: `INR ${record.savedInr}` },
      { label: 'Carbon Cut', val: `${record.savedCo2Kg} kg CO₂e` },
    ];
    stats.forEach((st, i) => {
      const x = 180 + i * 300;
      ctx.fillStyle = '#1b4d3a';
      ctx.fillRect(x, 468, 240, 118);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.val, x + 120, 524);
      ctx.fillStyle = '#e5ece8';
      ctx.font = '18px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.label, x + 120, 560);
    });

    ctx.fillStyle = '#9db0a5';
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${settings.campusName} · ${new Date(record.completedAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })} · Estimated from ${record.reductionPct}% load reduction`,
      600,
      656
    );

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `earthlytics-powerdown-${record.departmentCode.toLowerCase()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('Downloaded Power-Down Certificate PNG');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <ZapOff className="w-3.5 h-3.5 text-[#1b4d3a]" />
            <span>Live Campus Engagement</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">
            Power-Down Hour Challenge Runner
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Run live lights-off or AC-setpoint sprints across campus blocks, watch estimated savings tick upward in real time, and award shareable certificates.
          </p>
        </div>
      </div>

      {/* Main Live Runner */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Live Countdown Panel */}
        <section className="lg:col-span-7 bg-[#10201a] text-white rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#facc15] uppercase tracking-wider">
                {running ? 'Challenge Live' : elapsedSec > 0 ? 'Paused' : 'Ready to Launch'}
              </div>
              <div className="text-lg font-bold mt-0.5">{preset.label}</div>
              <div className="text-xs text-[#d9e2dc]">
                {targetBuilding.name} ({targetBuilding.code}) · Team {departmentCode} · -{customReductionPct}% target
              </div>
            </div>
            <div className="text-right font-mono-tabular">
              <div className="text-[11px] text-[#9db0a5]">Target Full Run</div>
              <div className="text-sm font-bold text-[#facc15]">~{projectedTotalKwh} kWh</div>
            </div>
          </div>

          {/* Big Countdown Clock */}
          <div className="text-center py-4 space-y-4">
            <div className="font-mono-tabular text-6xl sm:text-7xl font-bold tracking-tight text-white">
              {formatClock(remainingSec)}
            </div>
            <div className="h-3 rounded-full bg-white/15 overflow-hidden max-w-md mx-auto">
              <div
                className="h-full bg-[#facc15] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Live Ticking Savings Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-white/8 text-center">
              <div className="text-[11px] text-[#d9e2dc]">Est. kWh Saved</div>
              <div className="font-mono-tabular text-xl font-bold text-[#facc15] mt-0.5">
                {liveSavedKwh.toFixed(2)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-white/8 text-center">
              <div className="text-[11px] text-[#d9e2dc]">Est. Cost Saved</div>
              <div className="font-mono-tabular text-xl font-bold text-[#d9f99d] mt-0.5">
                ₹{liveSavedInr.toFixed(1)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-white/8 text-center">
              <div className="text-[11px] text-[#d9e2dc]">CO₂ Avoided</div>
              <div className="font-mono-tabular text-xl font-bold text-white mt-0.5">
                {liveSavedCo2Kg.toFixed(2)} kg
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {!running ? (
              <button
                type="button"
                onClick={() => setRunning(true)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#facc15] text-[#10201a] text-sm font-bold hover:brightness-105 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {elapsedSec > 0 ? 'Resume Challenge' : 'Start Challenge'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRunning(false)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#d99b26] text-[#10201a] text-sm font-bold hover:brightness-105 cursor-pointer"
              >
                <Pause className="w-4 h-4" /> Pause
              </button>
            )}

            <button
              type="button"
              disabled={elapsedSec < 5}
              onClick={() => finalizeRun(elapsedSec)}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#1b4d3a] text-white text-xs font-bold hover:bg-[#226048] disabled:opacity-40 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" /> Finish &amp; Save
            </button>

            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setElapsedSec(0);
              }}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/10 text-white text-xs font-semibold hover:bg-white/20 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
          </div>
        </section>

        {/* Configuration Panel */}
        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#10201a]">Configure Challenge Event</h2>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#52635b]">Preset Sprint</div>
            <div className="grid grid-cols-1 gap-2">
              {CHALLENGE_PRESETS.map((p) => {
                const active = presetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={running}
                    onClick={() => {
                      setPresetId(p.id);
                      setCustomReductionPct(p.reductionPct);
                      setElapsedSec(0);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-[#f1f7f3] border-[#1b4d3a]'
                        : 'bg-[#f6f8f5] border-[#d9e2dc] hover:border-[#1b4d3a]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[#10201a]">
                      <span>{p.label}</span>
                      <span className="font-mono-tabular text-[#1b4d3a]">{p.durationMin}m</span>
                    </div>
                    <p className="text-[11px] text-[#52635b] mt-0.5">{p.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pd-building" className="block text-xs font-semibold text-[#52635b] mb-1">
                Target Block
              </label>
              <select
                id="pd-building"
                disabled={running}
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                <option value="all">All Campus Blocks</option>
                {coreBuildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.shortName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pd-dept" className="block text-xs font-semibold text-[#52635b] mb-1">
                Department Team
              </label>
              <select
                id="pd-dept"
                disabled={running}
                value={departmentCode}
                onChange={(e) => setDepartmentCode(e.target.value as DepartmentCode)}
                className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label htmlFor="pd-reduction" className="font-semibold text-[#52635b]">
                Estimated Load Reduction
              </label>
              <span className="font-mono-tabular font-bold text-[#1b4d3a]">
                {customReductionPct}% ({savedKwRate.toFixed(1)} kW)
              </span>
            </div>
            <input
              id="pd-reduction"
              type="range"
              min={10}
              max={70}
              step={5}
              disabled={running}
              value={customReductionPct}
              onChange={(e) => setCustomReductionPct(Number(e.target.value))}
              className="w-full accent-[#1b4d3a] cursor-pointer"
            />
            <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
              Ref active load: ~{baselineKw} kW (derived from {latestMonth} bills)
            </div>
          </div>
        </section>
      </div>

      {/* Latest Certificate Banner */}
      {latestCert && (
        <section className="bg-[#f1f7f3] border border-[#1b4d3a]/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Award className="w-7 h-7 text-[#1b4d3a] shrink-0" />
            <div>
              <div className="text-sm font-bold text-[#10201a]">
                Certificate Ready: {latestCert.title} ({latestCert.departmentCode})
              </div>
              <div className="text-xs text-[#3b5146] font-mono-tabular">
                {latestCert.savedKwh} kWh saved · ₹{latestCert.savedInr} avoided · {latestCert.savedCo2Kg} kg CO₂e
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadCertificate(latestCert)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold hover:bg-[#1b4d3a] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Download Certificate PNG
          </button>
        </section>
      )}

      {/* Leaderboard & History */}
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#d99b26]" />
            Department Power-Down Leaderboard
          </h2>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-[#52635b] py-6 text-center">
              Complete your first Power-Down sprint above to rank department teams!
            </p>
          ) : (
            <div className="space-y-2">
              {leaderboard.map((row, idx) => (
                <div
                  key={row.code}
                  className="p-3 rounded-lg bg-[#f6f8f5] border border-[#edf2ee] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-[#10201a] text-[#facc15] font-mono-tabular text-[11px] font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="font-bold text-[#10201a]">{row.name}</div>
                      <div className="text-[11px] text-[#52635b]">
                        {row.runs} completed sprint{row.runs === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div className="font-bold text-[#1b4d3a]">{row.kwh.toFixed(2)} kWh</div>
                    <div className="text-[10px] text-[#52635b]">{row.co2.toFixed(2)} kg CO₂e</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#10201a]">Recent Challenge Runs</h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  setLatestCert(null);
                }}
                className="text-[11px] text-[#a63d32] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-[#52635b] py-6 text-center">
              Saved sprints and shareable certificates will appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#edf2ee] max-h-64 overflow-y-auto">
              {history.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#10201a] truncate">
                      {r.buildingCode} · {r.title}
                    </div>
                    <div className="text-[11px] text-[#52635b] font-mono-tabular">
                      {r.departmentCode} · {r.savedKwh} kWh · {formatClock(r.elapsedSec)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadCertificate(r)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#d9e2dc] hover:border-[#1b4d3a] text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Cert
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
