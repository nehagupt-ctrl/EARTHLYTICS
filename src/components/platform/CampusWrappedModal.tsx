import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Sparkles } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { buildCampusWrappedSlides } from '../../lib/campusExperience';
import { EarthPopupFrame } from '../EarthPopupFrame';

function drawWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(/\s+/);
  let line = '';
  let currY = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, currY);
      line = w;
      currY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, currY);
}

interface CampusWrappedModalProps {
  open: boolean;
  onClose: () => void;
}

export function CampusWrappedModal({ open, onClose }: CampusWrappedModalProps) {
  const {
    buildings,
    logs,
    anomalies,
    spotIssues,
    interventions,
    auditAssumptions,
    departmentLeaderboard,
    scope3Mobility,
    ewasteManifests,
    settings,
    showToast,
    t,
  } = useEarthlytics();

  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  const slides = useMemo(
    () =>
      buildCampusWrappedSlides({
        buildings,
        logs,
        anomalies,
        spotIssues,
        interventions,
        assumptions: auditAssumptions,
        departmentLeaderboard,
        scope3Mobility,
        ewasteManifests,
      }),
    [
      anomalies,
      auditAssumptions,
      buildings,
      departmentLeaderboard,
      ewasteManifests,
      interventions,
      logs,
      scope3Mobility,
      spotIssues,
    ]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % slides.length);
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + slides.length) % slides.length);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, slides.length]);

  if (!open || slides.length === 0) return null;

  const slide = slides[index] ?? slides[0];

  const handleSaveCardImage = () => {
    setSaving(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Deep dark-forest editorial background
      ctx.fillStyle = '#0e2018';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Accent top bar & frame border
      ctx.fillStyle = slide.accentHex;
      ctx.fillRect(0, 0, canvas.width, 18);
      ctx.strokeStyle = slide.accentHex;
      ctx.lineWidth = 6;
      ctx.strokeRect(48, 56, 984, 1238);

      ctx.fillStyle = '#b7c9be';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(`EARTHLYTICS · ${settings.campusName.toUpperCase()}`, 96, 134);

      ctx.fillStyle = slide.accentHex;
      ctx.font = 'bold 30px monospace';
      ctx.fillText(slide.kicker, 96, 250);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 52px sans-serif';
      drawWrappedLines(ctx, slide.headline, 96, 340, 880, 68);

      ctx.fillStyle = slide.accentHex;
      ctx.font = 'bold 124px sans-serif';
      ctx.fillText(slide.bigStat, 96, 680);

      ctx.fillStyle = '#e2ece5';
      ctx.font = 'bold 32px sans-serif';
      drawWrappedLines(ctx, slide.subStat, 96, 760, 880, 44);

      ctx.fillStyle = '#183327';
      ctx.fillRect(96, 890, 888, 220);
      ctx.fillStyle = '#f7f4e8';
      ctx.font = '30px sans-serif';
      drawWrappedLines(ctx, slide.detail, 132, 960, 816, 44);

      ctx.fillStyle = '#9db0a5';
      ctx.font = '24px monospace';
      ctx.fillText(`WEEKLY CAMPUS WRAPPED · CARD ${index + 1}/${slides.length}`, 96, 1230);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `ABBS-Campus-Wrapped-${slide.id}.png`;
      link.href = url;
      link.click();
      showToast(`Saved ${slide.kicker.toLowerCase()} story image`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <EarthPopupFrame
      kicker="WEEKLY STORY RECAP"
      title={t('wrapped.title')}
      subtitle={t('wrapped.subtitle')}
      icon={<Sparkles className="w-5 h-5" />}
      onClose={onClose}
      closeLabel={t('common.close')}
      maxWidthClass="max-w-xl"
      bodyClassName="p-0 overflow-hidden"
    >
      <div className="bg-[#0e2018] text-[#f7f4e8] p-6 space-y-6">
        {/* Story Progress Bars */}
        <div className="grid grid-cols-4 gap-2">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`View story slide ${i + 1}`}
              className="h-2 rounded-full overflow-hidden bg-white/15 cursor-pointer"
            >
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: i <= index ? '100%' : '0%',
                  backgroundColor: slide.accentHex,
                }}
              />
            </button>
          ))}
        </div>

        {/* Active Story Card */}
        <div
          className="rounded-2xl p-6 border-2 bg-[#142a20] space-y-4 min-h-[290px] flex flex-col justify-between"
          style={{ borderColor: slide.accentHex }}
        >
          <div className="space-y-3">
            <div className="font-pixel-ui text-[10px] tracking-wider" style={{ color: slide.accentHex }}>
              {slide.kicker} · {index + 1}/{slides.length}
            </div>
            <h3 className="text-xl sm:text-2xl font-bold leading-snug text-white">{slide.headline}</h3>
          </div>

          <div className="py-2">
            <div className="font-mono-tabular text-4xl sm:text-5xl font-bold" style={{ color: slide.accentHex }}>
              {slide.bigStat}
            </div>
            <div className="text-sm font-medium text-[#d9e2dc] mt-1.5">{slide.subStat}</div>
          </div>

          <p className="text-xs sm:text-sm text-[#b7c9be] bg-[#0d1c15] border border-white/10 rounded-xl p-3.5 leading-relaxed">
            {slide.detail}
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#183327] hover:bg-[#224535] border border-white/15 text-xs font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % slides.length)}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] text-xs font-bold cursor-pointer"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveCardImage}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#10201a] hover:bg-[#f7f4e8] text-xs font-bold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {saving ? 'Saving...' : t('wrapped.saveImage')}
          </button>
        </div>
      </div>
    </EarthPopupFrame>
  );
}
