import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Download,
  Droplets,
  Leaf,
  Recycle,
  Share2,
  Sparkles,
  Trees,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { computeDepartmentRecap } from '../lib/livingCampus';
import { soundEngine } from '../lib/sound';
import { EarthPopupFrame } from './EarthPopupFrame';
import { LivingTree } from './LivingTree';
import type { DepartmentCode } from '../types/earthlytics';

type RecapScope = DepartmentCode | 'ALL';

const SCOPE_OPTIONS: Array<{ code: RecapScope; label: string }> = [
  { code: 'ALL', label: 'Campus' },
  { code: 'ENV', label: 'ENV' },
  { code: 'CSE', label: 'CSE' },
  { code: 'SCI', label: 'SCI' },
  { code: 'MEC', label: 'MEC' },
  { code: 'ADM', label: 'ADM' },
  { code: 'FAC', label: 'FAC' },
];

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

  const [scope, setScope] = useState<RecapScope>(initialScope);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (open) {
      setScope(initialScope);
    }
  }, [open, initialScope]);

  const recap = useMemo(
    () =>
      computeDepartmentRecap(scope, {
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
      scope,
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

  if (!open) return null;

  const shareText = [
    `Earthlytics Semester Recap (${settings.academicYear}) — ${recap.name}`,
    `${recap.badgeTitle}${recap.rank ? ` · Rank #${recap.rank}/${recap.totalDepts}` : ''} · Campus Score: ${recap.verifiedBuildingsScore}%`,
    `Saved this semester: ₹${recap.costSavedInrSemester.toLocaleString()} | ${recap.co2AvoidedKgSemester.toLocaleString()} kg CO₂ (~${recap.treesEquivalent} trees/yr eq.)`,
    `Breakdown: ${recap.kwhSavedSemester.toLocaleString()} kWh · ${recap.waterSavedKlSemester.toLocaleString()} kL water · ${recap.wasteDivertedKgSemester.toLocaleString()} kg waste diverted`,
    `Top win: ${recap.topWins[0]}`,
    `#Earthlytics #ABBSBengaluru #SustainableCampus`,
  ].join('\n');

  const renderCardBlob = async (): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Deep forest gradient background
    const grad = ctx.createLinearGradient(0, 0, 1200, 675);
    grad.addColorStop(0, '#0c1f18');
    grad.addColorStop(0.55, '#15382a');
    grad.addColorStop(1, '#0e2920');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 675);

    // Subtle pixel grid lines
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

    // Gold outer frame & corner rivets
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

    // Top kicker
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 18px ui-monospace, monospace';
    ctx.fillText(`EARTHLYTICS  ·  SEMESTER RECAP  ·  ${settings.academicYear}`, 72, 92);

    // Rank pill on top right
    const badgeLabel = recap.rank
      ? `RANK #${recap.rank} OF ${recap.totalDepts}  ·  ${recap.badgeTitle.toUpperCase()}`
      : recap.badgeTitle.toUpperCase();
    ctx.font = 'bold 15px ui-monospace, monospace';
    const pillW = Math.min(420, ctx.measureText(badgeLabel).width + 38);
    drawRoundedRect(ctx, 1128 - pillW, 66, pillW, 38, 10);
    ctx.fillStyle = 'rgba(230, 173, 58, 0.2)';
    ctx.fill();
    ctx.strokeStyle = '#e6ad3a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.fillText(badgeLabel, 1128 - pillW + 19, 91);

    // Department Title
    ctx.fillStyle = '#f8f6ee';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(recap.name.slice(0, 34), 72, 158);
    ctx.fillStyle = '#b4d0c1';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(
      `${settings.campusName}  ·  ${recap.membersCount.toLocaleString()} members  ·  Health Score ${recap.verifiedBuildingsScore}%`,
      72,
      194
    );

    // Big Hero KPI strip
    drawRoundedRect(ctx, 72, 224, 512, 142, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 173, 58, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillText('ESTIMATED SEMESTER SAVINGS', 100, 260);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 56px ui-monospace, monospace';
    ctx.fillText(`₹${recap.costSavedInrSemester.toLocaleString()}`, 100, 326);
    ctx.fillStyle = '#d1fae5';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(
      `${recap.interventionsCount} active/verified upgrade(s) · ${recap.tasksCompleted}/${recap.tasksTotal} tasks done`,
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
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillText('CO₂ EMISSIONS AVOIDED', 644, 260);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 56px ui-monospace, monospace';
    ctx.fillText(`${recap.co2AvoidedKgSemester.toLocaleString()} kg`, 644, 326);
    ctx.fillStyle = '#d1fae5';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(
      `≈ ${recap.treesEquivalent.toLocaleString()} mature trees absorbing CO₂ for a year`,
      644,
      352
    );

    // 3 Resource metric cards
    const cards = [
      {
        label: 'ELECTRICITY SAVED',
        val: `${recap.kwhSavedSemester.toLocaleString()} kWh`,
        accent: '#facc15',
      },
      {
        label: 'WATER CONSERVED',
        val: `${recap.waterSavedKlSemester.toLocaleString()} kL`,
        accent: '#38bdf8',
      },
      {
        label: 'WASTE DIVERTED',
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
      ctx.font = 'bold 14px ui-monospace, monospace';
      ctx.fillText(c.label, cx + 22, 424);
      ctx.fillStyle = '#f8f6ee';
      ctx.font = 'bold 34px ui-monospace, monospace';
      ctx.fillText(c.val, cx + 22, 468);
    });

    // Top Wins footer panel
    drawRoundedRect(ctx, 72, 514, 1056, 86, 12);
    ctx.fillStyle = 'rgba(12, 31, 24, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 173, 58, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 14px ui-monospace, monospace';
    ctx.fillText('HIGHLIGHTED WIN', 96, 542);
    ctx.fillStyle = '#eef5f0';
    ctx.font = '20px system-ui, sans-serif';
    const winLines = wrapCanvasText(ctx, recap.topWins[0] || '', 1000).slice(0, 2);
    winLines.forEach((line, i) => ctx.fillText(line, 96, 570 + i * 24));

    ctx.fillStyle = '#9eb7aa';
    ctx.font = '14px ui-monospace, monospace';
    ctx.fillText('Source: Live Earthlytics ABBS Campus Audit · CEA v21.0 · Illustrative semester estimate (6-mo)', 72, 628);

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  };

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const blob = await renderCardBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `earthlytics-semester-recap-${recap.scope}-${settings.academicYear.replace(/[^0-9a-zA-Z-]/g, '_')}.png`;
      a.click();
      URL.revokeObjectURL(url);
      soundEngine.playOrb();
      showToast(`Saved ${recap.scope} Semester Recap PNG`);
    } finally {
      setExporting(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      soundEngine.playChime(740);
      showToast('Recap summary copied for sharing');
    } catch {
      showToast('Copy failed — please copy manually');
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
              title: `${recap.name} — Semester Recap`,
              text: shareText,
              files: [file],
            });
            showToast('Semester Recap shared!');
            return;
          }
        }
        await navigator.share({
          title: `${recap.name} — Semester Recap`,
          text: shareText,
        });
        showToast('Semester Recap shared!');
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
      kicker={`SEMESTER RECAP · ${settings.academicYear}`}
      title="What Your Department Saved"
      subtitle="Shareable sustainability impact card computed from live audit data"
      icon={<Award className="w-5 h-5" />}
      onClose={onClose}
      closeLabel="Close Semester Recap"
      maxWidthClass="max-w-[760px]"
      bodyClassName="p-4 sm:p-6 space-y-4"
      footer={
        <>
          <span className="text-[11px] text-[#4b5f54]">
            6-month semester rollup from verified projects, completed tasks &amp; change logs.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f4faf3] hover:bg-[#e5f2e3] border border-[#9db4a4] text-[#10201a] font-pixel-ui text-[10px] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Text
            </button>
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#145b68] hover:bg-[#0e444e] text-[#e0f2fe] border border-[#10201a] font-pixel-ui text-[10px] cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] border border-[#7d5a12] font-pixel-ui text-[10px] font-bold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? 'Rendering...' : 'Download PNG'}
            </button>
          </div>
        </>
      }
    >
      {/* Department selector pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SCOPE_OPTIONS.map((opt) => {
          const active = opt.code === scope;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => {
                setScope(opt.code);
                soundEngine.playChime(640);
              }}
              className={`px-3 py-1.5 rounded-lg border font-pixel-ui text-[10px] transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1b4d3a] border-[#e6ad3a] text-[#fde68a] shadow-sm'
                  : 'bg-[#f4faf3] border-[#b4cbb9] text-[#1e2f26] hover:border-[#1b4d3a]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Shareable Recap Card Preview */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#e6ad3a] bg-gradient-to-br from-[#0c1f18] via-[#15382a] to-[#0e2920] p-5 sm:p-6 text-[#f8f6ee] shadow-[0_14px_34px_rgba(16,32,26,0.4)]">
        {/* Corner rivets inside card */}
        <span className="absolute top-2 left-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />
        <span className="absolute top-2 right-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />
        <span className="absolute bottom-2 left-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />
        <span className="absolute bottom-2 right-2 w-2 h-2 bg-[#facc15]/80" aria-hidden="true" />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] tracking-wider text-[#facc15]">
              <Sparkles className="w-3 h-3" />
              {recap.rank
                ? `RANK #${recap.rank} OF ${recap.totalDepts} · ${recap.badgeTitle.toUpperCase()}`
                : recap.badgeTitle.toUpperCase()}
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-[#f8f6ee] mt-1.5 leading-tight break-words">
              {recap.name}
            </h3>
            <p className="text-xs text-[#b8cfc2] mt-1">
              {recap.head} · {recap.membersCount.toLocaleString()} members · {recap.livePoints.toLocaleString()} pts
            </p>
          </div>

          <div className="flex flex-col items-center gap-1 shrink-0 bg-white/6 border border-[#e6ad3a]/35 rounded-xl px-3 py-2">
            <LivingTree state={recap.treeState} size={40} variant="jacaranda" />
            <span
              className={`px-2 py-0.5 rounded-full border text-[9px] font-mono-tabular font-bold uppercase ${stateBadge}`}
            >
              {recap.verifiedBuildingsScore}% {recap.treeState}
            </span>
          </div>
        </div>

        {/* Hero KPI Pair */}
        <div className="grid sm:grid-cols-2 gap-3 mt-5">
          <div className="rounded-xl bg-white/7 border border-[#e6ad3a]/40 p-4">
            <div className="font-pixel-ui text-[10px] text-[#fde68a]">
              Estimated Cost Saved
            </div>
            <div className="font-mono-tabular text-3xl sm:text-[34px] font-extrabold text-[#facc15] mt-1">
              ₹{recap.costSavedInrSemester.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#cfe3d8] mt-1">
              {recap.interventionsCount} active/verified upgrade(s) · {recap.tasksCompleted}/{recap.tasksTotal} tasks done
            </div>
          </div>

          <div className="rounded-xl bg-emerald-400/10 border border-emerald-400/40 p-4">
            <div className="font-pixel-ui text-[10px] text-[#86efac]">
              CO₂ Emissions Avoided
            </div>
            <div className="font-mono-tabular text-3xl sm:text-[34px] font-extrabold text-[#4ade80] mt-1">
              {recap.co2AvoidedKgSemester.toLocaleString()} kg
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[#cfe3d8] mt-1">
              <Trees className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
              ≈ {recap.treesEquivalent.toLocaleString()} trees absorbing CO₂ for a year
            </div>
          </div>
        </div>

        {/* 3 Resource Sub-Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3">
          <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[10px] font-pixel-ui text-[#facc15]">
              <Zap className="w-3.5 h-3.5" />
              Power Saved
            </div>
            <div className="font-mono-tabular text-lg font-bold text-[#f8f6ee] mt-1">
              {recap.kwhSavedSemester.toLocaleString()} kWh
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[10px] font-pixel-ui text-[#38bdf8]">
              <Droplets className="w-3.5 h-3.5" />
              Water Saved
            </div>
            <div className="font-mono-tabular text-lg font-bold text-[#f8f6ee] mt-1">
              {recap.waterSavedKlSemester.toLocaleString()} kL
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[10px] font-pixel-ui text-[#4ade80]">
              <Recycle className="w-3.5 h-3.5" />
              Waste Diverted
            </div>
            <div className="font-mono-tabular text-lg font-bold text-[#f8f6ee] mt-1">
              {recap.wasteDivertedKgSemester.toLocaleString()} kg
            </div>
          </div>
        </div>

        {/* Top Wins */}
        <div className="rounded-xl bg-[#0a1a14]/70 border border-[#e6ad3a]/25 p-3.5 mt-3">
          <div className="flex items-center gap-1.5 font-pixel-ui text-[10px] text-[#facc15] mb-2">
            <Leaf className="w-3.5 h-3.5" />
            Top Wins This Semester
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
    </EarthPopupFrame>
  );
}
