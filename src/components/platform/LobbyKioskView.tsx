import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Flag,
  Leaf,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Trees,
  Trophy,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { detectMonthlySpikes } from '../../lib/campusUpgrades';
import { computeDepartmentRecap } from '../../lib/livingCampus';
import { LivingTree } from '../LivingTree';
import type { DepartmentCode } from '../../types/earthlytics';

const SLIDE_DURATION_MS = 6500;
const DEPT_CODES: DepartmentCode[] = ['ENV', 'CSE', 'SCI', 'MEC', 'ADM', 'FAC'];

export function LobbyKioskView() {
  const {
    buildings,
    logs,
    tasks,
    interventions,
    departmentLeaderboard,
    changeRecords,
    settings,
    anomalies,
    spikeThresholdPct,
  } = useEarthlytics();
  const { t } = useTranslation();
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const stats = useMemo(() => {
    const nonConcept = buildings.filter((b) => !b.isConcept);
    const ids = new Set(nonConcept.map((b) => b.id));
    const elec = logs.filter((l) => l.month === latestMonth && l.resource === 'electricity' && ids.has(l.buildingId)).reduce((s, l) => s + l.value, 0);
    const water = logs.filter((l) => l.month === latestMonth && l.resource === 'water' && ids.has(l.buildingId)).reduce((s, l) => s + l.value, 0);
    const waste = logs.filter((l) => l.month === latestMonth && l.resource === 'waste' && ids.has(l.buildingId)).reduce((s, l) => s + l.value, 0);
    const annualCo2 = Number(((elec * settings.gridEmissionFactorKgPerKwh * 12) / 1000).toFixed(1));
    const completedTasks = tasks.filter((t) => t.status === 'completed').length;
    const openAlerts = anomalies.filter((a) => a.status !== 'resolved').length;

    const topBlock = [...nonConcept]
      .map((b) => {
        const val = logs.find((l) => l.month === latestMonth && l.buildingId === b.id && l.resource === 'electricity')?.value ?? b.baselineElectricityKwh;
        return { name: b.name, code: b.code, intensity: val / Math.max(1, b.floorAreaSqm) };
      })
      .sort((a, b) => a.intensity - b.intensity)[0];

    const grade = openAlerts === 0 ? 'A+' : openAlerts <= 2 ? 'A' : 'B+';

    return {
      elec: Math.round(elec),
      water: Math.round(water),
      waste: Math.round(waste),
      annualCo2,
      completedTasks,
      totalTasks: tasks.length,
      openAlerts,
      topBlock,
      grade,
    };
  }, [anomalies, buildings, latestMonth, logs, settings.gridEmissionFactorKgPerKwh, tasks]);

  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://earthlytics.app';
    void QRCode.toDataURL(`${origin}/?page=platform&module=qr_log`, {
      width: 240,
      margin: 1,
      color: { dark: '#0d1f18', light: '#ffffff' },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, []);

  const liveSpikes = useMemo(
    () => detectMonthlySpikes(buildings, logs, spikeThresholdPct),
    [buildings, logs, spikeThresholdPct]
  );

  const deptStandings = useMemo(() => {
    const data = {
      buildings,
      logs,
      anomalies,
      interventions,
      tasks,
      departments: departmentLeaderboard,
      changeRecords,
      settings,
    };
    return DEPT_CODES.map((code) => computeDepartmentRecap(code, data)).sort(
      (a, b) => b.livePoints - a.livePoints || b.costSavedInrSemester - a.costSavedInrSemester
    );
  }, [
    anomalies,
    buildings,
    changeRecords,
    departmentLeaderboard,
    interventions,
    logs,
    settings,
    tasks,
  ]);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setSlide((s) => (s + 1) % 4);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(id);
  }, [paused]);

  const slides = [
    {
      kicker: `LIVE CAMPUS SCORE · ${latestMonth}`,
      title: settings.campusName,
      subtitle: 'Transparent monthly energy, water, and waste tracking across every academic block.',
      icon: Leaf,
      body: (
        <div className="grid sm:grid-cols-3 gap-5 mt-8">
          <div className="rounded-2xl bg-white/10 border border-white/15 p-6">
            <div className="text-xs text-[#c7d6ce]">Sustainability Grade</div>
            <div className="font-mono-tabular text-6xl font-bold text-[#facc15] mt-2">{stats.grade}</div>
            <div className="text-xs text-[#c7d6ce] mt-2">{stats.openAlerts} open anomaly alert(s)</div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-6">
            <div className="text-xs text-[#c7d6ce]">Monthly Electricity</div>
            <div className="font-mono-tabular text-4xl font-bold text-white mt-3">
              {stats.elec.toLocaleString()} <span className="text-base text-[#c7d6ce]">kWh</span>
            </div>
            <div className="text-xs text-[#86efac] mt-2 font-mono-tabular">{stats.annualCo2} tCO₂e annualized</div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-6">
            <div className="text-xs text-[#c7d6ce]">Water &amp; Waste</div>
            <div className="font-mono-tabular text-3xl font-bold text-white mt-3">
              {stats.water.toLocaleString()} <span className="text-sm text-[#c7d6ce]">kL</span>
            </div>
            <div className="font-mono-tabular text-xl font-semibold text-[#fcd34d] mt-1">
              {stats.waste.toLocaleString()} kg waste
            </div>
          </div>
        </div>
      ),
    },
    {
      kicker: 'CAMPUS EFFICIENCY LEADER',
      title: stats.topBlock ? stats.topBlock.name : 'Academic Block',
      subtitle: 'Lowest energy intensity per square meter recorded in the latest audit cycle.',
      icon: Trophy,
      body: (
        <div className="grid sm:grid-cols-2 gap-5 mt-8">
          <div className="rounded-2xl bg-[#1b4d3a] border border-[#facc15]/40 p-7">
            <div className="text-xs font-semibold text-[#facc15]">TOP PERFORMING BLOCK</div>
            <div className="text-4xl font-bold text-white mt-2">{stats.topBlock?.code || 'ADM'}</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#86efac] mt-3">
              {(stats.topBlock?.intensity ?? 1.8).toFixed(2)} kWh/m²
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-7">
            <div className="text-xs font-semibold text-[#c7d6ce]">CONSERVATION PROGRESS</div>
            <div className="font-mono-tabular text-4xl font-bold text-white mt-2">
              {stats.completedTasks} / {stats.totalTasks}
            </div>
            <div className="text-sm text-[#c7d6ce] mt-2">campus action tasks completed</div>
          </div>
        </div>
      ),
    },
    {
      kicker: t('kiosk.leaderboardKicker'),
      title: t('kiosk.leaderboardTitle'),
      subtitle: t('kiosk.leaderboardSub'),
      icon: Trees,
      body: (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mt-7">
          {deptStandings.map((dept, idx) => (
            <div
              key={dept.scope}
              className={`rounded-2xl border p-4 flex items-center gap-3.5 ${
                idx === 0
                  ? 'bg-[#1b4d3a] border-[#facc15]/60'
                  : 'bg-white/8 border-white/15'
              }`}
            >
              <div className="shrink-0 flex flex-col items-center">
                <LivingTree
                  state={dept.treeState}
                  size={44}
                  variant={idx % 2 === 0 ? 'jacaranda' : 'neem'}
                />
                <span className="font-mono-tabular text-[10px] font-bold text-[#86efac]">
                  {dept.verifiedBuildingsScore}%
                </span>
              </div>
              <div className="min-w-0">
                <div className="font-pixel-ui text-[10px] text-[#facc15]">
                  #{idx + 1} · {dept.scope}
                </div>
                <div className="text-sm font-bold text-white truncate">{dept.name}</div>
                <div className="font-mono-tabular text-xs text-[#d9e2dc] mt-1">
                  ₹{dept.costSavedInrSemester.toLocaleString()} {t('kiosk.savedLabel')}
                </div>
                <div className="font-mono-tabular text-[11px] text-[#86efac]">
                  {dept.livePoints.toLocaleString()} {t('kiosk.ptsLabel')}
                </div>
              </div>
            </div>
          ))}
        </div>
      ),
    },
    {
      kicker: 'JOIN THE MISSION',
      title: 'Scan to Log a Reading or Report a Leak',
      subtitle: 'Every student submission earns verified Eco XP and helps cut real campus emissions.',
      icon: Flag,
      body: (
        <div className="flex flex-wrap items-center gap-8 mt-8">
          {qrUrl && (
            <div className="bg-white p-4 rounded-2xl shadow-xl">
              <img src={qrUrl} alt="QR code to open QR field logger" className="w-44 h-44" />
            </div>
          )}
          <div className="space-y-3 max-w-md">
            <div className="inline-flex items-center gap-2 text-[#facc15] text-sm font-bold">
              <Zap className="w-4 h-4" /> Instant Mobile Field Logger
            </div>
            <p className="text-lg text-white leading-relaxed">
              Point your phone camera at this QR code to submit meter readings, attach photo proof, and join active campus eco drives—even offline.
            </p>
          </div>
        </div>
      ),
    },
  ];

  const activeSlide = slides[slide];
  const SlideIcon = activeSlide.icon;

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 bg-[#0d1f18] text-white p-8 sm:p-12 flex flex-col justify-between'
          : 'rounded-2xl bg-[#0d1f18] text-white border border-[#1b4d3a] p-6 sm:p-10 min-h-[540px] flex flex-col justify-between'
      }
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="font-pixel-title text-xs text-[#facc15]">EARTHLYTICS</div>
          <span className="text-white/30">|</span>
          <span className="text-xs text-[#c7d6ce]">Public Lobby Kiosk · {settings.location}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-semibold cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {fullscreen ? 'Exit TV Mode' : 'Full-Screen TV'}
          </button>
        </div>
      </div>

      {/* Live Spike Alert Ticker */}
      {liveSpikes.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-xl bg-rose-950/80 border border-rose-400/50 text-xs">
          <div className="flex items-center gap-2 text-rose-100 font-semibold">
            <AlertTriangle className="w-4 h-4 text-[#facc15] shrink-0" />
            <span className="font-pixel-ui text-[9px] text-[#facc15]">
              {t('alerts.kioskStripLabel')}
            </span>
            <span>
              {t('alerts.kioskStripSummary', {
                count: liveSpikes.length,
                threshold: spikeThresholdPct,
              })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] text-rose-200">
            {liveSpikes.slice(0, 3).map((s) => (
              <span key={s.id} className="px-2 py-0.5 rounded bg-rose-900/80 border border-rose-400/30">
                {s.buildingCode} · {s.resource} +{s.deviationPct}%
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Main Slide */}
      <div className="my-8 max-w-5xl">
        <div className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-[#facc15] mb-3">
          <SlideIcon className="w-4 h-4" />
          {activeSlide.kicker}
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
          {activeSlide.title}
        </h1>
        <p className="text-sm sm:text-base text-[#c7d6ce] mt-2 max-w-2xl">{activeSlide.subtitle}</p>
        {activeSlide.body}
      </div>

      {/* Footer Slide Controls */}
      <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-4">
        <div className="flex items-center gap-2">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Show slide ${idx + 1}`}
              onClick={() => setSlide(idx)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === slide ? 'w-10 bg-[#facc15]' : 'w-2 bg-white/30 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSlide((s) => (s + slides.length - 1) % slides.length)}
            aria-label="Previous slide"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSlide((s) => (s + 1) % slides.length)}
            aria-label="Next slide"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
