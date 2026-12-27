import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Calculator, Shuffle, TrendingUp } from 'lucide-react';
import { runMonteCarloSimulation } from '../../lib/advancedAnalytics';

const PRESETS = [
  {
    id: 'solar_120kw',
    label: '120 kW Rooftop Solar + Net Metering',
    capexInr: 6800000,
    baseAnnualSavingsInr: 1750000,
    tariffInflationPct: 5.5,
    tariffVolatilityPct: 3.5,
    solarVariancePct: 12,
    occupancyGrowthPct: 2.0,
    discountRatePct: 9.0,
    horizonYears: 10,
  },
  {
    id: 'rwh_stp',
    label: 'Rainwater Harvesting + STP Upgrade',
    capexInr: 2400000,
    baseAnnualSavingsInr: 680000,
    tariffInflationPct: 7.0,
    tariffVolatilityPct: 6.0,
    solarVariancePct: 22,
    occupancyGrowthPct: 2.5,
    discountRatePct: 9.0,
    horizonYears: 10,
  },
  {
    id: 'chiller_vfd',
    label: 'Smart HVAC VFD + Automated Timers',
    capexInr: 1650000,
    baseAnnualSavingsInr: 620000,
    tariffInflationPct: 5.0,
    tariffVolatilityPct: 3.0,
    solarVariancePct: 8,
    occupancyGrowthPct: 1.5,
    discountRatePct: 9.0,
    horizonYears: 8,
  },
];

export function MonteCarloView() {
  const [presetId, setPresetId] = useState<string>(PRESETS[0].id);
  const [capexInr, setCapexInr] = useState(PRESETS[0].capexInr);
  const [baseAnnualSavingsInr, setBaseAnnualSavingsInr] = useState(PRESETS[0].baseAnnualSavingsInr);
  const [tariffInflationPct, setTariffInflationPct] = useState(PRESETS[0].tariffInflationPct);
  const [tariffVolatilityPct, setTariffVolatilityPct] = useState(PRESETS[0].tariffVolatilityPct);
  const [solarVariancePct, setSolarVariancePct] = useState(PRESETS[0].solarVariancePct);
  const [occupancyGrowthPct, setOccupancyGrowthPct] = useState(PRESETS[0].occupancyGrowthPct);
  const [discountRatePct, setDiscountRatePct] = useState(PRESETS[0].discountRatePct);
  const [horizonYears, setHorizonYears] = useState(PRESETS[0].horizonYears);
  const [seed, setSeed] = useState(20261227);

  const applyPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(id);
    setCapexInr(p.capexInr);
    setBaseAnnualSavingsInr(p.baseAnnualSavingsInr);
    setTariffInflationPct(p.tariffInflationPct);
    setTariffVolatilityPct(p.tariffVolatilityPct);
    setSolarVariancePct(p.solarVariancePct);
    setOccupancyGrowthPct(p.occupancyGrowthPct);
    setDiscountRatePct(p.discountRatePct);
    setHorizonYears(p.horizonYears);
  };

  const sim = useMemo(
    () =>
      runMonteCarloSimulation({
        capexInr,
        baseAnnualSavingsInr,
        tariffInflationPct,
        tariffVolatilityPct,
        solarVariancePct,
        occupancyGrowthPct,
        discountRatePct,
        horizonYears,
        trials: 1000,
        seed,
      }),
    [
      capexInr,
      baseAnnualSavingsInr,
      tariffInflationPct,
      tariffVolatilityPct,
      solarVariancePct,
      occupancyGrowthPct,
      discountRatePct,
      horizonYears,
      seed,
    ]
  );

  const bandData = useMemo(
    () =>
      sim.cashflowBand.map((pt) => ({
        ...pt,
        bandLow: pt.p10,
        bandWidth: Math.max(0, Math.round((pt.p90 - pt.p10) * 10) / 10),
      })),
    [sim.cashflowBand]
  );

  const formatLakhs = (inr: number) => `₹${(inr / 100000).toFixed(1)}L`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
            1,000-Trial Probabilistic Finance Model
          </div>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">
            Monte Carlo CAPEX &amp; Tariff Risk Simulator
          </h1>
          <p className="text-xs text-[#52635b] mt-1 max-w-2xl">
            Stress-test green capital projects across BESCOM tariff inflation, solar/monsoon variance, and occupancy growth to inspect P10 / P50 / P90 payback and NPV distributions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSeed((s) => s + 137)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
        >
          <Shuffle className="w-3.5 h-3.5" /> Re-Roll 1,000 Trials
        </button>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
              presetId === p.id
                ? 'bg-[#10201a] text-[#facc15] border-[#10201a]'
                : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Sliders */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>CAPEX</span>
            <span className="font-mono-tabular text-[#10201a]">{formatLakhs(capexInr)}</span>
          </label>
          <input type="range" min={500000} max={15000000} step={100000} value={capexInr} onChange={(e) => setCapexInr(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>Year-1 Savings</span>
            <span className="font-mono-tabular text-[#10201a]">{formatLakhs(baseAnnualSavingsInr)}/yr</span>
          </label>
          <input type="range" min={200000} max={5000000} step={50000} value={baseAnnualSavingsInr} onChange={(e) => setBaseAnnualSavingsInr(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>Tariff Inflation</span>
            <span className="font-mono-tabular text-[#10201a]">{tariffInflationPct.toFixed(1)}%/yr</span>
          </label>
          <input type="range" min={0} max={14} step={0.5} value={tariffInflationPct} onChange={(e) => setTariffInflationPct(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>Tariff Volatility</span>
            <span className="font-mono-tabular text-[#10201a]">±{tariffVolatilityPct.toFixed(1)}%</span>
          </label>
          <input type="range" min={0.5} max={12} step={0.5} value={tariffVolatilityPct} onChange={(e) => setTariffVolatilityPct(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>Yield / Monsoon Swing</span>
            <span className="font-mono-tabular text-[#10201a]">±{solarVariancePct}%</span>
          </label>
          <input type="range" min={2} max={35} step={1} value={solarVariancePct} onChange={(e) => setSolarVariancePct(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>Occupancy Growth</span>
            <span className="font-mono-tabular text-[#10201a]">{occupancyGrowthPct.toFixed(1)}%/yr</span>
          </label>
          <input type="range" min={-2} max={8} step={0.5} value={occupancyGrowthPct} onChange={(e) => setOccupancyGrowthPct(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>Discount Rate</span>
            <span className="font-mono-tabular text-[#10201a]">{discountRatePct.toFixed(1)}%</span>
          </label>
          <input type="range" min={4} max={15} step={0.5} value={discountRatePct} onChange={(e) => setDiscountRatePct(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
        <div>
          <label className="font-semibold text-[#52635b] flex justify-between">
            <span>Horizon</span>
            <span className="font-mono-tabular text-[#10201a]">{horizonYears} years</span>
          </label>
          <input type="range" min={5} max={15} step={1} value={horizonYears} onChange={(e) => setHorizonYears(Number(e.target.value))} className="w-full accent-[#1b4d3a] mt-1" />
        </div>
      </div>

      {/* Percentile KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b] inline-flex items-center gap-1"><Calculator className="w-3.5 h-3.5" /> Payback (P10 / P50 / P90)</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {sim.paybackP10}y / <span className="text-[#1b4d3a]">{sim.paybackP50}y</span> / {sim.paybackP90}y
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">Best / Median / Conservative</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Median NPV (P50)</div>
          <div className={`font-mono-tabular text-2xl font-bold mt-1 ${sim.npvP50Inr >= 0 ? 'text-[#1b4d3a]' : 'text-[#a63d32]'}`}>
            {formatLakhs(sim.npvP50Inr)}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">Range: {formatLakhs(sim.npvP10Inr)} to {formatLakhs(sim.npvP90Inr)}</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b] inline-flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5" /> Positive NPV Probability</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">{sim.irrPositiveProbPct}%</div>
          <div className="text-[11px] text-[#52635b] mt-1">Across {sim.trials.toLocaleString()} simulated paths</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b] inline-flex items-center gap-1"><Activity className="w-3.5 h-3.5" /> Risk Verdict</div>
          <div className={`text-lg font-bold mt-1 ${sim.irrPositiveProbPct >= 80 ? 'text-[#1b4d3a]' : sim.irrPositiveProbPct >= 55 ? 'text-[#b47a10]' : 'text-[#a63d32]'}`}>
            {sim.irrPositiveProbPct >= 80 ? 'Robust Investment' : sim.irrPositiveProbPct >= 55 ? 'Moderate Risk' : 'High Downside'}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">Discounted at {discountRatePct}%</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-3">Cumulative Cashflow Fan (₹ Lakhs · P10–P90)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={bandData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown, name: unknown) => [`₹${Number(val ?? 0).toFixed(1)}L`, String(name)]} />
                <ReferenceLine y={0} stroke="#a63d32" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="bandLow" stackId="f" stroke="none" fill="transparent" legendType="none" name="P10 Base" />
                <Area type="monotone" dataKey="bandWidth" stackId="f" stroke="none" fill="#1b4d3a" fillOpacity={0.18} name="P10–P90 Spread" />
                <Line type="monotone" dataKey="p50" stroke="#1b4d3a" strokeWidth={2.5} dot={{ r: 3 }} name="P50 Median" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-3">Payback Year Distribution (1,000 Trials)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sim.paybackHistogram}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown) => [`${Number(val ?? 0)} trials`, 'Frequency']} />
                <Bar dataKey="count" fill="#d99b26" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
