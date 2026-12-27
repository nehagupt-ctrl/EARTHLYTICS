import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  Building2,
  CloudRain,
  Compass,
  Droplets,
  Gamepad2,
  Globe2,
  Leaf,
  Moon,
  Recycle,
  Shield,
  Sparkles,
  Sun,
  Sunset,
  Tv,
  Utensils,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../data/assets';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { APP_LANGUAGES } from '../lib/i18n';
import { soundEngine } from '../lib/sound';
import { EarthlyticsLogoBadge, GuidePixelSprite } from './PixelArt';
import { EarthPopupCheckGrid, EarthPopupFocusBox, EarthPopupFrame } from './EarthPopupFrame';
import { ThemeToggle } from './ThemeToggle';
import { useTheme } from '../hooks/useTheme';
import { useBengaluruWeather } from '../hooks/useBengaluruWeather';
import { computeSolarAndRainAutopilot } from '../lib/impactReceipts';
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
    y: 61,
    icon: Utensils,
    iconBg: 'bg-[#8f6a1e] border-[#facc15]/70 text-[#fef3c7]',
    ring: 'shadow-[0_0_0_6px_rgba(234,179,8,0.22)]',
  },
  {
    buildingId: 'adm',
    title: 'ADMIN',
    subtitle: 'Administrative Block',
    x: 38.5,
    y: 50,
    icon: Shield,
    iconBg: 'bg-[#2c4f41] border-[#86efac]/50 text-[#d1fae5]',
    ring: 'shadow-[0_0_0_6px_rgba(255,255,255,0.16)]',
  },
  {
    buildingId: 'lib',
    title: 'LIBRARY',
    subtitle: 'Library',
    x: 61.5,
    y: 44,
    icon: BookOpen,
    iconBg: 'bg-[#175e6b] border-[#7dd3fc]/60 text-[#e0f2fe]',
    ring: 'shadow-[0_0_0_6px_rgba(20,184,166,0.24)]',
  },
  {
    buildingId: 'ary',
    title: 'ARYABHATA',
    subtitle: 'Academic Block',
    x: 84,
    y: 39,
    icon: Building2,
    iconBg: 'bg-[#285a47] border-[#86efac]/55 text-[#dcfce7]',
    ring: 'shadow-[0_0_0_6px_rgba(34,197,94,0.20)]',
  },
  {
    buildingId: 'rat',
    title: 'GREEN ZONE',
    subtitle: 'Green Campus',
    x: 24,
    y: 79,
    icon: Leaf,
    iconBg: 'bg-[#266941] border-[#86efac]/70 text-[#dcfce7]',
    ring: 'shadow-[0_0_0_6px_rgba(34,197,94,0.24)]',
  },
  {
    buildingId: 'wtk',
    title: 'WATER',
    subtitle: 'Water Facility',
    x: 78,
    y: 78,
    icon: Droplets,
    iconBg: 'bg-[#156985] border-[#7dd3fc]/70 text-[#e0f2fe]',
    ring: 'shadow-[0_0_0_6px_rgba(56,189,248,0.26)]',
  },
];

const GUIDE_SPOTS: Array<{
  id: string;
  x: number;
  y: number;
  label: string;
  dist: number;
  dur: number;
  dir: 'right' | 'left';
  greetings: string[];
}> = [
  {
    id: 'recy',
    x: 19,
    y: 68,
    label: 'RECY',
    dist: 42,
    dur: 9.5,
    dir: 'right',
    greetings: ['Hello! Sort waste!', 'Hi! Reduce & reuse!'],
  },
  {
    id: 'wattson',
    x: 49,
    y: 60,
    label: 'WATTSON',
    dist: 48,
    dur: 10.5,
    dir: 'left',
    greetings: ['Hello! AC at 24°C!', 'Hey! Save energy!'],
  },
  {
    id: 'eco',
    x: 52,
    y: 73,
    label: 'ECO',
    dist: 56,
    dur: 11.2,
    dir: 'right',
    greetings: ['Hello! Welcome!', 'Hi, Explorer!'],
  },
  {
    id: 'aqua',
    x: 69,
    y: 63,
    label: 'AQUA',
    dist: 40,
    dur: 9.8,
    dir: 'left',
    greetings: ['Hello! Save water!', 'Hi! Refill bottle!'],
  },
];

const TOUR_STOPS = ['lib', 'ary', 'rat', 'adm', 'caf', 'wtk'];

export function HomeScreen() {
  const {
    buildings,
    guides,
    logs,
    anomalies,
    spotIssues,
    setActivePage,
    navigateToModule,
    openEcoHub,
    setAccessModalOpen,
    ecoProgress,
    collectOrb,
    showToast,
    lang,
    setLang,
    t,
  } = useEarthlytics();

  const { isDark } = useTheme();
  const { data: liveWeather } = useBengaluruWeather();
  const [sky, setSky] = useState<SkyMood>(isDark ? 'night' : 'day');
  const [weather, setWeather] = useState<WeatherMode>('sunny');
  const [autoWeather, setAutoWeather] = useState(true);
  const [season, setSeason] = useState<SeasonTheme>('regular');
  const [sfxOn, setSfxOn] = useState(false);

  const weatherAutopilot = useMemo(
    () => (liveWeather ? computeSolarAndRainAutopilot(liveWeather, buildings) : null),
    [liveWeather, buildings]
  );

  useEffect(() => {
    setSky(isDark ? 'night' : 'day');
    if (!isDark && !autoWeather) {
      setWeather('sunny');
    }
  }, [isDark, autoWeather]);

  useEffect(() => {
    if (autoWeather && weatherAutopilot) {
      setWeather(weatherAutopilot.suggestedWeather);
    }
  }, [autoWeather, weatherAutopilot]);

  const [panoramaFailed, setPanoramaFailed] = useState(false);
  const [infoBuilding, setInfoBuilding] = useState<CampusBuilding | null>(null);
  const [activeGuide, setActiveGuide] = useState<GuideNPC | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);

  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [leafBursts, setLeafBursts] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [catMeow, setCatMeow] = useState(false);
  const [rainbowVisible, setRainbowVisible] = useState(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [helloTick, setHelloTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHelloTick((prev) => prev + 1);
    }, 3400);
    return () => window.clearInterval(timer);
  }, []);

  const triggerLeafBurst = (x: number, y: number) => {
    const id = Date.now();
    setLeafBursts((prev) => [...prev.slice(-3), { id, x, y }]);
    soundEngine.playChime(740);
    window.setTimeout(() => setLeafBursts((prev) => prev.filter((l) => l.id !== id)), 1200);
  };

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
    setAutoWeather(false);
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
      ? 'brightness-[0.38] contrast-[1.08] saturate-[0.72] hue-rotate-[18deg]'
      : sky === 'sunset'
        ? 'brightness-[0.9] sepia-[0.28] saturate-[1.32] hue-rotate-[-12deg]'
        : 'brightness-[1.08] contrast-[1.02] saturate-[1.10]';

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
          fetchPriority="high"
          decoding="async"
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
          sky === 'night'
            ? 'bg-[#060f24]/56 opacity-100'
            : sky === 'sunset'
              ? 'bg-orange-900/22 opacity-100'
              : 'bg-gradient-to-b from-[#fef08a]/12 via-transparent to-transparent opacity-100'
        }`}
      />
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#10201a]/24 via-transparent to-[#10201a]/38" />

      {/* Twinkling stars, crescent moon, warm campus night lights & glowing fireflies */}
      {sky === 'night' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {/* Glowing Crescent Moon */}
          <div
            className="absolute right-[14%] top-[13%] sm:right-[18%] sm:top-[15%] w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[#fef9c3] shadow-[0_0_32px_rgba(254,249,195,0.85),0_0_72px_rgba(147,197,253,0.45)]"
            aria-hidden="true"
          >
            <div className="absolute -top-1 -right-1 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#0a1630]" />
          </div>

          {Array.from({ length: 28 }).map((_, i) => (
            <div
              key={`star-${i}`}
              className="absolute w-1.5 h-1.5 rounded-[1px] bg-[#fef9c3] shadow-[0_0_6px_#fef9c3] animate-ambient"
              style={{
                left: `${(i * 19 + 4) % 96}%`,
                top: `${(i * 11 + 5) % 32}%`,
                animationName: 'fireflyGlow',
                animationDuration: `${2 + (i % 3)}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${i * 0.14}s`,
              }}
            />
          ))}

          {/* Warm building window glow pools when campus lights are ON */}
          {[
            { x: 14, y: 60, size: 150 },
            { x: 40, y: 50, size: 185 },
            { x: 63, y: 46, size: 165 },
            { x: 85, y: 43, size: 170 },
            { x: 26, y: 74, size: 135 },
            { x: 78, y: 74, size: 140 },
          ].map((glow, i) => (
            <div
              key={`blight-${i}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full animate-ambient"
              style={{
                left: `${glow.x}%`,
                top: `${glow.y}%`,
                width: `${glow.size}px`,
                height: `${glow.size}px`,
                background:
                  'radial-gradient(circle, rgba(253,224,71,0.42) 0%, rgba(251,191,36,0.20) 38%, rgba(251,146,60,0) 74%)',
                animationName: 'sunbeamPulse',
                animationDuration: `${4.5 + (i % 3) * 0.8}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${i * -0.5}s`,
              }}
            />
          ))}

          {/* Glowing walkway streetlamp bulbs */}
          {[
            { x: 19, y: 66 },
            { x: 31, y: 61 },
            { x: 48, y: 59 },
            { x: 56, y: 55 },
            { x: 68, y: 62 },
            { x: 82, y: 64 },
            { x: 37, y: 74 },
            { x: 60, y: 73 },
          ].map((lamp, i) => (
            <div
              key={`lamp-${i}`}
              className="hidden sm:flex flex-col items-center absolute -translate-x-1/2 -translate-y-full"
              style={{ left: `${lamp.x}%`, top: `${lamp.y}%` }}
            >
              <div className="w-3 h-3 rounded-full bg-[#fef9c3] shadow-[0_0_12px_4px_rgba(253,224,71,0.9),0_0_32px_12px_rgba(251,191,36,0.45)]" />
              <div className="w-0.5 h-6 bg-[#1e293b]/85" />
            </div>
          ))}

          {Array.from({ length: 14 }).map((_, i) => (
            <div
              key={`ff-${i}`}
              className="absolute w-2 h-2 rounded-full bg-[#facc15] shadow-[0_0_10px_#facc15] animate-ambient"
              style={{
                left: `${(i * 13 + 8) % 92}%`,
                top: `${46 + (i * 7) % 38}%`,
                animationName: 'fireflyGlow',
                animationDuration: `${2.4 + (i % 2)}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${i * 0.25}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Soft sunlit diagonal golden sunbeams in Day / Sunset */}
      {sky !== 'night' && weather !== 'monsoon' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-[5]">
          {[18, 46, 72].map((leftPct, i) => (
            <div
              key={`beam-${i}`}
              className="absolute -top-24 h-[130vh] w-28 sm:w-40 animate-ambient"
              style={{
                left: `${leftPct}%`,
                background:
                  sky === 'sunset'
                    ? 'linear-gradient(180deg, rgba(251,191,36,0.28) 0%, rgba(251,146,60,0.04) 70%, transparent 100%)'
                    : 'linear-gradient(180deg, rgba(254,249,195,0.26) 0%, rgba(254,249,195,0.03) 70%, transparent 100%)',
                animationName: 'sunbeamPulse',
                animationDuration: `${7 + i * 2}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${i * -1.8}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Floating ambient pixel sparkle motes */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-[8]">
        {[
          { x: 14, y: 26, c: '#fef08a', d: 0 },
          { x: 34, y: 46, c: '#86efac', d: 0.7 },
          { x: 58, y: 30, c: '#f9a8d4', d: 1.4 },
          { x: 74, y: 52, c: '#7dd3fc', d: 2.1 },
          { x: 88, y: 27, c: '#fde047', d: 1.1 },
          { x: 24, y: 74, c: '#bbf7d0', d: 0.4 },
          { x: 66, y: 68, c: '#fef08a', d: 1.8 },
          { x: 48, y: 34, c: '#bae6fd', d: 2.6 },
        ].map((sp, i) => (
          <div
            key={`sp-${i}`}
            className="absolute w-1.5 h-1.5 rounded-[1px] animate-ambient"
            style={{
              left: `${sp.x}%`,
              top: `${sp.y}%`,
              backgroundColor: sp.c,
              boxShadow: `0 0 6px ${sp.c}`,
              animationName: 'sparkleFloat',
              animationDuration: `${3.2 + (i % 3) * 0.9}s`,
              animationTimingFunction: 'ease-in-out',
              animationIterationCount: 'infinite',
              animationDelay: `${sp.d}s`,
            }}
          />
        ))}
      </div>

      {/* Diwali lanterns */}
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
              <div className="w-4 h-5 bg-[#f59e0b] border border-[#10201a] shadow-[0_0_12px_rgba(250,204,21,0.85)]" />
            </div>
          ))}
        </div>
      )}

      {/* Breezy wind streaks & drifting neem leaves */}
      {(weather === 'breezy' || season === 'earth_day') && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={`breeze-${i}`}
              className="absolute h-[2px] rounded-full bg-white/45 animate-ambient"
              style={{
                top: `${16 + i * 11}%`,
                width: `${56 + (i % 3) * 28}px`,
                animationName: 'breezeStreak',
                animationDuration: `${4.2 + (i % 3) * 1.1}s`,
                animationTimingFunction: 'linear',
                animationIterationCount: 'infinite',
                animationDelay: `${i * -1.4}s`,
              }}
            />
          ))}
          {Array.from({ length: 9 }).map((_, i) => (
            <div
              key={`fleaf-${i}`}
              className="absolute w-2.5 h-1.5 border border-[#10201a]/60 animate-ambient"
              style={{
                left: `${(i * 11 + 5) % 95}%`,
                backgroundColor: i % 2 === 0 ? '#4ade80' : '#facc15',
                animationName: 'leafDriftFall',
                animationDuration: `${7 + (i % 4) * 1.8}s`,
                animationTimingFunction: 'linear',
                animationIterationCount: 'infinite',
                animationDelay: `${i * -1.6}s`,
              }}
            />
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
        <div className="fixed top-16 left-1/2 -translate-x-1/2 w-[560px] h-[220px] pointer-events-none z-10 opacity-75">
          <div className="w-full h-[560px] rounded-full border-[14px] border-t-rose-400/60 border-x-amber-300/60 border-b-transparent" />
        </div>
      )}

      {/* Drifting fluffy pixel clouds */}
      <div className="fixed inset-x-0 top-[76px] h-40 pointer-events-none overflow-hidden z-10 hidden md:block">
        {[
          { top: 18, w: 96, dur: 46, delay: -12 },
          { top: 72, w: 74, dur: 58, delay: -34 },
          { top: 44, w: 112, dur: 64, delay: -52 },
        ].map((cl, i) => (
          <button
            key={`cloud-${i}`}
            type="button"
            onClick={() => {
              soundEngine.playChime(784);
              showToast('Fluffy Bengaluru cloud puffed!');
            }}
            aria-label="Clickable pixel cloud"
            className="pointer-events-auto absolute cursor-pointer opacity-80 hover:opacity-100 transition-opacity animate-ambient"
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
          </button>
        ))}
      </div>

      {/* Tiny gliding pixel birds */}
      {sky !== 'night' && (
        <div className="fixed inset-x-0 top-[22%] h-24 pointer-events-none overflow-hidden z-10 hidden sm:block">
          {[
            { top: 12, dur: 32, delay: -6 },
            { top: 32, dur: 38, delay: -19 },
            { top: 20, dur: 42, delay: -28 },
          ].map((b, i) => (
            <div
              key={`bird-${i}`}
              className="absolute animate-ambient"
              style={{
                top: `${b.top}px`,
                animationName: 'birdGlide',
                animationDuration: `${b.dur}s`,
                animationTimingFunction: 'linear',
                animationIterationCount: 'infinite',
                animationDelay: `${b.delay}s`,
              }}
            >
              <svg
                width="16"
                height="8"
                viewBox="0 0 8 4"
                className="pixelated animate-ambient"
                style={{
                  animationName: 'birdFlap',
                  animationDuration: '0.65s',
                  animationTimingFunction: 'ease-in-out',
                  animationIterationCount: 'infinite',
                  animationDelay: `${i * 0.2}s`,
                }}
                shapeRendering="crispEdges"
              >
                <rect x="0" y="1" width="2" height="1" fill="#1e293b" />
                <rect x="2" y="2" width="4" height="1" fill="#1e293b" />
                <rect x="6" y="1" width="2" height="1" fill="#1e293b" />
              </svg>
            </div>
          ))}
        </div>
      )}

      {/* Fluttering butterflies */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-[15]">
        {[
          { left: '23%', top: '52%', color: '#facc15', dur: 6.4, delay: 0 },
          { left: '66%', top: '58%', color: '#7dd3fc', dur: 7.2, delay: -2.4 },
          { left: '46%', top: '70%', color: '#f9a8d4', dur: 5.8, delay: -1.1 },
        ].map((bf, i) => (
          <div
            key={`bf-${i}`}
            className="absolute animate-ambient"
            style={{
              left: bf.left,
              top: bf.top,
              animationName: 'butterflyPath',
              animationDuration: `${bf.dur}s`,
              animationTimingFunction: 'ease-in-out',
              animationIterationCount: 'infinite',
              animationDelay: `${bf.delay}s`,
            }}
          >
            <svg
              width="16"
              height="12"
              viewBox="0 0 8 6"
              className="pixelated animate-ambient"
              style={{
                animationName: 'flutterWing',
                animationDuration: '0.45s',
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
              }}
              shapeRendering="crispEdges"
            >
              <rect x="0" y="1" width="3" height="3" fill={bf.color} />
              <rect x="5" y="1" width="3" height="3" fill={bf.color} />
              <rect x="3" y="1" width="2" height="4" fill="#10201a" />
            </svg>
          </div>
        ))}
      </div>

      {/* Soaring clickable paper plane -> opens Eco Hub Daily Mission */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playChime(880);
          openEcoHub('daily');
        }}
        title="Paper plane — open Daily Eco Mission"
        aria-label="Open Daily Mission from paper plane"
        className="fixed left-0 top-[24%] z-20 cursor-pointer hover:scale-125 transition-transform hidden md:block animate-ambient"
        style={{
          animationName: 'paperPlaneFlight',
          animationDuration: '26s',
          animationTimingFunction: 'linear',
          animationIterationCount: 'infinite',
        }}
      >
        <svg width="34" height="20" viewBox="0 0 18 11" className="pixelated drop-shadow-sm" shapeRendering="crispEdges">
          <polygon points="0,5 17,0 13,10 8,6" fill="#ffffff" stroke="#10201a" strokeWidth="1" />
          <line x1="8" y1="6" x2="17" y2="0" stroke="#1e3a8a" strokeWidth="1" />
        </svg>
      </button>

      {/* FLOATING ROUNDED DARK-FOREST NAVBAR */}
      <header className="fixed top-2.5 sm:top-3 inset-x-2.5 sm:inset-x-8 z-40 animate-enter-down">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 py-2 sm:py-2.5 rounded-2xl bg-[#162922]/94 backdrop-blur-md border border-[#f5e3a3]/28 shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="flex items-center gap-2 sm:gap-3 shrink-0 cursor-pointer"
          >
            <EarthlyticsLogoBadge size={30} />
            <span className="font-pixel-title text-[11px] sm:text-[13px] text-[#f7f4e8] tracking-wider whitespace-nowrap">
              EARTHLYTICS
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-5 xl:gap-7 font-pixel-ui text-[11px] text-[#dbe3dc]">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="px-3.5 py-1.5 rounded-lg bg-[#5e5128]/75 border border-[#e6ad3a] text-[#fde68a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('nav.home')}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playChime(640);
                setActivePage('explore');
              }}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('nav.exploreCampus')}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playChime(700);
                navigateToModule('campus_3d');
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Box className="w-3.5 h-3.5 text-[#facc15]" />
              3D View
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('audit_workflow')}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('nav.auditWorkflow')}
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('guidebook')}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('nav.knowledgeBase')}
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('general_campus')}
              className="inline-flex items-center gap-1.5 hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe2 className="w-3.5 h-3.5 text-[#7dd3fc]" />
              {t('nav.anyCampus')}
            </button>
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="hover:text-[#f7e08a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('nav.accessPortal')}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle variant="home" />
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] font-pixel-ui text-[10px] sm:text-[11px] font-bold shadow-[0_2px_0_#7d5a12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">{t('cta.getStarted')}</span>
              <span className="sm:hidden">Portal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* RIGHT-ALIGNED ATMOSPHERIC TOOLBAR CHIPS */}
      <div className="fixed top-[66px] md:top-[78px] inset-x-2.5 md:left-auto md:right-8 z-30 flex items-center gap-1.5 overflow-x-auto md:max-w-[calc(100vw-24px)] pb-1 animate-enter-down">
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
          title={autoWeather ? 'Synced to live Bengaluru weather — click to override' : 'Manual weather override — click to cycle'}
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

        {liveWeather && (
          <button
            type="button"
            onClick={() => {
              const next = !autoWeather;
              setAutoWeather(next);
              if (next && weatherAutopilot) {
                setWeather(weatherAutopilot.suggestedWeather);
                showToast(`Live weather sync ON · ${liveWeather.temperatureC}°C ${liveWeather.conditionLabel}`);
              } else {
                showToast('Manual weather mode enabled');
              }
            }}
            title={`Andrahalli / ABBS Live: ${liveWeather.temperatureC}°C, ${liveWeather.conditionLabel}, Cloud ${liveWeather.cloudCoverPct}%`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer ${
              autoWeather
                ? 'bg-[#1b4d3a]/95 border-[#86efac]/70 text-[#dcfce7]'
                : 'bg-[#162922]/92 border-[#f5e3a3]/28 text-[#cbd5ce]'
            }`}
          >
            {weatherAutopilot?.isRainingNow ? (
              <CloudRain className="w-3 h-3 text-[#7dd3fc]" />
            ) : (
              <Sun className="w-3 h-3 text-[#facc15]" />
            )}
            <span>
              {autoWeather ? 'LIVE ' : ''}
              {Math.round(liveWeather.temperatureC)}°C
            </span>
          </button>
        )}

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
          onClick={() => setActivePage('kiosk')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Tv className="w-3.5 h-3.5 text-[#38bdf8]" />
          {t('nav.kioskDisplay')}
        </button>

        <div
          role="group"
          aria-label="Language switcher"
          className="inline-flex items-center p-0.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 shadow-md shrink-0"
        >
          {APP_LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                lang === l.code ? 'bg-[#e6ad3a] text-[#10201a]' : 'text-[#f3efe0] hover:text-[#facc15]'
              }`}
            >
              {l.nativeLabel}
            </button>
          ))}
        </div>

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
      <section className="fixed top-[108px] inset-x-2.5 md:top-[82px] md:left-5 md:right-auto z-30 md:w-[344px] rounded-2xl bg-[#182c24]/92 backdrop-blur-md border border-[#f5e3a3]/24 p-3.5 sm:p-4.5 shadow-[0_14px_38px_rgba(0,0,0,0.5)] animate-enter-hero">
        <div className="flex items-center gap-3">
          <EarthlyticsLogoBadge size={38} />
          <div>
            <h1 className="font-pixel-title text-sm sm:text-base text-[#f7e08a] tracking-wide leading-tight">
              EARTHLYTICS
            </h1>
            <p className="font-pixel-ui text-[10px] sm:text-[11px] text-[#ebe6d4] mt-0.5">
              {t('hero.tagline')}
            </p>
          </div>
        </div>

        <p className="text-[12px] sm:text-[12.5px] text-[#dbe3dc] leading-snug mt-3">
          {t('hero.subtitle')}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playChime(659);
              setActivePage('explore');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] font-pixel-ui text-[11px] font-bold shadow-[0_2px_0_#7d5a12] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            {t('cta.exploreCampus')}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playChime(700);
              navigateToModule('campus_3d');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b4d3a] hover:bg-[#24664d] border border-[#86efac]/45 text-[#facc15] font-pixel-ui text-[11px] font-bold shadow-[0_2px_0_#0d261c] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Box className="w-3.5 h-3.5" />
            3D View
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('audit_workflow')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#273d34]/85 hover:bg-[#324d42] border border-[#9db0a5]/45 text-[#f3efe0] font-pixel-ui text-[11px] transition-colors whitespace-nowrap cursor-pointer"
          >
            {t('cta.auditWorkflow')}
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </section>

      {/* FLOATING PIXEL SKY TIP PILLS */}
      <div className="hidden md:block">
        {SKY_TIPS.map((tip, idx) => {
          const Icon = tip.icon;
          return (
            <button
              key={tip.id}
              type="button"
              onClick={() => {
                soundEngine.playChime(700);
                openEcoHub('daily');
              }}
              style={{
                left: `${tip.x}%`,
                top: `${tip.y}%`,
                animationName: 'tipFloat',
                animationDuration: `${3.6 + idx * 0.55}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${idx * -0.9}s`,
              }}
              className="fixed z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182c24]/94 border border-[#e6ad3a]/70 text-[#f7f4e8] font-pixel-ui text-[10px] shadow-[0_6px_16px_rgba(0,0,0,0.35)] hover:border-[#facc15] transition-colors whitespace-nowrap cursor-pointer animate-ambient"
            >
              <Icon className={`w-3.5 h-3.5 ${tip.iconColor}`} />
              {tip.text}
            </button>
          );
        })}
      </div>

      {/* CLICKABLE POND SPLASH ZONE */}
      <button
        type="button"
        onClick={triggerPondSplash}
        title="Click pond for splash ripples"
        aria-label="Splash pond ripples"
        className="fixed left-[64%] bottom-[4%] w-[22%] h-[20%] z-10 cursor-pointer rounded-full bg-transparent"
      >
        {[
          { left: '28%', top: '42%', delay: '0s' },
          { left: '62%', top: '58%', delay: '1.1s' },
          { left: '46%', top: '72%', delay: '2.2s' },
        ].map((g, i) => (
          <span
            key={`glint-${i}`}
            className="absolute w-5 h-1 rounded-full bg-white/70 pointer-events-none animate-ambient"
            style={{
              left: g.left,
              top: g.top,
              animationName: 'pondGlint',
              animationDuration: '2.8s',
              animationTimingFunction: 'ease-in-out',
              animationIterationCount: 'infinite',
              animationDelay: g.delay,
            }}
          />
        ))}
        {ripples.map((r) => (
          <span
            key={r.id}
            className="absolute w-10 h-10 rounded-full border-2 border-white/90 pointer-events-none"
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

      {/* CLICKABLE TREE CANOPY LEAF BURSTS */}
      {[
        { x: 12, y: 44, label: 'Neem tree canopy' },
        { x: 19, y: 50, label: 'Purple jacaranda canopy' },
        { x: 92, y: 53, label: 'Right jacaranda canopy' },
      ].map((tr, i) => (
        <button
          key={`tree-${i}`}
          type="button"
          onClick={() => triggerLeafBurst(tr.x, tr.y)}
          title="Click tree for falling leaves"
          aria-label={tr.label}
          className="fixed w-16 h-16 -translate-x-1/2 -translate-y-1/2 z-10 cursor-pointer rounded-full bg-transparent"
          style={{ left: `${tr.x}%`, top: `${tr.y}%` }}
        />
      ))}
      {leafBursts.map((lb) => (
        <div
          key={lb.id}
          className="fixed z-20 pointer-events-none"
          style={{ left: `${lb.x}%`, top: `${lb.y}%` }}
        >
          {[
            { tx: '-34px', ty: '42px', c: '#4ade80' },
            { tx: '28px', ty: '48px', c: '#16a34a' },
            { tx: '-8px', ty: '58px', c: '#facc15' },
            { tx: '18px', ty: '28px', c: '#86efac' },
          ].map((leaf, idx) => (
            <span
              key={idx}
              className="absolute w-2.5 h-2 border border-[#10201a]"
              style={{
                backgroundColor: leaf.c,
                ['--tx' as string]: leaf.tx,
                ['--ty' as string]: leaf.ty,
                animationName: 'leafScatter',
                animationDuration: '1.15s',
                animationTimingFunction: 'ease-out',
                animationFillMode: 'forwards',
              }}
            />
          ))}
        </div>
      ))}

      {/* CAMPUS BUILDING HOTSPOT PLAQUES */}
      {PLAQUES.map((plaque, idx) => {
        const Icon = plaque.icon;
        const b = buildings.find((item) => item.id === plaque.buildingId);
        if (!b) return null;
        const isTourSpot = tourIndex !== null && TOUR_STOPS[tourIndex] === b.id;
        const openAlertCount =
          anomalies.filter((a) => a.buildingId === b.id && a.status !== 'resolved').length +
          spotIssues.filter((s) => s.buildingId === b.id && s.status === 'open').length;
        return (
          <button
            key={plaque.buildingId}
            type="button"
            onClick={() => {
              setInfoBuilding(b);
              soundEngine.playChime(600);
            }}
            style={{
              left: `${plaque.x}%`,
              top: `${plaque.y}%`,
              animationName: 'plaqueBreath',
              animationDuration: `${4.2 + (idx % 3) * 0.7}s`,
              animationTimingFunction: 'ease-in-out',
              animationIterationCount: 'infinite',
              animationDelay: `${idx * -0.65}s`,
            }}
            className={`hidden md:flex fixed z-20 items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#162922]/94 border ${
              openAlertCount > 0 ? 'border-[#f87171]' : 'border-[#e6ad3a]/55'
            } text-left transition-colors hover:border-[#facc15] cursor-pointer animate-ambient ${plaque.ring} ${
              isTourSpot ? 'ring-4 ring-[#facc15]' : ''
            }`}
          >
            <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${plaque.iconBg}`}>
              <Icon className="w-3.5 h-3.5" />
            </div>
            <div className="pr-1 leading-tight">
              <div className="font-pixel-ui text-[10px] font-bold text-[#f7f4e8] whitespace-nowrap flex items-center gap-1.5">
                {plaque.title}
                {openAlertCount > 0 && (
                  <span className="font-mono-tabular text-[9px] text-[#fca5a5]">!{openAlertCount}</span>
                )}
              </div>
              <div className="text-[10px] text-[#cbd5ce] whitespace-nowrap">{plaque.subtitle}</div>
            </div>
          </button>
        );
      })}

      {/* 4 CUTE PIXEL GUIDE SPRITES STROLLING & WAVING HELLO */}
      {GUIDE_SPOTS.map((spot, idx) => {
        const isSayingHello = helloTick % GUIDE_SPOTS.length === idx;
        const greeting = spot.greetings[Math.floor(helloTick / GUIDE_SPOTS.length) % spot.greetings.length];
        const patrolAnim = spot.dir === 'right' ? 'guidePatrolRight' : 'guidePatrolLeft';
        const stepAnim = spot.dir === 'right' ? 'guideStepRight' : 'guideStepLeft';

        return (
          <button
            key={spot.id}
            type="button"
            onClick={() => openGuideById(spot.id)}
            style={{
              left: `${spot.x}%`,
              top: `${spot.y}%`,
              ['--patrol-dist' as string]: `${spot.dist}px`,
              animationName: patrolAnim,
              animationDuration: `${spot.dur}s`,
              animationTimingFunction: 'ease-in-out',
              animationIterationCount: 'infinite',
              animationDelay: `${idx * -1.4}s`,
            }}
            className="hidden md:flex fixed z-20 flex-col items-center cursor-pointer group animate-ambient"
            aria-label={`Talk to guide ${spot.label}`}
          >
            {isSayingHello && (
              <div
                key={`hello-${helloTick}`}
                className="pointer-events-none absolute -top-9 left-1/2 px-2.5 py-1 rounded-lg bg-[#fefce8] text-[#10201a] border-2 border-[#10201a] shadow-[0_3px_0_rgba(16,32,26,0.45)] font-pixel-ui text-[9px] font-bold whitespace-nowrap z-30"
                style={{
                  animationName: 'helloBubblePop',
                  animationDuration: '3.3s',
                  animationTimingFunction: 'ease-in-out',
                  animationFillMode: 'both',
                }}
              >
                {greeting}
                <span className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 bg-[#fefce8] border-r-2 border-b-2 border-[#10201a] rotate-45" />
              </div>
            )}
            <div
              className="animate-ambient"
              style={{
                animationName: stepAnim,
                animationDuration: `${spot.dur}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDelay: `${idx * -1.4}s`,
              }}
            >
              <GuidePixelSprite
                guideId={spot.id}
                size={34}
                className="drop-shadow-[0_3px_2px_rgba(0,0,0,0.55)] transition-transform group-hover:scale-115 group-hover:-translate-y-1"
              />
            </div>
            <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#162922]/92 border border-[#e6ad3a]/50 font-pixel-ui text-[9px] text-[#f7f4e8] whitespace-nowrap group-hover:border-[#facc15]">
              {spot.label}
            </span>
          </button>
        );
      })}

      {/* WOODEN ECO NOTICE BOARD */}
      <button
        type="button"
        onClick={() => {
          setNoticeOpen(true);
          soundEngine.playChime(520);
        }}
        style={{ left: '8%', top: '76.5%' }}
        className="hidden md:flex fixed z-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center cursor-pointer group hover:scale-105 transition-transform"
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

      {/* STROLLING PIXEL ORANGE CAMPUS CAT */}
      <button
        type="button"
        onClick={triggerCat}
        aria-label="Pet campus pixel cat"
        style={{
          left: '44%',
          top: '76%',
          animationName: 'catIdleWalk',
          animationDuration: '14s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        }}
        className="hidden md:block fixed z-20 cursor-pointer animate-ambient"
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
              animationName: 'orbPulse',
              animationDuration: '2.4s',
              animationTimingFunction: 'ease-in-out',
              animationIterationCount: 'infinite',
            }}
            className="hidden md:block fixed z-20 w-3.5 h-3.5 rounded-[3px] border-2 cursor-pointer hover:scale-125 transition-transform animate-ambient"
          />
        );
      })}

      {/* CLEAN MOBILE QUICK DOCK (non-overlapping phone layout) */}
      <div className="md:hidden fixed bottom-2.5 inset-x-2.5 z-30 flex flex-col gap-2 animate-enter-up">
        {/* Scrollable Campus Building Hotspots */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {PLAQUES.map((plaque) => {
            const Icon = plaque.icon;
            const b = buildings.find((item) => item.id === plaque.buildingId);
            if (!b) return null;
            const openAlertCount =
              anomalies.filter((a) => a.buildingId === b.id && a.status !== 'resolved').length +
              spotIssues.filter((s) => s.buildingId === b.id && s.status === 'open').length;
            return (
              <button
                key={`mob-${plaque.buildingId}`}
                type="button"
                onClick={() => {
                  setInfoBuilding(b);
                  soundEngine.playChime(600);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#162922]/94 border ${
                  openAlertCount > 0 ? 'border-[#f87171]' : 'border-[#e6ad3a]/45'
                } text-[#f7f4e8] shrink-0 shadow-md cursor-pointer`}
              >
                <Icon className="w-3.5 h-3.5 text-[#facc15]" />
                <span className="font-pixel-ui text-[9px] font-bold whitespace-nowrap">{plaque.title}</span>
              </button>
            );
          })}
        </div>

        {/* Compact 4-Column Live Metrics */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => navigateToModule('electricity')}
            className="flex flex-col items-center py-1.5 px-1 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] shadow-md cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-[#facc15]" />
            <span className="font-mono-tabular text-[10px] font-bold mt-0.5 leading-none">
              {metrics.elec.toLocaleString()}
            </span>
            <span className="text-[8px] text-[#cbd5ce]">kWh</span>
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('water')}
            className="flex flex-col items-center py-1.5 px-1 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] shadow-md cursor-pointer"
          >
            <Droplets className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span className="font-mono-tabular text-[10px] font-bold mt-0.5 leading-none">
              {metrics.water.toLocaleString()}
            </span>
            <span className="text-[8px] text-[#cbd5ce]">kL</span>
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('waste')}
            className="flex flex-col items-center py-1.5 px-1 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] shadow-md cursor-pointer"
          >
            <Recycle className="w-3.5 h-3.5 text-[#4ade80]" />
            <span className="font-mono-tabular text-[10px] font-bold mt-0.5 leading-none">
              {metrics.waste.toLocaleString()}
            </span>
            <span className="text-[8px] text-[#cbd5ce]">kg</span>
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('overview')}
            className="flex flex-col items-center py-1.5 px-1 rounded-xl bg-[#162922]/94 border border-[#f5e3a3]/25 text-[#f7f4e8] shadow-md cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
            <span className="font-mono-tabular text-[10px] font-bold mt-0.5 leading-none">
              {metrics.score}%
            </span>
            <span className="text-[8px] text-[#cbd5ce]">Score</span>
          </button>
        </div>

        {/* Compact Guides + Eco Board Row */}
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-[#162922]/94 border border-[#f5e3a3]/28 shadow-lg overflow-x-auto">
          {(['eco', 'wattson', 'aqua', 'recy'] as const).map((gId) => (
            <button
              key={`mob-g-${gId}`}
              type="button"
              onClick={() => openGuideById(gId)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#20382e] border border-[#f5e3a3]/22 text-[#f7f4e8] font-pixel-ui text-[9px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GuidePixelSprite guideId={gId} size={16} headOnly />
              {gId.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setNoticeOpen(true);
              soundEngine.playChime(520);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5c381f]/90 border border-[#e6ad3a]/55 text-[#fef3c7] font-pixel-ui text-[9px] whitespace-nowrap shrink-0 cursor-pointer ml-auto"
          >
            Board
          </button>
        </div>
      </div>

      {/* DESKTOP BOTTOM BAR: LEFT METRICS STRIP + RIGHT GUIDES BAR & COMPASS */}
      <footer className="hidden md:flex fixed bottom-3 inset-x-8 z-30 flex-wrap items-end justify-between gap-3 pointer-events-none animate-enter-up">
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
          <button
            type="button"
            onClick={() => navigateToModule('guidebook')}
            className="hidden xl:inline text-[11px] text-[#f3efe0] underline decoration-[#facc15]/60 underline-offset-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ml-1 hover:text-[#facc15] cursor-pointer"
          >
            Govt sources: CEA · BEE · CPHEEO · CPCB
          </button>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            aria-label="Open campus compass and legend"
            className="w-12 h-12 rounded-full bg-[#162922]/94 border-2 border-[#e6ad3a] shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center relative cursor-pointer hover:scale-105 transition-transform"
          >
            <span className="absolute -top-2 font-pixel-ui text-[8px] text-[#f7e08a] drop-shadow-[0_1px_1px_#000]">
              N
            </span>
            <svg
              width="26"
              height="26"
              viewBox="0 0 16 16"
              className="pixelated animate-ambient"
              style={{
                animationName: 'compassSpinSlow',
                animationDuration: '6s',
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
              }}
              shapeRendering="crispEdges"
            >
              <polygon points="8,1 10,8 8,7 6,8" fill="#facc15" />
              <polygon points="8,15 10,8 8,9 6,8" fill="#94a3b8" />
              <polygon points="1,8 8,6 7,8 8,10" fill="#cbd5e1" />
              <polygon points="15,8 8,6 9,8 8,10" fill="#cbd5e1" />
              <rect x="7" y="7" width="2" height="2" fill="#162922" />
            </svg>
          </button>

          {(() => {
            const dockIds = ['eco', 'wattson', 'aqua', 'recy'] as const;
            const dockActiveId = dockIds[(helloTick + 2) % dockIds.length];
            const dockSpot = GUIDE_SPOTS.find((g) => g.id === dockActiveId) ?? GUIDE_SPOTS[2];
            const dockGreeting =
              dockSpot.greetings[Math.floor((helloTick + 2) / dockIds.length) % dockSpot.greetings.length];

            return (
              <div className="flex flex-col items-end gap-1.5">
                <button
                  key={`dock-hello-${helloTick}`}
                  type="button"
                  onClick={() => openGuideById(dockActiveId)}
                  className="relative inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#fefce8] text-[#10201a] border-2 border-[#10201a] shadow-[0_3px_0_rgba(16,32,26,0.45)] font-pixel-ui text-[9px] font-bold whitespace-nowrap cursor-pointer hover:bg-[#fef08a] transition-colors animate-ambient"
                  style={{
                    animationName: 'dockHelloPop',
                    animationDuration: '3.3s',
                    animationTimingFunction: 'ease-in-out',
                    animationFillMode: 'both',
                  }}
                  aria-label={`Open greeting from ${dockSpot.label}`}
                >
                  <span className="text-[#1b4d3a]">{dockSpot.label}:</span>
                  <span>{dockGreeting}</span>
                  <span className="absolute right-8 -bottom-1.5 w-2.5 h-2.5 bg-[#fefce8] border-r-2 border-b-2 border-[#10201a] rotate-45" />
                </button>

                <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#162922]/94 border border-[#f5e3a3]/28 shadow-[0_8px_26px_rgba(0,0,0,0.45)] overflow-x-auto max-w-[92vw]">
                  <span className="font-pixel-ui text-[10px] text-[#f7e08a] pr-1 whitespace-nowrap">
                    GUIDES
                  </span>
                  {dockIds.map((gId, idx) => {
                    const isSpeaking = gId === dockActiveId;
                    return (
                      <button
                        key={gId}
                        type="button"
                        onClick={() => openGuideById(gId)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-pixel-ui text-[10px] whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                          isSpeaking
                            ? 'bg-[#2c4b3e] border-[#facc15] text-[#fef08a] shadow-[0_0_10px_rgba(250,204,21,0.35)]'
                            : 'bg-[#20382e] hover:bg-[#2c4b3e] border-[#f5e3a3]/22 text-[#f7f4e8]'
                        }`}
                      >
                        <span
                          className="inline-flex animate-ambient"
                          style={{
                            animationName: 'guideDockWiggle',
                            animationDuration: `${isSpeaking ? 0.95 : 2.1 + idx * 0.28}s`,
                            animationTimingFunction: 'ease-in-out',
                            animationIterationCount: 'infinite',
                            animationDelay: `${idx * -0.35}s`,
                          }}
                        >
                          <GuidePixelSprite guideId={gId} size={20} headOnly />
                        </span>
                        {gId.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      </footer>

      {/* GUIDE DIALOGUE POPUP */}
      {activeGuide && (
        <div className="fixed bottom-20 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-lg">
            <EarthPopupFrame
              inline
              kicker="CAMPUS GUIDE"
              title={activeGuide.name}
              subtitle={activeGuide.title}
              icon={<GuidePixelSprite guideId={activeGuide.id} size={26} headOnly />}
              onClose={() => setActiveGuide(null)}
              closeLabel="Close guide card"
              maxWidthClass="max-w-lg"
              bodyClassName="p-5 space-y-3.5"
              footer={
                <>
                  <span className="text-xs text-[#4b5f54]">Meet {activeGuide.name} inside the campus map</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGuide(null);
                      setActivePage('explore');
                    }}
                    className="font-pixel-ui text-[10px] px-3.5 py-2 rounded-lg bg-[#1b4d3a] hover:bg-[#143b2c] text-[#facc15] border border-[#10201a] cursor-pointer"
                  >
                    Meet in Explore Campus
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

      {/* INFO-ONLY Building Overview Card */}
      {infoBuilding && (
        <EarthPopupFrame
          kicker={infoBuilding.category === 'garden' ? 'OPEN AIR ZONE' : infoBuilding.isConcept ? 'PROPOSED CONCEPT STATION' : `${infoBuilding.code} · CAMPUS BLOCK`}
          title={infoBuilding.name}
          subtitle={infoBuilding.interiorRooms.slice(0, 2).join(' & ')}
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
                    className="font-pixel-ui text-[10px] px-3 py-1.5 rounded-lg bg-[#f4faf3] border border-[#9db4a4] text-[#1e2f26] hover:border-[#1b4d3a] cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setTourIndex((tourIndex + 1) % TOUR_STOPS.length)}
                    className="font-pixel-ui text-[10px] px-3 py-1.5 rounded-lg bg-[#e6ad3a] text-[#10201a] border border-[#7d5a12] font-bold cursor-pointer"
                  >
                    Next Stop
                  </button>
                </div>
              ) : (
                <span className="text-xs text-[#4b5f54]">Open Explore Campus for full live metrics</span>
              )}
              <button
                type="button"
                onClick={() => {
                  setInfoBuilding(null);
                  setTourIndex(null);
                  setActivePage('explore');
                }}
                className="font-pixel-ui text-[10px] px-4 py-2 rounded-lg bg-[#1b4d3a] hover:bg-[#143b2c] text-[#facc15] border border-[#10201a] cursor-pointer"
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
                : `Resource auditing tracks electricity, water, and waste efficiency across ${infoBuilding.name} (${infoBuilding.floors} floor${infoBuilding.floors === 1 ? '' : 's'}, ${infoBuilding.floorAreaSqm.toLocaleString()} sq m) to guide campus conservation targets.`}
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}

      {/* Wooden Eco Notice Board Popup */}
      {noticeOpen && (
        <EarthPopupFrame
          kicker="CAMPUS BULLETIN"
          title="ABBS Eco Notice Board"
          subtitle="Interactive Diorama Hints & Activities"
          icon={<Leaf className="w-5 h-5" />}
          onClose={() => setNoticeOpen(false)}
          closeLabel="Close notice board"
          maxWidthClass="max-w-[540px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">
            Explore the sunlit ABBS courtyard, discover interactive secrets, and track your sustainability progress right from the Home diorama.
          </p>
          <EarthPopupCheckGrid
            items={[
              `Collect 5 hidden Eco Orbs (${ecoProgress.orbsFound.length}/5 found)`,
              'Click strolling guides to read eco tips',
              'Switch Monsoon to Sunny for a rainbow',
              'Click bottom resource pills for dashboards',
            ]}
          />
          <EarthPopupFocusBox label="Daily Mission">
            Click the drifting paper plane in the sky or open the Eco Hub to complete today&apos;s sustainability mission and build your streak.
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}

      {/* Legend & Compass Popup */}
      {legendOpen && (
        <EarthPopupFrame
          kicker="ORIENTATION GUIDE"
          title="Campus Legend & Compass"
          subtitle="Quick Map Key for Earthlytics Diorama"
          icon={<Compass className="w-5 h-5" />}
          onClose={() => setLegendOpen(false)}
          closeLabel="Close legend"
          maxWidthClass="max-w-[520px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">
            Every marker on the ABBS campus diorama is interactive. Click items below to learn, explore, or inspect sustainability records.
          </p>
          <EarthPopupCheckGrid
            items={[
              'Building Plaques: info-only overviews',
              'Sky Tip Pills: quick Eco Hub shortcuts',
              'Guide Sprites: Eco, Wattson, Aqua & Recy',
              'Glowing Squares: hidden scavenger orbs',
            ]}
          />
          <EarthPopupFocusBox label="Live Resource Strip">
            The bottom-left metric pills summarize current campus demo figures and link straight into Electricity, Water, Waste, and Overview dashboards.
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}
    </div>
  );
}
