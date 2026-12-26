import { getActiveOccupancyFactor } from './auditMetrics';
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
  occupancyAssumption: string;
  tariffAssumption: string;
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
    occupancyPeriods = [],
    settings,
  } = params;

  const sortedMonths = [...new Set(logs.map((l) => l.month))].sort();
  const activePeriod = auditPeriod && sortedMonths.includes(auditPeriod)
    ? auditPeriod
    : sortedMonths[sortedMonths.length - 1] || '2026-12';
  const baselineRange =
    sortedMonths.length > 0
      ? `${sortedMonths[0]} to ${sortedMonths[sortedMonths.length - 1]} (${sortedMonths.length} months)`
      : activePeriod;

  const periodLogs = logs.filter((l) => l.month === activePeriod);
  const occContext = getActiveOccupancyFactor(activePeriod, occupancyPeriods);
  const occupancyAssumption = occContext.period
    ? `${occContext.period.label} (${occContext.activeTotal.toLocaleString()} active occupants, ${occContext.period.operatingDays} operating days)`
    : 'Standard academic term occupancy assumption';
  const tariffAssumption = settings
    ? `INR ${settings.electricityTariffInr}/kWh · INR ${settings.waterTariffInr}/kL · ${settings.gridEmissionFactorKgPerKwh} kg CO2e/kWh`
    : 'INR 8.5/kWh · INR 60/kL · 0.82 kg CO2e/kWh';

  const buildingStats = buildings.map((b) => {
    const eLog = periodLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity');
    const wLog = periodLogs.find((l) => l.buildingId === b.id && l.resource === 'water');
    const sLog = periodLogs.find((l) => l.buildingId === b.id && l.resource === 'waste');
    const e = eLog?.value ?? b.baselineElectricityKwh;
    const w = wLog?.value ?? b.baselineWaterKl;
    const s = sLog?.value ?? b.baselineWasteKg;
    const effOcc = Math.max(1, Math.round(b.occupancy * occContext.factor));
    return {
      code: b.code,
      name: b.name,
      category: b.category,
      isConcept: Boolean(b.isConcept),
      isNearCampusRef: Boolean(b.isNearCampusRef),
      recordId: eLog?.id || `${b.id}-${activePeriod}-e`,
      recordType: b.isConcept
        ? 'concept_estimate'
        : b.isNearCampusRef
          ? 'near_campus_ref'
          : 'verified',
      verified: Boolean(eLog?.verified ?? !b.isConcept),
      electricityKwh: e,
      waterKl: w,
      wasteKg: s,
      occupancy: effOcc,
      floorAreaSqm: b.floorAreaSqm,
      kwhPerSqm: Number((e / Math.max(1, b.floorAreaSqm)).toFixed(2)),
      kwhPerOcc: Number((e / effOcc).toFixed(1)),
    };
  });

  const bCode = new Map(buildings.map((b) => [b.id, b.code]));

  const campusSnapshot = {
    campusName: `Acharya Bangalore B-School (ABBS), Bengaluru (${activePeriod})`,
    auditPeriod: activePeriod,
    baselineRange,
    occupancyAssumption,
    tariffAssumption,
    recordCounts: {
      auditLogs: periodLogs.length,
      verifiedLogs: periodLogs.filter((l) => l.verified).length,
      conceptBuildings: buildings.filter((b) => b.isConcept).length,
      anomalies: anomalies.length,
      tasks: tasks.length,
      interventions: interventions.length,
    },
    totalBuildings: buildings.length,
    totalElectricityKwh: buildingStats.reduce((sum, b) => sum + b.electricityKwh, 0),
    totalWaterKl: buildingStats.reduce((sum, b) => sum + b.waterKl, 0),
    totalWasteKg: buildingStats.reduce((sum, b) => sum + b.wasteKg, 0),
    activeAnomaliesCount: anomalies.filter((a) => a.status !== 'resolved').length,
    openTasksCount: tasks.filter((t) => t.status !== 'completed').length,
    buildings: buildingStats,
    anomalies: anomalies.slice(0, 15).map((a) => ({
      id: a.id,
      buildingCode: bCode.get(a.buildingId) || a.buildingId.toUpperCase(),
      resource: a.resource,
      month: a.month,
      severity: a.severity,
      actualValue: a.actualValue,
      baselineMean: a.baselineMean,
      deviationPct: a.deviationPct,
      thresholdRule: a.thresholdRule.slice(0, 200),
      summary: a.summary.slice(0, 220),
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
      verificationStatus: i.verificationStatus,
      verifierName: i.verifierName.slice(0, 100),
      evidenceRef: i.evidenceRef.slice(0, 180),
      baselinePeriod: i.baselinePeriod.slice(0, 60),
      followUpPeriod: i.followUpPeriod.slice(0, 60),
      impactSummary: `${i.beforeMetric} -> ${i.afterMetric}, INR ${i.annualSavingInr}/yr, ${i.co2SavedKg} kg CO2/yr`.slice(0, 180),
    })),
  };

  const res = await fetch('/api/ecomind', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      history: history.slice(-8).map(({ role, content }) => ({ role, content })),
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
