import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  ClipboardCheck,
  Download,
  Droplets,
  Gauge,
  Moon,
  Printer,
  QrCode,
  Recycle,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { buildQrDeepLinkUrl } from '../../lib/campusUpgrades';
import type { ResourceType } from '../../types/earthlytics';

type PosterThemeId =
  | 'energy'
  | 'water'
  | 'waste'
  | 'meter'
  | 'floor_audit'
  | 'waste_sorter'
  | 'zero_waste_events'
  | 'shutdown_sweep';
type SheetLayout = 'a4_single' | 'a5_pair' | 'sticker_quad';

interface PosterTheme {
  id: PosterThemeId;
  label: string;
  resource: ResourceType;
  accentHex: string;
  headerBg: string;
  kicker: string;
  headline: string;
  callout: string;
  steps: string[];
  icon: typeof Zap;
  customPath?: (buildingCode: string) => string;
}

const POSTER_THEMES: Record<PosterThemeId, PosterTheme> = {
  energy: {
    id: 'energy',
    label: 'AC & Energy Check',
    resource: 'electricity',
    accentHex: '#d99b26',
    headerBg: '#10201a',
    kicker: 'CAMPUS ENERGY ALERT',
    headline: 'Last one out? Power down & scan.',
    callout: 'Target 24°C AC setpoint · Switch off projectors, fans & lab monitors.',
    steps: [
      'Spot an empty room with ACs or lights left on?',
      'Scan the QR code below with any phone camera.',
      'Log the block reading or note in under 10 seconds.',
    ],
    icon: Zap,
  },
  water: {
    id: 'water',
    label: 'Water Leak & Tap Report',
    resource: 'water',
    accentHex: '#145b68',
    headerBg: '#0c3942',
    kicker: 'WATER CONSERVATION',
    headline: 'Spot a drip or overflow? Report it fast.',
    callout: 'Even 1 dripping tap wastes over 15 liters of Bengaluru water per day.',
    steps: [
      'Point your phone camera at this QR code.',
      'Snap a quick photo of the leak or tank float issue.',
      'Facilities team receives your reading with location proof.',
    ],
    icon: Droplets,
  },
  waste: {
    id: 'waste',
    label: '4-Stream Waste Guide',
    resource: 'waste',
    accentHex: '#1b4d3a',
    headerBg: '#10201a',
    kicker: 'CPCB 4-STREAM SEGREGATION',
    headline: 'Sort right before it leaves the block.',
    callout: 'Green: Wet / Organic · Blue: Dry Recyclables · Red: Sanitary · Black: E-Waste',
    steps: [
      'Keep food & wet waste separate for on-site composting.',
      'Drop batteries, cables & toner in e-waste collection bins.',
      'Scan to record daily block bin weight during eco walks.',
    ],
    icon: Recycle,
  },
  meter: {
    id: 'meter',
    label: 'Authorized Meter Plaque',
    resource: 'electricity',
    accentHex: '#facc15',
    headerBg: '#10201a',
    kicker: 'EARTHLYTICS METER STATION',
    headline: 'Scan to open Mobile Field-Audit Mode.',
    callout: 'Supports offline logging, rear-camera meter proof, and GPS geofence check.',
    steps: [
      'Scan QR to pre-select this building and utility meter.',
      'Enter the displayed reading and capture a clear photo.',
      'Tap Save — queued readings sync automatically when online.',
    ],
    icon: Gauge,
  },
  floor_audit: {
    id: 'floor_audit',
    label: 'Floor Audit Checklist',
    resource: 'electricity',
    accentHex: '#22c55e',
    headerBg: '#10201a',
    kicker: 'ROOM-BY-ROOM AUDIT',
    headline: 'Walk this floor. Tick every retrofit.',
    callout: 'Checks LED lights, BLDC fans, 24°C AC setpoint, tap aerators & standby strips.',
    steps: [
      'Scan to launch this block directly on its Floor Audit tab.',
      'Walk each room/lab and check off verified efficiency items.',
      'Progress rolls straight into this block’s live Green Grade.',
    ],
    icon: ClipboardCheck,
    customPath: (code) => `/?building=${encodeURIComponent(code)}&tab=audit`,
  },
  waste_sorter: {
    id: 'waste_sorter',
    label: 'Which Bin? AI Sorter',
    resource: 'waste',
    accentHex: '#4ade80',
    headerBg: '#123628',
    kicker: 'SNAP-TO-SORT BIN HELPER',
    headline: 'Not sure which bin? Snap it.',
    callout: 'Instant sorting across Wet Compost, Dry Recyclable, E-Waste & Hazardous.',
    steps: [
      'Scan to open the camera-based Which Bin? identifier.',
      'Snap a photo of your cup, wrapper, battery, or lab item.',
      'Follow the prep tip, drop it right, and earn EcoHub XP.',
    ],
    icon: Camera,
    customPath: () => '/?module=waste_sorter',
  },
  zero_waste_events: {
    id: 'zero_waste_events',
    label: 'Zero-Waste Events',
    resource: 'waste',
    accentHex: '#f59e0b',
    headerBg: '#10201a',
    kicker: 'FEST & EVENT TRACKER',
    headline: 'Keep this event plastic-free.',
    callout: 'Tracks steel cutlery %, bottles avoided, wet/dry diversion & DG/chiller surge.',
    steps: [
      'Scan to log fest, placement drive, or NAAC visit metrics.',
      'Record diverted compost/dry waste and avoided single-use plastic.',
      'Issue a downloadable Green Event Certificate after wrap-up.',
    ],
    icon: Sparkles,
    customPath: () => '/?module=zero_waste_events',
  },
  shutdown_sweep: {
    id: 'shutdown_sweep',
    label: '8 PM Shutdown Sweep',
    resource: 'electricity',
    accentHex: '#facc15',
    headerBg: '#0b1914',
    kicker: 'AFTER-HOURS NIGHT SWEEP',
    headline: '6:30 PM+ Sweep: Shut it down.',
    callout: 'Night guards & eco leads clear phantom loads from ACs, lab PCs & corridor plugs.',
    steps: [
      'Scan to open tonight’s live 8 PM Shutdown Sweep checklist.',
      'Verify lights, ACs, projectors & aux pumps are off in this block.',
      'Tap Sweep All to clear the block and sync with campus cloud.',
    ],
    icon: Moon,
    customPath: () => '/?module=shutdown_sweep',
  },
};

export function QrSignageStudioView() {
  const { buildings, settings, showToast } = useEarthlytics();
  const coreBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const [buildingId, setBuildingId] = useState<string>(() => coreBuildings[0]?.id || 'adm');
  const [themeId, setThemeId] = useState<PosterThemeId>('energy');
  const [layout, setLayout] = useState<SheetLayout>('a4_single');
  const [zoneLabel, setZoneLabel] = useState('Main Corridor · Floor 1');
  const [headlineOverride, setHeadlineOverride] = useState('');
  const [calloutOverride, setCalloutOverride] = useState('');
  const [contactLine, setContactLine] = useState('Facilities Helpdesk · Eco-Audit Club · ABBS Bengaluru');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const building = coreBuildings.find((b) => b.id === buildingId) || coreBuildings[0];
  const theme = POSTER_THEMES[themeId];
  const headline = headlineOverride.trim() || theme.headline;
  const callout = calloutOverride.trim() || theme.callout;

  const deepLinkUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://earthlytics.app';
    const code = building?.code || 'ADM';
    if (theme.customPath) {
      return `${origin}${theme.customPath(code)}`;
    }
    return buildQrDeepLinkUrl(origin, code, theme.resource);
  }, [building?.code, theme]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(deepLinkUrl, {
      width: 420,
      margin: 2,
      color: { dark: '#10201a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [deepLinkUrl]);

  const handleDownloadPng = () => {
    if (!qrDataUrl || !building) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Outer frame
    ctx.strokeStyle = theme.headerBg;
    ctx.lineWidth = 14;
    ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52);

    // Header band
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(26, 26, canvas.width - 52, 230);

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(`EARTHLYTICS · ${theme.kicker}`, 76, 102);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
    ctx.fillText(building.name.slice(0, 30), 76, 170);

    ctx.fillStyle = '#d9e2dc';
    ctx.font = '26px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${building.code} · ${zoneLabel}`, 76, 218);

    // Accent rule
    ctx.fillStyle = theme.accentHex;
    ctx.fillRect(76, 306, 160, 10);

    // Headline
    ctx.fillStyle = '#10201a';
    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
    const words = headline.split(' ');
    let line = '';
    let y = 385;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > 840) {
        ctx.fillText(line, 76, y);
        line = word;
        y += 66;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, 76, y);
      y += 60;
    }

    // Callout band
    ctx.fillStyle = '#f6f8f5';
    ctx.fillRect(76, y + 10, canvas.width - 152, 100);
    ctx.fillStyle = '#1b4d3a';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(callout.slice(0, 68), 104, y + 68);

    // QR Code Image
    const qrImg = new Image();
    qrImg.onload = () => {
      const qrSize = 400;
      const qrX = (canvas.width - qrSize) / 2;
      const qrY = 690;
      ctx.strokeStyle = '#d9e2dc';
      ctx.lineWidth = 4;
      ctx.strokeRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36);
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // Steps footer
      ctx.fillStyle = '#10201a';
      ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
      theme.steps.forEach((step, idx) => {
        ctx.fillText(`${idx + 1}. ${step}`, 96, 1170 + idx * 42);
      });

      ctx.fillStyle = '#52635b';
      ctx.font = '20px system-ui, -apple-system, sans-serif';
      ctx.fillText(contactLine.slice(0, 72), 96, 1326);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `earthlytics-signage-${building.code.toLowerCase()}-${theme.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Downloaded PNG poster for ${building.code}`);
    };
    qrImg.src = qrDataUrl;
  };

  const renderPosterCard = (compact = false) => {
    const Icon = theme.icon;
    return (
      <div
        className={`bg-white border-4 border-[#10201a] flex flex-col justify-between overflow-hidden ${
          compact ? 'rounded-xl p-0' : 'rounded-2xl p-0 max-w-md mx-auto shadow-lg'
        }`}
      >
        {/* Header Band */}
        <div
          className={`text-white ${compact ? 'px-4 py-3.5' : 'px-6 py-5'}`}
          style={{ backgroundColor: theme.headerBg }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`font-bold text-[#facc15] tracking-wider ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
              EARTHLYTICS · {theme.kicker}
            </span>
            <Icon className={compact ? 'w-4 h-4 text-[#facc15]' : 'w-5 h-5 text-[#facc15]'} />
          </div>
          <div className={`font-bold mt-1.5 leading-tight ${compact ? 'text-base' : 'text-xl'}`}>
            {building?.name || settings.campusName}
          </div>
          <div className={`text-[#d9e2dc] mt-0.5 ${compact ? 'text-[10px]' : 'text-xs'}`}>
            {building?.code} · {zoneLabel}
          </div>
        </div>

        {/* Body */}
        <div className={`flex-1 flex flex-col items-center text-center ${compact ? 'p-4 gap-2.5' : 'p-6 gap-4'}`}>
          <div
            className="h-1 w-14 rounded-full"
            style={{ backgroundColor: theme.accentHex }}
          />
          <h3 className={`font-extrabold text-[#10201a] leading-snug ${compact ? 'text-sm' : 'text-xl'}`}>
            {headline}
          </h3>
          <p className={`text-[#3b5146] bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg w-full ${compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3.5 py-2.5 text-xs'}`}>
            {callout}
          </p>

          {qrDataUrl && (
            <div className={`bg-white border-2 border-[#d9e2dc] rounded-xl ${compact ? 'p-2' : 'p-3'}`}>
              <img
                src={qrDataUrl}
                alt={`QR code for ${building?.code} ${theme.label}`}
                className={compact ? 'w-28 h-28' : 'w-44 h-44'}
              />
            </div>
          )}

          {!compact && (
            <ol className="text-left text-xs text-[#3b5146] space-y-1.5 w-full list-decimal pl-5">
              {theme.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}

          <div className={`w-full pt-2 border-t border-[#edf2ee] text-[#52635b] ${compact ? 'text-[9px]' : 'text-[11px]'}`}>
            {contactLine}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <QrCode className="w-3.5 h-3.5 text-[#1b4d3a]" />
            <span>Signage &amp; Field Reporting</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">
            Printable Campus QR Signage Studio
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Design and print branded A4 posters, A5 plaques, or meter-panel stickers linked straight to {building?.code || 'campus'} logging.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!qrDataUrl}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Download PNG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Controls Column */}
        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 print:hidden">
          <div>
            <label htmlFor="sign-building" className="block text-xs font-bold text-[#10201a] mb-1.5">
              Target Building
            </label>
            <select
              id="sign-building"
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            >
              {coreBuildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-xs font-bold text-[#10201a] mb-1.5">Poster Theme</div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.values(POSTER_THEMES) as PosterTheme[]).map((t) => {
                const Icon = t.icon;
                const active = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setThemeId(t.id);
                      setHeadlineOverride('');
                      setCalloutOverride('');
                    }}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-left text-xs font-semibold cursor-pointer ${
                      active
                        ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                        : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#10201a] mb-1.5">Print Sheet Layout</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'a4_single', label: '1× A4 Poster' },
                  { id: 'a5_pair', label: '2× A5 Plaques' },
                  { id: 'sticker_quad', label: '4× Stickers' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayout(opt.id)}
                  className={`px-2 py-2 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                    layout === opt.id
                      ? 'bg-[#10201a] text-white border-[#10201a]'
                      : 'bg-[#f6f8f5] text-[#52635b] border-[#d9e2dc]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="sign-zone" className="block text-xs font-bold text-[#10201a] mb-1">
              Room / Placement Zone
            </label>
            <input
              id="sign-zone"
              type="text"
              value={zoneLabel}
              onChange={(e) => setZoneLabel(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          <div>
            <label htmlFor="sign-headline" className="block text-xs font-bold text-[#10201a] mb-1">
              Headline (optional custom)
            </label>
            <input
              id="sign-headline"
              type="text"
              placeholder={theme.headline}
              value={headlineOverride}
              onChange={(e) => setHeadlineOverride(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          <div>
            <label htmlFor="sign-callout" className="block text-xs font-bold text-[#10201a] mb-1">
              Action Tip (optional custom)
            </label>
            <input
              id="sign-callout"
              type="text"
              placeholder={theme.callout}
              value={calloutOverride}
              onChange={(e) => setCalloutOverride(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          <div>
            <label htmlFor="sign-contact" className="block text-xs font-bold text-[#10201a] mb-1">
              Footer Helpdesk Line
            </label>
            <input
              id="sign-contact"
              type="text"
              value={contactLine}
              onChange={(e) => setContactLine(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          <div className="p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[11px] text-[#52635b] break-all font-mono-tabular">
            <strong className="text-[#10201a] font-sans block mb-0.5">QR Target Link:</strong>
            {deepLinkUrl}
          </div>
        </section>

        {/* Live Print Preview Column */}
        <section className="lg:col-span-7 bg-[#eef2ef] print:bg-white rounded-xl p-5 print:p-0 border border-[#d9e2dc] print:border-0">
          {layout === 'a4_single' && renderPosterCard(false)}

          {layout === 'a5_pair' && (
            <div className="grid sm:grid-cols-2 gap-4">
              {renderPosterCard(true)}
              {renderPosterCard(true)}
            </div>
          )}

          {layout === 'sticker_quad' && (
            <div className="grid sm:grid-cols-2 gap-3">
              {renderPosterCard(true)}
              {renderPosterCard(true)}
              {renderPosterCard(true)}
              {renderPosterCard(true)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
