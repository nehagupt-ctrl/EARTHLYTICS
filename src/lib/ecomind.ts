import { auth } from './firebase';
import type {
  AnomalyAlert,
  AuditLog,
  CampusBuilding,
  ConservationTask,
  EcoMindExecutedAction,
  Intervention,
  RoleMode,
} from '../types/earthlytics';

export interface EcoMindMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: EcoMindExecutedAction[];
}

export async function askEcoMind(params: {
  question: string;
  history: EcoMindMessage[];
  buildingFocus?: string;
  roleMode: RoleMode;
  buildings: CampusBuilding[];
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  tasks: ConservationTask[];
  interventions: Intervention[];
}): Promise<{ answer: string; model: string; actions: EcoMindExecutedAction[] }> {
  const { question, history, buildingFocus, roleMode, buildings, logs, anomalies, tasks, interventions } = params;
  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  const latestLogs = logs.filter((l) => l.month === latestMonth);

  const buildingStats = buildings.map((b) => {
    const e = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? b.baselineElectricityKwh;
    const w = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? b.baselineWaterKl;
    const s = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? b.baselineWasteKg;
    return {
      code: b.code,
      name: b.name,
      category: b.category,
      isConcept: Boolean(b.isConcept),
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
    totalBuildings: buildings.length,
    totalElectricityKwh: buildingStats.reduce((sum, b) => sum + b.electricityKwh, 0),
    totalWaterKl: buildingStats.reduce((sum, b) => sum + b.waterKl, 0),
    totalWasteKg: buildingStats.reduce((sum, b) => sum + b.wasteKg, 0),
    activeAnomaliesCount: anomalies.filter((a) => a.status !== 'resolved').length,
    openTasksCount: tasks.filter((t) => t.status !== 'completed').length,
    buildings: buildingStats,
    anomalies: anomalies.slice(0, 15).map((a) => ({
      buildingCode: bCode.get(a.buildingId) || a.buildingId.toUpperCase(),
      resource: a.resource,
      severity: a.severity,
      summary: a.summary.slice(0, 220),
    })),
    tasks: tasks.slice(0, 20).map((t) => ({
      title: t.title.slice(0, 140),
      status: t.status,
      buildingCode: bCode.get(t.buildingId) || t.buildingId.toUpperCase(),
      estimatedSavings: t.estimatedSavings.slice(0, 100),
    })),
    interventions: interventions.slice(0, 15).map((i) => ({
      title: i.title.slice(0, 140),
      status: i.status,
      impactSummary: `${i.beforeMetric} -> ${i.afterMetric}, INR ${i.annualSavingInr}/yr, ${i.co2SavedKg} kg CO2/yr`.slice(0, 180),
    })),
  };

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with your Google account to ask EcoMind AI.');
  }

  const idToken = await currentUser.getIdToken();

  const res = await fetch('/api/ecomind', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      question,
      history: history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      buildingFocus,
      roleMode,
      campusSnapshot,
    }),
  });

  const data = (await res.json()) as {
    answer?: string;
    model?: string;
    actions?: EcoMindExecutedAction[];
    error?: string;
  };
  if (!res.ok || !data.answer) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(data.error || 'Please sign in with your Google account to continue.');
    }
    throw new Error(data.error || 'EcoMind AI request failed.');
  }
  return {
    answer: data.answer,
    model: data.model || 'gemini-helium',
    actions: Array.isArray(data.actions) ? data.actions : [],
  };
}
