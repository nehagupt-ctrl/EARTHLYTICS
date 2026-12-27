import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Award, Download, Leaf, Printer, Trophy, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeDepartmentRecap } from '../../lib/livingCampus';
import { EarthPopupFrame } from '../EarthPopupFrame';
import type { DepartmentCode } from '../../types/earthlytics';

interface GreenCertificateModalProps {
  open: boolean;
  onClose: () => void;
}

const DEPT_CODES: DepartmentCode[] = ['ENV', 'CSE', 'SCI', 'MEC', 'ADM', 'FAC'];

export function GreenCertificateModal({ open, onClose }: GreenCertificateModalProps) {
  const {
    buildings,
    logs,
    anomalies,
    interventions,
    tasks,
    departmentLeaderboard,
    changeRecords,
    settings,
    ecoProgress,
    user,
    showToast,
  } = useEarthlytics();
  const { t } = useTranslation();

  const [mode, setMode] = useState<'department' | 'student'>('department');
  const [selectedDept, setSelectedDept] = useState<DepartmentCode>('ENV');
  const [studentName, setStudentName] = useState(user?.displayName || 'ABBS Eco Champion');
  const [activityNote, setActivityNote] = useState(t('cert.defaultActivity'));
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [exporting, setExporting] = useState(false);

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const topDept = useMemo(
    () => [...departmentLeaderboard].sort((a, b) => b.livePoints - a.livePoints)[0]?.code ?? 'ENV',
    [departmentLeaderboard]
  );

  useEffect(() => {
    if (open) {
      setSelectedDept(topDept);
      if (user?.displayName) setStudentName(user.displayName);
    }
  }, [open, topDept, user?.displayName]);

  const recap = useMemo(
    () =>
      computeDepartmentRecap(selectedDept, {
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
      anomalies,
      buildings,
      changeRecords,
      departmentLeaderboard,
      interventions,
      logs,
      selectedDept,
      settings,
      tasks,
    ]
  );

  const verifyUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://earthlytics.app';
    return `${origin}/?scorecard=1&award=${mode}&dept=${selectedDept}&period=${latestMonth}`;
  }, [latestMonth, mode, selectedDept]);

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(verifyUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#10201a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, verifyUrl]);

  if (!open) return null;

  const recipientDisplay = mode === 'department' ? recap.name : studentName.trim() || 'Campus Eco Champion';
  const issuedDate = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const certId = `EL-${latestMonth.replace('-', '')}-${selectedDept}-${mode === 'department' ? 'DEPT' : 'ECO'}`;

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1400;
      canvas.height = 990;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Cream parchment background
      ctx.fillStyle = '#faf8f2';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer forest border & inner brass frame
      ctx.strokeStyle = '#10201a';
      ctx.lineWidth = 28;
      ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
      ctx.strokeStyle = '#e6ad3a';
      ctx.lineWidth = 6;
      ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);
      ctx.strokeStyle = '#1b4d3a';
      ctx.lineWidth = 2;
      ctx.strokeRect(62, 62, canvas.width - 124, canvas.height - 124);

      // Top header badge
      ctx.fillStyle = '#10201a';
      ctx.fillRect(460, 108, 480, 52);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`EARTHLYTICS · ${latestMonth}`, 700, 141);

      // Institution
      ctx.fillStyle = '#1b4d3a';
      ctx.font = 'bold 24px Georgia, serif';
      ctx.fillText(settings.campusName.toUpperCase(), 700, 224);

      // Title
      ctx.fillStyle = '#10201a';
      ctx.font = 'bold 56px Georgia, serif';
      ctx.fillText('Certificate of Green Excellence', 700, 310);

      // Gold rule
      ctx.fillStyle = '#e6ad3a';
      ctx.fillRect(420, 338, 560, 4);

      // Subtitle
      ctx.fillStyle = '#52635b';
      ctx.font = 'italic 24px Georgia, serif';
      ctx.fillText(
        mode === 'department' ? 'Proudly presented to the department of' : 'Proudly presented to',
        700,
        402
      );

      // Recipient Name
      ctx.fillStyle = '#10201a';
      ctx.font = 'bold 50px Georgia, serif';
      ctx.fillText(recipientDisplay, 700, 476);

      // Reason / highlight
      ctx.fillStyle = '#2d4036';
      ctx.font = '24px Georgia, serif';
      ctx.fillText(
        mode === 'department'
          ? `For achieving #${departmentLeaderboard.findIndex((d) => d.code === selectedDept) + 1} campus standing with ${recap.livePoints.toLocaleString()} Eco Points`
          : activityNote.slice(0, 74),
        700,
        542
      );

      // Metric boxes
      const stats =
        mode === 'department'
          ? [
              { label: 'ECO SCORE', value: `${recap.verifiedBuildingsScore}%` },
              { label: 'SAVED THIS SEMESTER', value: `₹${recap.costSavedInrSemester.toLocaleString()}` },
              { label: 'CO₂ AVOIDED', value: `${recap.co2AvoidedKgSemester.toLocaleString()} kg` },
            ]
          : [
              { label: 'DEPARTMENT', value: selectedDept },
              { label: 'PERSONAL ECO XP', value: `${ecoProgress.xp} XP` },
              { label: 'BLOCKS EXPLORED', value: `${ecoProgress.visitedBuildings.length} / 13` },
            ];

      stats.forEach((s, i) => {
        const bx = 185 + i * 365;
        ctx.fillStyle = '#eef5f0';
        ctx.fillRect(bx, 608, 300, 118);
        ctx.strokeStyle = '#9db4a4';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, 608, 300, 118);

        ctx.fillStyle = '#52635b';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(s.label, bx + 150, 646);

        ctx.fillStyle = '#1b4d3a';
        ctx.font = 'bold 34px monospace';
        ctx.fillText(s.value, bx + 150, 695);
      });

      // Signatures
      ctx.strokeStyle = '#10201a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(140, 845);
      ctx.lineTo(440, 845);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(640, 845);
      ctx.lineTo(940, 845);
      ctx.stroke();

      ctx.fillStyle = '#10201a';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Sustainability Audit Lead', 290, 875);
      ctx.fillText('Principal / Dean', 790, 875);

      ctx.fillStyle = '#52635b';
      ctx.font = '15px monospace';
      ctx.fillText(`Issued ${issuedDate} · ID: ${certId}`, 540, 918);

      // QR code on bottom right
      if (qrDataUrl) {
        const img = new Image();
        img.src = qrDataUrl;
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(1086, 760, 178, 178);
        ctx.drawImage(img, 1094, 768, 162, 162);
        ctx.fillStyle = '#10201a';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('VERIFY ON SCORECARD', 1175, 954);
      }

      const link = document.createElement('a');
      link.download = `earthlytics-certificate-${certId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast(`Downloaded certificate ${certId}.png`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <EarthPopupFrame
      kicker={t('cert.kicker', { month: latestMonth })}
      title={t('cert.title')}
      subtitle={t('cert.subtitle')}
      icon={<Award className="w-5 h-5" />}
      onClose={onClose}
      closeLabel={t('cert.closeLabel')}
      maxWidthClass="max-w-[860px]"
      bodyClassName="p-4 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span className="font-mono-tabular text-[11px] text-[#52635b]">{certId}</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#9db4a4] text-[#10201a] text-xs font-semibold hover:border-[#1b4d3a] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> {t('cert.printPdf')}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] border border-[#7d5a12] text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? t('cert.rendering') : t('cert.downloadPng')}
            </button>
          </div>
        </div>
      }
    >
      {/* Controls */}
      <div className="grid sm:grid-cols-2 gap-3 print:hidden text-xs">
        <div className="flex bg-[#e9f1ea] p-1 rounded-xl gap-1 sm:col-span-2">
          <button
            type="button"
            onClick={() => setMode('department')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer ${
              mode === 'department' ? 'bg-[#10201a] text-[#facc15]' : 'text-[#52635b]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" /> {t('cert.modeDept')}
          </button>
          <button
            type="button"
            onClick={() => setMode('student')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer ${
              mode === 'student' ? 'bg-[#10201a] text-[#facc15]' : 'text-[#52635b]'
            }`}
          >
            <User className="w-3.5 h-3.5" /> {t('cert.modeStudent')}
          </button>
        </div>

        <div>
          <label className="block font-semibold text-[#52635b] mb-1">{t('cert.departmentLabel')}</label>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value as DepartmentCode)}
            className="w-full px-3 py-2 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a]"
          >
            {DEPT_CODES.map((code) => (
              <option key={code} value={code}>
                {code} — {departmentLeaderboard.find((d) => d.code === code)?.name || code}
              </option>
            ))}
          </select>
        </div>

        {mode === 'student' && (
          <>
            <div>
              <label className="block font-semibold text-[#52635b] mb-1">{t('cert.recipientLabel')}</label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#52635b] mb-1">{t('cert.activityLabel')}</label>
              <input
                type="text"
                value={activityNote}
                onChange={(e) => setActivityNote(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a]"
              />
            </div>
          </>
        )}
      </div>

      {/* Live Preview Certificate */}
      <div className="rounded-xl border-[6px] border-[#10201a] bg-[#faf8f2] p-2 shadow-inner">
        <div className="border-2 border-[#e6ad3a] rounded-lg p-6 sm:p-8 text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-4 py-1 bg-[#10201a] text-[#facc15] font-mono-tabular text-[11px] font-bold rounded">
            <Leaf className="w-3.5 h-3.5" /> EARTHLYTICS · {latestMonth}
          </div>
          <div className="text-xs font-bold tracking-[0.16em] uppercase text-[#1b4d3a]">
            {settings.campusName}
          </div>
          <h3 className="text-2xl sm:text-4xl font-serif font-bold text-[#10201a]">
            {t('cert.title')}
          </h3>
          <div className="w-40 h-0.5 bg-[#e6ad3a] mx-auto" />
          <div className="text-xs italic text-[#52635b]">
            {mode === 'department' ? 'Proudly presented to the department of' : 'Proudly presented to'}
          </div>
          <div className="text-xl sm:text-3xl font-serif font-bold text-[#10201a]">
            {recipientDisplay}
          </div>
          <p className="text-xs sm:text-sm text-[#2d4036] max-w-lg mx-auto">
            {mode === 'department'
              ? `Recognized for ${recap.livePoints.toLocaleString()} Eco Points and ${recap.verifiedBuildingsScore}% verified green campus score.`
              : activityNote}
          </p>

          <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto pt-2">
            {mode === 'department' ? (
              <>
                <div className="rounded-lg bg-[#eef5f0] border border-[#b8d1bf] p-3">
                  <div className="text-[10px] text-[#52635b] font-semibold">SCORE</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                    {recap.verifiedBuildingsScore}%
                  </div>
                </div>
                <div className="rounded-lg bg-[#eef5f0] border border-[#b8d1bf] p-3">
                  <div className="text-[10px] text-[#52635b] font-semibold">SAVED</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                    ₹{recap.costSavedInrSemester.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg bg-[#eef5f0] border border-[#b8d1bf] p-3">
                  <div className="text-[10px] text-[#52635b] font-semibold">CO₂ AVOIDED</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                    {recap.co2AvoidedKgSemester.toLocaleString()} kg
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg bg-[#eef5f0] border border-[#b8d1bf] p-3">
                  <div className="text-[10px] text-[#52635b] font-semibold">DEPT</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">{selectedDept}</div>
                </div>
                <div className="rounded-lg bg-[#eef5f0] border border-[#b8d1bf] p-3">
                  <div className="text-[10px] text-[#52635b] font-semibold">ECO XP</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                    {ecoProgress.xp}
                  </div>
                </div>
                <div className="rounded-lg bg-[#eef5f0] border border-[#b8d1bf] p-3">
                  <div className="text-[10px] text-[#52635b] font-semibold">EXPLORED</div>
                  <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                    {ecoProgress.visitedBuildings.length}/13
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-end justify-between gap-4 pt-4 border-t border-[#d8e0d9] text-left">
            <div className="text-[11px] text-[#52635b] space-y-1">
              <div className="font-semibold text-[#10201a]">Sustainability Audit Lead · Principal</div>
              <div className="font-mono-tabular">Issued {issuedDate} · {certId}</div>
            </div>
            {qrDataUrl && (
              <div className="bg-white p-1.5 rounded border border-[#d9e2dc] text-center shrink-0">
                <img src={qrDataUrl} alt="QR verification code" className="w-16 h-16 block" />
                <div className="text-[8px] font-bold text-[#10201a] mt-0.5">VERIFY</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </EarthPopupFrame>
  );
}
