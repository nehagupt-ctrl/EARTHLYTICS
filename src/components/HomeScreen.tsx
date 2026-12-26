import { useEffect, useState } from 'react';
import {
  BookOpen,
  CloudRain,
  Compass,
  MapPin,
  Moon,
  Sparkles,
  Sun,
  Sunset,
  UserCheck,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../data/assets';
import { FLOATING_ECO_TIPS } from '../data/seedData';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { soundEngine } from '../lib/sound';
import { BuildingPortrait, EcoMascotSVG } from './PixelArt';
import type { CampusBuilding } from '../types/earthlytics';

type SkyMood = 'day' | 'sunset' | 'night';
type WeatherMode = 'sunny' | 'breezy' | 'monsoon';
type SeasonTheme = 'regular' | 'earth_day' | 'diwali' | 'monsoon_fest';

const HIDDEN_ORBS = [
  { id: 'orb-1', label: 'Palm Canopy Orb', x: 8, y: 66 },
  { id: 'orb-2', label: 'Amphitheatre Orb', x: 42, y: 58 },
  { id: 'orb-3', label: 'Café Deck Orb', x: 64, y: 76 },
  { id: 'orb-4', label: 'Library Spire Orb', x: 18, y: 29 },
  { id: 'orb-5', label: 'Courtyard Arch Orb', x: 78, y: 42 },
];

const TOUR_STOPS = ['lib', 'ary', 'rat', 'chn', 'caf', 'hst', 'adm'];

export function HomeScreen() {
  const {
    buildings,
    setActivePage,
    navigateToModule,
    openEcoHub,
    setAccessModalOpen,
    ecoProgress,
    collectOrb,
    showToast,
    roleMode,
    user,
  } = useEarthlytics();

  const [sky, setSky] = useState<SkyMood>('day');
  const [weather, setWeather] = useState<WeatherMode>('sunny');
  const [season, setSeason] = useState<SeasonTheme>('regular');
  const [sfxOn, setSfxOn] = useState(false);

  const [panoramaFailed, setPanoramaFailed] = useState(false);
  const [infoBuilding, setInfoBuilding] = useState<CampusBuilding | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);

  // Interactive easter eggs
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [leafBursts, setLeafBursts] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [catMeow, setCatMeow] = useState(false);
  const [rainbowVisible, setRainbowVisible] = useState(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);

  const hotspotBuildings = buildings.filter((b) => Boolean(b.homeHotspot));

  const toggleWeather = (next: WeatherMode) => {
    if (weather === 'monsoon' && next === 'sunny') {
      setRainbowVisible(true);
      window.setTimeout(() => setRainbowVisible(false), 6500);
    }
    setWeather(next);
    soundEngine.playChime(next === 'monsoon' ? 390 : 587);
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
    const labels: Record<SeasonTheme, string> = {
      regular: 'Regular Season',
      earth_day: 'Earth Day Theme',
      diwali: 'Diwali Lantern Theme',
      monsoon_fest: 'Monsoon Fest Theme',
    };
    showToast(`Theme: ${labels[next]}`);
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

  const triggerLeafBurst = (x: number, y: number) => {
    const id = Date.now();
    setLeafBursts((prev) => [...prev.slice(-3), { id, x, y }]);
    soundEngine.playChime(740);
    window.setTimeout(() => setLeafBursts((prev) => prev.filter((l) => l.id !== id)), 1200);
  };

  const triggerCat = () => {
    setCatMeow(true);
    soundEngine.playMeow();
    window.setTimeout(() => setCatMeow(false), 1800);
  };

  useEffect(() => {
    if (tourIndex === null) return;
    const code = TOUR_STOPS[tourIndex];
    const target = buildings.find((b) => b.id === code);
    if (target) setInfoBuilding(target);
  }, [tourIndex, buildings]);

  const skyFilterClass =
    sky === 'night'
      ? 'brightness-[0.52] saturate-[0.82] hue-rotate-[8deg]'
      : sky === 'sunset'
        ? 'brightness-[0.9] sepia-[0.28] saturate-[1.35] hue-rotate-[-12deg]'
        : 'brightness-[1.02] saturate-[1.06]';

  const seasonOverlay =
    season === 'earth_day'
      ? 'bg-emerald-500/10'
      : season === 'diwali'
        ? 'bg-amber-500/15'
        : season === 'monsoon_fest'
          ? 'bg-sky-700/15'
          : 'bg-transparent';

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#10201a] select-none">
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
          sky === 'night' ? 'bg-[#0b1730]/40 opacity-100' : sky === 'sunset' ? 'bg-orange-900/20 opacity-100' : 'opacity-0'
        }`}
      />
      {/* Scrim strictly for crisp headline contrast */}
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#10201a]/55 via-transparent to-[#10201a]/65" />

      {/* Twinkling stars & glowing fireflies at night */}
      {sky === 'night' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          {Array.from({ length: 24 }).map((_, i) => (
            <div
              key={`star-${i}`}
              className="absolute w-1.5 h-1.5 bg-[#fef9c3] animate-ambient"
              style={{
                left: `${(i * 19 + 4) % 96}%`,
                top: `${(i * 11 + 3) % 28}%`,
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
        <div className="fixed top-16 inset-x-0 flex justify-around pointer-events-none px-8">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={`lantern-${i}`} className="flex flex-col items-center">
              <div className="w-0.5 h-5 bg-[#facc15]/80" />
              <div className="w-4 h-5 bg-[#f59e0b] border border-[#10201a] shadow-[0_0_12px_rgba(250,204,21,0.85)]" />
            </div>
          ))}
        </div>
      )}

      {/* Monsoon rain streaks */}
      {weather === 'monsoon' && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 40 }).map((_, i) => (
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
        <div className="fixed top-14 left-1/2 -translate-x-1/2 w-[560px] h-[220px] pointer-events-none z-10 opacity-75">
          <div className="w-full h-[560px] rounded-full border-[14px] border-t-rose-400/60 border-x-amber-300/60 border-b-transparent" />
        </div>
      )}

      {/* Clickable drifting clouds */}
      <div className="fixed inset-x-0 top-16 h-24 pointer-events-none overflow-hidden z-10">
        {[12, 54].map((topOffset, i) => (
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
              top: `${topOffset}px`,
              animation: `driftCloud ${36 + i * 14}s linear infinite`,
              animationDelay: `${i * -16}s`,
            }}
          >
            <svg width="72" height="28" viewBox="0 0 24 10" className="pixelated" shapeRendering="crispEdges">
              <rect x="4" y="4" width="16" height="5" fill="#fff" />
              <rect x="7" y="1" width="9" height="4" fill="#fff" />
              <rect x="1" y="6" width="22" height="3" fill="#e2e8f0" />
            </svg>
          </button>
        ))}
      </div>

      {/* Floating pixel sustainability tips drifting across the sky */}
      <div className="fixed inset-x-0 top-24 pointer-events-none overflow-hidden z-10 hidden sm:block">
        {FLOATING_ECO_TIPS.slice(0, 2).map((tip, i) => (
          <div
            key={tip}
            className="absolute whitespace-nowrap font-pixel-ui text-[10px] text-[#10201a] bg-[#fefce8]/92 px-2.5 py-1 border border-[#10201a] animate-ambient"
            style={{
              top: `${i * 34}px`,
              animation: `floatTip ${28 + i * 9}s linear infinite`,
              animationDelay: `${i * -14}s`,
            }}
          >
            {tip}
          </div>
        ))}
      </div>

      {/* Drifting clickable paper plane -> opens Eco Hub Daily Mission */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playChime(880);
          openEcoHub('daily');
        }}
        title="Paper plane — open Daily Eco Mission"
        aria-label="Open Daily Mission from paper plane"
        className="fixed left-0 top-28 z-20 cursor-pointer hover:scale-110 transition-transform animate-ambient"
        style={{ animation: 'paperPlaneFlight 24s linear infinite' }}
      >
        <svg width="36" height="22" viewBox="0 0 18 11" className="pixelated" shapeRendering="crispEdges">
          <polygon points="0,5 17,0 13,10 8,6" fill="#ffffff" stroke="#10201a" strokeWidth="1" />
          <line x1="8" y1="6" x2="17" y2="0" stroke="#1e3a8a" strokeWidth="1" />
        </svg>
      </button>

      {/* Ambient butterflies */}
      {[
        { x: 24, y: 58, delay: 0, color: '#facc15' },
        { x: 68, y: 44, delay: 1.2, color: '#7dd3fc' },
      ].map((bf, i) => (
        <div
          key={`bf-${i}`}
          className="fixed z-10 pointer-events-none animate-ambient"
          style={{
            left: `${bf.x}%`,
            top: `${bf.y}%`,
            animation: 'flutterWing 2.2s ease-in-out infinite',
            animationDelay: `${bf.delay}s`,
          }}
        >
          <svg width="16" height="12" viewBox="0 0 8 6" className="pixelated" shapeRendering="crispEdges">
            <rect x="0" y="1" width="3" height="3" fill={bf.color} />
            <rect x="5" y="1" width="3" height="3" fill={bf.color} />
            <rect x="3" y="1" width="2" height="4" fill="#10201a" />
          </svg>
        </div>
      ))}

      {/* Clickable Koi Pond splash zone */}
      <button
        type="button"
        onClick={triggerPondSplash}
        title="Click pond for splash ripples"
        aria-label="Splash pond ripples"
        className="fixed left-[12%] bottom-[8%] w-[16%] h-[18%] z-10 cursor-pointer rounded-full bg-transparent"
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

      {/* Clickable Tree Leaf Bursts */}
      {[
        { x: 29, y: 43, label: 'Courtyard neem tree' },
        { x: 83, y: 50, label: 'Garden palm tree' },
      ].map((t, i) => (
        <button
          key={`tree-${i}`}
          type="button"
          onClick={() => triggerLeafBurst(t.x, t.y)}
          title="Click tree for leaf burst"
          aria-label={t.label}
          className="fixed w-12 h-12 -translate-x-1/2 -translate-y-1/2 z-10 cursor-pointer bg-transparent"
          style={{ left: `${t.x}%`, top: `${t.y}%` }}
        />
      ))}
      {leafBursts.map((lb) => (
        <div
          key={lb.id}
          className="fixed z-20 pointer-events-none"
          style={{ left: `${lb.x}%`, top: `${lb.y}%` }}
        >
          {[
            { tx: '-28px', ty: '34px', c: '#4ade80' },
            { tx: '22px', ty: '42px', c: '#16a34a' },
            { tx: '0px', ty: '52px', c: '#facc15' },
            { tx: '-14px', ty: '24px', c: '#22c55e' },
          ].map((leaf, idx) => (
            <span
              key={idx}
              className="absolute w-2.5 h-2.5 border border-[#10201a]"
              style={{
                backgroundColor: leaf.c,
                ['--tx' as string]: leaf.tx,
                ['--ty' as string]: leaf.ty,
                animation: 'leafScatter 1.1s ease-out forwards',
              }}
            />
          ))}
        </div>
      ))}

      {/* Strolling pixel campus cat */}
      <button
        type="button"
        onClick={triggerCat}
        aria-label="Pet campus pixel cat"
        title="Campus cat"
        className="fixed left-[36%] bottom-[12%] z-20 cursor-pointer animate-ambient"
        style={{ animation: 'catStroll 16s linear infinite' }}
      >
        {catMeow && (
          <div className="font-pixel-ui text-[10px] bg-white text-[#10201a] px-2 py-0.5 border border-[#10201a] -mt-6 mb-1 whitespace-nowrap">
            Meow! ♥
          </div>
        )}
        <svg width="32" height="24" viewBox="0 0 16 12" className="pixelated" shapeRendering="crispEdges">
          <rect x="2" y="5" width="9" height="4" fill="#d97706" />
          <rect x="10" y="2" width="4" height="4" fill="#d97706" />
          <rect x="10" y="1" width="1" height="1" fill="#d97706" />
          <rect x="13" y="1" width="1" height="1" fill="#d97706" />
          <rect x="12" y="3" width="1" height="1" fill="#10201a" />
          <rect x="3" y="9" width="2" height="2" fill="#92400e" />
          <rect x="8" y="9" width="2" height="2" fill="#92400e" />
          <rect x="0" y="4" width="2" height="2" fill="#d97706" />
        </svg>
      </button>

      {/* 5 Hidden Scavenger Hunt Eco Orbs */}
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
            title="Hidden Eco Orb"
            className="fixed z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer p-1 group"
            style={{ left: `${orb.x}%`, top: `${orb.y}%`, animation: 'orbPulse 2.4s ease-in-out infinite' }}
          >
            <span className="block w-4 h-4 rounded-full bg-[#facc15] border-2 border-[#1b4d3a] shadow-[0_0_12px_rgba(250,204,21,0.9)] group-hover:scale-125 transition-transform" />
          </button>
        );
      })}

      {/* Clickable wooden Eco Notice Board */}
      <button
        type="button"
        onClick={() => {
          setNoticeOpen(true);
          soundEngine.playChime(520);
        }}
        style={{ left: '53%', top: '63%' }}
        className="fixed z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer group"
        aria-label="Open Eco Notice Board"
      >
        <svg width="44" height="44" viewBox="0 0 22 22" className="pixelated drop-shadow-md group-hover:scale-110 transition-transform" shapeRendering="crispEdges">
          <rect x="3" y="3" width="16" height="12" fill="#7c4a1d" stroke="#10201a" strokeWidth="1" />
          <rect x="5" y="5" width="12" height="8" fill="#fef3c7" />
          <rect x="6" y="6" width="5" height="3" fill="#4ade80" />
          <rect x="12" y="7" width="4" height="4" fill="#93c5fd" />
          <rect x="6" y="10" width="8" height="2" fill="#fca5a5" />
          <rect x="9" y="15" width="4" height="6" fill="#5c381f" />
        </svg>
        <span className="block font-pixel-ui text-[9px] bg-[#10201a] text-[#facc15] px-1.5 py-0.5 mt-0.5 border border-[#facc15] whitespace-nowrap">
          Notice
        </span>
      </button>

      {/* Clickable Campus Building Hotspots (INFO-ONLY cards) */}
      {hotspotBuildings.map((b) => {
        if (!b.homeHotspot) return null;
        const isTourSpot = tourIndex !== null && TOUR_STOPS[tourIndex] === b.id;
        return (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              setInfoBuilding(b);
              soundEngine.playChime(600);
            }}
            style={{ left: `${b.homeHotspot.x}%`, top: `${b.homeHotspot.y}%` }}
            className={`fixed z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform hover:scale-110 ${
              isTourSpot ? 'scale-125 ring-4 ring-[#facc15]' : ''
            }`}
            aria-label={`View overview for ${b.name}`}
          >
            <span className="font-pixel-ui text-[10px] px-2 py-1 bg-[#10201a]/92 text-white border-2 border-[#facc15] shadow-md whitespace-nowrap">
              {b.shortName}
            </span>
          </button>
        );
      })}

      {/* TOP BAR — Clean single-row navigation */}
      <header className="relative z-30 flex items-center justify-between gap-4 px-5 sm:px-8 py-4">
        <span className="font-pixel-title text-sm sm:text-base text-[#facc15] drop-shadow-[0_2px_0_#10201a] whitespace-nowrap shrink-0">
          EARTHLYTICS
        </span>

        <nav className="hidden md:flex items-center gap-6 text-xs font-pixel-ui text-white drop-shadow-[0_1px_0_#10201a]">
          <button
            type="button"
            onClick={() => setActivePage('explore')}
            className="hover:text-[#facc15] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Explore Campus
          </button>
          <button
            type="button"
            onClick={() => openEcoHub('daily')}
            className="hover:text-[#facc15] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Eco Hub
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('overview')}
            className="hover:text-[#facc15] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analytics
          </button>
          <button
            type="button"
            onClick={() => navigateToModule('guidebook')}
            className="hover:text-[#facc15] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Guidebook
          </button>
        </nav>

        <button
          type="button"
          onClick={() => setAccessModalOpen(true)}
          className="inline-flex items-center gap-2 font-pixel-ui text-[11px] px-3.5 py-2 bg-[#facc15] text-[#10201a] border-2 border-[#10201a] pixel-box pixel-btn whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5" />
          {user ? roleMode.toUpperCase() : 'Access Portal'}
        </button>
      </header>

      {/* Center Hero Title & Primary Actions */}
      <main className="relative z-20 flex flex-col items-center justify-center text-center px-6 pt-12 sm:pt-16 pointer-events-none">
        <div className="pointer-events-auto max-w-2xl">
          <p className="font-pixel-ui text-[11px] sm:text-xs text-[#fef08a] drop-shadow-[0_2px_0_#10201a] mb-3">
            Acharya Bangalore B-School · Bengaluru
          </p>
          <h1 className="font-pixel-title text-2xl sm:text-4xl text-white leading-snug drop-shadow-[0_4px_0_#10201a] text-balance">
            ABBS Campus Sustainability
          </h1>
          <p className="text-sm sm:text-base text-white/95 font-medium drop-shadow-[0_2px_4px_rgba(16,32,26,0.9)] mt-4 max-w-xl mx-auto">
            Walk the sunlit 16-bit campus, inspect live energy, water, and waste indicators, and explore conservation upgrades powered by EcoMind AI.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playChime(659);
                setActivePage('explore');
              }}
              className="font-pixel-ui text-xs sm:text-sm px-5 py-3 bg-[#1b4d3a] text-[#facc15] border-2 border-[#10201a] pixel-box pixel-btn whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enter Explore Campus
            </button>
            <button
              type="button"
              onClick={() => openEcoHub('daily')}
              className="font-pixel-ui text-xs sm:text-sm px-4 py-3 bg-white text-[#10201a] border-2 border-[#10201a] pixel-box pixel-btn whitespace-nowrap shrink-0 cursor-pointer"
            >
              Eco Hub
            </button>
            <button
              type="button"
              onClick={() => navigateToModule('guidebook')}
              className="inline-flex items-center gap-1.5 font-pixel-ui text-xs px-4 py-3 bg-[#1e3a8a] text-white border-2 border-[#10201a] pixel-box pixel-btn whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Guidebook
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Atmospheric Toolbar + Decorative Compass Rose */}
      <div className="fixed bottom-4 inset-x-4 z-30 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        {/* Single-line pixel atmospheric chips */}
        <div className="pointer-events-auto flex items-center gap-1.5 bg-[#10201a]/90 p-1.5 border-2 border-[#facc15] overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSky('day')}
            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              sky === 'day' ? 'bg-[#facc15] text-[#10201a]' : 'text-white hover:bg-white/10'
            }`}
          >
            <Sun className="w-3 h-3" /> Day
          </button>
          <button
            type="button"
            onClick={() => setSky('sunset')}
            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              sky === 'sunset' ? 'bg-[#facc15] text-[#10201a]' : 'text-white hover:bg-white/10'
            }`}
          >
            <Sunset className="w-3 h-3" /> Sunset
          </button>
          <button
            type="button"
            onClick={() => setSky('night')}
            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              sky === 'night' ? 'bg-[#facc15] text-[#10201a]' : 'text-white hover:bg-white/10'
            }`}
          >
            <Moon className="w-3 h-3" /> Night
          </button>

          <span className="w-px h-4 bg-white/25 mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={() => toggleWeather('sunny')}
            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              weather === 'sunny' ? 'bg-[#86efac] text-[#10201a]' : 'text-white hover:bg-white/10'
            }`}
          >
            Sunny
          </button>
          <button
            type="button"
            onClick={() => toggleWeather('breezy')}
            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              weather === 'breezy' ? 'bg-[#86efac] text-[#10201a]' : 'text-white hover:bg-white/10'
            }`}
          >
            <Wind className="w-3 h-3" /> Breezy
          </button>
          <button
            type="button"
            onClick={() => toggleWeather('monsoon')}
            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              weather === 'monsoon' ? 'bg-[#7dd3fc] text-[#10201a]' : 'text-white hover:bg-white/10'
            }`}
          >
            <CloudRain className="w-3 h-3" /> Monsoon
          </button>

          <span className="w-px h-4 bg-white/25 mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={cycleSeason}
            className="inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 text-[#fef08a] hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            {season === 'regular'
              ? 'Season'
              : season === 'earth_day'
                ? 'Earth Day'
                : season === 'diwali'
                  ? 'Diwali'
                  : 'Monsoon Fest'}
          </button>
          <button
            type="button"
            onClick={toggleSfx}
            aria-label={sfxOn ? 'Mute sound effects' : 'Enable sound effects'}
            className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              sfxOn ? 'bg-[#1b4d3a] text-[#facc15]' : 'text-white hover:bg-white/10'
            }`}
          >
            {sfxOn ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            SFX
          </button>
          <button
            type="button"
            onClick={() => setTourIndex(tourIndex === null ? 0 : null)}
            className="inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2.5 py-1.5 bg-[#1e3a8a] text-white hover:brightness-110 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MapPin className="w-3 h-3" />
            {tourIndex === null ? 'Guided Tour' : 'Stop Tour'}
          </button>
        </div>

        {/* Scavenger Hunt tracker + Pixel Compass Rose / Legend button */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="font-pixel-ui text-[10px] px-2.5 py-2 bg-[#10201a]/90 text-[#facc15] border-2 border-[#facc15] whitespace-nowrap">
            Orbs {ecoProgress.orbsFound.length}/5
          </div>
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] px-2.5 py-2 bg-white text-[#10201a] border-2 border-[#10201a] cursor-pointer hover:bg-[#fefce8]"
            aria-label="Open campus legend and compass"
          >
            <Compass className="w-3.5 h-3.5 text-[#1e3a8a]" />
            Legend
          </button>
        </div>
      </div>

      {/* INFO-ONLY Building Overview Card (no raw audit data or edit controls on Home Screen!) */}
      {infoBuilding && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#10201a]/65 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white border-4 border-[#10201a] pixel-box overflow-hidden">
            <div className="relative h-44 bg-[#10201a]">
              <BuildingPortrait building={infoBuilding} className="w-full h-full" />
              <button
                type="button"
                onClick={() => {
                  setInfoBuilding(null);
                  setTourIndex(null);
                }}
                className="absolute top-3 right-3 p-1.5 bg-[#10201a]/85 text-white hover:bg-[#10201a] cursor-pointer"
                aria-label="Close building overview"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2 left-3 font-pixel-ui text-[10px] px-2 py-1 bg-[#10201a]/90 text-[#facc15] border border-[#facc15]">
                {infoBuilding.code} · Overview
              </div>
            </div>
            <div className="p-5">
              <div className="flex items-start gap-3">
                <EcoMascotSVG size={40} className="shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-[#10201a]">{infoBuilding.name}</h2>
                  <p className="text-xs text-[#52635b] mt-1 leading-relaxed">{infoBuilding.description}</p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#d9e2dc]">
                <div className="text-xs font-semibold text-[#10201a] mb-1.5">Key Spaces</div>
                <div className="text-xs text-[#52635b] leading-relaxed">
                  {infoBuilding.interiorRooms.slice(0, 4).join(' · ')}
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between gap-2">
                {tourIndex !== null ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTourIndex((tourIndex - 1 + TOUR_STOPS.length) % TOUR_STOPS.length)}
                      className="font-pixel-ui text-[10px] px-3 py-2 bg-[#f6f8f5] border border-[#10201a] cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setTourIndex((tourIndex + 1) % TOUR_STOPS.length)}
                      className="font-pixel-ui text-[10px] px-3 py-2 bg-[#facc15] border border-[#10201a] cursor-pointer"
                    >
                      Next Stop
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-[#52635b]">Explore Campus for full metrics</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setInfoBuilding(null);
                    setTourIndex(null);
                    setActivePage('explore');
                  }}
                  className="font-pixel-ui text-[10px] px-3 py-2 bg-[#1b4d3a] text-[#facc15] border-2 border-[#10201a] cursor-pointer"
                >
                  Open in Campus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Wooden Eco Notice Board Popup */}
      {noticeOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#10201a]/65 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[#fefce8] border-4 border-[#7c4a1d] pixel-box p-5">
            <div className="flex items-center justify-between border-b-2 border-[#7c4a1d]/30 pb-2 mb-3">
              <h2 className="font-pixel-ui text-xs text-[#7c4a1d]">ABBS Eco Notice Board</h2>
              <button type="button" onClick={() => setNoticeOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-[#10201a]" />
              </button>
            </div>
            <ul className="space-y-2.5 text-xs text-[#10201a] leading-relaxed">
              <li>• Find all 5 glowing golden Eco Orbs hidden around the Home diorama!</li>
              <li>• Click the drifting paper plane anytime to jump into today&apos;s Daily Mission.</li>
              <li>• Try toggling Monsoon → Sunny to reveal the post-monsoon rainbow over campus.</li>
              <li>• Inside Explore Campus, visit the 3 concept lawn kiosks and ask EcoMind AI questions.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Legend & Compass Popup */}
      {legendOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#10201a]/65 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm bg-white border-4 border-[#10201a] pixel-box p-5">
            <div className="flex items-center justify-between border-b border-[#d9e2dc] pb-2 mb-3">
              <h2 className="font-pixel-ui text-xs text-[#10201a]">Home Diorama Legend</h2>
              <button type="button" onClick={() => setLegendOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-[#52635b]">
              <div><strong className="text-[#10201a]">Building Labels:</strong> Click for info-only campus previews</div>
              <div><strong className="text-[#10201a]">Golden Eco Orbs:</strong> 5 hidden scavenger collectibles</div>
              <div><strong className="text-[#10201a]">Paper Plane:</strong> Opens Daily Sustainability Mission</div>
              <div><strong className="text-[#10201a]">Koi Pond &amp; Trees:</strong> Click for splash ripples &amp; leaves</div>
              <div><strong className="text-[#10201a]">Strolling Cat:</strong> Say hi to the campus mascot!</div>
              <div><strong className="text-[#10201a]">Compass:</strong> North faces BMR Auditorium &amp; Library</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
