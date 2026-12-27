import type {
  AuditAssumptions,
  AuditLog,
  BeforeAfterChangeRecord,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  NormalizationBasis,
  ResourceType,
} from '../types/earthlytics';
import type { CompostEnergyImpact } from '../types/earthlytics';
import { GOV_CALCULATION_CONSTANTS, GOV_REFERENCE_SOURCES } from '../data/govReferences';

export const DEFAULT_AUDIT_ASSUMPTIONS: AuditAssumptions = {
  electricityTariffInr: GOV_CALCULATION_CONSTANTS.effectiveBlendedTariffInr,
  waterTariffInr: 60,
  gridEmissionFactorKgPerKwh: GOV_CALCULATION_CONSTANTS.ceaGridEmissionFactorKgPerKwh,
  tariffCategory: 'ht2b_institutional',
  contractDemandKva: 420,
  powerFactor: 0.96,
  peakSharePct: 24,
  offPeakSharePct: 16,
  ceaPresetId: 'cea_v21_national',
  compostDiversionTargetPct: 65,
  wetWasteSharePct: 62,
  landfillHaulEnergyKwhPerKg: 0.08,
  fertilizerEnergySavedKwhPerKg: 1.15,
  irrigationPumpEnergyKwhPerKg: 0.12,
  biogasSharePct: 25,
  biogasKwhPerKg: 0.18,
  weatherNote: 'Bengaluru mild winter (Dec 2026); cooler afternoons reduce daytime AC load compared to summer.',
  occupancyBasisNote: 'Normalized using building rated occupancy during active academic days (exam sprint in Dec 2026).',
};

export const DEMO_CHANGE_RECORDS: BeforeAfterChangeRecord[] = [
  {
    id: 'chg-demo-cpl',
    title: 'Computer Labs 8 PM Auto-Sleep & AC Setback',
    buildingId: 'cpl',
    resource: 'electricity',
    baselinePeriod: '2026-12 (Before)',
    afterPeriod: '2027-01 (Projected Post-Action)',
    beforeValue: 17261,
    afterValue: 13180,
    unit: 'kWh',
    occupancyAtBaseline: 280,
    occupancyAtAfter: 280,
    floorAreaSqm: 1940,
    actionSummary:
      'Set 180 lab monitors and workstations to auto-sleep at 8:00 PM and raised evening AC setback by 2°C during exam weeks.',
    ownerName: 'Prof. Arvind Rao',
    departmentCode: 'CSE',
    status: 'verified',
    assumptionsNote:
      'Demo Evidence (Illustrative): Assumes 22 active exam days, constant 280 student/staff headcount, and ₹8.5/kWh utility tariff.',
    isDemoEvidence: true,
    updatedAt: '2026-12-26T09:00:00Z',
  },
  {
    id: 'chg-demo-hst',
    title: 'Hostel Washroom Aerators & Float-Valve Fix',
    buildingId: 'hst',
    resource: 'water',
    baselinePeriod: '2026-12 (Before)',
    afterPeriod: '2027-01 (Projected Post-Action)',
    beforeValue: 742,
    afterValue: 590,
    unit: 'kL',
    occupancyAtBaseline: 295,
    occupancyAtAfter: 295,
    floorAreaSqm: 3150,
    actionSummary:
      'Repaired leaking rooftop overhead tank float valve and fitted low-flow aerators across washroom taps in the near-campus Hostel Zone.',
    ownerName: 'Mr. Suresh Gowda',
    departmentCode: 'MEC',
    status: 'in_progress',
    assumptionsNote:
      'Demo Evidence (Illustrative): Near-campus reference block; assumes ₹60/kL blended municipal + tanker water rate and 295 residents.',
    isDemoEvidence: true,
    updatedAt: '2026-12-25T14:30:00Z',
  },
  {
    id: 'chg-demo-caf',
    title: 'Hideout Café Wet Waste Sorting & Bio/Vermi-Compost Loop',
    buildingId: 'caf',
    resource: 'waste',
    baselinePeriod: '2026-12 (Before)',
    afterPeriod: '2027-01 (Projected Post-Action)',
    beforeValue: 865,
    afterValue: 410,
    unit: 'kg',
    occupancyAtBaseline: 160,
    occupancyAtAfter: 160,
    floorAreaSqm: 620,
    actionSummary:
      'Separated food scraps at the deck return bay and moved wet organics into aerobic bio-compost drums and vermi-compost beds for courtyard mulch.',
    ownerName: 'Dr. Kavitha Nair',
    departmentCode: 'ENV',
    status: 'in_progress',
    assumptionsNote:
      'Demo Evidence (Illustrative): Landfill-bound waste drops when wet scraps stay on campus to become compost; indirect energy savings are shown in the Compost Energy section.',
    isDemoEvidence: true,
    updatedAt: '2026-12-24T11:15:00Z',
  },
];

export const MESSY_SAMPLE_CSV = `Building,Period,Type,Reading,Unit,Note
cpl,2026-12,power,17.261,MWh,Exam week late lab hours
hst,Dec 2026,Water,742000,litres,Combined tanker and meter sheet
caf,2026-12,solid waste,0.865,tonnes,Post fest kitchen wet scraps
ary,2026-12,electricity,14210,kWh,Standard utility bill`;

export interface StandardizedInputRow {
  rawBuilding: string;
  rawMonth: string;
  rawResource: string;
  rawValue: string;
  rawUnit: string;
  notes?: string;
}

export interface StandardizedRowResult {
  lineNumber: number;
  valid: boolean;
  buildingId?: string;
  buildingCode?: string;
  month?: string;
  resource?: ResourceType;
  originalValue?: number;
  originalUnit?: string;
  value?: number;
  unit?: 'kWh' | 'kL' | 'kg';
  notes: string;
  conversions: string[];
  error?: string;
}

const MONTH_NAME_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

export function normalizeMonthString(raw: string): string | null {
  const cleaned = raw.trim();
  if (/^\d{4}-\d{2}$/.test(cleaned)) {
    const mm = Number(cleaned.slice(5, 7));
    return mm >= 1 && mm <= 12 ? cleaned : null;
  }
  const slashMatch = /^(\d{4})[\/.](\d{1,2})$/.exec(cleaned);
  if (slashMatch) {
    const mm = Number(slashMatch[2]);
    if (mm >= 1 && mm <= 12) return `${slashMatch[1]}-${String(mm).padStart(2, '0')}`;
  }
  const nameMatch = /^([a-zA-Z]+)\s+(\d{4})$/.exec(cleaned);
  if (nameMatch) {
    const mm = MONTH_NAME_MAP[nameMatch[1].toLowerCase()];
    if (mm) return `${nameMatch[2]}-${mm}`;
  }
  return null;
}

export function normalizeResourceType(raw: string): ResourceType | null {
  const v = raw.trim().toLowerCase();
  if (['electricity', 'electric', 'power', 'energy', 'elec', 'kwh'].includes(v)) return 'electricity';
  if (['water', 'h2o', 'potable', 'kl'].includes(v)) return 'water';
  if (['waste', 'solid waste', 'trash', 'garbage', 'wet waste', 'dry waste', 'kg'].includes(v)) return 'waste';
  return null;
}

export function standardizeReadingValue(
  resource: ResourceType,
  numericValue: number,
  rawUnit: string
): { value: number; unit: 'kWh' | 'kL' | 'kg'; conversionNote?: string; error?: string } {
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return {
      value: 0,
      unit: resource === 'electricity' ? 'kWh' : resource === 'water' ? 'kL' : 'kg',
      error: 'Reading must be a non-negative number.',
    };
  }

  const u = rawUnit.trim().toLowerCase();

  if (resource === 'electricity') {
    if (!u || u === 'kwh' || u === 'kw-h' || u === 'units' || u === 'unit') {
      return { value: round2(numericValue), unit: 'kWh' };
    }
    if (u === 'mwh' || u === 'megawatt-hour') {
      return {
        value: round2(numericValue * 1000),
        unit: 'kWh',
        conversionNote: `Converted ${numericValue} MWh → ${round2(numericValue * 1000)} kWh`,
      };
    }
    if (u === 'wh' || u === 'watt-hour') {
      return {
        value: round2(numericValue / 1000),
        unit: 'kWh',
        conversionNote: `Converted ${numericValue} Wh → ${round2(numericValue / 1000)} kWh`,
      };
    }
    return { value: 0, unit: 'kWh', error: `Unsupported electricity unit "${rawUnit}". Use kWh, MWh, or Wh.` };
  }

  if (resource === 'water') {
    if (!u || u === 'kl' || u === 'kilolitre' || u === 'kiloliters' || u === 'kilolitres' || u === 'm3') {
      return { value: round2(numericValue), unit: 'kL' };
    }
    if (u === 'l' || u === 'liter' || u === 'liters' || u === 'litre' || u === 'litres') {
      return {
        value: round2(numericValue / 1000),
        unit: 'kL',
        conversionNote: `Converted ${numericValue} L → ${round2(numericValue / 1000)} kL`,
      };
    }
    if (u === 'gal' || u === 'gallon' || u === 'gallons') {
      return {
        value: round2((numericValue * 3.78541) / 1000),
        unit: 'kL',
        conversionNote: `Converted ${numericValue} gal → ${round2((numericValue * 3.78541) / 1000)} kL`,
      };
    }
    return { value: 0, unit: 'kL', error: `Unsupported water unit "${rawUnit}". Use kL, litres, or gallons.` };
  }

  // waste
  if (!u || u === 'kg' || u === 'kilogram' || u === 'kilograms' || u === 'kgs') {
    return { value: round2(numericValue), unit: 'kg' };
  }
  if (u === 't' || u === 'tonne' || u === 'tonnes' || u === 'ton' || u === 'mt') {
    return {
      value: round2(numericValue * 1000),
      unit: 'kg',
      conversionNote: `Converted ${numericValue} t → ${round2(numericValue * 1000)} kg`,
    };
  }
  if (u === 'g' || u === 'gram' || u === 'grams') {
    return {
      value: round2(numericValue / 1000),
      unit: 'kg',
      conversionNote: `Converted ${numericValue} g → ${round2(numericValue / 1000)} kg`,
    };
  }
  return { value: 0, unit: 'kg', error: `Unsupported waste unit "${rawUnit}". Use kg, tonnes, or g.` };
}

export function standardizeCsvText(
  csvText: string,
  buildings: CampusBuilding[]
): StandardizedRowResult[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const codeMap = new Map(buildings.map((b) => [b.code.toUpperCase(), b]));
  const nameMap = new Map(buildings.map((b) => [b.shortName.toLowerCase(), b]));

  const firstLower = lines[0].toLowerCase();
  const hasHeader =
    firstLower.includes('building') ||
    firstLower.includes('period') ||
    firstLower.includes('month') ||
    firstLower.includes('resource') ||
    firstLower.includes('reading');
  const dataLines = hasHeader ? lines.slice(1) : lines;

  return dataLines.map((line, index) => {
    const cols = splitSimpleCsvLine(line);
    const rawBuilding = (cols[0] ?? '').trim();
    const rawMonth = (cols[1] ?? '').trim();
    const rawResource = (cols[2] ?? '').trim();
    const rawValue = (cols[3] ?? '').trim();
    const rawUnit = (cols[4] ?? '').trim();
    const notes = (cols[5] ?? '').trim();

    const lineNumber = hasHeader ? index + 2 : index + 1;
    const conversions: string[] = [];

    const building =
      codeMap.get(rawBuilding.toUpperCase()) || nameMap.get(rawBuilding.toLowerCase());
    if (!building) {
      return {
        lineNumber,
        valid: false,
        notes,
        conversions,
        error: `Unknown building "${rawBuilding}". Use a code like CPL, ARY, CHN, HST, or CAF.`,
      };
    }

    const month = normalizeMonthString(rawMonth);
    if (!month) {
      return {
        lineNumber,
        valid: false,
        notes,
        conversions,
        error: `Invalid period "${rawMonth}". Use YYYY-MM or "Dec 2026".`,
      };
    }
    if (month !== rawMonth) {
      conversions.push(`Standardized date "${rawMonth}" → ${month}`);
    }

    const resource = normalizeResourceType(rawResource);
    if (!resource) {
      return {
        lineNumber,
        valid: false,
        notes,
        conversions,
        error: `Unknown resource "${rawResource}". Use electricity, water, or waste.`,
      };
    }
    if (resource !== rawResource.toLowerCase()) {
      conversions.push(`Mapped "${rawResource}" → ${resource}`);
    }

    const numeric = Number(rawValue.replace(/,/g, ''));
    const std = standardizeReadingValue(resource, numeric, rawUnit);
    if (std.error) {
      return {
        lineNumber,
        valid: false,
        notes,
        conversions,
        error: std.error,
      };
    }
    if (std.conversionNote) conversions.push(std.conversionNote);

    return {
      lineNumber,
      valid: true,
      buildingId: building.id,
      buildingCode: building.code,
      month,
      resource,
      originalValue: numeric,
      originalUnit: rawUnit || std.unit,
      value: std.value,
      unit: std.unit,
      notes: notes || 'Standardized monthly record',
      conversions,
    };
  });
}

function splitSimpleCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface NormalizedBuildingMetric {
  buildingId: string;
  code: string;
  name: string;
  shortName: string;
  isNearCampusRef: boolean;
  occupancy: number;
  floorAreaSqm: number;
  electricityKwh: number;
  waterKl: number;
  wasteKg: number;
  electricityIntensity: number;
  waterIntensity: number;
  wasteIntensity: number;
  electricityUnitLabel: string;
  waterUnitLabel: string;
  wasteUnitLabel: string;
  electricityVsAvgPct: number;
  waterVsAvgPct: number;
  wasteVsAvgPct: number;
  topHotspotResource: ResourceType;
  topHotspotDeviationPct: number;
  hotspotSeverity: 'normal' | 'watch' | 'high';
}

export function computeNormalizedBuildingMetrics(
  buildings: CampusBuilding[],
  logs: AuditLog[],
  month: string,
  basis: NormalizationBasis
): {
  rows: NormalizedBuildingMetric[];
  campusAvgElectricity: number;
  campusAvgWater: number;
  campusAvgWaste: number;
} {
  const activeBuildings = buildings.filter((b) => !b.isConcept);
  const monthLogs = logs.filter((l) => l.month === month);

  const rawRows = activeBuildings.map((b) => {
    const e = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
    const w = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
    const s = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'waste')?.value ?? 0;

    const denom = basis === 'occupancy' ? Math.max(1, b.occupancy) : Math.max(1, b.floorAreaSqm);
    const electricityIntensity = round2(e / denom);
    const waterIntensity =
      basis === 'occupancy'
        ? round2((w * 1000) / denom) // Litres per occupant
        : round2((w * 1000) / denom); // Litres per m²
    const wasteIntensity = round2(s / denom);

    return {
      b,
      e,
      w,
      s,
      electricityIntensity,
      waterIntensity,
      wasteIntensity,
    };
  });

  const count = Math.max(1, rawRows.length);
  const avgE = round2(rawRows.reduce((acc, r) => acc + r.electricityIntensity, 0) / count);
  const avgW = round2(rawRows.reduce((acc, r) => acc + r.waterIntensity, 0) / count);
  const avgS = round2(rawRows.reduce((acc, r) => acc + r.wasteIntensity, 0) / count);

  const unitSuffix = basis === 'occupancy' ? 'person' : 'm²';

  const rows: NormalizedBuildingMetric[] = rawRows.map((r) => {
    const ePct = avgE > 0 ? Math.round(((r.electricityIntensity - avgE) / avgE) * 100) : 0;
    const wPct = avgW > 0 ? Math.round(((r.waterIntensity - avgW) / avgW) * 100) : 0;
    const sPct = avgS > 0 ? Math.round(((r.wasteIntensity - avgS) / avgS) * 100) : 0;

    const candidates: Array<{ res: ResourceType; pct: number }> = [
      { res: 'electricity', pct: ePct },
      { res: 'water', pct: wPct },
      { res: 'waste', pct: sPct },
    ];
    candidates.sort((a, b) => b.pct - a.pct);
    const top = candidates[0];

    const hotspotSeverity: 'normal' | 'watch' | 'high' =
      top.pct >= 45 ? 'high' : top.pct >= 15 ? 'watch' : 'normal';

    return {
      buildingId: r.b.id,
      code: r.b.code,
      name: r.b.name,
      shortName: r.b.shortName,
      isNearCampusRef: Boolean(r.b.isNearCampusRef),
      occupancy: r.b.occupancy,
      floorAreaSqm: r.b.floorAreaSqm,
      electricityKwh: r.e,
      waterKl: r.w,
      wasteKg: r.s,
      electricityIntensity: r.electricityIntensity,
      waterIntensity: r.waterIntensity,
      wasteIntensity: r.wasteIntensity,
      electricityUnitLabel: `kWh / ${unitSuffix}`,
      waterUnitLabel: `L / ${unitSuffix}`,
      wasteUnitLabel: `kg / ${unitSuffix}`,
      electricityVsAvgPct: ePct,
      waterVsAvgPct: wPct,
      wasteVsAvgPct: sPct,
      topHotspotResource: top.res,
      topHotspotDeviationPct: top.pct,
      hotspotSeverity,
    };
  });

  return {
    rows: rows.sort((a, b) => b.topHotspotDeviationPct - a.topHotspotDeviationPct),
    campusAvgElectricity: avgE,
    campusAvgWater: avgW,
    campusAvgWaste: avgS,
  };
}

export interface ChangeDeltaSummary {
  absoluteDelta: number; // negative = reduction
  percentChange: number; // negative = reduction
  beforePerOccupant: number;
  afterPerOccupant: number;
  beforePerSqm: number;
  afterPerSqm: number;
  monthlySavedUnits: number;
  annualizedSavedUnits: number;
  estimatedAnnualCostSavedInr: number;
  estimatedAnnualCo2SavedKg: number;
  direction: 'improved' | 'increased' | 'unchanged';
}

export function computeChangeDelta(
  record: BeforeAfterChangeRecord,
  assumptions: AuditAssumptions
): ChangeDeltaSummary {
  const absoluteDelta = round2(record.afterValue - record.beforeValue);
  const percentChange =
    record.beforeValue > 0 ? round2((absoluteDelta / record.beforeValue) * 100) : 0;

  const beforeOcc = Math.max(1, record.occupancyAtBaseline);
  const afterOcc = Math.max(1, record.occupancyAtAfter);
  const area = Math.max(1, record.floorAreaSqm);

  const monthlySavedUnits = Math.max(0, round2(record.beforeValue - record.afterValue));
  const annualizedSavedUnits = round2(monthlySavedUnits * 12);

  let estimatedAnnualCostSavedInr = 0;
  let estimatedAnnualCo2SavedKg = 0;

  if (record.resource === 'electricity') {
    estimatedAnnualCostSavedInr = Math.round(annualizedSavedUnits * assumptions.electricityTariffInr);
    estimatedAnnualCo2SavedKg = Math.round(annualizedSavedUnits * assumptions.gridEmissionFactorKgPerKwh);
  } else if (record.resource === 'water') {
    estimatedAnnualCostSavedInr = Math.round(annualizedSavedUnits * assumptions.waterTariffInr);
    estimatedAnnualCo2SavedKg = Math.round(annualizedSavedUnits * 0.34); // pumping/treatment proxy
  } else {
    // waste hauling avoided ~INR 4.5/kg + methane diversion proxy
    estimatedAnnualCostSavedInr = Math.round(annualizedSavedUnits * 4.5);
    estimatedAnnualCo2SavedKg = Math.round(annualizedSavedUnits * 0.58);
  }

  return {
    absoluteDelta,
    percentChange,
    beforePerOccupant: round2(record.beforeValue / beforeOcc),
    afterPerOccupant: round2(record.afterValue / afterOcc),
    beforePerSqm: round2(record.beforeValue / area),
    afterPerSqm: round2(record.afterValue / area),
    monthlySavedUnits,
    annualizedSavedUnits,
    estimatedAnnualCostSavedInr,
    estimatedAnnualCo2SavedKg,
    direction: absoluteDelta < -0.01 ? 'improved' : absoluteDelta > 0.01 ? 'increased' : 'unchanged',
  };
}

export function computeCompostEnergyImpact(
  monthlyCampusWasteKg: number,
  assumptions: AuditAssumptions
): CompostEnergyImpact {
  const safeWaste = Math.max(0, monthlyCampusWasteKg);
  const wetShare = Math.min(100, Math.max(0, assumptions.wetWasteSharePct)) / 100;
  const diversionTarget = Math.min(100, Math.max(0, assumptions.compostDiversionTargetPct)) / 100;
  const biogasShare = Math.min(100, Math.max(0, assumptions.biogasSharePct)) / 100;

  const totalOrganicWasteKg = round2(safeWaste * wetShare);
  const divertedWetWasteKg = round2(totalOrganicWasteKg * diversionTarget);
  const compostFractionKg = divertedWetWasteKg * (1 - biogasShare);
  const biogasFractionKg = divertedWetWasteKg * biogasShare;

  const compostYieldKg = round2(compostFractionKg * 0.28);
  const haulageEnergySavedKwh = round2(divertedWetWasteKg * assumptions.landfillHaulEnergyKwhPerKg);
  const fertilizerEnergySavedKwh = round2(compostFractionKg * assumptions.fertilizerEnergySavedKwhPerKg);
  const irrigationEnergySavedKwh = round2(compostFractionKg * assumptions.irrigationPumpEnergyKwhPerKg);
  const biogasEnergyKwh = round2(biogasFractionKg * assumptions.biogasKwhPerKg);

  const totalEnergyEquivalentKwh = round2(
    haulageEnergySavedKwh + fertilizerEnergySavedKwh + irrigationEnergySavedKwh + biogasEnergyKwh
  );
  const annualEnergyEquivalentKwh = round2(totalEnergyEquivalentKwh * 12);
  const estimatedAnnualSavingInr = Math.round(annualEnergyEquivalentKwh * assumptions.electricityTariffInr);
  const estimatedCo2AvoidedKgPerYear = Math.round(
    annualEnergyEquivalentKwh * assumptions.gridEmissionFactorKgPerKwh
  );

  return {
    totalOrganicWasteKg,
    divertedWetWasteKg,
    compostYieldKg,
    haulageEnergySavedKwh,
    fertilizerEnergySavedKwh,
    irrigationEnergySavedKwh,
    biogasEnergyKwh,
    totalEnergyEquivalentKwh,
    annualEnergyEquivalentKwh,
    estimatedAnnualSavingInr,
    estimatedCo2AvoidedKgPerYear,
  };
}

/**
 * Compares a building's monthly water use (kL) against the official
 * CPHEEO / IS 1172:1993 daily water norm (135 LPCD hostel, 45 LPCD day college).
 */
export function computeWaterLpcdBenchmark(params: {
  monthlyWaterKl: number;
  occupancy: number;
  isHostel: boolean;
  daysInMonth?: number;
}): { actualLpcd: number; normLpcd: number; vsNormPct: number; status: 'within_norm' | 'above_norm' } {
  const days = Math.max(1, params.daysInMonth ?? 30);
  const safeOcc = Math.max(1, params.occupancy);
  const actualLpcd = round2((Math.max(0, params.monthlyWaterKl) * 1000) / (safeOcc * days));
  const normLpcd = params.isHostel
    ? GOV_CALCULATION_CONSTANTS.cpheeoHostelLpcd
    : GOV_CALCULATION_CONSTANTS.cpheeoDayCollegeLpcd;
  const vsNormPct = normLpcd > 0 ? Math.round(((actualLpcd - normLpcd) / normLpcd) * 100) : 0;
  return {
    actualLpcd,
    normLpcd,
    vsNormPct,
    status: actualLpcd > normLpcd ? 'above_norm' : 'within_norm',
  };
}

export function buildStandardizedRecordsCsv(
  buildings: CampusBuilding[],
  logs: AuditLog[]
): string {
  const bMap = new Map(buildings.map((b) => [b.id, b]));
  const header = 'BuildingCode,BuildingName,Month,Resource,Value,Unit,RecordType,Occupancy,FloorAreaSqm,Notes';
  const rows = [...logs]
    .sort((a, b) => a.month.localeCompare(b.month) || a.buildingId.localeCompare(b.buildingId) || a.resource.localeCompare(b.resource))
    .map((l) => {
      const b = bMap.get(l.buildingId);
      const recordType = b?.isConcept
        ? 'Concept estimate'
        : b?.isNearCampusRef
          ? 'Near-campus reference'
          : 'Demo baseline';
      return [
        csvCell(b?.code ?? l.buildingId.toUpperCase()),
        csvCell(b?.name ?? l.buildingId),
        csvCell(l.month),
        csvCell(l.resource),
        String(l.value),
        csvCell(l.unit),
        csvCell(recordType),
        String(b?.occupancy ?? ''),
        String(b?.floorAreaSqm ?? ''),
        csvCell(l.notes ?? ''),
      ].join(',');
    });
  return [header, ...rows].join('\n');
}

function csvCell(val: string): string {
  const escaped = val.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPlainEnglishReportHtml(params: {
  settings: CampusSettings;
  buildings: CampusBuilding[];
  logs: AuditLog[];
  tasks: ConservationTask[];
  changeRecords: BeforeAfterChangeRecord[];
  assumptions: AuditAssumptions;
}): string {
  const { settings, buildings, logs, tasks, changeRecords, assumptions } = params;
  const months = [...new Set(logs.map((l) => l.month))].sort();
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = logs.filter((l) => l.month === latestMonth);

  const totalE = Math.round(latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0));
  const totalW = Math.round(latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0));
  const totalS = Math.round(latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0));
  const compostImpact = computeCompostEnergyImpact(totalS, assumptions);

  const bMap = new Map(buildings.map((b) => [b.id, b]));
  const norm = computeNormalizedBuildingMetrics(buildings, logs, latestMonth, 'occupancy');

  const changeRowsHtml = changeRecords
    .map((c) => {
      const d = computeChangeDelta(c, assumptions);
      const bName = bMap.get(c.buildingId)?.name ?? c.buildingId.toUpperCase();
      return `<tr>
        <td><strong>${escapeHtml(c.title)}</strong><br><span class="muted">${escapeHtml(bName)} · ${escapeHtml(c.resource)}</span></td>
        <td class="num">${c.beforeValue.toLocaleString()} ${escapeHtml(c.unit)}</td>
        <td class="num">${c.afterValue.toLocaleString()} ${escapeHtml(c.unit)}</td>
        <td class="num ${d.direction === 'improved' ? 'good' : ''}">${d.percentChange > 0 ? '+' : ''}${d.percentChange}%</td>
        <td class="num">₹${d.estimatedAnnualCostSavedInr.toLocaleString()}/yr</td>
        <td>${escapeHtml(c.assumptionsNote)}</td>
      </tr>`;
    })
    .join('\n');

  const buildingRowsHtml = norm.rows
    .map(
      (r) => `<tr>
        <td><strong>${escapeHtml(r.code)}</strong> · ${escapeHtml(r.shortName)}</td>
        <td class="num">${r.electricityKwh.toLocaleString()} kWh</td>
        <td class="num">${r.waterKl.toLocaleString()} kL</td>
        <td class="num">${r.wasteKg.toLocaleString()} kg</td>
        <td class="num">${r.electricityIntensity} kWh/person</td>
      </tr>`
    )
    .join('\n');

  const taskRowsHtml = tasks
    .slice(0, 12)
    .map(
      (t) => `<tr>
        <td>${escapeHtml(t.title)}</td>
        <td>${escapeHtml(t.buildingId.toUpperCase())} · ${escapeHtml(t.departmentCode)}</td>
        <td>${escapeHtml(t.ownerName)}</td>
        <td>${escapeHtml(t.estimatedSavings)}</td>
        <td>${escapeHtml(t.status.replace('_', ' '))}</td>
      </tr>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Simple Campus Resource Audit Report — ${escapeHtml(settings.campusName)}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; color: #10201a; background: #f6f8f5; margin: 0; padding: 32px 20px; line-height: 1.55; }
  .sheet { max-width: 920px; margin: 0 auto; background: #fff; border: 1px solid #d9e2dc; border-radius: 12px; padding: 36px; }
  h1 { margin: 0 0 6px; font-size: 26px; }
  h2 { margin: 28px 0 10px; font-size: 18px; border-bottom: 1px solid #d9e2dc; padding-bottom: 6px; }
  p { margin: 8px 0; color: #2d3e37; }
  .sub { color: #52635b; font-size: 13px; margin-bottom: 18px; }
  .notice { background: #fef9e7; border: 1px solid #e6ad3a; border-radius: 8px; padding: 12px 14px; font-size: 13px; margin: 14px 0 22px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 16px 0; }
  .kpi { background: #f6f8f5; border: 1px solid #d9e2dc; border-radius: 8px; padding: 14px; }
  .kpi .label { font-size: 12px; color: #52635b; }
  .kpi .val { font-size: 22px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 13px; }
  th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #edf2ee; vertical-align: top; }
  th { background: #f6f8f5; color: #52635b; font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .good { color: #1b4d3a; font-weight: 700; }
  .muted { color: #52635b; font-size: 12px; }
  .compost { background: #eef6f1; border: 1px solid #b9d7c5; border-radius: 10px; padding: 18px 20px; margin-top: 12px; }
  ul { margin: 8px 0 8px 20px; }
  li { margin-bottom: 6px; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; padding: 0; } }
</style>
</head>
<body>
  <main class="sheet">
    <h1>Simple Campus Resource Audit Report</h1>
    <div class="sub">${escapeHtml(settings.campusName)} · ${escapeHtml(settings.location)} · Latest Period: ${escapeHtml(latestMonth)}</div>

    <div class="notice">
      <strong>Demo Evidence (Illustrative):</strong> This report uses sample campus readings for electricity, water, and waste to demonstrate one campus baseline, corrective actions, and an auditable before-and-after change report. Replace with official utility bills and weighed waste logs for certified filings.
    </div>

    <h2>1. At a Glance (In Simple Words)</h2>
    <p>Instead of keeping separate spreadsheets for power, water, and waste, all monthly campus records are placed into one clean list using standard units (kWh for electricity, kL for water, and kg for waste). That makes waste hotspots easy to spot and lets us check whether fixes actually worked.</p>
    <div class="kpis">
      <div class="kpi"><div class="label">Electricity Used (${escapeHtml(latestMonth)})</div><div class="val">${totalE.toLocaleString()} kWh</div><div class="muted">Est. ₹${Math.round(totalE * assumptions.electricityTariffInr).toLocaleString()}</div></div>
      <div class="kpi"><div class="label">Water Used (${escapeHtml(latestMonth)})</div><div class="val">${totalW.toLocaleString()} kL</div><div class="muted">Est. ₹${Math.round(totalW * assumptions.waterTariffInr).toLocaleString()}</div></div>
      <div class="kpi"><div class="label">Waste Recorded (${escapeHtml(latestMonth)})</div><div class="val">${totalS.toLocaleString()} kg</div><div class="muted">Target ${assumptions.compostDiversionTargetPct}% wet waste composted</div></div>
      <div class="kpi"><div class="label">Energy Saved via Composting</div><div class="val">${Math.round(compostImpact.annualEnergyEquivalentKwh).toLocaleString()} kWh/yr</div><div class="muted">Illustrative equivalent</div></div>
    </div>

    <h2>2. Before-and-After Change Report (Demo Evidence — Illustrative)</h2>
    <p>Each row shows a campus baseline before action, the expected or measured result after action, the percentage change, and the exact assumptions behind the numbers.</p>
    <table>
      <thead><tr><th>Action &amp; Block</th><th class="num">Before</th><th class="num">After</th><th class="num">Change</th><th class="num">Est. Saving</th><th>Assumptions</th></tr></thead>
      <tbody>${changeRowsHtml}</tbody>
    </table>

    <h2>3. How Bio-Compost &amp; Vermi-Compost Help Conserve Energy</h2>
    <div class="compost">
      <p><strong>What they are (in plain English):</strong></p>
      <ul>
        <li><strong>Bio-composting</strong> uses natural microbes and air to turn wet food scraps, leaves, and tea waste into rich soil.</li>
        <li><strong>Vermi-composting</strong> uses earthworms to break down soft kitchen and garden waste even faster into fine, nutrient-rich plant food.</li>
      </ul>
      <p><strong>Why turning waste into compost saves electricity and fuel:</strong></p>
      <ul>
        <li><strong>Less garbage truck fuel:</strong> Wet food stays on campus instead of being carried away by heavy diesel trucks.</li>
        <li><strong>Replaces factory-made fertilizer:</strong> Making chemical fertilizers in factories consumes large amounts of natural gas and electricity. Campus compost feeds lawns and trees for free.</li>
        <li><strong>Water pumps run less often:</strong> Compost acts like a sponge in soil, holding rainwater longer so campus borewell and sprinkler pumps use less electricity.</li>
        <li><strong>Cleaner dry recycling:</strong> Separating wet food keeps paper, cardboard, and plastic clean, so recycling machines need less washing and sorting energy.</li>
        <li><strong>Natural cooling &amp; biogas potential:</strong> Compost-fed shade trees keep buildings cooler (reducing AC use). Part of the wet food stream can also feed a bio-digester to produce cooking gas.</li>
      </ul>
      <p><strong>Illustrative ABBS Energy Estimate (from ${totalS.toLocaleString()} kg/mo total waste):</strong>
      Diverting <strong>${Math.round(compostImpact.divertedWetWasteKg).toLocaleString()} kg/mo</strong> of wet organic waste (${assumptions.compostDiversionTargetPct}% of the estimated ${assumptions.wetWasteSharePct}% wet share) produces about <strong>${Math.round(compostImpact.compostYieldKg).toLocaleString()} kg/mo</strong> of compost and saves roughly <strong>${Math.round(compostImpact.totalEnergyEquivalentKwh).toLocaleString()} kWh-equivalent per month</strong> (~<strong>${Math.round(compostImpact.annualEnergyEquivalentKwh).toLocaleString()} kWh/yr</strong>, est. ₹${compostImpact.estimatedAnnualSavingInr.toLocaleString()}/yr).</p>
    </div>

    <h2>4. Building Summary (Fairly Compared Per Person)</h2>
    <table>
      <thead><tr><th>Building</th><th class="num">Electricity</th><th class="num">Water</th><th class="num">Waste</th><th class="num">Power / Person</th></tr></thead>
      <tbody>${buildingRowsHtml}</tbody>
    </table>

    <h2>5. Assigned Conservation Tasks</h2>
    <table>
      <thead><tr><th>Task</th><th>Block · Dept</th><th>Owner</th><th>Est. Savings</th><th>Status</th></tr></thead>
      <tbody>${taskRowsHtml}</tbody>
    </table>

    <h2>6. Assumptions Used in This Report</h2>
    <ul>
      <li>Electricity tariff: ₹${assumptions.electricityTariffInr} / kWh (indicative blended incl. demand, FPPCA &amp; tax; KERC base energy charge ₹6.55–₹7.10/kWh) · Water tariff: ₹${assumptions.waterTariffInr} / kL</li>
      <li>Grid carbon factor: ${assumptions.gridEmissionFactorKgPerKwh} kg CO₂e / kWh (source: CEA CO₂ Baseline Database Version 21.0, FY 2024–25)</li>
      <li>Water benchmark norms: 135 LPCD hostel / 45 LPCD day college (source: CPHEEO / IS 1172:1993)</li>
      <li>Composting energy equivalents (illustrative site estimates): ${assumptions.landfillHaulEnergyKwhPerKg} kWh/kg haulage avoided, ${assumptions.fertilizerEnergySavedKwhPerKg} kWh/kg fertilizer energy avoided, ${assumptions.irrigationPumpEnergyKwhPerKg} kWh/kg pump energy saved, and ${assumptions.biogasKwhPerKg} kWh/kg biogas option (${assumptions.biogasSharePct}% share).</li>
      <li>Weather note: ${escapeHtml(assumptions.weatherNote)}</li>
      <li>Occupancy note: ${escapeHtml(assumptions.occupancyBasisNote)}</li>
    </ul>

    <h2>7. Official Government Sources &amp; Reference Links</h2>
    <p class="muted">Click any source below to open the official government portal directly.</p>
    <table>
      <thead><tr><th>Agency</th><th>Standard / Database</th><th>Key Benchmark</th><th>Official Website</th></tr></thead>
      <tbody>
        ${GOV_REFERENCE_SOURCES.map(
          (src) => `<tr>
          <td><strong>${escapeHtml(src.shortName)}</strong><br><span class="muted">${escapeHtml(src.ministry)}</span></td>
          <td>${escapeHtml(src.title)}</td>
          <td>${escapeHtml(src.keyBenchmark)}</td>
          <td><a href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer" style="color:#1b4d3a;font-weight:600;">${escapeHtml(src.url.replace('https://', ''))}</a></td>
        </tr>`
        ).join('\n        ')}
      </tbody>
    </table>
  </main>
</body>
</html>`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
