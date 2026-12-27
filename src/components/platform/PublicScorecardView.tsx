import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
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
  Trophy,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import {
  evaluateCampusCompliance,
  loadComplianceSignOffs,
} from '../../lib/complianceEngine';
import { GOV_CALCULATION_CONSTANTS } from '../../data/govReferences';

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
  onExitStandalone?: () => void;
}

export function PublicScorecardView({
  standalone = false,
  onExitStandalone,
}: PublicScorecardViewProps) {
  const {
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
    auditAssumptions,
    departmentLeaderboard,
    setActiveModule,
    showToast,
  } = useEarthlytics();

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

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

  const publicUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('scorecard', '1');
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

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      showToast('Public Scorecard link copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy link automatically');
    }
  };

  const openStandalonePreview = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('scorecard', '1');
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
            {standalone && onExitStandalone ? (
              <button
                type="button"
                onClick={onExitStandalone}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] font-semibold hover:border-[#1b4d3a] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Open Platform
              </button>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-[#1b4d3a]" />
                <span>External Transparency Portal · Read-Only Public Summary</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
            >
              {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-[#1b4d3a]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied Link' : 'Copy Public Link'}
            </button>
            {!standalone && (
              <button
                type="button"
                onClick={openStandalonePreview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Preview Public View
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold hover:bg-[#1b4d3a] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print Scorecard
            </button>
          </div>
        </div>

        {/* Masthead Hero */}
        <section className="bg-[#10201a] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#facc15]">
              Public Green Campus &amp; NAAC 7.1 Scorecard
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
              {settings.campusName}
            </h1>
            <p className="text-sm text-[#d9e2dc]">
              {settings.location} · Academic Year {settings.academicYear} · Reporting Period {evaluation.latestMonth}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[#d9e2dc]">
              <span className="inline-flex items-center gap-1.5 text-[#d9f99d] font-medium">
                {isLockedIntact ? (
                  <>
                    <Lock className="w-3.5 h-3.5" /> Period Signed Off ({signOff?.approverName})
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#facc15]" /> Live Audited Snapshot
                  </>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#b8c7be]">
                Checksum {evaluation.checksum}
              </span>
              <span aria-hidden="true">·</span>
              <span>{evaluation.metrics.verifiedPct}% verified meter logs</span>
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <div className="text-center">
              <div className="text-[11px] uppercase tracking-wider text-[#9db0a5]">
                Overall Readiness
              </div>
              <div className="font-mono-tabular text-5xl font-bold text-[#facc15] leading-none mt-1">
                {evaluation.overallReadinessPct}%
              </div>
              <div className="text-[11px] text-[#d9e2dc] mt-1">
                {evaluation.totalPassed}/{evaluation.totalClauses} clauses pass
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
                  SCAN LIVE CARD
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Core Sustainability KPI Grid */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Zap className="w-3.5 h-3.5 text-[#d99b26]" /> Electricity &amp; EPI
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
              <Droplets className="w-3.5 h-3.5 text-[#145b68]" /> Per-Capita Water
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
              <Recycle className="w-3.5 h-3.5 text-[#1b4d3a]" /> Waste &amp; E-Waste
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {settings.wasteRecyclingTargetPct}%{' '}
              <span className="text-xs font-medium text-[#52635b]">target</span>
            </div>
            <div className="text-xs text-[#52635b]">
              {evaluation.metrics.totalWasteKg.toLocaleString()} kg/mo · {evaluation.metrics.ewasteCertifiedPct}% Form-6 certified
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
              <Leaf className="w-3.5 h-3.5 text-[#1b4d3a]" /> Annual GHG Footprint
            </div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a]">
              {evaluation.ghg.totalGrossTonnes}{' '}
              <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
            </div>
            <div className="text-xs text-[#1b4d3a] font-medium">
              -{evaluation.ghg.verifiedAvoidedTonnes} tCO₂e/yr verified reductions
            </div>
          </div>
        </section>

        {/* Framework Progress + Student Action */}
        <div className="grid lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#10201a]">
                  Accreditation &amp; Standards Readiness
                </h2>
                <p className="text-xs text-[#52635b]">
                  Live clause-level scoring evaluated from verified campus audit logs and evidence.
                </p>
              </div>
              {!standalone && (
                <button
                  type="button"
                  onClick={() => setActiveModule('reports')}
                  className="text-xs font-semibold text-[#1b4d3a] hover:underline cursor-pointer print:hidden"
                >
                  Open Compliance Engine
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
                Student &amp; Department Impact
              </h2>
              <p className="text-xs text-[#52635b] mt-0.5">
                Community participation across green challenges and eco check-ins.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#f1f7f3] border border-[#dce8e0]">
                <div className="text-[11px] text-[#52635b]">Clean Commute Share</div>
                <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-0.5">
                  {evaluation.metrics.cleanTransitSharePct}%
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f1f7f3] border border-[#dce8e0]">
                <div className="text-[11px] text-[#52635b]">Power-Down Runs</div>
                <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-0.5">
                  {powerDownStats.runs}{' '}
                  <span className="text-[11px] font-medium text-[#52635b]">
                    ({powerDownStats.kwh} kWh)
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#52635b]">Top Green Departments</div>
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
              Verified Campus Interventions
            </h2>
            {verifiedInterventions.length === 0 ? (
              <p className="text-xs text-[#52635b]">
                Completed retrofits appear here once verified by faculty with post-action meter logs.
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
            <h2 className="text-sm font-bold text-[#10201a]">Data Transparency &amp; Scope</h2>
            <p className="text-xs text-[#3b5146] leading-relaxed">
              This public scorecard separates active metered campus blocks from reference and concept stations so reviewers can verify every figure with confidence.
            </p>
            <dl className="space-y-2 text-xs pt-1">
              <div className="flex justify-between">
                <dt className="text-[#52635b]">Active metered blocks</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {provenanceCounts.core}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">Near-campus ref (Hostel)</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {provenanceCounts.refs}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">Concept stations (excluded)</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {provenanceCounts.concepts}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">Grid emission factor</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {evaluation.ghg.scope2FactorKgPerKwh} kg/kWh
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52635b]">Evidence photo proofs</dt>
                <dd className="font-mono-tabular font-bold text-[#10201a]">
                  {evaluation.metrics.photoEvidenceCount}
                </dd>
              </div>
            </dl>
            <div className="pt-2 border-t border-[#d3e1d8] text-[11px] text-[#52635b]">
              Published {generatedDate} · Methodology references: CEA v21.0, BEE ECBC, CPHEEO IS 1172, CPCB SWM 2026.
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
