import type {
  AnomalyAlert,
  AuditLog,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  Intervention,
  OccupancyPeriod,
  RoleMode,
} from '../types/earthlytics';

export interface EcoMindCitationRecord {
  recordId: string;
  label: string;
  recordType: 'verified' | 'near_campus_ref' | 'concept_estimate' | 'anomaly' | 'task' | 'intervention';
  period: string;
  valueSummary: string;
}

export interface EcoMindCitations {
  auditPeriod: string;
  baselineRange: string;
  totalLogsConsidered: number;
  verifiedLogsConsidered: number;
  citedRecords: EcoMindCitationRecord[];
  assumptions: string[];
}

export interface EcoMindMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: EcoMindCitations;
}

export async function askEcoMind(params: {
  question: string;
  history: EcoMindMessage[];
  buildingFocus?: string;
  auditPeriod?: string;
  roleMode: RoleMode;
  buildings: CampusBuilding[];
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  tasks: ConservationTask[];
  interventions: Intervention[];
  occupancyPeriods?: OccupancyPeriod[];
  settings?: CampusSettings;
}): Promise<{ answer: string; model: string; citations?: EcoMindCitations }> {
  const {
    question,
    history,
    buildingFocus,
    auditPeriod,
    roleMode,
    buildings,
    logs,
    anomalies,
    tasks,
    interventions,
    occupancyPeriods,
    settings,
  } = params;
  const months = [...new Set(logs.map((l) => l.month))].sort();
  const latestMonth = auditPeriod || months[months.length - 1] || '2026-12';
  const latestLogs = logs.filter((l) => l.month === latestMonth);
  const baselineRange = months.length > 1 ? `${months[0]} to ${months[months.length - 1]}` : latestMonth;

  const buildingStats = buildings.map((b) => {
    const e = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? b.baselineElectricityKwh;
    const w = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? b.baselineWaterKl;
    const s = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? b.baselineWasteKg;
    return {
      code: b.code,
      name: b.name,
      category: b.category,
      isConcept: Boolean(b.isConcept),
      isNearCampusRef: Boolean(b.isNearCampusRef),
      electricityKwh: e,
      waterKl: w,
      wasteKg: s,
      occupancy: b.occupancy,
      floorAreaSqm: b.floorAreaSqm,
    };
  });

  const bCode = new Map(buildings.map((b) => [b.id, b.code]));

  const campusSnapshot = {
    campusName: `Acharya Bangalore B-School (ABBS), Bengaluru (${latestMonth})`,
    auditPeriod: latestMonth,
    baselineRange,
    totalLogsConsidered: latestLogs.length,
    verifiedLogsConsidered: latestLogs.filter((l) => l.verified).length,
    totalBuildings: buildings.length,
    totalElectricityKwh: buildingStats.reduce((sum, b) => sum + b.electricityKwh, 0),
    totalWaterKl: buildingStats.reduce((sum, b) => sum + b.waterKl, 0),
    totalWasteKg: buildingStats.reduce((sum, b) => sum + b.wasteKg, 0),
    activeAnomaliesCount: anomalies.filter((a) => a.status !== 'resolved').length,
    openTasksCount: tasks.filter((t) => t.status !== 'completed').length,
    buildings: buildingStats,
    occupancyPeriod: occupancyPeriods?.[0]?.label,
    emissionFactorKgPerKwh: settings?.gridEmissionFactorKgPerKwh,
    anomalies: anomalies.slice(0, 15).map((a) => ({
      id: a.id,
      buildingCode: bCode.get(a.buildingId) || a.buildingId.toUpperCase(),
      resource: a.resource,
      severity: a.severity,
      summary: (a.reasonFlagged || a.summary).slice(0, 220),
    })),
    tasks: tasks.slice(0, 20).map((t) => ({
      id: t.id,
      title: t.title.slice(0, 140),
      status: t.status,
      buildingCode: bCode.get(t.buildingId) || t.buildingId.toUpperCase(),
      estimatedSavings: t.estimatedSavings.slice(0, 100),
    })),
    interventions: interventions.slice(0, 15).map((i) => ({
      id: i.id,
      title: i.title.slice(0, 140),
      status: i.status,
      verificationStatus: i.verificationStatus ?? (i.status === 'verified' ? 'verified' : 'unverified'),
      impactSummary: `${i.beforeMetric} -> ${i.afterMetric}, INR ${i.annualSavingInr}/yr, ${i.co2SavedKg} kg CO2/yr`.slice(0, 180),
    })),
  };

  const res = await fetch('/api/ecomind', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      history: history.slice(-8),
      buildingFocus,
      roleMode,
      campusSnapshot,
    }),
  });

  const data = (await res.json()) as {
    answer?: string;
    model?: string;
    citations?: EcoMindCitations;
    error?: string;
  };
  if (!res.ok || !data.answer) {
    throw new Error(data.error || 'EcoMind AI request failed.');
  }
  return {
    answer: data.answer,
    model: data.model || 'gemini-helium',
    citations: data.citations,
  };
}
