import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from 'recharts';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeNetZeroScenario } from '../../lib/campusUpgrades';

export function NetZeroSimulatorPanel() {
  const { logs, auditAssumptions } = useEarthlytics();

  const [ledRetrofitPct, setLedRetrofitPct] = useState(60);
  const [solarOffsetPct, setSolarOffsetPct] = useState(35);
  const [aeratorWaterCutPct, setAeratorWaterCutPct] = useState(20);
  const [compostDiversionPct, setCompostDiversionPct] = useState(65);
  const [acSetpointDeltaC, setAcSetpointDeltaC] = useState(2);

  const annualizedTotals = useMemo(() => {
    const months = [...new Set(logs.map((l) => l.month))].sort();
    const latest = months[months.length - 1] || '2026-12';
    const latestLogs = logs.filter((l) => l.month === latest);
    const e = latestLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
    const w = latestLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
    const s = latestLogs.filter((l) => l.resource === 'waste').reduce((sum, l) => sum + l.value, 0);
    return {
      annualElectricityKwh: Math.round(e * 12),
      annualWaterKl: Math.round(w * 12),
      annualWasteKg: Math.round(s * 12),
    };
  }, [logs]);

  const result = useMemo(
    () =>
      computeNetZeroScenario({
        ...annualizedTotals,
        ledRetrofitPct,
        solarOffsetPct,
        aeratorWaterCutPct,
        compostDiversionPct,
        acSetpointDeltaC,
        assumptions: auditAssumptions,
      }),
    [
      annualizedTotals,
      ledRetrofitPct,
      solarOffsetPct,
      aeratorWaterCutPct,
      compostDiversionPct,
      acSetpointDeltaC,
      auditAssumptions,
    ]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">What-If Budget &amp; Net-Zero Simulator</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Adjust conservation levers to model 1-year and 5-year rupee savings, capital payback, and campus CO₂ reduction.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLedRetrofitPct(60);
            setSolarOffsetPct(35);
            setAeratorWaterCutPct(20);
            setCompostDiversionPct(65);
            setAcSetpointDeltaC(2);
          }}
          className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
        >
          Reset Scenario
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        {/* Sliders */}
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-5 text-xs">
          <h2 className="text-sm font-bold text-[#10201a]">Conservation Levers</h2>

          <div>
            <div className="flex justify-between font-semibold text-[#52635b] mb-1">
              <label htmlFor="nz-led">LED &amp; Motion Sensor Retrofit</label>
              <span className="font-mono-tabular text-[#10201a]">{ledRetrofitPct}%</span>
            </div>
            <input
              id="nz-led"
              type="range"
              min={0}
              max={100}
              step={5}
              value={ledRetrofitPct}
              onChange={(e) => setLedRetrofitPct(Number(e.target.value))}
              className="w-full accent-[#1b4d3a]"
            />
          </div>

          <div>
            <div className="flex justify-between font-semibold text-[#52635b] mb-1">
              <label htmlFor="nz-ac">Evening AC Setback (+°C)</label>
              <span className="font-mono-tabular text-[#10201a]">+{acSetpointDeltaC}°C</span>
            </div>
            <input
              id="nz-ac"
              type="range"
              min={0}
              max={4}
              step={0.5}
              value={acSetpointDeltaC}
              onChange={(e) => setAcSetpointDeltaC(Number(e.target.value))}
              className="w-full accent-[#1b4d3a]"
            />
          </div>

          <div>
            <div className="flex justify-between font-semibold text-[#52635b] mb-1">
              <label htmlFor="nz-solar">Rooftop Solar Offset</label>
              <span className="font-mono-tabular text-[#10201a]">{solarOffsetPct}%</span>
            </div>
            <input
              id="nz-solar"
              type="range"
              min={0}
              max={100}
              step={5}
              value={solarOffsetPct}
              onChange={(e) => setSolarOffsetPct(Number(e.target.value))}
              className="w-full accent-[#d99b26]"
            />
          </div>

          <div>
            <div className="flex justify-between font-semibold text-[#52635b] mb-1">
              <label htmlFor="nz-water">Low-Flow Aerators &amp; Leak Fixes</label>
              <span className="font-mono-tabular text-[#10201a]">{aeratorWaterCutPct}%</span>
            </div>
            <input
              id="nz-water"
              type="range"
              min={0}
              max={50}
              step={5}
              value={aeratorWaterCutPct}
              onChange={(e) => setAeratorWaterCutPct(Number(e.target.value))}
              className="w-full accent-[#145b68]"
            />
          </div>

          <div>
            <div className="flex justify-between font-semibold text-[#52635b] mb-1">
              <label htmlFor="nz-compost">Wet Waste to Bio/Vermi-Compost</label>
              <span className="font-mono-tabular text-[#10201a]">{compostDiversionPct}%</span>
            </div>
            <input
              id="nz-compost"
              type="range"
              min={0}
              max={100}
              step={5}
              value={compostDiversionPct}
              onChange={(e) => setCompostDiversionPct(Number(e.target.value))}
              className="w-full accent-[#1b4d3a]"
            />
          </div>
        </section>

        {/* Outputs & Chart */}
        <section className="lg:col-span-2 space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">Annual Savings</div>
              <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-1">
                ₹{(result.annualSavingsInr / 100000).toFixed(1)}L
              </div>
              <div className="text-[11px] font-mono-tabular text-[#52635b] mt-0.5">
                ₹{result.annualSavingsInr.toLocaleString()} / yr
              </div>
            </div>

            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">Estimated Budget</div>
              <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
                ₹{(result.estimatedCapexInr / 100000).toFixed(1)}L
              </div>
              <div className="text-[11px] text-[#52635b] mt-0.5">Upfront indicative capex</div>
            </div>

            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">Simple Payback</div>
              <div className="font-mono-tabular text-xl font-bold text-[#d99b26] mt-1">
                {result.paybackYears > 0 ? `${result.paybackYears} yrs` : '—'}
              </div>
              <div className="text-[11px] text-[#52635b] mt-0.5">4%/yr tariff escalation</div>
            </div>

            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">Net-Zero Progress</div>
              <div className="font-mono-tabular text-xl font-bold text-[#1b4d3a] mt-1">
                {result.netZeroProgressPct}%
              </div>
              <div className="text-[11px] font-mono-tabular text-[#52635b] mt-0.5">
                {(result.annualCo2SavedKg / 1000).toFixed(1)} t CO₂e cut/yr
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#10201a]">Campus Net-Zero Trajectory</span>
              <span className="font-mono-tabular text-[#52635b]">
                {(result.annualCo2SavedKg / 1000).toFixed(1)} / {(result.baselineAnnualCo2Kg / 1000).toFixed(1)} tonnes CO₂e/yr
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-[#edf2ee] overflow-hidden">
              <div
                className="h-full bg-[#1b4d3a] transition-all duration-200"
                style={{ width: `${result.netZeroProgressPct}%` }}
              />
            </div>
          </div>

          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#10201a] mb-4">5-Year Cumulative Savings vs. Net Cash Flow (₹)</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result.projection}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#52635b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#52635b' }}
                    tickFormatter={(v: number) =>
                      `${v < 0 ? '-' : ''}₹${(Math.abs(v) / 100000).toFixed(0)}L`
                    }
                  />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => {
                      const n = Number(val);
                      return [
                        `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString()}`,
                        String(name),
                      ];
                    }}
                  />
                  <Legend />
                  <ReferenceLine y={0} stroke="#52635b" />
                  <Bar dataKey="cumulativeSavingsInr" name="Cumulative Savings" fill="#1b4d3a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="netCashFlowInr" name="Net Cash Flow (after capex)" fill="#d99b26" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
