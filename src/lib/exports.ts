import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  AnomalyAlert,
  AuditLog,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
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
    const lines = doc.splitTextToSize(`[${a.severity.toUpperCase()}] ${bCode} · ${a.resource}: ${a.summary}`, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.8 + 2;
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
