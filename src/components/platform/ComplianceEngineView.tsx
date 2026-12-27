import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { GOV_REFERENCE_SOURCES } from '../../data/govReferences';
import {
  evaluateCampusCompliance,
  exportComplianceDossierCsv,
  exportComplianceDossierPdf,
  loadComplianceSignOffs,
  saveComplianceSignOffs,
  type ClauseStatus,
  type ComplianceFrameworkId,
  type PeriodSignOffRecord,
} from '../../lib/complianceEngine';
import { exportNaacGreenAuditPdf } from '../../lib/exports';

interface ComplianceEngineViewProps {
  coordinatorName: string;
  principalName: string;
  onCoordinatorChange: (name: string) => void;
  onPrincipalChange: (name: string) => void;
}

export function ComplianceEngineView({
  coordinatorName,
  principalName,
  onCoordinatorChange,
  onPrincipalChange,
}: ComplianceEngineViewProps) {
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
    setActiveModule,
    showToast,
  } = useEarthlytics();

  const [selectedFramework, setSelectedFramework] = useState<ComplianceFrameworkId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ClauseStatus | 'all'>('all');
  const [signOffs, setSignOffs] = useState<Record<string, PeriodSignOffRecord>>(loadComplianceSignOffs);
  const [signOffNote, setSignOffNote] = useState('');
  const [exportingNaac, setExportingNaac] = useState(false);

  useEffect(() => {
    saveComplianceSignOffs(signOffs);
  }, [signOffs]);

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

  const currentSignOff = signOffs[evaluation.latestMonth];
  const checksumChangedSinceLock = Boolean(
    currentSignOff && currentSignOff.checksum !== evaluation.checksum
  );

  const visibleClauses = useMemo(() => {
    const base =
      selectedFramework === 'all'
        ? evaluation.frameworks.flatMap((f) => f.clauses.map((c) => ({ ...c, frameworkLabel: f.shortName })))
        : evaluation.frameworks
            .filter((f) => f.id === selectedFramework)
            .flatMap((f) => f.clauses.map((c) => ({ ...c, frameworkLabel: f.shortName })));

    return statusFilter === 'all' ? base : base.filter((c) => c.status === statusFilter);
  }, [evaluation.frameworks, selectedFramework, statusFilter]);

  const handleLockAndSignOff = () => {
    const coord = coordinatorName.trim() || 'Campus Audit Coordinator';
    const approver = principalName.trim() || 'Principal / Head of Institution';
    const record: PeriodSignOffRecord = {
      period: evaluation.latestMonth,
      checksum: evaluation.checksum,
      recordCount: evaluation.metrics.totalLogCount,
      verifiedRecordCount: evaluation.metrics.verifiedLogCount,
      coordinatorName: coord,
      approverName: approver,
      note: signOffNote.trim() || 'Reviewed and frozen for accreditation submission.',
      signedAt: new Date().toISOString(),
    };
    setSignOffs((prev) => ({ ...prev, [evaluation.latestMonth]: record }));
    setSignOffNote('');
    showToast(`Locked compliance baseline for ${evaluation.latestMonth}`);
  };

  const handleUnlock = () => {
    setSignOffs((prev) => {
      const next = { ...prev };
      delete next[evaluation.latestMonth];
      return next;
    });
    showToast(`Unlocked period ${evaluation.latestMonth} for revision`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Export Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52635b] mb-1">
            <span>Audit-Ready Compliance Engine</span>
            <span aria-hidden="true">·</span>
            <span>Period {evaluation.latestMonth}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{evaluation.checksum}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">Compliance &amp; Audit Dossiers</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Track live clause readiness, link source evidence, lock baselines with tamper-evident checksums, and export NAAC, NIRF, ISO 14001 &amp; GHG Protocol packs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportComplianceDossierCsv(evaluation, selectedFramework);
              showToast('Downloaded Compliance Matrix CSV');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Matrix CSV
          </button>
          <button
            type="button"
            onClick={() => {
              exportComplianceDossierPdf({
                evaluation,
                settings,
                selectedFramework,
                signOff: currentSignOff,
                coordinatorName,
                approverName: principalName,
              });
              showToast('Downloaded Framework Compliance Dossier PDF');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Compliance PDF
          </button>
          <button
            type="button"
            disabled={exportingNaac}
            onClick={() => {
              setExportingNaac(true);
              void exportNaacGreenAuditPdf({
                buildings,
                logs,
                tasks,
                interventions,
                settings,
                assumptions: auditAssumptions,
                scope3Mobility,
                ewasteManifests,
                fieldReadings,
                changeRecords,
                coordinatorName,
                principalName,
              })
                .then(() => showToast('Downloaded All-In-One NAAC Criterion 7.1 Dossier PDF'))
                .catch(() => showToast('Could not generate NAAC PDF dossier'))
                .finally(() => setExportingNaac(false));
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            {exportingNaac ? 'Building NAAC...' : 'Turnkey NAAC 7.1 PDF'}
          </button>
        </div>
      </div>

      {/* Top KPI Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Overall Audit Readiness</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {evaluation.overallReadinessPct}%
          </div>
          <div className="text-xs text-[#52635b] mt-1">
            {evaluation.totalPassed}/{evaluation.totalClauses} clauses passing
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Linked Evidence Records</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {evaluation.totalEvidenceItems}
          </div>
          <div className="text-xs text-[#52635b] mt-1">
            {evaluation.metrics.verifiedPct}% core logs verified · {evaluation.metrics.photoEvidenceCount} photo proofs
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">GHG Gross Footprint (Est.)</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {evaluation.ghg.totalGrossTonnes} <span className="text-sm font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-xs text-[#1b4d3a] mt-1 font-mono-tabular">
            -{evaluation.ghg.verifiedAvoidedTonnes} tCO₂e/yr verified reductions
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Baseline Lock Status</div>
          <div className="flex items-center gap-1.5 text-lg font-bold mt-1">
            {currentSignOff && !checksumChangedSinceLock ? (
              <span className="text-[#1b4d3a] inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4" /> Locked
              </span>
            ) : checksumChangedSinceLock ? (
              <span className="text-[#a63d32] inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Modified
              </span>
            ) : (
              <span className="text-[#d99b26] inline-flex items-center gap-1.5">
                <Unlock className="w-4 h-4" /> Draft
              </span>
            )}
          </div>
          <div className="text-xs text-[#52635b] mt-1 truncate">
            {currentSignOff
              ? `Signed by ${currentSignOff.approverName}`
              : 'Ready for coordinator sign-off'}
          </div>
        </div>
      </div>

      {/* Period Lock & Sign-Off Governance Panel */}
      <section
        className={`rounded-xl border p-5 space-y-4 ${
          currentSignOff && !checksumChangedSinceLock
            ? 'bg-[#f1f7f3] border-[#1b4d3a]/40'
            : checksumChangedSinceLock
              ? 'bg-[#fdf3f2] border-[#a63d32]/40'
              : 'bg-white border-[#d9e2dc]'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b4d3a]">
              <ShieldCheck className="w-4 h-4" />
              Tamper-Evident Baseline Sign-Off · Period {evaluation.latestMonth}
            </div>
            <p className="text-xs text-[#52635b] leading-relaxed">
              {checksumChangedSinceLock
                ? `Records changed after ${currentSignOff?.approverName} locked this period. Re-verify and re-sign to update the baseline checksum.`
                : currentSignOff
                  ? `Locked on ${new Date(currentSignOff.signedAt).toLocaleString()} with ${currentSignOff.verifiedRecordCount}/${currentSignOff.recordCount} verified core logs. Note: "${currentSignOff.note}"`
                  : 'Capture reviewer names and generate a cryptographic-style checksum fingerprint embedded inside every exported PDF & CSV dossier.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentSignOff ? (
              <>
                {checksumChangedSinceLock && (
                  <button
                    type="button"
                    onClick={handleLockAndSignOff}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#a63d32] text-white rounded-lg hover:brightness-110 cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5" /> Re-Sign Baseline
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleUnlock}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#10201a] cursor-pointer whitespace-nowrap"
                >
                  <Unlock className="w-3.5 h-3.5" /> Unlock
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleLockAndSignOff}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" /> Sign Off &amp; Lock Period
              </button>
            )}
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#d9e2dc]/70">
          <div>
            <label htmlFor="comp-coord" className="block font-semibold text-[#52635b] mb-1">
              Audit Coordinator Name
            </label>
            <input
              id="comp-coord"
              type="text"
              value={coordinatorName}
              onChange={(e) => onCoordinatorChange(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>
          <div>
            <label htmlFor="comp-principal" className="block font-semibold text-[#52635b] mb-1">
              Principal / Approver Name
            </label>
            <input
              id="comp-principal"
              type="text"
              value={principalName}
              onChange={(e) => onPrincipalChange(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>
          <div>
            <label htmlFor="comp-note" className="block font-semibold text-[#52635b] mb-1">
              Sign-Off / Revision Note
            </label>
            <input
              id="comp-note"
              type="text"
              placeholder="e.g., Ready for IQAC review"
              value={signOffNote}
              onChange={(e) => setSignOffNote(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>
        </div>
      </section>

      {/* Framework Readiness Scorecards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {evaluation.frameworks.map((fw) => {
          const active = selectedFramework === fw.id;
          return (
            <button
              key={fw.id}
              type="button"
              onClick={() => setSelectedFramework(active ? 'all' : fw.id)}
              className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#10201a] text-white border-[#10201a]'
                  : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${active ? 'text-[#facc15]' : 'text-[#1b4d3a]'}`}>
                  {fw.shortName}
                </span>
                <span className="font-mono-tabular text-lg font-bold">{fw.score}%</span>
              </div>
              <div className="text-sm font-bold mt-1.5 leading-snug">{fw.name}</div>
              <div className={`text-xs mt-1 line-clamp-2 ${active ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                {fw.authority}
              </div>
              <div className={`mt-3 h-1.5 rounded-full overflow-hidden ${active ? 'bg-white/15' : 'bg-[#edf2ee]'}`}>
                <div
                  className={active ? 'bg-[#facc15] h-full' : 'bg-[#1b4d3a] h-full'}
                  style={{ width: `${fw.score}%` }}
                />
              </div>
              <div className={`text-[11px] mt-2 font-mono-tabular ${active ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                {fw.passedCount} pass · {fw.partialCount} partial · {fw.gapCount} gap
              </div>
            </button>
          );
        })}
      </div>

      {/* GHG Scope 1 / 2 / 3 Breakdown */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#10201a]">GHG Protocol Inventory Breakdown (Annualized)</h2>
            <p className="text-xs text-[#52635b] mt-0.5">
              Scope 2 uses CEA v21.0 factor ({evaluation.ghg.scope2FactorKgPerKwh} kg CO₂/kWh). Scope 1 is disclosed as a proxy estimate until DG/LPG fuel logs are uploaded.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('carbon_ledger')}
            className="text-xs font-semibold text-[#1b4d3a] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Open Carbon Ledger <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            <div className="text-xs text-[#52635b]">Scope 1 · Direct (Proxy Est.)</div>
            <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
              {evaluation.ghg.scope1Tonnes} tCO₂e/yr
            </div>
            <div className="text-[11px] text-[#52635b] mt-1">Backup DG diesel &amp; LPG proxy</div>
          </div>
          <div className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            <div className="text-xs text-[#52635b]">Scope 2 · Electricity Grid</div>
            <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-1">
              {evaluation.ghg.scope2Tonnes} tCO₂e/yr
            </div>
            <div className="text-[11px] text-[#52635b] mt-1">
              {evaluation.metrics.totalElectricityKwh.toLocaleString()} kWh/mo × 12
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            <div className="text-xs text-[#52635b]">Scope 3 · Commute &amp; Waste</div>
            <div className="font-mono-tabular text-xl font-bold text-[#145b68] mt-1">
              {evaluation.ghg.scope3TotalTonnes} tCO₂e/yr
            </div>
            <div className="text-[11px] text-[#52635b] mt-1">
              {evaluation.ghg.scope3MobilityTonnes}t commute · {evaluation.ghg.scope3WasteTonnes}t waste
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Clause & Evidence Register */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="p-5 border-b border-[#edf2ee] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#10201a]">Clause-by-Clause Evidence Matrix</h2>
            <p className="text-xs text-[#52635b] mt-0.5">
              Click any row&apos;s action link to jump directly to the supporting records, bills, or logs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#f6f8f5] rounded-lg border border-[#d9e2dc]">
              {(['all', 'naac', 'nirf', 'iso14001', 'ghg'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedFramework(id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer uppercase ${
                    selectedFramework === id
                      ? 'bg-[#1b4d3a] text-[#facc15]'
                      : 'text-[#52635b] hover:text-[#10201a]'
                  }`}
                >
                  {id === 'all' ? 'All' : id === 'iso14001' ? 'ISO' : id}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#f6f8f5] rounded-lg border border-[#d9e2dc]">
              {(['all', 'pass', 'partial', 'gap'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer capitalize ${
                    statusFilter === st
                      ? 'bg-[#10201a] text-white'
                      : 'text-[#52635b] hover:text-[#10201a]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-[#edf2ee]">
          {visibleClauses.map((clause) => (
            <div
              key={clause.id}
              className="p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4 hover:bg-[#f9fbf9] transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span
                    className={`font-bold inline-flex items-center gap-1 ${
                      clause.status === 'pass'
                        ? 'text-[#1b4d3a]'
                        : clause.status === 'partial'
                          ? 'text-[#b47409]'
                          : 'text-[#a63d32]'
                    }`}
                  >
                    {clause.status === 'pass' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {clause.status === 'pass'
                      ? 'PASS'
                      : clause.status === 'partial'
                        ? 'NEEDS PROOF'
                        : 'GAP'}
                  </span>
                  <span aria-hidden="true" className="text-[#9db0a5]">·</span>
                  <span className="font-semibold text-[#10201a]">{clause.frameworkLabel}</span>
                  <span aria-hidden="true" className="text-[#9db0a5]">·</span>
                  <span className="font-mono-tabular font-semibold text-[#10201a]">{clause.code}</span>
                  <span aria-hidden="true" className="text-[#9db0a5]">·</span>
                  <span className="font-mono-tabular text-[#52635b]">{clause.score}%</span>
                </div>

                <div className="text-sm font-bold text-[#10201a]">{clause.title}</div>
                <p className="text-xs text-[#52635b]">{clause.requirement}</p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#3b5146] pt-0.5">
                  <span className="font-mono-tabular font-medium">{clause.measuredMetric}</span>
                  <span aria-hidden="true" className="text-[#9db0a5]">|</span>
                  <span>{clause.evidenceSummary}</span>
                </div>

                <div className="text-[11px] text-[#52635b]">
                  Standard: {clause.regulationRef} · Next step: {clause.actionHint}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModule(clause.targetModule)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#d9e2dc] rounded-lg bg-white hover:border-[#1b4d3a] text-[#10201a] cursor-pointer whitespace-nowrap"
              >
                Open Evidence <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {visibleClauses.length === 0 && (
            <div className="p-10 text-center text-xs text-[#52635b]">
              No clauses match this filter combination.
            </div>
          )}
        </div>
      </section>

      {/* Official Citations */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#10201a]">Regulatory &amp; Emission Factor Citations</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {GOV_REFERENCE_SOURCES.map((src) => (
            <a
              key={src.id}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block p-3.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] hover:border-[#1b4d3a] transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#1b4d3a]">
                <span>{src.shortName}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </div>
              <div className="text-xs font-semibold text-[#10201a] mt-1 line-clamp-2">{src.title}</div>
              <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">{src.keyBenchmark}</div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
