import type {
  AnomalyAlert,
  AuditAssumptions,
  AuditLog,
  CampusBuilding,
  ResourceType,
} from '../types/earthlytics';
import { computeCompostEnergyImpact, computeWaterLpcdBenchmark } from './auditWorkflow';
import { GOV_CALCULATION_CONSTANTS } from '../data/govReferences';

export interface SolarRainwaterInput {
  buildingRoofAreaSqm: number;
  usableSolarSharePct: number; // e.g. 55
  annualRainfallMm: number; // Bengaluru avg ~970 mm
  runoffCoefficient: number; // RCC roof ~0.85
  electricityTariffInr: number;
  waterTariffInr: number;
  gridEmissionFactorKgPerKwh: number;
  solarCostPerKwpInr?: number;
  solarYieldKwhPerKwpYear?: number;
}

export interface SolarRainwaterResult {
  usableSolarAreaSqm: number;
  solarCapacityKwp: number;
  annualSolarGenerationKwh: number;
  annualSolarSavingInr: number;
  estimatedSolarCapexInr: number;
  simplePaybackYears: number;
  annualSolarCo2AvoidedKg: number;
  annualRainwaterLiters: number;
  annualRainwaterKl: number;
  recommendedTankLiters: number;
  annualWaterSavingInr: number;
  combinedAnnualSavingInr: number;
}

/**
 * Computes rooftop solar PV and rainwater harvesting estimates for an ABBS campus block
 * using conservative Bengaluru averages (970 mm annual rain, ~1,520 kWh/kWp/yr solar yield).
 */
export function computeSolarAndRainwater(input: SolarRainwaterInput): SolarRainwaterResult {
  const roof = Math.max(0, input.buildingRoofAreaSqm);
  const usableShare = Math.min(100, Math.max(0, input.usableSolarSharePct)) / 100;
  const rainfallMm = Math.max(0, input.annualRainfallMm);
  const runoffCoeff = Math.min(0.95, Math.max(0.3, input.runoffCoefficient));
  const filterEfficiency = 0.8;
  const costPerKwp = input.solarCostPerKwpInr ?? 52_000;
  const yieldPerKwp = input.solarYieldKwhPerKwpYear ?? 1_520;

  const usableSolarAreaSqm = round1(roof * usableShare);
  // Modern mono-PERC panels require ~10 m2 per kWp including walkways/shadow spacing
  const solarCapacityKwp = round1(usableSolarAreaSqm / 10);
  const annualSolarGenerationKwh = Math.round(solarCapacityKwp * yieldPerKwp);
  const annualSolarSavingInr = Math.round(annualSolarGenerationKwh * Math.max(0, input.electricityTariffInr));
  const estimatedSolarCapexInr = Math.round(solarCapacityKwp * costPerKwp);
  const simplePaybackYears =
    annualSolarSavingInr > 0 ? round1(estimatedSolarCapexInr / annualSolarSavingInr) : 0;
  const annualSolarCo2AvoidedKg = Math.round(
    annualSolarGenerationKwh * Math.max(0, input.gridEmissionFactorKgPerKwh)
  );

  // 1 mm rainfall on 1 m2 roof = 1 litre of rainwater
  const annualRainwaterLiters = Math.round(roof * rainfallMm * runoffCoeff * filterEfficiency);
  const annualRainwaterKl = round1(annualRainwaterLiters / 1000);
  // Recommended buffer tank holds ~9% of annual harvest, rounded up to nearest 5,000 L
  const rawTank = annualRainwaterLiters * 0.09;
  const recommendedTankLiters = rawTank > 0 ? Math.max(5_000, Math.ceil(rawTank / 5_000) * 5_000) : 0;
  const annualWaterSavingInr = Math.round(annualRainwaterKl * Math.max(0, input.waterTariffInr));

  return {
    usableSolarAreaSqm,
    solarCapacityKwp,
    annualSolarGenerationKwh,
    annualSolarSavingInr,
    estimatedSolarCapexInr,
    simplePaybackYears,
    annualSolarCo2AvoidedKg,
    annualRainwaterLiters,
    annualRainwaterKl,
    recommendedTankLiters,
    annualWaterSavingInr,
    combinedAnnualSavingInr: annualSolarSavingInr + annualWaterSavingInr,
  };
}

export interface NetZeroScenarioInput {
  annualElectricityKwh: number;
  annualWaterKl: number;
  annualWasteKg: number;
  ledRetrofitPct: number; // 0-100
  solarOffsetPct: number; // 0-100
  aeratorWaterCutPct: number; // 0-50
  compostDiversionPct: number; // 0-100
  acSetpointDeltaC: number; // 0-4
  assumptions: AuditAssumptions;
}

export interface NetZeroYearPoint {
  year: string;
  cumulativeSavingsInr: number;
  netCashFlowInr: number;
  annualCo2SavedKg: number;
}

export interface NetZeroScenarioResult {
  baselineAnnualCo2Kg: number;
  annualElectricitySavedKwh: number;
  annualWaterSavedKl: number;
  annualCo2SavedKg: number;
  annualSavingsInr: number;
  estimatedCapexInr: number;
  paybackYears: number;
  netZeroProgressPct: number;
  projection: NetZeroYearPoint[];
}

/**
 * Projects 1-to-5 year budget savings, payback, and Net-Zero % progress across
 * lighting, solar, HVAC setpoint, water aerators, and composting interventions.
 */
export function computeNetZeroScenario(input: NetZeroScenarioInput): NetZeroScenarioResult {
  const annualE = Math.max(0, input.annualElectricityKwh);
  const annualW = Math.max(0, input.annualWaterKl);
  const annualS = Math.max(0, input.annualWasteKg);

  const ledPct = clamp(input.ledRetrofitPct, 0, 100) / 100;
  const solarPct = clamp(input.solarOffsetPct, 0, 100) / 100;
  const waterCutPct = clamp(input.aeratorWaterCutPct, 0, 50) / 100;
  const compostPct = clamp(input.compostDiversionPct, 0, 100);
  const acDelta = clamp(input.acSetpointDeltaC, 0, 4);

  // Lighting is ~22% of campus power; LED retrofit cuts lighting load by ~45%
  const ledSavedKwh = Math.round(annualE * 0.22 * 0.45 * ledPct);
  // HVAC is ~45% of campus power; each +1°C setback saves ~5% HVAC energy
  const hvacSavedKwh = Math.round(annualE * 0.45 * (acDelta * 0.05));
  const remainingKwh = Math.max(0, annualE - ledSavedKwh - hvacSavedKwh);
  const solarSavedKwh = Math.round(remainingKwh * solarPct);

  const annualElectricitySavedKwh = Math.min(annualE, ledSavedKwh + hvacSavedKwh + solarSavedKwh);
  const annualWaterSavedKl = Math.round(annualW * waterCutPct);

  const compost = computeCompostEnergyImpact(annualS / 12, {
    ...input.assumptions,
    compostDiversionTargetPct: compostPct,
  });

  const baselineAnnualCo2Kg = Math.round(
    annualE * input.assumptions.gridEmissionFactorKgPerKwh + annualW * 0.34 + annualS * 0.58
  );

  const energyCo2SavedKg = Math.round(
    annualElectricitySavedKwh * input.assumptions.gridEmissionFactorKgPerKwh
  );
  const waterCo2SavedKg = Math.round(annualWaterSavedKl * 0.34);
  const annualCo2SavedKg = Math.min(
    baselineAnnualCo2Kg,
    energyCo2SavedKg + waterCo2SavedKg + compost.estimatedCo2AvoidedKgPerYear
  );

  const annualSavingsInr = Math.round(
    annualElectricitySavedKwh * input.assumptions.electricityTariffInr +
      annualWaterSavedKl * input.assumptions.waterTariffInr +
      compost.estimatedAnnualSavingInr
  );

  // Simple indicative capex (INR): LED ~₹8.5/annual kWh avoided, Solar ~₹52k/kWp (~1,520 kWh/yr),
  // Aerators ~₹120/kL saved/yr, Composting unit ~₹1.8L scaled by diversion %
  const solarKwpNeeded = solarSavedKwh / 1_520;
  const estimatedCapexInr = Math.round(
    ledSavedKwh * 8.5 +
      solarKwpNeeded * 52_000 +
      annualWaterSavedKl * 120 +
      (compostPct > 0 ? 60_000 + compostPct * 1_600 : 0)
  );

  const paybackYears =
    annualSavingsInr > 0 ? round1(estimatedCapexInr / annualSavingsInr) : 0;

  const netZeroProgressPct =
    baselineAnnualCo2Kg > 0
      ? Math.min(100, Math.round((annualCo2SavedKg / baselineAnnualCo2Kg) * 100))
      : 0;

  // 5-year cumulative projection with 4% annual tariff escalation
  let cumulativeSavings = 0;
  const projection: NetZeroYearPoint[] = [];
  for (let yr = 1; yr <= 5; yr++) {
    const escalated = annualSavingsInr * Math.pow(1.04, yr - 1);
    cumulativeSavings += escalated;
    projection.push({
      year: `Year ${yr}`,
      cumulativeSavingsInr: Math.round(cumulativeSavings),
      netCashFlowInr: Math.round(cumulativeSavings - estimatedCapexInr),
      annualCo2SavedKg,
    });
  }

  return {
    baselineAnnualCo2Kg,
    annualElectricitySavedKwh,
    annualWaterSavedKl,
    annualCo2SavedKg,
    annualSavingsInr,
    estimatedCapexInr,
    paybackYears,
    netZeroProgressPct,
    projection,
  };
}

export interface DetectedSpike {
  id: string;
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  resource: ResourceType;
  latestMonth: string;
  latestValue: number;
  baselineAvg: number;
  unit: 'kWh' | 'kL' | 'kg';
  deviationPct: number;
  severity: 'medium' | 'high';
  summary: string;
}

/**
 * Compares each non-concept building's latest month against the average of its prior months
 * and returns every resource spike exceeding thresholdPct.
 */
export function detectMonthlySpikes(
  buildings: CampusBuilding[],
  logs: AuditLog[],
  thresholdPct = 15
): DetectedSpike[] {
  const safeThreshold = Math.max(5, Math.min(100, thresholdPct));
  const months = [...new Set(logs.map((l) => l.month))].sort();
  if (months.length < 2) return [];
  const latestMonth = months[months.length - 1];
  const priorMonths = new Set(months.slice(0, -1));
  const resources: ResourceType[] = ['electricity', 'water', 'waste'];

  const spikes: DetectedSpike[] = [];

  for (const b of buildings) {
    if (b.isConcept) continue;
    for (const resource of resources) {
      const latestLog = logs.find(
        (l) => l.buildingId === b.id && l.month === latestMonth && l.resource === resource
      );
      if (!latestLog) continue;

      const priorVals = logs
        .filter(
          (l) => l.buildingId === b.id && priorMonths.has(l.month) && l.resource === resource
        )
        .map((l) => l.value);

      if (priorVals.length === 0) continue;
      const baselineAvg = priorVals.reduce((s, v) => s + v, 0) / priorVals.length;
      if (baselineAvg <= 0) continue;

      const deviationPct = Math.round(((latestLog.value - baselineAvg) / baselineAvg) * 100);
      if (deviationPct >= safeThreshold) {
        const severity: 'medium' | 'high' =
          deviationPct >= Math.max(safeThreshold * 2, 28) ? 'high' : 'medium';
        const unitLabel = latestLog.unit;
        spikes.push({
          id: `spike-${b.id}-${resource}-${latestMonth}`,
          buildingId: b.id,
          buildingCode: b.code,
          buildingName: b.name,
          resource,
          latestMonth,
          latestValue: latestLog.value,
          baselineAvg: round1(baselineAvg),
          unit: unitLabel,
          deviationPct,
          severity,
          summary: `${b.name} (${b.code}) ${resource} reached ${latestLog.value.toLocaleString()} ${unitLabel} in ${latestMonth}, +${deviationPct}% above prior avg (${round1(baselineAvg).toLocaleString()} ${unitLabel}).`,
        });
      }
    }
  }

  return spikes.sort((a, b) => b.deviationPct - a.deviationPct);
}

export function spikeToAnomalyAlert(spike: DetectedSpike): AnomalyAlert {
  return {
    id: spike.id,
    buildingId: spike.buildingId,
    resource: spike.resource,
    severity: spike.severity,
    summary: spike.summary,
    deviationPct: spike.deviationPct,
    status: 'open',
    detectedAt: `${spike.latestMonth}-28`,
  };
}

export function buildMailtoAlertHref(params: {
  recipientEmail: string;
  campusName: string;
  spikes: DetectedSpike[];
}): string {
  const email = params.recipientEmail.trim();
  const subject = `[Earthlytics Alert] ${params.spikes.length} Resource Spike(s) — ${params.campusName}`;
  const lines = [
    `Hello Estate & Sustainability Team,`,
    ``,
    `The latest Earthlytics baseline check detected ${params.spikes.length} consumption spike(s) above threshold:`,
    ``,
    ...params.spikes.slice(0, 8).map(
      (s, i) => `${i + 1}. [${s.severity.toUpperCase()}] ${s.summary}`
    ),
    ``,
    `Please inspect meters, AC setbacks, or washroom float valves and update the status in Earthlytics.`,
  ];
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildWhatsAppAlertHref(params: {
  campusName: string;
  spikes: DetectedSpike[];
}): string {
  const lines = [
    `*Earthlytics Spike Alert — ${params.campusName}*`,
    `${params.spikes.length} resource spike(s) detected above baseline:`,
    '',
    ...params.spikes.slice(0, 6).map(
      (s, i) => `${i + 1}. [${s.severity.toUpperCase()}] ${s.buildingCode} (${s.resource}): +${s.deviationPct}% (${s.latestValue.toLocaleString()} ${s.unit})`
    ),
    '',
    'Please inspect affected meters and update status in Earthlytics.',
  ];
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}

export interface NaacBlockRow {
  code: string;
  name: string;
  floorAreaSqm: number;
  occupancy: number;
  monthlyKwh: number;
  annualEpiKwhPerSqmYr: number;
  monthlyWaterKl: number;
  waterLpcd: number;
  waterNormLpcd: number;
  waterStatus: 'Within norm' | 'Above norm';
  monthlyWasteKg: number;
}

export function buildNaacAuditSummary(params: {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  assumptions: AuditAssumptions;
}) {
  const months = [...new Set(params.logs.map((l) => l.month))].sort();
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = params.logs.filter((l) => l.month === latestMonth);

  const rows: NaacBlockRow[] = params.buildings
    .filter((b) => !b.isConcept)
    .map((b) => {
      const monthlyKwh =
        latestLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
      const monthlyWaterKl =
        latestLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
      const monthlyWasteKg =
        latestLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? 0;

      const annualEpiKwhPerSqmYr = round1((monthlyKwh * 12) / Math.max(1, b.floorAreaSqm));
      const lpcd = computeWaterLpcdBenchmark({
        monthlyWaterKl,
        occupancy: b.occupancy,
        isHostel: b.category === 'hostel',
      });

      return {
        code: b.code,
        name: b.name,
        floorAreaSqm: b.floorAreaSqm,
        occupancy: b.occupancy,
        monthlyKwh,
        annualEpiKwhPerSqmYr,
        monthlyWaterKl,
        waterLpcd: lpcd.actualLpcd,
        waterNormLpcd: lpcd.normLpcd,
        waterStatus: lpcd.status === 'within_norm' ? 'Within norm' : 'Above norm',
        monthlyWasteKg,
      };
    });

  const totalAreaSqm = rows.reduce((s, r) => s + r.floorAreaSqm, 0);
  const totalMonthlyWasteKg = rows.reduce((s, r) => s + r.monthlyWasteKg, 0);
  const totalMonthlyWaterKl = rows.reduce((s, r) => s + r.monthlyWaterKl, 0);
  const totalMonthlyKwh = rows.reduce((s, r) => s + r.monthlyKwh, 0);
  const avgWasteKgPerDay = round1(totalMonthlyWasteKg / 30);
  const avgWaterLitersPerDay = Math.round((totalMonthlyWaterKl * 1000) / 30);
  const isCpcbBwg =
    avgWasteKgPerDay >= GOV_CALCULATION_CONSTANTS.cpcbBwgWasteKgPerDay ||
    totalAreaSqm >= GOV_CALCULATION_CONSTANTS.cpcbBwgAreaSqm ||
    avgWaterLitersPerDay >= GOV_CALCULATION_CONSTANTS.cpcbBwgWaterLitersPerDay;

  return {
    latestMonth,
    rows,
    totalAreaSqm,
    totalMonthlyKwh,
    totalAnnualCo2Tons: round1((totalMonthlyKwh * 12 * params.assumptions.gridEmissionFactorKgPerKwh) / 1000),
    totalMonthlyWaterKl,
    avgWaterLitersPerDay,
    totalMonthlyWasteKg,
    avgWasteKgPerDay,
    isCpcbBwg,
    campusAvgEpi: round1((totalMonthlyKwh * 12) / Math.max(1, totalAreaSqm)),
  };
}

export function buildQrDeepLinkUrl(origin: string, buildingCode: string, resource: ResourceType): string {
  const safeOrigin = origin && /^https?:\/\//i.test(origin) ? origin.replace(/\/$/, '') : 'http://localhost:3000';
  const code = buildingCode.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
  return `${safeOrigin}/?module=qr_log&building=${encodeURIComponent(code)}&resource=${encodeURIComponent(resource)}`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
}
