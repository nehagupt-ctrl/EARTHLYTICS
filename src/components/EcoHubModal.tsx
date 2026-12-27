import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Copy, Download, Flame, Sliders, Trophy, X } from 'lucide-react';
import { DAILY_MISSIONS, ECO_QUIZ_QUESTIONS } from '../data/seedData';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { computeLevel } from '../lib/ecoState';
import { soundEngine } from '../lib/sound';
import { PixelAvatarSVG } from './PixelArt';
import { EarthPopupFrame } from './EarthPopupFrame';
import { SemesterRecapModal } from './SemesterRecapModal';
import type { AvatarConfig, DepartmentCode } from '../types/earthlytics';

const TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'avatar', label: 'Avatar' },
  { id: 'pledge', label: 'Pledge' },
  { id: 'calc', label: 'Calc' },
  { id: 'compare', label: 'Compare' },
  { id: 'houses', label: 'Houses' },
] as const;

const SKIN_TONES = ['#f2c9a0', '#d9a47a', '#b67c52', '#8d5524', '#5c381f'];
const HAIR_COLORS = ['#231f20', '#4a3525', '#7c4a1d', '#1e3a8a', '#7c2d12'];
const OUTFIT_COLORS = ['#1b4d3a', '#1e3a8a', '#145b68', '#d99b26', '#a63d32'];

export function EcoHubModal() {
  const {
    ecoHubOpen,
    ecoHubInitialTab,
    closeEcoHub,
    ecoProgress,
    completeDailyMission,
    recordQuizScore,
    updateAvatar,
    addPledge,
    departments,
    settings,
    showToast,
    user,
  } = useEarthlytics();

  const [tab, setTab] = useState<string>(ecoHubInitialTab || 'daily');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const [pledgeName, setPledgeName] = useState('');
  const [pledgeDept, setPledgeDept] = useState('ENV');
  const [pledgeText, setPledgeText] = useState('');

  // What-If Calc sliders
  const [ledPct, setLedPct] = useState(65);
  const [solarPct, setSolarPct] = useState(25);
  const [rwhPct, setRwhPct] = useState(40);
  const [wastePct, setWastePct] = useState(60);

  // Before / After compare sliders
  const [compareLed, setCompareLed] = useState(50);
  const [compareWater, setCompareWater] = useState(50);
  const [compareWaste, setCompareWaste] = useState(50);
  const [recapScope, setRecapScope] = useState<DepartmentCode | 'ALL' | null>(null);

  useEffect(() => {
    if (ecoHubOpen) {
      setTab(ecoHubInitialTab || 'daily');
      if (user?.displayName && !pledgeName) setPledgeName(user.displayName);
    }
  }, [ecoHubOpen, ecoHubInitialTab, user?.displayName, pledgeName]);

  if (!ecoHubOpen) return null;

  const dayIndex = new Date().getDate() % DAILY_MISSIONS.length;
  const todaysMission = DAILY_MISSIONS[dayIndex];
  const levelInfo = computeLevel(ecoProgress.xp);

  // Rough baseline monthly figures across campus
  const baseKwhMonth = 82400;
  const baseKlMonth = 2360;
  const baseWasteMonth = 2990;
  const ledSavedKwh = Math.round(baseKwhMonth * 0.22 * (ledPct / 100));
  const solarSavedKwh = Math.round(baseKwhMonth * 0.35 * (solarPct / 100));
  const totalSavedKwh = ledSavedKwh + solarSavedKwh;
  const savedKl = Math.round(baseKlMonth * 0.28 * (rwhPct / 100));
  const divertedKg = Math.round(baseWasteMonth * (wastePct / 100));
  const annualSavingInr = Math.round(
    (totalSavedKwh * settings.electricityTariffInr + savedKl * settings.waterTariffInr) * 12
  );
  const annualCo2Kg = Math.round(totalSavedKwh * settings.gridEmissionFactorKgPerKwh * 12);

  const handleQuizSubmit = () => {
    let score = 0;
    ECO_QUIZ_QUESTIONS.forEach((q) => {
      if (quizAnswers[q.id] === q.correctIndex) score += 1;
    });
    setQuizSubmitted(true);
    recordQuizScore(score);
    soundEngine.playOrb();
  };

  const handleCopySummary = async () => {
    const summary = `Earthlytics ABBS Eco Explorer · Level ${levelInfo.level} (${levelInfo.title}) · XP: ${ecoProgress.xp} · Orbs: ${ecoProgress.orbsFound.length}/5 · Buildings visited: ${ecoProgress.visitedBuildings.length}/13 · Quiz best: ${ecoProgress.quizBestScore}/3 · Streak: ${ecoProgress.streakDays} days`;
    try {
      await navigator.clipboard.writeText(summary);
      showToast('Report card copied to clipboard');
    } catch {
      showToast('Unable to copy automatically');
    }
  };

  const handleDownloadCertificate = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background parchment & forest border
    ctx.fillStyle = '#f6f8f5';
    ctx.fillRect(0, 0, 960, 600);
    ctx.strokeStyle = '#1b4d3a';
    ctx.lineWidth = 18;
    ctx.strokeRect(20, 20, 920, 560);
    ctx.strokeStyle = '#d99b26';
    ctx.lineWidth = 4;
    ctx.strokeRect(38, 38, 884, 524);

    // Header band
    ctx.fillStyle = '#10201a';
    ctx.fillRect(58, 58, 844, 92);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EARTHLYTICS ECO EXPLORER CERTIFICATE', 480, 102);
    ctx.fillStyle = '#d9e2dc';
    ctx.font = '16px sans-serif';
    ctx.fillText('Acharya Bangalore B-School (ABBS), Bengaluru', 480, 132);

    // Avatar pixel sprite drawn crisp on canvas
    const av = ecoProgress.avatar;
    const drawPx = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(108 + x * 9, 210 + y * 9, w * 9, h * 9);
    };
    ctx.fillStyle = '#e7efe9';
    ctx.fillRect(92, 194, 176, 224);
    ctx.strokeStyle = '#1b4d3a';
    ctx.lineWidth = 3;
    ctx.strokeRect(92, 194, 176, 224);

    if (av.accessory === 'backpack') {
      drawPx(2, 9, 2, 6, '#7c4a1d');
      drawPx(12, 9, 2, 6, '#7c4a1d');
    }
    drawPx(5, 17, 3, 2, '#231f20');
    drawPx(8, 17, 3, 2, '#231f20');
    drawPx(5, 14, 6, 3, '#1e3a8a');
    drawPx(4, 9, 8, 5, av.outfitColor);
    drawPx(6, 9, 4, 2, '#facc15');
    drawPx(3, 10, 1, 4, av.skinTone);
    drawPx(12, 10, 1, 4, av.skinTone);
    if (av.accessory === 'tote') {
      drawPx(11, 13, 4, 4, '#d99b26');
    }
    drawPx(4, 3, 8, 6, av.skinTone);
    drawPx(4, 2, 8, 2, av.hairColor);
    drawPx(6, 5, 1, 2, '#10201a');
    drawPx(9, 5, 1, 2, '#10201a');
    if (av.accessory === 'leaf_cap') {
      drawPx(3, 2, 10, 2, '#1b4d3a');
      drawPx(7, 0, 2, 1, '#86efac');
    }

    // Recipient details
    ctx.textAlign = 'left';
    ctx.fillStyle = '#52635b';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('AWARDED TO', 312, 228);
    ctx.fillStyle = '#10201a';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(pledgeName.trim() || user?.displayName || 'ABBS Eco Explorer', 312, 272);

    ctx.fillStyle = '#1b4d3a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`Rank: Level ${levelInfo.level} — ${levelInfo.title}`, 312, 314);

    // Stats strip
    ctx.fillStyle = '#10201a';
    ctx.font = '18px monospace';
    ctx.fillText(`Total XP: ${ecoProgress.xp}`, 312, 360);
    ctx.fillText(`Scavenger Orbs: ${ecoProgress.orbsFound.length} / 5`, 312, 392);
    ctx.fillText(`Buildings Explored: ${ecoProgress.visitedBuildings.length} / 13`, 312, 424);
    ctx.fillText(`Eco Quiz Badge: ${ecoProgress.quizBestScore >= 2 ? 'UNLOCKED' : 'IN PROGRESS'} (${ecoProgress.quizBestScore}/3)`, 312, 456);

    ctx.fillStyle = '#52635b';
    ctx.font = '14px sans-serif';
    ctx.fillText(`Issued on ${new Date().toISOString().slice(0, 10)} · Earthlytics Campus Sustainability Platform`, 312, 514);

    // Download
    const link = document.createElement('a');
    link.download = 'earthlytics-abbs-eco-certificate.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Eco Explorer Certificate downloaded!');
    soundEngine.playOrb();
  };

  return (
    <>
    <EarthPopupFrame
      kicker={`LEVEL ${levelInfo.level} · ${ecoProgress.xp} XP`}
      title="Eco Hub"
      subtitle={`${ecoProgress.orbsFound.length}/5 Eco Orbs · ${ecoProgress.streakDays} day streak`}
      icon={<Award className="w-5 h-5" />}
      onClose={closeEcoHub}
      closeLabel="Close Eco Hub"
      maxWidthClass="max-w-4xl"
      bodyClassName="p-0 flex flex-col overflow-hidden"
    >
      {/* Tab strip */}
      <div className="flex items-center gap-1.5 px-4 py-2.5 bg-[#dfe9de] border-b border-[#b4cbb9] overflow-x-auto shrink-0">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                soundEngine.playChime(520);
              }}
              className={`font-pixel-ui text-xs px-3 py-1.5 whitespace-nowrap shrink-0 cursor-pointer border-2 transition-colors ${
                tab === t.id
                  ? 'bg-[#1b4d3a] text-[#facc15] border-[#10201a]'
                  : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'daily' && (
            <div className="grid md:grid-cols-2 gap-5">
              <div className="bg-white border border-[#d9e2dc] rounded-lg p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-pixel-ui text-xs text-[#1b4d3a]">Today&apos;s Mission</span>
                  <span className="inline-flex items-center gap-1 text-xs font-mono-tabular text-[#d99b26] font-semibold">
                    <Flame className="w-4 h-4" />
                    {ecoProgress.streakDays} day streak
                  </span>
                </div>
                <p className="text-base font-semibold text-[#10201a] leading-relaxed mb-5">{todaysMission}</p>
                <button
                  type="button"
                  disabled={ecoProgress.dailyCompletedToday}
                  onClick={() => {
                    completeDailyMission();
                    soundEngine.playOrb();
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-pixel-ui border-2 border-[#10201a] cursor-pointer ${
                    ecoProgress.dailyCompletedToday
                      ? 'bg-[#d9e2dc] text-[#52635b] cursor-default'
                      : 'bg-[#facc15] text-[#10201a] hover:bg-[#fde047]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {ecoProgress.dailyCompletedToday ? 'Completed Today' : 'Mark Complete (+50 XP)'}
                </button>
              </div>
              <div className="bg-white border border-[#d9e2dc] rounded-lg p-5 flex flex-col justify-between">
                <div>
                  <h3 className="font-pixel-ui text-xs text-[#10201a] mb-3">Explorer Progress</h3>
                  <div className="text-sm text-[#52635b] mb-2">
                    Rank: <strong className="text-[#10201a]">{levelInfo.title}</strong>
                  </div>
                  <div className="w-full h-3 bg-[#e8efe9] border border-[#10201a] overflow-hidden mb-4">
                    <div
                      className="h-full bg-[#1b4d3a] transition-all"
                      style={{ width: `${Math.round((levelInfo.currentXp / levelInfo.nextLevelXp) * 100)}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="bg-[#f6f8f5] p-3 border border-[#d9e2dc]">
                      <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                        {ecoProgress.orbsFound.length}/5
                      </div>
                      <div className="text-[11px] text-[#52635b]">Orbs Found</div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 border border-[#d9e2dc]">
                      <div className="font-mono-tabular text-lg font-bold text-[#145b68]">
                        {ecoProgress.visitedBuildings.length}/13
                      </div>
                      <div className="text-[11px] text-[#52635b]">Blocks Visited</div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 border border-[#d9e2dc]">
                      <div className="font-mono-tabular text-lg font-bold text-[#d99b26]">
                        {ecoProgress.quizBestScore}/3
                      </div>
                      <div className="text-[11px] text-[#52635b]">Quiz Best</div>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-[#52635b] mt-4">
                  Progress saves automatically on this device. Sign in via Access Portal to link campus roles.
                </p>
              </div>
            </div>
          )}

          {tab === 'quiz' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-pixel-ui text-xs text-[#10201a]">ABBS Sustainability Quiz (3 Questions)</h3>
                <span className="text-xs font-mono-tabular text-[#1b4d3a] font-semibold">
                  Badge: {ecoProgress.quizBestScore >= 2 ? 'Unlocked' : 'Score 2/3 to unlock'}
                </span>
              </div>
              {ECO_QUIZ_QUESTIONS.map((q, idx) => (
                <div key={q.id} className="bg-white border border-[#d9e2dc] rounded-lg p-4">
                  <p className="text-sm font-semibold text-[#10201a] mb-3">
                    {idx + 1}. {q.question}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = quizAnswers[q.id] === optIdx;
                      const isCorrect = quizSubmitted && optIdx === q.correctIndex;
                      const isWrong = quizSubmitted && selected && optIdx !== q.correctIndex;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => !quizSubmitted && setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`text-left text-xs px-3 py-2.5 rounded border transition-colors cursor-pointer ${
                            isCorrect
                              ? 'bg-[#dcfce7] border-[#1b4d3a] text-[#10201a] font-semibold'
                              : isWrong
                                ? 'bg-[#fee2e2] border-[#a63d32] text-[#a63d32]'
                                : selected
                                  ? 'bg-[#1b4d3a] border-[#1b4d3a] text-white font-semibold'
                                  : 'bg-[#f6f8f5] border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && <p className="text-xs text-[#52635b] mt-2.5">{q.fact}</p>}
                </div>
              ))}
              <div className="flex items-center gap-3">
                {!quizSubmitted ? (
                  <button
                    type="button"
                    disabled={Object.keys(quizAnswers).length < ECO_QUIZ_QUESTIONS.length}
                    onClick={handleQuizSubmit}
                    className="font-pixel-ui text-xs px-4 py-2.5 bg-[#1b4d3a] text-[#facc15] border-2 border-[#10201a] disabled:opacity-40 cursor-pointer"
                  >
                    Submit Quiz
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setQuizAnswers({});
                      setQuizSubmitted(false);
                    }}
                    className="font-pixel-ui text-xs px-4 py-2.5 bg-white text-[#10201a] border-2 border-[#10201a] cursor-pointer"
                  >
                    Retake Quiz
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'avatar' && (
            <div className="grid md:grid-cols-2 gap-6 items-center">
              <div className="flex flex-col items-center justify-center bg-[#e8efe9] border-2 border-[#10201a] p-8">
                <PixelAvatarSVG avatar={ecoProgress.avatar} size={128} />
                <p className="font-pixel-ui text-xs text-[#10201a] mt-4">
                  Lv.{levelInfo.level} {levelInfo.title}
                </p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#52635b] mb-2">Skin Tone</label>
                  <div className="flex gap-2">
                    {SKIN_TONES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Skin tone ${c}`}
                        onClick={() => updateAvatar({ ...ecoProgress.avatar, skinTone: c })}
                        className={`w-9 h-9 border-2 cursor-pointer ${
                          ecoProgress.avatar.skinTone === c ? 'border-[#10201a] scale-110' : 'border-[#d9e2dc]'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52635b] mb-2">Hair Color</label>
                  <div className="flex gap-2">
                    {HAIR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Hair color ${c}`}
                        onClick={() => updateAvatar({ ...ecoProgress.avatar, hairColor: c })}
                        className={`w-9 h-9 border-2 cursor-pointer ${
                          ecoProgress.avatar.hairColor === c ? 'border-[#10201a] scale-110' : 'border-[#d9e2dc]'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52635b] mb-2">Outfit Color</label>
                  <div className="flex gap-2">
                    {OUTFIT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Outfit color ${c}`}
                        onClick={() => updateAvatar({ ...ecoProgress.avatar, outfitColor: c })}
                        className={`w-9 h-9 border-2 cursor-pointer ${
                          ecoProgress.avatar.outfitColor === c ? 'border-[#10201a] scale-110' : 'border-[#d9e2dc]'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52635b] mb-2">Accessory</label>
                  <div className="flex flex-wrap gap-2">
                    {(['leaf_cap', 'backpack', 'tote', 'none'] as AvatarConfig['accessory'][]).map((acc) => (
                      <button
                        key={acc}
                        type="button"
                        onClick={() => updateAvatar({ ...ecoProgress.avatar, accessory: acc })}
                        className={`font-pixel-ui text-[11px] px-3 py-2 border-2 cursor-pointer ${
                          ecoProgress.avatar.accessory === acc
                            ? 'bg-[#1b4d3a] text-[#facc15] border-[#10201a]'
                            : 'bg-white text-[#10201a] border-[#d9e2dc]'
                        }`}
                      >
                        {acc.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'pledge' && (
            <div className="grid md:grid-cols-2 gap-5">
              <div className="bg-white border border-[#d9e2dc] rounded-lg p-5 space-y-3">
                <h3 className="font-pixel-ui text-xs text-[#10201a]">Sign the Eco Pledge Wall</h3>
                <input
                  type="text"
                  value={pledgeName}
                  onChange={(e) => setPledgeName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5]"
                />
                <select
                  value={pledgeDept}
                  onChange={(e) => setPledgeDept(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5]"
                >
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
                <textarea
                  value={pledgeText}
                  onChange={(e) => setPledgeText(e.target.value)}
                  placeholder="My commitment to a greener ABBS campus..."
                  rows={3}
                  className="w-full px-3 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5]"
                />
                <button
                  type="button"
                  disabled={!pledgeText.trim()}
                  onClick={() => {
                    addPledge(pledgeName || 'ABBS Student', pledgeDept, pledgeText);
                    setPledgeText('');
                  }}
                  className="font-pixel-ui text-xs px-4 py-2.5 bg-[#1b4d3a] text-[#facc15] border-2 border-[#10201a] disabled:opacity-40 cursor-pointer"
                >
                  Sign Pledge (+25 XP)
                </button>

                <div className="pt-4 border-t border-[#d9e2dc] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded hover:border-[#1b4d3a] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Report Card
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCertificate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#d99b26] text-[#10201a] border border-[#10201a] rounded hover:brightness-105 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PNG Certificate
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="font-pixel-ui text-xs text-[#10201a]">Recent Campus Pledges</h3>
                {ecoProgress.pledges.map((p) => (
                  <div key={p.id} className="bg-white border border-[#d9e2dc] rounded-lg p-3.5">
                    <p className="text-sm text-[#10201a] leading-relaxed">&ldquo;{p.pledge}&rdquo;</p>
                    <div className="text-xs text-[#52635b] mt-2">
                      {p.name} · {p.department} · {p.createdAt}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'calc' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white border border-[#d9e2dc] rounded-lg p-5 space-y-5">
                <div className="flex items-center gap-2 text-[#1b4d3a]">
                  <Sliders className="w-4 h-4" />
                  <h3 className="font-pixel-ui text-xs">What-If Campus Simulator</h3>
                </div>
                {[
                  { label: 'LED Lighting Rollout', val: ledPct, set: setLedPct },
                  { label: 'Rooftop Solar Share', val: solarPct, set: setSolarPct },
                  { label: 'Rainwater & Aerators', val: rwhPct, set: setRwhPct },
                  { label: 'Waste Segregation Rate', val: wastePct, set: setWastePct },
                ].map((s) => (
                  <div key={s.label}>
                    <div className="flex justify-between text-xs font-semibold mb-1.5">
                      <span className="text-[#10201a]">{s.label}</span>
                      <span className="font-mono-tabular text-[#1b4d3a]">{s.val}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={s.val}
                      onChange={(e) => s.set(Number(e.target.value))}
                      className="w-full accent-[#1b4d3a]"
                    />
                  </div>
                ))}
              </div>
              <div className="bg-[#10201a] text-white border-2 border-[#facc15] p-5 flex flex-col justify-between">
                <div>
                  <h3 className="font-pixel-ui text-xs text-[#facc15] mb-4">Projected Annual Impact</h3>
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs text-[#d9e2dc]">Estimated Bill Savings</div>
                      <div className="font-mono-tabular text-2xl font-bold text-[#facc15]">
                        ₹{annualSavingInr.toLocaleString()} / yr
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#d9e2dc]">Avoided Grid Emissions</div>
                      <div className="font-mono-tabular text-xl font-bold text-[#86efac]">
                        {annualCo2Kg.toLocaleString()} kg CO2e / yr
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/15">
                      <div>
                        <div className="text-[11px] text-[#d9e2dc]">Monthly kWh Saved</div>
                        <div className="font-mono-tabular text-base font-bold">{totalSavedKwh.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#d9e2dc]">Monthly Water Saved</div>
                        <div className="font-mono-tabular text-base font-bold">{savedKl.toLocaleString()} kL</div>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#d9e2dc]">Waste Diverted / Month</div>
                      <div className="font-mono-tabular text-base font-bold">{divertedKg.toLocaleString()} kg</div>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-white/70 mt-4">
                  Illustrative modeling anchored to ABBS baseline monthly usage & Settings tariff rates.
                </p>
              </div>
            </div>
          )}

          {tab === 'compare' && (
            <div className="grid md:grid-cols-3 gap-4">
              {[
                {
                  title: 'LED Lighting',
                  before: '17,200 kWh / mo (Fluorescent)',
                  after: '14,850 kWh / mo (LED Retrofit)',
                  val: compareLed,
                  set: setCompareLed,
                  color: '#d99b26',
                },
                {
                  title: 'Aerators & Rainwater',
                  before: '228 kL / mo (Open Irrigation)',
                  after: '165 kL / mo (Drip + Aerators)',
                  val: compareWater,
                  set: setCompareWater,
                  color: '#145b68',
                },
                {
                  title: 'Waste Sorting',
                  before: '780 kg / mo Mixed Landfill',
                  after: '270 kg / mo Residual (65% sorted)',
                  val: compareWaste,
                  set: setCompareWaste,
                  color: '#1b4d3a',
                },
              ].map((card) => (
                <div key={card.title} className="bg-white border border-[#d9e2dc] rounded-lg p-4 flex flex-col gap-3">
                  <h3 className="font-pixel-ui text-xs text-[#10201a]">{card.title}</h3>
                  <div className="relative h-24 rounded overflow-hidden border border-[#10201a] bg-[#e5e7eb]">
                    <div className="absolute inset-0 flex items-center justify-center p-2 text-center text-xs font-semibold text-[#52635b]">
                      Before: {card.before}
                    </div>
                    <div
                      className="absolute inset-y-0 left-0 overflow-hidden flex items-center"
                      style={{ width: `${card.val}%`, backgroundColor: card.color }}
                    >
                      <div className="w-60 px-3 text-xs font-semibold text-white">After: {card.after}</div>
                    </div>
                    <div
                      className="absolute inset-y-0 w-1 bg-[#facc15]"
                      style={{ left: `${card.val}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={card.val}
                    onChange={(e) => card.set(Number(e.target.value))}
                    aria-label={`Compare ${card.title} before and after`}
                    className="w-full accent-[#1b4d3a]"
                  />
                  <div className="flex justify-between text-[11px] text-[#52635b]">
                    <span>Before</span>
                    <span>After ({card.val}%)</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'houses' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 text-[#1b4d3a]">
                  <Trophy className="w-4 h-4" />
                  <h3 className="font-pixel-ui text-xs">ABBS Department Sustainability Leaderboard</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRecapScope('ALL')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] border border-[#7d5a12] font-pixel-ui text-[10px] font-bold cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  Semester Recap
                </button>
              </div>
              {[...departments]
                .sort((a, b) => b.points - a.points)
                .map((d, idx) => (
                  <button
                    key={d.code}
                    type="button"
                    onClick={() => setRecapScope(d.code)}
                    className="w-full text-left flex items-center justify-between gap-4 bg-white hover:bg-[#f1f7f3] border border-[#d9e2dc] hover:border-[#1b4d3a] rounded-lg px-4 py-3 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-pixel-title text-xs text-[#d99b26] w-7">#{idx + 1}</span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#10201a] truncate">
                          {d.code} · {d.name}
                        </div>
                        <div className="text-xs text-[#52635b] truncate">
                          {d.head} · {d.focusArea}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-tabular text-sm font-bold text-[#1b4d3a]">
                        {d.points.toLocaleString()} pts
                      </div>
                      <div className="text-[11px] text-[#52635b]">View recap →</div>
                    </div>
                  </button>
                ))}
            </div>
          )}
        </div>
    </EarthPopupFrame>
    {recapScope !== null && (
      <SemesterRecapModal
        open
        onClose={() => setRecapScope(null)}
        initialScope={recapScope}
      />
    )}
    </>
  );
}
