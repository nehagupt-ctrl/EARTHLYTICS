import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BatteryCharging, IndianRupee, Leaf, Sun } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

interface MicrogridPreset {
  id: string;
  label: string;
  solarKwp: number;
  batteryKwh: number;
  mode: 'tod_arbitrage' | 'demand_cap';
  summary: string;
}

const PRESETS: MicrogridPreset[] = [
  {
    id: 'solar_only',
    label: 'Solar Only (50 kWp)',
    solarKwp: 50,
    batteryKwh: 0,
    mode: 'tod_arbitrage',
    summary: 'Daytime offset only; evening BESCOM ToD peak remains exposed.',
  },
  {
    id: 'balanced_shave',
    label: 'Balanced Peak-Shave',
    solarKwp: 100,
    batteryKwh: 120,
    mode: 'tod_arbitrage',
    summary: '100 kWp PV + 120 kWh LFP battery shifting midday surplus to 18:00–22:00.',
  },
  {
    id: 'high_autonomy',
    label: 'Campus Microgrid',
    solarKwp: 180,
    batteryKwh: 240,
    mode: 'demand_cap',
    summary: 'Strong daytime independence plus evening peak shaving & backup resilience.',
  },
  {
    id: 'net_meter_max',
    label: 'Net-Metering Export',
    solarKwp: 220,
    batteryKwh: 60,
    mode: 'tod_arbitrage',
    summary: 'Maximizes rooftop PV export credits under KERC net-metering tariff.',
  },
];

// Normalized 24-hour institutional load profile & Bengaluru solar irradiance bell curve
const HOURLY_LOAD_SHAPE = [
  0.32, 0.30, 0.29, 0.29, 0.31, 0.38,
  0.52, 0.72, 0.92, 1.00, 0.98, 0.94,
  0.88, 0.95, 0.96, 0.89, 0.78, 0.74,
  0.80, 0.76, 0.62, 0.48, 0.39, 0.34,
];

const HOURLY_SOLAR_SHAPE = [
  0, 0, 0, 0, 0, 0,
  0.08, 0.25, 0.50, 0.74, 0.92, 1.00,
  0.98, 0.88, 0.70, 0.44, 0.18, 0.03,
  0, 0, 0, 0, 0, 0,
];

export function SolarBatterySimulatorView() {
  const { buildings, logs, settings } = useEarthlytics();

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const avgDailyKwh = useMemo(() => {
    const coreIds = new Set(buildings.filter((b) => !b.isConcept).map((b) => b.id));
    const sum = logs
      .filter((l) => l.month === latestMonth && l.resource === 'electricity' && coreIds.has(l.buildingId))
      .reduce((s, l) => s + l.value, 0);
    const fallback = buildings.filter((b) => !b.isConcept).reduce((s, b) => s + b.baselineElectricityKwh, 0);
    return Math.max(400, Math.round((sum > 0 ? sum : fallback) / 30));
  }, [buildings, latestMonth, logs]);

  const [presetId, setPresetId] = useState('balanced_shave');
  const [solarKwp, setSolarKwp] = useState(100);
  const [batteryKwh, setBatteryKwh] = useState(120);
  const [mode, setMode] = useState<'tod_arbitrage' | 'demand_cap'>('tod_arbitrage');
  const [peakTodRate, setPeakTodRate] = useState(9.6);
  const [exportCreditRate, setExportCreditRate] = useState(3.8);
  const [solarCapexPerKwp, setSolarCapexPerKwp] = useState(48000);
  const [batteryCapexPerKwh, setBatteryCapexPerKwh] = useState(18500);

  const applyPreset = (p: MicrogridPreset) => {
    setPresetId(p.id);
    setSolarKwp(p.solarKwp);
    setBatteryKwh(p.batteryKwh);
    setMode(p.mode);
  };

  const sim = useMemo(() => {
    const loadShapeSum = HOURLY_LOAD_SHAPE.reduce((s, v) => s + v, 0);
    const solarShapeSum = HOURLY_SOLAR_SHAPE.reduce((s, v) => s + v, 0);

    // Bengaluru avg yield ~4.35 kWh/kWp/day
    const dailySolarKwh = solarKwp * 4.35;
    const usableBatteryKwh = batteryKwh * 0.85; // 85% DoD for LFP
    const maxDischargeKw = usableBatteryKwh * 0.5; // 0.5C discharge limit
    let socKwh = 0;

    let dailyDirectSelfUse = 0;
    let dailyExportKwh = 0;
    let dailyBatteryPeakShaved = 0;
    let peakNetGridKw = 0;
    let peakBaseGridKw = 0;

    const hourly = Array.from({ length: 24 }, (_, hr) => {
      const loadKw = (HOURLY_LOAD_SHAPE[hr] / loadShapeSum) * avgDailyKwh;
      const pvKw = (HOURLY_SOLAR_SHAPE[hr] / solarShapeSum) * dailySolarKwh;
      const isPeakEvening = hr >= 18 && hr <= 21;
      const isShaveHour = mode === 'demand_cap' ? loadKw >= avgDailyKwh * 0.05 : isPeakEvening;

      let netAfterPv = loadKw - pvKw;
      let directPv = Math.min(loadKw, pvKw);
      let batteryDischarge = 0;
      let exportKw = 0;

      if (netAfterPv < 0) {
        const surplus = -netAfterPv;
        const charge = Math.min(surplus * 0.92, Math.max(0, usableBatteryKwh - socKwh));
        socKwh += charge;
        exportKw = Math.max(0, surplus - charge / 0.92);
        netAfterPv = 0;
      } else if (isShaveHour && socKwh > 0) {
        const canDischarge = Math.min(netAfterPv, socKwh, maxDischargeKw);
        batteryDischarge = canDischarge;
        socKwh -= canDischarge;
        netAfterPv -= canDischarge;
      }

      dailyDirectSelfUse += directPv;
      dailyExportKwh += exportKw;
      dailyBatteryPeakShaved += batteryDischarge;
      peakBaseGridKw = Math.max(peakBaseGridKw, loadKw);
      peakNetGridKw = Math.max(peakNetGridKw, netAfterPv);

      return {
        hour: `${String(hr).padStart(2, '0')}:00`,
        loadKw: Number(loadKw.toFixed(1)),
        solarKw: Number(pvKw.toFixed(1)),
        netGridKw: Number(netAfterPv.toFixed(1)),
        batteryKw: Number(batteryDischarge.toFixed(1)),
      };
    });

    const baseTariff = settings.electricityTariffInr;
    const annualDirectSavingsInr = dailyDirectSelfUse * 365 * baseTariff;
    const annualPeakShaveSavingsInr = dailyBatteryPeakShaved * 365 * peakTodRate;
    const annualExportRevenueInr = dailyExportKwh * 365 * exportCreditRate;
    const kwShaved = Math.max(0, peakBaseGridKw - peakNetGridKw);
    const annualDemandSavingInr = kwShaved * 0.85 * 300 * 12; // ~₹300/kVA/mo demand charge

    const totalAnnualSavingsInr = Math.round(
      annualDirectSavingsInr + annualPeakShaveSavingsInr + annualExportRevenueInr + annualDemandSavingInr
    );
    const capexInr = Math.round(solarKwp * solarCapexPerKwp + batteryKwh * batteryCapexPerKwh);
    const paybackYears =
      totalAnnualSavingsInr > 0 ? Number((capexInr / totalAnnualSavingsInr).toFixed(1)) : 0;
    const annualCo2OffsetTonnes = Number(
      (((dailyDirectSelfUse + dailyBatteryPeakShaved + dailyExportKwh) * 365 * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(1)
    );
    const selfConsumptionPct =
      dailySolarKwh > 0
        ? Math.min(100, Math.round(((dailyDirectSelfUse + dailyBatteryPeakShaved) / dailySolarKwh) * 100))
        : 0;

    // 10-year cumulative cashflow (3% annual tariff escalation, 1% O&M)
    const cashflow = Array.from({ length: 10 }, (_, idx) => {
      const yr = idx + 1;
      let cum = -capexInr;
      for (let y = 1; y <= yr; y += 1) {
        cum += totalAnnualSavingsInr * Math.pow(1.03, y - 1) - capexInr * 0.01;
      }
      return { year: `Y${yr}`, netLakhs: Number((cum / 100_000).toFixed(1)) };
    });

    return {
      dailySolarKwh: Math.round(dailySolarKwh),
      dailyBatteryPeakShaved: Number(dailyBatteryPeakShaved.toFixed(1)),
      kwShaved: Number(kwShaved.toFixed(1)),
      totalAnnualSavingsInr,
      capexInr,
      paybackYears,
      annualCo2OffsetTonnes,
      selfConsumptionPct,
      tenYearNetLakhs: cashflow[9]?.netLakhs ?? 0,
      hourly,
      cashflow,
    };
  }, [
    avgDailyKwh,
    batteryCapexPerKwh,
    batteryKwh,
    exportCreditRate,
    mode,
    peakTodRate,
    settings.electricityTariffInr,
    settings.gridEmissionFactorKgPerKwh,
    solarCapexPerKwp,
    solarKwp,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
          <BatteryCharging className="w-3.5 h-3.5 text-[#1b4d3a]" />
          <span>Distributed Energy &amp; Peak-Shaving Planner</span>
        </div>
        <h1 className="text-2xl font-bold text-[#10201a]">
          Solar + Battery Peak-Shaving Simulator
        </h1>
        <p className="text-sm text-[#52635b] mt-0.5">
          Size rooftop PV and LFP battery storage against your live {avgDailyKwh.toLocaleString()} kWh/day campus load curve, KERC net-metering export credits, and BESCOM evening ToD peak rates.
        </p>
      </div>

      {/* Presets */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PRESETS.map((p) => {
          const active = presetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={`text-left p-4 rounded-xl border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#10201a] text-white border-[#10201a]'
                  : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
              }`}
            >
              <div className={`text-xs font-bold ${active ? 'text-[#facc15]' : 'text-[#1b4d3a]'}`}>
                {p.label}
              </div>
              <p className={`text-[11px] mt-1 ${active ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                {p.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* KPI Strip */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <IndianRupee className="w-3.5 h-3.5 text-[#1b4d3a]" /> Annual Savings
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            ₹{(sim.totalAnnualSavingsInr / 100_000).toFixed(2)} L
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            CapEx ₹{(sim.capexInr / 100_000).toFixed(1)} L · Peak shaved {sim.kwShaved} kW
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Simple Payback</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {sim.paybackYears} <span className="text-xs font-medium text-[#52635b]">years</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            10-yr net gain: ₹{sim.tenYearNetLakhs} L
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Sun className="w-3.5 h-3.5 text-[#d99b26]" /> Solar Self-Use
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {sim.selfConsumptionPct}%
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            {sim.dailySolarKwh} kWh/day PV · {sim.dailyBatteryPeakShaved} kWh shifted
          </div>
        </div>

        <div className="bg-[#f1f7f3] border border-[#1b4d3a]/30 rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1b4d3a]">
            <Leaf className="w-3.5 h-3.5" /> Annual Carbon Offset
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {sim.annualCo2OffsetTonnes} <span className="text-xs font-medium">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#3b5146] mt-1 font-mono-tabular">
            @ {settings.gridEmissionFactorKgPerKwh} kg CO₂/kWh grid factor
          </div>
        </div>
      </section>

      {/* Controls + 24h Dispatch Chart */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-4 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#10201a]">Microgrid Sizing &amp; Rates</h2>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#3b5146] font-medium">Rooftop Solar Array</span>
              <span className="font-mono-tabular font-bold text-[#10201a]">{solarKwp} kWp</span>
            </div>
            <input
              type="range"
              min={20}
              max={300}
              step={10}
              value={solarKwp}
              onChange={(e) => {
                setPresetId('custom');
                setSolarKwp(Number(e.target.value));
              }}
              className="w-full accent-[#d99b26] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#3b5146] font-medium">LFP Battery Capacity</span>
              <span className="font-mono-tabular font-bold text-[#10201a]">{batteryKwh} kWh</span>
            </div>
            <input
              type="range"
              min={0}
              max={400}
              step={20}
              value={batteryKwh}
              onChange={(e) => {
                setPresetId('custom');
                setBatteryKwh(Number(e.target.value));
              }}
              className="w-full accent-[#1b4d3a] cursor-pointer"
            />
          </div>

          <div>
            <div className="text-xs font-semibold text-[#52635b] mb-1.5">Dispatch Strategy</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'tod_arbitrage', label: 'ToD Peak Arbitrage' },
                  { id: 'demand_cap', label: 'Demand Cap Shave' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    mode === m.id
                      ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                      : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#edf2ee] grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="sb-tod" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Peak ToD (₹/kWh)
              </label>
              <input
                id="sb-tod"
                type="number"
                step={0.1}
                value={peakTodRate}
                onChange={(e) => setPeakTodRate(Math.max(1, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="sb-exp" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Export Credit (₹)
              </label>
              <input
                id="sb-exp"
                type="number"
                step={0.1}
                value={exportCreditRate}
                onChange={(e) => setExportCreditRate(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="sb-pvcap" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Solar ₹ / kWp
              </label>
              <input
                id="sb-pvcap"
                type="number"
                step={1000}
                value={solarCapexPerKwp}
                onChange={(e) => setSolarCapexPerKwp(Math.max(10000, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="sb-batcap" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Battery ₹ / kWh
              </label>
              <input
                id="sb-batcap"
                type="number"
                step={500}
                value={batteryCapexPerKwh}
                onChange={(e) => setBatteryCapexPerKwh(Math.max(5000, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
          </div>
        </section>

        <section className="lg:col-span-8 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">
              24-Hour Load, Solar Generation &amp; Peak-Shaved Net Grid Curve (kW)
            </h2>
            <p className="text-xs text-[#52635b]">
              Midday solar surplus charges the battery, which discharges during the evening 18:00–22:00 peak band.
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={sim.hourly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#52635b' }} interval={2} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="solarKw" name="Solar PV (kW)" stroke="#d99b26" fill="#facc15" fillOpacity={0.25} />
                <Line type="monotone" dataKey="loadKw" name="Campus Load (kW)" stroke="#10201a" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="netGridKw" name="Net Grid Draw (kW)" stroke="#145b68" strokeWidth={2} strokeDasharray="4 3" dot={false} />
                <Bar dataKey="batteryKw" name="Battery Shave (kW)" fill="#1b4d3a" barSize={8} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 10-Year Cashflow */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-[#10201a]">
            10-Year Cumulative Cashflow Projection (₹ Lakhs)
          </h2>
          <p className="text-xs text-[#52635b]">
            Assumes 3% annual grid tariff escalation and 1% annual O&amp;M reserve against initial CapEx.
          </p>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sim.cashflow}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#52635b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
              <Tooltip formatter={(val: unknown) => `₹${val} Lakhs`} />
              <Bar dataKey="netLakhs" name="Cumulative Net (₹ Lakhs)" fill="#1b4d3a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
