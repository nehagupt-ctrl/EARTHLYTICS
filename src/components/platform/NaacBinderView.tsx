import { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Download,
  FileText,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { buildSignedAuditBundle } from '../../lib/advancedAnalytics';

interface CriterionCheck {
  code: string;
  title: string;
  status: 'ready' | 'partial' | 'gap';
  evidenceSummary: string;
  gapAction: string;
}

export function NaacBinderView() {
  const {
    settings,
    buildings,
    logs,
    fieldReadings,
    anomalies,
    tasks,
    changeRecords,
    user,
    showToast,
  } = useEarthlytics();

  const [compiling, setCompiling] = useState(false);
  const [includeAnomalies, setIncludeAnomalies] = useState(true);
  const [includeTasks, setIncludeTasks] = useState(true);
  const [includeChanges, setIncludeChanges] = useState(true);
  const [preparedFor, setPreparedFor] = useState('NAAC Peer Team & NIRF Sustainability Cell');

  const approvedReadings = useMemo(
    () => fieldReadings.filter((r) => r.approvalStatus === 'approved'),
    [fieldReadings]
  );
  const photoProofReadings = useMemo(
    () => fieldReadings.filter((r) => r.hasPhotoProof),
    [fieldReadings]
  );
  const openHighAnomalies = useMemo(
    () => anomalies.filter((a) => a.status !== 'resolved' && a.severity === 'high'),
    [anomalies]
  );

  const criteria = useMemo<CriterionCheck[]>(() => {
    const elecCount = logs.filter((l) => l.resource === 'electricity').length;
    const waterCount = logs.filter((l) => l.resource === 'water').length;
    const wasteCount = logs.filter((l) => l.resource === 'waste').length;

    return [
      {
        code: 'NAAC 7.1.2',
        title: 'Alternate Energy & Energy Conservation',
        status: elecCount >= 6 && changeRecords.length >= 1 ? 'ready' : 'partial',
        evidenceSummary: `${elecCount} electricity readings logged across ${buildings.filter((b) => !b.isConcept).length} blocks · ${changeRecords.filter((c) => c.resource === 'electricity').length} documented intervention(s).`,
        gapAction: elecCount < 6 ? 'Log at least 6 monthly electricity records.' : 'Ready for dossier export.',
      },
      {
        code: 'NAAC 7.1.3',
        title: 'Degradable & Non-Degradable Waste Management',
        status: wasteCount >= 4 ? 'ready' : wasteCount > 0 ? 'partial' : 'gap',
        evidenceSummary: `${wasteCount} waste records · recycling/compost target set to ${settings.wasteRecyclingTargetPct}%.`,
        gapAction: wasteCount < 4 ? 'Add monthly wet/dry waste logs for CAF and HST.' : 'Ready for dossier export.',
      },
      {
        code: 'NAAC 7.1.4',
        title: 'Water Conservation & Rainwater Facilities',
        status: waterCount >= 6 ? 'ready' : 'partial',
        evidenceSummary: `${waterCount} water audit logs · borehole/tanker baseline tracked.`,
        gapAction: waterCount < 6 ? 'Upload monthly BWSSB / sump water readings.' : 'Ready for dossier export.',
      },
      {
        code: 'NAAC 7.1.6',
        title: 'Quality Audits on Environment & Energy',
        status: approvedReadings.length >= 2 && photoProofReadings.length >= 1 ? 'ready' : 'partial',
        evidenceSummary: `${approvedReadings.length} approved field readings · ${photoProofReadings.length} photo-verified meter logs.`,
        gapAction: photoProofReadings.length === 0 ? 'Capture at least one photo-verified meter proof via QR Field Logging.' : 'Ready for dossier export.',
      },
      {
        code: 'NIRF SDG',
        title: 'Open High-Severity Anomalies Closure',
        status: openHighAnomalies.length === 0 ? 'ready' : 'gap',
        evidenceSummary: `${openHighAnomalies.length} unresolved high-severity anomaly alert(s) · ${tasks.filter((t) => t.status === 'completed').length}/${tasks.length} tasks closed.`,
        gapAction: openHighAnomalies.length > 0 ? 'Resolve or attach corrective actions for open high-severity alerts before peer visit.' : 'All high-severity items closed.',
      },
    ];
  }, [logs, buildings, changeRecords, settings.wasteRecyclingTargetPct, approvedReadings.length, photoProofReadings.length, openHighAnomalies.length, tasks]);

  const readinessScore = Math.round(
    (criteria.reduce((sum, c) => sum + (c.status === 'ready' ? 1 : c.status === 'partial' ? 0.5 : 0), 0) /
      criteria.length) *
      100
  );

  const handleCompilePdf = async () => {
    setCompiling(true);
    try {
      const signed = await buildSignedAuditBundle({
        campusName: settings.campusName,
        academicYear: settings.academicYear,
        preparedBy: user?.displayName || user?.email || 'ABBS Audit Coordinator',
        buildings,
        logs,
        fieldReadings,
        anomalies,
        tasks,
        changeRecords,
        settings,
      });

      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      let y = 56;

      // Cover Page
      doc.setFillColor(16, 32, 26);
      doc.rect(0, 0, pageW, 240, 'F');
      doc.setTextColor(250, 204, 21);
      doc.setFontSize(11);
      doc.text('EARTHLYTICS · EVIDENCE BINDER DOSSIER', 44, 68);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(26);
      doc.text(settings.campusName, 44, 114);
      doc.setFontSize(14);
      doc.setTextColor(209, 250, 229);
      doc.text(`NAAC / NIRF Campus Sustainability Binder · AY ${settings.academicYear}`, 44, 148);
      doc.setFontSize(10);
      doc.text(`Prepared for: ${preparedFor}`, 44, 182);
      doc.text(`Generated: ${new Date().toLocaleString()}   |   Bundle ID: ${signed.bundleId}`, 44, 202);

      // Table of Contents
      y = 285;
      doc.setTextColor(16, 32, 26);
      doc.setFontSize(15);
      doc.text('Table of Contents & Readiness', 44, y);
      y += 22;
      doc.setFontSize(10);
      const tocLines = [
        `1. NAAC Criterion Matrix & Gap Checklist (Score: ${readinessScore}%)`,
        `2. Campus Building & Audit Totals (${buildings.filter((b) => !b.isConcept).length} Blocks)`,
        includeChanges ? `3. Verified Before/After Conservation Interventions (${changeRecords.length})` : '',
        includeAnomalies ? `4. Anomaly Alerts & Escalation Register (${anomalies.length})` : '',
        includeTasks ? `5. Conservation Task Execution Log (${tasks.length})` : '',
        '6. Cryptographic SHA-256 Integrity Attestation',
      ].filter(Boolean);
      tocLines.forEach((line) => {
        doc.text(line, 52, y);
        y += 18;
      });

      y += 16;
      doc.setFontSize(13);
      doc.text('1. Criterion Readiness Summary', 44, y);
      y += 20;
      doc.setFontSize(9.5);
      criteria.forEach((c) => {
        doc.setTextColor(c.status === 'ready' ? 27 : c.status === 'partial' ? 156 : 166, c.status === 'ready' ? 77 : c.status === 'partial' ? 107 : 61, c.status === 'ready' ? 58 : c.status === 'partial' ? 18 : 50);
        doc.text(`[${c.status.toUpperCase()}] ${c.code} — ${c.title}`, 44, y);
        y += 13;
        doc.setTextColor(82, 99, 91);
        doc.text(doc.splitTextToSize(c.evidenceSummary, pageW - 96), 54, y);
        y += 18;
      });

      // Page 2: Buildings & Readings
      doc.addPage();
      y = 52;
      doc.setTextColor(16, 32, 26);
      doc.setFontSize(14);
      doc.text('2. Campus Building Baselines & Latest Recorded Logs', 44, y);
      y += 22;
      doc.setFontSize(9);
      doc.setTextColor(82, 99, 91);
      doc.text('Code   Building                       Area (m2)   Occ    Base kWh    Base kL   Base kg', 44, y);
      y += 12;
      doc.setDrawColor(217, 226, 220);
      doc.line(44, y, pageW - 44, y);
      y += 14;
      doc.setTextColor(16, 32, 26);
      buildings.filter((b) => !b.isConcept).forEach((b) => {
        if (y > 760) {
          doc.addPage();
          y = 52;
        }
        const row = `${b.code.padEnd(6)} ${b.shortName.slice(0, 28).padEnd(30)} ${String(b.floorAreaSqm).padStart(7)} ${String(b.occupancy).padStart(6)} ${String(b.baselineElectricityKwh).padStart(10)} ${String(b.baselineWaterKl).padStart(9)} ${String(b.baselineWasteKg).padStart(9)}`;
        doc.setFont('courier', 'normal');
        doc.text(row, 44, y);
        y += 15;
      });
      doc.setFont('helvetica', 'normal');

      if (includeChanges && changeRecords.length > 0) {
        y += 22;
        if (y > 720) { doc.addPage(); y = 52; }
        doc.setFontSize(14);
        doc.text('3. Conservation Interventions (Before / After)', 44, y);
        y += 18;
        doc.setFontSize(9);
        changeRecords.slice(0, 18).forEach((c) => {
          if (y > 760) { doc.addPage(); y = 52; }
          doc.text(`• ${c.title} [${c.buildingId.toUpperCase()}] — ${c.beforeValue} → ${c.afterValue} ${c.unit} (${c.approvalStatus ?? 'approved'})`, 48, y);
          y += 14;
        });
      }

      if (includeAnomalies && anomalies.length > 0) {
        y += 22;
        if (y > 720) { doc.addPage(); y = 52; }
        doc.setFontSize(14);
        doc.text('4. Anomaly Alerts Register', 44, y);
        y += 18;
        doc.setFontSize(9);
        anomalies.slice(0, 18).forEach((a) => {
          if (y > 760) { doc.addPage(); y = 52; }
          doc.text(`• [${a.severity.toUpperCase()} / ${a.status}] ${a.buildingId.toUpperCase()} ${a.resource} (+${a.deviationPct}%): ${a.summary.slice(0, 72)}`, 48, y);
          y += 14;
        });
      }

      if (includeTasks && tasks.length > 0) {
        y += 22;
        if (y > 720) { doc.addPage(); y = 52; }
        doc.setFontSize(14);
        doc.text('5. Conservation Tasks Log', 44, y);
        y += 18;
        doc.setFontSize(9);
        tasks.slice(0, 20).forEach((t) => {
          if (y > 760) { doc.addPage(); y = 52; }
          doc.text(`• [${t.status}] ${t.title} (${t.buildingId.toUpperCase()} · ${t.departmentCode}) — Est. ${t.estimatedSavings}`, 48, y);
          y += 14;
        });
      }

      // Final Integrity Page
      doc.addPage();
      doc.setFontSize(15);
      doc.setTextColor(16, 32, 26);
      doc.text('6. Cryptographic SHA-256 Attestation', 44, 62);
      doc.setFontSize(10);
      doc.setTextColor(82, 99, 91);
      doc.text('This dossier is paired with the following SHA-256 Merkle root computed over the exported dataset.', 44, 86);
      doc.setFillColor(238, 246, 241);
      doc.rect(44, 108, pageW - 88, 66, 'F');
      doc.setTextColor(16, 32, 26);
      doc.setFont('courier', 'bold');
      doc.setFontSize(9);
      doc.text(`Bundle ID: ${signed.bundleId}`, 56, 130);
      doc.text(`Root SHA-256: ${signed.rootHashSha256}`, 56, 150, { maxWidth: pageW - 112 });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      y = 204;
      Object.entries(signed.sectionHashes).forEach(([k, v]) => {
        doc.text(`${k}: ${v}`, 44, y);
        y += 16;
      });

      const fileName = `Earthlytics-NAAC-Binder-${settings.academicYear.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
      doc.save(fileName);
      showToast(`Compiled ${fileName}`);
    } finally {
      setCompiling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
            One-Click Accreditation Dossier
          </div>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">
            NAAC / NIRF Evidence Binder Compiler
          </h1>
          <p className="text-xs text-[#52635b] mt-1 max-w-2xl">
            Auto-compile approved meter records, interventions, anomaly registers, gap checks, and a SHA-256 integrity attestation into a paginated multi-page PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCompilePdf()}
          disabled={compiling}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {compiling ? 'Compiling Multi-Page PDF…' : 'Compile Full PDF Binder'}
        </button>
      </div>

      {/* Readiness Banner */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#eef6f1] border border-[#b9d7c5] flex items-center justify-center font-mono-tabular text-lg font-extrabold text-[#1b4d3a]">
            {readinessScore}%
          </div>
          <div>
            <div className="text-sm font-bold text-[#10201a]">Overall Evidence Readiness Score</div>
            <div className="text-xs text-[#52635b]">
              {criteria.filter((c) => c.status === 'ready').length}/{criteria.length} criteria ready · {approvedReadings.length} approved field readings · {photoProofReadings.length} photo proofs
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={includeChanges} onChange={(e) => setIncludeChanges(e.target.checked)} className="accent-[#1b4d3a]" />
            Interventions
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={includeAnomalies} onChange={(e) => setIncludeAnomalies(e.target.checked)} className="accent-[#1b4d3a]" />
            Anomalies
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={includeTasks} onChange={(e) => setIncludeTasks(e.target.checked)} className="accent-[#1b4d3a]" />
            Tasks
          </label>
        </div>
      </div>

      <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
        <label className="block text-[11px] font-semibold text-[#52635b] mb-1">Cover Page Recipient</label>
        <input
          type="text"
          value={preparedFor}
          onChange={(e) => setPreparedFor(e.target.value)}
          className="w-full max-w-lg px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
        />
      </div>

      {/* Criteria Gap Checklist */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#d9e2dc] bg-[#f6f8f5] flex items-center gap-2 text-sm font-bold text-[#10201a]">
          <BookOpenCheck className="w-4 h-4 text-[#1b4d3a]" />
          Criterion Evidence Checklist &amp; Missing-Evidence Gaps
        </div>
        <div className="divide-y divide-[#edf2ee]">
          {criteria.map((c) => (
            <div key={c.code} className="p-4 flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2">
                  {c.status === 'ready' ? (
                    <CheckCircle2 className="w-4 h-4 text-[#1b4d3a]" />
                  ) : (
                    <AlertTriangle className={`w-4 h-4 ${c.status === 'gap' ? 'text-[#a63d32]' : 'text-[#b47a10]'}`} />
                  )}
                  <span className="font-mono-tabular text-xs font-bold text-[#1b4d3a]">{c.code}</span>
                  <span className="text-xs font-bold text-[#10201a]">{c.title}</span>
                </div>
                <p className="text-xs text-[#52635b] pl-6">{c.evidenceSummary}</p>
                {c.status !== 'ready' && (
                  <p className="text-[11px] font-semibold text-[#9c6b12] pl-6">Gap Action: {c.gapAction}</p>
                )}
              </div>
              <span
                className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                  c.status === 'ready'
                    ? 'bg-[#eef6f1] text-[#1b4d3a]'
                    : c.status === 'partial'
                      ? 'bg-[#fef9e7] text-[#9c6b12]'
                      : 'bg-[#fee2e2] text-[#a63d32]'
                }`}
              >
                {c.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl bg-[#f6f8f5] border border-[#d9e2dc] p-4 flex items-center gap-2.5 text-xs text-[#52635b]">
        <FileText className="w-4 h-4 text-[#1b4d3a] shrink-0" />
        Every compiled PDF embeds a SHA-256 Merkle root matching the Tamper-Evident Audit Bundles verifier module.
      </div>
    </div>
  );
}
