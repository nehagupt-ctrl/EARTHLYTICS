import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Droplets,
  LogOut,
  Pause,
  Play,
  Recycle,
  SkipBack,
  SkipForward,
  Trophy,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { computeBuildingGreenGrade, getSpotIssueMeta } from '../lib/campusExperience';
import { APP_LANGUAGES } from '../lib/i18n';
import { buildCampusImpactReceipts } from '../lib/impactReceipts';
import { ImpactReceiptsStrip } from './ImpactReceiptsStrip';

const SLIDE_IDS = ['pulse', 'leaderboard', 'grades', 'join'] as const;
const ROTATION_MS = 10000;

export function KioskWallView() {
  const {
    buildings,
    logs,
    anomalies,
    spotIssues,
    interventions,
    ecoCheckins,
    departmentLeaderboard,
    auditAssumptions,
    settings,
    setActivePage,
    lang,
    setLang,
    t,
  } = useEarthlytics();

  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % SLIDE_IDS.length);
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    let active = true;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const targetUrl = `${origin}/?spot=1`;
    void QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#10201a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';

  const latestTotals = useMemo(() => {
    const mLogs = logs.filter((l) => l.month === latestMonth);
    const kwh = mLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
    const kl = mLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
    const kg = mLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
    const annualSavedInr = interventions.reduce((s, i) => s + i.annualSavingInr, 0);
    const annualCo2Kg = interventions.reduce((s, i) => s + i.co2SavedKg, 0);
    return { kwh, kl, kg, annualSavedInr, annualCo2Kg };
  }, [interventions, latestMonth, logs]);

  const impactReceipts = useMemo(
    () => buildCampusImpactReceipts({ buildings, logs, interventions }),
    [buildings, interventions, logs]
  );

  const grades = useMemo(
    () =>
      nonConcept
        .map((b) =>
          computeBuildingGreenGrade({
            building: b,
            logs,
            anomalies,
            spotIssues,
          })
        )
        .sort((a, b) => b.score - a.score),
    [anomalies, logs, nonConcept, spotIssues]
  );

  const openSpots = useMemo(() => spotIssues.filter((s) => s.status === 'open'), [spotIssues]);
  const fixedSpots = useMemo(() => spotIssues.filter((s) => s.status === 'fixed'), [spotIssues]);
  const activeSlide = SLIDE_IDS[slideIdx];

  const handleExit = () => {
    if (typeof window !== 'undefined' && window.location.search.includes('kiosk=1')) {
      const next = new URL(window.location.href);
      next.searchParams.delete('kiosk');
      window.history.replaceState({}, '', next.pathname + next.search);
    }
    setActivePage('home');
  };

  return (
    <div className="min-h-screen bg-[#0d1c15] text-[#f7f4e8] flex flex-col justify-between p-5 sm:p-8 select-none">
      {/* Minimal TV Wall Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
        <div className="flex items-center gap-4">
          <div className="w-3 h-8 bg-[#e6ad3a] rounded-sm" />
          <div>
            <div className="font-pixel-title text-sm sm:text-base text-[#facc15] tracking-wider">
              {settings.campusName} · EARTHLYTICS TV
            </div>
            <div className="text-xs text-[#b7c9be]">
              Live Campus Sustainability Wallboard · {latestMonth} · Grid {auditAssumptions.gridEmissionFactorKgPerKwh} kg CO₂/kWh
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Slide selector pills */}
          <div className="flex items-center gap-1 bg-[#162b21] p-1 rounded-xl border border-white/12">
            {SLIDE_IDS.map((id, i) => (
              <button
                key={id}
                type="button"
                onClick={() => setSlideIdx(i)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  slideIdx === i ? 'bg-[#e6ad3a] text-[#10201a]' : 'text-[#b7c9be] hover:text-white'
                }`}
              >
                0{i + 1}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSlideIdx((prev) => (prev - 1 + SLIDE_IDS.length) % SLIDE_IDS.length)}
            aria-label="Previous slide"
            className="p-2 rounded-xl bg-[#162b21] border border-white/15 hover:border-[#e6ad3a] cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume auto-rotation' : 'Pause auto-rotation'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#162b21] border border-white/15 hover:border-[#e6ad3a] text-xs font-semibold cursor-pointer"
          >
            {paused ? <Play className="w-3.5 h-3.5 text-[#4ade80]" /> : <Pause className="w-3.5 h-3.5 text-[#facc15]" />}
            {paused ? 'Paused' : 'Live 10s'}
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((prev) => (prev + 1) % SLIDE_IDS.length)}
            aria-label="Next slide"
            className="p-2 rounded-xl bg-[#162b21] border border-white/15 hover:border-[#e6ad3a] cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          {/* Language toggle */}
          <div className="flex items-center bg-[#162b21] p-1 rounded-xl border border-white/15">
            {APP_LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  lang === l.code ? 'bg-[#1b4d3a] text-[#facc15]' : 'text-[#b7c9be]'
                }`}
              >
                {l.nativeLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#273d34] hover:bg-[#324d42] border border-white/20 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#facc15]" />
            {t('kiosk.exit')}
          </button>
        </div>
      </header>

      {/* Main Slide Canvas */}
      <main className="flex-1 py-6 flex flex-col justify-center max-w-7xl w-full mx-auto">
        {activeSlide === 'pulse' && (
          <section className="space-y-6">
            <div>
              <div className="text-xs font-pixel-ui text-[#facc15] tracking-wider">SLIDE 1 / 4</div>
              <h1 className="text-3xl sm:text-5xl font-bold mt-2">{t('kiosk.slide1')}</h1>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-[#14281f] border border-white/15 rounded-2xl p-6">
                <div className="flex items-center gap-2 text-sm text-[#b7c9be]">
                  <Zap className="w-4 h-4 text-[#facc15]" /> Campus Electricity
                </div>
                <div className="font-mono-tabular text-4xl font-bold text-[#facc15] mt-3">
                  {latestTotals.kwh.toLocaleString()}
                </div>
                <div className="text-xs text-[#b7c9be] mt-1">kWh ({latestMonth})</div>
              </div>
              <div className="bg-[#14281f] border border-white/15 rounded-2xl p-6">
                <div className="flex items-center gap-2 text-sm text-[#b7c9be]">
                  <Droplets className="w-4 h-4 text-[#38bdf8]" /> Water Usage
                </div>
                <div className="font-mono-tabular text-4xl font-bold text-[#38bdf8] mt-3">
                  {latestTotals.kl.toLocaleString()}
                </div>
                <div className="text-xs text-[#b7c9be] mt-1">kL ({latestMonth})</div>
              </div>
              <div className="bg-[#14281f] border border-white/15 rounded-2xl p-6">
                <div className="flex items-center gap-2 text-sm text-[#b7c9be]">
                  <Recycle className="w-4 h-4 text-[#4ade80]" /> Tracked Waste
                </div>
                <div className="font-mono-tabular text-4xl font-bold text-[#4ade80] mt-3">
                  {latestTotals.kg.toLocaleString()}
                </div>
                <div className="text-xs text-[#b7c9be] mt-1">kg ({settings.wasteRecyclingTargetPct}% target)</div>
              </div>
              <div className="bg-[#14281f] border border-[#e6ad3a]/50 rounded-2xl p-6">
                <div className="text-sm text-[#b7c9be]">Annual Savings Pace</div>
                <div className="font-mono-tabular text-4xl font-bold text-white mt-3">
                  ₹{Math.round(latestTotals.annualSavedInr / 1000).toLocaleString()}k
                </div>
                <div className="text-xs text-[#86efac] mt-1 font-mono-tabular">
                  {latestTotals.annualCo2Kg.toLocaleString()} kg CO₂e saved/yr
                </div>
              </div>
            </div>

            <ImpactReceiptsStrip
              dark
              receipts={impactReceipts}
              title="Everyday Campus Impact Receipts"
              subtitle="What ABBS sustainability savings look like in daily campus life"
            />

            {/* Block intensity comparison bars */}
            <div className="bg-[#14281f] border border-white/15 rounded-2xl p-6">
              <div className="text-sm font-semibold text-[#d9e2dc] mb-4">Top Campus Consumers This Month</div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {grades
                  .slice()
                  .sort((a, b) => b.electricityKwh - a.electricityKwh)
                  .slice(0, 5)
                  .map((g) => (
                    <div key={g.buildingId} className="bg-[#0d1c15] border border-white/10 rounded-xl p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-pixel-ui text-xs text-[#facc15]">{g.code}</span>
                        <span className="font-mono-tabular text-xs font-bold text-[#86efac]">Grade {g.grade}</span>
                      </div>
                      <div className="text-xs text-[#b7c9be] truncate mt-1">{g.shortName}</div>
                      <div className="font-mono-tabular text-xl font-bold mt-2">
                        {g.electricityKwh.toLocaleString()} <span className="text-xs font-normal text-[#b7c9be]">kWh</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </section>
        )}

        {activeSlide === 'leaderboard' && (
          <section className="space-y-6">
            <div>
              <div className="text-xs font-pixel-ui text-[#4ade80] tracking-wider">SLIDE 2 / 4</div>
              <h1 className="text-3xl sm:text-5xl font-bold mt-2">{t('kiosk.slide2')}</h1>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {departmentLeaderboard.map((dept, idx) => (
                <div
                  key={dept.code}
                  className={`flex items-center justify-between gap-4 p-5 rounded-2xl border ${
                    idx === 0
                      ? 'bg-[#1a3829] border-[#e6ad3a]'
                      : 'bg-[#14281f] border-white/15'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center font-pixel-ui text-base font-bold shrink-0 ${
                        idx === 0
                          ? 'bg-[#e6ad3a] text-[#10201a]'
                          : 'bg-[#0d1c15] text-[#facc15] border border-white/15'
                      }`}
                    >
                      #{idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg font-bold truncate flex items-center gap-2">
                        {dept.name}
                        {idx === 0 && <Trophy className="w-5 h-5 text-[#facc15] shrink-0" />}
                      </div>
                      <div className="text-xs text-[#b7c9be]">
                        {dept.code} · {dept.membersCount} members · {dept.checkinCount} verified check-ins
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-3xl font-bold text-[#4ade80]">
                      {dept.livePoints.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#b7c9be]">Eco Points</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeSlide === 'grades' && (
          <section className="space-y-6">
            <div>
              <div className="text-xs font-pixel-ui text-[#38bdf8] tracking-wider">SLIDE 3 / 4</div>
              <h1 className="text-3xl sm:text-5xl font-bold mt-2">{t('kiosk.slide3')}</h1>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {grades.map((g) => {
                const gradeBg =
                  g.grade === 'A+' || g.grade === 'A'
                    ? 'text-[#4ade80] border-[#4ade80]/50'
                    : g.grade === 'B'
                      ? 'text-[#facc15] border-[#facc15]/50'
                      : 'text-[#fca5a5] border-[#fca5a5]/50';
                return (
                  <div key={g.buildingId} className="bg-[#14281f] border border-white/15 rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-pixel-ui text-xs text-[#facc15]">{g.code}</div>
                        <div className="text-sm font-bold text-white mt-0.5 leading-tight">{g.shortName}</div>
                      </div>
                      <div className={`px-2.5 py-1 rounded-lg border font-pixel-title text-lg ${gradeBg}`}>
                        {g.grade}
                      </div>
                    </div>
                    <div className="text-xs text-[#b7c9be] font-mono-tabular">
                      Score {g.score}/100 · {g.streakDays}d streak
                    </div>
                    {g.openIssuesCount > 0 ? (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#fca5a5]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {g.openIssuesCount} active alert
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#86efac]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        All clear
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {openSpots.length > 0 && (
              <div className="bg-[#2a1717] border border-[#f87171]/40 rounded-2xl p-4 flex flex-wrap items-center gap-4">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-[#fca5a5]">
                  <AlertTriangle className="w-4 h-4" />
                  Live Spot Alerts ({openSpots.length}):
                </div>
                {openSpots.slice(0, 3).map((s) => (
                  <span key={s.id} className="text-xs text-[#fee2e2]">
                    <strong>{s.buildingCode}</strong> — {getSpotIssueMeta(s.issueType).label}
                    {s.locationHint ? ` (${s.locationHint})` : ''}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {activeSlide === 'join' && (
          <section className="grid md:grid-cols-[1.2fr_auto] gap-8 items-center">
            <div className="space-y-5">
              <div className="text-xs font-pixel-ui text-[#a7f3d0] tracking-wider">SLIDE 4 / 4</div>
              <h1 className="text-3xl sm:text-5xl font-bold leading-tight">{t('kiosk.slide4')}</h1>
              <p className="text-base sm:text-lg text-[#b7c9be] leading-relaxed">
                See an empty classroom AC running, lights left on, or a dripping washroom tap? Scan the QR code with any phone camera and report it in two taps.
              </p>

              <div className="grid grid-cols-3 gap-4 pt-2">
                <div className="bg-[#14281f] border border-white/15 rounded-2xl p-4">
                  <div className="font-mono-tabular text-3xl font-bold text-[#4ade80]">{ecoCheckins.length}</div>
                  <div className="text-xs text-[#b7c9be] mt-1">Student Check-Ins</div>
                </div>
                <div className="bg-[#14281f] border border-white/15 rounded-2xl p-4">
                  <div className="font-mono-tabular text-3xl font-bold text-[#facc15]">{fixedSpots.length}</div>
                  <div className="text-xs text-[#b7c9be] mt-1">Spotted Leaks Fixed</div>
                </div>
                <div className="bg-[#14281f] border border-white/15 rounded-2xl p-4">
                  <div className="font-mono-tabular text-3xl font-bold text-[#38bdf8]">{openSpots.length}</div>
                  <div className="text-xs text-[#b7c9be] mt-1">Open Right Now</div>
                </div>
              </div>
            </div>

            <div className="bg-white text-[#10201a] rounded-3xl p-6 flex flex-col items-center text-center shadow-2xl border-4 border-[#e6ad3a]">
              <div className="inline-flex items-center gap-1.5 text-xs font-pixel-ui font-bold text-[#1b4d3a] mb-3">
                <Award className="w-4 h-4 text-[#d99b26]" />
                SCAN TO SPOT OR CHECK IN
              </div>
              {qrUrl ? (
                <img src={qrUrl} alt="QR code for 2-tap campus spotter" className="w-52 h-52 rounded-xl border border-[#d9e2dc]" />
              ) : (
                <div className="w-52 h-52 bg-[#f6f8f5] rounded-xl" />
              )}
              <div className="text-xs font-semibold text-[#52635b] mt-3">
                Works offline in hostels &amp; basements
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Bottom Progress Strip */}
      <footer className="flex items-center justify-between gap-4 border-t border-white/10 pt-3 text-xs text-[#9db0a5]">
        <span>Acharya Bangalore B-School · Sustainable Campus Initiative</span>
        <span>Slide {slideIdx + 1} of {SLIDE_IDS.length} · Auto-rotates every 10s</span>
      </footer>
    </div>
  );
}
