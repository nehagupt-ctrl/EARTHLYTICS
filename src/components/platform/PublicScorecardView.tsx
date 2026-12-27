import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Copy,
  Droplets,
  ExternalLink,
  Leaf,
  Lock,
  Printer,
  Recycle,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import {
  evaluateCampusCompliance,
  loadComplianceSignOffs,
} from '../../lib/complianceEngine';
import { GOV_CALCULATION_CONSTANTS } from '../../data/govReferences';
import { computeBuildingGreenGrade } from '../../lib/campusExperience';
import { buildCampusImpactReceipts, computeSolarAndRainAutopilot } from '../../lib/impactReceipts';
import { computeEwasteTotals, computeMobilityTotals } from '../../lib/scope3';
import { useBengaluruWeather } from '../../hooks/useBengaluruWeather';
import { ImpactReceiptsStrip } from '../ImpactReceiptsStrip';
import { LivePulsePanel } from '../LivePulsePanel';
import { GreenCertificateModal } from './GreenCertificateModal';

const POWERDOWN_STORAGE_KEY = 'earthlytics_powerdown_history_v1';

interface PowerDownSummaryRecord {
  id: string;
  departmentCode: string;
  savedKwh: number;
  savedInr: number;
  savedCo2Kg: number;
}

function loadPowerDownTotals(): { runs: number; kwh: number; co2Kg: number; inr: number } {
  try {
    const raw = window.localStorage.getItem(POWERDOWN_STORAGE_KEY);
    if (!raw) return { runs: 0, kwh: 0, co2Kg: 0, inr: 0 };
    const parsed = JSON.parse(raw) as PowerDownSummaryRecord[];
    if (!Array.isArray(parsed)) return { runs: 0, kwh: 0, co2Kg: 0, inr: 0 };
    return {
      runs: parsed.length,
      kwh: Number(parsed.reduce((s, r) => s + (Number(r.savedKwh) || 0), 0).toFixed(1)),
      co2Kg: Number(parsed.reduce((s, r) => s + (Number(r.savedCo2Kg) || 0), 0).toFixed(1)),
      inr: Math.round(parsed.reduce((s, r) => s + (Number(r.savedInr) || 0), 0)),
    };
  } catch {
    return { runs: 0, kwh: 0, co2Kg: 0, inr: 0 };
  }
}

export interface PublicScorecardViewProps {
  standalone?: boolean;
  isPublicOnly?: boolean;
  onExitStandalone?: () => void;
}

export function PublicScorecardView({
  standalone = false,
  isPublicOnly = false,
  onExitStandalone,
}: PublicScorecardViewProps) {
  const {
    buildings,
    logs,
    anomalies,
    spotIssues,
    tasks,
    interventions,
    changeRecords,
    fieldReadings,
    scope3Mobility,
    ewasteManifests,
    occupancyPeriods,
    settings,
    auditAssumptions,
    departmentLeaderboard,
    setActiveModule,
    showToast,
  } = useEarthlytics();
  const { data: liveWeather } = useBengaluruWeather();
  const readOnlyPublic =
    isPublicOnly ||
    (() => {
      try {
        return new URLSearchParams(window.location.search).get('public') === '1';
      } catch {
        return false;
      }
    })();
  const { t } = useTranslation();

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [certOpen, setCertOpen] = useState(false);

  const evaluation = useMemo(
    () =>
      evaluateCampusCompliance({
        buildings,
        logs,
        anomalies,
        tasks,
        interventions,
        changeRecords,
        fieldReadings,
        scope3Mobility,
        ewasteManifests,
        occupancyPeriods,
        settings,
        assumptions: auditAssumptions,
      }),
    [
      anomalies,
      auditAssumptions,
      buildings,
      changeRecords,
      ewasteManifests,
      fieldReadings,
      interventions,
      logs,
      occupancyPeriods,
      scope3Mobility,
      settings,
      tasks,
    ]
  );

  const signOff = useMemo(() => {
    const all = loadComplianceSignOffs();
    return all[evaluation.latestMonth];
  }, [evaluation.latestMonth]);

  const isLockedIntact = Boolean(signOff && signOff.checksum === evaluation.checksum);
  const powerDownStats = useMemo(() => loadPowerDownTotals(), []);

  const provenanceCounts = useMemo(() => {
    const core = buildings.filter((b) => !b.isConcept && !b.isNearCampusRef).length;
    const refs = buildings.filter((b) => b.isNearCampusRef).length;
    const concepts = buildings.filter((b) => b.isConcept).length;
    return { core, refs, concepts };
  }, [buildings]);

  const verifiedInterventions = useMemo(
    () =>
      interventions.filter(
        (i) => i.status === 'verified' || i.verificationStatus === 'verified'
      ),
    [interventions]
  );

  const topDepartments = useMemo(
    () => [...departmentLeaderboard].sort((a, b) => b.livePoints - a.livePoints).slice(0, 3),
    [departmentLeaderboard]
  );

  const blockGrades = useMemo(
    () =>
      buildings
        .filter((b) => !b.isConcept)
        .map((building) =>
          computeBuildingGreenGrade({ building, logs, anomalies, spotIssues })
        ),
    [buildings, logs, anomalies, spotIssues]
  );

  const weatherAutopilot = useMemo(
    () => (liveWeather ? computeSolarAndRainAutopilot(liveWeather, buildings) : null),
    [liveWeather, buildings]
  );

  const mobilitySummary = useMemo(
    () => computeMobilityTotals(scope3Mobility),
    [scope3Mobility]
  );

  const ewasteSummary = useMemo(
    () => computeEwasteTotals(ewasteManifests),
    [ewasteManifests]
  );

  const impactReceipts = useMemo(
    () =>
      buildCampusImpactReceipts({
        buildings,
        logs,
        interventions,
        extraSolarKwh: weatherAutopilot?.expectedTodayPvKwh ?? 0,
        extraRainLiters: weatherAutopilot?.harvestableRainLiters ?? 0,
      }),
    [buildings, logs, interventions, weatherAutopilot]
  );

  const publicUrl = useMemo(() => {
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set('public', '1');
    return url.toString();
  }, []);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(publicUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#10201a', light: '#ffffff' },
    })
      .then((data) => {
        if (active) setQrDataUrl(data);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [publicUrl]);

  useEffect(() => {
    if (!readOnlyPublic || typeof document === 'undefined') return;
    const prevTitle = document.title;
    const descEl = document.querySelector('meta[name="description"]');
    const prevDesc = descEl?.getAttribute('content') ?? null;
    document.title = `${settings.campusName} — Public Green Report Card | Earthlytics`;
    if (descEl) {
      descEl.setAttribute(
        'content',
        `Verified read-only sustainability scorecard for ${settings.campusName}: Green Grades, solar offset, rainwater harvest, and Scope 3 savings.`
      );
    }
    return () => {
      document.title = prevTitle;
      if (descEl && prevDesc !== null) {
        descEl.setAttribute('content', prevDesc);
      }
    };
  }, [readOnlyPublic, settings.campusName]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      showToast(t('scorecard.copiedToast'));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(t('scorecard.copyError'));
    }
  };

  const openStandalonePreview = () => {
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set('public', '1');
    window.history.replaceState({}, '', url.toString());
    window.location.reload();
  };

  const lpcdNorm = GOV_CALCULATION_CONSTANTS.cpheeoDayCollegeLpcd;
  const epiBand =
    evaluation.metrics.annualEpiKwhPerSqm <= 65
      ? 'Low Intensity'
      : evaluation.metrics.annualEpiKwhPerSqm <= 110
        ? 'Moderate'
        : 'Above Benchmark';

  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className={standalone ? 'min-h-screen bg-[#f6f8f5] text-[#10201a]' : 'space-y-6'}>
      <div className={standalone ? 'max-w-6xl mx-auto px-5 sm:px-8 py-8 space-y-6' : 'space-y-6'}>
        {/* Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2 text-xs text-[#52635b]">
            {standalone && onExitStandalone && !readOnlyPublic ? (
              <button
                type="button"
                onClick={onExitStandalone}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] font-semibold hover:border-[#1b4d3a] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> {t('scorecard.openPlatform')}
              </button>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-[#1b4d3a]" />
                <span>
                  {readOnlyPublic
                    ? 'Read-Only Public Green Report Card'
                    : t('scorecard.portalLabel')}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCertOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-semibold hover:bg-[#143b2c] cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" /> {t('scorecard.certificateBtn')}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
            >
              {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-[#1b4d3a]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t('scorecard.copiedLink') : t('scorecard.copyLink')}
            </button>
            {!standalone && !readOnlyPublic && (
              <button
                type="button"
                onClick={openStandalonePreview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" /> {t('scorecard.previewPublic')}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold hover:bg-[#1b4d3a] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> {t('scorecard.printScorecard')}
            </button>
          </div>
        </div>

        {/* Masthead Hero */}
        <section className="bg-[#10201a] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#facc15]">
              {t('scorecard.kicker')}
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
              {settings.campusName}
            </h1>
            <p className="text-sm text-[#d9e2dc]">
              {t('scorecard.metaLine', {
                location: settings.location,
                year: settings.academicYear,
                month: evaluation.latestMonth,
              })}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[#d9e2dc]">
              <span className="inline-flex items-center gap-1.5 text-[#d9f99d] font-medium">
                {isLockedIntact ? (
                  <>
                    <Lock className="w-3.5 h-3.5" /> {t('scorecard.signedOff', { name: signOff?.approverName })}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#facc15]" /> {t('scorecard.liveSnapshot')}
                  </>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#b8c7be]">
                {t('scorecard.checksum', { checksum: evaluation.checksum })}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t('scorecard.verifiedLogs', { pct: evaluation.metrics.verifiedPct })}</span>
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <div className="text-center">
              <div className="text-[11px] uppercase tracking-wider text-[#9db0a5]">
                {t('scorecard.overallReadiness')}
              </div>
              <div className="font-mono-tabular text-5xl font-bold text-[#facc15] leading-none mt-1">
                {evaluation.overallReadinessPct}%
              </div>
              <div className="text-[11px] text-[#d9e2dc] mt-1">
                {t('scorecard.clausesPass', { passed: evaluation.totalPassed, total: evaluation.totalClauses })}
              </div>
            </div>

            {qrDataUrl && (
              <div className="bg-white p-2 rounded-xl text-center shrink-0">
                <img
                  src={qrDataUrl}
                  alt="QR code to open Public Green Campus Scorecard"
                  className="w-24 h-24 block"
                />
                <div className="text-[9px] font-bold text-[#10201a] mt-1 tracking-wide">
                  {t('scorecard.scanLiveCard')}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Core Sustainability KPI Grid */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Zap className="w-3.5 h-3.5 text-[#d99b26]" /> {t('scorecard.kpiElectricity')}
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {evaluation.metrics.annualEpiKwhPerSqm}{' '}
              <span className="text-xs font-medium text-[#52635b]">kWh/m²/yr</span>
            </div>
            <div className="text-xs text-[#52635b]">
              {evaluation.metrics.totalElectricityKwh.toLocaleString()} kWh/mo · {epiBand}
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Droplets className="w-3.5 h-3.5 text-[#145b68]" /> {t('scorecard.kpiWater')}
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {Math.round(evaluation.metrics.waterLpcd)}{' '}
              <span className="text-xs font-medium text-[#52635b]">LPCD</span>
            </div>
            <div className="text-xs text-[#52635b]">
              {evaluation.metrics.totalWaterKl.toLocaleString()} kL/mo · IS 1172 norm {lpcdNorm} LPCD
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Recycle className="w-3.5 h-3.5 text-[#1b4d3a]" /> {t('scorecard.kpiWaste')}
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {settings.wasteRecyclingTargetPct}%{' '}
              <span className="text-xs font-medium text-[#52635b]">{t('scorecard.targetLabel')}</span>
            </div>
            <div className="text-xs text-[#52635b]">
              {evaluation.metrics.totalWasteKg.toLocaleString()} kg/mo · {evaluation.metrics.ewasteCertifiedPct}% Form-6 certified
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Leaf className="w-3.5 h-3.5 text-[#1b4d3a]" /> {t('scorecard.kpiGhg')}
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {evaluation.ghg.totalGrossTonnes}{' '}
              <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
            </div>
            <div className="text-xs text-[#1b4d3a] font-medium">
              {t('scorecard.verifiedReductions', { tonnes: evaluation.ghg.verifiedAvoidedTonnes })}
            </div>
          </div>
        </section>

        {/* Everyday Impact Receipts */}
        <ImpactReceiptsStrip receipts={impactReceipts} />

        {/* Solar Offset, Rainwater Harvest & Scope 3 Savings */}
        <section className="grid md:grid-cols-3 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Sun className="w-3.5 h-3.5 text-[#d99b26]" /> Solar PV Offset
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {weatherAutopilot
                ? `${weatherAutopilot.expectedTodayPvKwh.toLocaleString()} kWh`
                : '215 kWh'}
            </div>
            <div className="text-xs text-[#52635b]">
              {weatherAutopilot
                ? `Expected today (${weatherAutopilot.liveSolarKw} kW live · ${liveWeather?.cloudCoverPct ?? 0}% cloud cover)`
                : 'Reference 50 kWp rooftop PV daily estimate'}
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Droplets className="w-3.5 h-3.5 text-[#145b68]" /> Rainwater Harvest Potential
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {weatherAutopilot
                ? `${weatherAutopilot.harvestableRainLiters.toLocaleString()} L`
                : '0 L'}
            </div>
            <div className="text-xs text-[#52635b]">
              {weatherAutopilot
                ? `${liveWeather?.todayRainMm.toFixed(1) ?? '0.0'} mm rain forecast across ${weatherAutopilot.catchmentAreaSqm.toLocaleString()} m² roofs`
                : 'Updated live from Andrahalli weather feed'}
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Leaf className="w-3.5 h-3.5 text-[#1b4d3a]" /> Scope 3 Avoided Emissions
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a]">
              {(mobilitySummary.annualAvoidedVsIceKgCo2 / 1000).toFixed(1)}{' '}
              <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
            </div>
            <div className="text-xs text-[#52635b]">
              {mobilitySummary.cleanTransitSharePct}% clean commute · {ewasteSummary.certifiedRecycledKg} kg certified e-waste
            </div>
          </div>
        </section>

        {/* Per-Block Verified Green Grades */}
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#10201a]">
                Verified Block-by-Block Green Grades
              </h2>
              <p className="text-xs text-[#52635b]">
                Live efficiency grades across ABBS Bengaluru academic, admin, and facility blocks
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-mono-tabular text-[#1b4d3a] font-semibold">
                {blockGrades.length} verified blocks
              </span>
              <a
                href="/?module=campus_3d"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10201a] text-[#facc15] text-[11px] font-bold hover:bg-[#1b4d3a] transition-colors print:hidden"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Explore Live 3D X-Ray
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {blockGrades.map((bg) => (
              <div
                key={bg.buildingId}
                className="rounded-xl border border-[#d9e2dc] bg-[#f6f8f5] p-3.5 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[10px] font-bold text-[#52635b]">
                    {bg.code}
                  </span>
                  <span
                    className={`font-mono-tabular text-sm font-bold px-2 py-0.5 rounded-md ${
                      bg.grade.startsWith('A')
                        ? 'bg-[#1b4d3a] text-[#facc15]'
                        : bg.grade === 'B'
                          ? 'bg-[#145b68] text-white'
                          : 'bg-[#d99b26] text-[#10201a]'
                    }`}
                  >
                    {bg.grade}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-bold text-[#10201a] truncate">{bg.shortName}</div>
                  <div className="text-[11px] text-[#52635b] mt-0.5">{bg.score}/100 · {bg.statusNote}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Live Interactive Audience Spot & Pledge Pulse */}
        <LivePulsePanel
          buildingCodes={blockGrades.map((bg) => bg.code.toUpperCase())}
          defaultBuildingCode={blockGrades[0]?.code.toUpperCase()}
        />

        {/* Framework Progress + Student Action */}
        <div className="grid lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#10201a]">
                  {t('scorecard.accreditationTitle')}
                </h2>
                <p className="text-xs text-[#52635b]">
                  {t('scorecard.accreditationSub')}
                </p>
              </div>
              {!standalone && !readOnlyPublic && (
                <button
                  type="button"
                  onClick={() => setActiveModule('reports')}
                  className="text-xs font-semibold text-[#1b4d3a] hover:underline cursor-pointer print:hidden"
                >
                  {t('scorecard.openCompliance')}
                </button>
              )}
            </div>

            <div className="space-y-4">
              {evaluation.frameworks.map((fw) => (
                <div key={fw.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[#10201a]">{fw.shortName}</span>
                      <span className="text-[#52635b] ml-2">{fw.authority}</span>
                    </div>
                    <div className="font-mono-tabular font-bold text-[#1b4d3a]">
                      {fw.score}% · {fw.passedCount}/{fw.totalClauses} pass
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#e6ece8] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        fw.score >= 75
                          ? 'bg-[#1b4d3a]'
                          : fw.score >= 55
                            ? 'bg-[#d99b26]'
                            : 'bg-[#a63d32]'
                      }`}
                      style={{ width: `${Math.min(100, fw.score)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#52635b]">
                    {fw.totalEvidenceCount} documented evidence records · {fw.partialCount} partial · {fw.gapCount} gap
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#10201a] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#d99b26]" />
                {t('scorecard.studentImpactTitle')}
              </h2>
              <p className="text-xs text-[#52635b] mt-0.5">
                {t('scorecard.studentImpactSub')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#f1f7f3] border border-[#dce8e0]">
                <div className="text-[11px] text-[#52635b]">{t('scorecard.cleanCommute')}</div>
                <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-0.5">
                  {evaluation.metrics.cleanTransitSharePct}%
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f1f7f3] border border-[#dce8e0]">
                <div className="text-[11px] text-[#52635b]">{t('scorecard.powerDownRuns')}</div>
                <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-0.5">
                  {powerDownStats.runs}{' '}
                  <span className="text-[11px] font-medium text-[#52635b]">
                    ({powerDownStats.kwh} kWh)
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#52635b]">{t('scorecard.topDepartments')}</div>
              {topDepartments.map((dept, index) => (
                <div
                  key={dept.code}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#f6f8f5] border border-[#edf2ee] text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded bg-[#10201a] text-[#facc15] font-mono-tabular text-[10px] font-bold flex items-center justify-center shrink-0">
                      {index + 1}
                    </span>
                    <div className="truncate">
                      <span className="font-bold text-[#10201a]">{dept.name}</span>
                      <span className="text-[#52635b] ml-1.5">({dept.code})</span>
                    </div>
                  </div>
                  <div className="font-mono-tabular font-bold text-[#1b4d3a] shrink-0">
                    {dept.livePoints.toLocaleString()} pts
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Verified Projects & Data Provenance */}
        <div className="grid lg:grid-cols-12 gap-5">
          <section className="lg:col-span-8 bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#10201a]">
              {t('scorecard.verifiedInterventions')}
            </h2>
            {verifiedInterventions.length === 0 ? (
              <p className="text-xs text-[#52635b]">
                {t('scorecard.noInterventions')}
              </p>
            ) : (
              <div className="divide-y divide-[#edf2ee]">
                {verifiedInterventions.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#10201a]">{item.title}</div>
                      <div className="text-[#52635b] mt-0.5">
                        {item.buildingId.toUpperCase()} · {item.beforeMetric} → {item.afterMetric}
                      </div>
                    </div>
                    <div className="text-right font-mono-tabular shrink-0">
                      <div className="font-bold text-[#1b4d3a]">
                        ₹{item.annualSavingInr.toLocaleString()}/yr
                      </div>
                      <div className="text-[11px] text-[#52635b]">
                        -{(item.co2SavedKg / 1000).toFixed(2)} tCO₂e/yr
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-4 bg-[#f1f7f3] border border-[#dce8e0] rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-bold text-[#10201a]">{t('scorecard.transparencyTitle')}</h2>
            <p className="text-xs text-[#3b5146] leading-relaxed">
              {t('scorecard.transparencyBody')}
            </p>
            <dl className="space-y-2 text-xs pt-1">
              <div className="flex justify-between">
                <dt className="text-[#52635b]">{t('scorecard.activeBlocks')}</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {provenanceCounts.core}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">{t('scorecard.nearCampusRef')}</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {provenanceCounts.refs}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">{t('scorecard.conceptStations')}</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {provenanceCounts.concepts}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">{t('scorecard.gridFactor')}</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {evaluation.ghg.scope2FactorKgPerKwh} kg/kWh
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">{t('scorecard.photoProofs')}</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {evaluation.metrics.photoEvidenceCount}
                </dd>
              </div>
            </dl>
            <div className="pt-2 border-t border-[#d3e1d8] text-[11px] text-[#52635b]">
              {t('scorecard.publishedLine', { date: generatedDate })}
            </div>
          </section>
        </div>
      </div>

      <GreenCertificateModal open={certOpen} onClose={() => setCertOpen(false)} />
    </div>
  );
}
