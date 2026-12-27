import { useMemo } from 'react';
import { Download, ExternalLink, FileSpreadsheet, FileText, Globe } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { GOV_REFERENCE_SOURCES } from '../../data/govReferences';
import {
  computeChangeDelta,
  computeCompostEnergyImpact,
  computeNormalizedBuildingMetrics,
} from '../../lib/auditWorkflow';
import {
  downloadPlainEnglishReportHtml,
  downloadStandardizedCsv,
  exportAuditExcel,
  exportAuditPdf,
} from '../../lib/exports';

export function SimpleReportPanel() {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    settings,
    changeRecords,
    auditAssumptions,
    showToast,
  } = useEarthlytics();

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);

  const totalE = Math.round(
    latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0)
  );
  const totalW = Math.round(
    latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0)
  );
  const totalS = Math.round(
    latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0)
  );

  const compost = useMemo(
    () => computeCompostEnergyImpact(totalS, auditAssumptions),
    [totalS, auditAssumptions]
  );

  const topBuildings = useMemo(
    () => computeNormalizedBuildingMetrics(buildings, logs, latestMonth, 'occupancy').rows.slice(0, 5),
    [buildings, logs, latestMonth]
  );

  const bMap = useMemo(() => new Map(buildings.map((b) => [b.id, b])), [buildings]);

  const handlePdfDownload = () => {
    exportAuditPdf({
      buildings,
      logs,
      anomalies,
      tasks,
      settings,
      changeRecords,
      assumptions: auditAssumptions,
    });
    showToast('Downloaded Simple PDF Audit Report');
  };

  const handleHtmlDownload = () => {
    downloadPlainEnglishReportHtml({
      settings,
      buildings,
      logs,
      tasks,
      changeRecords,
      assumptions: auditAssumptions,
    });
    showToast('Downloaded Printable Simple HTML Report');
  };

  const handleExcelDownload = async () => {
    try {
      await exportAuditExcel(buildings, logs, tasks, changeRecords, auditAssumptions);
      showToast('Downloaded Standardized Excel Workbook');
    } catch {
      showToast('Could not generate Excel workbook right now');
    }
  };

  const handleCsvDownload = () => {
    downloadStandardizedCsv(buildings, logs);
    showToast('Downloaded Standardized Records CSV');
  };

  return (
    <section
      aria-labelledby="simple-report-heading"
      className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-6"
    >
      {/* Header + Download Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#edf2ee] pb-4">
        <div className="max-w-2xl space-y-1">
          <p className="text-xs font-medium text-[#52635b]">
            Auditable Change Report · {latestMonth} · Demo Evidence (Illustrative)
          </p>
          <h2 id="simple-report-heading" className="text-lg font-bold text-[#10201a]">
            Simple, Understandable Campus Resource Report
          </h2>
          <p className="text-sm text-[#52635b] leading-relaxed">
            Download the report in plain English for principals, students, and sustainability committees.
            Every download includes the before-and-after table, assumptions, and how bio- and
            vermi-composting help conserve energy.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handlePdfDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF Report
          </button>
          <button
            type="button"
            onClick={handleHtmlDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" /> Simple HTML Report
          </button>
          <button
            type="button"
            onClick={handleExcelDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#145b68] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Workbook
          </button>
          <button
            type="button"
            onClick={handleCsvDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#52635b] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> Records CSV
          </button>
        </div>
      </div>

      {/* Mandatory Demo Evidence Banner */}
      <div className="p-4 rounded-lg bg-[#fef9e7] border border-[#e6ad3a]/70 text-xs text-[#4a3208] leading-relaxed">
        <strong>Demo Evidence (Illustrative):</strong> Sample campus readings show one clear baseline,
        corrective actions, and an auditable before-and-after change report. Replace sample figures with
        verified utility bills and weighed waste logs before submitting official institutional filings.
      </div>

      {/* Plain-English Summary Numbers */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
          <div className="text-xs text-[#52635b]">Electricity ({latestMonth})</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {totalE.toLocaleString()} kWh
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            Est. ₹{Math.round(totalE * auditAssumptions.electricityTariffInr).toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
          <div className="text-xs text-[#52635b]">Water ({latestMonth})</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {totalW.toLocaleString()} kL
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            Est. ₹{Math.round(totalW * auditAssumptions.waterTariffInr).toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
          <div className="text-xs text-[#52635b]">Waste ({latestMonth})</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {totalS.toLocaleString()} kg
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">
            {auditAssumptions.compostDiversionTargetPct}% wet waste target
          </div>
        </div>
        <div className="p-4 rounded-lg bg-[#eef6f1] border border-[#b9d7c5]">
          <div className="text-xs text-[#1b4d3a]">Compost Energy Saved</div>
          <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-1">
            {Math.round(compost.annualEnergyEquivalentKwh).toLocaleString()} kWh/yr
          </div>
          <div className="text-[11px] text-[#1b4d3a] mt-1">Bio &amp; vermi loop (eq.)</div>
        </div>
      </div>

      {/* On-screen Before-and-After Summary Table */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-[#10201a]">Before-and-After Results (In Simple Numbers)</h3>
        <div className="overflow-x-auto border border-[#edf2ee] rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-2.5 px-3.5">Action Taken</th>
                <th className="py-2.5 px-3.5 text-right">Before</th>
                <th className="py-2.5 px-3.5 text-right">After</th>
                <th className="py-2.5 px-3.5 text-right">Change</th>
                <th className="py-2.5 px-3.5 text-right">Est. Saving</th>
                <th className="py-2.5 px-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {changeRecords.map((c) => {
                const delta = computeChangeDelta(c, auditAssumptions);
                const code = bMap.get(c.buildingId)?.code ?? c.buildingId.toUpperCase();
                return (
                  <tr key={c.id} className="hover:bg-[#f6f8f5]/60">
                    <td className="py-2.5 px-3.5">
                      <div className="font-semibold text-[#10201a]">
                        {code} · {c.title}
                      </div>
                      <div className="text-[11px] text-[#52635b] mt-0.5">{c.assumptionsNote}</div>
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono-tabular whitespace-nowrap">
                      {c.beforeValue.toLocaleString()} {c.unit}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono-tabular whitespace-nowrap">
                      {c.afterValue.toLocaleString()} {c.unit}
                    </td>
                    <td
                      className={`py-2.5 px-3.5 text-right font-mono-tabular font-bold whitespace-nowrap ${
                        delta.direction === 'improved' ? 'text-[#1b4d3a]' : 'text-[#a63d32]'
                      }`}
                    >
                      {delta.percentChange > 0 ? '+' : ''}
                      {delta.percentChange}%
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono-tabular whitespace-nowrap">
                      ₹{delta.estimatedAnnualCostSavedInr.toLocaleString()}/yr
                    </td>
                    <td className="py-2.5 px-3.5 capitalize text-[#52635b] whitespace-nowrap">
                      {c.status.replace('_', ' ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Included Bio & Vermi Compost Summary Block */}
      <div className="p-4 rounded-lg bg-[#eef6f1] border border-[#b9d7c5] space-y-1.5 text-xs text-[#1f3b2e] leading-relaxed">
        <div className="font-bold text-[#10201a] text-sm">
          Included in Download: How Bio-Compost &amp; Vermi-Compost Help Conserve Energy
        </div>
        <p>
          Every downloadable report explains in plain language how bio-composting (microbes + air) and
          vermi-composting (earthworms) cut energy waste on campus: less diesel garbage truck travel,
          replacing energy-hungry factory chemical fertilizers, shorter garden water-pump runtimes,
          cleaner dry recycling, and cooler shade trees. Using {totalS.toLocaleString()} kg/mo of
          campus waste, composting {Math.round(compost.divertedWetWasteKg).toLocaleString()} kg/mo of
          wet scraps saves an estimated{' '}
          <strong className="font-mono-tabular">
            {Math.round(compost.totalEnergyEquivalentKwh).toLocaleString()} kWh-eq/month
          </strong>{' '}
          (<strong className="font-mono-tabular">
            {Math.round(compost.annualEnergyEquivalentKwh).toLocaleString()} kWh-eq/year
          </strong>
          ).
        </p>
      </div>

      {/* Quick Top Hotspots Preview */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-[#10201a]">
          Top Buildings by Intensity ({latestMonth}, per person)
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          {topBuildings.map((b) => (
            <div key={b.code} className="p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
              <div className="font-mono-tabular font-bold text-[#10201a]">{b.code}</div>
              <div className="text-[11px] text-[#52635b] truncate">{b.shortName}</div>
              <div className="font-mono-tabular font-semibold text-[#1b4d3a] mt-1">
                {b.electricityIntensity} kWh/person
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* Official Government Sources Strip */}
      <div className="pt-4 border-t border-[#edf2ee] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#10201a]">
            Official Government Sources &amp; Standards (Included in Downloads)
          </h3>
          <span className="text-[11px] text-[#52635b]">Direct links open official portals</span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {GOV_REFERENCE_SOURCES.map((src) => (
            <a
              key={src.id}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] hover:border-[#1b4d3a] transition-colors flex flex-col justify-between gap-1.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#10201a]">{src.shortName}</span>
                  <ExternalLink className="w-3 h-3 text-[#1b4d3a] shrink-0" />
                </div>
                <div className="text-[11px] text-[#52635b] mt-0.5 line-clamp-2">{src.title}</div>
              </div>
              <div className="text-[11px] font-mono-tabular font-semibold text-[#1b4d3a]">
                {src.keyBenchmark}
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
