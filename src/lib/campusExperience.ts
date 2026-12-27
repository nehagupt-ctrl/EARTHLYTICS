import type {
  AnomalyAlert,
  AuditAssumptions,
  AuditLog,
  CampusBuilding,
  DepartmentRecord,
  EwasteManifest,
  Intervention,
  Scope3MobilityLog,
  SpotIssue,
  SpotIssueType,
} from '../types/earthlytics';
import { computeEwasteTotals, computeMobilityTotals } from './scope3';

export type GreenGradeLetter = 'A+' | 'A' | 'B' | 'C' | 'D';

export interface BuildingGreenGrade {
  buildingId: string;
  code: string;
  name: string;
  shortName: string;
  grade: GreenGradeLetter;
  score: number;
  electricityKwh: number;
  waterKl: number;
  wasteKg: number;
  elecDeltaPct: number;
  waterDeltaPct: number;
  openIssuesCount: number;
  streakDays: number;
  topTip: string;
  statusNote: string;
}

export interface CampusWrappedSlide {
  id: 'savings' | 'leaderboard' | 'building' | 'action';
  kicker: string;
  headline: string;
  bigStat: string;
  subStat: string;
  detail: string;
  accentHex: string;
}

export type SkyTimePhase = 'day' | 'sunset' | 'night';

export function resolveCampusSkyPhase(
  mode: 'auto' | SkyTimePhase,
  hourOfDay = new Date().getHours()
): SkyTimePhase {
  if (mode !== 'auto') return mode;
  if (hourOfDay >= 17 && hourOfDay <= 18) return 'sunset';
  if (hourOfDay >= 19 || hourOfDay <= 5) return 'night';
  return 'day';
}

export function getSpotIssueMeta(issueType: SpotIssueType): {
  label: string;
  resource: 'electricity' | 'water' | 'waste';
  urgency: 'high' | 'medium';
} {
  switch (issueType) {
    case 'ac_left_on':
      return { label: 'AC Left On', resource: 'electricity', urgency: 'high' };
    case 'water_leak':
      return { label: 'Tap / Pipe Leak', resource: 'water', urgency: 'high' };
    case 'lights_empty_room':
      return { label: 'Empty Room Lights On', resource: 'electricity', urgency: 'medium' };
    case 'waste_overflow':
      return { label: 'Overflowing Waste Bin', resource: 'waste', urgency: 'medium' };
  }
}

export function buildSpotIssueRecord(params: {
  building: CampusBuilding;
  issueType: SpotIssueType;
  locationHint: string;
  photoDataUrl?: string;
  reportedByUid: string;
  reportedByName: string;
  nowIso?: string;
}): SpotIssue {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const suffix = Math.random().toString(36).slice(2, 6);
  return {
    id: `spot-${Date.now()}-${suffix}`,
    buildingId: params.building.id,
    buildingCode: params.building.code,
    issueType: params.issueType,
    locationHint: params.locationHint.trim().slice(0, 140),
    status: 'open',
    photoDataUrl: params.photoDataUrl,
    reportedByUid: params.reportedByUid,
    reportedByName: params.reportedByName.slice(0, 100),
    createdAt: nowIso,
  };
}

export function scoreToGradeLetter(score: number): GreenGradeLetter {
  if (score >= 90) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 68) return 'B';
  if (score >= 55) return 'C';
  return 'D';
}

export function computeBuildingGreenGrade(params: {
  building: CampusBuilding;
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  spotIssues: SpotIssue[];
}): BuildingGreenGrade {
  const { building, logs, anomalies, spotIssues } = params;
  const months = [...new Set(logs.map((l) => l.month))].sort();
  const latestMonth = months[months.length - 1] || '2026-12';

  const latestElec =
    logs.find((l) => l.buildingId === building.id && l.month === latestMonth && l.resource === 'electricity')
      ?.value ?? building.baselineElectricityKwh;
  const latestWater =
    logs.find((l) => l.buildingId === building.id && l.month === latestMonth && l.resource === 'water')?.value ??
    building.baselineWaterKl;
  const latestWaste =
    logs.find((l) => l.buildingId === building.id && l.month === latestMonth && l.resource === 'waste')?.value ??
    building.baselineWasteKg;

  const baseE = Math.max(1, building.baselineElectricityKwh);
  const baseW = Math.max(1, building.baselineWaterKl);
  const elecDeltaPct = Math.round(((latestElec - baseE) / baseE) * 100);
  const waterDeltaPct = Math.round(((latestWater - baseW) / baseW) * 100);

  const openAnomalies = anomalies.filter((a) => a.buildingId === building.id && a.status !== 'resolved').length;
  const openSpots = spotIssues.filter((s) => s.buildingId === building.id && s.status === 'open').length;
  const openIssuesCount = openAnomalies + openSpots;

  // Deterministic, fair scorecard centered around 89 for normal seasonal operation without open alerts
  let score = 89;
  score -= Math.max(-8, Math.round(elecDeltaPct * 0.55));
  score -= Math.max(-6, Math.round(waterDeltaPct * 0.35));
  score -= openAnomalies * 10;
  score -= openSpots * 6;
  if (building.category === 'garden' || building.category === 'solar') score += 6;
  score = Math.max(35, Math.min(98, score));

  const grade = scoreToGradeLetter(score);
  const streakDays = openIssuesCount === 0 ? Math.max(7, Math.min(45, 14 + Math.max(0, -elecDeltaPct))) : 0;

  const statusNote =
    openIssuesCount > 0
      ? `${openIssuesCount} active alert${openIssuesCount === 1 ? '' : 's'} needing check`
      : elecDeltaPct <= 0
        ? `${Math.abs(elecDeltaPct)}% below baseline`
        : `+${elecDeltaPct}% vs baseline`;

  return {
    buildingId: building.id,
    code: building.code,
    name: building.name,
    shortName: building.shortName,
    grade,
    score,
    electricityKwh: latestElec,
    waterKl: latestWater,
    wasteKg: latestWaste,
    elecDeltaPct,
    waterDeltaPct,
    openIssuesCount,
    streakDays,
    topTip: building.tips[0] || 'Keep AC at 24°C and turn off lights after class.',
    statusNote,
  };
}

export function buildCampusWrappedSlides(params: {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  spotIssues: SpotIssue[];
  interventions: Intervention[];
  assumptions: AuditAssumptions;
  departmentLeaderboard: Array<DepartmentRecord & { checkinCount: number; livePoints: number }>;
  scope3Mobility: Scope3MobilityLog[];
  ewasteManifests: EwasteManifest[];
}): CampusWrappedSlide[] {
  const nonConcept = params.buildings.filter((b) => !b.isConcept);
  const grades = nonConcept
    .map((b) =>
      computeBuildingGreenGrade({
        building: b,
        logs: params.logs,
        anomalies: params.anomalies,
        spotIssues: params.spotIssues,
      })
    )
    .sort((a, b) => b.score - a.score);

  const weeklyInrSaved = Math.round(
    params.interventions.reduce((sum, i) => sum + i.annualSavingInr, 0) / 52
  );
  const weeklyCo2SavedKg = Math.round(
    params.interventions.reduce((sum, i) => sum + i.co2SavedKg, 0) / 52
  );
  const tariff = Math.max(1, params.assumptions.electricityTariffInr);
  const weeklyKwhEquiv = Math.max(120, Math.round(weeklyInrSaved / tariff));
  const corridorDaysEquiv = Math.max(3, Math.round(weeklyKwhEquiv / 48));

  const topDept = params.departmentLeaderboard[0];
  const secondDept = params.departmentLeaderboard[1];
  const deptLeadMargin = topDept && secondDept ? topDept.livePoints - secondDept.livePoints : 0;

  const topBlock = grades[0];
  const mobilityTotals = computeMobilityTotals(params.scope3Mobility);
  const ewasteTotals = computeEwasteTotals(params.ewasteManifests);
  const fixedSpots = params.spotIssues.filter((s) => s.status === 'fixed').length;
  const openSpots = params.spotIssues.filter((s) => s.status === 'open').length;
  const treesEquiv = Math.max(4, Math.round((weeklyCo2SavedKg * 52) / 21));

  return [
    {
      id: 'savings',
      kicker: 'WEEKLY ENERGY & SAVINGS',
      headline: `ABBS saved ${weeklyKwhEquiv.toLocaleString()} kWh equivalent this week`,
      bigStat: `₹${weeklyInrSaved.toLocaleString()}`,
      subStat: `saved/wk · ${weeklyCo2SavedKg.toLocaleString()} kg CO₂e avoided`,
      detail: `That equals ${corridorDaysEquiv} full days of Hostel corridor lighting across campus.`,
      accentHex: '#e6ad3a',
    },
    {
      id: 'leaderboard',
      kicker: 'DEPARTMENT LEADERBOARD',
      headline: topDept ? `${topDept.name} (${topDept.code}) holds #1` : 'Departments competing live',
      bigStat: topDept ? `${topDept.livePoints.toLocaleString()} pts` : '0 pts',
      subStat: topDept
        ? `${topDept.checkinCount} verified check-ins · +${deptLeadMargin} pts ahead of ${secondDept?.code ?? 'next'}`
        : 'Log eco check-ins to climb the board',
      detail: 'Cycle rides, EV shuttle trips, e-waste drops & QR audit walks boost department rank live.',
      accentHex: '#4ade80',
    },
    {
      id: 'building',
      kicker: 'TOP GREEN GRADE BLOCK',
      headline: topBlock ? `${topBlock.shortName} earned Grade ${topBlock.grade}` : 'Campus Scorecard',
      bigStat: topBlock ? `${topBlock.grade} (${topBlock.score}/100)` : 'A',
      subStat: topBlock ? `${topBlock.streakDays}-day clean streak · ${topBlock.statusNote}` : 'On track',
      detail: topBlock?.topTip || 'Keep ACs at 24°C and turn off lab equipment after 6 PM.',
      accentHex: '#38bdf8',
    },
    {
      id: 'action',
      kicker: 'CAMPUS ACTION IMPACT',
      headline: `${mobilityTotals.cleanTransitSharePct}% clean campus commute share`,
      bigStat: `${treesEquiv.toLocaleString()} trees`,
      subStat: `annual carbon offset equivalent · ${fixedSpots} leaks/lights fixed (${openSpots} open)`,
      detail: `${ewasteTotals.totalWeightKg.toLocaleString()} kg IT e-waste tracked cleanly under Form-6 manifests.`,
      accentHex: '#a7f3d0',
    },
  ];
}
