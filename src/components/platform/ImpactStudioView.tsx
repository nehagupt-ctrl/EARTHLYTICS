import { useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeftRight,
  BookmarkPlus,
  Building2,
  ClipboardCheck,
  Download,
  Droplets,
  ExternalLink,
  Leaf,
  Maximize2,
  Minimize2,
  Recycle,
  RotateCcw,
  SunMedium,
  SlidersHorizontal,
  TrendingDown,
  Zap,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../../data/assets';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type { ResourceType } from '../../types/earthlytics';

interface SimulationLevers {
  solarPct: number;       // 0..65% rooftop solar offset
  efficiencyPct: number;  // 0..35% LED, AC 24C & HVAC retrofit
  rainwaterPct: number;   // 0..50% rainwater & aerator water reduction
  compostPct: number;     // 0..75% wet-waste composting & segregation
  smartMeterPct: number;  // 0..20% anomaly response & smart scheduling
}

type ScenarioId = 'baseline' | 'quick_wins' | 'balanced' | 'full_transform' | 'custom';
type ViewMode = 'split' | 'after' | 'before';
type DemandMode = 'normal' | 'exam' | 'summer';

const SCENARIO_PRESETS: Array<{
  id: Exclude<ScenarioId, 'custom'>;
  label: string;
  description: string;
  levers: SimulationLevers;
}> = [
  {
    id: 'baseline',
    label: 'Baseline',
    description: 'Current campus operations with no new upgrades applied.',
    levers: { solarPct: 0, efficiencyPct: 0, rainwaterPct: 0, compostPct: 0, smartMeterPct: 0 },
  },
  {
    id: 'quick_wins',
    label: 'Quick Wins',
    description: 'Low-cost AC 24°C policy, LED switches, aerators, and waste sorting.',
    levers: { solarPct: 10, efficiencyPct: 14, rainwaterPct: 18, compostPct: 35, smartMeterPct: 8 },
  },
  {
    id: 'balanced',
    label: 'Balanced Plan',
    description: 'Phased rooftop solar, retrofits, rainwater recharge, and composting.',
    levers: { solarPct: 32, efficiencyPct: 22, rainwaterPct: 32, compostPct: 55, smartMeterPct: 12 },
  },
  {
    id: 'full_transform',
    label: 'Full Transformation',
    description: 'Maximum realistic campus-wide sustainability deployment.',
    levers: { solarPct: 55, efficiencyPct: 32, rainwaterPct: 45, compostPct: 72, smartMeterPct: 18 },
  },
];

const DEMAND_OPTIONS: Array<{ id: DemandMode; label: string; multiplier: number; note: string }> = [
  { id: 'normal', label: 'Regular Term (1.0×)', multiplier: 1.0, note: 'Standard academic occupancy' },
  { id: 'exam', label: 'Exam Month (1.1×)', multiplier: 1.1, note: 'Extended library & lab hours' },
  { id: 'summer', label: 'Summer Peak (1.25×)', multiplier: 1.25, note: 'Higher cooling & water demand' },
];

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SEASONAL_CURVE = [0.92, 0.96, 1.08, 1.18, 1.22, 0.94, 0.90, 0.95, 1.02, 1.04, 0.97, 0.92];

const PANORAMA_PINS: Array<{
  buildingId: string;
  label: string;
  x: number;
  y: number;
}> = [
  { buildingId: 'caf', label: 'Cafeteria', x: 13, y: 60 },
  { buildingId: 'adm', label: 'Admin Wing', x: 35, y: 46 },
  { buildingId: 'lib', label: 'Library', x: 61, y: 43 },
  { buildingId: 'ary', label: 'Aryabhata', x: 84, y: 38 },
  { buildingId: 'rat', label: 'Green Zone', x: 25, y: 78 },
  { buildingId: 'wtk', label: 'Water Plant', x: 77, y: 77 },
];

export function ImpactStudioView() {
  const {
    buildings,
    logs,
    anomalies,
    settings,
    auditAssumptions,
    addIntervention,
    addChangeRecord,
    setSelectedBuildingId,
    navigateToModule,
    showToast,
  } = useEarthlytics();

  const [levers, setLevers] = useState<SimulationLevers>(SCENARIO_PRESETS[2].levers);
  const [activePreset, setActivePreset] = useState<ScenarioId>('balanced');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [demandMode, setDemandMode] = useState<DemandMode>('normal');
  const [splitPct, setSplitPct] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>('ary');
  const [panoramaFailed, setPanoramaFailed] = useState(false);
  const [focusMetric, setFocusMetric] = useState<'cost' | 'co2' | 'kwh'>('cost');

  const stageRef = useRef<HTMLDivElement | null>(null);

  const demandInfo = DEMAND_OPTIONS.find((d) => d.id === demandMode) || DEMAND_OPTIONS[0];
  const latestMonth = useMemo(() => {
    const months = [...new Set(logs.map((l) => l.month))].sort();
    return months[months.length - 1] || '2026-12';
  }, [logs]);

  const activeBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  // Real latest-month baseline aggregated per building (falls back to building baseline if missing)
  const buildingBaselines = useMemo(() => {
    const monthLogs = logs.filter((l) => l.month === latestMonth);
    const openAnomalySet = new Set(anomalies.filter((a) => a.status !== 'resolved').map((a) => a.buildingId));
    return activeBuildings.map((b) => {
      const eLog = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity');
      const wLog = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'water');
      const sLog = monthLogs.find((l) => l.buildingId === b.id && l.resource === 'waste');
      const baseE = (eLog?.value ?? b.baselineElectricityKwh) * demandInfo.multiplier;
      const baseW = (wLog?.value ?? b.baselineWaterKl) * demandInfo.multiplier;
      const baseS = (sLog?.value ?? b.baselineWasteKg) * demandInfo.multiplier;
      return {
        building: b,
        hasAnomaly: openAnomalySet.has(b.id),
        baseE,
        baseW,
        baseS,
      };
    });
  }, [activeBuildings, anomalies, demandInfo.multiplier, latestMonth, logs]);

  // Full simulation engine using live ABBS tariffs, emission factors, and compost assumptions
  const simulation = useMemo(() => {
    const totalBaseEMonth = buildingBaselines.reduce((s, r) => s + r.baseE, 0);
    const totalBaseWMonth = buildingBaselines.reduce((s, r) => s + r.baseW, 0);
    const totalBaseSMonth = buildingBaselines.reduce((s, r) => s + r.baseS, 0);

    const annualBaseE = totalBaseEMonth * 12;
    const annualBaseW = totalBaseWMonth * 12;
    const annualBaseS = totalBaseSMonth * 12;

    // Combined multiplicative electricity reduction so levers never double-count past 100%
    const afterEffFactor = 1 - levers.efficiencyPct / 100;
    const afterSmartFactor = 1 - (levers.smartMeterPct * 0.8) / 100;
    const demandAfterEff = annualBaseE * afterEffFactor * afterSmartFactor;
    const solarOffsetKwh = demandAfterEff * (levers.solarPct / 100);
    const annualAfterE = Math.max(0, demandAfterEff - solarOffsetKwh);

    const efficiencySavedKwh = annualBaseE * (levers.efficiencyPct / 100);
    const smartSavedKwh = annualBaseE * afterEffFactor * ((levers.smartMeterPct * 0.8) / 100);

    // Water reduction: rainwater + aerators + smart leak detection
    const waterCutFactor = Math.min(0.68, (levers.rainwaterPct / 100) + (levers.smartMeterPct * 0.45) / 100);
    const annualWaterSaved = annualBaseW * waterCutFactor;
    const annualAfterW = Math.max(0, annualBaseW - annualWaterSaved);

    // Waste diversion: wet-waste composting share + sorting
    const wetShare = (auditAssumptions.wetWasteSharePct || 62) / 100;
    const organicWasteAnnual = annualBaseS * wetShare;
    const annualWasteDiverted = organicWasteAnnual * (levers.compostPct / 100);
    const annualAfterLandfill = Math.max(0, annualBaseS - annualWasteDiverted);

    // Indirect energy equivalent saved via composting (matches auditWorkflow assumptions)
    const compostEnergyEqKwh =
      annualWasteDiverted *
      ((auditAssumptions.landfillHaulEnergyKwhPerKg || 0.08) +
        (auditAssumptions.fertilizerEnergySavedKwhPerKg || 0.14) +
        (auditAssumptions.irrigationPumpEnergyKwhPerKg || 0.05));

    const totalSavedE = annualBaseE - annualAfterE;
    const elecCostSaving = totalSavedE * settings.electricityTariffInr;
    const waterCostSaving = annualWaterSaved * settings.waterTariffInr;
    const wasteCostSaving = annualWasteDiverted * 3.8 + compostEnergyEqKwh * settings.electricityTariffInr;
    const totalAnnualSavingInr = elecCostSaving + waterCostSaving + wasteCostSaving;

    const baselineAnnualCostInr =
      annualBaseE * settings.electricityTariffInr +
      annualBaseW * settings.waterTariffInr +
      annualBaseS * 3.8;
    const afterAnnualCostInr = Math.max(0, baselineAnnualCostInr - totalAnnualSavingInr);

    const co2FromElecKg = totalSavedE * settings.gridEmissionFactorKgPerKwh;
    const co2FromWasteKg = annualWasteDiverted * 0.58; // avoided methane equivalent
    const co2FromCompostEqKg = compostEnergyEqKwh * settings.gridEmissionFactorKgPerKwh;
    const totalCo2SavedKg = co2FromElecKg + co2FromWasteKg + co2FromCompostEqKg;
    const totalCo2SavedTonnes = totalCo2SavedKg / 1000;
    const equivalentTrees = Math.round(totalCo2SavedKg / 21);

    // Realistic institutional capex estimate (INR) for payback period
    const estimatedCapexInr =
      levers.solarPct * 34000 +
      levers.efficiencyPct * 16500 +
      levers.rainwaterPct * 12000 +
      levers.compostPct * 6800 +
      levers.smartMeterPct * 9500;
    const paybackYears = totalAnnualSavingInr > 0 ? estimatedCapexInr / totalAnnualSavingInr : 0;

    // Composite impact progress (0..100%) used to drive visual transformation intensity on panorama
    const transformIntensity = Math.min(
      1,
      (levers.solarPct / 55) * 0.30 +
        (levers.efficiencyPct / 32) * 0.22 +
        (levers.rainwaterPct / 45) * 0.20 +
        (levers.compostPct / 72) * 0.16 +
        (levers.smartMeterPct / 18) * 0.12
    );

    // 12-month projection chart data
    const monthlySeries = MONTH_LABELS.map((month, idx) => {
      const s = SEASONAL_CURVE[idx];
      const baseCostLakhs = ((baselineAnnualCostInr / 12) * s) / 100000;
      const afterCostLakhs = ((afterAnnualCostInr / 12) * s) / 100000;
      const baseCo2T = ((annualBaseE * settings.gridEmissionFactorKgPerKwh + annualBaseS * 0.58) / 12 / 1000) * s;
      const afterCo2T = Math.max(0, baseCo2T - (totalCo2SavedTonnes / 12) * s);
      const baseKwh = (annualBaseE / 12) * s;
      const afterKwh = (annualAfterE / 12) * s;
      return {
        month,
        baselineCost: Number(baseCostLakhs.toFixed(2)),
        afterCost: Number(afterCostLakhs.toFixed(2)),
        baselineCo2: Number(baseCo2T.toFixed(1)),
        afterCo2: Number(afterCo2T.toFixed(1)),
        baselineKwh: Math.round(baseKwh),
        afterKwh: Math.round(afterKwh),
      };
    });

    // Lever contribution breakdown bar chart
    const leverBreakdown = [
      {
        name: 'Solar Offset',
        inr: Math.round(solarOffsetKwh * settings.electricityTariffInr),
        co2T: Number(((solarOffsetKwh * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(1)),
        color: '#d99b26',
      },
      {
        name: 'LED & HVAC',
        inr: Math.round(efficiencySavedKwh * settings.electricityTariffInr),
        co2T: Number(((efficiencySavedKwh * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(1)),
        color: '#1b4d3a',
      },
      {
        name: 'Rainwater',
        inr: Math.round(waterCostSaving),
        co2T: 0.4 * (levers.rainwaterPct / 45),
        color: '#145b68',
      },
      {
        name: 'Composting',
        inr: Math.round(wasteCostSaving),
        co2T: Number(((co2FromWasteKg + co2FromCompostEqKg) / 1000).toFixed(1)),
        color: '#2e7d52',
      },
      {
        name: 'Smart Meters',
        inr: Math.round(smartSavedKwh * settings.electricityTariffInr),
        co2T: Number(((smartSavedKwh * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(1)),
        color: '#475569',
      },
    ];

    // Building-level annual impact table
    const buildingRows = buildingBaselines.map((row) => {
      const bAnnualE = row.baseE * 12;
      const bAnnualW = row.baseW * 12;
      const bAnnualS = row.baseS * 12;
      const anomalyBoost = row.hasAnomaly ? 1.15 : 1.0;
      const bSavedE = Math.min(bAnnualE, (bAnnualE * (1 - afterEffFactor * afterSmartFactor) + bAnnualE * afterEffFactor * afterSmartFactor * (levers.solarPct / 100)) * (row.hasAnomaly ? 1.05 : 1));
      const bSavedW = Math.min(bAnnualW, bAnnualW * waterCutFactor * anomalyBoost);
      const bDivertedS = Math.min(bAnnualS, bAnnualS * wetShare * (levers.compostPct / 100));
      const bSavingInr =
        bSavedE * settings.electricityTariffInr +
        bSavedW * settings.waterTariffInr +
        bDivertedS * 3.8;
      const reductionPct =
        bAnnualE > 0 ? Math.round(((bSavedE / bAnnualE) * 0.65 + (bSavedW / Math.max(1, bAnnualW)) * 0.2 + (bDivertedS / Math.max(1, bAnnualS)) * 0.15) * 100) : 0;
      return {
        id: row.building.id,
        code: row.building.code,
        name: row.building.name,
        hasAnomaly: row.hasAnomaly,
        baseE: Math.round(bAnnualE),
        afterE: Math.round(Math.max(0, bAnnualE - bSavedE)),
        baseW: Math.round(bAnnualW),
        afterW: Math.round(Math.max(0, bAnnualW - bSavedW)),
        baseS: Math.round(bAnnualS),
        afterS: Math.round(Math.max(0, bAnnualS - bDivertedS)),
        savingInr: Math.round(bSavingInr),
        reductionPct: Math.min(82, reductionPct),
      };
    });

    const overallReductionPct =
      baselineAnnualCostInr > 0 ? Math.round((totalAnnualSavingInr / baselineAnnualCostInr) * 100) : 0;

    return {
      annualBaseE,
      annualAfterE,
      totalSavedE,
      annualBaseW,
      annualAfterW,
      annualWaterSaved,
      annualBaseS,
      annualAfterLandfill,
      annualWasteDiverted,
      compostEnergyEqKwh,
      baselineAnnualCostInr,
      afterAnnualCostInr,
      totalAnnualSavingInr,
      totalCo2SavedTonnes,
      equivalentTrees,
      estimatedCapexInr,
      paybackYears,
      transformIntensity,
      overallReductionPct,
      monthlySeries,
      leverBreakdown,
      buildingRows,
    };
  }, [auditAssumptions, buildingBaselines, levers, settings]);

  const updateLever = (key: keyof SimulationLevers, val: number) => {
    setLevers((prev) => ({ ...prev, [key]: val }));
    setActivePreset('custom');
  };

  const applyPreset = (presetId: Exclude<ScenarioId, 'custom'>) => {
    const found = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setLevers(found.levers);
    setActivePreset(presetId);
    if (presetId === 'baseline') setViewMode('split');
  };

  const updateSplitFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.max(4, Math.min(96, pct)));
  };

  const handleSaveIntervention = async () => {
    const targetBuilding = simulation.buildingRows.find((b) => b.id === selectedPinId) || simulation.buildingRows[0];
    const presetName =
      activePreset === 'custom'
        ? 'Custom Impact Studio Plan'
        : SCENARIO_PRESETS.find((p) => p.id === activePreset)?.label || 'Impact Studio Scenario';
    await addIntervention({
      title: `${presetName} (Solar ${levers.solarPct}%, Retrofit ${levers.efficiencyPct}%)`,
      buildingId: targetBuilding?.id || 'ary',
      category: levers.solarPct >= levers.rainwaterPct ? 'energy' : 'water',
      status: 'proposed',
      beforeMetric: `${Math.round(simulation.annualBaseE / 12).toLocaleString()} kWh/mo campus baseline`,
      afterMetric: `${Math.round(simulation.annualAfterE / 12).toLocaleString()} kWh/mo projected (-${simulation.overallReductionPct}% cost)`,
      annualSavingInr: Math.round(simulation.totalAnnualSavingInr),
      co2SavedKg: Math.round(simulation.totalCo2SavedTonnes * 1000),
      verificationStatus: 'pending_review',
    });
  };

  const handleSaveChangeRecord = () => {
    const targetRow = simulation.buildingRows.find((b) => b.id === selectedPinId) || simulation.buildingRows[0];
    const targetBuilding = buildings.find((b) => b.id === targetRow?.id);
    if (!targetRow || !targetBuilding) return;
    const resource: ResourceType = 'electricity';
    addChangeRecord({
      title: `Studio Scenario: ${targetBuilding.name} Electricity Projection`,
      buildingId: targetBuilding.id,
      resource,
      baselinePeriod: `${latestMonth} (×12 annualized)`,
      afterPeriod: `Simulated (${activePreset.replace('_', ' ')})`,
      beforeValue: targetRow.baseE,
      afterValue: targetRow.afterE,
      unit: 'kWh',
      occupancyAtBaseline: targetBuilding.occupancy,
      occupancyAtAfter: targetBuilding.occupancy,
      floorAreaSqm: targetBuilding.floorAreaSqm,
      actionSummary: `Solar ${levers.solarPct}%, LED/HVAC ${levers.efficiencyPct}%, Rainwater ${levers.rainwaterPct}%, Compost ${levers.compostPct}%, Smart meters ${levers.smartMeterPct}%.`,
      ownerName: 'Impact Studio Planner',
      departmentCode: 'ENV',
      status: 'planned',
      assumptionsNote: `Tariff ₹${settings.electricityTariffInr}/kWh · Grid factor ${settings.gridEmissionFactorKgPerKwh} kg CO₂/kWh · Demand ${demandInfo.label}`,
      isDemoEvidence: false,
    });
  };

  const handleDownloadSnapshot = () => {
    const lines = [
      'Earthlytics Impact Studio — Scenario Summary',
      `Campus: ${settings.campusName}`,
      `Baseline period: ${latestMonth} (${demandInfo.label})`,
      `Scenario: ${activePreset === 'custom' ? 'Custom' : activePreset.replace('_', ' ')}`,
      '',
      'Levers Applied:',
      `- Rooftop Solar Offset: ${levers.solarPct}%`,
      `- LED, AC 24°C & HVAC Retrofit: ${levers.efficiencyPct}%`,
      `- Rainwater Harvesting & Aerators: ${levers.rainwaterPct}%`,
      `- On-Site Composting & Sorting: ${levers.compostPct}%`,
      `- Smart Metering & Anomaly Response: ${levers.smartMeterPct}%`,
      '',
      'Annualized Projected Outcomes:',
      `- Estimated Annual Cost Savings: INR ${Math.round(simulation.totalAnnualSavingInr).toLocaleString()} (${simulation.overallReductionPct}% lower)`,
      `- Electricity Saved: ${Math.round(simulation.totalSavedE).toLocaleString()} kWh/year`,
      `- Water Conserved: ${Math.round(simulation.annualWaterSaved).toLocaleString()} kL/year`,
      `- Waste Diverted from Landfill: ${Math.round(simulation.annualWasteDiverted).toLocaleString()} kg/year`,
      `- CO2 Avoided: ${simulation.totalCo2SavedTonnes.toFixed(1)} tonnes/year (~${simulation.equivalentTrees} mature trees)`,
      `- Estimated Payback: ${simulation.paybackYears.toFixed(1)} years`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-impact-scenario-${latestMonth}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded scenario summary');
  };

  const selectedBuildingRow = simulation.buildingRows.find((b) => b.id === selectedPinId) || null;
  const ti = simulation.transformIntensity;

  // Dynamic visual CSS filters separating strained Baseline vs lush After scene
  const afterFilter = `saturate(${(0.75 + ti * 0.55).toFixed(2)}) brightness(${(0.90 + ti * 0.22).toFixed(2)}) contrast(${(0.96 + ti * 0.12).toFixed(2)})`;
  const baselineFilter = 'saturate(0.46) sepia(0.32) brightness(0.76) contrast(0.94)';

  const sliderConfigs: Array<{
    key: keyof SimulationLevers;
    label: string;
    max: number;
    icon: typeof Zap;
    accent: string;
    detail: string;
  }> = [
    {
      key: 'solarPct',
      label: 'Rooftop Solar Offset',
      max: 65,
      icon: SunMedium,
      accent: 'accent-[#d99b26]',
      detail: 'Academic, Library & Admin rooftops',
    },
    {
      key: 'efficiencyPct',
      label: 'LED, AC 24°C & HVAC',
      max: 35,
      icon: Zap,
      accent: 'accent-[#1b4d3a]',
      detail: 'Lighting retrofits & cooling setpoints',
    },
    {
      key: 'rainwaterPct',
      label: 'Rainwater & Aerators',
      max: 50,
      icon: Droplets,
      accent: 'accent-[#145b68]',
      detail: 'Recharge pits & low-flow restroom taps',
    },
    {
      key: 'compostPct',
      label: 'Composting & Waste Sort',
      max: 75,
      icon: Recycle,
      accent: 'accent-[#2e7d52]',
      detail: 'Cafeteria & garden wet-waste diversion',
    },
    {
      key: 'smartMeterPct',
      label: 'Smart Metering & Alerts',
      max: 20,
      icon: SlidersHorizontal,
      accent: 'accent-[#475569]',
      detail: 'Faster spike & leak response',
    },
  ];

  const effectiveClipPct = viewMode === 'before' ? 100 : viewMode === 'after' ? 0 : splitPct;

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[#0b1813] text-[#f3efe0] p-4 sm:p-6'
          : 'space-y-6'
      }
    >
      {/* Top Studio Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`text-xs font-medium ${isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}`}>
            Before and After Studio · Interactive Simulator · {latestMonth} data
          </p>
          <h1
            className={`text-2xl font-bold tracking-tight mt-0.5 ${
              isFullscreen ? 'text-[#f7f4e8]' : 'text-[#10201a]'
            }`}
          >
            Campus Impact Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSnapshot}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isFullscreen
                ? 'border-white/20 text-[#f3efe0] hover:bg-white/10'
                : 'bg-white border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a]'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Export Summary
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
          </button>
        </div>
      </div>

      {/* Scenario Presets + View Controls Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border ${
          isFullscreen ? 'bg-[#12261e] border-white/15' : 'bg-white border-[#d9e2dc]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {SCENARIO_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1b4d3a] text-[#facc15]'
                    : isFullscreen
                      ? 'text-[#d9e2dc] hover:bg-white/10'
                      : 'text-[#52635b] hover:bg-[#f0f5f2] hover:text-[#10201a]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          {activePreset === 'custom' && (
            <button
              type="button"
              onClick={() => applyPreset('baseline')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isFullscreen ? 'text-[#facc15] hover:bg-white/10' : 'text-[#1b4d3a] hover:bg-[#f0f5f2]'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex p-0.5 rounded-lg border ${
              isFullscreen ? 'bg-[#0b1813] border-white/15' : 'bg-[#f6f8f5] border-[#d9e2dc]'
            }`}
          >
            {(
              [
                { id: 'before', label: 'Baseline' },
                { id: 'split', label: 'Compare' },
                { id: 'after', label: 'After' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === mode.id
                    ? isFullscreen
                      ? 'bg-[#1b4d3a] text-[#facc15]'
                      : 'bg-white text-[#10201a] shadow-sm'
                    : isFullscreen
                      ? 'text-[#9db0a5] hover:text-white'
                      : 'text-[#52635b] hover:text-[#10201a]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Seasonal demand multiplier"
            value={demandMode}
            onChange={(e) => setDemandMode(e.target.value as DemandMode)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              isFullscreen
                ? 'bg-[#0b1813] border-white/20 text-[#f3efe0]'
                : 'bg-[#f6f8f5] border-[#d9e2dc] text-[#10201a]'
            }`}
          >
            {DEMAND_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Hero Grid: Before/After Transformation Stage + Live Simulator Wall */}
      <div className="grid xl:grid-cols-12 gap-5 items-stretch">
        {/* LEFT (8 cols): Interactive Before/After ABBS Campus Split-Screen Viewer */}
        <div className="xl:col-span-8 flex flex-col gap-3">
          <div
            ref={stageRef}
            onPointerMove={(e) => {
              if (!isDragging || viewMode !== 'split') return;
              updateSplitFromClientX(e.clientX);
            }}
            onPointerUp={() => setIsDragging(false)}
            onPointerCancel={() => setIsDragging(false)}
            onPointerLeave={() => setIsDragging(false)}
            className="relative w-full aspect-[16/9] min-h-[300px] rounded-xl overflow-hidden bg-[#0e1f19] border border-[#1b4d3a]/50 select-none touch-none"
          >
            {/* Base Layer: AFTER (Optimized Lush Solar-Lit Campus) */}
            {!panoramaFailed ? (
              <img
                src={CAMPUS_ASSETS.homePanorama}
                alt="ABBS campus after sustainability upgrades"
                referrerPolicy="no-referrer"
                onError={() => setPanoramaFailed(true)}
                className="absolute inset-0 w-full h-full object-cover transition-[filter] duration-200"
                style={{ filter: afterFilter }}
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#1b4d3a] via-[#13382b] to-[#0c2119] flex items-center justify-center text-[#d9e2dc] text-sm">
                ABBS Campus Panorama · After Upgrades ({Math.round(ti * 100)}% transformed)
              </div>
            )}

            {/* Dynamic Emerald / Sunlight Atmosphere Overlay on After side */}
            <div
              className="absolute inset-0 pointer-events-none transition-opacity duration-200"
              style={{
                opacity: 0.14 + ti * 0.34,
                background:
                  'radial-gradient(circle at 72% 24%, rgba(250, 204, 21, 0.28), transparent 46%), linear-gradient(180deg, rgba(16, 185, 129, 0.08) 0%, rgba(22, 163, 74, 0.18) 100%)',
              }}
            />

            {/* Animated SVG Resource Flows on After side when upgrades are active */}
            {ti > 0.05 && (
              <svg
                viewBox="0 0 1000 562"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="solarFlowGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#facc15" stopOpacity="0.1" />
                    <stop offset="50%" stopColor="#facc15" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#4ade80" stopOpacity="0.2" />
                  </linearGradient>
                  <linearGradient id="waterFlowGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.15" />
                    <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#34d399" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
                {/* Rooftop Solar flow arcs (visible as solar lever increases) */}
                {levers.solarPct > 5 && (
                  <>
                    <path
                      d="M 840 214 Q 680 120 610 242"
                      fill="none"
                      stroke="url(#solarFlowGrad)"
                      strokeWidth={Math.max(1.5, levers.solarPct / 16)}
                      strokeDasharray="8 10"
                      opacity={Math.min(0.9, 0.25 + levers.solarPct / 65)}
                    />
                    <path
                      d="M 610 242 Q 470 160 350 258"
                      fill="none"
                      stroke="url(#solarFlowGrad)"
                      strokeWidth={Math.max(1.5, levers.solarPct / 18)}
                      strokeDasharray="8 10"
                      opacity={Math.min(0.85, 0.2 + levers.solarPct / 70)}
                    />
                  </>
                )}
                {/* Rainwater / green recharge arcs */}
                {levers.rainwaterPct > 5 && (
                  <path
                    d="M 770 432 Q 520 490 250 438"
                    fill="none"
                    stroke="url(#waterFlowGrad)"
                    strokeWidth={Math.max(1.5, levers.rainwaterPct / 14)}
                    strokeDasharray="7 9"
                    opacity={Math.min(0.9, 0.25 + levers.rainwaterPct / 55)}
                  />
                )}
                {/* Compost loop between Cafeteria and Green Zone */}
                {levers.compostPct > 5 && (
                  <path
                    d="M 130 338 Q 160 430 250 438"
                    fill="none"
                    stroke="#86efac"
                    strokeWidth={Math.max(1.5, levers.compostPct / 20)}
                    strokeDasharray="6 8"
                    opacity={Math.min(0.9, 0.25 + levers.compostPct / 80)}
                  />
                )}
              </svg>
            )}

            {/* Top Clipped Layer: BASELINE (Hazy, Dimmed, Unoptimized) */}
            <div
              className="absolute inset-0 overflow-hidden pointer-events-none"
              style={{ clipPath: `inset(0 ${100 - effectiveClipPct}% 0 0)` }}
            >
              {!panoramaFailed && (
                <img
                  src={CAMPUS_ASSETS.homePanorama}
                  alt="ABBS campus baseline before upgrades"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{ filter: baselineFilter }}
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(166, 61, 50, 0.14) 0%, rgba(120, 62, 22, 0.22) 100%)',
                }}
              />
            </div>

            {/* Scrims for corner legibility */}
            <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/70 via-black/30 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none" />

            {/* Top-left Baseline readout */}
            {effectiveClipPct > 18 && (
              <div className="absolute top-3.5 left-4 pointer-events-none">
                <div className="text-[11px] font-medium text-[#fcd34d]">Baseline · Before</div>
                <div className="font-mono-tabular text-lg font-bold text-white leading-tight">
                  ₹{(simulation.baselineAnnualCostInr / 100000).toFixed(2)}L<span className="text-xs font-normal text-white/80">/yr</span>
                </div>
              </div>
            )}

            {/* Top-right After readout */}
            {effectiveClipPct < 82 && (
              <div className="absolute top-3.5 right-4 text-right pointer-events-none">
                <div className="text-[11px] font-medium text-[#86efac]">Projected · After</div>
                <div className="font-mono-tabular text-lg font-bold text-white leading-tight">
                  ₹{(simulation.afterAnnualCostInr / 100000).toFixed(2)}L<span className="text-xs font-normal text-white/80">/yr</span>
                </div>
              </div>
            )}

            {/* Interactive Campus Impact Pins */}
            {PANORAMA_PINS.map((pin) => {
              const bRow = simulation.buildingRows.find((r) => r.id === pin.buildingId);
              const selected = selectedPinId === pin.buildingId;
              const isBeforeSide = pin.x < effectiveClipPct;
              return (
                <button
                  key={pin.buildingId}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPinId(pin.buildingId);
                  }}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg border text-left transition-transform duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#facc15] ${
                    selected
                      ? 'bg-[#10201a]/95 border-[#facc15] scale-105 z-20'
                      : 'bg-[#10201a]/82 border-white/30 hover:border-[#facc15] z-10'
                  }`}
                >
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="text-[11px] font-semibold text-white">{pin.label}</span>
                    {bRow && (
                      <span
                        className={`font-mono-tabular text-[11px] font-bold ${
                          isBeforeSide ? 'text-[#fca5a5]' : 'text-[#86efac]'
                        }`}
                      >
                        {isBeforeSide ? `${bRow.hasAnomaly ? 'Alert' : 'Base'}` : `-${bRow.reductionPct}%`}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            {/* Bottom Legend Strip */}
            <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90 pointer-events-none">
              <div className="flex items-center gap-3">
                <span>Drag handle to compare campus impact</span>
                <span aria-hidden="true" className="text-white/40">·</span>
                <span className="font-mono-tabular text-[#86efac]">
                  {simulation.overallReductionPct}% lower annual utility spend
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-3 font-mono-tabular text-[11px] text-white/80">
                <span>{simulation.totalCo2SavedTonnes.toFixed(1)} t CO₂ avoided</span>
                <span aria-hidden="true" className="text-white/40">·</span>
                <span>{Math.round(simulation.annualWaterSaved).toLocaleString()} kL saved</span>
              </div>
            </div>

            {/* Draggable Split Divider Handle */}
            {viewMode === 'split' && (
              <div
                style={{ left: `${splitPct}%` }}
                className="absolute inset-y-0 w-0.5 bg-[#facc15] z-30 pointer-events-none"
              >
                <button
                  type="button"
                  role="slider"
                  aria-label="Compare before and after campus view"
                  aria-valuemin={4}
                  aria-valuemax={96}
                  aria-valuenow={Math.round(splitPct)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsDragging(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(4, p - 4));
                    if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(96, p + 4));
                  }}
                  className="pointer-events-auto absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#10201a] border-2 border-[#facc15] text-[#facc15] flex items-center justify-center shadow-lg cursor-ew-resize focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Selected Building Quick Inspection Bar */}
          {selectedBuildingRow && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border ${
                isFullscreen ? 'bg-[#12261e] border-white/15' : 'bg-white border-[#d9e2dc]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Building2 className={`w-3.5 h-3.5 ${isFullscreen ? 'text-[#facc15]' : 'text-[#1b4d3a]'}`} />
                  <span className={`font-bold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
                    {selectedBuildingRow.name}
                  </span>
                  <span className={isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}>·</span>
                  <span className={`font-mono-tabular ${isFullscreen ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                    {selectedBuildingRow.baseE.toLocaleString()} → {selectedBuildingRow.afterE.toLocaleString()} kWh/yr
                  </span>
                  <span className={isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}>·</span>
                  <span className="font-mono-tabular font-semibold text-[#16a34a]">
                    Est. ₹{selectedBuildingRow.savingInr.toLocaleString()}/yr saved
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsFullscreen(false);
                  setSelectedBuildingId(selectedBuildingRow.id);
                  navigateToModule('buildings');
                }}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  isFullscreen ? 'text-[#facc15] hover:underline' : 'text-[#1b4d3a] hover:underline'
                }`}
              >
                Open Building Audit
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* RIGHT (4 cols): Live Intervention Simulator Wall */}
        <div
          className={`xl:col-span-4 rounded-xl border p-5 flex flex-col justify-between gap-5 ${
            isFullscreen ? 'bg-[#12261e] border-white/15' : 'bg-white border-[#d9e2dc]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/10">
              <h2 className={`text-sm font-bold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
                Live Simulator Controls
              </h2>
              <span className={`font-mono-tabular text-xs ${isFullscreen ? 'text-[#86efac]' : 'text-[#1b4d3a]'}`}>
                -{simulation.overallReductionPct}% spend
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {sliderConfigs.map((cfg) => {
                const Icon = cfg.icon;
                const val = levers[cfg.key];
                return (
                  <div key={cfg.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label
                        htmlFor={`slider-${cfg.key}`}
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          isFullscreen ? 'text-[#f3efe0]' : 'text-[#10201a]'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${isFullscreen ? 'text-[#facc15]' : 'text-[#1b4d3a]'}`} />
                        {cfg.label}
                      </label>
                      <span
                        className={`font-mono-tabular font-bold ${
                          isFullscreen ? 'text-[#facc15]' : 'text-[#1b4d3a]'
                        }`}
                      >
                        {val}%
                      </span>
                    </div>
                    <input
                      id={`slider-${cfg.key}`}
                      type="range"
                      min={0}
                      max={cfg.max}
                      step={1}
                      value={val}
                      onChange={(e) => updateLever(cfg.key, Number(e.target.value))}
                      className={`w-full h-2 rounded-lg cursor-pointer ${cfg.accent}`}
                    />
                    <div className={`text-[11px] ${isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}`}>
                      {cfg.detail}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-current/10 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className={isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}>Est. implementation budget</span>
              <span className={`font-mono-tabular font-semibold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
                ₹{(simulation.estimatedCapexInr / 100000).toFixed(2)} L
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className={isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}>Simple payback period</span>
              <span className={`font-mono-tabular font-semibold ${isFullscreen ? 'text-[#86efac]' : 'text-[#1b4d3a]'}`}>
                {simulation.paybackYears > 0 ? `${simulation.paybackYears.toFixed(1)} years` : 'No change'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={handleSaveIntervention}
                disabled={simulation.totalAnnualSavingInr <= 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] disabled:opacity-45 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save to Tracker
              </button>
              <button
                type="button"
                onClick={handleSaveChangeRecord}
                disabled={simulation.totalAnnualSavingInr <= 0}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border disabled:opacity-45 cursor-pointer ${
                  isFullscreen
                    ? 'border-white/25 text-white hover:bg-white/10'
                    : 'bg-white border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a]'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Save Record
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Impact Delta Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Annual Utility Savings',
            value: `₹${(simulation.totalAnnualSavingInr / 100000).toFixed(2)} L`,
            sub: `${simulation.overallReductionPct}% lower than baseline`,
            icon: TrendingDown,
            accent: isFullscreen ? 'text-[#facc15]' : 'text-[#1b4d3a]',
          },
          {
            label: 'Electricity Saved',
            value: `${Math.round(simulation.totalSavedE).toLocaleString()} kWh`,
            sub: `From ${Math.round(simulation.annualBaseE).toLocaleString()} kWh/yr`,
            icon: Zap,
            accent: isFullscreen ? 'text-[#fcd34d]' : 'text-[#d99b26]',
          },
          {
            label: 'Water Conserved',
            value: `${Math.round(simulation.annualWaterSaved).toLocaleString()} kL`,
            sub: `${Math.round(simulation.annualWasteDiverted).toLocaleString()} kg waste composted`,
            icon: Droplets,
            accent: isFullscreen ? 'text-[#7dd3fc]' : 'text-[#145b68]',
          },
          {
            label: 'CO₂ Avoided Annually',
            value: `${simulation.totalCo2SavedTonnes.toFixed(1)} t`,
            sub: `Equal to ~${simulation.equivalentTrees.toLocaleString()} mature trees`,
            icon: Leaf,
            accent: isFullscreen ? 'text-[#86efac]' : 'text-[#16a34a]',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`rounded-xl border p-5 ${
                isFullscreen ? 'bg-[#12261e] border-white/15' : 'bg-white border-[#d9e2dc]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs ${isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}`}>
                  {kpi.label}
                </span>
                <Icon className={`w-4 h-4 ${kpi.accent}`} />
              </div>
              <div
                className={`font-mono-tabular text-2xl font-bold mt-1.5 ${
                  isFullscreen ? 'text-white' : 'text-[#10201a]'
                }`}
              >
                {kpi.value}
              </div>
              <div className={`text-xs mt-1 ${isFullscreen ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                {kpi.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Synchronized Charts Row */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div
          className={`lg:col-span-7 rounded-xl border p-5 ${
            isFullscreen ? 'bg-[#12261e] border-white/15' : 'bg-white border-[#d9e2dc]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className={`text-sm font-bold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
              12-Month Projected Comparison
            </h2>
            <div
              className={`inline-flex p-0.5 rounded-lg border ${
                isFullscreen ? 'bg-[#0b1813] border-white/15' : 'bg-[#f6f8f5] border-[#d9e2dc]'
              }`}
            >
              {(
                [
                  { id: 'cost', label: 'Cost (₹L)' },
                  { id: 'co2', label: 'CO₂ (t)' },
                  { id: 'kwh', label: 'kWh' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFocusMetric(tab.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    focusMetric === tab.id
                      ? isFullscreen
                        ? 'bg-[#1b4d3a] text-[#facc15]'
                        : 'bg-white text-[#10201a] shadow-sm'
                      : isFullscreen
                        ? 'text-[#9db0a5]'
                        : 'text-[#52635b]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simulation.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={isFullscreen ? 'rgba(255,255,255,0.1)' : '#e2e8f0'} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: isFullscreen ? '#d9e2dc' : '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: isFullscreen ? '#d9e2dc' : '#52635b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isFullscreen ? '#0b1813' : '#ffffff',
                    borderColor: isFullscreen ? '#2c4f41' : '#d9e2dc',
                    color: isFullscreen ? '#f3efe0' : '#10201a',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  name="Baseline"
                  dataKey={
                    focusMetric === 'cost' ? 'baselineCost' : focusMetric === 'co2' ? 'baselineCo2' : 'baselineKwh'
                  }
                  stroke="#a63d32"
                  fill="#a63d32"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  name="After Upgrades"
                  dataKey={focusMetric === 'cost' ? 'afterCost' : focusMetric === 'co2' ? 'afterCo2' : 'afterKwh'}
                  stroke={isFullscreen ? '#4ade80' : '#1b4d3a'}
                  fill={isFullscreen ? '#4ade80' : '#1b4d3a'}
                  fillOpacity={0.22}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div
          className={`lg:col-span-5 rounded-xl border p-5 ${
            isFullscreen ? 'bg-[#12261e] border-white/15' : 'bg-white border-[#d9e2dc]'
          }`}
        >
          <h2 className={`text-sm font-bold mb-4 ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
            Annual Savings by Upgrade (₹)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={simulation.leverBreakdown} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isFullscreen ? 'rgba(255,255,255,0.1)' : '#e2e8f0'} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: isFullscreen ? '#d9e2dc' : '#52635b' }}
                  tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={92}
                  tick={{ fontSize: 11, fill: isFullscreen ? '#d9e2dc' : '#10201a' }}
                />
                <Tooltip
                  formatter={(v: unknown) => [`₹${Number(v).toLocaleString()}/yr`, 'Savings']}
                  contentStyle={{
                    backgroundColor: isFullscreen ? '#0b1813' : '#ffffff',
                    borderColor: isFullscreen ? '#2c4f41' : '#d9e2dc',
                    color: isFullscreen ? '#f3efe0' : '#10201a',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="inr" radius={[0, 4, 4, 0]}>
                  {simulation.leverBreakdown.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Building-by-Building Impact Ledger */}
      <div
        className={`rounded-xl border overflow-hidden ${
          isFullscreen ? 'bg-[#12261e] border-white/15' : 'bg-white border-[#d9e2dc]'
        }`}
      >
        <div className="px-5 py-4 border-b border-current/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={`text-sm font-bold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
              Building-by-Building Annual Projection
            </h2>
            <p className={`text-xs mt-0.5 ${isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}`}>
              Select any building to highlight it on the campus view above.
            </p>
          </div>
          <span className={`text-xs ${isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}`}>
            Tariffs: ₹{settings.electricityTariffInr}/kWh · ₹{settings.waterTariffInr}/kL · {settings.gridEmissionFactorKgPerKwh} kg CO₂/kWh
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr
                className={`border-b border-current/10 text-left ${
                  isFullscreen ? 'bg-[#0e1f19] text-[#9db0a5]' : 'bg-[#f6f8f5] text-[#52635b]'
                }`}
              >
                <th className="py-2.5 px-4 font-semibold">Building</th>
                <th className="py-2.5 px-4 font-semibold text-right">Electricity (kWh/yr)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Water (kL/yr)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Landfill Waste (kg/yr)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Reduction</th>
                <th className="py-2.5 px-4 font-semibold text-right">Est. Saving (₹/yr)</th>
              </tr>
            </thead>
            <tbody>
              {simulation.buildingRows.map((row) => {
                const selected = selectedPinId === row.id;
                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedPinId(row.id)}
                    className={`border-b border-current/5 cursor-pointer transition-colors ${
                      selected
                        ? isFullscreen
                          ? 'bg-[#1b4d3a]/60'
                          : 'bg-[#eef6f1]'
                        : isFullscreen
                          ? 'hover:bg-white/5'
                          : 'hover:bg-[#f9fbf9]'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className={`font-semibold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
                        {row.name}
                      </div>
                      <div className={`text-[11px] ${isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}`}>
                        {row.code}
                        {row.hasAnomaly ? ' · Active anomaly' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular">
                      <span className={isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}>
                        {row.baseE.toLocaleString()}
                      </span>
                      <span className="mx-1.5 opacity-50">→</span>
                      <span className={`font-semibold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
                        {row.afterE.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular">
                      <span className={isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}>
                        {row.baseW.toLocaleString()}
                      </span>
                      <span className="mx-1.5 opacity-50">→</span>
                      <span className={`font-semibold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
                        {row.afterW.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular">
                      <span className={isFullscreen ? 'text-[#9db0a5]' : 'text-[#52635b]'}>
                        {row.baseS.toLocaleString()}
                      </span>
                      <span className="mx-1.5 opacity-50">→</span>
                      <span className={`font-semibold ${isFullscreen ? 'text-white' : 'text-[#10201a]'}`}>
                        {row.afterS.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#16a34a]">
                      -{row.reductionPct}%
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-tabular font-bold ${
                        isFullscreen ? 'text-[#facc15]' : 'text-[#1b4d3a]'
                      }`}
                    >
                      ₹{row.savingInr.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
