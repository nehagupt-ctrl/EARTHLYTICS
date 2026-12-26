import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CloudRain,
  Compass,
  Droplets,
  Gamepad2,
  Leaf,
  Moon,
  Recycle,
  Shield,
  Sparkles,
  Sun,
  Sunset,
  Utensils,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../data/assets';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { soundEngine } from '../lib/sound';
import { BuildingPortrait, EarthlyticsLogoBadge, EcoMascotSVG, GuidePixelSprite } from './PixelArt';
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
  iconBg: string;
  ring: string;
}

const SKY_TIPS = [
  { id: 'ac', text: 'TIP: SET AC TO 24°C', x: 49, y: 24, icon: Zap, iconColor: 'text-[#facc15]' },
  { id: 'bottle', text: 'TIP: REFILL YOUR BOTTLE', x: 78, y: 21.5, icon: Droplets, iconColor: 'text-[#38bdf8]' },
  { id: 'waste', text: 'TIP: SORT WET & DRY WASTE', x: 61.5, y: 35, icon: Recycle, iconColor: 'text-[#4ade80]' },
  { id: 'paper', text: 'TIP: SAVE PAPER: PRINT 2-SIDED', x: 87, y: 33, icon: Leaf, iconColor: 'text-[#86efac]' },
];

// Collectible glowing square pixel orbs matching the reference aesthetic
const HIDDEN_ORBS = [
  { id: 'orb-1', label: 'Canopy Mint Orb', x: 5, y: 55, bg: '#86efac', border: '#14532d' },
  { id: 'orb-2', label: 'Horizon Green Orb', x: 44, y: 41, bg: '#4ade80', border: '#14532d' },
  { id: 'orb-3', label: 'Sky Amber Orb', x: 93, y: 26, bg: '#fde047', border: '#854d0e' },
  { id: 'orb-4', label: 'Amphitheatre Violet Orb', x: 48, y: 82.5, bg: '#d8b4fe', border: '#581c87' },
  { id: 'orb-5', label: 'Garden Blue Orb', x: 92, y: 70.5, bg: '#7dd3fc', border: '#0c4a6e' },
];

const PLAQUES: PlaqueConfig[] = [
  {
    buildingId: 'caf',
    title: 'CAFÉ',
    subtitle: 'Cafeteria',
    x: 11,
    y: 64,
    icon: Utensils,
    iconBg: 'bg-[#8f6a1e] border-[#facc15]/70 text-[#fef3c7]',
    ring: 'shadow-[0_0_0_6px_rgba(234,179,8,0.22)]',
  },
  {
    buildingId: 'adm',
    title: 'ADMIN',
    subtitle: 'Administrative Block',
    x: 38,
    y: 54.5,
    icon: Shield,
    iconBg: 'bg-[#2c4f41] border-[#86efac]/50 text-[#d1fae5]',
    ring: 'shadow-[0_0_0_6px_rgba(255,255,255,0.16)]',
  },
  {
    buildingId: 'lib',
    title: 'LIBRARY',
    subtitle: 'Library',
    x: 62,
    y: 49.5,
    icon: BookOpen,
    iconBg: 'bg-[#175e6b] border-[#7dd3fc]/60 text-[#e0f2fe]',
    ring: 'shadow-[0_0_0_6px_rgba(20,184,166,0.24)]',
  },
  {
    buildingId: 'ary',
    title: 'ARYABHATA',
    subtitle: 'Academic Block',
    x: 79,
    y: 46.5,
    icon: Building2,
    iconBg: 'bg-[#285a47] border-[#86efac]/55 text-[#dcfce7]',
    ring: 'shadow-[0_0_0_6px_rgba(34,197,94,0.20)]',
  },
  {
    buildingId: 'rat',
    title: 'GREEN ZONE',
    subtitle: 'Green Campus',
    x: 36,
    y: 76,
    icon: Leaf,
    iconBg: 'bg-[#266941] border-[#86efac]/70 text-[#dcfce7]',
    ring: 'shadow-[0_0_0_6px_rgba(34,197,94,0.24)]',
  },
  {
    buildingId: 'wtk',
    title: 'WATER',
    subtitle: 'Water Facility',
    x: 82,
    y: 76,
    icon: Droplets,
    iconBg: 'bg-[#156985] border-[#7dd3fc]/70 text-[#e0f2fe]',
    ring: 'shadow-[0_0_0_6px_rgba(56,189,248,0.26)]',
  },
];

const GUIDE_SPOTS: Array<{ id: string; x: number; y: number; label: string }> = [
  { id: 'recy', x: 21, y: 76.5, label: 'RECY' },
  { id: 'wattson', x: 52.5, y: 61.5, label: 'WATTSON' },
  { id: 'eco', x: 55.5, y: 74.5, label: 'ECO' },
  { id: 'aqua', x: 70.5, y: 61.5, label: 'AQUA' },
];

const TOUR_STOPS = ['lib', 'ary', 'rat', 'adm', 'caf', 'wtk'];

export function HomeScreen() {
  const {
    buildings,
    guides,
    logs,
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

  const [panoramaFailed, setPanoramaFailed] = useState(false);
  const [infoBuilding, setInfoBuilding] = useState<CampusBuilding | null>(null);
  const [activeGuide, setActiveGuide] = useState<GuideNPC | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);

  // Interactive easter eggs
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [catMeow, setCatMeow] = useState(false);
  const [rainbowVisible, setRainbowVisible] = useState(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);

  // Live bottom-left metrics computed from campus logs
  const metrics = useMemo(() => {
    const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
    const monthLogs = logs.filter((l) => l.month === latestMonth);
    const elec = monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
    const water = monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
    const waste = monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
    return { elec, water, waste, score: 81 };
  }, [logs]);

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
    setRipples((prev) => [...prev.slice(-4), { id, x, y }]);
    soundEngine.playSplash();
    window.setTimeout(() => setRipples((prev) => prev.filter((r) => r.id !== id)), 1100);
  };

  const triggerCat = () => {
    setCatMeow(true);
    soundEngine.playMeow();
    window.setTimeout(() => setCatMeow(false), 1800);
  };

  useEffect(() => {
    if (tourIndex === null) return;
    const id = TOUR_STOPS[tourIndex];
    const target = buildings.find((b) => b.id === id);
    if (target) setInfoBuilding(target);
  }, [tourIndex, buildings]);

  const skyFilterClass =
    sky === 'night'
      ? 'brightness-[0.50] saturate-[0.78] hue-rotate-[12deg]'
      : sky === 'sunset'
        ? 'brightness-[0.9] sepia-[0.28] saturate-[1.32] hue-rotate-[-12deg]'
        : 'brightness-[0.98] saturate-[1.02]';

  const seasonOverlay =
    season === 'earth_day'
      ? 'bg-emerald-600/12'
      : season === 'diwali'
        ? 'bg-amber-500/16'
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
    <div className="relative h-screen w-full overflow-hidden bg-[#10201a] select-none">
      {/* Full-viewport pixel-art ABBS Bengaluru campus diorama */}
      {!panoramaFailed ? (
        <img
          src={CAMPUS_ASSETS.homePanorama}
          alt="Sunlit 16-bit pixel-art panorama of Acharya Bangalore B-School Bengaluru campus"
          referrerPolicy="no-referrer"
          onError={() => setPanoramaFailed(true)}
          className={`fixed inset-0 w-full h-full object-cover pixelated transition-all duration-700 ${skyFilterClass}`}
        />
      ) : (
        <div className="fixed inset-0 bg-gradient-to-b from-[#6ec3f0] via-[#a7d79f] to-[#2e6b3f]" />
      )}

      {/* Atmospheric mood overlays */}
      <div className={`fixed inset-0 pointer-events-none transition-colors duration-700 ${seasonOverlay}`} />
      <div
        className={`fixed inset-0 pointer-events-none transition-opacity duration-700 ${
          sky === 'night' ? 'bg-[#0b1730]/45 opacity-100' : sky === 'sunset' ? 'bg-orange-900/20 opacity-100' : 'opacity-0'
        }`}
      />
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#10201a]/28 via-transparent to-[#10201a]/38" />

      {/* Twinkling stars & glowing fireflies at night */}
      {sky === 'night' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 22 }).map((_, i) => (
            <div
              key={`star-${i}`}
              className="absolute w-1.5 h-1.5 bg-[#fef9c3] animate-ambient"
              style={{
                left: `${(i * 19 + 4) % 96}%`,
                top: `${(i * 11 + 6) % 30}%`,
                animation: `fireflyGlow ${2 + (i % 3)}s ease-in-out infinite`,
                animationDelay: `${i * 0.15}s`,
              }}
            />
          ))}
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={`ff-${i}`}
              className="absolute w-2 h-2 rounded-full bg-[#facc15] shadow-[0_0_8px_#facc15] animate-ambient"
              style={{
                left: `${(i * 13 + 8) % 92}%`,
                top: `${48 + (i * 7) % 38}%`,
                animation: `fireflyGlow ${2.5 + (i % 2)}s ease-in-out infinite`,
                animationDelay: `${i * 0.25}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Diwali lanterns */}
      {season === 'diwali' && (
        <div className="fixed top-20 inset-x-0 flex justify-around pointer-events-none px-12 z-10">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={`lantern-${i}`} className="flex flex-col items-center">
              <div className="w-0.5 h-4 bg-[#facc15]/80" />
              <div className="w-4 h-5 bg-[#f59e0b] border border-[#10201a] shadow-[0_0_12px_rgba(250,204,21,0.85)]" />
            </div>
          ))}
        </div>
      )}

      {/* Monsoon rain streaks */}
      {weather === 'monsoon' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 42 }).map((_, i) => (
            <div
              key={`rain-${i}`}
              className="absolute w-[2px] h-7 bg-sky-100/65 animate-ambient"
              style={{
                left: `${(i * 7.3) % 105}%`,
                top: `${-15 - (i % 20)}%`,
                animation: `rainFall ${0.75 + (i % 5) * 0.12}s linear infinite`,
                animationDelay: `${(i % 10) * 0.11}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Post-monsoon rainbow arc */}
      {rainbowVisible && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 w-[560px] h-[220px] pointer-events-none z-10 opacity-75">
          <div className="w-full h-[560px] rounded-full border-[14px] border-t-rose-400/60 border-x-amber-300/60 border-b-transparent" />
        </div>
      )}

      {/* Subtle drifting pixel cloud + clickable paper plane */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playChime(784);
          showToast('Fluffy Bengaluru cloud puffed!');
        }}
        aria-label="Clickable pixel cloud"
        style={{ left: '61%', top: '24%' }}
        className="fixed z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer opacity-80 hover:opacity-100 hidden md:block"
      >
        <svg width="96" height="28" viewBox="0 0 32 10" className="pixelated" shapeRendering="crispEdges">
          <rect x="6" y="4" width="20" height="5" fill="#f1f5f9" />
          <rect x="11" y="1" width="10" height="4" fill="#ffffff" />
          <rect x="2" y="6" width="28" height="3" fill="#e2e8f0" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => {
          soundEngine.playChime(880);
          openEcoHub('daily');
        }}
        title="Paper plane — open Daily Eco Mission"
        aria-label="Open Daily Mission from paper plane"
        className="fixed left-[61.5%] top-[28.5%] z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer hover:scale-125 transition-transform hidden md:block"
      >
        <svg width="26" height="12" viewBox="0 0 13 6" className="pixelated" shapeRendering="crispEdges">
          <rect x="0" y="2" width="13" height="1" fill="#334155" />
          <rect x="5" y="1" width="3" height="3" fill="#f8fafc" />
          <rect x="6" y="2" width="1" height="1" fill="#1e3a8a" />
        </svg>
      </button>

      {/* FLOATING ROUNDED DARK-FOREST NAVBAR */}
      <header className="fixed top-3 inset-x-3 sm:inset-x-8 z-40">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-4 px-4 sm:px-5 py-2.5 rounded-2xl bg-[#162922]/94 backdrop-blur-md border border-[#f5e3a3]/28 shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="flex items-center gap-3 shrink-0 cursor-pointer"
          >
            <EarthlyticsLogoBadge size={34} />
            <span className="font-pixel-title text-xs sm:text-[13px] text-[#f7f4e8] tracking-wider whitespace-nowrap">
              EARTHLYTICS
            </span>
          </button>

          {/* Center Navigation Links */}
          <nav className="hidden lg:flex items-center gap-5 xl:gap-7 font-pixel-ui text-[11px] text-[#dbe3dc]">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="px-3.5 py-1.5 rounded-lg bg-[#5e5128]/75 border border-[#e6ad3a] text-[#fde68a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playChime(640);
                setActivePage('explore');
              }}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore Campus
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('guidebook')}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              About the Game
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('overview')}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sustainability
            </button>
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Access Portal
            </button>
          </nav>

          {/* Right Primary Gold CTA */}
          <button
            type="button"
            onClick={() => setAccessModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] font-pixel-ui text-[11px] font-bold shadow-[0_2px_0_#7d5a12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Get Started
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* RIGHT-ALIGNED ATMOSPHERIC TOOLBAR CHIPS */}
      <div className="fixed top-[78px] right-3 sm:right-8 z-30 flex items-center gap-1.5 overflow-x-auto max-w-[calc(100vw-24px)] pb-1">
        <button
          type="button"
          onClick={cycleSky}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          {sky === 'day' ? (
            <Sun className="w-3.5 h-3.5 text-[#facc15]" />
          ) : sky === 'sunset' ? (
            <Sunset className="w-3.5 h-3.5 text-[#fb923c]" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#bae6fd]" />
          )}
          {sky.toUpperCase()}
        </button>

        <button
          type="button"
          onClick={cycleWeather}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          {weather === 'sunny' ? (
            <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
          ) : weather === 'breezy' ? (
            <Wind className="w-3.5 h-3.5 text-[#86efac]" />
          ) : (
            <CloudRain className="w-3.5 h-3.5 text-[#7dd3fc]" />
          )}
          {weather.toUpperCase()}
        </button>

        <button
          type="button"
          onClick={toggleSfx}
          aria-label={sfxOn ? 'Mute sound effects' : 'Enable sound effects'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          {sfxOn ? <Volume2 className="w-3.5 h-3.5 text-[#86efac]" /> : <VolumeX className="w-3.5 h-3.5 text-[#cbd5e1]" />}
          {sfxOn ? 'SFX ON' : 'SFX OFF'}
        </button>

        <button
          type="button"
          onClick={cycleSeason}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Leaf className="w-3.5 h-3.5 text-[#86efac]" />
          {season === 'regular'
            ? 'REGULAR'
            : season === 'earth_day'
              ? 'EARTH DAY'
              : season === 'diwali'
                ? 'DIWALI'
                : 'MONSOON'}
        </button>

        <button
          type="button"
          onClick={() => setTourIndex(tourIndex === null ? 0 : null)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer ${
            tourIndex !== null
              ? 'bg-[#e6ad3a] border-[#7d5a12] text-[#10201a]'
              : 'bg-[#162922]/92 border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a]'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-[#facc15]" />
          {tourIndex !== null ? 'STOP' : 'TOUR'}
        </button>

        <button
          type="button"
          onClick={() => openEcoHub('daily')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
          ECO HUB
        </button>

        <button
          type="button"
          onClick={() => setLegendOpen(true)}
          aria-label="Open campus legend"
          className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] shadow-md shrink-0 cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5 text-[#e6ad3a]" />
        </button>
      </div>

      {/* LEFT FLOATING DARK-FOREST HERO CARD */}
      <section className="fixed top-[92px] sm:top-[100px] left-3 sm:left-8 z-30 w-[calc(100vw-24px)] max-w-[408px] rounded-2xl bg-[#182c24]/92 backdrop-blur-md border border-[#f5e3a3]/24 p-5 sm:p-6 shadow-[0_14px_38px_rgba(0,0,0,0.5)]">
        <div className="flex items-center gap-3.5">
          <EarthlyticsLogoBadge size={44} />
          <div>
            <h1 className="font-pixel-title text-base sm:text-lg text-[#f7e08a] tracking-wide leading-tight">
              EARTHLYTICS
            </h1>
            <p className="font-pixel-ui text-[11px] text-[#ebe6d4] mt-1">
              Explore. Monitor. Conserve.
            </p>
          </div>
        </div>

        <p className="text-[13px] sm:text-sm text-[#dbe3dc] leading-relaxed mt-4">
          An interactive pixel-art campus sustainability platform uniting building-level resource auditing, conservation tracking, and role-based institutional governance.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.playChime(659);
              setActivePage('explore');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] font-pixel-ui text-xs font-bold shadow-[0_2px_0_#7d5a12] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4" />
            Explore Campus
          </button>
          <button
            type="button"
            onClick={() => setAccessModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#273d34]/85 hover:bg-[#324d42] border border-[#9db0a5]/45 text-[#f3efe0] font-pixel-ui text-xs transition-colors whitespace-nowrap cursor-pointer"
          >
            Get Started
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* FLOATING PIXEL SKY TIP PILLS */}
      <div className="hidden md:block">
        {SKY_TIPS.map((tip) => {
          const Icon = tip.icon;
          return (
            <button
              key={tip.id}
              type="button"
              onClick={() => {
                soundEngine.playChime(700);
                openEcoHub('daily');
              }}
              style={{ left: `${tip.x}%`, top: `${tip.y}%` }}
              className="fixed z-20 -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182c24]/94 border border-[#e6ad3a]/70 text-[#f7f4e8] font-pixel-ui text-[10px] shadow-[0_6px_16px_rgba(0,0,0,0.35)] hover:scale-105 hover:border-[#facc15] transition-transform whitespace-nowrap cursor-pointer"
            >
              <Icon className={`w-3.5 h-3.5 ${tip.iconColor}`} />
              {tip.text}
            </button>
          );
        })}
      </div>

      {/* CLICKABLE POND SPLASH ZONE (aligned over the koi pond in the ABBS panorama) */}
      <button
        type="button"
        onClick={triggerPondSplash}
        title="Click pond for splash ripples"
        aria-label="Splash pond ripples"
        className="fixed left-[12%] bottom-[12%] w-[16%] h-[18%] z-10 cursor-pointer rounded-full bg-transparent"
      >
        {ripples.map((r) => (
          <span
            key={r.id}
            className="absolute w-10 h-10 rounded-full border-2 border-white/90 pointer-events-none"
            style={{
              left: `${r.x}%`,
              top: `${r.y}%`,
              animation: 'rippleExpand 1s ease-out forwards',
            }}
          />
        ))}
      </button>

      {/* CAMPUS BUILDING HOTSPOT PLAQUES (styled like reference screenshot) */}
      {PLAQUES.map((plaque) => {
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
            className={`fixed z-20 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#162922]/94 border border-[#e6ad3a]/55 text-left transition-transform hover:scale-105 cursor-pointer ${plaque.ring} ${
              isTourSpot ? 'scale-110 ring-4 ring-[#facc15]' : ''
            }`}
          >
            <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${plaque.iconBg}`}>
              <Icon className="w-3.5 h-3.5" />
            </div>
            <div className="pr-1 leading-tight">
              <div className="font-pixel-ui text-[10px] font-bold text-[#f7f4e8] whitespace-nowrap">
                {plaque.title}
              </div>
              <div className="text-[10px] text-[#cbd5ce] whitespace-nowrap">{plaque.subtitle}</div>
            </div>
          </button>
        );
      })}

      {/* 4 CUTE PIXEL GUIDE SPRITES STANDING IN THE DIORAMA */}
      {GUIDE_SPOTS.map((spot) => (
        <button
          key={spot.id}
          type="button"
          onClick={() => openGuideById(spot.id)}
          style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
          className="fixed z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group hover:-translate-y-[58%] transition-transform"
          aria-label={`Talk to guide ${spot.label}`}
        >
          <GuidePixelSprite guideId={spot.id} size={34} className="drop-shadow-[0_3px_2px_rgba(0,0,0,0.55)]" />
          <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#162922]/92 border border-[#e6ad3a]/50 font-pixel-ui text-[9px] text-[#f7f4e8] whitespace-nowrap">
            {spot.label}
          </span>
        </button>
      ))}

      {/* WOODEN ECO NOTICE BOARD */}
      <button
        type="button"
        onClick={() => {
          setNoticeOpen(true);
          soundEngine.playChime(520);
        }}
        style={{ left: '8%', top: '76.5%' }}
        className="fixed z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group hover:scale-105 transition-transform"
        aria-label="Open Eco Notice Board"
      >
        <svg width="56" height="54" viewBox="0 0 24 24" className="pixelated drop-shadow-[0_4px_4px_rgba(0,0,0,0.55)]" shapeRendering="crispEdges">
          <rect x="2" y="2" width="20" height="16" fill="#5c381f" stroke="#10201a" strokeWidth="1" />
          <rect x="4" y="4" width="16" height="12" fill="#9c6b3b" />
          <rect x="6" y="6" width="12" height="8" fill="#fefce8" />
          <rect x="11" y="6" width="2" height="2" fill="#dc2626" />
          <rect x="8" y="10" width="8" height="1" fill="#64748b" />
          <rect x="8" y="12" width="6" height="1" fill="#94a3b8" />
          <rect x="6" y="18" width="2" height="4" fill="#3e2615" />
          <rect x="16" y="18" width="2" height="4" fill="#3e2615" />
        </svg>
        <span className="mt-0.5 px-2 py-0.5 rounded bg-[#162922]/92 border border-[#e6ad3a]/55 font-pixel-ui text-[9px] text-[#f7f4e8] whitespace-nowrap">
          ECO BOARD
        </span>
      </button>

      {/* PIXEL ORANGE CAMPUS CAT */}
      <button
        type="button"
        onClick={triggerCat}
        aria-label="Pet campus pixel cat"
        style={{ left: '28%', top: '65%' }}
        className="fixed z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer hover:scale-110 transition-transform"
      >
        {catMeow && (
          <div className="font-pixel-ui text-[9px] bg-white text-[#10201a] px-2 py-0.5 rounded border border-[#10201a] -mt-6 mb-1 whitespace-nowrap">
            Meow! ♥
          </div>
        )}
        <svg width="30" height="22" viewBox="0 0 15 11" className="pixelated drop-shadow-md" shapeRendering="crispEdges">
          <rect x="2" y="4" width="8" height="4" fill="#e07a22" />
          <rect x="9" y="1" width="4" height="4" fill="#e07a22" />
          <rect x="9" y="0" width="1" height="1" fill="#e07a22" />
          <rect x="12" y="0" width="1" height="1" fill="#e07a22" />
          <rect x="11" y="2" width="1" height="1" fill="#10201a" />
          <rect x="3" y="8" width="2" height="2" fill="#9a3412" />
          <rect x="8" y="8" width="2" height="2" fill="#9a3412" />
          <rect x="0" y="3" width="2" height="2" fill="#f59e0b" />
        </svg>
      </button>

      {/* 5 HIDDEN GLOWING SQUARE PIXEL ECO ORBS */}
      {HIDDEN_ORBS.map((orb) => {
        const found = ecoProgress.orbsFound.includes(orb.id);
        if (found) return null;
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
              boxShadow: `0 0 12px ${orb.bg}`,
              animation: 'orbPulse 2.4s ease-in-out infinite',
            }}
            className="fixed z-20 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-[3px] border-2 cursor-pointer hover:scale-125 transition-transform"
          />
        );
      })}

      {/* BOTTOM BAR: LEFT METRICS STRIP + RIGHT GUIDES BAR & COMPASS */}
      <footer className="fixed bottom-3 inset-x-3 sm:inset-x-8 z-30 flex flex-wrap items-end justify-between gap-3 pointer-events-none">
        {/* Bottom-Left Live Metric Pills */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigateToModule('electricity')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] font-mono-tabular text-xs font-semibold shadow-lg hover:border-[#e6ad3a] cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-[#facc15]" />
            {metrics.elec.toLocaleString()} kWh
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('water')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] font-mono-tabular text-xs font-semibold shadow-lg hover:border-[#38bdf8] cursor-pointer"
          >
            <Droplets className="w-3.5 h-3.5 text-[#38bdf8]" />
            {metrics.water.toLocaleString()} kL
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('waste')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] font-mono-tabular text-xs font-semibold shadow-lg hover:border-[#4ade80] cursor-pointer"
          >
            <Recycle className="w-3.5 h-3.5 text-[#4ade80]" />
            {metrics.waste.toLocaleString()} kg
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('overview')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] font-mono-tabular text-xs font-semibold shadow-lg hover:border-[#e6ad3a] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
            {metrics.score}% Score
          </button>
          <span className="hidden xl:inline text-[11px] text-[#e5e9e2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ml-1">
            Synthetic demo data · ABBS reference
          </span>
        </div>

        {/* Bottom-Right Guides Dock + Compass Rose */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {/* Circular Pixel Compass Rose */}
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            aria-label="Open campus compass and legend"
            className="w-12 h-12 rounded-full bg-[#162922]/94 border-2 border-[#e6ad3a] shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center relative cursor-pointer hover:scale-105 transition-transform"
          >
            <span className="absolute -top-2 font-pixel-ui text-[8px] text-[#f7e08a] drop-shadow-[0_1px_1px_#000]">
              N
            </span>
            <svg width="26" height="26" viewBox="0 0 16 16" className="pixelated" shapeRendering="crispEdges">
              <polygon points="8,1 10,8 8,7 6,8" fill="#facc15" />
              <polygon points="8,15 10,8 8,9 6,8" fill="#94a3b8" />
              <polygon points="1,8 8,6 7,8 8,10" fill="#cbd5e1" />
              <polygon points="15,8 8,6 9,8 8,10" fill="#cbd5e1" />
              <rect x="7" y="7" width="2" height="2" fill="#162922" />
            </svg>
          </button>

          {/* Guides Dock */}
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#162922]/94 border border-[#f5e3a3]/28 shadow-[0_8px_26px_rgba(0,0,0,0.45)] overflow-x-auto max-w-[92vw]">
            <span className="font-pixel-ui text-[10px] text-[#f7e08a] pr-1 whitespace-nowrap">
              GUIDES
            </span>
            {['eco', 'wattson', 'aqua', 'recy'].map((gId) => (
              <button
                key={gId}
                type="button"
                onClick={() => openGuideById(gId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#20382e] hover:bg-[#2c4b3e] border border-[#f5e3a3]/22 text-[#f7f4e8] font-pixel-ui text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <GuidePixelSprite guideId={gId} size={20} headOnly />
                {gId.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* GUIDE DIALOGUE POPUP */}
      {activeGuide && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md bg-[#162922] text-[#f7f4e8] border-2 border-[#e6ad3a] rounded-2xl p-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-[#234135] rounded-xl border border-[#f5e3a3]/30 shrink-0">
              <GuidePixelSprite guideId={activeGuide.id} size={32} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-pixel-ui text-xs text-[#f7e08a]">
                {activeGuide.name.toUpperCase()} · {activeGuide.title}
              </div>
              <p className="text-xs text-[#e4eae5] mt-1.5 leading-relaxed">{activeGuide.greeting}</p>
              <p className="text-[11px] text-[#9db0a5] mt-1.5 italic">{activeGuide.tips[0]}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveGuide(null)}
              className="p-1 text-white/75 hover:text-white cursor-pointer"
              aria-label="Close guide card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveGuide(null);
                setActivePage('explore');
              }}
              className="font-pixel-ui text-[10px] px-3 py-1.5 rounded-lg bg-[#e6ad3a] text-[#10201a] font-bold cursor-pointer"
            >
              Meet in Explore Campus
            </button>
          </div>
        </div>
      )}

      {/* INFO-ONLY Building Overview Card (no raw audit data or edit controls on Home!) */}
      {infoBuilding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#10201a]/70 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[#162922] text-white border-2 border-[#e6ad3a] rounded-2xl overflow-hidden shadow-2xl">
            <div className="relative h-44 bg-[#10201a]">
              <BuildingPortrait building={infoBuilding} className="w-full h-full" />
              <button
                type="button"
                onClick={() => {
                  setInfoBuilding(null);
                  setTourIndex(null);
                }}
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-[#10201a]/85 text-white hover:bg-[#10201a] cursor-pointer"
                aria-label="Close building overview"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2 left-3 font-pixel-ui text-[10px] px-2 py-1 rounded bg-[#162922]/92 text-[#f7e08a] border border-[#e6ad3a]">
                {infoBuilding.code} · Campus Overview
              </div>
            </div>
            <div className="p-5">
              <div className="flex items-start gap-3">
                <EcoMascotSVG size={40} className="shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-[#f7f4e8]">{infoBuilding.name}</h2>
                  <p className="text-xs text-[#cbd5ce] mt-1 leading-relaxed">{infoBuilding.description}</p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-white/15">
                <div className="text-xs font-semibold text-[#f7e08a] mb-1.5">Key Spaces</div>
                <div className="text-xs text-[#cbd5ce] leading-relaxed">
                  {infoBuilding.interiorRooms.slice(0, 4).join(' · ')}
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between gap-2">
                {tourIndex !== null ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTourIndex((tourIndex - 1 + TOUR_STOPS.length) % TOUR_STOPS.length)}
                      className="font-pixel-ui text-[10px] px-3 py-2 rounded-lg bg-white/10 text-white cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setTourIndex((tourIndex + 1) % TOUR_STOPS.length)}
                      className="font-pixel-ui text-[10px] px-3 py-2 rounded-lg bg-[#e6ad3a] text-[#10201a] font-bold cursor-pointer"
                    >
                      Next Stop
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-[#9db0a5]">Open Explore Campus for full data</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setInfoBuilding(null);
                    setTourIndex(null);
                    setActivePage('explore');
                  }}
                  className="font-pixel-ui text-[10px] px-3.5 py-2 rounded-lg bg-[#2a6249] text-[#f7e08a] border border-[#86efac]/40 cursor-pointer"
                >
                  Enter Campus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Wooden Eco Notice Board Popup */}
      {noticeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#10201a]/70 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[#162922] text-[#f7f4e8] border-2 border-[#e6ad3a] rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 pb-2.5 mb-3">
              <h2 className="font-pixel-ui text-xs text-[#f7e08a]">ABBS Eco Notice Board</h2>
              <button type="button" onClick={() => setNoticeOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-white/80" />
              </button>
            </div>
            <ul className="space-y-2.5 text-xs text-[#dbe3dc] leading-relaxed">
              <li>• Collect all 5 glowing square Eco Orbs ({ecoProgress.orbsFound.length}/5 found) hidden around the diorama.</li>
              <li>• Click any guide sprite — Eco, Wattson, Aqua, or Recy — to read sustainability tips.</li>
              <li>• Toggle Monsoon → Sunny in the toolbar to trigger a post-monsoon rainbow arc.</li>
              <li>• Click the bottom-left resource pills anytime to inspect live audit dashboards.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Legend & Compass Popup */}
      {legendOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#10201a]/70 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm bg-[#162922] text-[#f7f4e8] border-2 border-[#e6ad3a] rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 pb-2.5 mb-3">
              <h2 className="font-pixel-ui text-xs text-[#f7e08a]">Campus Legend &amp; Compass</h2>
              <button type="button" onClick={() => setLegendOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-white/80" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-[#dbe3dc]">
              <div><strong className="text-[#f7e08a]">Building Plaques:</strong> Info-only ABBS building previews</div>
              <div><strong className="text-[#f7e08a]">Sky Tip Pills:</strong> Quick conservation actions (opens Eco Hub)</div>
              <div><strong className="text-[#f7e08a]">Guide Sprites:</strong> Eco, Wattson, Aqua &amp; Recy dialogues</div>
              <div><strong className="text-[#f7e08a]">Glowing Squares:</strong> 5 hidden scavenger Eco Orbs</div>
              <div><strong className="text-[#f7e08a]">Bottom Strip:</strong> Live demo metrics &amp; quick dashboard links</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
