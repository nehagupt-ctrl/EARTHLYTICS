import type {
  AnomalyAlert,
  AuditLog,
  BeforeAfterChangeRecord,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  FieldMeterReading,
  ResourceType,
} from '../types/earthlytics';

// ---------------------------------------------------------------------------
// 1. PREDICTIVE FORECASTING & EARLY WARNING (Bengaluru seasonal weighting)
// ---------------------------------------------------------------------------

/** Bengaluru campus relative demand multipliers by calendar month (1..12) */
const BENGALURU_SEASONAL_FACTOR: Record<ResourceType, Record<number, number>> = {
  electricity: {
    1: 0.96, 2: 1.03, 3: 1.14, 4: 1.22, 5: 1.18, 6: 0.98,
    7: 0.95, 8: 0.97, 9: 1.01, 10: 1.04, 11: 0.96, 12: 0.92,
  },
  water: {
    1: 0.98, 2: 1.05, 3: 1.18, 4: 1.24, 5: 1.20, 6: 0.92,
    7: 0.88, 8: 0.89, 9: 0.93, 10: 0.99, 11: 0.96, 12: 0.94,
  },
  waste: {
    1: 1.0, 2: 1.04, 3: 1.06, 4: 0.95, 5: 0.82, 6: 0.96,
    7: 1.05, 8: 1.08, 9: 1.06, 10: 1.02, 11: 1.04, 12: 0.94,
  },
};

export interface ForecastPoint {
  month: string;
  label: string;
  actual?: number;
  p50: number;
  p10: number;
  p90: number;
  isForecast: boolean;
  seasonalFactor: number;
}

export interface BuildingForecastSummary {
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  resource: ResourceType;
  unit: 'kWh' | 'kL' | 'kg';
  latestValue: number;
  avgHistorical: number;
  slopePerMonth: number;
  projected90dTotal: number;
  projectedNextMonthCostInr: number;
  slabRisk: 'low' | 'elevated' | 'high';
  breachWarning: string | null;
  points: ForecastPoint[];
}

function addMonths(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 12;
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthShortLabel(ym: string): string {
  const [, mStr] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  return `${names[idx]} '${ym.slice(2, 4)}`;
}

export function getResourceUnit(resource: ResourceType): 'kWh' | 'kL' | 'kg' {
  return resource === 'electricity' ? 'kWh' : resource === 'water' ? 'kL' : 'kg';
}

export function buildBuildingForecast(params: {
  building: CampusBuilding;
  logs: AuditLog[];
  resource: ResourceType;
  settings: CampusSettings;
  horizonMonths?: number;
  heatwaveBumpPct?: number;
  occupancyShiftPct?: number;
}): BuildingForecastSummary {
  const {
    building,
    logs,
    resource,
    settings,
    horizonMonths = 3,
    heatwaveBumpPct = 0,
    occupancyShiftPct = 0,
  } = params;

  const seriesMap = new Map<string, number>();
  for (const log of logs) {
    if (log.buildingId === building.id && log.resource === resource) {
      seriesMap.set(log.month, log.value);
    }
  }

  const unit = getResourceUnit(resource);
  const baseline =
    resource === 'electricity'
      ? building.baselineElectricityKwh
      : resource === 'water'
        ? building.baselineWaterKl
        : building.baselineWasteKg;

  const sortedMonths = Array.from(seriesMap.keys()).sort();
  if (sortedMonths.length === 0) {
    const fallbackBase = Math.max(1, baseline);
    for (let i = 5; i >= 0; i -= 1) {
      const m = addMonths('2026-12', -i);
      const calM = Number(m.split('-')[1]) || 1;
      const sf = BENGALURU_SEASONAL_FACTOR[resource][calM] ?? 1;
      seriesMap.set(m, Math.round(fallbackBase * sf));
    }
  }

  const months = Array.from(seriesMap.keys()).sort().slice(-12);
  const values = months.map((m) => seriesMap.get(m) ?? baseline);
  const n = values.length;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((s, v) => s + v, 0) / Math.max(1, n);

  // Linear regression slope (capped to keep short series realistic)
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    num += (i - meanX) * (values[i] - meanY);
    den += (i - meanX) * (i - meanX);
  }
  const rawSlope = den > 0 ? num / den : 0;
  const slopeCap = Math.max(1, meanY * 0.08);
  const slopePerMonth = Math.max(-slopeCap, Math.min(slopeCap, rawSlope));

  // Residual std dev for uncertainty bands
  const residuals = values.map((v, i) => v - (meanY + slopePerMonth * (i - meanX)));
  const variance =
    residuals.length > 1
      ? residuals.reduce((s, r) => s + r * r, 0) / (residuals.length - 1)
      : Math.pow(meanY * 0.08, 2);
  const stdDev = Math.max(meanY * 0.05, Math.sqrt(variance));

  const points: ForecastPoint[] = months.map((m, i) => {
    const calM = Number(m.split('-')[1]) || 1;
    const v = values[i];
    return {
      month: m,
      label: monthShortLabel(m),
      actual: v,
      p50: v,
      p10: v,
      p90: v,
      isForecast: false,
      seasonalFactor: BENGALURU_SEASONAL_FACTOR[resource][calM] ?? 1,
    };
  });

  const lastMonth = months[months.length - 1] ?? '2026-12';
  const latestCalM = Number(lastMonth.split('-')[1]) || 12;
  const lastSeasonal = BENGALURU_SEASONAL_FACTOR[resource][latestCalM] ?? 1;
  const deseasonalizedBase = (values[values.length - 1] ?? baseline) / Math.max(0.7, lastSeasonal);
  const scenarioMult = (1 + heatwaveBumpPct / 100) * (1 + occupancyShiftPct / 100);

  let projected90dTotal = 0;
  for (let h = 1; h <= horizonMonths; h += 1) {
    const fm = addMonths(lastMonth, h);
    const calM = Number(fm.split('-')[1]) || 1;
    const sf = BENGALURU_SEASONAL_FACTOR[resource][calM] ?? 1;
    const rawPred = (deseasonalizedBase + slopePerMonth * h * 0.55) * sf * scenarioMult;
    const p50 = Math.max(0, Math.round(rawPred));
    const spread = Math.round(1.28 * stdDev * Math.sqrt(h) * sf);
    const p10 = Math.max(0, p50 - spread);
    const p90 = Math.round(p50 + spread);
    if (h <= 3) projected90dTotal += p50;
    points.push({
      month: fm,
      label: monthShortLabel(fm),
      p50,
      p10,
      p90,
      isForecast: true,
      seasonalFactor: sf,
    });
  }

  const nextPt = points.find((p) => p.isForecast);
  const nextVal = nextPt?.p50 ?? values[values.length - 1] ?? 0;
  const unitRate =
    resource === 'electricity'
      ? settings.electricityTariffInr
      : resource === 'water'
        ? settings.waterTariffInr
        : 4.5;
  const projectedNextMonthCostInr = Math.round(nextVal * unitRate);
  const pctVsBase = baseline > 0 ? ((nextVal - baseline) / baseline) * 100 : 0;
  const slabRisk: 'low' | 'elevated' | 'high' =
    pctVsBase >= 18 ? 'high' : pctVsBase >= 7 ? 'elevated' : 'low';

  let breachWarning: string | null = null;
  if (slabRisk === 'high') {
    breachWarning = `Projected +${Math.round(pctVsBase)}% vs baseline — likely ${
      resource === 'electricity' ? 'BESCOM HT peak-demand penalty' : resource === 'water' ? 'emergency tanker shortfall' : 'hauling surcharge'
    } in ${nextPt?.label ?? 'next month'}.`;
  } else if (slabRisk === 'elevated') {
    breachWarning = `Trending +${Math.round(pctVsBase)}% above baseline — pre-emptive scheduling recommended.`;
  }

  return {
    buildingId: building.id,
    buildingCode: building.code,
    buildingName: building.name,
    resource,
    unit,
    latestValue: values[values.length - 1] ?? 0,
    avgHistorical: Math.round(meanY),
    slopePerMonth: Math.round(slopePerMonth),
    projected90dTotal,
    projectedNextMonthCostInr,
    slabRisk,
    breachWarning,
    points,
  };
}

// ---------------------------------------------------------------------------
// 2. FAULT-TREE ROOT-CAUSE DIAGNOSTICS
// ---------------------------------------------------------------------------

export interface FaultTreeNode {
  id: string;
  label: string;
  subsystem: string;
  tier: 0 | 1 | 2;
  parentId: string | null;
  estimatedSharePct: number;
  estimatedValue: number;
  unit: 'kWh' | 'kL' | 'kg';
  status: 'healthy' | 'warning' | 'critical';
  diagnosticRule: string;
  recommendedCheck: string;
}

export interface DiagnosticCheckResult {
  id: string;
  title: string;
  severity: 'ok' | 'warning' | 'critical';
  metric: string;
  detail: string;
}

export function buildFaultTreeForBuilding(
  building: CampusBuilding,
  logs: AuditLog[],
  resource: 'electricity' | 'water'
): { nodes: FaultTreeNode[]; checks: DiagnosticCheckResult[]; deviationPct: number; latestValue: number; baselineValue: number } {
  const unit: 'kWh' | 'kL' = resource === 'electricity' ? 'kWh' : 'kL';
  const baselineValue =
    resource === 'electricity' ? building.baselineElectricityKwh : building.baselineWaterKl;
  const matching = logs
    .filter((l) => l.buildingId === building.id && l.resource === resource)
    .sort((a, b) => a.month.localeCompare(b.month));
  const latestValue = matching.length > 0 ? matching[matching.length - 1].value : baselineValue;
  const prevValue = matching.length > 1 ? matching[matching.length - 2].value : baselineValue;
  const deviationPct = baselineValue > 0 ? Math.round(((latestValue - baselineValue) / baselineValue) * 100) : 0;
  const momDeltaPct = prevValue > 0 ? Math.round(((latestValue - prevValue) / prevValue) * 100) : 0;

  const isLabHeavy = building.category === 'computer_lab' || building.category === 'science_lab';
  const isDiningOrHostel = building.category === 'cafeteria' || building.category === 'hostel';

  const statusFor = (shareBoost: number): 'healthy' | 'warning' | 'critical' => {
    const score = deviationPct + shareBoost;
    if (score >= 22) return 'critical';
    if (score >= 9) return 'warning';
    return 'healthy';
  };

  if (resource === 'electricity') {
    const hvacShare = isLabHeavy ? 42 : isDiningOrHostel ? 26 : 38;
    const plugShare = isLabHeavy ? 34 : 22;
    const lightShare = Math.max(12, 100 - hvacShare - plugShare);
    const nodes: FaultTreeNode[] = [
      {
        id: 'root',
        label: `${building.code} HT/LT Incomer`,
        subsystem: 'Transformer → Main Panel',
        tier: 0,
        parentId: null,
        estimatedSharePct: 100,
        estimatedValue: latestValue,
        unit,
        status: statusFor(0),
        diagnosticRule: `Latest ${latestValue.toLocaleString()} kWh vs ${baselineValue.toLocaleString()} kWh baseline (${deviationPct >= 0 ? '+' : ''}${deviationPct}%).`,
        recommendedCheck: 'Verify CT clamp calibration & power factor (>= 0.96).',
      },
      {
        id: 'feeder-hvac',
        label: 'HVAC & Cooling Feeder',
        subsystem: 'Split ACs / Chillers / Ventilation',
        tier: 1,
        parentId: 'root',
        estimatedSharePct: hvacShare,
        estimatedValue: Math.round((latestValue * hvacShare) / 100),
        unit,
        status: statusFor(deviationPct > 8 ? 10 : 0),
        diagnosticRule: 'Primary seasonal swing driver during Bengaluru summer (Mar–May).',
        recommendedCheck: 'Inspect thermostat setpoints (24°C), dirty filters & stuck contactors.',
      },
      {
        id: 'feeder-plug',
        label: isLabHeavy ? 'Lab Compute & UPS Feeder' : 'Equipment & Plug Loads',
        subsystem: isLabHeavy ? 'Workstations / Racks / UPS' : 'Projectors / Printers / Appliances',
        tier: 1,
        parentId: 'root',
        estimatedSharePct: plugShare,
        estimatedValue: Math.round((latestValue * plugShare) / 100),
        unit,
        status: statusFor(isLabHeavy ? 8 : 2),
        diagnosticRule: 'Checks persistent overnight vampire/baseload draw.',
        recommendedCheck: 'Audit UPS bypass & enforce 20:00 auto-shutdown schedules.',
      },
      {
        id: 'feeder-light',
        label: 'Lighting & Common Areas',
        subsystem: 'LED Circuits / Corridors / Stairwells',
        tier: 1,
        parentId: 'root',
        estimatedSharePct: lightShare,
        estimatedValue: Math.round((latestValue * lightShare) / 100),
        unit,
        status: statusFor(-4),
        diagnosticRule: 'Lower volatility circuit unless twilight timers drift.',
        recommendedCheck: 'Test occupancy sensors in corridors & unoccupied classrooms.',
      },
      {
        id: 'leaf-night-hvac',
        label: 'Overnight Chiller / AC Cycling',
        subsystem: 'Baseload Waste',
        tier: 2,
        parentId: 'feeder-hvac',
        estimatedSharePct: Math.round(hvacShare * 0.24),
        estimatedValue: Math.round((latestValue * hvacShare * 0.24) / 100),
        unit,
        status: statusFor(deviationPct > 12 ? 12 : -5),
        diagnosticRule: 'Flags cooling left running after 19:30 or on Sundays.',
        recommendedCheck: 'Spot-check security night log & install smart timer relay.',
      },
      {
        id: 'leaf-meter-drift',
        label: 'Sub-Meter / CT Drift Check',
        subsystem: 'Instrumentation',
        tier: 2,
        parentId: 'feeder-plug',
        estimatedSharePct: 5,
        estimatedValue: Math.round(latestValue * 0.05),
        unit,
        status: Math.abs(momDeltaPct) > 28 ? 'warning' : 'healthy',
        diagnosticRule: `MoM swing is ${momDeltaPct >= 0 ? '+' : ''}${momDeltaPct}%.`,
        recommendedCheck: 'Compare sub-meter kWh against BESCOM HT billing statement.',
      },
    ];

    const checks: DiagnosticCheckResult[] = [
      {
        id: 'chk-baseload',
        title: 'Nighttime Baseload Waste Ratio',
        severity: deviationPct >= 18 ? 'critical' : deviationPct >= 7 ? 'warning' : 'ok',
        metric: `${Math.round(18 + Math.max(0, deviationPct * 0.6))}% est. off-hours`,
        detail:
          deviationPct >= 18
            ? 'Estimated off-hours draw exceeds 28% threshold — suspect unscheduled AC/lab racks.'
            : 'Off-hours draw sits within typical campus corridor & security envelope.',
      },
      {
        id: 'chk-drift',
        title: 'Silent Meter Drift / Step-Change',
        severity: Math.abs(momDeltaPct) >= 30 ? 'critical' : Math.abs(momDeltaPct) >= 16 ? 'warning' : 'ok',
        metric: `${momDeltaPct >= 0 ? '+' : ''}${momDeltaPct}% MoM`,
        detail:
          Math.abs(momDeltaPct) >= 16
            ? 'Abrupt month-over-month step warrants physical meter photo re-verification.'
            : 'Smooth reading curve consistent with occupancy and weather.',
      },
      {
        id: 'chk-pf',
        title: 'Power Factor & Demand Headroom',
        severity: deviationPct >= 20 ? 'warning' : 'ok',
        metric: `${(0.97 - Math.max(0, deviationPct) * 0.002).toFixed(2)} est. PF`,
        detail:
          deviationPct >= 20
            ? 'Elevated reactive load may drop capacitor bank efficiency near peak hours.'
            : 'Capacitor bank within healthy BESCOM rebate band.',
      },
    ];
    return { nodes, checks, deviationPct, latestValue, baselineValue };
  }

  // Water fault tree
  const restroomShare = isDiningOrHostel ? 38 : 54;
  const kitchenOrLabShare = isDiningOrHostel ? 40 : 22;
  const gardenCoolingShare = Math.max(12, 100 - restroomShare - kitchenOrLabShare);

  const nodes: FaultTreeNode[] = [
    {
      id: 'w-root',
      label: `${building.code} Sump / Borewell Feed`,
      subsystem: 'BWSSB + Borewell + Tanker Mix',
      tier: 0,
      parentId: null,
      estimatedSharePct: 100,
      estimatedValue: latestValue,
      unit,
      status: statusFor(0),
      diagnosticRule: `Latest ${latestValue.toLocaleString()} kL vs ${baselineValue.toLocaleString()} kL baseline (${deviationPct >= 0 ? '+' : ''}${deviationPct}%).`,
      recommendedCheck: 'Log midnight static tank-level drop (23:00–05:00) for leak isolation.',
    },
    {
      id: 'w-restroom',
      label: 'Restroom Risers & Flush Lines',
      subsystem: 'Overhead Tank → Wings',
      tier: 1,
      parentId: 'w-root',
      estimatedSharePct: restroomShare,
      estimatedValue: Math.round((latestValue * restroomShare) / 100),
      unit,
      status: statusFor(deviationPct > 10 ? 11 : 0),
      diagnosticRule: 'Most common source of silent 24×7 concealed cistern leaks.',
      recommendedCheck: 'Perform dye-tab flush test on top-floor and ground-floor blocks.',
    },
    {
      id: 'w-process',
      label: isDiningOrHostel ? 'Kitchen & Dishwash Line' : 'Lab / Drinking RO Line',
      subsystem: isDiningOrHostel ? 'Sinks / Prep / Laundry' : 'RO Reject & Sinks',
      tier: 1,
      parentId: 'w-root',
      estimatedSharePct: kitchenOrLabShare,
      estimatedValue: Math.round((latestValue * kitchenOrLabShare) / 100),
      unit,
      status: statusFor(isDiningOrHostel ? 7 : 0),
      diagnosticRule: 'Checks RO reject recovery & high-flow spray valve discipline.',
      recommendedCheck: 'Route RO reject water to gardening or floor cleaning sump.',
    },
    {
      id: 'w-garden',
      label: 'Gardening & Floor Wash',
      subsystem: 'STP / Outdoor Taps',
      tier: 1,
      parentId: 'w-root',
      estimatedSharePct: gardenCoolingShare,
      estimatedValue: Math.round((latestValue * gardenCoolingShare) / 100),
      unit,
      status: statusFor(-5),
      diagnosticRule: 'Eligible for 100% recycled STP greywater substitution.',
      recommendedCheck: 'Confirm drip valves close automatically post-irrigation.',
    },
    {
      id: 'w-leak',
      label: 'Suspected Underground / Float Leak',
      subsystem: 'Non-Revenue Water Loss',
      tier: 2,
      parentId: 'w-restroom',
      estimatedSharePct: Math.max(4, Math.min(24, Math.max(4, deviationPct))),
      estimatedValue: Math.round((latestValue * Math.max(4, Math.min(24, Math.max(4, deviationPct)))) / 100),
      unit,
      status: deviationPct >= 15 ? 'critical' : deviationPct >= 6 ? 'warning' : 'healthy',
      diagnosticRule: 'Triggered when consumption rises without occupancy change.',
      recommendedCheck: 'Inspect OHT float valve overflow pipe & sump wall seepage.',
    },
  ];

  const checks: DiagnosticCheckResult[] = [
    {
      id: 'w-chk-leak',
      title: 'Hidden Pipe / Cistern Leak Signature',
      severity: deviationPct >= 15 ? 'critical' : deviationPct >= 6 ? 'warning' : 'ok',
      metric: `${Math.max(0, Math.round(deviationPct * 0.7))}% excess flow`,
      detail:
        deviationPct >= 15
          ? 'Strong continuous-flow leak indicator — run a 2-hour isolation shutoff check.'
          : 'No acute continuous-flow anomaly detected against baseline.',
    },
    {
      id: 'w-chk-tanker',
      title: 'Tanker Dependency Exposure',
      severity: deviationPct >= 18 ? 'warning' : 'ok',
      metric: `${Math.round(latestValue * 1000 / Math.max(1, building.occupancy))} L/person/mo`,
      detail: 'High per-capita draw accelerates summer private-tanker expenditure.',
    },
  ];

  return { nodes, checks, deviationPct, latestValue, baselineValue };
}

// ---------------------------------------------------------------------------
// 3. CRYPTOGRAPHICALLY VERIFIABLE AUDIT BUNDLES (SHA-256)
// ---------------------------------------------------------------------------

export interface SignedAuditBundle {
  schemaVersion: '1.0';
  bundleId: string;
  generatedAt: string;
  campusName: string;
  academicYear: string;
  preparedBy: string;
  recordCounts: {
    buildings: number;
    auditLogs: number;
    fieldReadings: number;
    anomalies: number;
    tasks: number;
    changeRecords: number;
  };
  sectionHashes: Record<string, string>;
  rootHashSha256: string;
  payload: {
    buildings: CampusBuilding[];
    auditLogs: AuditLog[];
    fieldReadings: Array<Omit<FieldMeterReading, 'photoDataUrl'>>;
    anomalies: AnomalyAlert[];
    tasks: ConservationTask[];
    changeRecords: BeforeAfterChangeRecord[];
    settings: CampusSettings;
  };
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export async function computeSha256Hex(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildSignedAuditBundle(params: {
  campusName: string;
  academicYear: string;
  preparedBy: string;
  buildings: CampusBuilding[];
  logs: AuditLog[];
  fieldReadings: FieldMeterReading[];
  anomalies: AnomalyAlert[];
  tasks: ConservationTask[];
  changeRecords: BeforeAfterChangeRecord[];
  settings: CampusSettings;
}): Promise<SignedAuditBundle> {
  const sanitizedReadings = params.fieldReadings.map(({ photoDataUrl: _omit, ...rest }) => rest);
  const payload = {
    buildings: params.buildings,
    auditLogs: params.logs,
    fieldReadings: sanitizedReadings,
    anomalies: params.anomalies,
    tasks: params.tasks,
    changeRecords: params.changeRecords,
    settings: params.settings,
  };

  const sectionHashes: Record<string, string> = {};
  for (const key of Object.keys(payload) as Array<keyof typeof payload>) {
    sectionHashes[key] = await computeSha256Hex(stableStringify(payload[key]));
  }

  const rootHashSha256 = await computeSha256Hex(
    stableStringify({
      schemaVersion: '1.0',
      campusName: params.campusName,
      academicYear: params.academicYear,
      sectionHashes,
    })
  );

  return {
    schemaVersion: '1.0',
    bundleId: `ABBS-SIG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${rootHashSha256.slice(0, 6).toUpperCase()}`,
    generatedAt: new Date().toISOString(),
    campusName: params.campusName,
    academicYear: params.academicYear,
    preparedBy: params.preparedBy,
    recordCounts: {
      buildings: payload.buildings.length,
      auditLogs: payload.auditLogs.length,
      fieldReadings: payload.fieldReadings.length,
      anomalies: payload.anomalies.length,
      tasks: payload.tasks.length,
      changeRecords: payload.changeRecords.length,
    },
    sectionHashes,
    rootHashSha256,
    payload,
  };
}

export interface BundleVerificationResult {
  valid: boolean;
  recomputedRoot: string;
  declaredRoot: string;
  sectionChecks: Array<{
    section: string;
    match: boolean;
    expected: string;
    actual: string;
  }>;
  error?: string;
}

export async function verifyAuditBundle(bundle: SignedAuditBundle): Promise<BundleVerificationResult> {
  if (!bundle || typeof bundle !== 'object' || !bundle.payload || !bundle.sectionHashes) {
    return {
      valid: false,
      recomputedRoot: '',
      declaredRoot: '',
      sectionChecks: [],
      error: 'Invalid bundle format: missing payload or sectionHashes.',
    };
  }

  const sectionChecks: BundleVerificationResult['sectionChecks'] = [];
  const recomputedSections: Record<string, string> = {};

  const keys = Object.keys(bundle.sectionHashes);
  for (const key of keys) {
    const sectionData = (bundle.payload as Record<string, unknown>)[key];
    const actual = await computeSha256Hex(stableStringify(sectionData));
    recomputedSections[key] = actual;
    const expected = bundle.sectionHashes[key];
    sectionChecks.push({ section: key, match: actual === expected, expected, actual });
  }

  const recomputedRoot = await computeSha256Hex(
    stableStringify({
      schemaVersion: bundle.schemaVersion,
      campusName: bundle.campusName,
      academicYear: bundle.academicYear,
      sectionHashes: recomputedSections,
    })
  );

  const allSectionsMatch = sectionChecks.every((c) => c.match);
  return {
    valid: allSectionsMatch && recomputedRoot === bundle.rootHashSha256,
    recomputedRoot,
    declaredRoot: bundle.rootHashSha256,
    sectionChecks,
  };
}

// ---------------------------------------------------------------------------
// 4. MONTE CARLO CAPEX & TARIFF RISK ENGINE
// ---------------------------------------------------------------------------

export interface MonteCarloInput {
  capexInr: number;
  baseAnnualSavingsInr: number;
  tariffInflationPct: number; // mean %/yr
  tariffVolatilityPct: number; // +/- spread %
  solarVariancePct: number; // +/- % yield variance
  occupancyGrowthPct: number; // mean %/yr
  discountRatePct: number;
  horizonYears: number;
  trials?: number;
  seed?: number;
}

export interface MonteCarloResult {
  trials: number;
  paybackP10: number;
  paybackP50: number;
  paybackP90: number;
  npvP10Inr: number;
  npvP50Inr: number;
  npvP90Inr: number;
  irrPositiveProbPct: number;
  paybackHistogram: Array<{ bucket: string; count: number }>;
  cashflowBand: Array<{ year: string; p10: number; p50: number; p90: number }>;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1] ?? sorted[base];
  return sorted[base] + rest * (next - sorted[base]);
}

export function runMonteCarloSimulation(input: MonteCarloInput): MonteCarloResult {
  const trials = Math.max(200, Math.min(3000, input.trials ?? 1000));
  const horizon = Math.max(3, Math.min(20, input.horizonYears));
  const rng = mulberry32(input.seed ?? 20261227);
  const disc = Math.max(0.01, input.discountRatePct / 100);

  const npvs: number[] = [];
  const paybacks: number[] = [];
  const yearlyCum: number[][] = Array.from({ length: horizon + 1 }, () => []);

  for (let t = 0; t < trials; t += 1) {
    let cumulative = -input.capexInr;
    let npv = -input.capexInr;
    let payback = horizon + 1;
    let tariffFactor = 1;
    yearlyCum[0].push(cumulative);

    for (let y = 1; y <= horizon; y += 1) {
      const inflationSample =
        (input.tariffInflationPct + randNormal(rng) * (input.tariffVolatilityPct * 0.5)) / 100;
      tariffFactor *= Math.max(0.92, 1 + inflationSample);

      const yieldSample = 1 + (randNormal(rng) * input.solarVariancePct) / 200;
      const occFactor = Math.pow(1 + (input.occupancyGrowthPct / 100) * (0.85 + rng() * 0.3), y);
      const yearSaving = Math.max(0, input.baseAnnualSavingsInr * tariffFactor * yieldSample * occFactor);

      const prevCum = cumulative;
      cumulative += yearSaving;
      npv += yearSaving / Math.pow(1 + disc, y);
      if (payback > horizon && cumulative >= 0 && yearSaving > 0) {
        payback = y - 1 + Math.abs(prevCum) / yearSaving;
      }
      yearlyCum[y].push(cumulative);
    }
    npvs.push(npv);
    paybacks.push(payback);
  }

  npvs.sort((a, b) => a - b);
  paybacks.sort((a, b) => a - b);

  const positiveCount = npvs.filter((v) => v > 0).length;

  // Payback histogram (1y buckets up to horizon)
  const bucketMap = new Map<number, number>();
  for (const pb of paybacks) {
    const b = pb > horizon ? horizon + 1 : Math.max(1, Math.ceil(pb));
    bucketMap.set(b, (bucketMap.get(b) ?? 0) + 1);
  }
  const paybackHistogram: MonteCarloResult['paybackHistogram'] = [];
  for (let yr = 1; yr <= horizon + 1; yr += 1) {
    if ((bucketMap.get(yr) ?? 0) === 0 && yr > Math.ceil(quantile(paybacks, 0.95))) continue;
    paybackHistogram.push({
      bucket: yr > horizon ? `>${horizon}y` : `${yr - 1}–${yr}y`,
      count: bucketMap.get(yr) ?? 0,
    });
  }

  const cashflowBand = yearlyCum.map((vals, yr) => {
    const s = [...vals].sort((a, b) => a - b);
    return {
      year: yr === 0 ? 'Y0' : `Y${yr}`,
      p10: Math.round(quantile(s, 0.1) / 100000 * 10) / 10, // Lakhs
      p50: Math.round(quantile(s, 0.5) / 100000 * 10) / 10,
      p90: Math.round(quantile(s, 0.9) / 100000 * 10) / 10,
    };
  });

  return {
    trials,
    paybackP10: Math.round(quantile(paybacks, 0.1) * 10) / 10,
    paybackP50: Math.round(quantile(paybacks, 0.5) * 10) / 10,
    paybackP90: Math.round(quantile(paybacks, 0.9) * 10) / 10,
    npvP10Inr: Math.round(quantile(npvs, 0.1)),
    npvP50Inr: Math.round(quantile(npvs, 0.5)),
    npvP90Inr: Math.round(quantile(npvs, 0.9)),
    irrPositiveProbPct: Math.round((positiveCount / trials) * 100),
    paybackHistogram,
    cashflowBand,
  };
}

// ---------------------------------------------------------------------------
// 5. AUTOMATED PEER BENCHMARKING & ANOMALY CLUSTERING
// ---------------------------------------------------------------------------

export interface PeerBenchmarkRow {
  buildingId: string;
  code: string;
  name: string;
  cohort: string;
  floorAreaSqm: number;
  occupancy: number;
  euiKwhPerSqm: number;
  waterKlPerPerson: number;
  wasteKgPerPerson: number;
  compositeZScore: number;
  cluster: 'optimal' | 'watchlist' | 'outlier';
  rank: number;
  peerDeltaPct: number;
}

export function computePeerBenchmarks(
  buildings: CampusBuilding[],
  logs: AuditLog[]
): PeerBenchmarkRow[] {
  const realBuildings = buildings.filter((b) => !b.isConcept);
  const latestMap = new Map<string, number>();
  for (const log of logs) {
    const key = `${log.buildingId}:${log.resource}`;
    const existing = latestMap.get(key);
    if (existing === undefined || log.value >= 0) {
      latestMap.set(key, log.value);
    }
  }

  const rawRows = realBuildings.map((b) => {
    const elec = latestMap.get(`${b.id}:electricity`) ?? b.baselineElectricityKwh;
    const water = latestMap.get(`${b.id}:water`) ?? b.baselineWaterKl;
    const waste = latestMap.get(`${b.id}:waste`) ?? b.baselineWasteKg;
    const area = Math.max(100, b.floorAreaSqm);
    const occ = Math.max(10, b.occupancy);

    const cohort =
      b.category === 'computer_lab' || b.category === 'science_lab'
        ? 'Labs & IT'
        : b.category === 'academic' || b.category === 'library'
          ? 'Academic'
          : b.category === 'hostel' || b.category === 'cafeteria'
            ? 'Residential & Dining'
            : 'Admin & Campus';

    return {
      buildingId: b.id,
      code: b.code,
      name: b.name,
      cohort,
      floorAreaSqm: b.floorAreaSqm,
      occupancy: b.occupancy,
      euiKwhPerSqm: Math.round((elec / area) * 100) / 100,
      waterKlPerPerson: Math.round((water / occ) * 100) / 100,
      wasteKgPerPerson: Math.round((waste / occ) * 100) / 100,
    };
  });

  const stats = (arr: number[]) => {
    const mean = arr.reduce((s, x) => s + x, 0) / Math.max(1, arr.length);
    const std = Math.sqrt(
      arr.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / Math.max(1, arr.length)
    );
    return { mean, std: Math.max(0.01, std) };
  };

  const euiS = stats(rawRows.map((r) => r.euiKwhPerSqm));
  const watS = stats(rawRows.map((r) => r.waterKlPerPerson));
  const wstS = stats(rawRows.map((r) => r.wasteKgPerPerson));

  const scored: PeerBenchmarkRow[] = rawRows.map((r) => {
    const zE = (r.euiKwhPerSqm - euiS.mean) / euiS.std;
    const zW = (r.waterKlPerPerson - watS.mean) / watS.std;
    const zS = (r.wasteKgPerPerson - wstS.mean) / wstS.std;
    const compositeZ = Math.round(((zE * 0.5 + zW * 0.3 + zS * 0.2)) * 100) / 100;
    const peerDeltaPct = Math.round(((r.euiKwhPerSqm - euiS.mean) / Math.max(0.1, euiS.mean)) * 100);
    const cluster: PeerBenchmarkRow['cluster'] =
      compositeZ >= 0.85 ? 'outlier' : compositeZ >= 0.1 ? 'watchlist' : 'optimal';
    return {
      ...r,
      compositeZScore: compositeZ,
      cluster,
      rank: 0,
      peerDeltaPct,
    };
  });

  scored.sort((a, b) => a.compositeZScore - b.compositeZScore);
  scored.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return scored;
}
