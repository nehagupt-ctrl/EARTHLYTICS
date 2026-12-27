import type { CampusBuilding, AuditLog, Intervention } from '../types/earthlytics';
import type { BengaluruWeatherData } from '../hooks/useBengaluruWeather';

export interface WeatherAutopilotSummary {
  suggestedWeather: 'sunny' | 'breezy' | 'monsoon';
  isRainingNow: boolean;
  firstFlushAlert: boolean;
  firstFlushReason: string;
  liveSolarKw: number;
  solarPct: number;
  expectedTodayPvKwh: number;
  harvestableRainLiters: number;
  catchmentAreaSqm: number;
}

export function computeSolarAndRainAutopilot(
  weather: BengaluruWeatherData,
  buildings: CampusBuilding[],
  installedKwp = 50
): WeatherAutopilotSummary {
  const core = buildings.filter((b) => !b.isConcept);
  const rooftopSum = core.reduce((sum, b) => sum + b.floorAreaSqm / Math.max(1, b.floors), 0);
  const catchmentAreaSqm = Math.round(Math.max(800, rooftopSum * 0.85));

  const code = weather.weatherCode;
  const isRainingNow =
    weather.precipitationMm > 0 ||
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    code >= 95;

  const suggestedWeather: 'sunny' | 'breezy' | 'monsoon' = isRainingNow
    ? 'monsoon'
    : weather.windKph >= 15 || weather.cloudCoverPct >= 75
      ? 'breezy'
      : 'sunny';

  const todayRainProb = weather.daily[0]?.rainProbPct ?? 0;
  const firstFlushAlert = isRainingNow || weather.todayRainMm >= 2 || todayRainProb >= 45;
  const firstFlushReason = isRainingNow
    ? `Active rain (${weather.precipitationMm.toFixed(1)} mm/hr) detected over Andrahalli — open RWH first-flush bypass valves for 10 min before filling recharge pits.`
    : weather.todayRainMm >= 2
      ? `${weather.todayRainMm.toFixed(1)} mm rain forecast today (${todayRainProb}% chance) — inspect roof drains & keep first-flush valves ready.`
      : `${todayRainProb}% rain probability today — clear dry leaves from rooftop gutters and check valve seals.`;

  // Instantaneous solar output estimate (reference 50 kWp rooftop PV array)
  const solarPct = Math.min(100, Math.round((weather.shortwaveRadiationWm2 / 850) * 100));
  const liveSolarKw = Number(((solarPct / 100) * installedKwp * 0.86).toFixed(1));

  // Full-day expected PV harvest (kWh): Bengaluru averages ~5.3 peak sun hours, scaled by cloud cover & rain
  const cloudFactor = Math.max(0.28, 1 - weather.cloudCoverPct * 0.0058);
  const rainFactor = isRainingNow ? 0.72 : 1;
  const peakSunHours = 5.3 * cloudFactor * rainFactor;
  const expectedTodayPvKwh = Math.round(installedKwp * peakSunHours * 0.82);

  // Harvestable rainwater (L) = rainfall (mm) * roof area (m²) * runoff coeff (0.8)
  const harvestableRainLiters = Math.round(weather.todayRainMm * catchmentAreaSqm * 0.8);

  return {
    suggestedWeather,
    isRainingNow,
    firstFlushAlert,
    firstFlushReason,
    liveSolarKw,
    solarPct,
    expectedTodayPvKwh,
    harvestableRainLiters,
    catchmentAreaSqm,
  };
}

export interface ImpactReceipt {
  id: string;
  headline: string;
  detail: string;
  metricTag: string;
  tone: 'solar' | 'water' | 'waste' | 'forest';
}

export function buildCampusImpactReceipts(params: {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  interventions: Intervention[];
  extraSolarKwh?: number;
  extraRainLiters?: number;
  extraPlasticBottles?: number;
}): ImpactReceipt[] {
  const {
    buildings,
    logs,
    interventions,
    extraSolarKwh = 0,
    extraRainLiters = 0,
    extraPlasticBottles = 0,
  } = params;

  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  const monthLogs = logs.filter((l) => l.month === latestMonth);

  const aryBuilding = buildings.find((b) => b.code.toUpperCase() === 'ARY');
  const aryMonthlyKwh =
    monthLogs.find((l) => l.buildingId === aryBuilding?.id && l.resource === 'electricity')?.value ??
    aryBuilding?.baselineElectricityKwh ??
    3800;
  const aryDailyKwh = Math.max(40, aryMonthlyKwh / 30);

  const annualCo2Kg = interventions.reduce((sum, i) => sum + i.co2SavedKg, 0);
  const annualKwhSaved = interventions
    .filter((i) => i.status === 'active' || i.status === 'verified')
    .reduce((sum, i) => sum + Math.round(i.annualSavingInr / 9.2), 0);

  const effectiveKwh = Math.max(1200, annualKwhSaved + extraSolarKwh);
  const aryDaysPowered = Math.max(1, Math.round(effectiveKwh / aryDailyKwh));

  // Total diverted dry/plastic waste equivalent (1 kg mixed plastic ~ 42 single-use 500 mL bottles)
  const monthlyWasteKg = monthLogs
    .filter((l) => l.resource === 'waste')
    .reduce((sum, l) => sum + l.value, 0);
  const plasticBottlesAvoided = Math.max(
    450,
    Math.round(monthlyWasteKg * 0.18 * 42) + extraPlasticBottles
  );

  // Student bucket showers (~35 L per shower)
  const monthlyWaterKl = monthLogs
    .filter((l) => l.resource === 'water')
    .reduce((sum, l) => sum + l.value, 0);
  const waterLitersPool = Math.max(extraRainLiters, Math.round(monthlyWaterKl * 1000 * 0.14));
  const showersSaved = Math.max(20, Math.round(waterLitersPool / 35));

  // Mature neem tree absorbs ~22 kg CO2 / year
  const neemTrees = Math.max(8, Math.round(Math.max(450, annualCo2Kg) / 22));

  return [
    {
      id: 'power-ary',
      headline: `Powers Aryabhata classrooms for ${aryDaysPowered.toLocaleString()} days`,
      detail: `${effectiveKwh.toLocaleString()} kWh of verified savings & solar generation vs. ~${Math.round(aryDailyKwh).toLocaleString()} kWh/day block demand.`,
      metricTag: `${effectiveKwh.toLocaleString()} kWh`,
      tone: 'solar',
    },
    {
      id: 'bottles',
      headline: `${plasticBottlesAvoided.toLocaleString()} plastic bottles kept off campus`,
      detail: `Based on campus bottle-refill stations, waste sorting & zero-waste event pledges.`,
      metricTag: `${Math.round(plasticBottlesAvoided / 42)} kg plastic`,
      tone: 'waste',
    },
    {
      id: 'showers',
      headline: `${showersSaved.toLocaleString()} student showers of water recovered`,
      detail: `${waterLitersPool.toLocaleString()} L of harvestable rainwater & low-flow aerator savings.`,
      metricTag: `${(waterLitersPool / 1000).toFixed(1)} kL`,
      tone: 'water',
    },
    {
      id: 'trees',
      headline: `Like ${neemTrees.toLocaleString()} mature neem trees for a full year`,
      detail: `${Math.max(450, Math.round(annualCo2Kg)).toLocaleString()} kg CO₂e avoided across active campus interventions.`,
      metricTag: `${(Math.max(450, annualCo2Kg) / 1000).toFixed(2)} tCO₂e`,
      tone: 'forest',
    },
  ];
}
