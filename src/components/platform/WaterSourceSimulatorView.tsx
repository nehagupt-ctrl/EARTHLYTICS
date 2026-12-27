import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CloudRain,
  Droplets,
  IndianRupee,
  Info,
  Truck,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { GOV_CALCULATION_CONSTANTS } from '../../data/govReferences';

interface SeasonPreset {
  id: string;
  label: string;
  months: string;
  demandFactor: number;
  cauveryPct: number;
  borewellPct: number;
  rwhStpPct: number;
  tankerRate12Kl: number;
  rainfallMm: number;
  summary: string;
}

const SEASON_PRESETS: SeasonPreset[] = [
  {
    id: 'summer_crisis',
    label: 'Summer Crisis',
    months: 'Mar – May',
    demandFactor: 1.24,
    cauveryPct: 30,
    borewellPct: 22,
    rwhStpPct: 12,
    tankerRate12Kl: 1850,
    rainfallMm: 45,
    summary: 'Low borewell yield, peak cooling & irrigation demand, elevated tanker prices.',
  },
  {
    id: 'pre_monsoon',
    label: 'Pre-Monsoon Mix',
    months: 'Feb / Jun',
    demandFactor: 1.05,
    cauveryPct: 45,
    borewellPct: 25,
    rwhStpPct: 18,
    tankerRate12Kl: 1450,
    rainfallMm: 95,
    summary: 'Balanced municipal feed with early thunderstorm recharge for RWH sumps.',
  },
  {
    id: 'monsoon_peak',
    label: 'Monsoon Peak',
    months: 'Jul – Oct',
    demandFactor: 0.92,
    cauveryPct: 46,
    borewellPct: 20,
    rwhStpPct: 30,
    tankerRate12Kl: 1150,
    rainfallMm: 185,
    summary: 'Strong Bengaluru rainfall drives rooftop harvesting and minimizes tanker calls.',
  },
  {
    id: 'winter_steady',
    label: 'Winter Steady',
    months: 'Nov – Jan',
    demandFactor: 0.96,
    cauveryPct: 50,
    borewellPct: 28,
    rwhStpPct: 15,
    tankerRate12Kl: 1300,
    rainfallMm: 30,
    summary: 'Lower evaporation and steady BWSSB pressure with predictable pumping loads.',
  },
];

// Typical Bengaluru IMD monthly rainfall (mm) & illustrative tanker price curve (INR / 12kL)
const BENGALURU_MONTHLY_CURVE = [
  { month: 'Jan', rainfallMm: 2, tankerPrice: 1250 },
  { month: 'Feb', rainfallMm: 7, tankerPrice: 1400 },
  { month: 'Mar', rainfallMm: 19, tankerPrice: 1750 },
  { month: 'Apr', rainfallMm: 62, tankerPrice: 1950 },
  { month: 'May', rainfallMm: 128, tankerPrice: 1800 },
  { month: 'Jun', rainfallMm: 106, tankerPrice: 1450 },
  { month: 'Jul', rainfallMm: 113, tankerPrice: 1250 },
  { month: 'Aug', rainfallMm: 147, tankerPrice: 1150 },
  { month: 'Sep', rainfallMm: 212, tankerPrice: 1100 },
  { month: 'Oct', rainfallMm: 168, tankerPrice: 1150 },
  { month: 'Nov', rainfallMm: 52, tankerPrice: 1250 },
  { month: 'Dec', rainfallMm: 15, tankerPrice: 1300 },
];

export function WaterSourceSimulatorView() {
  const { buildings, logs, settings } = useEarthlytics();

  const coreBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const baseMonthlyKl = useMemo(() => {
    const coreIds = new Set(coreBuildings.map((b) => b.id));
    const sum = logs
      .filter((l) => l.month === latestMonth && l.resource === 'water' && coreIds.has(l.buildingId))
      .reduce((s, l) => s + l.value, 0);
    if (sum > 0) return Math.round(sum);
    return Math.round(coreBuildings.reduce((s, b) => s + b.baselineWaterKl, 0)) || 600;
  }, [coreBuildings, latestMonth, logs]);

  const totalOccupancy = useMemo(
    () => Math.max(1, coreBuildings.reduce((s, b) => s + Math.max(0, b.occupancy), 0)),
    [coreBuildings]
  );

  const defaultRoofSqm = useMemo(
    () =>
      Math.max(
        600,
        Math.round(
          coreBuildings.reduce((s, b) => s + b.floorAreaSqm / Math.max(1, b.floors), 0)
        )
      ),
    [coreBuildings]
  );

  const [presetId, setPresetId] = useState<string>('summer_crisis');
  const [demandKl, setDemandKl] = useState<number>(Math.round(baseMonthlyKl * 1.24));
  const [cauveryPct, setCauveryPct] = useState<number>(30);
  const [borewellPct, setBorewellPct] = useState<number>(22);
  const [rwhStpPct, setRwhStpPct] = useState<number>(12);
  const [tankerRate12Kl, setTankerRate12Kl] = useState<number>(1850);
  const [cauveryRateKl, setCauveryRateKl] = useState<number>(50);
  const [rainfallMm, setRainfallMm] = useState<number>(45);
  const [aeratorSavingsPct, setAeratorSavingsPct] = useState<number>(12);

  const applyPreset = (p: SeasonPreset) => {
    setPresetId(p.id);
    setDemandKl(Math.round(baseMonthlyKl * p.demandFactor));
    setCauveryPct(p.cauveryPct);
    setBorewellPct(p.borewellPct);
    setRwhStpPct(p.rwhStpPct);
    setTankerRate12Kl(p.tankerRate12Kl);
    setRainfallMm(p.rainfallMm);
  };

  const sim = useMemo(() => {
    // Normalize share so total always equals 100%, remaining share goes to Private Tankers
    const nonTankerSum = cauveryPct + borewellPct + rwhStpPct;
    const scale = nonTankerSum > 100 ? 100 / nonTankerSum : 1;
    const effCauveryPct = cauveryPct * scale;
    const effBorewellPct = borewellPct * scale;
    const effRwhStpPct = rwhStpPct * scale;
    const effTankerPct = Math.max(0, 100 - effCauveryPct - effBorewellPct - effRwhStpPct);

    // Rooftop RWH harvest potential (runoff coeff 0.80, filter efficiency 0.90) -> kL/month
    const rwhPotentialKl = Math.round((defaultRoofSqm * rainfallMm * 0.8 * 0.9) / 1000);

    // Demand after aerators / leak patrol efficiency
    const effectiveDemandKl = Math.max(1, Math.round(demandKl * (1 - aeratorSavingsPct / 100)));

    const cauveryKl = Math.round((effectiveDemandKl * effCauveryPct) / 100);
    const borewellKl = Math.round((effectiveDemandKl * effBorewellPct) / 100);
    const rwhStpKl = Math.round((effectiveDemandKl * effRwhStpPct) / 100);
    const tankerKl = Math.max(0, effectiveDemandKl - cauveryKl - borewellKl - rwhStpKl);

    // Cost per kL models
    const tankerRateKl = tankerRate12Kl / 12;
    // Borewell pump energy ~0.95 kWh/kL + ₹10/kL maintenance/desilting
    const borewellRateKl = 0.95 * settings.electricityTariffInr + 10;
    // RWH & STP filtration/pumping ops ~₹14/kL
    const rwhStpRateKl = 14;

    const cauveryCost = Math.round(cauveryKl * cauveryRateKl);
    const borewellCost = Math.round(borewellKl * borewellRateKl);
    const rwhStpCost = Math.round(rwhStpKl * rwhStpRateKl);
    const tankerCost = Math.round(tankerKl * tankerRateKl);
    const totalMonthlyCost = cauveryCost + borewellCost + rwhStpCost + tankerCost;

    // Baseline comparison: 0% aerator saving, higher tanker fallback (35% tanker / 40% Cauvery / 25% borewell)
    const baseCauveryCost = Math.round(demandKl * 0.4 * cauveryRateKl);
    const baseBorewellCost = Math.round(demandKl * 0.25 * borewellRateKl);
    const baseTankerCost = Math.round(demandKl * 0.35 * tankerRateKl);
    const baselineTotalCost = baseCauveryCost + baseBorewellCost + baseTankerCost;

    const deltaInr = totalMonthlyCost - baselineTotalCost;
    const tankerLoads = Math.ceil(tankerKl / 12);
    const tankerSpendSharePct =
      totalMonthlyCost > 0 ? Math.round((tankerCost / totalMonthlyCost) * 100) : 0;

    // Per-capita LPCD (~26 operating campus days)
    const lpcd = (effectiveDemandKl * 1000) / (totalOccupancy * 26);

    // Annual opportunity: moving from heavy tanker summer reliance to aerators + RWH/STP reuse
    const annualTankerAvoidedKl = Math.round(
      Math.max(0, demandKl * 0.35 * 12 - tankerKl * 12)
    );
    const annualSavingOpportunityInr = Math.round(
      Math.max(0, (baselineTotalCost - totalMonthlyCost) * 12)
    );

    const chartData = [
      { source: 'BWSSB Cauvery', Baseline: baseCauveryCost, Simulated: cauveryCost },
      { source: 'Borewell Pump', Baseline: baseBorewellCost, Simulated: borewellCost },
      { source: 'RWH + STP Reuse', Baseline: 0, Simulated: rwhStpCost },
      { source: 'Private Tankers', Baseline: baseTankerCost, Simulated: tankerCost },
    ];

    const monthlyOutlook = BENGALURU_MONTHLY_CURVE.map((m) => ({
      ...m,
      harvestKl: Math.round((defaultRoofSqm * m.rainfallMm * 0.8 * 0.9) / 1000),
    }));

    return {
      effCauveryPct: Math.round(effCauveryPct),
      effBorewellPct: Math.round(effBorewellPct),
      effRwhStpPct: Math.round(effRwhStpPct),
      effTankerPct: Math.round(effTankerPct),
      rwhPotentialKl,
      effectiveDemandKl,
      cauveryKl,
      borewellKl,
      rwhStpKl,
      tankerKl,
      cauveryCost,
      borewellCost,
      rwhStpCost,
      tankerCost,
      totalMonthlyCost,
      baselineTotalCost,
      deltaInr,
      tankerLoads,
      tankerSpendSharePct,
      lpcd,
      annualTankerAvoidedKl,
      annualSavingOpportunityInr,
      borewellRateKl: Number(borewellRateKl.toFixed(1)),
      tankerRateKl: Number(tankerRateKl.toFixed(1)),
      chartData,
      monthlyOutlook,
    };
  }, [
    aeratorSavingsPct,
    borewellPct,
    cauveryPct,
    cauveryRateKl,
    defaultRoofSqm,
    demandKl,
    rainfallMm,
    rwhStpPct,
    settings.electricityTariffInr,
    tankerRate12Kl,
    totalOccupancy,
  ]);

  const recommendation =
    sim.tankerSpendSharePct >= 45
      ? `Private tankers drive ${sim.tankerSpendSharePct}% of your water spend (${sim.tankerLoads} loads/mo). Expanding STP greywater reuse or low-flow aerators cuts tanker spend fastest during Mar–May.`
      : sim.rwhPotentialKl > sim.rwhStpKl
        ? `Your estimated roof catchment (~${defaultRoofSqm.toLocaleString()} m²) can harvest up to ${sim.rwhPotentialKl.toLocaleString()} kL this month from ${rainfallMm} mm rainfall—raising your RWH share captures free supply.`
        : `Balanced water mix with ${sim.effTankerPct}% tanker reliance. Maintaining leak patrols and aerators keeps LPCD close to the CPHEEO ${GOV_CALCULATION_CONSTANTS.cpheeoDayCollegeLpcd} LPCD day-college norm.`;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
          <Droplets className="w-3.5 h-3.5 text-[#145b68]" />
          <span>Bengaluru Urban Water Planning</span>
        </div>
        <h1 className="text-2xl font-bold text-[#10201a]">
          Water Source &amp; Tanker Cost Simulator
        </h1>
        <p className="text-sm text-[#52635b] mt-0.5">
          Model BWSSB Cauvery supply, borewell pumping, rooftop rainwater harvesting (RWH), STP reuse, and private water tanker costs across Bengaluru seasons.
        </p>
      </div>

      {/* Season Presets */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {SEASON_PRESETS.map((p) => {
          const active = presetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#10201a] text-white border-[#10201a]'
                  : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#145b68]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${active ? 'text-[#facc15]' : 'text-[#145b68]'}`}>
                  {p.label}
                </span>
                <span className={`text-[10px] font-mono-tabular ${active ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                  {p.months}
                </span>
              </div>
              <p className={`text-[11px] mt-1 ${active ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                {p.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* KPI Band */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <IndianRupee className="w-3.5 h-3.5 text-[#145b68]" /> Monthly Water Cost
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{sim.totalMonthlyCost.toLocaleString()}
          </div>
          <div
            className={`text-xs font-mono-tabular mt-1 font-semibold ${
              sim.deltaInr > 0 ? 'text-[#a63d32]' : 'text-[#1b4d3a]'
            }`}
          >
            {sim.deltaInr >= 0 ? '+' : ''}₹{sim.deltaInr.toLocaleString()} vs 35%-tanker baseline
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Truck className="w-3.5 h-3.5 text-[#a63d32]" /> Private Tankers
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {sim.tankerLoads}{' '}
            <span className="text-xs font-medium text-[#52635b]">loads / mo</span>
          </div>
          <div className="text-xs text-[#52635b] font-mono-tabular mt-1">
            {sim.tankerKl} kL · {sim.tankerSpendSharePct}% of spend (₹{sim.tankerRateKl}/kL)
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <CloudRain className="w-3.5 h-3.5 text-[#1b4d3a]" /> RWH Harvest Potential
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {sim.rwhPotentialKl.toLocaleString()}{' '}
            <span className="text-xs font-medium text-[#52635b]">kL / mo</span>
          </div>
          <div className="text-xs text-[#52635b] font-mono-tabular mt-1">
            ~{defaultRoofSqm.toLocaleString()} m² roof · {rainfallMm} mm rain
          </div>
        </div>

        <div className="bg-[#f1f7f3] border border-[#1b4d3a]/30 rounded-xl p-5">
          <div className="text-xs font-semibold text-[#1b4d3a]">
            Per-Capita Intensity
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {Math.round(sim.lpcd)} <span className="text-xs font-medium">LPCD</span>
          </div>
          <div className="text-xs text-[#3b5146] font-mono-tabular mt-1">
            IS 1172 norm: {GOV_CALCULATION_CONSTANTS.cpheeoDayCollegeLpcd} LPCD (day)
          </div>
        </div>
      </div>

      {/* Controls & Breakdown Chart */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#10201a]">Supply Mix &amp; Pricing</h2>
            <span className="text-xs font-mono-tabular text-[#52635b]">
              Tanker: {sim.effTankerPct}%
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#3b5146] font-medium">Monthly Campus Demand</span>
              <span className="font-mono-tabular font-bold text-[#10201a]">{demandKl} kL</span>
            </div>
            <input
              type="range"
              min={150}
              max={Math.max(1500, Math.round(baseMonthlyKl * 2))}
              step={10}
              value={demandKl}
              onChange={(e) => {
                setPresetId('custom');
                setDemandKl(Number(e.target.value));
              }}
              className="w-full accent-[#145b68] cursor-pointer"
            />
          </div>

          {(
            [
              { label: 'BWSSB Cauvery Share', val: cauveryPct, set: setCauveryPct, eff: sim.effCauveryPct, color: 'accent-[#145b68]' },
              { label: 'Borewell Pumping Share', val: borewellPct, set: setBorewellPct, eff: sim.effBorewellPct, color: 'accent-[#d99b26]' },
              { label: 'Rooftop RWH + STP Reuse', val: rwhStpPct, set: setRwhStpPct, eff: sim.effRwhStpPct, color: 'accent-[#1b4d3a]' },
            ] as const
          ).map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#3b5146] font-medium">{item.label}</span>
                <span className="font-mono-tabular font-bold text-[#10201a]">{item.eff}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={2}
                value={item.val}
                onChange={(e) => {
                  setPresetId('custom');
                  item.set(Number(e.target.value));
                }}
                className={`w-full cursor-pointer ${item.color}`}
              />
            </div>
          ))}

          <div className="pt-3 border-t border-[#edf2ee] space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#3b5146] font-medium">Low-Flow Aerators &amp; Leak Patrol</span>
                <span className="font-mono-tabular font-bold text-[#1b4d3a]">-{aeratorSavingsPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={aeratorSavingsPct}
                onChange={(e) => setAeratorSavingsPct(Number(e.target.value))}
                className="w-full accent-[#1b4d3a] cursor-pointer"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="ws-tanker" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Tanker (₹/12kL)
                </label>
                <input
                  id="ws-tanker"
                  type="number"
                  min={500}
                  max={5000}
                  step={50}
                  value={tankerRate12Kl}
                  onChange={(e) => setTankerRate12Kl(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ws-cauvery" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Cauvery (₹/kL)
                </label>
                <input
                  id="ws-cauvery"
                  type="number"
                  min={10}
                  max={200}
                  value={cauveryRateKl}
                  onChange={(e) => setCauveryRateKl(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ws-rain" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                  Rain (mm/mo)
                </label>
                <input
                  id="ws-rain"
                  type="number"
                  min={0}
                  max={400}
                  value={rainfallMm}
                  onChange={(e) => setRainfallMm(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#f1f7f3] border border-[#dce8e0] flex items-start gap-2.5 text-xs text-[#2b4237]">
            <Info className="w-4 h-4 text-[#1b4d3a] shrink-0 mt-0.5" />
            <span>{recommendation}</span>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">
              Monthly Cost Breakdown by Source (₹)
            </h2>
            <p className="text-xs text-[#52635b] mt-0.5">
              Compares a 35%-tanker baseline ({demandKl} kL) against your simulated mix ({sim.effectiveDemandKl} kL after efficiency).
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sim.chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="source" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown) => `₹${Number(val).toLocaleString()}`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Baseline" fill="#9db0a5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Simulated" fill="#145b68" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid sm:grid-cols-3 gap-2.5 text-xs pt-2 border-t border-[#edf2ee]">
            <div className="font-mono-tabular">
              <span className="text-[#52635b] block text-[11px]">Borewell Rate</span>
              <span className="font-bold text-[#10201a]">₹{sim.borewellRateKl}/kL (elec + maint)</span>
            </div>
            <div className="font-mono-tabular">
              <span className="text-[#52635b] block text-[11px]">Tanker Avoided / Yr</span>
              <span className="font-bold text-[#1b4d3a]">{sim.annualTankerAvoidedKl.toLocaleString()} kL</span>
            </div>
            <div className="font-mono-tabular">
              <span className="text-[#52635b] block text-[11px]">Annualized Saving</span>
              <span className="font-bold text-[#1b4d3a]">
                ₹{(sim.annualSavingOpportunityInr / 100_000).toFixed(2)} L/yr
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* 12-Month Bengaluru Rainfall vs Tanker Stress */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-[#10201a]">
            12-Month Bengaluru RWH Harvest Potential vs. Tanker Price Curve
          </h2>
          <p className="text-xs text-[#52635b]">
            Typical IMD Bengaluru monthly rainfall converted to estimated campus rooftop harvest (kL) alongside seasonal 12 kL private tanker pricing.
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={sim.monthlyOutlook}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52635b' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#1b4d3a' }} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#a63d32' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="harvestKl"
                name="RWH Potential (kL)"
                stroke="#1b4d3a"
                fill="#1b4d3a"
                fillOpacity={0.18}
              />
              <Bar
                yAxisId="right"
                dataKey="tankerPrice"
                name="Tanker Rate (₹/12kL)"
                fill="#d99b26"
                radius={[3, 3, 0, 0]}
                barSize={18}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
