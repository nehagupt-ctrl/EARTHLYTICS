export interface GovReferenceSource {
  id: 'cea' | 'bee' | 'cpheeo' | 'cpcb' | 'sbm' | 'kerc';
  shortName: string;
  agency: string;
  ministry: string;
  title: string;
  keyBenchmark: string;
  usedFor: string;
  url: string;
}

export const GOV_REFERENCE_SOURCES: GovReferenceSource[] = [
  {
    id: 'cea',
    shortName: 'CEA',
    agency: 'Central Electricity Authority',
    ministry: 'Ministry of Power, Govt. of India',
    title: 'CO₂ Baseline Database for the Indian Power Sector (Version 21.0, FY 2024–25)',
    keyBenchmark: '0.710 kg CO₂ / kWh (weighted avg.)',
    usedFor: 'Grid carbon emissions for electricity bills and conservation savings',
    url: 'https://cea.nic.in/cdm-co2-baseline-database',
  },
  {
    id: 'bee',
    shortName: 'BEE',
    agency: 'Bureau of Energy Efficiency',
    ministry: 'Ministry of Power, Govt. of India',
    title: 'ECBC / ECSBC & Star Rating Program for Buildings',
    keyBenchmark: 'EPI normalized in kWh / m² / year',
    usedFor: 'Floor-area energy intensity benchmarking across campus blocks',
    url: 'https://www.beeindia.gov.in',
  },
  {
    id: 'cpheeo',
    shortName: 'CPHEEO / MoHUA',
    agency: 'Central Public Health & Environmental Engg. Organisation',
    ministry: 'Ministry of Housing & Urban Affairs, Govt. of India',
    title: 'Water Supply & Treatment Manual (aligned with IS 1172:1993)',
    keyBenchmark: '135 LPCD hostel · 45 LPCD day college',
    usedFor: 'Per-person daily water benchmarks & pumping intensity checks',
    url: 'https://mohua.gov.in',
  },
  {
    id: 'cpcb',
    shortName: 'CPCB SWMP',
    agency: 'Central Pollution Control Board',
    ministry: 'Ministry of Environment, Forest & Climate Change',
    title: 'Solid Waste Management Rules, 2026 & Centralized SWM Portal',
    keyBenchmark: '4-stream sorting · BWG ≥ 100 kg/day',
    usedFor: 'Bulk Waste Generator rules (wet, dry, sanitary, special care waste)',
    url: 'https://swmp.cpcb.gov.in',
  },
  {
    id: 'sbm',
    shortName: 'SBM-Urban',
    agency: 'Swachh Bharat Mission (Urban)',
    ministry: 'Ministry of Housing & Urban Affairs, Govt. of India',
    title: 'Decentralized On-Site Composting & Vermi-Composting Guidance',
    keyBenchmark: '50–60% biodegradable wet waste share',
    usedFor: 'Aerobic bio-composting & vermi-composting guidance for campuses',
    url: 'https://sbmurban.org',
  },
  {
    id: 'kerc',
    shortName: 'KERC',
    agency: 'Karnataka Electricity Regulatory Commission',
    ministry: 'Government of Karnataka (BESCOM Tariff Orders)',
    title: 'Tariff Schedules — Commercial (LT-3a / HT-2b) & Educational (LT-2a)',
    keyBenchmark: '₹6.55–₹7.10/kWh base energy charge',
    usedFor: 'Electricity bill reference (defaults blend demand, FPPCA & 9% tax)',
    url: 'https://kerc.karnataka.gov.in',
  },
];

export const GOV_REFERENCE_MAP: Record<GovReferenceSource['id'], GovReferenceSource> =
  GOV_REFERENCE_SOURCES.reduce(
    (acc, src) => {
      acc[src.id] = src;
      return acc;
    },
    {} as Record<GovReferenceSource['id'], GovReferenceSource>
  );

export const GOV_CALCULATION_CONSTANTS = {
  /** CEA CO2 Baseline Database v21.0 (FY 2024-25), weighted average including renewables */
  ceaGridEmissionFactorKgPerKwh: 0.71,
  /** CPHEEO / IS 1172:1993 day educational institution norm (litres per person per day) */
  cpheeoDayCollegeLpcd: 45,
  /** CPHEEO / IS 1172:1993 residential hostel norm (litres per resident per day) */
  cpheeoHostelLpcd: 135,
  /** KERC Karnataka base energy charge references (INR/kWh, excluding demand/FPPCA/tax) */
  kercLt2aEduEnergyInr: 6.55,
  kercHt2bCommercialEnergyInr: 6.9,
  kercLt3aCommercialEnergyInr: 7.1,
  /** Indicative campus effective blended tariff including demand charges, FPPCA & 9% tax */
  effectiveBlendedTariffInr: 8.5,
  /** CPCB SWM Rules Bulk Waste Generator thresholds */
  cpcbBwgWasteKgPerDay: 100,
  cpcbBwgAreaSqm: 20000,
  cpcbBwgWaterLitersPerDay: 40000,
} as const;
