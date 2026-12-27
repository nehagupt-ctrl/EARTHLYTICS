import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, Clock, IndianRupee, Zap } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

const HOURLY_SHAPE = [
  0.42, 0.39, 0.37, 0.36, 0.38, 0.48,
  0.65, 0.82, 1.05, 1.28, 1.42, 1.48,
  1.36, 1.44, 1.52, 1.46, 1.32, 1.26,
  1.12, 0.94, 0.78, 0.64, 0.54, 0.47,
];

function bandForHour(hour: number): 'off_peak' | 'normal' | 'peak' {
  if (hour >= 10 && hour <= 17) return 'peak';
  if (hour >= 22 || hour <= 5) return 'off_peak';
  return 'normal';
}

export function TariffOptimizerView() {
  const { buildings, logs, settings } = useEarthlytics();

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const [baseRate, setBaseRate] = useState(settings.electricityTariffInr || 8.5);
  const [peakMultiplier, setPeakMultiplier] = useState(1.35);
  const [offPeakDiscount, setOffPeakDiscount] = useState(0.78);
  const [shiftPct, setShiftPct] = useState(20);
  const [solarTrimPct, setSolarTrimPct] = useState(15);

  const analysis = useMemo(() => {
    const nonConcept = buildings.filter((b) => !b.isConcept);
    const ids = new Set(nonConcept.map((b) => b.id));
    const monthlyKwh = logs
      .filter((l) => l.month === latestMonth && l.resource === 'electricity' && ids.has(l.buildingId))
      .reduce((s, l) => s + l.value, 0);

    const shapeSum = HOURLY_SHAPE.reduce((s, v) => s + v, 0);
    const avgHourly = monthlyKwh / 30 / shapeSum;

    let currentDailyCost = 0;
    let optimizedDailyCost = 0;
    let peakKwhMonthly = 0;

    const hourlyData = HOURLY_SHAPE.map((weight, hour) => {
      const band = bandForHour(hour);
      const baseKwh = avgHourly * weight;
      const rate =
        band === 'peak'
          ? baseRate * peakMultiplier
          : band === 'off_peak'
            ? baseRate * offPeakDiscount
            : baseRate;

      const shiftFactor = band === 'peak' ? 1 - shiftPct / 100 - solarTrimPct / 100 : band === 'off_peak' ? 1 + shiftPct / 140 : 1;
      const optKwh = Math.max(0, baseKwh * shiftFactor);

      currentDailyCost += baseKwh * rate;
      optimizedDailyCost += optKwh * rate;
      if (band === 'peak') peakKwhMonthly += baseKwh * 30;

      return {
        hour: `${String(hour).padStart(2, '0')}:00`,
        Current: Number(baseKwh.toFixed(1)),
        Optimized: Number(optKwh.toFixed(1)),
        rate: Number(rate.toFixed(2)),
        band,
      };
    });

    const monthlyCurrentInr = Math.round(currentDailyCost * 30);
    const monthlyOptimizedInr = Math.round(optimizedDailyCost * 30);
    const monthlySavingInr = Math.max(0, monthlyCurrentInr - monthlyOptimizedInr);
    const annualSavingInr = monthlySavingInr * 12;
    const flatBillInr = Math.round(monthlyKwh * baseRate);
    const todPenaltyInr = Math.max(0, monthlyCurrentInr - flatBillInr);

    // Highest peak contributors
    const blockBreakdown = nonConcept
      .map((b) => {
        const kwh = logs
          .filter((l) => l.month === latestMonth && l.resource === 'electricity' && l.buildingId === b.id)
          .reduce((s, l) => s + l.value, 0) || b.baselineElectricityKwh;
        const estPeakShare = b.category === 'computer_lab' || b.category === 'science_lab' || b.category === 'admin' ? 0.52 : 0.36;
        const peakCost = Math.round(kwh * estPeakShare * baseRate * (peakMultiplier - 1));
        return {
          code: b.code,
          name: b.shortName,
          kwh: Math.round(kwh),
          peakSurchargeInr: peakCost,
          action:
            b.category === 'computer_lab'
              ? 'Pre-cool labs before 10 AM & schedule backups after 10 PM.'
              : b.category === 'hostel'
                ? 'Shift water-heating pumps & laundry cycles to off-peak night window.'
                : 'Stagger AC setpoints to 25°C during 10 AM–5 PM peak window.',
        };
      })
      .sort((a, b) => b.peakSurchargeInr - a.peakSurchargeInr)
      .slice(0, 5);

    return {
      monthlyKwh,
      peakKwhMonthly: Math.round(peakKwhMonthly),
      peakSharePct: monthlyKwh > 0 ? Math.round((peakKwhMonthly / monthlyKwh) * 100) : 0,
      monthlyCurrentInr,
      monthlyOptimizedInr,
      monthlySavingInr,
      annualSavingInr,
      todPenaltyInr,
      hourlyData,
      blockBreakdown,
    };
  }, [baseRate, buildings, latestMonth, logs, offPeakDiscount, peakMultiplier, shiftPct, solarTrimPct]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-[#52635b]">BESCOM-Style Time-of-Day Tariff Modeling · {latestMonth}</p>
        <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">Peak-Demand &amp; Tariff Optimizer</h1>
      </div>

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Projected Monthly Bill (ToD)</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{analysis.monthlyCurrentInr.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#b45309] mt-0.5 font-mono-tabular">
            Includes ₹{analysis.todPenaltyInr.toLocaleString()} peak surcharge
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Peak-Window Consumption</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#b45309] mt-1">
            {analysis.peakSharePct}%
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            {analysis.peakKwhMonthly.toLocaleString()} kWh (10:00–17:00)
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Optimized Monthly Bill</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            ₹{analysis.monthlyOptimizedInr.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#15803d] mt-0.5 inline-flex items-center gap-0.5 font-mono-tabular">
            <ArrowDownRight className="w-3.5 h-3.5" /> Save ₹{analysis.monthlySavingInr.toLocaleString()}/mo
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Annual Savings Opportunity</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#15803d] mt-1">
            ₹{analysis.annualSavingInr.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5">From load shifting + daytime solar</div>
        </div>
      </div>

      {/* Hourly Load Curve */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#1b4d3a]" />
            24-Hour Campus Load Profile (Current vs. Optimized kWh/hr)
          </h2>
          <div className="text-[11px] text-[#52635b]">
            Peak 10:00–17:00 (₹{(baseRate * peakMultiplier).toFixed(2)}/kWh) · Off-Peak 22:00–05:00 (₹{(baseRate * offPeakDiscount).toFixed(2)}/kWh)
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analysis.hourlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#52635b' }} interval={2} />
              <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
              <Tooltip />
              <Area type="monotone" dataKey="Current" stroke="#b45309" fill="#fef3c7" strokeWidth={2} />
              <Area type="monotone" dataKey="Optimized" stroke="#1b4d3a" fill="#bbf7d0" fillOpacity={0.65} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Sliders + Top Peak Blocks */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 text-xs">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-[#1b4d3a]" />
            Tariff &amp; Load-Shift Controls
          </h2>
          <label className="block space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-[#52635b]">Base Energy Tariff</span>
              <span className="font-mono-tabular">₹{baseRate.toFixed(2)} / kWh</span>
            </div>
            <input type="range" min={5} max={14} step={0.25} value={baseRate} onChange={(e) => setBaseRate(Number(e.target.value))} className="w-full accent-[#1b4d3a]" />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-[#52635b]">Peak-Hour Multiplier (10 AM–5 PM)</span>
              <span className="font-mono-tabular">{peakMultiplier.toFixed(2)}×</span>
            </div>
            <input type="range" min={1.05} max={1.8} step={0.05} value={peakMultiplier} onChange={(e) => setPeakMultiplier(Number(e.target.value))} className="w-full accent-[#b45309]" />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-[#52635b]">Off-Peak Discount (10 PM–5 AM)</span>
              <span className="font-mono-tabular">{Math.round((1 - offPeakDiscount) * 100)}% off</span>
            </div>
            <input type="range" min={0.6} max={0.95} step={0.02} value={offPeakDiscount} onChange={(e) => setOffPeakDiscount(Number(e.target.value))} className="w-full accent-[#0369a1]" />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-[#52635b]">Shift Peak Loads to Off-Peak</span>
              <span className="font-mono-tabular text-[#1b4d3a]">{shiftPct}%</span>
            </div>
            <input type="range" min={0} max={45} step={5} value={shiftPct} onChange={(e) => setShiftPct(Number(e.target.value))} className="w-full accent-[#1b4d3a]" />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-[#52635b]">Daytime Rooftop Solar Trim</span>
              <span className="font-mono-tabular text-[#15803d]">{solarTrimPct}%</span>
            </div>
            <input type="range" min={0} max={40} step={5} value={solarTrimPct} onChange={(e) => setSolarTrimPct(Number(e.target.value))} className="w-full accent-[#15803d]" />
          </label>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#b45309]" />
            Top Peak-Surcharge Blocks &amp; Schedule Fixes
          </h2>
          <div className="divide-y divide-[#edf2ee]">
            {analysis.blockBreakdown.map((b) => (
              <div key={b.code} className="py-3 flex items-start justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-[#10201a]">
                    {b.code} · {b.name}
                  </div>
                  <div className="text-[#52635b]">{b.action}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-tabular font-bold text-[#b45309]">₹{b.peakSurchargeInr.toLocaleString()}/mo</div>
                  <div className="font-mono-tabular text-[11px] text-[#52635b]">{b.kwh.toLocaleString()} kWh</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
