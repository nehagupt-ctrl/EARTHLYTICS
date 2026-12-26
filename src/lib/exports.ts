import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  DEFAULT_AUDIT_ASSUMPTIONS,
  DEMO_CHANGE_RECORDS,
  buildPlainEnglishReportHtml,
  buildStandardizedRecordsCsv,
  computeChangeDelta,
  computeCompostEnergyImpact,
  computeNormalizedBuildingMetrics,
} from './auditWorkflow';
import { buildNaacAuditSummary } from './campusUpgrades';
import { GOV_REFERENCE_SOURCES } from '../data/govReferences';
import type {
  AnomalyAlert,
  AuditAssumptions,
  AuditLog,
  BeforeAfterChangeRecord,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  CustomCampus,
  Intervention,
  ResourceType,
} from '../types/earthlytics';

export function exportAuditPdf(params: {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  tasks: ConservationTask[];
  settings: CampusSettings;
  changeRecords?: BeforeAfterChangeRecord[];
  assumptions?: AuditAssumptions;
}) {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    settings,
    changeRecords = DEMO_CHANGE_RECORDS,
    assumptions = DEFAULT_AUDIT_ASSUMPTIONS,
  } = params;

  const doc = new jsPDF();
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  const monthLogs = logs.filter((l) => l.month === latestMonth);

  const totalE = Math.round(monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0));
  const totalW = Math.round(monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0));
  const totalS = Math.round(monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0));
  const co2Kg = Math.round(totalE * assumptions.gridEmissionFactorKgPerKwh);
  const compostImpact = computeCompostEnergyImpact(totalS, assumptions);

  // Page 1 Header Band
  doc.setFillColor(16, 32, 26);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(9);
  doc.text('EARTHLYTICS · SIMPLE AUDIT REPORT', margin, 11);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('Campus Resource Audit & Change Report', margin, 20);
  doc.setFontSize(9.5);
  doc.text(`${settings.campusName} · Latest Period: ${latestMonth} · Academic Year ${settings.academicYear}`, margin, 28);

  // Demo Evidence Notice Box
  let y = 42;
  doc.setFillColor(254, 249, 231);
  doc.setDrawColor(230, 173, 58);
  doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'FD');
  doc.setTextColor(92, 62, 10);
  doc.setFontSize(9);
  const noticeLines = doc.splitTextToSize(
    'Demo Evidence (Illustrative): This sample report combines electricity (kWh), water (kL), and waste (kg) into one simple record to demonstrate a campus baseline, corrective actions, and an auditable before-and-after change summary.',
    contentWidth - 8
  );
  doc.text(noticeLines, margin + 4, y + 6);
  y += 23;

  // Section 1: Plain-English Executive Summary
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12.5);
  doc.text('1. At a Glance (In Simple Words)', margin, y);
  y += 6;
  doc.setFontSize(9.5);
  doc.setTextColor(62, 78, 71);
  const intro = doc.splitTextToSize(
    'All monthly power, water, and waste logs are standardized into common units so teams can compare buildings fairly per person or per square meter, spot waste quickly, and check if each fix worked.',
    contentWidth
  );
  doc.text(intro, margin, y);
  y += intro.length * 4.8 + 4;

  // KPI Boxes
  const kpiW = (contentWidth - 9) / 4;
  const kpis = [
    { label: 'Electricity', val: `${totalE.toLocaleString()} kWh`, sub: `Est. INR ${Math.round(totalE * assumptions.electricityTariffInr).toLocaleString()}` },
    { label: 'Water', val: `${totalW.toLocaleString()} kL`, sub: `Est. INR ${Math.round(totalW * assumptions.waterTariffInr).toLocaleString()}` },
    { label: 'Waste', val: `${totalS.toLocaleString()} kg`, sub: `Target ${assumptions.compostDiversionTargetPct}% composted` },
    { label: 'Compost Energy Saved', val: `${Math.round(compostImpact.annualEnergyEquivalentKwh).toLocaleString()} kWh/yr`, sub: 'Illustrative eq.' },
  ];
  kpis.forEach((k, idx) => {
    const x = margin + idx * (kpiW + 3);
    doc.setFillColor(246, 248, 245);
    doc.setDrawColor(217, 226, 220);
    doc.roundedRect(x, y, kpiW, 20, 2, 2, 'FD');
    doc.setTextColor(82, 99, 91);
    doc.setFontSize(8);
    doc.text(k.label, x + 3, y + 6);
    doc.setTextColor(16, 32, 26);
    doc.setFontSize(10.5);
    doc.text(k.val, x + 3, y + 12.5);
    doc.setTextColor(27, 77, 58);
    doc.setFontSize(7.5);
    doc.text(k.sub, x + 3, y + 17.5);
  });
  y += 28;

  // Section 2: Before-and-After Change Report
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12.5);
  doc.text('2. Before-and-After Change Report (Demo Evidence — Illustrative)', margin, y);
  y += 7;

  changeRecords.slice(0, 5).forEach((c) => {
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    const delta = computeChangeDelta(c, assumptions);
    const bCode = buildings.find((b) => b.id === c.buildingId)?.code || c.buildingId.toUpperCase();
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(217, 226, 220);
    doc.roundedRect(margin, y, contentWidth, 24, 1.5, 1.5, 'FD');
    doc.setTextColor(16, 32, 26);
    doc.setFontSize(9.5);
    doc.text(`${bCode} · ${c.title}`, margin + 3, y + 6);
    doc.setTextColor(27, 77, 58);
    doc.setFontSize(9);
    const changeLabel = `${delta.percentChange > 0 ? '+' : ''}${delta.percentChange}% (${delta.direction === 'improved' ? 'Saved' : 'Change'})`;
    doc.text(changeLabel, pageWidth - margin - 3, y + 6, { align: 'right' });

    doc.setTextColor(62, 78, 71);
    doc.setFontSize(8.2);
    doc.text(
      `Before: ${c.beforeValue.toLocaleString()} ${c.unit}   ->   After: ${c.afterValue.toLocaleString()} ${c.unit}   |   Est. Saving: INR ${delta.estimatedAnnualCostSavedInr.toLocaleString()}/yr`,
      margin + 3,
      y + 12.2
    );
    const assumpLines = doc.splitTextToSize(`Assumption: ${c.assumptionsNote}`, contentWidth - 6);
    doc.setTextColor(92, 108, 101);
    doc.setFontSize(7.8);
    doc.text(assumpLines.slice(0, 2), margin + 3, y + 17.5);
    y += 27.5;
  });

  // Page 2: Bio & Vermi Compost Energy Conservation + Building Summary
  doc.addPage();
  y = 20;

  doc.setFillColor(238, 246, 241);
  doc.setDrawColor(134, 189, 155);
  doc.roundedRect(margin, y, contentWidth, 92, 2.5, 2.5, 'FD');
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(13);
  doc.text('3. How Bio-Compost & Vermi-Compost Help Conserve Energy', margin + 5, y + 10);

  doc.setFontSize(9);
  doc.setTextColor(32, 52, 43);
  const compostBullets = [
    '• What is Bio-Composting? Natural microbes and air turn wet food scraps and leaves into dark, healthy soil.',
    '• What is Vermi-Composting? Earthworms break down kitchen and garden scraps quickly into rich plant food.',
    '• Less Truck Fuel: Keeping wet food waste on campus stops diesel garbage trucks from hauling heavy loads to landfills.',
    '• Replaces Factory Fertilizer: Chemical fertilizers require lots of natural gas and electricity to make. Campus compost feeds gardens directly.',
    '• Less Water-Pump Electricity: Compost helps soil hold rainwater like a sponge, so borewell and sprinkler pumps run less often.',
    '• Cleaner Recycling & Cool Shade: Separating wet food keeps dry paper/plastic clean (less sorting energy) and feeds shade trees that lower AC use.',
    `• Illustrative Campus Estimate (from ${totalS.toLocaleString()} kg/mo waste): Composting ${Math.round(compostImpact.divertedWetWasteKg).toLocaleString()} kg/mo of wet waste yields ~${Math.round(compostImpact.compostYieldKg).toLocaleString()} kg/mo compost and saves ~${Math.round(compostImpact.totalEnergyEquivalentKwh).toLocaleString()} kWh-eq/mo (~${Math.round(compostImpact.annualEnergyEquivalentKwh).toLocaleString()} kWh/yr, est. INR ${compostImpact.estimatedAnnualSavingInr.toLocaleString()}/yr).`,
  ];
  let cy = y + 19;
  compostBullets.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, contentWidth - 10);
    doc.text(wrapped, margin + 5, cy);
    cy += wrapped.length * 4.6 + 2.5;
  });

  y += 102;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12.5);
  doc.text(`4. Building Summary (${latestMonth}, Fairly Compared Per Person)`, margin, y);
  y += 7;
  doc.setFontSize(8.5);
  doc.setTextColor(82, 99, 91);
  doc.text('Code', margin, y);
  doc.text('Building', margin + 15, y);
  doc.text('Electricity', margin + 84, y);
  doc.text('Water', margin + 114, y);
  doc.text('Waste', margin + 138, y);
  doc.text('kWh/Person', margin + 162, y);
  y += 2;
  doc.line(margin, y, pageWidth - margin, y);
  y += 5.5;

  const norm = computeNormalizedBuildingMetrics(buildings, logs, latestMonth, 'occupancy');
  doc.setTextColor(16, 32, 26);
  norm.rows.forEach((r) => {
    const label = r.name.length > 34 ? `${r.name.slice(0, 32)}..` : r.name;
    doc.text(r.code, margin, y);
    doc.text(label, margin + 15, y);
    doc.text(`${r.electricityKwh.toLocaleString()} kWh`, margin + 84, y);
    doc.text(`${r.waterKl.toLocaleString()} kL`, margin + 114, y);
    doc.text(`${r.wasteKg.toLocaleString()} kg`, margin + 138, y);
    doc.text(String(r.electricityIntensity), margin + 162, y);
    y += 6;
  });

  // Section 5: Conservation Tasks & Open Anomalies
  y += 8;
  doc.setFontSize(12.5);
  doc.text('5. Assigned Conservation Tasks', margin, y);
  y += 6.5;
  doc.setFontSize(8.5);
  tasks.slice(0, 8).forEach((t) => {
    if (y > 266) {
      doc.addPage();
      y = 20;
    }
    const line = `[${t.status.replace('_', ' ').toUpperCase()}] ${t.buildingId.toUpperCase()} (${t.departmentCode}) · ${t.title} — ${t.estimatedSavings}`;
    const wrapped = doc.splitTextToSize(line, contentWidth);
    doc.setTextColor(32, 52, 43);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.4 + 1.8;
  });

  // Section 6: Key Assumptions
  y += 6;
  if (y > 255) {
    doc.addPage();
    y = 20;
  }
  doc.setFontSize(12);
  doc.setTextColor(16, 32, 26);
  doc.text('6. Assumptions & Official Government Sources', margin, y);
  y += 6;
  doc.setFontSize(8);
  doc.setTextColor(82, 99, 91);
  const assumptionText = [
    `Electricity Tariff: INR ${assumptions.electricityTariffInr}/kWh (indicative blended; KERC base INR 6.55-7.10/kWh) · Water Tariff: INR ${assumptions.waterTariffInr}/kL · CEA Grid Factor (v21.0, FY 2024-25): ${assumptions.gridEmissionFactorKgPerKwh} kg CO2/kWh (est. ${co2Kg.toLocaleString()} kg CO2/mo).`,
    `Open Anomalies: ${anomalies.filter((a) => a.status !== 'resolved').length}. Compost assumptions (illustrative): ${assumptions.wetWasteSharePct}% wet waste, ${assumptions.compostDiversionTargetPct}% diverted, ${assumptions.fertilizerEnergySavedKwhPerKg} kWh/kg fertilizer energy avoided.`,
    `Notes: ${assumptions.weatherNote} ${assumptions.occupancyBasisNote}`,
    'Kiosks ENK, WSK, and WTK are proposed concept stations. Hostel Zone (HST) is a near-campus residential reference.',
  ];
  assumptionText.forEach((p) => {
    const wrapped = doc.splitTextToSize(p, contentWidth);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4 + 1.5;
  });

  y += 4;
  if (y > 240) {
    doc.addPage();
    y = 20;
  }
  doc.setFontSize(9);
  doc.setTextColor(16, 32, 26);
  doc.text('Verified Government Reference Portals:', margin, y);
  y += 5;
  doc.setFontSize(7.6);
  GOV_REFERENCE_SOURCES.forEach((src) => {
    if (y > 278) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(27, 77, 58);
    doc.textWithLink(`${src.shortName} — ${src.url}`, margin, y, { url: src.url });
    doc.setTextColor(82, 99, 91);
    const note = doc.splitTextToSize(`${src.keyBenchmark} · ${src.usedFor}`, contentWidth - 4);
    y += 3.6;
    doc.text(note, margin + 2, y);
    y += note.length * 3.5 + 1.5;
  });

  doc.save(`earthlytics-simple-audit-report-${latestMonth}.pdf`);
}

export function exportAuditExcel(
  buildings: CampusBuilding[],
  logs: AuditLog[],
  tasks: ConservationTask[],
  changeRecords: BeforeAfterChangeRecord[] = DEMO_CHANGE_RECORDS,
  assumptions: AuditAssumptions = DEFAULT_AUDIT_ASSUMPTIONS
) {
  const wb = XLSX.utils.book_new();
  const bMap = new Map(buildings.map((b) => [b.id, b]));
  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  const latestLogs = logs.filter((l) => l.month === latestMonth);
  const totalE = Math.round(latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0));
  const totalW = Math.round(latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0));
  const totalS = Math.round(latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0));
  const compost = computeCompostEnergyImpact(totalS, assumptions);

  const summaryRows = [
    { Topic: 'Notice', Value: 'Demo Evidence (Illustrative) — sample campus dataset demonstrating baseline, action, and change report.' },
    { Topic: 'Latest Month', Value: latestMonth },
    { Topic: 'Total Electricity (kWh)', Value: totalE },
    { Topic: 'Total Water (kL)', Value: totalW },
    { Topic: 'Total Waste (kg)', Value: totalS },
    { Topic: 'Bio/Vermi Compost Diverted Wet Waste (kg/mo)', Value: Math.round(compost.divertedWetWasteKg) },
    { Topic: 'Compost Output (kg/mo)', Value: Math.round(compost.compostYieldKg) },
    { Topic: 'Compost Energy Saved Equivalent (kWh/year)', Value: Math.round(compost.annualEnergyEquivalentKwh) },
    { Topic: 'Why Composting Saves Energy', Value: 'Cuts garbage truck diesel fuel, replaces factory chemical fertilizer, reduces irrigation pump electricity, keeps dry recyclables clean, and cools buildings via healthier trees.' },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary_PlainEnglish');

  const logRows = logs.map((l) => ({
    BuildingCode: bMap.get(l.buildingId)?.code ?? l.buildingId,
    BuildingName: bMap.get(l.buildingId)?.name ?? l.buildingId,
    Month: l.month,
    Resource: l.resource,
    Value: l.value,
    Unit: l.unit,
    Verified: l.verified ? 'Yes' : 'Concept',
    Notes: l.notes ?? '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(logRows), 'StandardizedRecords');

  const normOcc = computeNormalizedBuildingMetrics(buildings, logs, latestMonth, 'occupancy');
  const normArea = computeNormalizedBuildingMetrics(buildings, logs, latestMonth, 'floor_area');
  const areaMap = new Map(normArea.rows.map((r) => [r.buildingId, r]));
  const normRows = normOcc.rows.map((r) => ({
    Code: r.code,
    Building: r.name,
    Occupancy: r.occupancy,
    FloorAreaSqm: r.floorAreaSqm,
    Electricity_kWh_per_Person: r.electricityIntensity,
    Electricity_kWh_per_Sqm: areaMap.get(r.buildingId)?.electricityIntensity ?? 0,
    Water_L_per_Person: r.waterIntensity,
    Water_L_per_Sqm: areaMap.get(r.buildingId)?.waterIntensity ?? 0,
    Waste_kg_per_Person: r.wasteIntensity,
    Waste_kg_per_Sqm: areaMap.get(r.buildingId)?.wasteIntensity ?? 0,
    TopHotspot: r.topHotspotResource,
    VsCampusAvgPct: r.topHotspotDeviationPct,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(normRows), 'NormalizedIntensity');

  const changeRows = changeRecords.map((c) => {
    const d = computeChangeDelta(c, assumptions);
    return {
      Action: c.title,
      Building: bMap.get(c.buildingId)?.code ?? c.buildingId.toUpperCase(),
      Resource: c.resource,
      BeforePeriod: c.baselinePeriod,
      BeforeValue: c.beforeValue,
      AfterPeriod: c.afterPeriod,
      AfterValue: c.afterValue,
      Unit: c.unit,
      PercentChange: `${d.percentChange}%`,
      AnnualSavingINR: d.estimatedAnnualCostSavedInr,
      AnnualCO2SavedKg: d.estimatedAnnualCo2SavedKg,
      Status: c.status,
      EvidenceType: c.isDemoEvidence ? 'Demo Evidence (Illustrative)' : 'User Logged',
      Assumptions: c.assumptionsNote,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(changeRows), 'BeforeAfterChanges');

  const compostRows = [
    { Mechanism: 'Less garbage truck diesel fuel (haulage avoided)', Monthly_kWh_Eq: Math.round(compost.haulageEnergySavedKwh), Explanation: 'Wet food stays on campus instead of riding diesel trucks to distant landfills.' },
    { Mechanism: 'Replaces factory-made chemical fertilizer', Monthly_kWh_Eq: Math.round(compost.fertilizerEnergySavedKwh), Explanation: 'Making synthetic fertilizer requires lots of gas and electricity; compost replaces it naturally.' },
    { Mechanism: 'Less borewell & sprinkler pump electricity', Monthly_kWh_Eq: Math.round(compost.irrigationEnergySavedKwh), Explanation: 'Compost-rich soil holds moisture longer so campus pumps run fewer hours.' },
    { Mechanism: 'Biogas option from wet food share', Monthly_kWh_Eq: Math.round(compost.biogasEnergyKwh), Explanation: 'Part of wet scraps can feed a bio-digester for clean cooking or heating gas.' },
    { Mechanism: 'Total Energy Equivalent Saved', Monthly_kWh_Eq: Math.round(compost.totalEnergyEquivalentKwh), Explanation: `Approx. ${Math.round(compost.annualEnergyEquivalentKwh).toLocaleString()} kWh-eq per year (illustrative).` },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(compostRows), 'CompostEnergySavings');

  const buildingRows = buildings.map((b) => ({
    Code: b.code,
    Name: b.name,
    Category: b.category,
    Floors: b.floors,
    FloorAreaSqm: b.floorAreaSqm,
    Occupancy: b.occupancy,
    Type: b.isConcept ? 'Concept Kiosk' : b.isNearCampusRef ? 'Near-Campus Ref' : 'Campus Block',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildingRows), 'Buildings');

  const taskRows = tasks.map((t) => ({
    Title: t.title,
    Building: bMap.get(t.buildingId)?.code ?? t.buildingId,
    Department: t.departmentCode,
    Priority: t.priority,
    Status: t.status,
    Owner: t.ownerName,
    EstimatedSavings: t.estimatedSavings,
    DueDate: t.dueDate,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(taskRows), 'Tasks');

  const assumptionRows = Object.entries(assumptions).map(([Parameter, Value]) => ({ Parameter, Value: String(Value) }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(assumptionRows), 'Assumptions');

  const govRows = GOV_REFERENCE_SOURCES.map((src) => ({
    Agency: src.shortName,
    FullName: src.agency,
    Ministry: src.ministry,
    Document: src.title,
    KeyBenchmark: src.keyBenchmark,
    UsedFor: src.usedFor,
    OfficialURL: src.url,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(govRows), 'GovSources');

  XLSX.writeFile(wb, `earthlytics-abbs-audit-workbook-${latestMonth}.xlsx`);
}

export function downloadPlainEnglishReportHtml(params: {
  settings: CampusSettings;
  buildings: CampusBuilding[];
  logs: AuditLog[];
  tasks: ConservationTask[];
  changeRecords: BeforeAfterChangeRecord[];
  assumptions: AuditAssumptions;
}) {
  const html = buildPlainEnglishReportHtml(params);
  const latestMonth = [...new Set(params.logs.map((l) => l.month))].sort().pop() || '2026-12';
  triggerBlobDownload(html, 'text/html;charset=utf-8', `earthlytics-simple-audit-report-${latestMonth}.html`);
}

export function downloadStandardizedCsv(buildings: CampusBuilding[], logs: AuditLog[]) {
  const csv = buildStandardizedRecordsCsv(buildings, logs);
  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  triggerBlobDownload(csv, 'text/csv;charset=utf-8', `earthlytics-standardized-records-${latestMonth}.csv`);
}

function triggerBlobDownload(content: string, mimeType: string, filename: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ImportedLogRow {
  buildingCode: string;
  month: string;
  resource: ResourceType;
  value: number;
  notes?: string;
}

export async function parseResourceImportFile(file: File): Promise<ImportedLogRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const results: ImportedLogRow[] = [];
  for (const row of raw) {
    const buildingCode = String(row.BuildingCode ?? row.buildingCode ?? row.Building ?? row.code ?? row.Code ?? '')
      .trim()
      .toUpperCase();
    const month = String(row.Month ?? row.month ?? row.Period ?? '').trim();
    const resourceRaw = String(row.Resource ?? row.resource ?? row.Type ?? '').trim().toLowerCase();
    const value = Number(row.Value ?? row.value ?? row.Reading ?? NaN);
    const notes = String(row.Notes ?? row.notes ?? row.Note ?? '').trim();

    if (
      buildingCode &&
      /^\d{4}-\d{2}$/.test(month) &&
      (resourceRaw === 'electricity' || resourceRaw === 'water' || resourceRaw === 'waste') &&
      Number.isFinite(value) &&
      value >= 0
    ) {
      results.push({ buildingCode, month, resource: resourceRaw, value, notes });
    }
  }
  return results;
}

export function exportNaacGreenAuditPdf(params: {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  tasks: ConservationTask[];
  interventions: Intervention[];
  settings: CampusSettings;
  assumptions: AuditAssumptions;
  coordinatorName?: string;
  principalName?: string;
}) {
  const {
    buildings,
    logs,
    tasks,
    interventions,
    settings,
    assumptions,
    coordinatorName = 'Dr. Kavitha Nair (Audit Coordinator)',
    principalName = 'Principal, ABBS Bengaluru',
  } = params;

  const summary = buildNaacAuditSummary({ buildings, logs, assumptions });
  const doc = new jsPDF();
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Cover Header
  doc.setFillColor(16, 32, 26);
  doc.rect(0, 0, pageWidth, 38, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(8.5);
  doc.text('NAAC CRITERION 7 · ENVIRONMENTAL & GREEN CAMPUS AUDIT PACK', margin, 11);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('Green Campus, Energy & Water Audit Report', margin, 21);
  doc.setFontSize(9.5);
  doc.text(
    `${settings.campusName} · ${settings.location} · Academic Year ${settings.academicYear}`,
    margin,
    30
  );

  let y = 46;
  doc.setFillColor(246, 248, 245);
  doc.setDrawColor(217, 226, 220);
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'FD');
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(9);
  doc.text(`Latest Period: ${summary.latestMonth}`, margin + 4, y + 7);
  doc.text(`Built-Up Floor Area: ${summary.totalAreaSqm.toLocaleString()} m²`, margin + 62, y + 7);
  doc.text(`Campus Avg EPI: ${summary.campusAvgEpi} kWh/m²/yr (BEE)`, margin + 124, y + 7);
  doc.text(`Annualized CO2: ${summary.totalAnnualCo2Tons} t CO2e/yr (CEA v21.0)`, margin + 4, y + 14.5);
  doc.text(`Waste/Day: ${summary.avgWasteKgPerDay} kg/day`, margin + 88, y + 14.5);
  doc.text(
    `CPCB BWG Status: ${summary.isCpcbBwg ? 'Applicable (>= 100 kg/day or 20k m2)' : 'Below BWG Threshold'}`,
    margin + 124,
    y + 14.5
  );
  doc.setTextColor(82, 99, 91);
  doc.setFontSize(7.6);
  doc.text(
    'Note: Baseline demo records are illustrative. Replace with signed BESCOM/BWSSB utility bills and weighed waste logs for final NAAC filing.',
    margin + 4,
    y + 21
  );

  y += 32;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(11.5);
  doc.text('1. Building-Wise Energy (BEE EPI) & Water (CPHEEO LPCD) Audit Table', margin, y);
  y += 6.5;

  doc.setFontSize(7.8);
  doc.setTextColor(82, 99, 91);
  doc.text('Code', margin, y);
  doc.text('Building', margin + 14, y);
  doc.text('Area m²', margin + 68, y);
  doc.text('kWh/mo', margin + 88, y);
  doc.text('EPI kWh/m²/yr', margin + 108, y);
  doc.text('Water LPCD', margin + 136, y);
  doc.text('Norm', margin + 158, y);
  doc.text('Waste kg', margin + 174, y);
  y += 2;
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  doc.setTextColor(16, 32, 26);
  summary.rows.forEach((r) => {
    doc.text(r.code, margin, y);
    doc.text(r.name.length > 26 ? `${r.name.slice(0, 24)}..` : r.name, margin + 14, y);
    doc.text(String(r.floorAreaSqm), margin + 68, y);
    doc.text(r.monthlyKwh.toLocaleString(), margin + 88, y);
    doc.text(String(r.annualEpiKwhPerSqmYr), margin + 108, y);
    doc.text(`${r.waterLpcd} (${r.waterStatus === 'Within norm' ? 'OK' : 'High'})`, margin + 136, y);
    doc.text(String(r.waterNormLpcd), margin + 158, y);
    doc.text(r.monthlyWasteKg.toLocaleString(), margin + 174, y);
    y += 5.5;
  });

  y += 8;
  doc.setFontSize(11.5);
  doc.text('2. Recorded Green Campus Interventions & Annual Impact', margin, y);
  y += 6.5;
  doc.setFontSize(8.2);
  interventions.slice(0, 6).forEach((item) => {
    if (y > 240) {
      doc.addPage();
      y = 20;
    }
    const line = `• [${item.status.toUpperCase()}] ${item.title} (${item.buildingId.toUpperCase()}) — Est. INR ${item.annualSavingInr.toLocaleString()}/yr · ${item.co2SavedKg.toLocaleString()} kg CO2e/yr`;
    const wrapped = doc.splitTextToSize(line, contentWidth);
    doc.setTextColor(32, 52, 43);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.4 + 1.5;
  });

  y += 6;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(11.5);
  doc.text('3. Active Conservation Action Plan', margin, y);
  y += 6;
  doc.setFontSize(8.2);
  tasks.slice(0, 6).forEach((t) => {
    const line = `• ${t.title} — ${t.buildingId.toUpperCase()} (${t.departmentCode}) · Owner: ${t.ownerName} · Status: ${t.status.replace('_', ' ')}`;
    const wrapped = doc.splitTextToSize(line, contentWidth);
    doc.setTextColor(32, 52, 43);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.2 + 1.2;
  });

  // Page 2: Compliance References & Official Sign-Off Blocks
  doc.addPage();
  y = 22;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12);
  doc.text('4. Official Indian Government Compliance Benchmarks', margin, y);
  y += 8;
  GOV_REFERENCE_SOURCES.forEach((src) => {
    doc.setFontSize(8.8);
    doc.setTextColor(27, 77, 58);
    doc.textWithLink(`${src.shortName} — ${src.title}`, margin, y, { url: src.url });
    y += 4.3;
    doc.setFontSize(7.8);
    doc.setTextColor(82, 99, 91);
    doc.text(`${src.keyBenchmark} · ${src.usedFor} (${src.url})`, margin + 2, y);
    y += 6.5;
  });

  y += 16;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12);
  doc.text('5. Declaration & Institutional Sign-Off (NAAC Criterion 7)', margin, y);
  y += 7;
  doc.setFontSize(8.6);
  doc.setTextColor(62, 78, 71);
  const decl = doc.splitTextToSize(
    'We confirm that the campus resource boundaries, occupancy figures, and sustainability action items documented in this Green Campus Audit Pack have been reviewed for internal submission and continuous improvement planning at Acharya Bangalore B-School (ABBS), Bengaluru.',
    contentWidth
  );
  doc.text(decl, margin, y);
  y += 28;

  // Signature lines
  const colW = (contentWidth - 18) / 2;
  doc.setDrawColor(16, 32, 26);
  doc.line(margin, y, margin + colW, y);
  doc.line(margin + colW + 18, y, pageWidth - margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setTextColor(16, 32, 26);
  doc.text(coordinatorName, margin, y);
  doc.text(principalName, margin + colW + 18, y);
  y += 4.5;
  doc.setFontSize(7.8);
  doc.setTextColor(82, 99, 91);
  doc.text('Signature & Date', margin, y);
  doc.text('Signature, Seal & Date', margin + colW + 18, y);

  doc.save(`earthlytics-naac-criterion-7-green-audit-${summary.latestMonth}.pdf`);
}

export interface CustomCampusMetricsSummary {
  totalElec: number;
  totalWater: number;
  totalWaste: number;
  totalSqm: number;
  recycledWaste: number;
  diversionPct: number;
  monthlyCostInr: number;
  annualCostInr: number;
  monthlyCo2Kg: number;
  annualCo2Tonnes: number;
  kwhPerStudent: number;
  klPerStudent: number;
  kgWastePerStudent: number;
  kwhPerSqm: number;
  overallScore: number;
  energyScore: number;
  waterScore: number;
  wasteScore: number;
  grade: string;
  recommendations: string[];
}

export function exportCustomCampusPdf(campus: CustomCampus, metrics: CustomCampusMetricsSummary) {
  const doc = new jsPDF();
  const margin = 14;
  doc.setFillColor(13, 38, 48);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(9);
  doc.text('EARTHLYTICS ANY CAMPUS · SUSTAINABILITY AUDIT REPORT', margin, 12);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(campus.name, margin, 22);
  doc.setFontSize(9.5);
  doc.text(`${campus.campusType} · ${campus.location} · AY ${campus.academicYear}`, margin, 29);

  let y = 44;
  doc.setTextColor(13, 38, 48);
  doc.setFontSize(11);
  doc.text(`Overall Score: ${metrics.overallScore}/100 (Grade ${metrics.grade})`, margin, y);
  y += 7;
  doc.setFontSize(9);
  doc.text(`Students: ${campus.totalStudents.toLocaleString()} · Floor Area: ${metrics.totalSqm.toLocaleString()} sqm`, margin, y);
  y += 5.5;
  doc.text(`Electricity: ${metrics.totalElec.toLocaleString()} kWh/mo (${metrics.kwhPerStudent} kWh/student)`, margin, y);
  y += 5.5;
  doc.text(`Water: ${metrics.totalWater.toLocaleString()} kL/mo (${metrics.klPerStudent} kL/student)`, margin, y);
  y += 5.5;
  doc.text(`Waste: ${metrics.totalWaste.toLocaleString()} kg/mo (${metrics.diversionPct}% diverted)`, margin, y);
  y += 5.5;
  doc.text(`Estimated Annual Carbon: ${metrics.annualCo2Tonnes} tCO2e/yr · Est. Cost: INR ${metrics.annualCostInr.toLocaleString()}/yr`, margin, y);

  y += 10;
  doc.setFontSize(11);
  doc.text('Campus Zones & Resource Usage', margin, y);
  y += 6;
  doc.setFontSize(8.2);
  campus.areas.forEach((a) => {
    if (y > 268) {
      doc.addPage();
      y = 20;
    }
    doc.text(
      `${a.name} (${a.category}) — ${a.electricityKwh.toLocaleString()} kWh | ${a.waterKl.toLocaleString()} kL | ${a.wasteKg.toLocaleString()} kg | ${a.recycledPct}% recycled`,
      margin,
      y
    );
    y += 5;
  });

  if (metrics.recommendations.length > 0) {
    y += 6;
    doc.setFontSize(11);
    doc.text('Priority Recommendations', margin, y);
    y += 6;
    doc.setFontSize(8.5);
    metrics.recommendations.forEach((r) => {
      const wrapped = doc.splitTextToSize(`• ${r}`, 180);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 4.5 + 1.5;
    });
  }

  const slug = campus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-campus';
  doc.save(`earthlytics-${slug}-audit.pdf`);
}

export function exportCustomCampusExcel(campus: CustomCampus, metrics: CustomCampusMetricsSummary) {
  const wb = XLSX.utils.book_new();
  const summaryRows = [
    { Metric: 'Campus Name', Value: campus.name },
    { Metric: 'Location', Value: campus.location },
    { Metric: 'Institution Type', Value: campus.campusType },
    { Metric: 'Academic Year', Value: campus.academicYear },
    { Metric: 'Total Students', Value: campus.totalStudents },
    { Metric: 'Overall Score', Value: `${metrics.overallScore}/100 (${metrics.grade})` },
    { Metric: 'Monthly Electricity (kWh)', Value: metrics.totalElec },
    { Metric: 'Monthly Water (kL)', Value: metrics.totalWater },
    { Metric: 'Monthly Waste (kg)', Value: metrics.totalWaste },
    { Metric: 'Waste Diversion (%)', Value: metrics.diversionPct },
    { Metric: 'Annual CO2 (tCO2e)', Value: metrics.annualCo2Tonnes },
    { Metric: 'Estimated Annual Cost (INR)', Value: metrics.annualCostInr },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  const areaRows = campus.areas.map((a) => ({
    Name: a.name,
    Category: a.category,
    FloorAreaSqm: a.areaSqm,
    Occupants: a.occupants,
    Electricity_kWh_mo: a.electricityKwh,
    Water_kL_mo: a.waterKl,
    Waste_kg_mo: a.wasteKg,
    RecycledPct: a.recycledPct,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(areaRows), 'CampusAreas');

  const slug = campus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-campus';
  XLSX.writeFile(wb, `earthlytics-${slug}-audit.xlsx`);
}
