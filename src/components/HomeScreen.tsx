import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  EyeOff,
  Globe2,
  Leaf,
  MapPin,
  Moon,
  Recycle,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Utensils,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../data/assets';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { soundEngine } from '../lib/sound';
import { EarthlyticsLogoBadge, GuidePixelSprite } from './PixelArt';
import { EarthPopupCheckGrid, EarthPopupFocusBox, EarthPopupFrame } from './EarthPopupFrame';
import type { CampusBuilding, GuideNPC } from '../types/earthlytics';

type SkyMood = 'day' | 'sunset' | 'night';
type WeatherMode = 'sunny' | 'breezy' | 'monsoon';
type SeasonTheme = 'regular' | 'earth_day' | 'diwali' | 'monsoon_fest';

interface PlaqueConfig {
  buildingId: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  icon: typeof Building2;
}

const PLAQUES: PlaqueConfig[] = [
  { buildingId: 'caf', title: 'Cafeteria', subtitle: 'Dining block', x: 11, y: 61, icon: Utensils },
  { buildingId: 'adm', title: 'Admin Block', subtitle: 'Governance', x: 34.5, y: 47, icon: Shield },
  { buildingId: 'lib', title: 'Library', subtitle: 'Study hall', x: 61.5, y: 44, icon: BookOpen },
  { buildingId: 'ary', title: 'Aryabhata', subtitle: 'Academic block', x: 84, y: 39, icon: Building2 },
  { buildingId: 'rat', title: 'Green Zone', subtitle: 'Biodiversity', x: 24, y: 79, icon: Leaf },
  { buildingId: 'wtk', title: 'Water Facility', subtitle: 'Harvesting', x: 78, y: 78, icon: Droplets },
];

const GUIDE_SPOTS = [
  { id: 'recy', x: 19, y: 68, label: 'Recy' },
  { id: 'wattson', x: 49, y: 60, label: 'Wattson' },
  { id: 'eco', x: 52, y: 73, label: 'Eco' },
  { id: 'aqua', x: 69, y: 63, label: 'Aqua' },
];

const HIDDEN_ORBS = [
  { id: 'orb-1', label: 'Canopy Mint Orb', x: 5, y: 55, bg: '#86efac', border: '#14532d' },
  { id: 'orb-2', label: 'Horizon Green Orb', x: 44, y: 41, bg: '#4ade80', border: '#14532d' },
  { id: 'orb-3', label: 'Sky Amber Orb', x: 93, y: 26, bg: '#fde047', border: '#854d0e' },
  { id: 'orb-4', label: 'Amphitheatre Violet Orb', x: 48, y: 82.5, bg: '#d8b4fe', border: '#581c87' },
  { id: 'orb-5', label: 'Garden Blue Orb', x: 92, y: 70.5, bg: '#7dd3fc', border: '#0c4a6e' },
];

const TOUR_STOPS = ['lib', 'ary', 'rat', 'adm', 'caf', 'wtk'];

export function HomeScreen() {
  const {
    buildings,
    guides,
    logs,
    anomalies,
    setActivePage,
    navigateToModule,
    openEcoHub,
    setAccessModalOpen,
    ecoProgress,
    collectOrb,
    showToast,
  } = useEarthlytics();

  const [sky, setSky] = useState<SkyMood>('day');
  const [weather, setWeather] = useState<WeatherMode>('sunny');
  const [season, setSeason] = useState<SeasonTheme>('regular');
  const [sfxOn, setSfxOn] = useState(false);

  // Calm defaults: hide busy building plaques and floating ambient clutter until user turns them on
  const [showMapLabels, setShowMapLabels] = useState(false);
  const [ambientMotion, setAmbientMotion] = useState(false);
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false);
  const sceneMenuRef = useRef<HTMLDivElement>(null);

  const [panoramaFailed, setPanoramaFailed] = useState(false);
  const [infoBuilding, setInfoBuilding] = useState<CampusBuilding | null>(null);
  const [activeGuide, setActiveGuide] = useState<GuideNPC | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [rainbowVisible, setRainbowVisible] = useState(false);
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);

  useEffect(() => {
    if (!sceneMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (sceneMenuRef.current && !sceneMenuRef.current.contains(e.target as Node)) {
        setSceneMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [sceneMenuOpen]);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSceneMenuOpen(false);
        setLegendOpen(false);
        setActiveGuide(null);
        setInfoBuilding(null);
        setTourIndex(null);
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 'e') {
        e.preventDefault();
        setActivePage('explore');
      } else if (key === 'd') {
        e.preventDefault();
        navigateToModule('overview');
      } else if (key === 'c') {
        e.preventDefault();
        navigateToModule('general_campus');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setActivePage, navigateToModule]);

  const metrics = useMemo(() => {
    const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
    const monthLogs = logs.filter((l) => l.month === latestMonth);
    const elec = monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
    const water = monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
    const waste = monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
    const openAlerts = anomalies.filter((a) => a.status !== 'resolved').length;
    return { latestMonth, elec, water, waste, openAlerts };
  }, [logs, anomalies]);

  const cycleSky = () => {
    const order: SkyMood[] = ['day', 'sunset', 'night'];
    const next = order[(order.indexOf(sky) + 1) % order.length];
    setSky(next);
    soundEngine.playChime(next === 'night' ? 440 : 587);
  };

  const cycleWeather = () => {
    const order: WeatherMode[] = ['sunny', 'breezy', 'monsoon'];
    const next = order[(order.indexOf(weather) + 1) % order.length];
    if (weather === 'monsoon' && next === 'sunny') {
      setRainbowVisible(true);
      window.setTimeout(() => setRainbowVisible(false), 6500);
    }
    setWeather(next);
    soundEngine.playChime(next === 'monsoon' ? 390 : 620);
  };

  const toggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    soundEngine.setEnabled(next);
    showToast(next ? 'Ambient chimes enabled' : 'Sound muted');
  };

  const cycleSeason = () => {
    const order: SeasonTheme[] = ['regular', 'earth_day', 'diwali', 'monsoon_fest'];
    const next = order[(order.indexOf(season) + 1) % order.length];
    setSeason(next);
    soundEngine.playChime(660);
  };

  const triggerPondSplash = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const id = Date.now();
    setRipples((prev) => [...prev.slice(-3), { id, x, y }]);
    soundEngine.playSplash();
    window.setTimeout(() => setRipples((prev) => prev.filter((r) => r.id !== id)), 1100);
  };

  useEffect(() => {
    if (tourIndex === null) return;
    const id = TOUR_STOPS[tourIndex];
    const target = buildings.find((b) => b.id === id);
    if (target) setInfoBuilding(target);
  }, [tourIndex, buildings]);

  const skyFilterClass =
    sky === 'night'
      ? 'brightness-[0.52] saturate-[0.78] hue-rotate-[12deg]'
      : sky === 'sunset'
        ? 'brightness-[0.9] sepia-[0.26] saturate-[1.28] hue-rotate-[-12deg]'
        : 'brightness-[0.96] saturate-[1.0]';

  const seasonOverlay =
    season === 'earth_day'
      ? 'bg-emerald-600/12'
      : season === 'diwali'
        ? 'bg-amber-500/14'
        : season === 'monsoon_fest'
          ? 'bg-sky-700/14'
          : 'bg-transparent';

  const openGuideById = (guideId: string) => {
    const found = guides.find((g) => g.id === guideId);
    if (found) {
      setActiveGuide(found);
      soundEngine.playChime(650);
    }
  };

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#0e1f19] select-none">
      {/* Full-viewport campus panorama */}
      {!panoramaFailed ? (
        <img
          src={CAMPUS_ASSETS.homePanorama}
          alt="Illustration of Acharya Bangalore B-School Bengaluru campus"
          referrerPolicy="no-referrer"
          onError={() => setPanoramaFailed(true)}
          className={`fixed inset-0 w-full h-full object-cover pixelated transition-all duration-700 ${skyFilterClass}`}
        />
      ) : (
        <div className="fixed inset-0 bg-gradient-to-b from-[#6ec3f0] via-[#a7d79f] to-[#2e6b3f]" />
      )}

      {/* Atmospheric mood scrims for clean readability */}
      <div className={`fixed inset-0 pointer-events-none transition-colors duration-700 ${seasonOverlay}`} />
      <div
        className={`fixed inset-0 pointer-events-none transition-opacity duration-700 ${
          sky === 'night' ? 'bg-[#0b1730]/45 opacity-100' : sky === 'sunset' ? 'bg-orange-900/18 opacity-100' : 'opacity-0'
        }`}
      />
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-r from-[#0e1f19]/58 via-[#0e1f19]/18 to-transparent" />
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#0e1f19]/42 via-transparent to-[#0e1f19]/48" />

      {/* Subtle Night stars & fireflies (only in Night mood) */}
      {sky === 'night' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 18 }).map((_, i) => (
            <div
              key={`star-${i}`}
              className="absolute w-1 h-1 rounded-full bg-[#fef9c3] animate-ambient"
              style={{
                left: `${(i * 19 + 4) % 96}%`,
                top: `${(i * 11 + 6) % 30}%`,
                animationName: 'fireflyGlow',
                animationDuration: `${2.4 + (i % 3)}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${i * 0.18}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Diwali lanterns (only when selected in Scene menu) */}
      {season === 'diwali' && (
        <div className="fixed top-20 inset-x-0 flex justify-around pointer-events-none px-12 z-10">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={`lantern-${i}`}
              className="flex flex-col items-center animate-ambient"
              style={{
                animationName: 'lanternSway',
                animationDuration: `${2.6 + (i % 3) * 0.5}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${i * -0.35}s`,
              }}
            >
              <div className="w-0.5 h-4 bg-[#facc15]/80" />
              <div className="w-3.5 h-4.5 rounded-sm bg-[#f59e0b] shadow-[0_0_12px_rgba(250,204,21,0.75)]" />
            </div>
          ))}
        </div>
      )}

      {/* Weather rain streaks (only in Monsoon mood) */}
      {weather === 'monsoon' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 36 }).map((_, i) => (
            <div
              key={`rain-${i}`}
              className="absolute w-[1.5px] h-7 bg-sky-100/60 animate-ambient"
              style={{
                left: `${(i * 7.3) % 105}%`,
                top: `${-15 - (i % 20)}%`,
                animationName: 'rainFall',
                animationDuration: `${0.75 + (i % 5) * 0.12}s`,
                animationTimingFunction: 'linear',
                animationIterationCount: 'infinite',
                animationDelay: `${(i % 10) * 0.11}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Post-monsoon rainbow arc */}
      {rainbowVisible && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 w-[560px] h-[220px] pointer-events-none z-10 opacity-70">
          <div className="w-full h-[560px] rounded-full border-[12px] border-t-rose-400/50 border-x-amber-300/50 border-b-transparent" />
        </div>
      )}

      {/* Optional subtle breezy leaves when weather is Breezy */}
      {weather === 'breezy' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={`breeze-${i}`}
              className="absolute h-[1.5px] rounded-full bg-white/35 animate-ambient"
              style={{
                top: `${18 + i * 11}%`,
                width: `${52 + (i % 3) * 24}px`,
                animationName: 'breezeStreak',
                animationDuration: `${4.6 + (i % 3) * 1.1}s`,
                animationTimingFunction: 'linear',
                animationIterationCount: 'infinite',
                animationDelay: `${i * -1.4}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Optional Ambient Motion layer (hidden by default so the landing view stays calm) */}
      {ambientMotion && (
        <>
          <div className="fixed inset-x-0 top-[76px] h-32 pointer-events-none overflow-hidden z-10 hidden md:block">
            {[
              { top: 18, w: 92, dur: 48, delay: -12 },
              { top: 56, w: 74, dur: 60, delay: -34 },
            ].map((cl, i) => (
              <div
                key={`cloud-${i}`}
                className="absolute opacity-75 animate-ambient"
                style={{
                  top: `${cl.top}px`,
                  animationName: 'driftCloud',
                  animationDuration: `${cl.dur}s`,
                  animationTimingFunction: 'linear',
                  animationIterationCount: 'infinite',
                  animationDelay: `${cl.delay}s`,
                }}
              >
                <svg width={cl.w} height={Math.round(cl.w * 0.3)} viewBox="0 0 32 10" className="pixelated" shapeRendering="crispEdges">
                  <rect x="6" y="4" width="20" height="5" fill="#f1f5f9" />
                  <rect x="11" y="1" width="10" height="4" fill="#ffffff" />
                  <rect x="2" y="6" width="28" height="3" fill="#e2e8f0" />
                </svg>
              </div>
            ))}
          </div>

          {GUIDE_SPOTS.map((spot) => (
            <button
              key={spot.id}
              type="button"
              onClick={() => openGuideById(spot.id)}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              className="fixed z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group"
              aria-label={`Talk to guide ${spot.label}`}
            >
              <GuidePixelSprite
                guideId={spot.id}
                size={32}
                className="drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)] transition-transform group-hover:scale-110"
              />
              <span className="mt-1 px-2 py-0.5 rounded-md bg-[#12261e]/90 border border-white/15 text-[10px] font-medium text-white whitespace-nowrap">
                {spot.label}
              </span>
            </button>
          ))}

          {HIDDEN_ORBS.map((orb) => {
            if (ecoProgress.orbsFound.includes(orb.id)) return null;
            return (
              <button
                key={orb.id}
                type="button"
                onClick={() => {
                  collectOrb(orb.id);
                  soundEngine.playOrb();
                }}
                aria-label={`Collect ${orb.label}`}
                title="Collect hidden Eco Orb"
                style={{
                  left: `${orb.x}%`,
                  top: `${orb.y}%`,
                  backgroundColor: orb.bg,
                  borderColor: orb.border,
                  boxShadow: `0 0 10px ${orb.bg}`,
                  animationName: 'orbPulse',
                  animationDuration: '2.6s',
                  animationTimingFunction: 'ease-in-out',
                  animationIterationCount: 'infinite',
                }}
                className="fixed z-20 w-3 h-3 rounded-sm border cursor-pointer hover:scale-125 transition-transform animate-ambient"
              />
            );
          })}
        </>
      )}

      {/* Optional Building Plaques (off by default — toggle inside Scene menu) */}
      {showMapLabels &&
        PLAQUES.map((plaque) => {
          const Icon = plaque.icon;
          const b = buildings.find((item) => item.id === plaque.buildingId);
          if (!b) return null;
          const isTourSpot = tourIndex !== null && TOUR_STOPS[tourIndex] === b.id;
          return (
            <button
              key={plaque.buildingId}
              type="button"
              onClick={() => {
                setInfoBuilding(b);
                soundEngine.playChime(600);
              }}
              style={{ left: `${plaque.x}%`, top: `${plaque.y}%` }}
              className={`fixed z-20 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#12261e]/88 backdrop-blur-sm border text-left transition-colors hover:border-[#e6c46a] cursor-pointer ${
                isTourSpot ? 'border-[#e6c46a] ring-2 ring-[#e6c46a]/40' : 'border-white/15'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-[#e6c46a] shrink-0" />
              <span className="leading-tight">
                <span className="block text-[11px] font-semibold text-white whitespace-nowrap">
                  {plaque.title}
                </span>
                <span className="block text-[10px] text-[#bdd1c5] whitespace-nowrap">
                  {plaque.subtitle}
                </span>
              </span>
            </button>
          );
        })}

      {/* Quiet interactive pond ripple zone */}
      <button
        type="button"
        onClick={triggerPondSplash}
        aria-label="Splash pond ripples"
        className="fixed left-[64%] bottom-[8%] w-[20%] h-[18%] z-10 cursor-pointer rounded-full bg-transparent"
      >
        {ripples.map((r) => (
          <span
            key={r.id}
            className="absolute w-10 h-10 rounded-full border-2 border-white/80 pointer-events-none"
            style={{
              left: `${r.x}%`,
              top: `${r.y}%`,
              animationName: 'rippleExpand',
              animationDuration: '1s',
              animationTimingFunction: 'ease-out',
              animationFillMode: 'forwards',
            }}
          />
        ))}
      </button>

      {/* CLEAN 3-ZONE TOP NAVBAR */}
      <header className="fixed top-4 inset-x-4 sm:inset-x-8 z-40 animate-enter-down">
        <div className="mx-auto max-w-[1360px] flex items-center justify-between gap-4 px-4 sm:px-5 h-14 rounded-2xl bg-[#10231c]/82 backdrop-blur-md border border-white/12 shadow-[0_12px_32px_rgba(0,0,0,0.28)]">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <EarthlyticsLogoBadge size={30} />
            <span className="text-[15px] font-bold tracking-tight text-white whitespace-nowrap">
              Earthlytics
            </span>
          </button>

          {/* Zone 2: 4 concise single-line text links (no pills) */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-[13px] font-medium text-[#d4e0d8]">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="text-white font-semibold border-b-2 border-[#e6ad3a] py-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playChime(640);
                setActivePage('explore');
              }}
              className="hover:text-white transition-colors py-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore Campus
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('overview')}
              className="hover:text-white transition-colors py-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('general_campus')}
              className="hover:text-white transition-colors py-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Any Campus
            </button>
          </nav>

          {/* Zone 3: Scene popover toggle + 1 primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <div ref={sceneMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setSceneMenuOpen((v) => !v)}
                aria-expanded={sceneMenuOpen}
                aria-label="Open scene controls"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sceneMenuOpen
                    ? 'bg-white/16 border-white/28 text-white'
                    : 'bg-white/6 hover:bg-white/12 border-white/12 text-[#dce6df]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Scene</span>
              </button>

              {sceneMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#10231c]/95 backdrop-blur-lg border border-white/14 shadow-[0_20px_50px_rgba(0,0,0,0.45)] p-3 text-xs text-[#dce6df] space-y-2.5 z-50">
                  <div className="px-1 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9eb5a8]">
                    Backdrop &amp; Atmosphere
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={cycleSky}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-left cursor-pointer"
                    >
                      {sky === 'day' ? (
                        <Sun className="w-3.5 h-3.5 text-[#f0c869] shrink-0" />
                      ) : sky === 'sunset' ? (
                        <Sunset className="w-3.5 h-3.5 text-[#fb923c] shrink-0" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-[#bae6fd] shrink-0" />
                      )}
                      <span className="capitalize">{sky}</span>
                    </button>
                    <button
                      type="button"
                      onClick={cycleWeather}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-left cursor-pointer"
                    >
                      {weather === 'sunny' ? (
                        <Sparkles className="w-3.5 h-3.5 text-[#f0c869] shrink-0" />
                      ) : weather === 'breezy' ? (
                        <Wind className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
                      ) : (
                        <CloudRain className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" />
                      )}
                      <span className="capitalize">{weather}</span>
                    </button>
                    <button
                      type="button"
                      onClick={cycleSeason}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-left cursor-pointer"
                    >
                      <Leaf className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
                      <span className="truncate">
                        {season === 'regular'
                          ? 'Regular'
                          : season === 'earth_day'
                            ? 'Earth Day'
                            : season === 'diwali'
                              ? 'Diwali'
                              : 'Monsoon'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleSfx}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-left cursor-pointer"
                    >
                      {sfxOn ? (
                        <Volume2 className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-[#9eb5a8] shrink-0" />
                      )}
                      <span>{sfxOn ? 'Sound on' : 'Muted'}</span>
                    </button>
                  </div>

                  <div className="border-t border-white/10 pt-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => setShowMapLabels((v) => !v)}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/8 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#e6c46a]" />
                        Building labels
                      </span>
                      <span className="text-[11px] font-semibold text-[#9eb5a8]">
                        {showMapLabels ? 'On' : 'Off'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAmbientMotion((v) => !v)}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/8 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {ambientMotion ? (
                          <Eye className="w-3.5 h-3.5 text-[#86efac]" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-[#9eb5a8]" />
                        )}
                        Guides &amp; ambient life
                      </span>
                      <span className="text-[11px] font-semibold text-[#9eb5a8]">
                        {ambientMotion ? 'On' : 'Off'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSceneMenuOpen(false);
                        setTourIndex(tourIndex === null ? 0 : null);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/8 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Compass className="w-3.5 h-3.5 text-[#e6c46a]" />
                        {tourIndex !== null ? 'Stop guided tour' : 'Start campus tour'}
                      </span>
                    </button>
                  </div>

                  <div className="border-t border-white/10 pt-2 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSceneMenuOpen(false);
                        openEcoHub('daily');
                      }}
                      className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#1b4d3a] hover:bg-[#236149] text-white font-semibold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#f0c869]" />
                      Eco Hub
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSceneMenuOpen(false);
                        setLegendOpen(true);
                      }}
                      className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-[#e5eee8] font-semibold cursor-pointer"
                    >
                      Legend
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Access Portal
            </button>
          </div>
        </div>
      </header>

      {/* CALM, EDITORIAL HERO CARD */}
      <main className="fixed inset-y-0 left-4 sm:left-8 right-4 sm:right-auto z-30 flex items-center pointer-events-none">
        <section className="pointer-events-auto w-full max-w-[440px] rounded-2xl bg-[#10231c]/82 backdrop-blur-md border border-white/14 p-6 sm:p-8 shadow-[0_24px_60px_rgba(0,0,0,0.34)] animate-enter-hero">
          <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#e6c46a] mb-3">
            ABBS Bengaluru · Campus Audit
          </div>
          <h1 className="text-3xl sm:text-[34px] font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
            Campus sustainability, audited cleanly.
          </h1>
          <p className="text-[14px] text-[#cedbd3] leading-relaxed mt-3.5">
            Track electricity, water, and waste across campus blocks with normalized baselines, explained anomalies, and verified conservation impact.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playChime(659);
                setActivePage('explore');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              Explore Campus
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('overview')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/16 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Open Dashboard
            </button>
          </div>

          <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => navigateToModule('general_campus')}
              className="inline-flex items-center gap-1.5 font-semibold text-[#e6c46a] hover:text-[#f5d887] transition-colors cursor-pointer"
            >
              <Globe2 className="w-3.5 h-3.5" />
              Audit any college campus
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => openEcoHub('daily')}
              className="text-[#c5d6cc] hover:text-white transition-colors cursor-pointer"
            >
              Eco Hub
            </button>
          </div>
        </section>
      </main>

      {/* QUIET BOTTOM 4-STAT SUMMARY STRIP */}
      <footer className="fixed bottom-4 inset-x-4 sm:inset-x-8 z-30 animate-enter-up">
        <div className="mx-auto max-w-[1360px] flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-2.5 rounded-2xl bg-[#10231c]/82 backdrop-blur-md border border-white/12 shadow-[0_12px_32px_rgba(0,0,0,0.28)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <button
              type="button"
              onClick={() => navigateToModule('electricity')}
              className="flex items-center gap-2 text-[#e6eee8] hover:text-white transition-colors cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-[#f0c869]" />
              <span className="font-mono-tabular font-semibold">{metrics.elec.toLocaleString()}</span>
              <span className="text-[#a4bab0]">kWh</span>
            </button>
            <span className="hidden sm:block h-3.5 w-px bg-white/14" aria-hidden="true" />
            <button
              type="button"
              onClick={() => navigateToModule('water')}
              className="flex items-center gap-2 text-[#e6eee8] hover:text-white transition-colors cursor-pointer"
            >
              <Droplets className="w-3.5 h-3.5 text-[#7dd3fc]" />
              <span className="font-mono-tabular font-semibold">{metrics.water.toLocaleString()}</span>
              <span className="text-[#a4bab0]">kL</span>
            </button>
            <span className="hidden sm:block h-3.5 w-px bg-white/14" aria-hidden="true" />
            <button
              type="button"
              onClick={() => navigateToModule('waste')}
              className="flex items-center gap-2 text-[#e6eee8] hover:text-white transition-colors cursor-pointer"
            >
              <Recycle className="w-3.5 h-3.5 text-[#86efac]" />
              <span className="font-mono-tabular font-semibold">{metrics.waste.toLocaleString()}</span>
              <span className="text-[#a4bab0]">kg</span>
            </button>
            <span className="hidden sm:block h-3.5 w-px bg-white/14" aria-hidden="true" />
            <button
              type="button"
              onClick={() => navigateToModule('anomalies')}
              className="flex items-center gap-2 text-[#e6eee8] hover:text-white transition-colors cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-[#fca5a5]" />
              <span className="font-mono-tabular font-semibold">{metrics.openAlerts}</span>
              <span className="text-[#a4bab0]">open alerts</span>
            </button>
            <span className="hidden lg:inline text-[11px] text-[#94aba0] pl-1">
              · {metrics.latestMonth} synthetic reference
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playChime(620);
              setActivePage('explore');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e6c46a] hover:text-[#f5d887] transition-colors whitespace-nowrap cursor-pointer"
          >
            Meet the Guides
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>

      {/* GUIDE DIALOGUE POPUP */}
      {activeGuide && (
        <div className="fixed bottom-20 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-lg">
            <EarthPopupFrame
              inline
              kicker="Campus Guide"
              title={activeGuide.name}
              subtitle={activeGuide.title}
              icon={<GuidePixelSprite guideId={activeGuide.id} size={26} headOnly />}
              onClose={() => setActiveGuide(null)}
              closeLabel="Close guide card"
              maxWidthClass="max-w-lg"
              bodyClassName="p-5 space-y-3.5"
              footer={
                <>
                  <span className="text-xs text-[#4b5f54]">Meet {activeGuide.name} on the interactive map</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGuide(null);
                      setActivePage('explore');
                    }}
                    className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-[#1b4d3a] hover:bg-[#143b2c] text-white cursor-pointer"
                  >
                    Open Explore Campus
                  </button>
                </>
              }
            >
              <p className="text-[14px] text-[#1e2f26] leading-relaxed">{activeGuide.greeting}</p>
              <EarthPopupFocusBox label="Sustainability Tip">
                {activeGuide.tips[0]}
              </EarthPopupFocusBox>
            </EarthPopupFrame>
          </div>
        </div>
      )}

      {/* BUILDING OVERVIEW POPUP */}
      {infoBuilding && (
        <EarthPopupFrame
          kicker={
            infoBuilding.category === 'garden'
              ? 'Open Air Zone'
              : infoBuilding.isConcept
                ? 'Concept Station'
                : `${infoBuilding.code} · Campus Block`
          }
          title={infoBuilding.name}
          subtitle={infoBuilding.interiorRooms.slice(0, 2).join(' · ')}
          icon={<Building2 className="w-5 h-5" />}
          onClose={() => {
            setInfoBuilding(null);
            setTourIndex(null);
          }}
          closeLabel="Close building overview"
          maxWidthClass="max-w-[580px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
          footer={
            <>
              {tourIndex !== null ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTourIndex((tourIndex - 1 + TOUR_STOPS.length) % TOUR_STOPS.length)}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-[#d5dfd8] text-[#1e2f26] hover:border-[#1b4d3a] cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setTourIndex((tourIndex + 1) % TOUR_STOPS.length)}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#e6ad3a] text-[#10201a] hover:bg-[#f0ba4b] cursor-pointer"
                  >
                    Next Stop
                  </button>
                </div>
              ) : (
                <span className="text-xs text-[#4b5f54]">Open Explore Campus for live building metrics</span>
              )}
              <button
                type="button"
                onClick={() => {
                  setInfoBuilding(null);
                  setTourIndex(null);
                  setActivePage('explore');
                }}
                className="text-xs font-semibold px-4 py-2 rounded-lg bg-[#1b4d3a] hover:bg-[#143b2c] text-white cursor-pointer"
              >
                Enter Campus
              </button>
            </>
          }
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">{infoBuilding.description}</p>
          <EarthPopupCheckGrid
            items={
              infoBuilding.interiorRooms.length >= 4
                ? infoBuilding.interiorRooms.slice(0, 4)
                : [
                    ...infoBuilding.interiorRooms,
                    'Natural daylight & ventilation',
                    'Waste segregation access',
                    'Campus eco signage zone',
                  ].slice(0, 4)
            }
          />
          <EarthPopupFocusBox label="Sustainability Focus">
            {infoBuilding.isConcept
              ? 'Proposed concept kiosk designed to model future solar, rainwater harvesting, and waste-sorting workflows on the ABBS green lawns.'
              : infoBuilding.category === 'garden'
                ? 'Healthy green cover supports local biodiversity, naturally cools surrounding pathways, and encourages outdoor community gatherings.'
                : `Resource auditing tracks electricity, water, and waste efficiency across ${infoBuilding.name} (${infoBuilding.floors} floor${infoBuilding.floors === 1 ? '' : 's'}, ${infoBuilding.floorAreaSqm.toLocaleString()} m²) to guide campus conservation targets.`}
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}

      {/* LEGEND POPUP */}
      {legendOpen && (
        <EarthPopupFrame
          kicker="Orientation"
          title="Campus Legend & Scene Guide"
          subtitle="How to navigate Earthlytics"
          icon={<Compass className="w-5 h-5" />}
          onClose={() => setLegendOpen(false)}
          closeLabel="Close legend"
          maxWidthClass="max-w-[520px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">
            The home view stays intentionally calm. Use the <strong>Scene</strong> menu anytime to toggle building labels, weather, sound, or strolling guides.
          </p>
          <EarthPopupCheckGrid
            items={[
              'Bottom metrics link directly to audit tabs',
              'Explore Campus opens the interactive 2D map',
              'Dashboard runs the 5-step HLT-EI-15 workflow',
              'Any Campus evaluates external universities',
            ]}
          />
          <EarthPopupFocusBox label="Interactive Campus Map">
            All pixel-art guides (Eco, Wattson, Aqua, and Recy), collectible orbs, and walk-around campus controls live inside Explore Campus.
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}
    </div>
  );
}
