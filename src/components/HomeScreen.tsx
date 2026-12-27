import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Box,
  Building2,
  CloudRain,
  Compass,
  Droplets,
  Gamepad2,
  Globe2,
  Languages,
  Leaf,
  Moon,
  Radio,
  Recycle,
  RefreshCw,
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
import { useTranslation } from 'react-i18next';
import { CAMPUS_ASSETS } from '../data/assets';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { setAppLanguage, SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n';
import { soundEngine } from '../lib/sound';
import {
  BUILDING_PRIMARY_DEPT,
  buildGuideLiveSpeech,
  computeAllBuildingHealth,
} from '../lib/livingCampus';
import { EarthlyticsLogoBadge, GuidePixelSprite } from './PixelArt';
import { EarthPopupCheckGrid, EarthPopupFocusBox, EarthPopupFrame } from './EarthPopupFrame';
import { LivingTree } from './LivingTree';
import { SemesterRecapModal } from './SemesterRecapModal';
import type { CampusBuilding, DepartmentCode, GuideNPC } from '../types/earthlytics';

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
    x: 34.5,
    y: 47,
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
    interventions,
    tasks,
    departmentLeaderboard,
    fieldReadings,
    ewasteManifests,
    settings,
    setActivePage,
    navigateToModule,
    openEcoHub,
    setAccessModalOpen,
    ecoProgress,
    collectOrb,
    addTask,
    addDepartmentPoints,
    showToast,
    themeMode,
    toggleTheme,
  } = useEarthlytics();
  const { t, i18n } = useTranslation();
  const currentLang: SupportedLanguage =
    i18n.language === 'kn' || i18n.language === 'hi' ? i18n.language : 'en';

  const [sky, setSky] = useState<SkyMood>('day');
  const [weather, setWeather] = useState<WeatherMode>('sunny');
  const [season, setSeason] = useState<SeasonTheme>('regular');
  const [sfxOn, setSfxOn] = useState(false);

  const [panoramaFailed, setPanoramaFailed] = useState(false);
  const [infoBuilding, setInfoBuilding] = useState<CampusBuilding | null>(null);
  const [activeGuide, setActiveGuide] = useState<GuideNPC | null>(null);
  const [guideTipIndex, setGuideTipIndex] = useState(0);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [recapScope, setRecapScope] = useState<DepartmentCode | 'ALL'>('ENV');

  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [leafBursts, setLeafBursts] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [catMeow, setCatMeow] = useState(false);
  const [rainbowVisible, setRainbowVisible] = useState(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [helloTick, setHelloTick] = useState(0);
  const [claimedQuests, setClaimedQuests] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('earthlytics_claimed_quests_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const claimFixItQuest = (opts: {
    questId: string;
    buildingId: string;
    buildingCode: string;
    resource: 'electricity' | 'water' | 'waste';
    title?: string;
    estimatedSavings?: string;
  }) => {
    if (claimedQuests.includes(opts.questId)) return;
    const deptCode = BUILDING_PRIMARY_DEPT[opts.buildingId] || 'ENV';
    const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    void addTask({
      title:
        opts.title ||
        t('quest.defaultTitle', {
          resource: t(`resources.${opts.resource}`),
          code: opts.buildingCode,
        }),
      buildingId: opts.buildingId,
      departmentCode: deptCode,
      priority: 'high',
      status: 'planned',
      ownerName: 'Eco Club Volunteer',
      estimatedSavings: opts.estimatedSavings || 'Est. 10–15% trim',
      dueDate: due,
    });
    addDepartmentPoints(deptCode, 40);
    const next = [...claimedQuests, opts.questId];
    setClaimedQuests(next);
    try {
      localStorage.setItem('earthlytics_claimed_quests_v1', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    soundEngine.playOrb();
    showToast(t('quest.claimedToast'));
  };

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

  const openAnomalies = useMemo(
    () => anomalies.filter((a) => a.status !== 'resolved'),
    [anomalies]
  );

  const anomalyByBuilding = useMemo(() => {
    const map = new Map<string, (typeof openAnomalies)[number]>();
    openAnomalies.forEach((a) => {
      const cur = map.get(a.buildingId);
      const rank = { high: 3, medium: 2, low: 1 };
      if (!cur || rank[a.severity] > rank[cur.severity]) {
        map.set(a.buildingId, a);
      }
    });
    return map;
  }, [openAnomalies]);

  const buildingHealthMap = useMemo(
    () => computeAllBuildingHealth(buildings, logs, anomalies, interventions, tasks),
    [buildings, logs, anomalies, interventions, tasks]
  );

  const liveGuideSpeeches = useMemo(() => {
    const data = {
      buildings,
      logs,
      anomalies,
      interventions,
      tasks,
      departments: departmentLeaderboard,
      fieldReadings,
      ewasteManifests,
      settings,
    };
    const tr = (key: string, options?: Record<string, unknown>) =>
      String(t(key, (options || {}) as Record<string, string | number>));
    return {
      eco: buildGuideLiveSpeech('eco', data, tr),
      wattson: buildGuideLiveSpeech('wattson', data, tr),
      aqua: buildGuideLiveSpeech('aqua', data, tr),
      recy: buildGuideLiveSpeech('recy', data, tr),
    };
  }, [
    buildings,
    logs,
    anomalies,
    interventions,
    tasks,
    departmentLeaderboard,
    fieldReadings,
    ewasteManifests,
    settings,
    t,
    i18n.language,
  ]);

  const metrics = useMemo(() => {
    const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
    const monthLogs = logs.filter((l) => l.month === latestMonth);
    const elec = monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
    const water = monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
    const waste = monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
    const verifiedRatio = monthLogs.length > 0 ? monthLogs.filter((l) => l.verified).length / monthLogs.length : 0.72;
    const anomalyPenalty = openAnomalies.reduce(
      (s, a) => s + (a.severity === 'high' ? 6 : a.severity === 'medium' ? 3 : 1.5),
      0
    );
    const verifiedProjects = interventions.filter((i) => i.status === 'verified' || i.status === 'active').length;
    const score = Math.max(35, Math.min(99, Math.round(verifiedRatio * 78 + Math.min(18, verifiedProjects * 4) + 12 - anomalyPenalty)));
    const hasWaterAlert = openAnomalies.some((a) => a.resource === 'water');
    const hasSolarProject = interventions.some(
      (i) => (i.status === 'active' || i.status === 'verified') && (i.category === 'energy' || i.title.toLowerCase().includes('solar'))
    );
    const hasCompostProject = interventions.some(
      (i) => (i.status === 'active' || i.status === 'verified') && i.category === 'waste'
    );
    return { elec, water, waste, score, hasWaterAlert, hasSolarProject, hasCompostProject };
  }, [interventions, logs, openAnomalies]);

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
    showToast(next ? t('toolbar.toastSfxOn') : t('toolbar.toastSfxOff'));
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
      setGuideTipIndex(0);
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
      {/* Data-driven sky clarity tint based on live anomaly pressure */}
      {openAnomalies.length >= 2 && sky !== 'night' && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-700 bg-amber-600/10"
          title={t('diorama.anomalyHazeTitle')}
        />
      )}
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#10201a]/28 via-transparent to-[#10201a]/38" />

      {/* Live Solar Rooftop Glints (when active energy/solar projects exist) */}
      {metrics.hasSolarProject && sky !== 'night' && (
        <div className="fixed inset-0 pointer-events-none z-[12]">
          {[
            { left: '64%', top: '39%', delay: '0s' },
            { left: '84%', top: '33%', delay: '1.3s' },
          ].map((sg, i) => (
            <span
              key={`solar-glint-${i}`}
              className="absolute w-3.5 h-3.5 rotate-45 bg-[#fef08a] shadow-[0_0_16px_4px_rgba(250,204,21,0.85)] animate-ping"
              style={{
                left: sg.left,
                top: sg.top,
                animationDuration: '3.4s',
                animationDelay: sg.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Live Compost Steam Puffs near Cafeteria / Green Zone (when waste projects active) */}
      {metrics.hasCompostProject && (
        <div className="fixed left-[18%] top-[73%] pointer-events-none z-[12] flex gap-1.5">
          {[0, 0.7, 1.4].map((delay, i) => (
            <span
              key={`steam-${i}`}
              className="w-2.5 h-2.5 rounded-full bg-white/45 animate-bounce"
              style={{ animationDuration: '2.6s', animationDelay: `${delay}s` }}
            />
          ))}
        </div>
      )}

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
                animationName: 'fireflyGlow',
                animationDuration: `${2 + (i % 3)}s`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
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
                animationName: 'fireflyGlow',
                animationDuration: `${2.5 + (i % 2)}s`,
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
              showToast(t('diorama.cloudToast'));
            }}
            aria-label={t('diorama.cloudAria')}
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
        title={t('diorama.paperPlaneTitle')}
        aria-label={t('diorama.paperPlaneAria')}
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
      <header className="fixed top-3 inset-x-3 sm:inset-x-8 z-40 animate-enter-down">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-4 px-4 sm:px-5 py-2.5 rounded-2xl bg-[#162922]/94 backdrop-blur-md border border-[#f5e3a3]/28 shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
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

          <nav className="hidden lg:flex items-center gap-3 xl:gap-5 font-pixel-ui text-[11px] text-[#dbe3dc]">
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

          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => {
                toggleTheme();
                const nextSky: SkyMood = themeMode === 'dark' ? 'day' : 'night';
                setSky(nextSky);
                soundEngine.playChime(nextSky === 'night' ? 440 : 620);
                showToast(nextSky === 'night' ? t('nav.toastDark') : t('nav.toastLight'));
              }}
              title={themeMode === 'dark' ? t('nav.switchToLight') : t('nav.switchToDark')}
              aria-label={themeMode === 'dark' ? t('nav.switchToLight') : t('nav.switchToDark')}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/8 hover:bg-white/15 border border-[#f5e3a3]/28 text-[#e2e8f0] hover:border-[#e6ad3a] transition-colors cursor-pointer shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-4 h-4 text-[#facc15]" />
              ) : (
                <Moon className="w-4 h-4 text-[#cbd5e1]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] font-pixel-ui text-[11px] font-bold shadow-[0_2px_0_#7d5a12] transition-colors whitespace-nowrap shrink-0 max-w-[44vw] sm:max-w-none cursor-pointer"
            >
              <span className="truncate">{t('nav.getStarted')}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* RIGHT-ALIGNED ATMOSPHERIC TOOLBAR CHIPS */}
      <div className="fixed top-[78px] right-3 sm:right-8 z-30 flex items-center gap-1.5 overflow-x-auto max-w-[calc(100vw-24px)] pb-1 animate-enter-down">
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
          {t(`toolbar.sky.${sky}`)}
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
          {t(`toolbar.weather.${weather}`)}
        </button>

        <button
          type="button"
          onClick={toggleSfx}
          aria-label={sfxOn ? t('toolbar.muteSfx') : t('toolbar.enableSfx')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          {sfxOn ? <Volume2 className="w-3.5 h-3.5 text-[#86efac]" /> : <VolumeX className="w-3.5 h-3.5 text-[#cbd5e1]" />}
          {sfxOn ? t('toolbar.sfxOn') : t('toolbar.sfxOff')}
        </button>

        {/* Language switcher beside day/sound toggles */}
        <label
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
          aria-label={t('toolbar.languageLabel')}
        >
          <Languages className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
          <select
            value={currentLang}
            onChange={(e) => {
              const next = e.target.value as SupportedLanguage;
              setAppLanguage(next);
              soundEngine.playChime(660);
            }}
            aria-label={t('toolbar.languageLabel')}
            className="bg-transparent text-[#f3efe0] border-0 p-0 pr-0.5 text-[10px] font-semibold focus:outline-none cursor-pointer"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code} className="bg-[#162922] text-[#f3efe0]">
                {lang.nativeLabel}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={cycleSeason}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Leaf className="w-3.5 h-3.5 text-[#86efac]" />
          {t(`toolbar.season.${season}`)}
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
          {tourIndex !== null ? t('toolbar.stop') : t('toolbar.tour')}
        </button>

        <button
          type="button"
          onClick={() => openEcoHub('daily')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
          {t('toolbar.ecoHub')}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playChime(660);
            navigateToModule('impact_studio');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#4ade80] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#4ade80]" />
          {t('toolbar.studio')}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playOrb();
            setRecapScope('ENV');
            setRecapOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#e6ad3a]/55 text-[#fde68a] hover:border-[#facc15] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Award className="w-3.5 h-3.5 text-[#facc15]" />
          {t('toolbar.recap')}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playChime(720);
            navigateToModule('campus_3d');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#7dd3fc] font-pixel-ui text-[10px] shadow-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Box className="w-3.5 h-3.5 text-[#7dd3fc]" />
          {t('toolbar.mode3d')}
        </button>

        <button
          type="button"
          onClick={() => setLegendOpen(true)}
          aria-label={t('toolbar.openLegend')}
          className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#162922]/92 border border-[#f5e3a3]/28 text-[#f3efe0] hover:border-[#e6ad3a] shadow-md shrink-0 cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5 text-[#e6ad3a]" />
        </button>
      </div>

      {/* LEFT FLOATING DARK-FOREST HERO CARD */}
      <section className="fixed top-[122px] sm:top-[100px] left-3 sm:left-8 z-30 w-[calc(100vw-24px)] max-w-[408px] rounded-2xl bg-[#182c24]/92 backdrop-blur-md border border-[#f5e3a3]/24 p-5 sm:p-6 shadow-[0_14px_38px_rgba(0,0,0,0.5)] animate-enter-hero">
        <div className="flex items-center gap-3.5">
          <EarthlyticsLogoBadge size={44} />
          <div className="min-w-0">
            <h1 className="font-pixel-title text-base sm:text-lg text-[#f7e08a] tracking-wide leading-tight">
              EARTHLYTICS
            </h1>
            <p className="font-pixel-ui text-[11px] text-[#ebe6d4] mt-1 leading-snug">
              {t('hero.tagline')}
            </p>
          </div>
        </div>

        <p className="text-[13px] sm:text-sm text-[#dbe3dc] leading-relaxed mt-4 break-words">
          {t('hero.description')}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.playChime(659);
              setActivePage('explore');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] font-pixel-ui text-xs font-bold shadow-[0_2px_0_#7d5a12] transition-colors max-w-full cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{t('hero.exploreCta')}</span>
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('audit_workflow')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#273d34]/85 hover:bg-[#324d42] border border-[#9db0a5]/45 text-[#f3efe0] font-pixel-ui text-xs transition-colors max-w-full cursor-pointer"
          >
            <span className="truncate">{t('hero.workflowCta')}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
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
              {t(`tips.${tip.id}`)}
            </button>
          );
        })}
      </div>

      {/* CLICKABLE POND SPLASH ZONE (tint reflects live water health) */}
      <button
        type="button"
        onClick={triggerPondSplash}
        title={metrics.hasWaterAlert ? t('diorama.pondAlertTitle') : t('diorama.pondHealthyTitle')}
        aria-label={t('diorama.pondAria')}
        className={`fixed left-[64%] bottom-[4%] w-[22%] h-[20%] z-10 cursor-pointer rounded-full transition-colors ${
          metrics.hasWaterAlert ? 'bg-amber-900/20' : 'bg-sky-300/5'
        }`}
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
          title={t('diorama.treeTitle')}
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

      {/* CAMPUS BUILDING HOTSPOT PLAQUES (flare live on open anomalies) */}
      {PLAQUES.map((plaque, idx) => {
        const Icon = plaque.icon;
        const b = buildings.find((item) => item.id === plaque.buildingId);
        if (!b) return null;
        const isTourSpot = tourIndex !== null && TOUR_STOPS[tourIndex] === b.id;
        const alert = anomalyByBuilding.get(b.id);
        const isHigh = alert?.severity === 'high';
        const health = buildingHealthMap[b.id];
        const treeState = health?.state ?? 'healthy';
        const treeVariant = idx % 3 === 0 ? 'jacaranda' : idx % 3 === 1 ? 'rain' : 'neem';
        const scoreBadgeTone =
          treeState === 'blooming'
            ? 'bg-[#15803d] text-[#dcfce7] border-[#86efac]/70'
            : treeState === 'healthy'
              ? 'bg-[#166534] text-[#bbf7d0] border-[#4ade80]/50'
              : treeState === 'stressed'
                ? 'bg-[#b45309] text-[#fef3c7] border-[#facc15]/60'
                : 'bg-[#991b1b] text-[#fee2e2] border-[#f87171]/60';

        return (
          <button
            key={plaque.buildingId}
            type="button"
            onClick={() => {
              setInfoBuilding(b);
              soundEngine.playChime(isHigh ? 420 : 600);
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
            title={
              health
                ? `${b.name}: ${health.score}% (${t(`treeStates.${treeState}`)}) — ${health.reason}`
                : b.name
            }
            className={`fixed z-20 flex items-center gap-1.5 sm:gap-2 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl bg-[#162922]/94 border text-left transition-colors hover:border-[#facc15] cursor-pointer animate-ambient max-w-[calc(100vw-20px)] ${
              alert
                ? isHigh
                  ? 'border-[#ef4444] shadow-[0_0_18px_rgba(239,68,68,0.55)]'
                  : 'border-[#f59e0b] shadow-[0_0_14px_rgba(245,158,11,0.45)]'
                : `border-[#e6ad3a]/55 ${plaque.ring}`
            } ${isTourSpot ? 'ring-4 ring-[#facc15]' : ''}`}
          >
            {alert && (
              <span
                className={`absolute -top-2 -right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-mono-tabular font-bold text-white border border-[#10201a] animate-pulse ${
                  isHigh ? 'bg-[#dc2626]' : 'bg-[#d97706]'
                }`}
              >
                <AlertTriangle className="w-2.5 h-2.5" />+{alert.deviationPct}%
              </span>
            )}
            <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${plaque.iconBg}`}>
              <Icon className="w-3.5 h-3.5" />
            </div>
            <div className="pr-0.5 leading-tight">
              <div className="font-pixel-ui text-[10px] font-bold text-[#f7f4e8] whitespace-nowrap">
                {plaque.title}
              </div>
              <div className="text-[10px] text-[#cbd5ce] whitespace-nowrap">
                {alert
                  ? t('plaques.spike', { resource: t(`resources.${alert.resource}`) })
                  : t(`plaques.${plaque.buildingId}`, { defaultValue: plaque.subtitle })}
              </div>
            </div>
            {/* Living Campus Tree reacts to building score (blooms / healthy / stressed / wilts) */}
            {health && (
              <div className="flex flex-col items-center pl-1 border-l border-white/12 shrink-0">
                <LivingTree
                  state={treeState}
                  size={24}
                  variant={treeVariant}
                  label={`${b.name} living tree (${t(`treeStates.${treeState}`)})`}
                />
                <span
                  className={`-mt-0.5 px-1 rounded text-[8px] font-mono-tabular font-bold border leading-tight ${scoreBadgeTone}`}
                >
                  {health.score}
                </span>
              </div>
            )}
          </button>
        );
      })}

      {/* 4 CUTE PIXEL GUIDE SPRITES STROLLING & WAVING HELLO */}
      {GUIDE_SPOTS.map((spot, idx) => {
        const isSayingHello = helloTick % GUIDE_SPOTS.length === idx;
        const liveBubbles =
          liveGuideSpeeches[spot.id as 'eco' | 'wattson' | 'aqua' | 'recy']?.shortBubbles ??
          spot.greetings;
        const greeting = liveBubbles[Math.floor(helloTick / GUIDE_SPOTS.length) % liveBubbles.length];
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
            className="fixed z-20 flex flex-col items-center cursor-pointer group animate-ambient"
            aria-label={t('guides.talkTo', { name: spot.label })}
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
        className="fixed z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group hover:scale-105 transition-transform"
        aria-label={t('diorama.openEcoBoard')}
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
          {t('diorama.ecoBoard')}
        </span>
      </button>

      {/* STROLLING PIXEL ORANGE CAMPUS CAT */}
      <button
        type="button"
        onClick={triggerCat}
        aria-label={t('diorama.petCat')}
        style={{
          left: '44%',
          top: '76%',
          animationName: 'catIdleWalk',
          animationDuration: '14s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        }}
        className="fixed z-20 cursor-pointer animate-ambient"
      >
        {catMeow && (
          <div className="font-pixel-ui text-[9px] bg-white text-[#10201a] px-2 py-0.5 rounded border border-[#10201a] -mt-6 mb-1 whitespace-nowrap">
            {t('diorama.meow')}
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
            aria-label={orb.label}
            title={t('diorama.orbTitle')}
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
            className="fixed z-20 w-3.5 h-3.5 rounded-[3px] border-2 cursor-pointer hover:scale-125 transition-transform animate-ambient"
          />
        );
      })}

      {/* BOTTOM BAR: LEFT METRICS STRIP + RIGHT GUIDES BAR & COMPASS */}
      <footer className="fixed bottom-3 inset-x-3 sm:inset-x-8 z-30 flex flex-wrap items-end justify-between gap-3 pointer-events-none animate-enter-up">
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
            {t('footer.score', { score: metrics.score })}
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('war_room')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b1b15]/95 border border-[#4ade80]/55 text-[#4ade80] font-pixel-ui text-[10px] font-bold shadow-lg hover:border-[#facc15] hover:text-[#facc15] cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            {t('footer.warRoom')}
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('guidebook')}
            className="hidden xl:inline text-[11px] text-[#f3efe0] underline decoration-[#facc15]/60 underline-offset-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ml-1 hover:text-[#facc15] cursor-pointer"
          >
            {t('footer.govtSources')}
          </button>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2 max-w-full">
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            aria-label={t('footer.openCompass')}
            className="w-12 h-12 rounded-full bg-[#162922]/94 border-2 border-[#e6ad3a] shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center relative cursor-pointer hover:scale-105 transition-transform"
          >
            <span className="absolute -top-2 font-pixel-ui text-[8px] text-[#f7e08a] drop-shadow-[0_1px_1px_#000]">
              {t('footer.north')}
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
            const liveDockBubbles = liveGuideSpeeches[dockActiveId]?.shortBubbles ?? dockSpot.greetings;
            const dockGreeting =
              liveDockBubbles[Math.floor((helloTick + 2) / dockIds.length) % liveDockBubbles.length];

            return (
              <div className="flex flex-col items-end gap-1.5 max-w-full">
                <button
                  key={`dock-hello-${helloTick}`}
                  type="button"
                  onClick={() => openGuideById(dockActiveId)}
                  className="relative inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#fefce8] text-[#10201a] border-2 border-[#10201a] shadow-[0_3px_0_rgba(16,32,26,0.45)] font-pixel-ui text-[9px] font-bold whitespace-nowrap max-w-[92vw] overflow-hidden cursor-pointer hover:bg-[#fef08a] transition-colors animate-ambient"
                  style={{
                    animationName: 'dockHelloPop',
                    animationDuration: '3.3s',
                    animationTimingFunction: 'ease-in-out',
                    animationFillMode: 'both',
                  }}
                  aria-label={t('guides.openGreeting', { name: dockSpot.label })}
                >
                  <span className="text-[#1b4d3a] shrink-0">{dockSpot.label}:</span>
                  <span className="truncate">{dockGreeting}</span>
                  <span className="absolute right-8 -bottom-1.5 w-2.5 h-2.5 bg-[#fefce8] border-r-2 border-b-2 border-[#10201a] rotate-45" />
                </button>

                <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#162922]/94 border border-[#f5e3a3]/28 shadow-[0_8px_26px_rgba(0,0,0,0.45)] overflow-x-auto max-w-[92vw]">
                  <span className="font-pixel-ui text-[10px] text-[#f7e08a] pr-1 whitespace-nowrap">
                    {t('guides.dockLabel')}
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

      {/* GUIDE DIALOGUE POPUP (Live Campus Data Tips) */}
      {activeGuide && (() => {
        const speech =
          liveGuideSpeeches[activeGuide.id as 'eco' | 'wattson' | 'aqua' | 'recy'] ||
          liveGuideSpeeches.eco;
        const tipObj = speech.tips[guideTipIndex % speech.tips.length];
        const chipToneClass = (tone: 'good' | 'warn' | 'alert' | 'info') =>
          tone === 'good'
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : tone === 'warn'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : tone === 'alert'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-sky-50 border-sky-300 text-sky-900';
        return (
          <div className="fixed bottom-20 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
            <div className="pointer-events-auto w-full max-w-xl">
              <EarthPopupFrame
                inline
                kicker={t('popups.guide.kicker')}
                title={activeGuide.name}
                subtitle={activeGuide.title}
                icon={<GuidePixelSprite guideId={activeGuide.id} size={26} headOnly />}
                onClose={() => setActiveGuide(null)}
                closeLabel={t('popups.guide.closeLabel')}
                maxWidthClass="max-w-xl"
                bodyClassName="p-5 space-y-3.5"
                footer={
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setGuideTipIndex((i) => i + 1);
                        soundEngine.playChime(680);
                      }}
                      className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] px-3 py-1.5 rounded-lg bg-[#f4faf3] border border-[#9db4a4] text-[#1e2f26] hover:border-[#1b4d3a] cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {t('popups.guide.nextTip')}
                    </button>
                    <div className="flex items-center gap-2 flex-wrap">
                      {(() => {
                        const domainMap: Record<string, 'electricity' | 'water' | 'waste' | null> = {
                          wattson: 'electricity',
                          aqua: 'water',
                          recy: 'waste',
                          eco: null,
                        };
                        const dom = domainMap[activeGuide.id] ?? null;
                        const matchingAlert = dom
                          ? openAnomalies.find((a) => a.resource === dom)
                          : openAnomalies[0];
                        if (!matchingAlert) return null;
                        const bObj = buildings.find((item) => item.id === matchingAlert.buildingId);
                        const qId = `guide-${activeGuide.id}-${matchingAlert.id}`;
                        const claimed = claimedQuests.includes(qId);
                        return (
                          <button
                            type="button"
                            disabled={claimed}
                            onClick={() =>
                              claimFixItQuest({
                                questId: qId,
                                buildingId: matchingAlert.buildingId,
                                buildingCode: bObj?.code || matchingAlert.buildingId.toUpperCase(),
                                resource: matchingAlert.resource,
                              })
                            }
                            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-3 py-2 rounded-lg border font-bold cursor-pointer ${
                              claimed
                                ? 'bg-emerald-100 border-emerald-400 text-emerald-900 cursor-default'
                                : 'bg-[#fef08a] hover:bg-[#fde047] border-[#a16207] text-[#10201a]'
                            }`}
                          >
                            {claimed ? t('quest.claimedLabel') : t('quest.claimCta')}
                          </button>
                        );
                      })()}
                      {activeGuide.id === 'eco' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveGuide(null);
                            setRecapScope('ALL');
                            setRecapOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] px-3 py-2 rounded-lg bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] border border-[#7d5a12] font-bold cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          {t('popups.guide.openRecap')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGuide(null);
                          navigateToModule(tipObj.targetModule);
                        }}
                        className="font-pixel-ui text-[10px] px-3.5 py-2 rounded-lg bg-[#1b4d3a] hover:bg-[#143b2c] text-[#facc15] border border-[#10201a] cursor-pointer"
                      >
                        {t(`popups.guide.ctas.${tipObj.ctaKey}`, { defaultValue: t('popups.guide.meetCta') })}
                      </button>
                    </div>
                  </>
                }
              >
                {/* Live metric strip */}
                <div className="grid grid-cols-3 gap-2">
                  {speech.chips.map((ch) => (
                    <div
                      key={ch.label}
                      className={`rounded-lg border px-2.5 py-2 text-center ${chipToneClass(ch.tone)}`}
                    >
                      <div className="text-[9px] font-bold uppercase tracking-wider opacity-75 truncate">
                        {ch.label}
                      </div>
                      <div className="font-mono-tabular text-xs font-extrabold mt-0.5 truncate">
                        {ch.value}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[14px] font-semibold text-[#1e2f26] leading-relaxed">
                  {tipObj.headline}
                </p>
                <EarthPopupFocusBox label={t('popups.guide.tipLabel')}>
                  {tipObj.tip}
                </EarthPopupFocusBox>
              </EarthPopupFrame>
            </div>
          </div>
        );
      })()}

      {/* INFO-ONLY Building Overview Card */}
      {infoBuilding && (
        <EarthPopupFrame
          kicker={
            infoBuilding.category === 'garden'
              ? t('popups.building.openAirKicker')
              : infoBuilding.isConcept
                ? t('popups.building.conceptKicker')
                : t('popups.building.blockKicker', { code: infoBuilding.code })
          }
          title={infoBuilding.name}
          subtitle={infoBuilding.interiorRooms.slice(0, 2).join(' & ')}
          icon={<Building2 className="w-5 h-5" />}
          onClose={() => {
            setInfoBuilding(null);
            setTourIndex(null);
          }}
          closeLabel={t('popups.building.closeLabel')}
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
                    {t('popups.building.prev')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTourIndex((tourIndex + 1) % TOUR_STOPS.length)}
                    className="font-pixel-ui text-[10px] px-3 py-1.5 rounded-lg bg-[#e6ad3a] text-[#10201a] border border-[#7d5a12] font-bold cursor-pointer"
                  >
                    {t('popups.building.nextStop')}
                  </button>
                </div>
              ) : (
                <span className="text-xs text-[#4b5f54]">{t('popups.building.exploreHint')}</span>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                {(() => {
                  const health = buildingHealthMap[infoBuilding.id];
                  const alert = anomalyByBuilding.get(infoBuilding.id);
                  const needsQuest =
                    Boolean(alert) ||
                    health?.state === 'stressed' ||
                    health?.state === 'wilting';
                  if (!needsQuest) return null;
                  const qId = `bld-${infoBuilding.id}-${alert?.id || health?.state || 'fix'}`;
                  const claimed = claimedQuests.includes(qId);
                  return (
                    <button
                      type="button"
                      disabled={claimed}
                      onClick={() =>
                        claimFixItQuest({
                          questId: qId,
                          buildingId: infoBuilding.id,
                          buildingCode: infoBuilding.code,
                          resource: alert?.resource || 'electricity',
                        })
                      }
                      className={`font-pixel-ui text-[10px] px-3 py-2 rounded-lg border font-bold cursor-pointer ${
                        claimed
                          ? 'bg-emerald-100 border-emerald-400 text-emerald-900 cursor-default'
                          : 'bg-[#fef08a] hover:bg-[#fde047] border-[#a16207] text-[#10201a]'
                      }`}
                    >
                      {claimed ? t('quest.claimedLabel') : t('quest.claimCta')}
                    </button>
                  );
                })()}
                {anomalyByBuilding.has(infoBuilding.id) && (
                  <button
                    type="button"
                    onClick={() => {
                      setInfoBuilding(null);
                      setTourIndex(null);
                      navigateToModule('war_room');
                    }}
                    className="font-pixel-ui text-[10px] px-3 py-2 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white border border-[#10201a] cursor-pointer"
                  >
                    {t('popups.building.fixWarRoom')}
                  </button>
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
                  {t('popups.building.enterCampus')}
                </button>
              </div>
            </>
          }
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">{infoBuilding.description}</p>
          {/* Living Campus Tree Health status card */}
          {(() => {
            const health = buildingHealthMap[infoBuilding.id];
            if (!health) return null;
            const deptCode = BUILDING_PRIMARY_DEPT[infoBuilding.id] || 'ENV';
            const barColor =
              health.state === 'blooming'
                ? 'bg-[#16a34a]'
                : health.state === 'healthy'
                  ? 'bg-[#65a30d]'
                  : health.state === 'stressed'
                    ? 'bg-[#d97706]'
                    : 'bg-[#dc2626]';
            return (
              <div className="flex items-center gap-3.5 rounded-xl bg-[#f4faf3] border border-[#9db4a4] p-3">
                <LivingTree state={health.state} size={40} variant="jacaranda" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel-ui text-[10px] font-bold text-[#10201a]">
                      {t('popups.building.treeHealthLabel', {
                        score: health.score,
                        state: t(`treeStates.${health.state}`),
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setInfoBuilding(null);
                        setTourIndex(null);
                        setRecapScope(deptCode);
                        setRecapOpen(true);
                      }}
                      className="text-[10px] font-bold text-[#1b4d3a] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {deptCode} Recap →
                    </button>
                  </div>
                  <div className="h-2 rounded-full bg-[#d9e2dc] overflow-hidden mt-1.5">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${health.score}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#4b5f54] mt-1">{health.reason}</p>
                </div>
              </div>
            );
          })()}
          <EarthPopupCheckGrid
            items={
              infoBuilding.interiorRooms.length >= 4
                ? infoBuilding.interiorRooms.slice(0, 4)
                : [
                    ...infoBuilding.interiorRooms,
                    ...(t('popups.building.defaultItems', { returnObjects: true }) as string[]),
                  ].slice(0, 4)
            }
          />
          <EarthPopupFocusBox label={t('popups.building.focusLabel')}>
            {infoBuilding.isConcept
              ? t('popups.building.conceptFocus')
              : infoBuilding.category === 'garden'
                ? t('popups.building.gardenFocus')
                : t('popups.building.defaultFocus', {
                    name: infoBuilding.name,
                    floors: infoBuilding.floors,
                    area: infoBuilding.floorAreaSqm.toLocaleString(),
                  })}
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}

      {/* Wooden Eco Notice Board Popup */}
      {noticeOpen && (
        <EarthPopupFrame
          kicker={t('popups.notice.kicker')}
          title={t('popups.notice.title')}
          subtitle={t('popups.notice.subtitle')}
          icon={<Leaf className="w-5 h-5" />}
          onClose={() => setNoticeOpen(false)}
          closeLabel={t('popups.notice.closeLabel')}
          maxWidthClass="max-w-[540px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">
            {t('popups.notice.intro')}
          </p>
          <EarthPopupCheckGrid
            items={[
              t('popups.notice.itemOrbs', { found: ecoProgress.orbsFound.length }),
              t('popups.notice.itemGuides'),
              t('popups.notice.itemRainbow'),
              t('popups.notice.itemPills'),
            ]}
          />
          <EarthPopupFocusBox label={t('popups.notice.missionLabel')}>
            {t('popups.notice.missionBody')}
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}

      {/* Legend & Compass Popup */}
      {legendOpen && (
        <EarthPopupFrame
          kicker={t('popups.legend.kicker')}
          title={t('popups.legend.title')}
          subtitle={t('popups.legend.subtitle')}
          icon={<Compass className="w-5 h-5" />}
          onClose={() => setLegendOpen(false)}
          closeLabel={t('popups.legend.closeLabel')}
          maxWidthClass="max-w-[520px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">
            {t('popups.legend.intro')}
          </p>
          <EarthPopupCheckGrid
            items={t('popups.legend.items', { returnObjects: true }) as string[]}
          />
          <EarthPopupFocusBox label={t('popups.legend.stripLabel')}>
            {t('popups.legend.stripBody')}
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}

      {/* Shareable Department Semester Recap Card Modal */}
      <SemesterRecapModal
        open={recapOpen}
        onClose={() => setRecapOpen(false)}
        initialScope={recapScope}
      />
    </div>
  );
}
