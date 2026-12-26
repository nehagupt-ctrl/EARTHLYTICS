import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  AnomalyAlert,
  AuditLog,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  CustomCampus,
  ResourceType,
} from '../types/earthlytics';

export function exportAuditPdf(params: {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  tasks: ConservationTask[];
  settings: CampusSettings;
}) {
  const { buildings, logs, anomalies, tasks, settings } = params;
  const doc = new jsPDF();
  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  const monthLogs = logs.filter((l) => l.month === latestMonth);

  const totalE = monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
  const totalW = monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
  const totalS = monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
  const co2Kg = Math.round(totalE * settings.gridEmissionFactorKgPerKwh);

  // Header band
  doc.setFillColor(16, 32, 26);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('Earthlytics Sustainability Audit Report', 14, 15);
  doc.setFontSize(10);
  doc.text(`${settings.campusName} · ${settings.location}`, 14, 23);
  doc.text(`Period: ${latestMonth} · Academic Year ${settings.academicYear}`, 14, 29);

  // Executive KPIs
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(13);
  doc.text('Executive Resource Summary', 14, 46);
  doc.setFontSize(10);
  doc.text(`Electricity: ${totalE.toLocaleString()} kWh  (Est. INR ${Math.round(totalE * settings.electricityTariffInr).toLocaleString()})`, 14, 54);
  doc.text(`Water: ${totalW.toLocaleString()} kL  (Est. INR ${Math.round(totalW * settings.waterTariffInr).toLocaleString()})`, 14, 61);
  doc.text(`Waste: ${totalS.toLocaleString()} kg`, 14, 68);
  doc.text(`Estimated Electricity Carbon Footprint: ${co2Kg.toLocaleString()} kg CO2e`, 14, 75);
  doc.text(`Open Anomalies: ${anomalies.filter((a) => a.status !== 'resolved').length} · Active Tasks: ${tasks.filter((t) => t.status !== 'completed').length}`, 14, 82);

  // Building Breakdown
  doc.setFontSize(13);
  doc.text('Building Breakdown (Latest Month)', 14, 96);
  doc.setFontSize(9);
  let y = 104;
  doc.text('Code', 14, y);
  doc.text('Building', 29, y);
  doc.text('Electricity (kWh)', 104, y);
  doc.text('Water (kL)', 140, y);
  doc.text('Waste (kg)', 168, y);
  y += 2;
  doc.line(14, y, 196, y);
  y += 6;

  buildings.forEach((b) => {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    const e = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
    const w = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
    const s = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? 0;
    const label = b.name.length > 36 ? `${b.name.slice(0, 34)}..` : b.name;
    doc.text(b.code, 14, y);
    doc.text(label, 29, y);
    doc.text(e.toLocaleString(), 104, y);
    doc.text(w.toLocaleString(), 140, y);
    doc.text(s.toLocaleString(), 168, y);
    y += 6.5;
  });

  // Anomalies
  y += 6;
  if (y > 250) {
    doc.addPage();
    y = 20;
  }
  doc.setFontSize(13);
  doc.text('Flagged Anomalies', 14, y);
  y += 7;
  doc.setFontSize(9);
  anomalies.forEach((a) => {
    const bCode = buildings.find((b) => b.id === a.buildingId)?.code || a.buildingId.toUpperCase();
    const text = `[${a.severity.toUpperCase()}] ${bCode} · ${a.resource} (${a.month}): ${a.actualValue.toLocaleString()} vs ${a.baselineMean.toLocaleString()} ${a.unit} baseline (+${a.deviationPct}%). Why: ${a.reasonFlagged || a.summary}`;
    const lines = doc.splitTextToSize(text, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.8 + 2.5;
  });

  doc.setFontSize(8);
  doc.setTextColor(100, 110, 105);
  doc.text(
    'Note: Kiosks ENK, WSK, and WTK are proposed concept stations. Hostel Zone (HST) is a near-campus reference.',
    14,
    288
  );

  doc.save(`earthlytics-abbs-audit-${latestMonth}.pdf`);
}

export function exportAuditExcel(buildings: CampusBuilding[], logs: AuditLog[], tasks: ConservationTask[]) {
  const wb = XLSX.utils.book_new();
  const bMap = new Map(buildings.map((b) => [b.id, b]));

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
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(logRows), 'AuditLogs');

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

  XLSX.writeFile(wb, 'earthlytics-abbs-campus-data.xlsx');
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
    const buildingCode = String(row.BuildingCode ?? row.buildingCode ?? row.code ?? row.Code ?? '')
      .trim()
      .toUpperCase();
    const month = String(row.Month ?? row.month ?? '').trim();
    const resourceRaw = String(row.Resource ?? row.resource ?? '').trim().toLowerCase();
    const value = Number(row.Value ?? row.value ?? NaN);
    const notes = String(row.Notes ?? row.notes ?? '').trim();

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

export interface CustomCampusComputedMetrics {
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

export function exportCustomCampusPdf(campus: CustomCampus, metrics: CustomCampusComputedMetrics) {
  const doc = new jsPDF();

  doc.setFillColor(17, 39, 30);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFillColor(217, 168, 65);
  doc.rect(0, 36, 210, 2.5, 'F');

  doc.setTextColor(250, 204, 21);
  doc.setFontSize(10);
  doc.text('EARTHLYTICS MULTI-CAMPUS SUSTAINABILITY REPORT', 14, 13);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(campus.name.slice(0, 54), 14, 22);
  doc.setFontSize(9.5);
  doc.setTextColor(217, 226, 220);
  doc.text(`${campus.campusType} · ${campus.location} · AY ${campus.academicYear} · ${campus.totalStudents.toLocaleString()} Students`, 14, 30);

  doc.setTextColor(16, 32, 26);
  doc.setFontSize(12);
  doc.text('Executive Summary', 14, 49);
  doc.setFontSize(10);
  doc.text(`Overall Sustainability Score: ${metrics.overallScore}/100 (Grade ${metrics.grade})`, 14, 57);
  doc.text(`Monthly Electricity: ${metrics.totalElec.toLocaleString()} kWh (${metrics.kwhPerStudent} kWh/student · ${metrics.kwhPerSqm} kWh/sq m)`, 14, 64);
  doc.text(`Monthly Water: ${metrics.totalWater.toLocaleString()} kL (${metrics.klPerStudent} kL/student)`, 14, 71);
  doc.text(`Monthly Waste: ${metrics.totalWaste.toLocaleString()} kg (${metrics.diversionPct}% recycled · ${metrics.recycledWaste.toLocaleString()} kg diverted)`, 14, 78);
  doc.text(`Estimated Annual Carbon Footprint: ${metrics.annualCo2Tonnes} tCO2e / year`, 14, 85);
  doc.text(`Estimated Annual Utility Spend: INR ${metrics.annualCostInr.toLocaleString()} / year`, 14, 92);

  doc.setFontSize(12);
  doc.text('Campus Areas Breakdown', 14, 106);
  doc.setFontSize(8.5);
  let y = 114;
  doc.text('Area Name', 14, y);
  doc.text('Category', 74, y);
  doc.text('kWh/mo', 118, y);
  doc.text('kL/mo', 142, y);
  doc.text('kg/mo', 162, y);
  doc.text('Recycled', 182, y);
  y += 2;
  doc.line(14, y, 196, y);
  y += 6;

  campus.areas.forEach((a) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    const label = a.name.length > 30 ? `${a.name.slice(0, 28)}..` : a.name;
    doc.text(label, 14, y);
    doc.text(a.category.slice(0, 18), 74, y);
    doc.text(a.electricityKwh.toLocaleString(), 118, y);
    doc.text(a.waterKl.toLocaleString(), 142, y);
    doc.text(a.wasteKg.toLocaleString(), 162, y);
    doc.text(`${a.recycledPct}%`, 182, y);
    y += 6.5;
  });

  y += 8;
  if (y > 248) {
    doc.addPage();
    y = 20;
  }
  doc.setFontSize(12);
  doc.text('Priority Recommendations', 14, y);
  y += 7;
  doc.setFontSize(9.5);
  const recs = metrics.recommendations.length
    ? metrics.recommendations
    : ['Continue monthly metering and maintain current conservation practices across all campus zones.'];
  recs.forEach((rec) => {
    const lines = doc.splitTextToSize(`• ${rec}`, 180);
    doc.text(lines, 14, y);
    y += lines.length * 5 + 2;
  });

  doc.setFontSize(8);
  doc.setTextColor(100, 110, 105);
  doc.text(`Generated by Earthlytics Multi-Campus Auditor · ${new Date().toLocaleDateString()}`, 14, 288);

  const safeName = campus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
  doc.save(`earthlytics-${safeName || 'campus'}-report.pdf`);
}

export function exportCustomCampusExcel(campus: CustomCampus, metrics: CustomCampusComputedMetrics) {
  const wb = XLSX.utils.book_new();
  const summaryRows = [
    { Metric: 'Campus Name', Value: campus.name },
    { Metric: 'Location', Value: campus.location },
    { Metric: 'Institution Type', Value: campus.campusType },
    { Metric: 'Academic Year', Value: campus.academicYear },
    { Metric: 'Total Students', Value: campus.totalStudents },
    { Metric: 'Total Built Area (sq m)', Value: metrics.totalSqm },
    { Metric: 'Overall Sustainability Score', Value: `${metrics.overallScore}/100 (${metrics.grade})` },
    { Metric: 'Monthly Electricity (kWh)', Value: metrics.totalElec },
    { Metric: 'Electricity per Student (kWh/mo)', Value: metrics.kwhPerStudent },
    { Metric: 'Monthly Water (kL)', Value: metrics.totalWater },
    { Metric: 'Water per Student (kL/mo)', Value: metrics.klPerStudent },
    { Metric: 'Monthly Waste (kg)', Value: metrics.totalWaste },
    { Metric: 'Waste Diversion (%)', Value: metrics.diversionPct },
    { Metric: 'Annual Carbon Footprint (tCO2e)', Value: metrics.annualCo2Tonnes },
    { Metric: 'Estimated Annual Cost (INR)', Value: metrics.annualCostInr },
  ];

  const areaRows = campus.areas.map((a) => ({
    AreaName: a.name,
    Category: a.category,
    AreaSqm: a.areaSqm,
    Occupants: a.occupants,
    ElectricityKwhPerMonth: a.electricityKwh,
    WaterKlPerMonth: a.waterKl,
    WasteKgPerMonth: a.wasteKg,
    RecycledPct: a.recycledPct,
  }));

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(areaRows), 'CampusAreas');

  const safeName = campus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
  XLSX.writeFile(wb, `earthlytics-${safeName || 'campus'}-audit.xlsx`);
}
