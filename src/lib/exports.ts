import { jsPDF } from 'jspdf';
import writeXlsxFile, { type Row as ExcelWriteRow, type Sheet as ExcelWriteSheet, type FileContent } from 'write-excel-file/browser';
import { readSheet } from 'read-excel-file/browser';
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
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  normalizeImportedSheetObjects,
  parseCsvToObjects,
  sanitizeSpreadsheetCell,
  unwrapExcelCellValue,
  type ImportedLogRow,
} from './spreadsheetImport';
import { GOV_REFERENCE_SOURCES } from '../data/govReferences';
import { computeBescomMonthlyBill, BESCOM_TARIFF_CATALOG } from './bescomTariffs';
import {
  buildYoYComparisonSeries,
  computeEwasteTotals,
  computeMobilityTotals,
  EWASTE_CATEGORY_LABEL,
  MOBILITY_MODE_LABEL,
} from './scope3';
import type {
  AnomalyAlert,
  AuditAssumptions,
  AuditLog,
  BeforeAfterChangeRecord,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  CustomCampus,
  EwasteManifest,
  FieldMeterReading,
  Intervention,
  Scope3MobilityLog,
} from '../types/earthlytics';

export type { ImportedLogRow };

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

function buildSheetDefinition(
  sheetName: string,
  rows: Record<string, unknown>[]
): ExcelWriteSheet<FileContent> {
  if (rows.length === 0) {
    return { sheet: sheetName.slice(0, 31), data: [] };
  }

  const headers = Object.keys(rows[0]);
  const headerRow: ExcelWriteRow = headers.map((header) => ({
    value: header,
    fontWeight: 'bold',
    color: '#10201A',
    backgroundColor: '#E8EFE9',
  }));

  const dataRows: ExcelWriteRow[] = rows.map((row) =>
    headers.map((key) => {
      const safe = sanitizeSpreadsheetCell(row[key]);
      return typeof safe === 'number'
        ? { type: Number, value: safe }
        : { type: String, value: safe };
    })
  );

  const columns = headers.map((header) => {
    let maxLen = header.length + 3;
    for (const row of rows.slice(0, 120)) {
      const len = String(row[header] ?? '').length;
      if (len + 2 > maxLen) maxLen = len + 2;
    }
    return { width: Math.min(56, Math.max(12, maxLen)) };
  });

  return {
    sheet: sheetName.slice(0, 31),
    data: [headerRow, ...dataRows],
    columns,
  };
}

export async function exportAuditExcel(
  buildings: CampusBuilding[],
  logs: AuditLog[],
  tasks: ConservationTask[],
  changeRecords: BeforeAfterChangeRecord[] = DEMO_CHANGE_RECORDS,
  assumptions: AuditAssumptions = DEFAULT_AUDIT_ASSUMPTIONS
): Promise<void> {
  const bMap = new Map(buildings.map((b) => [b.id, b]));
  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  const latestLogs = logs.filter((l) => l.month === latestMonth);
  const totalE = Math.round(latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0));
  const totalW = Math.round(latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0));
  const totalS = Math.round(latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0));
  const compost = computeCompostEnergyImpact(totalS, assumptions);

  const sheets: ExcelWriteSheet<FileContent>[] = [];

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
  sheets.push(buildSheetDefinition('Summary_PlainEnglish', summaryRows));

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
  sheets.push(buildSheetDefinition('StandardizedRecords', logRows));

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
  sheets.push(buildSheetDefinition('NormalizedIntensity', normRows));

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
  sheets.push(buildSheetDefinition('BeforeAfterChanges', changeRows));

  const compostRows = [
    { Mechanism: 'Less garbage truck diesel fuel (haulage avoided)', Monthly_kWh_Eq: Math.round(compost.haulageEnergySavedKwh), Explanation: 'Wet food stays on campus instead of riding diesel trucks to distant landfills.' },
    { Mechanism: 'Replaces factory-made chemical fertilizer', Monthly_kWh_Eq: Math.round(compost.fertilizerEnergySavedKwh), Explanation: 'Making synthetic fertilizer requires lots of gas and electricity; compost replaces it naturally.' },
    { Mechanism: 'Less borewell & sprinkler pump electricity', Monthly_kWh_Eq: Math.round(compost.irrigationEnergySavedKwh), Explanation: 'Compost-rich soil holds moisture longer so campus pumps run fewer hours.' },
    { Mechanism: 'Biogas option from wet food share', Monthly_kWh_Eq: Math.round(compost.biogasEnergyKwh), Explanation: 'Part of wet scraps can feed a bio-digester for clean cooking or heating gas.' },
    { Mechanism: 'Total Energy Equivalent Saved', Monthly_kWh_Eq: Math.round(compost.totalEnergyEquivalentKwh), Explanation: `Approx. ${Math.round(compost.annualEnergyEquivalentKwh).toLocaleString()} kWh-eq per year (illustrative).` },
  ];
  sheets.push(buildSheetDefinition('CompostEnergySavings', compostRows));

  const buildingRows = buildings.map((b) => ({
    Code: b.code,
    Name: b.name,
    Category: b.category,
    Floors: b.floors,
    FloorAreaSqm: b.floorAreaSqm,
    Occupancy: b.occupancy,
    Type: b.isConcept ? 'Concept Kiosk' : b.isNearCampusRef ? 'Near-Campus Ref' : 'Campus Block',
  }));
  sheets.push(buildSheetDefinition('Buildings', buildingRows));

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
  sheets.push(buildSheetDefinition('Tasks', taskRows));

  const assumptionRows = Object.entries(assumptions).map(([Parameter, Value]) => ({ Parameter, Value: String(Value) }));
  sheets.push(buildSheetDefinition('Assumptions', assumptionRows));

  const govRows = GOV_REFERENCE_SOURCES.map((src) => ({
    Agency: src.shortName,
    FullName: src.agency,
    Ministry: src.ministry,
    Document: src.title,
    KeyBenchmark: src.keyBenchmark,
    UsedFor: src.usedFor,
    OfficialURL: src.url,
  }));
  sheets.push(buildSheetDefinition('GovSources', govRows));

  const blob = await writeXlsxFile(sheets).toBlob();
  triggerBlobDownload(
    blob,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    `earthlytics-abbs-audit-workbook-${latestMonth}.xlsx`
  );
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

function triggerBlobDownload(content: BlobPart, mimeType: string, filename: string) {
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

export async function parseResourceImportFile(file: File): Promise<ImportedLogRow[]> {
  if (file.size === 0 || file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Spreadsheet file must be non-empty and under 5 MB.');
  }

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv') || file.type === 'text/csv' || file.type === 'text/plain') {
    const csvText = await file.text();
    const rawObjects = parseCsvToObjects(csvText, MAX_IMPORT_ROWS);
    return normalizeImportedSheetObjects(rawObjects, MAX_IMPORT_ROWS);
  }

  if (
    lowerName.endsWith('.xlsx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    const sheetRows = await readSheet(file);
    if (sheetRows.length < 2) return [];

    const headers = sheetRows[0].map((cell) => String(unwrapExcelCellValue(cell) ?? '').trim());
    const rawObjects: Record<string, unknown>[] = [];

    for (let i = 1; i < sheetRows.length && rawObjects.length < MAX_IMPORT_ROWS; i += 1) {
      const cells = sheetRows[i];
      const obj: Record<string, unknown> = {};
      let hasAnyValue = false;
      for (let col = 0; col < headers.length; col += 1) {
        const header = headers[col];
        if (!header) continue;
        const val = unwrapExcelCellValue(cells[col]);
        if (val !== '' && val !== null && val !== undefined) {
          hasAnyValue = true;
        }
        obj[header] = val;
      }
      if (hasAnyValue) {
        rawObjects.push(obj);
      }
    }

    return normalizeImportedSheetObjects(rawObjects, MAX_IMPORT_ROWS);
  }

  throw new Error('Unsupported file format. Please upload a .csv or .xlsx workbook.');
}

function renderYoYChartDataUrl(
  rows: ReturnType<typeof buildYoYComparisonSeries>
): string | null {
  if (typeof document === 'undefined' || rows.length === 0) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1040;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#F6F8F5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#D9E2DC';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

    ctx.fillStyle = '#10201A';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('3-Year NAAC Resource & Carbon Trajectory (MWh/yr & t CO2e/yr)', 36, 44);

    // Legend
    ctx.fillStyle = '#1B4D3A';
    ctx.fillRect(36, 66, 18, 18);
    ctx.fillStyle = '#3E4E47';
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText('Annual Electricity (MWh)', 64, 81);

    ctx.fillStyle = '#D97706';
    ctx.fillRect(320, 66, 18, 18);
    ctx.fillStyle = '#3E4E47';
    ctx.fillText('Total Carbon Footprint (t CO2e)', 348, 81);

    const maxMwh = Math.max(10, ...rows.map((r) => r.electricityMwh));
    const maxCo2 = Math.max(10, ...rows.map((r) => r.totalCarbonTons));
    const chartTop = 112;
    const chartBottom = 304;
    const chartHeight = chartBottom - chartTop;

    // Grid lines
    ctx.strokeStyle = '#E1E8E3';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const gy = chartTop + (chartHeight / 4) * i;
      ctx.beginPath();
      ctx.moveTo(42, gy);
      ctx.lineTo(1000, gy);
      ctx.stroke();
    }

    const groupWidth = 900 / Math.max(1, rows.length);
    rows.forEach((row, idx) => {
      const centerX = 85 + idx * groupWidth + groupWidth / 2 - 40;
      const eH = Math.max(12, Math.round((row.electricityMwh / maxMwh) * (chartHeight - 24)));
      const cH = Math.max(12, Math.round((row.totalCarbonTons / maxCo2) * (chartHeight - 24)));

      // Electricity bar
      ctx.fillStyle = '#1B4D3A';
      ctx.fillRect(centerX - 58, chartBottom - eH, 52, eH);
      ctx.fillStyle = '#10201A';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(`${row.electricityMwh}`, centerX - 58, chartBottom - eH - 8);

      // Carbon bar
      ctx.fillStyle = '#D97706';
      ctx.fillRect(centerX + 6, chartBottom - cH, 52, cH);
      ctx.fillStyle = '#92400E';
      ctx.fillText(`${row.totalCarbonTons} t`, centerX + 6, chartBottom - cH - 8);

      // X-axis label
      ctx.fillStyle = '#10201A';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(row.academicYear, centerX - 54, chartBottom + 28);
    });

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function fetchImageAsDataUrl(url: string): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG' } | null> {
  if (!url) return null;
  if (!url.startsWith('https://') && !url.startsWith('data:image/')) return null;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    if (!blob.type.startsWith('image/')) return null;
    const format: 'JPEG' | 'PNG' = blob.type.includes('png') ? 'PNG' : 'JPEG';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed reading image'));
      reader.readAsDataURL(blob);
    });
    return dataUrl ? { dataUrl, format } : null;
  } catch {
    return null;
  }
}

export async function exportNaacGreenAuditPdf(params: {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  tasks: ConservationTask[];
  interventions: Intervention[];
  settings: CampusSettings;
  assumptions: AuditAssumptions;
  scope3Mobility?: Scope3MobilityLog[];
  ewasteManifests?: EwasteManifest[];
  fieldReadings?: FieldMeterReading[];
  changeRecords?: BeforeAfterChangeRecord[];
  coordinatorName?: string;
  principalName?: string;
}): Promise<void> {
  const {
    buildings,
    logs,
    tasks,
    interventions,
    settings,
    assumptions,
    scope3Mobility = [],
    ewasteManifests = [],
    fieldReadings = [],
    changeRecords = DEMO_CHANGE_RECORDS,
    coordinatorName = 'Dr. Kavitha Nair (Audit Coordinator)',
    principalName = 'Principal, ABBS Bengaluru',
  } = params;

  const summary = buildNaacAuditSummary({ buildings, logs, assumptions });
  const yoyRows = buildYoYComparisonSeries({
    buildings,
    logs,
    mobilityLogs: scope3Mobility,
    assumptions,
    wasteRecyclingTargetPct: settings.wasteRecyclingTargetPct,
  });
  const mobilityTotals = computeMobilityTotals(scope3Mobility);
  const ewasteTotals = computeEwasteTotals(ewasteManifests);
  const totalMonthlyKwh = summary.rows.reduce((s, r) => s + r.monthlyKwh, 0);
  const bescomBill = computeBescomMonthlyBill({
    monthlyKwh: totalMonthlyKwh,
    assumptions,
  });

  const doc = new jsPDF();
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Page 1 Cover Header
  doc.setFillColor(16, 32, 26);
  doc.rect(0, 0, pageWidth, 38, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(8.5);
  doc.text('NAAC CRITERION 7.1 · ALL-IN-ONE GREEN CAMPUS DOSSIER', margin, 11);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('Green Campus, Energy, Scope 3 & Evidence Audit Dossier', margin, 21);
  doc.setFontSize(9.5);
  doc.text(
    `${settings.campusName} · ${settings.location} · Academic Year ${settings.academicYear}`,
    margin,
    30
  );

  let y = 45;
  doc.setFillColor(246, 248, 245);
  doc.setDrawColor(217, 226, 220);
  doc.roundedRect(margin, y, contentWidth, 26, 2, 2, 'FD');
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(8.8);
  doc.text(`Latest Period: ${summary.latestMonth}`, margin + 4, y + 6.5);
  doc.text(`Built-Up Area: ${summary.totalAreaSqm.toLocaleString()} m²`, margin + 62, y + 6.5);
  doc.text(`Campus Avg EPI: ${summary.campusAvgEpi} kWh/m²/yr (BEE)`, margin + 122, y + 6.5);
  doc.text(`Scope 2 Annual CO2: ${summary.totalAnnualCo2Tons} t CO2e/yr (CEA)`, margin + 4, y + 13.5);
  doc.text(`Waste: ${summary.avgWasteKgPerDay} kg/day`, margin + 88, y + 13.5);
  doc.text(
    `CPCB BWG: ${summary.isCpcbBwg ? 'Applicable (>=100 kg/d)' : 'Below Threshold'}`,
    margin + 122,
    y + 13.5
  );
  doc.setTextColor(82, 99, 91);
  doc.setFontSize(7.4);
  doc.text(
    `Tariff Mode: ${BESCOM_TARIFF_CATALOG[bescomBill.category].name} · Effective INR ${bescomBill.effectiveRateInrPerKwh}/kWh · Grid Factor ${assumptions.gridEmissionFactorKgPerKwh} kg CO2/kWh`,
    margin + 4,
    y + 21
  );

  // BESCOM Slab & ToD Billing Breakdown Box
  y += 32;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(11);
  doc.text('1. BESCOM Utility Slab, ToD & Power Factor Cost Summary', margin, y);
  y += 5;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(217, 226, 220);
  doc.roundedRect(margin, y, contentWidth, 21, 1.5, 1.5, 'FD');
  doc.setFontSize(8.2);
  doc.setTextColor(32, 52, 43);
  doc.text(
    `Monthly Total: ${bescomBill.monthlyKwh.toLocaleString()} kWh  |  Energy Charge: INR ${bescomBill.energyChargeInr.toLocaleString()}  |  Demand (${assumptions.contractDemandKva ?? 420} kVA): INR ${bescomBill.demandChargeInr.toLocaleString()}`,
    margin + 4,
    y + 7
  );
  doc.text(
    `ToD Adjustment: ${bescomBill.todAdjustmentInr >= 0 ? '+' : ''}INR ${bescomBill.todAdjustmentInr.toLocaleString()}  |  PF (${assumptions.powerFactor ?? 0.96} · ${bescomBill.pfStatus}): ${bescomBill.powerFactorAdjustmentInr >= 0 ? '+' : ''}INR ${bescomBill.powerFactorAdjustmentInr.toLocaleString()}  |  FPPCA+Duty: INR ${bescomBill.fppcaAndDutyInr.toLocaleString()}`,
    margin + 4,
    y + 13
  );
  doc.setTextColor(27, 77, 58);
  doc.text(
    `Estimated Monthly BESCOM Bill: INR ${bescomBill.totalBillInr.toLocaleString()} (Effective INR ${bescomBill.effectiveRateInrPerKwh}/kWh)`,
    margin + 4,
    y + 18.5
  );

  // Building Table
  y += 28;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(11);
  doc.text('2. Building-Wise Energy (BEE EPI) & Water (CPHEEO LPCD) Audit Table', margin, y);
  y += 6;
  doc.setFontSize(7.6);
  doc.setTextColor(82, 99, 91);
  doc.text('Code', margin, y);
  doc.text('Building', margin + 14, y);
  doc.text('Area m²', margin + 68, y);
  doc.text('kWh/mo', margin + 88, y);
  doc.text('EPI/yr', margin + 108, y);
  doc.text('Water LPCD', margin + 130, y);
  doc.text('Norm', margin + 158, y);
  doc.text('Waste kg', margin + 174, y);
  y += 2;
  doc.line(margin, y, pageWidth - margin, y);
  y += 4.8;

  doc.setTextColor(16, 32, 26);
  summary.rows.forEach((r) => {
    doc.text(r.code, margin, y);
    doc.text(r.name.length > 26 ? `${r.name.slice(0, 24)}..` : r.name, margin + 14, y);
    doc.text(String(r.floorAreaSqm), margin + 68, y);
    doc.text(r.monthlyKwh.toLocaleString(), margin + 88, y);
    doc.text(String(r.annualEpiKwhPerSqmYr), margin + 108, y);
    doc.text(`${r.waterLpcd} (${r.waterStatus === 'Within norm' ? 'OK' : 'High'})`, margin + 130, y);
    doc.text(String(r.waterNormLpcd), margin + 158, y);
    doc.text(r.monthlyWasteKg.toLocaleString(), margin + 174, y);
    y += 5.2;
  });

  // Page 2: Embedded YoY Chart + Multi-Year NAAC Comparison + Scope 3 & E-Waste
  doc.addPage();
  y = 18;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12);
  doc.text('3. Multi-Year NAAC Trajectory (2024–25 vs. 2025–26 vs. 2026–27 Live)', margin, y);
  y += 5;

  const chartPng = renderYoYChartDataUrl(yoyRows);
  if (chartPng) {
    doc.addImage(chartPng, 'PNG', margin, y, contentWidth, 62);
    y += 66;
  } else {
    // Vector fallback when running without DOM canvas
    doc.setFillColor(246, 248, 245);
    doc.setDrawColor(217, 226, 220);
    doc.roundedRect(margin, y, contentWidth, 34, 2, 2, 'FD');
    const maxMwh = Math.max(1, ...yoyRows.map((r) => r.electricityMwh));
    yoyRows.forEach((row, idx) => {
      const bx = margin + 10 + idx * 58;
      const barH = Math.max(4, Math.round((row.electricityMwh / maxMwh) * 18));
      doc.setFillColor(27, 77, 58);
      doc.rect(bx, y + 24 - barH, 16, barH, 'F');
      doc.setFontSize(7.5);
      doc.setTextColor(16, 32, 26);
      doc.text(`${row.academicYear}: ${row.electricityMwh} MWh`, bx - 2, y + 30);
    });
    y += 38;
  }

  doc.setFontSize(7.8);
  doc.setTextColor(82, 99, 91);
  doc.text('Academic Year', margin, y);
  doc.text('Electricity (MWh)', margin + 42, y);
  doc.text('Water (kL)', margin + 78, y);
  doc.text('Diversion %', margin + 105, y);
  doc.text('Scope 2 (t)', margin + 132, y);
  doc.text('Scope 3 (t)', margin + 158, y);
  doc.text('Total CO2e', margin + 180, y);
  y += 2;
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  doc.setTextColor(16, 32, 26);
  yoyRows.forEach((row) => {
    doc.text(row.academicYear, margin, y);
    doc.text(String(row.electricityMwh), margin + 42, y);
    doc.text(row.waterKl.toLocaleString(), margin + 78, y);
    doc.text(`${row.wasteDiversionPct}%`, margin + 105, y);
    doc.text(String(row.scope2CarbonTons), margin + 132, y);
    doc.text(String(row.scope3CarbonTons), margin + 158, y);
    doc.text(`${row.totalCarbonTons} t`, margin + 180, y);
    y += 5.2;
  });

  // Scope 3 Campus Mobility
  y += 6;
  doc.setFontSize(11.5);
  doc.text('4. Scope 3 Campus Commuter Mobility & IT E-Waste (Form-6)', margin, y);
  y += 5.5;
  doc.setFontSize(8.3);
  doc.setTextColor(32, 52, 43);
  doc.text(
    `Commuter Cohorts: ${mobilityTotals.totalParticipants.toLocaleString()} participants · Clean Transit Share: ${mobilityTotals.cleanTransitSharePct}% · Annual Avoided vs ICE: ${mobilityTotals.annualAvoidedVsIceKgCo2.toLocaleString()} kg CO2e/yr`,
    margin,
    y
  );
  y += 5;
  scope3Mobility.slice(0, 6).forEach((m) => {
    doc.setFontSize(7.8);
    doc.text(
      `• ${MOBILITY_MODE_LABEL[m.mode]}: ${m.participants} riders · ${m.tripsPerWeek} trips/wk · avg ${m.avgDistanceKm} km (${m.month})`,
      margin + 2,
      y
    );
    y += 4.3;
  });

  y += 3;
  doc.setFontSize(8.3);
  doc.setTextColor(16, 32, 26);
  doc.text(
    `IT E-Waste Form-6 Register: ${ewasteTotals.totalWeightKg} kg logged across ${ewasteTotals.totalManifests} manifest(s) · ${ewasteTotals.certifiedSharePct}% certified recycled (${ewasteTotals.hazardousMetalsRecoveredKg} kg heavy metals recovered)`,
    margin,
    y
  );
  y += 5;
  if (ewasteManifests.length === 0) {
    doc.setFontSize(7.8);
    doc.setTextColor(82, 99, 91);
    doc.text('No e-waste Form-6 manifests recorded in the current workspace.', margin + 2, y);
    y += 4.5;
  } else {
    ewasteManifests.slice(0, 6).forEach((ew) => {
      doc.setFontSize(7.8);
      doc.setTextColor(32, 52, 43);
      doc.text(
        `• [${ew.form6Status.toUpperCase()}] ${ew.manifestCode} (${ew.buildingId.toUpperCase()}) · ${EWASTE_CATEGORY_LABEL[ew.category]}: ${ew.weightKg} kg via ${ew.recyclerName} (${ew.disposalDate})`,
        margin + 2,
        y
      );
      y += 4.3;
    });
  }

  // Page 3: Conservation Actions, Before-and-After Changes & Evidence Appendix
  doc.addPage();
  y = 18;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(11.5);
  doc.text('5. Verified Interventions, Change Records & Action Plan', margin, y);
  y += 6;
  doc.setFontSize(8.1);
  interventions.slice(0, 5).forEach((item) => {
    const line = `• [${item.status.toUpperCase()}] ${item.title} (${item.buildingId.toUpperCase()}) — Est. INR ${item.annualSavingInr.toLocaleString()}/yr · ${item.co2SavedKg.toLocaleString()} kg CO2e/yr`;
    const wrapped = doc.splitTextToSize(line, contentWidth);
    doc.setTextColor(32, 52, 43);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.2 + 1.2;
  });

  y += 3;
  changeRecords.slice(0, 4).forEach((chg) => {
    const delta = computeChangeDelta(chg, assumptions);
    doc.setTextColor(27, 77, 58);
    doc.text(
      `• Change Record (${chg.buildingId.toUpperCase()}): ${chg.title} — ${chg.beforeValue} -> ${chg.afterValue} ${chg.unit} (${delta.percentChange}% | Est. INR ${delta.estimatedAnnualCostSavedInr.toLocaleString()}/yr)`,
      margin,
      y
    );
    y += 4.6;
  });

  y += 3;
  tasks.slice(0, 5).forEach((t) => {
    const line = `• Task [${t.status.replace('_', ' ').toUpperCase()}] ${t.buildingId.toUpperCase()} (${t.departmentCode}): ${t.title} — ${t.estimatedSavings}`;
    const wrapped = doc.splitTextToSize(line, contentWidth);
    doc.setTextColor(62, 78, 71);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4 + 1;
  });

  // Geo-Tagged Evidence & Meter Photos
  y += 6;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(11.5);
  doc.text('6. Geo-Tagged Field Readings & Evidence Photo Appendix', margin, y);
  y += 6;

  const evidenceReadings = fieldReadings.slice(0, 6);
  if (evidenceReadings.length === 0) {
    doc.setFontSize(8.2);
    doc.setTextColor(82, 99, 91);
    doc.text('No field meter or scanned-bill evidence submissions recorded yet.', margin, y);
    y += 8;
  } else {
    for (const reading of evidenceReadings) {
      if (y > 246) {
        doc.addPage();
        y = 18;
      }
      const boxH = 24;
      doc.setFillColor(246, 248, 245);
      doc.setDrawColor(217, 226, 220);
      doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, 'FD');

      let textStartX = margin + 4;
      if (reading.photoUrl) {
        const fetched = await fetchImageAsDataUrl(reading.photoUrl);
        if (fetched) {
          doc.addImage(fetched.dataUrl, fetched.format, margin + 3, y + 3, 24, 18);
          textStartX = margin + 31;
        }
      }

      doc.setFontSize(8.4);
      doc.setTextColor(16, 32, 26);
      doc.text(
        `${reading.buildingCode} · ${reading.resource.toUpperCase()} · ${reading.value.toLocaleString()} ${reading.unit} (${reading.month}) · [${reading.approvalStatus.toUpperCase()}]`,
        textStartX,
        y + 7
      );
      doc.setFontSize(7.5);
      doc.setTextColor(62, 78, 71);
      const geoLabel = reading.geoTag
        ? `GPS ${reading.geoTag.lat.toFixed(5)}, ${reading.geoTag.lng.toFixed(5)} (${reading.geofenceStatus === 'verified_on_site' ? 'On-site verified' : reading.geofenceStatus === 'off_site' ? `Off-site ${reading.geofenceDistanceMeters ?? 0} m` : 'Geo-tagged'})`
        : 'No GPS tag';
      doc.text(
        `Submitted by ${reading.submittedByName} (${reading.source}) · ${geoLabel}`,
        textStartX,
        y + 13
      );
      doc.setTextColor(82, 99, 91);
      doc.text(
        `Proof: ${reading.photoFileName || 'Manual entry'} · ${reading.notes.slice(0, 72)}`,
        textStartX,
        y + 19
      );
      y += boxH + 4;
    }
  }

  // Final Compliance & Sign-Off Block
  if (y > 210) {
    doc.addPage();
    y = 20;
  } else {
    y += 4;
  }
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(11.5);
  doc.text('7. Government Compliance Benchmarks & NAAC Declaration', margin, y);
  y += 6;
  GOV_REFERENCE_SOURCES.forEach((src) => {
    doc.setFontSize(7.8);
    doc.setTextColor(27, 77, 58);
    doc.textWithLink(`${src.shortName} — ${src.title} (${src.keyBenchmark})`, margin, y, { url: src.url });
    y += 4.6;
  });

  y += 6;
  doc.setFontSize(8.2);
  doc.setTextColor(62, 78, 71);
  const decl = doc.splitTextToSize(
    'We confirm that campus energy, water, Scope 3 mobility, IT e-waste Form-6 manifests, and field evidence logs in this NAAC Criterion 7.1 Green Audit Dossier have been reviewed for internal submission and continuous sustainability planning at Acharya Bangalore B-School (ABBS), Bengaluru.',
    contentWidth
  );
  doc.text(decl, margin, y);
  y += 22;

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
  doc.setFontSize(7.6);
  doc.setTextColor(82, 99, 91);
  doc.text('Signature & Date', margin, y);
  doc.text('Signature, Seal & Date', margin + colW + 18, y);

  doc.save(`earthlytics-naac-criterion-7-green-audit-${summary.latestMonth}.pdf`);
}

export interface CustomCampusExportMetrics {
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

export function exportCustomCampusPdf(
  campus: CustomCampus,
  metrics: CustomCampusExportMetrics
): void {
  const doc = new jsPDF();
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const safeSlug = campus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'campus';

  doc.setFillColor(16, 32, 26);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(9);
  doc.text('EARTHLYTICS · ANY-CAMPUS SUSTAINABILITY REPORT', margin, 11);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(campus.name.slice(0, 46), margin, 20);
  doc.setFontSize(9.5);
  doc.text(`${campus.campusType} · ${campus.location} · AY ${campus.academicYear}`, margin, 28);

  let y = 44;
  doc.setFillColor(246, 248, 245);
  doc.setDrawColor(217, 226, 220);
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'FD');
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(10);
  doc.text(`Overall Score: ${metrics.overallScore}/100 (Grade ${metrics.grade})`, margin + 4, y + 8);
  doc.setFontSize(8.8);
  doc.setTextColor(62, 78, 71);
  doc.text(
    `Electricity: ${metrics.totalElec.toLocaleString()} kWh/mo (${metrics.kwhPerStudent} kWh/student)   |   Water: ${metrics.totalWater.toLocaleString()} kL/mo (${metrics.klPerStudent} kL/student)`,
    margin + 4,
    y + 15
  );
  doc.text(
    `Waste: ${metrics.totalWaste.toLocaleString()} kg/mo (${metrics.diversionPct}% diverted)   |   Est. Annual Cost: INR ${metrics.annualCostInr.toLocaleString()}   |   CO2e: ${metrics.annualCo2Tonnes} t/yr`,
    margin + 4,
    y + 20.5
  );

  y += 32;
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12);
  doc.text('Buildings & Zones Breakdown', margin, y);
  y += 6;
  doc.setFontSize(8);
  doc.setTextColor(82, 99, 91);
  doc.text('Zone', margin, y);
  doc.text('Category', margin + 54, y);
  doc.text('Area m2', margin + 96, y);
  doc.text('kWh/mo', margin + 118, y);
  doc.text('kL/mo', margin + 142, y);
  doc.text('Waste kg', margin + 162, y);
  doc.text('Recy%', margin + 182, y);
  y += 2;
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  doc.setTextColor(16, 32, 26);
  campus.areas.forEach((a) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.text(a.name.slice(0, 28), margin, y);
    doc.text(a.category.slice(0, 20), margin + 54, y);
    doc.text(String(a.areaSqm), margin + 96, y);
    doc.text(String(a.electricityKwh), margin + 118, y);
    doc.text(String(a.waterKl), margin + 142, y);
    doc.text(String(a.wasteKg), margin + 162, y);
    doc.text(`${a.recycledPct}%`, margin + 182, y);
    y += 5.5;
  });

  if (metrics.recommendations.length > 0) {
    y += 8;
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    doc.setTextColor(16, 32, 26);
    doc.text('Priority Recommendations', margin, y);
    y += 6;
    doc.setFontSize(8.5);
    doc.setTextColor(62, 78, 71);
    metrics.recommendations.forEach((rec) => {
      const wrapped = doc.splitTextToSize(`• ${rec}`, contentWidth);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 4.5 + 2;
    });
  }

  doc.save(`earthlytics-${safeSlug}-report.pdf`);
}

export async function exportCustomCampusExcel(
  campus: CustomCampus,
  metrics: CustomCampusExportMetrics
): Promise<void> {
  const safeSlug = campus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'campus';

  const summaryRows = [
    { Metric: 'Campus Name', Value: campus.name },
    { Metric: 'Location', Value: campus.location },
    { Metric: 'Campus Type', Value: campus.campusType },
    { Metric: 'Academic Year', Value: campus.academicYear },
    { Metric: 'Total Students', Value: campus.totalStudents },
    { Metric: 'Overall Sustainability Score', Value: `${metrics.overallScore}/100 (Grade ${metrics.grade})` },
    { Metric: 'Monthly Electricity (kWh)', Value: metrics.totalElec },
    { Metric: 'Monthly Water (kL)', Value: metrics.totalWater },
    { Metric: 'Monthly Waste (kg)', Value: metrics.totalWaste },
    { Metric: 'Waste Diversion (%)', Value: metrics.diversionPct },
    { Metric: 'Estimated Annual Cost (INR)', Value: metrics.annualCostInr },
    { Metric: 'Estimated Annual Emissions (t CO2e)', Value: metrics.annualCo2Tonnes },
  ];

  const areaRows = campus.areas.map((a) => ({
    Name: a.name,
    Category: a.category,
    AreaSqm: a.areaSqm,
    Occupants: a.occupants,
    Electricity_kWh_mo: a.electricityKwh,
    Water_kL_mo: a.waterKl,
    Waste_kg_mo: a.wasteKg,
    Recycled_Pct: a.recycledPct,
  }));

  const recRows = metrics.recommendations.map((rec, idx) => ({
    Priority: idx + 1,
    Recommendation: rec,
  }));

  const sheets: ExcelWriteSheet<FileContent>[] = [
    buildSheetDefinition('CampusSummary', summaryRows),
    buildSheetDefinition('BuildingsAndZones', areaRows),
    buildSheetDefinition('Recommendations', recRows),
  ];

  const blob = await writeXlsxFile(sheets).toBlob();
  triggerBlobDownload(
    blob,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    `earthlytics-${safeSlug}-workbook.xlsx`
  );
}
