import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  Droplets,
  Leaf,
  Mail,
  MessageCircle,
  Printer,
  QrCode,
  Recycle,
  Share2,
  Sparkles,
  Trees,
  Zap,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { computeDepartmentRecap, type DepartmentRecapData } from '../lib/livingCampus';
import { soundEngine } from '../lib/sound';
import { EarthPopupFrame } from './EarthPopupFrame';
import { LivingTree } from './LivingTree';
import type { DepartmentCode } from '../types/earthlytics';

type RecapScope = DepartmentCode | 'ALL';
type RecapTab = 'card' | 'compare' | 'poster';

const DEPT_CODES: DepartmentCode[] = ['ENV', 'CSE', 'SCI', 'MEC', 'ADM', 'FAC'];
const SCOPE_OPTIONS: RecapScope[] = ['ALL', ...DEPT_CODES];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function SemesterRecapModal({
  open,
  onClose,
  initialScope = 'ENV',
}: {
  open: boolean;
  onClose: () => void;
  initialScope?: RecapScope;
}) {
  const {
    buildings,
    logs,
    anomalies,
    interventions,
    tasks,
    departmentLeaderboard,
    changeRecords,
    settings,
    showToast,
  } = useEarthlytics();
  const { t, i18n } = useTranslation();

  const [scope, setScope] = useState<RecapScope>(initialScope);
  const [tab, setTab] = useState<RecapTab>('card');
  const [exporting, setExporting] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const scorecardUrl = useMemo(() => {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://earthlytics.app';
    return `${base}?scorecard=1&dept=${scope}`;
  }, [scope]);

  useEffect(() => {
    if (open) {
      setScope(initialScope);
    }
  }, [open, initialScope]);

  useEffect(() => {
    if (!open || tab !== 'poster') return;
    let active = true;
    QRCode.toDataURL(scorecardUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: '#10201a',
        light: '#ffffff',
      },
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
  }, [open, tab, scorecardUrl]);

  const recapInput = useMemo(
    () => ({
      buildings,
      logs,
      anomalies,
      interventions,
      tasks,
      departments: departmentLeaderboard,
      changeRecords,
      settings,
    }),
    [
      buildings,
      logs,
      anomalies,
      interventions,
      tasks,
      departmentLeaderboard,
      changeRecords,
      settings,
    ]
  );

  const recap = useMemo(
    () => computeDepartmentRecap(scope, recapInput),
    [scope, recapInput]
  );

  const allDeptRecaps = useMemo<DepartmentRecapData[]>(() => {
    return DEPT_CODES.map((code) => computeDepartmentRecap(code, recapInput)).sort(
      (a, b) =>
        b.costSavedInrSemester - a.costSavedInrSemester ||
        b.livePoints - a.livePoints
    );
  }, [recapInput]);

  const maxSavings = useMemo(
    () => Math.max(1, ...allDeptRecaps.map((r) => r.costSavedInrSemester)),
    [allDeptRecaps]
  );

  if (!open) return null;

  const fontFamily =
    i18n.language === 'kn'
      ? '"Noto Sans Kannada", system-ui, sans-serif'
      : i18n.language === 'hi'
        ? '"Noto Sans Devanagari", system-ui, sans-serif'
        : 'system-ui, sans-serif';

  const shareText = [
    `Earthlytics ${t('recap.kicker', { year: settings.academicYear })} — ${recap.name}`,
    `${recap.badgeTitle}${recap.rank ? ` · #${recap.rank}/${recap.totalDepts}` : ''} · ${recap.verifiedBuildingsScore}%`,
    `${t('recap.costSaved')}: ₹${recap.costSavedInrSemester.toLocaleString()} | ${t('recap.co2Avoided')}: ${recap.co2AvoidedKgSemester.toLocaleString()} kg`,
    `${recap.kwhSavedSemester.toLocaleString()} kWh · ${recap.waterSavedKlSemester.toLocaleString()} kL · ${recap.wasteDivertedKgSemester.toLocaleString()} kg`,
    `${recap.topWins[0] || ''}`,
    `#Earthlytics #ABBSBengaluru`,
  ].join('\n');

  const renderCardBlob = async (): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 1200, 675);
    grad.addColorStop(0, '#0c1f18');
    grad.addColorStop(0.55, '#15382a');
    grad.addColorStop(1, '#0e2920');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 675);

    ctx.strokeStyle = 'rgba(134, 239, 172, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 1200; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 675);
      ctx.stroke();
    }
    for (let y = 0; y < 675; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1200, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#e6ad3a';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, 1152, 627);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(38, 38, 1124, 599);

    ctx.fillStyle = '#facc15';
    [
      [44, 44],
      [1144, 44],
      [44, 619],
      [1144, 619],
    ].forEach(([rx, ry]) => ctx.fillRect(rx, ry, 12, 12));

    ctx.fillStyle = '#facc15';
    ctx.font = `bold 18px ${fontFamily}`;
    ctx.fillText(`EARTHLYTICS  ·  ${t('recap.kicker', { year: settings.academicYear })}`, 72, 92);

    const badgeLabel = recap.rank
      ? t('recap.rankBadge', {
          rank: recap.rank,
          total: recap.totalDepts,
          badge: recap.badgeTitle.toUpperCase(),
        })
      : recap.badgeTitle.toUpperCase();
    ctx.font = `bold 15px ${fontFamily}`;
    const pillW = Math.min(440, ctx.measureText(badgeLabel).width + 38);
    drawRoundedRect(ctx, 1128 - pillW, 66, pillW, 38, 10);
    ctx.fillStyle = 'rgba(230, 173, 58, 0.2)';
    ctx.fill();
    ctx.strokeStyle = '#e6ad3a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.fillText(badgeLabel, 1128 - pillW + 19, 91);

    ctx.fillStyle = '#f8f6ee';
    ctx.font = `bold 44px ${fontFamily}`;
    ctx.fillText(recap.name.slice(0, 34), 72, 158);
    ctx.fillStyle = '#b4d0c1';
    ctx.font = `20px ${fontFamily}`;
    ctx.fillText(
      `${settings.campusName}  ·  ${t('recap.members', { count: recap.membersCount })}  ·  ${recap.verifiedBuildingsScore}% ${t(`treeStates.${recap.treeState}`)}`,
      72,
      194
    );

    drawRoundedRect(ctx, 72, 224, 512, 142, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 173, 58, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = `bold 16px ${fontFamily}`;
    ctx.fillText(t('recap.costSaved').toUpperCase(), 100, 260);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 54px ui-monospace, monospace';
    ctx.fillText(`₹${recap.costSavedInrSemester.toLocaleString()}`, 100, 326);
    ctx.fillStyle = '#d1fae5';
    ctx.font = `15px ${fontFamily}`;
    ctx.fillText(
      t('recap.projectsMeta', {
        projects: recap.interventionsCount,
        done: recap.tasksCompleted,
        total: recap.tasksTotal,
      }),
      100,
      352
    );

    drawRoundedRect(ctx, 616, 224, 512, 142, 16);
    ctx.fillStyle = 'rgba(74, 222, 128, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#86efac';
    ctx.font = `bold 16px ${fontFamily}`;
    ctx.fillText(t('recap.co2Avoided').toUpperCase(), 644, 260);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 54px ui-monospace, monospace';
    ctx.fillText(`${recap.co2AvoidedKgSemester.toLocaleString()} kg`, 644, 326);
    ctx.fillStyle = '#d1fae5';
    ctx.font = `15px ${fontFamily}`;
    ctx.fillText(t('recap.treesEq', { count: recap.treesEquivalent }), 644, 352);

    const cards = [
      {
        label: t('recap.powerSaved').toUpperCase(),
        val: `${recap.kwhSavedSemester.toLocaleString()} kWh`,
        accent: '#facc15',
      },
      {
        label: t('recap.waterSaved').toUpperCase(),
        val: `${recap.waterSavedKlSemester.toLocaleString()} kL`,
        accent: '#38bdf8',
      },
      {
        label: t('recap.wasteDiverted').toUpperCase(),
        val: `${recap.wasteDivertedKgSemester.toLocaleString()} kg`,
        accent: '#4ade80',
      },
    ];
    cards.forEach((c, idx) => {
      const cx = 72 + idx * 364;
      drawRoundedRect(ctx, cx, 392, 328, 100, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = c.accent;
      ctx.font = `bold 14px ${fontFamily}`;
      ctx.fillText(c.label, cx + 22, 424);
      ctx.fillStyle = '#f8f6ee';
      ctx.font = 'bold 34px ui-monospace, monospace';
      ctx.fillText(c.val, cx + 22, 468);
    });

    drawRoundedRect(ctx, 72, 514, 1056, 86, 12);
    ctx.fillStyle = 'rgba(12, 31, 24, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 173, 58, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = `bold 14px ${fontFamily}`;
    ctx.fillText(t('recap.topWins').toUpperCase(), 96, 542);
    ctx.fillStyle = '#eef5f0';
    ctx.font = `19px ${fontFamily}`;
    const winLines = wrapCanvasText(ctx, recap.topWins[0] || '', 1000).slice(0, 2);
    winLines.forEach((line, i) => ctx.fillText(line, 96, 570 + i * 24));

    ctx.fillStyle = '#9eb7aa';
    ctx.font = `14px ${fontFamily}`;
    ctx.fillText(t('recap.footerNote'), 72, 628);

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  };

  const renderCompareBlob = async (): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 1200, 720);
    grad.addColorStop(0, '#0c1f18');
    grad.addColorStop(0.6, '#143528');
    grad.addColorStop(1, '#0b1c15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 720);

    ctx.strokeStyle = '#e6ad3a';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, 1152, 672);

    ctx.fillStyle = '#facc15';
    ctx.font = `bold 18px ${fontFamily}`;
    ctx.fillText(`EARTHLYTICS  ·  ${t('recap.kicker', { year: settings.academicYear })}`, 68, 84);

    ctx.fillStyle = '#f8f6ee';
    ctx.font = `bold 38px ${fontFamily}`;
    ctx.fillText(t('recap.compareTitle'), 68, 136);
    ctx.fillStyle = '#b4d0c1';
    ctx.font = `18px ${fontFamily}`;
    ctx.fillText(`${settings.campusName}  ·  ${t('recap.compareSub')}`, 68, 168);

    // Table headers
    ctx.fillStyle = '#fde68a';
    ctx.font = `bold 15px ${fontFamily}`;
    ctx.fillText('#', 72, 224);
    ctx.fillText(t('recap.cols.dept').toUpperCase(), 112, 224);
    ctx.fillText(t('recap.cols.savings').toUpperCase(), 480, 224);
    ctx.fillText(t('recap.cols.co2').toUpperCase(), 740, 224);
    ctx.fillText(t('recap.cols.resources').toUpperCase(), 870, 224);
    ctx.fillText(t('recap.cols.health').toUpperCase(), 1045, 224);

    ctx.strokeStyle = 'rgba(230, 173, 58, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(68, 236);
    ctx.lineTo(1132, 236);
    ctx.stroke();

    allDeptRecaps.forEach((row, idx) => {
      const y = 264 + idx * 66;
      drawRoundedRect(ctx, 68, y - 16, 1064, 54, 10);
      ctx.fillStyle = idx === 0 ? 'rgba(250, 204, 21, 0.14)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fill();

      ctx.fillStyle = idx === 0 ? '#facc15' : '#9eb7aa';
      ctx.font = 'bold 20px ui-monospace, monospace';
      ctx.fillText(`#${idx + 1}`, 82, y + 18);

      ctx.fillStyle = '#f8f6ee';
      ctx.font = `bold 19px ${fontFamily}`;
      ctx.fillText(`${row.scope} · ${row.name.slice(0, 24)}`, 122, y + 16);

      // Bar for savings
      const barW = Math.max(8, Math.round((row.costSavedInrSemester / maxSavings) * 180));
      drawRoundedRect(ctx, 480, y + 12, 180, 10, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      drawRoundedRect(ctx, 480, y + 12, barW, 10, 5);
      ctx.fillStyle = idx === 0 ? '#facc15' : '#4ade80';
      ctx.fill();

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 18px ui-monospace, monospace';
      ctx.fillText(`₹${row.costSavedInrSemester.toLocaleString()}`, 480, y + 4);

      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 17px ui-monospace, monospace';
      ctx.fillText(`${row.co2AvoidedKgSemester.toLocaleString()} kg`, 740, y + 17);

      ctx.fillStyle = '#dbe7df';
      ctx.font = '14px ui-monospace, monospace';
      ctx.fillText(
        `${row.kwhSavedSemester} / ${row.waterSavedKlSemester} / ${row.wasteDivertedKgSemester}`,
        870,
        y + 17
      );

      const dotColor =
        row.treeState === 'blooming'
          ? '#4ade80'
          : row.treeState === 'healthy'
            ? '#a3e635'
            : row.treeState === 'stressed'
              ? '#fbbf24'
              : '#f87171';
      ctx.fillStyle = dotColor;
      ctx.font = 'bold 17px ui-monospace, monospace';
      ctx.fillText(`${row.verifiedBuildingsScore}%`, 1055, y + 17);
    });

    ctx.fillStyle = '#9eb7aa';
    ctx.font = `14px ${fontFamily}`;
    ctx.fillText(t('recap.footerNote'), 68, 668);

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  };

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const blob = tab === 'compare' ? await renderCompareBlob() : await renderCardBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = tab === 'compare' ? 'comparison' : recap.scope;
      a.download = `earthlytics-semester-recap-${suffix}-${settings.academicYear.replace(/[^0-9a-zA-Z-]/g, '_')}.png`;
      a.click();
      URL.revokeObjectURL(url);
      soundEngine.playOrb();
      showToast(
        tab === 'compare'
          ? t('recap.savedCompareToast')
          : t('recap.savedPngToast', { scope: recap.scope })
      );
    } finally {
      setExporting(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      soundEngine.playChime(740);
      showToast(t('recap.copiedToast'));
    } catch {
      showToast(t('recap.copyErrorToast'));
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        const blob = await renderCardBlob();
        if (blob && typeof File !== 'undefined') {
          const file = new File([blob], `earthlytics-recap-${recap.scope}.png`, {
            type: 'image/png',
          });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${recap.name} — ${t('recap.title')}`,
              text: shareText,
              files: [file],
            });
            showToast(t('recap.sharedToast'));
            return;
          }
        }
        await navigator.share({
          title: `${recap.name} — ${t('recap.title')}`,
          text: shareText,
        });
        showToast(t('recap.sharedToast'));
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await handleCopyText();
  };

  const stateBadge =
    recap.treeState === 'blooming'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
      : recap.treeState === 'healthy'
        ? 'bg-lime-500/20 text-lime-200 border-lime-400/50'
        : recap.treeState === 'stressed'
          ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
          : 'bg-rose-500/20 text-rose-200 border-rose-400/50';

  return (
    <EarthPopupFrame
      kicker={t('recap.kicker', { year: settings.academicYear })}
      title={t('recap.title')}
      subtitle={t('recap.subtitle')}
      icon={<Award className="w-5 h-5" />}
      onClose={onClose}
      closeLabel={t('recap.closeLabel')}
      maxWidthClass="max-w-[820px]"
      bodyClassName="p-4 sm:p-6 space-y-4 max-h-[78vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-2"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span className="text-[11px] text-[#4b5f54]">
            {t('recap.footerNote')}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {tab === 'card' && (
              <>
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f4faf3] hover:bg-[#e5f2e3] border border-[#9db4a4] text-[#10201a] font-pixel-ui text-[10px] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {t('recap.copyText')}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white border border-[#14532d] font-pixel-ui text-[10px] cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  {t('share.whatsapp')}
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent(`${recap.name} — ${t('recap.title')}`)}&body=${encodeURIComponent(shareText)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#334155] hover:bg-[#1e293b] text-slate-100 border border-[#0f172a] font-pixel-ui text-[10px] cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {t('share.email')}
                </a>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#145b68] hover:bg-[#0e444e] text-[#e0f2fe] border border-[#10201a] font-pixel-ui text-[10px] cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {t('recap.share')}
                </button>
              </>
            )}
            {tab === 'poster' ? (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] border border-[#7d5a12] font-pixel-ui text-[10px] font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                {t('recap.printPoster')}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] border border-[#7d5a12] font-pixel-ui text-[10px] font-bold cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting
                  ? t('recap.rendering')
                  : tab === 'compare'
                    ? t('recap.downloadComparePng')
                    : t('recap.downloadPng')}
              </button>
            )}
          </div>
        </div>
      }
    >
      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#e9f1ea] border border-[#b4cbb9] gap-1">
          {(
            [
              { id: 'card' as const, icon: Award, label: t('recap.tabs.card') },
              { id: 'compare' as const, icon: BarChart3, label: t('recap.tabs.compare') },
              { id: 'poster' as const, icon: Printer, label: t('recap.tabs.poster') },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  soundEngine.playChime(660);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-pixel-ui text-[10px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1b4d3a] text-[#fde68a] shadow-sm'
                    : 'text-[#1e2f26] hover:bg-white/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Department selector pills (for Card and Poster) */}
        {tab !== 'compare' && (
          <div className="flex flex-wrap items-center gap-1">
            {SCOPE_OPTIONS.map((opt) => {
              const active = opt === scope;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setScope(opt);
                    soundEngine.playChime(620);
                  }}
                  className={`px-2.5 py-1 rounded-lg border font-pixel-ui text-[10px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1b4d3a] border-[#e6ad3a] text-[#fde68a]'
                      : 'bg-[#f4faf3] border-[#b4cbb9] text-[#1e2f26] hover:border-[#1b4d3a]'
                  }`}
                >
                  {opt === 'ALL' ? t('recap.campusScope') : opt}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* TAB 1: Shareable Recap Card */}
      {tab === 'card' && (
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#e6ad3a] bg-gradient-to-br from-[#0c1f18] via-[#15382a] to-[#0e2920] p-5 sm:p-6 text-[#f8f6ee] shadow-[0_14px_34px_rgba(16,32,26,0.4)]">
          <span className="absolute top-2 left-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />
          <span className="absolute top-2 right-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />
          <span className="absolute bottom-2 left-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />
          <span className="absolute bottom-2 right-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] tracking-wider text-[#facc15]">
                <Sparkles className="w-3 h-3 shrink-0" />
                {recap.rank
                  ? t('recap.rankBadge', {
                      rank: recap.rank,
                      total: recap.totalDepts,
                      badge: recap.badgeTitle.toUpperCase(),
                    })
                  : recap.badgeTitle.toUpperCase()}
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#f8f6ee] mt-1.5 leading-tight break-words">
                {recap.name}
              </h3>
              <p className="text-xs text-[#b8cfc2] mt-1">
                {recap.head} · {t('recap.members', { count: recap.membersCount })} ·{' '}
                {t('recap.points', { count: recap.livePoints })}
              </p>
            </div>

            <div className="flex flex-col items-center gap-1 shrink-0 bg-white/6 border border-[#e6ad3a]/35 rounded-xl px-3 py-2">
              <LivingTree state={recap.treeState} size={40} variant="jacaranda" />
              <span
                className={`px-2 py-0.5 rounded-full border text-[9px] font-mono-tabular font-bold uppercase ${stateBadge}`}
              >
                {recap.verifiedBuildingsScore}% {t(`treeStates.${recap.treeState}`)}
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 mt-5">
            <div className="rounded-xl bg-white/7 border border-[#e6ad3a]/40 p-4">
              <div className="font-pixel-ui text-[10px] text-[#fde68a]">
                {t('recap.costSaved')}
              </div>
              <div className="font-mono-tabular text-3xl sm:text-[34px] font-extrabold text-[#facc15] mt-1">
                ₹{recap.costSavedInrSemester.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#cfe3d8] mt-1">
                {t('recap.projectsMeta', {
                  projects: recap.interventionsCount,
                  done: recap.tasksCompleted,
                  total: recap.tasksTotal,
                })}
              </div>
            </div>

            <div className="rounded-xl bg-emerald-400/10 border border-emerald-400/40 p-4">
              <div className="font-pixel-ui text-[10px] text-[#86efac]">
                {t('recap.co2Avoided')}
              </div>
              <div className="font-mono-tabular text-3xl sm:text-[34px] font-extrabold text-[#4ade80] mt-1">
                {recap.co2AvoidedKgSemester.toLocaleString()} kg
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] text-[#cfe3d8] mt-1">
                <Trees className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
                {t('recap.treesEq', { count: recap.treesEquivalent })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3">
            <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-pixel-ui text-[#facc15]">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                {t('recap.powerSaved')}
              </div>
              <div className="font-mono-tabular text-lg font-bold text-[#f8f6ee] mt-1">
                {recap.kwhSavedSemester.toLocaleString()} kWh
              </div>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-pixel-ui text-[#38bdf8]">
                <Droplets className="w-3.5 h-3.5 shrink-0" />
                {t('recap.waterSaved')}
              </div>
              <div className="font-mono-tabular text-lg font-bold text-[#f8f6ee] mt-1">
                {recap.waterSavedKlSemester.toLocaleString()} kL
              </div>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-pixel-ui text-[#4ade80]">
                <Recycle className="w-3.5 h-3.5 shrink-0" />
                {t('recap.wasteDiverted')}
              </div>
              <div className="font-mono-tabular text-lg font-bold text-[#f8f6ee] mt-1">
                {recap.wasteDivertedKgSemester.toLocaleString()} kg
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#0a1a14]/70 border border-[#e6ad3a]/25 p-3.5 mt-3">
            <div className="flex items-center gap-1.5 font-pixel-ui text-[10px] text-[#facc15] mb-2">
              <Leaf className="w-3.5 h-3.5 shrink-0" />
              {t('recap.topWins')}
            </div>
            <ul className="space-y-1.5">
              {recap.topWins.map((win, idx) => (
                <li key={`${idx}-${win}`} className="flex items-start gap-2 text-xs text-[#e5efe9]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0 mt-0.5" />
                  <span>{win}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* TAB 2: Side-by-Side All-Department Comparison */}
      {tab === 'compare' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#10201a] border border-[#e6ad3a]/50 px-4 py-3 text-[#f8f6ee]">
            <h3 className="text-sm font-bold text-[#fde68a]">{t('recap.compareTitle')}</h3>
            <p className="text-xs text-[#c7d6ce] mt-0.5">{t('recap.compareSub')}</p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#b4cbb9] bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#edf4ee] border-b border-[#c6d8c9] text-[#1e2f26]">
                  <th className="py-2.5 px-3 font-bold">#</th>
                  <th className="py-2.5 px-3 font-bold">{t('recap.cols.dept')}</th>
                  <th className="py-2.5 px-3 font-bold">{t('recap.cols.savings')}</th>
                  <th className="py-2.5 px-3 font-bold">{t('recap.cols.co2')}</th>
                  <th className="py-2.5 px-3 font-bold hidden sm:table-cell">{t('recap.cols.resources')}</th>
                  <th className="py-2.5 px-3 font-bold text-center">{t('recap.cols.health')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2ebe4]">
                {allDeptRecaps.map((row, idx) => {
                  const pct = Math.max(6, Math.round((row.costSavedInrSemester / maxSavings) * 100));
                  const barTone = idx === 0 ? 'bg-[#e6ad3a]' : 'bg-[#1b4d3a]';
                  return (
                    <tr
                      key={row.scope}
                      onClick={() => {
                        setScope(row.scope as DepartmentCode);
                        setTab('card');
                      }}
                      className="hover:bg-[#f4faf3] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#52635b]">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-[#10201a]">{row.scope}</div>
                        <div className="text-[11px] text-[#52635b] truncate max-w-[160px]">{row.name}</div>
                      </td>
                      <td className="py-2.5 px-3 min-w-[130px]">
                        <div className="font-mono-tabular font-bold text-[#10201a]">
                          ₹{row.costSavedInrSemester.toLocaleString()}
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#e2ebe4] mt-1 overflow-hidden">
                          <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#15803d] whitespace-nowrap">
                        {row.co2AvoidedKgSemester.toLocaleString()} kg
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-[11px] text-[#4b5f54] hidden sm:table-cell whitespace-nowrap">
                        {row.kwhSavedSemester.toLocaleString()} / {row.waterSavedKlSemester.toLocaleString()} /{' '}
                        {row.wasteDivertedKgSemester.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-col items-center gap-0.5">
                          <LivingTree state={row.treeState} size={24} variant={idx % 2 === 0 ? 'jacaranda' : 'neem'} />
                          <span className="font-mono-tabular text-[10px] font-bold text-[#10201a]">
                            {row.verifiedBuildingsScore}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Printable Notice Board Poster with real scannable QR code */}
      {tab === 'poster' && (
        <div className="rounded-2xl border-4 border-[#10201a] bg-[#fefdf7] text-[#10201a] p-6 sm:p-8 shadow-md space-y-5 print:border-2 print:shadow-none print:rounded-none">
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#1b4d3a] pb-4">
            <div className="min-w-0">
              <div className="font-pixel-ui text-[10px] font-bold tracking-wider text-[#1b4d3a]">
                {t('recap.posterKicker')}
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#10201a] mt-1 leading-tight">
                {t('recap.posterHeadline', {
                  name: recap.name,
                  cost: recap.costSavedInrSemester.toLocaleString(),
                })}
              </h3>
              <p className="text-xs text-[#4b5f54] mt-1">
                {settings.campusName} · {settings.academicYear}
              </p>
            </div>
            <div className="shrink-0 flex flex-col items-center">
              <LivingTree state={recap.treeState} size={56} variant="jacaranda" />
              <span className="font-mono-tabular text-[10px] font-bold text-[#1b4d3a]">
                {recap.verifiedBuildingsScore}% {t(`treeStates.${recap.treeState}`)}
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#eef6f1] border border-[#1b4d3a]/30 p-3.5 text-center">
              <div className="text-[10px] font-bold uppercase text-[#1b4d3a]">{t('recap.powerSaved')}</div>
              <div className="font-mono-tabular text-2xl font-extrabold mt-1">
                {recap.kwhSavedSemester.toLocaleString()} kWh
              </div>
            </div>
            <div className="rounded-xl bg-[#edf6f9] border border-[#145b68]/30 p-3.5 text-center">
              <div className="text-[10px] font-bold uppercase text-[#145b68]">{t('recap.waterSaved')}</div>
              <div className="font-mono-tabular text-2xl font-extrabold mt-1">
                {recap.waterSavedKlSemester.toLocaleString()} kL
              </div>
            </div>
            <div className="rounded-xl bg-[#fdf8ea] border border-[#b47a10]/30 p-3.5 text-center">
              <div className="text-[10px] font-bold uppercase text-[#92400e]">{t('recap.co2Avoided')}</div>
              <div className="font-mono-tabular text-2xl font-extrabold mt-1">
                {recap.co2AvoidedKgSemester.toLocaleString()} kg
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl bg-[#10201a] text-[#f8f6ee] p-5">
            <div className="bg-white p-2 rounded-xl border-2 border-[#e6ad3a] shrink-0">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={t('recap.posterScanCta')}
                  className="w-28 h-28 block"
                />
              ) : (
                <div className="w-28 h-28 flex items-center justify-center text-[#10201a]">
                  <QrCode className="w-10 h-10 opacity-40" />
                </div>
              )}
            </div>
            <div className="space-y-2 text-center sm:text-left min-w-0">
              <div className="font-pixel-ui text-[11px] font-bold text-[#facc15]">
                {t('recap.posterScanCta')}
              </div>
              <div className="text-xs text-[#d9e2dc]">
                {recap.topWins[0]}
              </div>
              <div className="text-[11px] text-[#9eb7aa] break-all font-mono-tabular">
                {t('recap.posterUrlLabel')}: {scorecardUrl}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#52635b] text-center border-t border-[#d9e2dc] pt-3">
            {t('recap.posterFooter')}
          </p>
        </div>
      )}
    </EarthPopupFrame>
  );
}
