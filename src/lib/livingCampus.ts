import { computeRollingBaseline } from './auditMetrics';
import type {
  AnomalyAlert,
  AuditLog,
  BeforeAfterChangeRecord,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  DepartmentCode,
  DepartmentRecord,
  EwasteManifest,
  FieldMeterReading,
  Intervention,
  PlatformModule,
  ResourceType,
} from '../types/earthlytics';

export type TreeBloomState = 'blooming' | 'healthy' | 'stressed' | 'wilting';

export interface BuildingHealthResult {
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  score: number;
  state: TreeBloomState;
  verifiedProjects: number;
  completedTasks: number;
  openAlerts: AnomalyAlert[];
  worstDeviationPct: number;
  worstResource: ResourceType | null;
  reason: string;
}

export interface LiveGuideChip {
  label: string;
  value: string;
  tone: 'good' | 'warn' | 'alert' | 'info';
}

export interface LiveGuideTip {
  headline: string;
  tip: string;
  targetModule: PlatformModule;
  ctaKey: string;
}

export interface LiveGuideSpeech {
  guideId: 'eco' | 'wattson' | 'aqua' | 'recy';
  shortBubbles: string[];
  tips: LiveGuideTip[];
  chips: LiveGuideChip[];
}

export const BUILDING_PRIMARY_DEPT: Record<string, DepartmentCode> = {
  adm: 'ADM',
  ary: 'FAC',
  chn: 'SCI',
  cpl: 'CSE',
  lib: 'ADM',
  bmr: 'FAC',
  caf: 'ENV',
  rat: 'ENV',
  spt: 'MEC',
  hst: 'MEC',
  enk: 'CSE',
  wtk: 'ENV',
  wsk: 'ENV',
};

export function getTreeStateFromScore(score: number): TreeBloomState {
  if (score >= 82) return 'blooming';
  if (score >= 65) return 'healthy';
  if (score >= 48) return 'stressed';
  return 'wilting';
}

export function getLatestAuditMonth(logs: AuditLog[]): string {
  const months = [...new Set(logs.map((l) => l.month))].sort();
  return months[months.length - 1] || '2026-12';
}

export function computeBuildingHealthScore(
  building: CampusBuilding,
  logs: AuditLog[],
  anomalies: AnomalyAlert[],
  interventions: Intervention[],
  tasks: ConservationTask[],
  latestMonth?: string
): BuildingHealthResult {
  const month = latestMonth || getLatestAuditMonth(logs);
  const openAlerts = anomalies.filter(
    (a) => a.buildingId === building.id && a.status !== 'resolved'
  );

  // Measure rolling baseline deviations for electricity, water, waste
  let worstDeviationPct = 0;
  let worstResource: ResourceType | null = null;
  (['electricity', 'water', 'waste'] as ResourceType[]).forEach((resource) => {
    const stats = computeRollingBaseline(logs, building.id, resource, month);
    if (stats.hasActual && stats.deviationPct > worstDeviationPct) {
      worstDeviationPct = stats.deviationPct;
      worstResource = resource;
    }
  });

  const buildingInterventions = interventions.filter(
    (i) => i.buildingId === building.id && (i.status === 'verified' || i.status === 'active')
  );
  const completedTasks = tasks.filter(
    (t) => t.buildingId === building.id && t.status === 'completed'
  ).length;
  const activeTasks = tasks.filter(
    (t) => t.buildingId === building.id && t.status === 'in_progress'
  ).length;

  const buildingMonthLogs = logs.filter(
    (l) => l.buildingId === building.id && l.month === month
  );
  const verifiedRatio =
    buildingMonthLogs.length > 0
      ? buildingMonthLogs.filter((l) => l.verified).length / buildingMonthLogs.length
      : building.isConcept
        ? 0.4
        : 0.8;

  // Score calculation (0..100)
  const anomalyPenalty = openAlerts.reduce(
    (s, a) => s + (a.severity === 'high' ? 28 : a.severity === 'medium' ? 20 : 10),
    0
  );
  const spikePenalty =
    worstDeviationPct > 8 ? Math.min(18, Math.round((worstDeviationPct - 8) * 0.7)) : 0;
  const projectBonus = buildingInterventions.reduce(
    (s, i) => s + (i.status === 'verified' ? 10 : 5),
    0
  );
  const taskBonus = Math.min(10, completedTasks * 6 + activeTasks * 2);
  const verificationAdjustment = Math.round((verifiedRatio - 0.5) * 14);
  const conceptPenalty = building.isConcept ? 12 : 0;

  const rawScore =
    78 + verificationAdjustment + projectBonus + taskBonus - anomalyPenalty - spikePenalty - conceptPenalty;
  const score = Math.max(18, Math.min(99, Math.round(rawScore)));
  const state = getTreeStateFromScore(score);

  let reason = 'Steady resource usage within rolling 5-month baseline.';
  if (openAlerts.length > 0) {
    const top = [...openAlerts].sort((a, b) => b.deviationPct - a.deviationPct)[0];
    reason = `Active ${top.resource} alert (+${top.deviationPct}% vs baseline) is stressing the canopy.`;
  } else if (buildingInterventions.length > 0) {
    reason = `Boosted by ${buildingInterventions.length} active/verified upgrade(s) keeping usage low.`;
  } else if (completedTasks > 0) {
    reason = `Supported by ${completedTasks} completed conservation task(s).`;
  } else if (building.isConcept) {
    reason = 'Proposed concept station awaiting live meter hardware.';
  } else if (worstDeviationPct > 10 && worstResource) {
    reason = `${worstResource} trend rose +${Math.round(worstDeviationPct)}% above rolling baseline.`;
  }

  return {
    buildingId: building.id,
    buildingCode: building.code,
    buildingName: building.name,
    score,
    state,
    verifiedProjects: buildingInterventions.length,
    completedTasks,
    openAlerts,
    worstDeviationPct: Math.round(worstDeviationPct),
    worstResource,
    reason,
  };
}

export function computeAllBuildingHealth(
  buildings: CampusBuilding[],
  logs: AuditLog[],
  anomalies: AnomalyAlert[],
  interventions: Intervention[],
  tasks: ConservationTask[]
): Record<string, BuildingHealthResult> {
  const latestMonth = getLatestAuditMonth(logs);
  const map: Record<string, BuildingHealthResult> = {};
  buildings.forEach((b) => {
    map[b.id] = computeBuildingHealthScore(b, logs, anomalies, interventions, tasks, latestMonth);
  });
  return map;
}

export function parseNumericFromText(text: string): number {
  const match = text.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

export interface DepartmentRecapData {
  scope: DepartmentCode | 'ALL';
  name: string;
  head: string;
  focusArea: string;
  membersCount: number;
  rank: number | null;
  totalDepts: number;
  livePoints: number;
  kwhSavedSemester: number;
  waterSavedKlSemester: number;
  wasteDivertedKgSemester: number;
  costSavedInrSemester: number;
  co2AvoidedKgSemester: number;
  treesEquivalent: number;
  tasksCompleted: number;
  tasksTotal: number;
  interventionsCount: number;
  verifiedBuildingsScore: number;
  treeState: TreeBloomState;
  badgeTitle: string;
  topWins: string[];
}

export function computeDepartmentRecap(
  scope: DepartmentCode | 'ALL',
  data: {
    buildings: CampusBuilding[];
    logs: AuditLog[];
    anomalies: AnomalyAlert[];
    interventions: Intervention[];
    tasks: ConservationTask[];
    departments: Array<DepartmentRecord & { livePoints?: number; checkinCount?: number }>;
    changeRecords: BeforeAfterChangeRecord[];
    settings: CampusSettings;
  }
): DepartmentRecapData {
  const {
    buildings,
    logs,
    anomalies,
    interventions,
    tasks,
    departments,
    changeRecords,
    settings,
  } = data;

  const sortedDepts = [...departments]
    .map((d) => ({ ...d, effectivePoints: d.livePoints ?? d.points }))
    .sort((a, b) => b.effectivePoints - a.effectivePoints);

  const selectedDept = scope === 'ALL' ? null : sortedDepts.find((d) => d.code === scope) || null;
  const rank = selectedDept ? sortedDepts.findIndex((d) => d.code === scope) + 1 : null;

  const matchBuilding = (buildingId: string) =>
    scope === 'ALL' || BUILDING_PRIMARY_DEPT[buildingId] === scope;

  const scopedBuildings = buildings.filter((b) => matchBuilding(b.id));
  const healthMap = computeAllBuildingHealth(buildings, logs, anomalies, interventions, tasks);
  const avgScore =
    scopedBuildings.length > 0
      ? Math.round(
          scopedBuildings.reduce((s, b) => s + (healthMap[b.id]?.score ?? 70), 0) /
            scopedBuildings.length
        )
      : 78;

  const scopedTasks = tasks.filter(
    (t) => scope === 'ALL' || t.departmentCode === scope || matchBuilding(t.buildingId)
  );
  const completedTasks = scopedTasks.filter((t) => t.status === 'completed');

  const scopedInterventions = interventions.filter((i) => matchBuilding(i.buildingId));
  const activeOrVerifiedInterventions = scopedInterventions.filter(
    (i) => i.status === 'verified' || i.status === 'active'
  );

  // Sum semester (6-month) savings from interventions, completed tasks, and change records
  let kwhSavedMonth = 0;
  let waterSavedMonth = 0;
  let wasteSavedMonth = 0;
  let costSavedSemester = 0;
  let co2AvoidedSemester = 0;

  activeOrVerifiedInterventions.forEach((item) => {
    costSavedSemester += Math.round(item.annualSavingInr / 2);
    co2AvoidedSemester += Math.round(item.co2SavedKg / 2);
    const beforeNum = parseNumericFromText(item.beforeMetric);
    const afterNum = parseNumericFromText(item.afterMetric);
    const diff = beforeNum > afterNum && afterNum > 0 ? beforeNum - afterNum : 0;
    if (item.category === 'energy') kwhSavedMonth += diff;
    else if (item.category === 'water') waterSavedMonth += diff;
    else if (item.category === 'waste') wasteSavedMonth += diff;
  });

  // Add realized savings from completed tasks not already captured in interventions
  completedTasks.forEach((t) => {
    const num = parseNumericFromText(t.estimatedSavings);
    const lower = t.estimatedSavings.toLowerCase();
    if (lower.includes('kwh')) {
      kwhSavedMonth += num;
      costSavedSemester += Math.round(num * 6 * settings.electricityTariffInr);
      co2AvoidedSemester += Math.round(num * 6 * settings.gridEmissionFactorKgPerKwh);
    } else if (lower.includes('kl')) {
      waterSavedMonth += num;
      costSavedSemester += Math.round(num * 6 * settings.waterTariffInr);
    } else if (lower.includes('kg')) {
      wasteSavedMonth += num;
    }
  });

  // Add approved/verified before-after change records
  const scopedChanges = changeRecords.filter(
    (cr) =>
      (scope === 'ALL' || cr.departmentCode === scope || matchBuilding(cr.buildingId)) &&
      cr.status !== 'planned' &&
      cr.afterValue < cr.beforeValue
  );
  scopedChanges.forEach((cr) => {
    const delta = cr.beforeValue - cr.afterValue;
    if (cr.resource === 'electricity') {
      kwhSavedMonth += delta * 0.25;
      costSavedSemester += Math.round(delta * 0.25 * 6 * settings.electricityTariffInr);
      co2AvoidedSemester += Math.round(delta * 0.25 * 6 * settings.gridEmissionFactorKgPerKwh);
    } else if (cr.resource === 'water') {
      waterSavedMonth += delta * 0.25;
      costSavedSemester += Math.round(delta * 0.25 * 6 * settings.waterTariffInr);
    } else if (cr.resource === 'waste') {
      wasteSavedMonth += delta * 0.25;
    }
  });

  // Credit small baseline semester participation for active student/admin teams with open progress
  if (kwhSavedMonth === 0 && waterSavedMonth === 0 && wasteSavedMonth === 0) {
    const inProgress = scopedTasks.filter((t) => t.status === 'in_progress');
    inProgress.forEach((t) => {
      const num = Math.round(parseNumericFromText(t.estimatedSavings) * 0.35);
      const lower = t.estimatedSavings.toLowerCase();
      if (lower.includes('kwh')) {
        kwhSavedMonth += num;
        costSavedSemester += Math.round(num * 6 * settings.electricityTariffInr);
        co2AvoidedSemester += Math.round(num * 6 * settings.gridEmissionFactorKgPerKwh);
      } else if (lower.includes('kl')) {
        waterSavedMonth += num;
        costSavedSemester += Math.round(num * 6 * settings.waterTariffInr);
      } else if (lower.includes('kg')) {
        wasteSavedMonth += num;
      }
    });
  }

  // Convert monthly deltas to 6-month semester totals
  const kwhSavedSemester = Math.round(kwhSavedMonth * 6);
  const waterSavedKlSemester = Math.round(waterSavedMonth * 6);
  const wasteDivertedKgSemester = Math.round(wasteSavedMonth * 6);

  // If co2 was zero (e.g. water-only), still derive modest pumping footprint estimate
  if (co2AvoidedSemester <= 0 && kwhSavedSemester > 0) {
    co2AvoidedSemester = Math.round(kwhSavedSemester * settings.gridEmissionFactorKgPerKwh);
  }
  const treesEquivalent = Math.max(
    1,
    Math.round(co2AvoidedSemester / 21)
  );

  // Pick a crisp badge title
  let badgeTitle = 'Green Contributor';
  if (scope === 'ALL') badgeTitle = 'ABBS Sustainability Pulse';
  else if (rank === 1) badgeTitle = 'Canopy Champion';
  else if (wasteDivertedKgSemester >= 400) badgeTitle = 'Zero-Waste Leader';
  else if (waterSavedKlSemester >= 200) badgeTitle = 'Water Steward';
  else if (kwhSavedSemester >= 1500) badgeTitle = 'Grid Saver';
  else if (avgScore >= 82) badgeTitle = 'Blooming Block';

  const topWins: string[] = [];
  activeOrVerifiedInterventions.forEach((i) => {
    if (topWins.length < 3) topWins.push(i.title);
  });
  completedTasks.forEach((t) => {
    if (topWins.length < 3) topWins.push(t.title);
  });
  if (topWins.length < 3) {
    scopedTasks
      .filter((t) => t.status === 'in_progress')
      .forEach((t) => {
        if (topWins.length < 3) topWins.push(`${t.title} (in progress)`);
      });
  }
  if (topWins.length === 0) {
    topWins.push(`Auditing ${scopedBuildings.length} campus zone(s) for 2026–27 baselines`);
  }

  const totalMembers =
    scope === 'ALL'
      ? departments.reduce((s, d) => s + d.membersCount, 0)
      : selectedDept?.membersCount ?? 0;
  const totalPoints =
    scope === 'ALL'
      ? sortedDepts.reduce((s, d) => s + d.effectivePoints, 0)
      : selectedDept?.effectivePoints ?? 0;

  return {
    scope,
    name: scope === 'ALL' ? 'ABBS Entire Campus' : selectedDept?.name || scope,
    head: scope === 'ALL' ? 'Campus Sustainability Cell' : selectedDept?.head || 'Faculty Lead',
    focusArea:
      scope === 'ALL'
        ? 'Energy, Water, Waste & Scope 3 Decarbonization'
        : selectedDept?.focusArea || 'Campus resource conservation',
    membersCount: totalMembers,
    rank,
    totalDepts: departments.length,
    livePoints: totalPoints,
    kwhSavedSemester,
    waterSavedKlSemester,
    wasteDivertedKgSemester,
    costSavedInrSemester: Math.round(costSavedSemester),
    co2AvoidedKgSemester: Math.round(co2AvoidedSemester),
    treesEquivalent,
    tasksCompleted: completedTasks.length,
    tasksTotal: scopedTasks.length,
    interventionsCount: activeOrVerifiedInterventions.length,
    verifiedBuildingsScore: avgScore,
    treeState: getTreeStateFromScore(avgScore),
    badgeTitle,
    topWins,
  };
}

export interface GuideDataInput {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  interventions: Intervention[];
  tasks: ConservationTask[];
  departments: Array<DepartmentRecord & { livePoints?: number }>;
  fieldReadings: FieldMeterReading[];
  ewasteManifests: EwasteManifest[];
  settings: CampusSettings;
}

function fmtCompactInr(inr: number): string {
  if (inr >= 100000) return `₹${(inr / 100000).toFixed(1)}L`;
  if (inr >= 1000) return `₹${Math.round(inr / 1000)}k`;
  return `₹${Math.round(inr)}`;
}

export function buildGuideLiveSpeech(
  guideId: 'eco' | 'wattson' | 'aqua' | 'recy',
  input: GuideDataInput
): LiveGuideSpeech {
  const {
    buildings,
    logs,
    anomalies,
    interventions,
    tasks,
    departments,
    fieldReadings,
    ewasteManifests,
    settings,
  } = input;

  const latestMonth = getLatestAuditMonth(logs);
  const monthLogs = logs.filter((l) => l.month === latestMonth);
  const openAlerts = anomalies.filter((a) => a.status !== 'resolved');
  const healthMap = computeAllBuildingHealth(buildings, logs, anomalies, interventions, tasks);
  const healthList = Object.values(healthMap);

  const bById = new Map(buildings.map((b) => [b.id, b]));
  const totalElec = monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
  const totalWater = monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
  const totalWaste = monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0);
  const annualSavingsInr = interventions
    .filter((i) => i.status === 'active' || i.status === 'verified')
    .reduce((s, i) => s + i.annualSavingInr, 0);

  if (guideId === 'wattson') {
    const elecAlerts = openAlerts
      .filter((a) => a.resource === 'electricity')
      .sort((a, b) => b.deviationPct - a.deviationPct);
    const topAlert = elecAlerts[0];
    const alertB = topAlert ? bById.get(topAlert.buildingId) : null;
    const topElecBuilding = [...monthLogs]
      .filter((l) => l.resource === 'electricity')
      .sort((a, b) => b.value - a.value)[0];
    const leaderB = topElecBuilding ? bById.get(topElecBuilding.buildingId) : null;
    const ledInt = interventions.find(
      (i) => i.category === 'energy' && (i.status === 'verified' || i.status === 'active')
    );
    const openElecTasks = tasks.filter(
      (t) => t.status !== 'completed' && t.estimatedSavings.toLowerCase().includes('kwh')
    ).length;

    return {
      guideId: 'wattson',
      shortBubbles: [
        topAlert && alertB
          ? `${alertB.code} +${topAlert.deviationPct}% kWh!`
          : `${Math.round(totalElec / 1000)}k kWh (${latestMonth})`,
        leaderB ? `${leaderB.code} leads load` : `₹${settings.electricityTariffInr}/kWh tariff`,
        ledInt ? `${fmtCompactInr(ledInt.annualSavingInr)}/yr saved!` : 'Set AC to 24°C!',
      ],
      chips: [
        {
          label: `${latestMonth} Power`,
          value: `${totalElec.toLocaleString()} kWh`,
          tone: topAlert ? 'alert' : 'info',
        },
        {
          label: 'Est. Bill',
          value: fmtCompactInr(totalElec * settings.electricityTariffInr),
          tone: 'warn',
        },
        {
          label: 'Power Tasks',
          value: `${openElecTasks} active`,
          tone: openElecTasks > 0 ? 'warn' : 'good',
        },
      ],
      tips: [
        {
          headline: topAlert && alertB
            ? `Heads up! ${alertB.name} (${alertB.code}) jumped +${topAlert.deviationPct}% above baseline.`
            : `Campus power sits at ${totalElec.toLocaleString()} kWh in ${latestMonth}.`,
          tip: topAlert && alertB
            ? `Shut down idle lab monitors and raise AC setpoints to 24°C in ${alertB.code}. Even a 12% trim saves ~${fmtCompactInr(
                (monthLogs.find((l) => l.buildingId === alertB.id && l.resource === 'electricity')?.value ?? 1000) *
                  0.12 *
                  settings.electricityTariffInr
              )}/month.`
            : `Keep checking ${leaderB?.name || 'academic blocks'} after 6 PM to prevent phantom standby load.`,
          targetModule: topAlert ? 'anomalies' : 'electricity',
          ctaKey: topAlert ? 'inspectAlert' : 'openPower',
        },
        {
          headline: ledInt
            ? `${ledInt.title} saves ${fmtCompactInr(ledInt.annualSavingInr)}/yr!`
            : `India CEA factor is ${settings.gridEmissionFactorKgPerKwh} kg CO₂/kWh.`,
          tip: ledInt
            ? `That retrofit moved usage from ${ledInt.beforeMetric} down to ${ledInt.afterMetric} — cutting ${ledInt.co2SavedKg.toLocaleString()} kg CO₂ each year.`
            : `Replicating LED and smart dimming across high-load wings cuts peak BESCOM tariff charges.`,
          targetModule: 'tariff_optimizer',
          ctaKey: 'openTariff',
        },
      ],
    };
  }

  if (guideId === 'aqua') {
    const waterAlerts = openAlerts
      .filter((a) => a.resource === 'water')
      .sort((a, b) => b.deviationPct - a.deviationPct);
    const topAlert = waterAlerts[0];
    const alertB = topAlert ? bById.get(topAlert.buildingId) : null;
    const topWaterLog = [...monthLogs]
      .filter((l) => l.resource === 'water')
      .sort((a, b) => b.value - a.value)[0];
    const leaderB = topWaterLog ? bById.get(topWaterLog.buildingId) : null;
    const dripInt = interventions.find((i) => i.category === 'water');

    return {
      guideId: 'aqua',
      shortBubbles: [
        topAlert && alertB
          ? `${alertB.code} water +${topAlert.deviationPct}%!`
          : `${totalWater.toLocaleString()} kL used`,
        leaderB ? `Top: ${leaderB.code} (${topWaterLog?.value} kL)` : 'Refill bottles!',
        dripInt ? `Drip saves ${fmtCompactInr(dripInt.annualSavingInr)}` : 'Check float valves!',
      ],
      chips: [
        {
          label: `${latestMonth} Water`,
          value: `${totalWater.toLocaleString()} kL`,
          tone: topAlert ? 'alert' : 'info',
        },
        {
          label: 'Est. Cost',
          value: fmtCompactInr(totalWater * settings.waterTariffInr),
          tone: 'info',
        },
        {
          label: 'Water Alerts',
          value: `${waterAlerts.length} open`,
          tone: waterAlerts.length > 0 ? 'alert' : 'good',
        },
      ],
      tips: [
        {
          headline: topAlert && alertB
            ? `${alertB.name} (${alertB.code}) is running +${topAlert.deviationPct}% higher on water!`
            : `Campus water demand is ${totalWater.toLocaleString()} kL for ${latestMonth}.`,
          tip: topAlert && alertB
            ? `Inspect rooftop tank float valves and washroom taps in ${alertB.code}. Fitting low-flow aerators typically cuts potable demand by 25–35%.`
            : `Top user right now is ${leaderB?.name || 'residential wing'} (${topWaterLog?.value ?? 0} kL). Monsoon rooftop recharge can offset dry-season tanker loads.`,
          targetModule: 'water',
          ctaKey: 'openWater',
        },
        {
          headline: dripInt
            ? `${dripInt.title} is ${dripInt.status}.`
            : 'Harvest every Bengaluru monsoon rooftop!',
          tip: dripInt
            ? `Moving from ${dripInt.beforeMetric} to ${dripInt.afterMetric} saves ${fmtCompactInr(dripInt.annualSavingInr)}/yr and keeps the Ratnam lawn thriving.`
            : 'Try the Water Source Simulator to compare BWSSB, borewell, tanker, and rainwater costs.',
          targetModule: 'water_simulator',
          ctaKey: 'openWaterSim',
        },
      ],
    };
  }

  if (guideId === 'recy') {
    const wasteAlerts = openAlerts
      .filter((a) => a.resource === 'waste')
      .sort((a, b) => b.deviationPct - a.deviationPct);
    const topAlert = wasteAlerts[0];
    const alertB = topAlert ? bById.get(topAlert.buildingId) : null;
    const ewasteKg = ewasteManifests.reduce((s, m) => s + m.weightKg, 0);
    const cupInt = interventions.find((i) => i.category === 'waste');

    return {
      guideId: 'recy',
      shortBubbles: [
        topAlert && alertB
          ? `${alertB.code} waste +${topAlert.deviationPct}%!`
          : `${totalWaste.toLocaleString()} kg (${latestMonth})`,
        ewasteKg > 0 ? `${ewasteKg} kg e-waste logged` : 'Sort wet & dry!',
        `Target: ${settings.wasteRecyclingTargetPct}% recycled`,
      ],
      chips: [
        {
          label: `${latestMonth} Waste`,
          value: `${totalWaste.toLocaleString()} kg`,
          tone: topAlert ? 'warn' : 'info',
        },
        {
          label: 'E-Waste Logged',
          value: `${ewasteKg.toLocaleString()} kg`,
          tone: 'good',
        },
        {
          label: 'Recycle Goal',
          value: `${settings.wasteRecyclingTargetPct}%`,
          tone: 'good',
        },
      ],
      tips: [
        {
          headline: topAlert && alertB
            ? `${alertB.name} (${alertB.code}) waste spiked +${topAlert.deviationPct}% above normal.`
            : `We tracked ${totalWaste.toLocaleString()} kg of campus waste in ${latestMonth}.`,
          tip: topAlert && alertB
            ? `Check wet-to-dry sorting bins near ${alertB.code}. Diverting clean organics to compost turns landfill waste into campus garden soil.`
            : `We have ${ewasteKg.toLocaleString()} kg of e-waste tracked across ${ewasteManifests.length} Form-6 manifest(s). Keep batteries out of general bins!`,
          targetModule: 'canteen_waste',
          ctaKey: 'openWaste',
        },
        {
          headline: cupInt
            ? `${cupInt.title} cut waste from ${cupInt.beforeMetric} to ${cupInt.afterMetric}.`
            : `Our campus recycling target is ${settings.wasteRecyclingTargetPct}%.`,
          tip: cupInt
            ? `That active scheme saves ${fmtCompactInr(cupInt.annualSavingInr)}/yr and avoids ${cupInt.co2SavedKg.toLocaleString()} kg CO₂ annually.`
            : 'Separating wet food scraps from dry paper keeps paper recyclable and slashes methane emissions.',
          targetModule: 'waste',
          ctaKey: 'openWasteHub',
        },
      ],
    };
  }

  // ECO (overall campus guide)
  const bloomingCount = healthList.filter((h) => h.state === 'blooming').length;
  const stressedCount = healthList.filter((h) => h.state === 'stressed' || h.state === 'wilting').length;
  const avgScore =
    healthList.length > 0
      ? Math.round(healthList.reduce((s, h) => s + h.score, 0) / healthList.length)
      : 78;
  const topDept = [...departments]
    .map((d) => ({ ...d, pts: d.livePoints ?? d.points }))
    .sort((a, b) => b.pts - a.pts)[0];
  const pendingReadings = fieldReadings.filter((r) => r.approvalStatus === 'pending').length;
  const lowestBuilding = [...healthList].sort((a, b) => a.score - b.score)[0];

  return {
    guideId: 'eco',
    shortBubbles: [
      `${avgScore}% health · ${bloomingCount} blooming!`,
      topDept ? `${topDept.code} leads (${topDept.pts} pts)` : `${openAlerts.length} alerts open`,
      annualSavingsInr > 0 ? `${fmtCompactInr(annualSavingsInr)}/yr saved!` : 'Check Semester Recap!',
    ],
    chips: [
      {
        label: 'Blooming Trees',
        value: `${bloomingCount}/${healthList.length}`,
        tone: bloomingCount >= stressedCount ? 'good' : 'warn',
      },
      {
        label: 'Open Alerts',
        value: `${openAlerts.length}`,
        tone: openAlerts.length > 0 ? 'alert' : 'good',
      },
      {
        label: 'Top Dept',
        value: topDept ? `#1 ${topDept.code}` : 'ENV',
        tone: 'info',
      },
    ],
    tips: [
      {
        headline: `Campus trees show ${bloomingCount} blooming and ${stressedCount} stressed/wilting zone(s).`,
        tip: lowestBuilding
          ? `${lowestBuilding.buildingName} (${lowestBuilding.buildingCode}) currently needs the most care at ${lowestBuilding.score}% — ${lowestBuilding.reason}`
          : `Active upgrades are saving ${fmtCompactInr(annualSavingsInr)} every year across ABBS Bengaluru.`,
        targetModule: 'overview',
        ctaKey: 'openOverview',
      },
      {
        headline: topDept
          ? `${topDept.name} (${topDept.code}) tops the board with ${topDept.pts.toLocaleString()} pts!`
          : `Annual active savings stand at ${fmtCompactInr(annualSavingsInr)}.`,
        tip: pendingReadings > 0
          ? `${pendingReadings} student meter reading(s) are waiting in the Approvals Queue. Verify them to refresh campus tree scores!`
          : `Open your department's Semester Recap to download and share what your team saved this term.`,
        targetModule: pendingReadings > 0 ? 'approvals' : 'campaigns',
        ctaKey: pendingReadings > 0 ? 'openApprovals' : 'openRecap',
      },
    ],
  };
}
