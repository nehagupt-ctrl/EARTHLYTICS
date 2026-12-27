import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Award, CheckCircle2, Download, Printer, QrCode, ShieldAlert } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeBuildingGreenGrade } from '../../lib/campusExperience';
import { buildQrDeepLinkUrl } from '../../lib/campusUpgrades';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const probe = current ? `${current} ${w}` : w;
    if (ctx.measureText(probe).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = probe;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function GreenGradePostersPanel() {
  const {
    buildings,
    logs,
    anomalies,
    spotIssues,
    settings,
    showToast,
    t,
  } = useEarthlytics();

  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const grades = useMemo(
    () =>
      nonConcept.map((b) =>
        computeBuildingGreenGrade({
          building: b,
          logs,
          anomalies,
          spotIssues,
        })
      ),
    [anomalies, logs, nonConcept, spotIssues]
  );

  const [selectedId, setSelectedId] = useState<string>(() => grades[0]?.buildingId || 'adm');
  const activeGrade = grades.find((g) => g.buildingId === selectedId) ?? grades[0];
  const [meterQrUrl, setMeterQrUrl] = useState('');
  const [spotQrUrl, setSpotQrUrl] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!activeGrade) return;
    let active = true;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const meterLink = buildQrDeepLinkUrl(origin, activeGrade.code, 'electricity');
    const spotLink = `${origin}/?spot=1&building=${encodeURIComponent(activeGrade.code)}`;

    void Promise.all([
      QRCode.toDataURL(meterLink, { width: 200, margin: 1, color: { dark: '#10201a', light: '#ffffff' } }),
      QRCode.toDataURL(spotLink, { width: 200, margin: 1, color: { dark: '#10201a', light: '#ffffff' } }),
    ])
      .then(([mUrl, sUrl]) => {
        if (active) {
          setMeterQrUrl(mUrl);
          setSpotQrUrl(sUrl);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeGrade]);

  if (!activeGrade) return null;

  const gradeColors =
    activeGrade.grade === 'A+' || activeGrade.grade === 'A'
      ? { badgeBg: '#1b4d3a', badgeText: '#facc15', border: '#1b4d3a' }
      : activeGrade.grade === 'B'
        ? { badgeBg: '#d99b26', badgeText: '#10201a', border: '#d99b26' }
        : { badgeBg: '#a63d32', badgeText: '#ffffff', border: '#a63d32' };

  const handleDownloadPoster = async () => {
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1240;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background card
      ctx.fillStyle = '#f6f8f5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Forest header band
      ctx.fillStyle = '#10201a';
      ctx.fillRect(0, 0, canvas.width, 190);
      ctx.fillStyle = '#e6ad3a';
      ctx.fillRect(0, 190, canvas.width, 8);

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 24px monospace';
      ctx.fillText('EARTHLYTICS · BUILDING GREEN GRADE POSTER', 56, 68);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(`${activeGrade.code} — ${activeGrade.name}`, 56, 130);

      ctx.fillStyle = '#b7c9be';
      ctx.font = '20px sans-serif';
      ctx.fillText(`${settings.campusName} · Academic Year ${settings.academicYear}`, 56, 166);

      // Giant grade box
      ctx.fillStyle = gradeColors.badgeBg;
      ctx.fillRect(56, 240, 240, 220);
      ctx.fillStyle = gradeColors.badgeText;
      ctx.font = 'bold 124px sans-serif';
      ctx.fillText(activeGrade.grade, 96, 375);
      ctx.font = 'bold 24px monospace';
      ctx.fillText(`${activeGrade.score} / 100`, 102, 430);

      // Right summary box
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(326, 240, 518, 220);
      ctx.strokeStyle = '#d9e2dc';
      ctx.lineWidth = 3;
      ctx.strokeRect(326, 240, 518, 220);

      ctx.fillStyle = '#10201a';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`Clean Streak: ${activeGrade.streakDays} Days`, 358, 298);
      ctx.fillStyle = '#52635b';
      ctx.font = '22px sans-serif';
      ctx.fillText(`Status: ${activeGrade.statusNote}`, 358, 342);
      ctx.fillText(`Monthly Electricity: ${activeGrade.electricityKwh.toLocaleString()} kWh`, 358, 388);
      ctx.fillText(`Water: ${activeGrade.waterKl.toLocaleString()} kL  ·  Waste: ${activeGrade.wasteKg.toLocaleString()} kg`, 358, 430);

      // Top Conservation Tip
      ctx.fillStyle = '#eef6f1';
      ctx.fillRect(56, 500, 788, 170);
      ctx.strokeStyle = '#b9d7c5';
      ctx.strokeRect(56, 500, 788, 170);
      ctx.fillStyle = '#1b4d3a';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('TOP CONSERVATION ACTION FOR THIS BLOCK', 86, 546);
      ctx.fillStyle = '#10201a';
      ctx.font = '24px sans-serif';
      const tipLines = wrapLines(ctx, activeGrade.topTip, 720);
      tipLines.slice(0, 3).forEach((ln, idx) => {
        ctx.fillText(ln, 86, 588 + idx * 34);
      });

      // QR boxes
      const [mImg, sImg] = await Promise.all([
        meterQrUrl ? loadImage(meterQrUrl) : Promise.resolve(null),
        spotQrUrl ? loadImage(spotQrUrl) : Promise.resolve(null),
      ]);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(56, 710, 376, 420);
      ctx.strokeStyle = '#d9e2dc';
      ctx.strokeRect(56, 710, 376, 420);
      ctx.fillStyle = '#10201a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('1. Log Meter Reading', 110, 760);
      if (mImg) ctx.drawImage(mImg, 114, 790, 260, 260);
      ctx.fillStyle = '#52635b';
      ctx.font = '18px sans-serif';
      ctx.fillText('Scan to submit kWh / kL / kg', 112, 1090);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(468, 710, 376, 420);
      ctx.strokeStyle = '#d9e2dc';
      ctx.strokeRect(468, 710, 376, 420);
      ctx.fillStyle = '#10201a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('2. Spot a Leak / AC', 528, 760);
      if (sImg) ctx.drawImage(sImg, 526, 790, 260, 260);
      ctx.fillStyle = '#52635b';
      ctx.font = '18px sans-serif';
      ctx.fillText('Scan to report wasted power/water', 498, 1090);

      ctx.fillStyle = '#52635b';
      ctx.font = '18px sans-serif';
      ctx.fillText('Earthlytics · ABBS Bengaluru Green Audit Scorecard', 56, 1192);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `ABBS-${activeGrade.code}-Green-Grade-Poster.png`;
      link.href = url;
      link.click();
      showToast(`Downloaded ${activeGrade.code} Door Poster PNG`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">{t('posters.title')}</h1>
          <p className="text-sm text-[#52635b] mt-0.5">{t('posters.subtitle')}</p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPoster()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] hover:bg-[#143b2c] text-[#facc15] rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Rendering PNG...' : t('posters.downloadPng')}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] hover:border-[#1b4d3a] text-[#10201a] rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t('posters.print')}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[340px_1fr] gap-6 items-start">
        {/* Building Scorecard Selector */}
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4 space-y-2 print:hidden">
          <div className="text-xs font-bold text-[#52635b] px-1 mb-2">Select Campus Building</div>
          {grades.map((g) => {
            const active = g.buildingId === activeGrade.buildingId;
            return (
              <button
                key={g.buildingId}
                type="button"
                onClick={() => setSelectedId(g.buildingId)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#10201a] text-white border-[#10201a]'
                    : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span className={active ? 'text-[#facc15]' : 'text-[#1b4d3a]'}>{g.code}</span>
                    <span className="truncate">{g.shortName}</span>
                  </div>
                  <div className={`text-[11px] font-mono-tabular ${active ? 'text-[#b7c9be]' : 'text-[#52635b]'}`}>
                    {g.score}/100 · {g.streakDays}d streak
                  </div>
                </div>
                <span
                  className={`font-pixel-title text-sm px-2.5 py-1 rounded border ${
                    g.grade === 'A+' || g.grade === 'A'
                      ? 'bg-[#dcfce7] text-[#14532d] border-[#86efac]'
                      : g.grade === 'B'
                        ? 'bg-[#fef9c3] text-[#854d0e] border-[#fde047]'
                        : 'bg-[#fee2e2] text-[#7f1d1d] border-[#fca5a5]'
                  }`}
                >
                  {g.grade}
                </span>
              </button>
            );
          })}
        </div>

        {/* Printable Door Poster Preview */}
        <article className="bg-white border-4 border-[#10201a] rounded-2xl overflow-hidden shadow-lg max-w-2xl">
          <div className="bg-[#10201a] text-white px-6 py-5 border-b-4 border-[#e6ad3a]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-pixel-ui text-[10px] text-[#facc15] tracking-wider">
                ABBS BENGALURU · OFFICIAL GREEN GRADE CARD
              </span>
              <span className="text-xs text-[#b7c9be] font-mono-tabular">{settings.academicYear}</span>
            </div>
            <h2 className="text-2xl font-bold mt-1">
              {activeGrade.code} — {activeGrade.name}
            </h2>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid sm:grid-cols-[150px_1fr] gap-5 items-center">
              <div
                style={{ backgroundColor: gradeColors.badgeBg, color: gradeColors.badgeText }}
                className="rounded-2xl p-5 text-center border-2 border-[#10201a]"
              >
                <div className="text-[10px] font-pixel-ui opacity-85">GREEN GRADE</div>
                <div className="font-pixel-title text-5xl my-2">{activeGrade.grade}</div>
                <div className="font-mono-tabular text-xs font-bold">{activeGrade.score} / 100</div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
                  {activeGrade.openIssuesCount === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-[#1b4d3a]" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-[#a63d32]" />
                  )}
                  <span>
                    {activeGrade.streakDays > 0
                      ? `${activeGrade.streakDays}-day clean conservation streak`
                      : activeGrade.statusNote}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg p-2.5">
                    <div className="text-[10px] text-[#52635b]">Electricity</div>
                    <div className="font-mono-tabular text-sm font-bold text-[#10201a]">
                      {activeGrade.electricityKwh.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#52635b]">kWh/mo</div>
                  </div>
                  <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg p-2.5">
                    <div className="text-[10px] text-[#52635b]">Water</div>
                    <div className="font-mono-tabular text-sm font-bold text-[#145b68]">
                      {activeGrade.waterKl.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#52635b]">kL/mo</div>
                  </div>
                  <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg p-2.5">
                    <div className="text-[10px] text-[#52635b]">Waste</div>
                    <div className="font-mono-tabular text-sm font-bold text-[#1b4d3a]">
                      {activeGrade.wasteKg.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#52635b]">kg/mo</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#eef6f1] border border-[#b9d7c5] rounded-xl p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1b4d3a] mb-1">
                <Award className="w-4 h-4 text-[#d99b26]" />
                Top Conservation Tip for {activeGrade.shortName}
              </div>
              <p className="text-xs text-[#10201a] leading-relaxed">{activeGrade.topTip}</p>
            </div>

            {/* Dual Door-Poster QR Codes */}
            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl p-4 flex flex-col items-center text-center gap-2">
                <div className="text-xs font-bold text-[#10201a]">Scan to Log Meter</div>
                {meterQrUrl ? (
                  <img src={meterQrUrl} alt={`Meter log QR for ${activeGrade.code}`} className="w-32 h-32 rounded border border-[#d9e2dc]" />
                ) : (
                  <QrCode className="w-24 h-24 text-[#9db0a5]" />
                )}
                <div className="text-[11px] text-[#52635b]">kWh / Water / Waste audit check-in</div>
              </div>

              <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl p-4 flex flex-col items-center text-center gap-2">
                <div className="text-xs font-bold text-[#10201a]">Scan to Spot a Leak / AC</div>
                {spotQrUrl ? (
                  <img src={spotQrUrl} alt={`Quick spot QR for ${activeGrade.code}`} className="w-32 h-32 rounded border border-[#d9e2dc]" />
                ) : (
                  <QrCode className="w-24 h-24 text-[#9db0a5]" />
                )}
                <div className="text-[11px] text-[#52635b]">Report open AC, lights or tap leak in 2 taps</div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
