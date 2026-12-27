import type { AuditAssumptions, BescomTariffCategory, CeaGridPresetId } from '../types/earthlytics';

export interface CeaGridPreset {
  id: CeaGridPresetId;
  label: string;
  factorKgPerKwh: number;
  sourceNote: string;
}

export const CEA_GRID_PRESETS: CeaGridPreset[] = [
  {
    id: 'cea_v21_national',
    label: 'CEA India v21.0 (Weighted Grid Avg — 0.727 kg CO₂/kWh)',
    factorKgPerKwh: 0.727,
    sourceNote: 'CEA CO₂ Baseline Database Version 21.0 (FY 2024–25) Weighted Average excl. RES.',
  },
  {
    id: 'cea_v20_baseline',
    label: 'CEA India v20 Combined Margin (0.82 kg CO₂/kWh)',
    factorKgPerKwh: 0.82,
    sourceNote: 'Conservative thermal+grid combined margin benchmark used for project emission savings.',
  },
  {
    id: 'bescom_green_oa',
    label: 'BESCOM Green Tariff / 75% Renewable Open Access (0.18 kg CO₂/kWh)',
    factorKgPerKwh: 0.18,
    sourceNote: 'Illustrative blended factor when 75% of campus kWh comes from solar/wind open access.',
  },
  {
    id: 'custom',
    label: 'Custom Institution Factor',
    factorKgPerKwh: 0.727,
    sourceNote: 'Manual emission factor override entered by the ABBS audit coordinator.',
  },
];

export interface BescomTariffMeta {
  id: BescomTariffCategory;
  name: string;
  description: string;
  baseEnergyInrPerKwh: number;
  demandChargeInrPerKvaOrKw: number;
  fppcaInrPerKwh: number;
  electricityDutyPct: number;
}

export const BESCOM_TARIFF_CATALOG: Record<BescomTariffCategory, BescomTariffMeta> = {
  ht2b_institutional: {
    id: 'ht2b_institutional',
    name: 'BESCOM HT-2(b) Private Educational Institution',
    description: '11 kV institutional campus connection with kVA demand charges, ToD peak/off-peak & PF rebates.',
    baseEnergyInrPerKwh: 6.9,
    demandChargeInrPerKvaOrKw: 260,
    fppcaInrPerKwh: 0.45,
    electricityDutyPct: 9,
  },
  lt3a_commercial: {
    id: 'lt3a_commercial',
    name: 'BESCOM LT-3(a) Commercial Slab Tariff',
    description: 'Low-tension block meter with tiered slabs (₹7.15 up to 50 kWh, ₹8.15 above) + fixed kW demand.',
    baseEnergyInrPerKwh: 8.15,
    demandChargeInrPerKvaOrKw: 210,
    fppcaInrPerKwh: 0.45,
    electricityDutyPct: 9,
  },
  custom_flat: {
    id: 'custom_flat',
    name: 'Custom Flat Blended Tariff',
    description: 'Single blended ₹/kWh rate entered manually by the facility office.',
    baseEnergyInrPerKwh: 8.5,
    demandChargeInrPerKvaOrKw: 0,
    fppcaInrPerKwh: 0,
    electricityDutyPct: 0,
  },
};

export interface BescomMonthlyBillBreakdown {
  category: BescomTariffCategory;
  monthlyKwh: number;
  energyChargeInr: number;
  demandChargeInr: number;
  todAdjustmentInr: number;
  powerFactorAdjustmentInr: number;
  fppcaAndDutyInr: number;
  totalBillInr: number;
  effectiveRateInrPerKwh: number;
  pfStatus: 'incentive' | 'neutral' | 'penalty';
}

/**
 * Models a monthly BESCOM institutional or commercial electricity bill including:
 * - Energy charge (HT flat or LT-3(a) tiered slab)
 * - Fixed/Contract Demand charge (kVA / kW)
 * - KERC Time-of-Day (ToD) +20% evening peak (18:00–22:00) surcharge & -15% off-peak (22:00–06:00) rebate
 * - Power Factor penalty (if PF < 0.90) or rebate (if PF >= 0.96)
 * - FPPCA fuel adjustment & 9% Karnataka electricity duty
 */
export function computeBescomMonthlyBill(params: {
  monthlyKwh: number;
  assumptions: Pick<
    AuditAssumptions,
    | 'electricityTariffInr'
    | 'tariffCategory'
    | 'contractDemandKva'
    | 'powerFactor'
    | 'peakSharePct'
    | 'offPeakSharePct'
  >;
}): BescomMonthlyBillBreakdown {
  const kwh = Math.max(0, params.monthlyKwh);
  const category: BescomTariffCategory = params.assumptions.tariffCategory ?? 'ht2b_institutional';

  if (category === 'custom_flat') {
    const rate = Math.max(0, params.assumptions.electricityTariffInr || 8.5);
    const total = Math.round(kwh * rate);
    return {
      category,
      monthlyKwh: Math.round(kwh),
      energyChargeInr: total,
      demandChargeInr: 0,
      todAdjustmentInr: 0,
      powerFactorAdjustmentInr: 0,
      fppcaAndDutyInr: 0,
      totalBillInr: total,
      effectiveRateInrPerKwh: round2(rate),
      pfStatus: 'neutral',
    };
  }

  const meta = BESCOM_TARIFF_CATALOG[category];
  const demandUnits = Math.max(10, params.assumptions.contractDemandKva ?? (category === 'ht2b_institutional' ? 420 : 120));
  const pf = clamp(params.assumptions.powerFactor ?? 0.96, 0.7, 1.0);
  const peakShare = clamp(params.assumptions.peakSharePct ?? 24, 0, 80) / 100;
  const offPeakShare = clamp(params.assumptions.offPeakSharePct ?? 16, 0, 100 - peakShare * 100) / 100;

  let energyChargeInr = 0;
  if (category === 'lt3a_commercial') {
    const slab1 = Math.min(kwh, 50);
    const slab2 = Math.max(0, kwh - 50);
    energyChargeInr = slab1 * 7.15 + slab2 * meta.baseEnergyInrPerKwh;
  } else {
    energyChargeInr = kwh * meta.baseEnergyInrPerKwh;
  }

  const demandChargeInr = demandUnits * meta.demandChargeInrPerKvaOrKw;

  // KERC ToD: +20% on evening peak consumption, -15% on off-peak night load
  const todAdjustmentInr =
    category === 'ht2b_institutional'
      ? kwh * meta.baseEnergyInrPerKwh * (peakShare * 0.2 - offPeakShare * 0.15)
      : 0;

  // PF Penalty / Rebate: below 0.90 incurs 2% surcharge per 0.01 lag (capped); >= 0.96 earns 1% incentive
  let powerFactorAdjustmentInr = 0;
  let pfStatus: BescomMonthlyBillBreakdown['pfStatus'] = 'neutral';
  if (pf < 0.9) {
    const lagSteps = Math.round((0.9 - pf) * 100);
    powerFactorAdjustmentInr = energyChargeInr * Math.min(0.25, lagSteps * 0.02);
    pfStatus = 'penalty';
  } else if (pf >= 0.96) {
    powerFactorAdjustmentInr = -energyChargeInr * 0.015;
    pfStatus = 'incentive';
  }

  const fppca = kwh * meta.fppcaInrPerKwh;
  const duty = Math.max(0, energyChargeInr + todAdjustmentInr) * (meta.electricityDutyPct / 100);
  const fppcaAndDutyInr = fppca + duty;

  const totalBillInr = Math.max(
    0,
    Math.round(energyChargeInr + demandChargeInr + todAdjustmentInr + powerFactorAdjustmentInr + fppcaAndDutyInr)
  );
  const effectiveRateInrPerKwh = kwh > 0 ? round2(totalBillInr / kwh) : round2(meta.baseEnergyInrPerKwh);

  return {
    category,
    monthlyKwh: Math.round(kwh),
    energyChargeInr: Math.round(energyChargeInr),
    demandChargeInr: Math.round(demandChargeInr),
    todAdjustmentInr: Math.round(todAdjustmentInr),
    powerFactorAdjustmentInr: Math.round(powerFactorAdjustmentInr),
    fppcaAndDutyInr: Math.round(fppcaAndDutyInr),
    totalBillInr,
    effectiveRateInrPerKwh,
    pfStatus,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
