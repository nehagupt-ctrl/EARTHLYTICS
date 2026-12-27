import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CalendarRange, TrendingUp, Zap, Droplets, Recycle } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { buildBuildingForecast } from '../../lib/advancedAnalytics';
import type { ResourceType } from '../../types/earthlytics';

export function ForecastingView() {
  const { buildings, logs, settings, setActiveModule } = useEarthlytics();
  const realBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(
    realBuildings[0]?.id ?? 'cpl'
  );
  const [resource, setResource] = useState<ResourceType>('electricity');
  const [horizonMonths, setHorizonMonths] = useState<number>(3);
  const [heatwaveBumpPct, setHeatwaveBumpPct] = useState<number>(0);
  const [occupancyShiftPct, setOccupancyShiftPct] = useState<number>(0);

  const selectedBuilding =
    realBuildings.find((b) => b.id === selectedBuildingId) ?? realBuildings[0];

  const forecast = useMemo(() => {
    if (!selectedBuilding) return null;
    return buildBuildingForecast({
      building: selectedBuilding,
      logs,
      resource,
      settings,
      horizonMonths,
      heatwaveBumpPct,
      occupancyShiftPct,
    });
  }, [selectedBuilding, logs, resource, settings, horizonMonths, heatwaveBumpPct, occupancyShiftPct]);

  const campusRiskList = useMemo(
    () =>
      realBuildings
        .map((b) =>
          buildBuildingForecast({
            building: b,
            logs,
            resource,
            settings,
            horizonMonths: 3,
            heatwaveBumpPct,
            occupancyShiftPct,
          })
        )
        .sort((a, b) => {
          const rank = { high: 2, elevated: 1, low: 0 };
          return rank[b.slabRisk] - rank[a.slabRisk] || b.slopePerMonth - a.slopePerMonth;
        }),
    [realBuildings, logs, resource, settings, heatwaveBumpPct, occupancyShiftPct]
  );

  const chartData = useMemo(() => {
    if (!forecast) return [];
    return forecast.points.map((pt) => ({
      ...pt,
      bandLow: pt.isForecast ? pt.p10 : null,
      bandRange: pt.isForecast ? Math.max(0, pt.p90 - pt.p10) : null,
      forecastLine: pt.isForecast ? pt.p50 : null,
    }));
  }, [forecast]);

  if (!forecast || !selectedBuilding) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
            Early-Warning Time-Series Model
          </div>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">
            Predictive Forecasting &amp; Breach Warnings
          </h1>
          <p className="text-xs text-[#52635b] mt-1 max-w-2xl">
            30/60/90-day projections with P10–P90 confidence intervals, weighted by Bengaluru summer cooling peaks and monsoon rainfall shifts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['electricity', 'water', 'waste'] as ResourceType[]).map((res) => {
            const Icon = res === 'electricity' ? Zap : res === 'water' ? Droplets : Recycle;
            const active = resource === res;
            return (
              <button
                key={res}
                type="button"
                onClick={() => setResource(res)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer capitalize ${
                  active
                    ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                    : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {res}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-[11px] font-semibold text-[#52635b] mb-1">Building Block</label>
          <select
            value={selectedBuildingId}
            onChange={(e) => setSelectedBuildingId(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
          >
            {realBuildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.shortName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#52635b] mb-1">
            Forecast Horizon: <span className="font-mono-tabular text-[#10201a]">{horizonMonths * 30} days</span>
          </label>
          <div className="flex gap-1.5">
            {[1, 2, 3, 6].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizonMonths(h)}
                className={`flex-1 py-2 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                  horizonMonths === h
                    ? 'bg-[#1b4d3a] text-white border-[#1b4d3a]'
                    : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc]'
                }`}
              >
                {h}M
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#52635b] mb-1">
            Heatwave / Weather Stress:{' '}
            <span className="font-mono-tabular text-[#10201a]">{heatwaveBumpPct >= 0 ? '+' : ''}{heatwaveBumpPct}%</span>
          </label>
          <input
            type="range"
            min={-15}
            max={25}
            value={heatwaveBumpPct}
            onChange={(e) => setHeatwaveBumpPct(Number(e.target.value))}
            className="w-full accent-[#1b4d3a]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#52635b] mb-1">
            Occupancy Shift:{' '}
            <span className="font-mono-tabular text-[#10201a]">{occupancyShiftPct >= 0 ? '+' : ''}{occupancyShiftPct}%</span>
          </label>
          <input
            type="range"
            min={-30}
            max={30}
            value={occupancyShiftPct}
            onChange={(e) => setOccupancyShiftPct(Number(e.target.value))}
            className="w-full accent-[#1b4d3a]"
          />
        </div>
      </div>

      {/* Warning banner */}
      {forecast.breachWarning && (
        <div
          className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
            forecast.slabRisk === 'high'
              ? 'bg-[#fee2e2] border-[#fca5a5] text-[#7f1d1d]'
              : 'bg-[#fef9e7] border-[#e6ad3a]/70 text-[#4a3208]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold uppercase tracking-wide mr-2">
                {forecast.slabRisk === 'high' ? 'Pre-Bill Breach Alert' : 'Elevated Trend'}
              </span>
              {forecast.breachWarning}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('fault_tree')}
            className="px-3 py-1.5 rounded-lg bg-[#10201a] text-[#facc15] font-semibold hover:bg-[#1b4d3a] cursor-pointer"
          >
            Run Root-Cause Check
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Latest Recorded</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {forecast.latestValue.toLocaleString()} <span className="text-xs text-[#52635b]">{forecast.unit}</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">Avg: {forecast.avgHistorical.toLocaleString()} {forecast.unit}</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">90-Day Projected Total</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {forecast.projected90dTotal.toLocaleString()} <span className="text-xs text-[#52635b]">{forecast.unit}</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 inline-flex items-center gap-1">
            <TrendingUp className="w-3 h-3" /> Trend {forecast.slopePerMonth >= 0 ? '+' : ''}{forecast.slopePerMonth} {forecast.unit}/mo
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Est. Next-Month Bill</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{forecast.projectedNextMonthCostInr.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">At active tariff assumptions</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Breach Risk Tier</div>
          <div
            className={`text-xl font-bold mt-1 uppercase ${
              forecast.slabRisk === 'high'
                ? 'text-[#a63d32]'
                : forecast.slabRisk === 'elevated'
                  ? 'text-[#b47a10]'
                  : 'text-[#1b4d3a]'
            }`}
          >
            {forecast.slabRisk}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 inline-flex items-center gap-1">
            <CalendarRange className="w-3 h-3" /> Bengaluru seasonal model
          </div>
        </div>
      </div>

      {/* Forecast Chart */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-[#10201a]">
            {selectedBuilding.code} · {selectedBuilding.name} ({resource.toUpperCase()}) — Actuals vs P10–P90 Forecast Band
          </h2>
          <div className="flex items-center gap-4 text-[11px] text-[#52635b]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#1b4d3a] inline-block" /> Actual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#d99b26] inline-block" /> P50 Forecast
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 bg-[#d99b26]/25 rounded-sm inline-block" /> P10–P90 Band
            </span>
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#52635b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
              <Tooltip
                formatter={(val: unknown, name: unknown) => [
                  `${Number(val ?? 0).toLocaleString()} ${forecast.unit}`,
                  String(name),
                ]}
              />
              <Area
                type="monotone"
                dataKey="bandLow"
                stackId="ci"
                stroke="none"
                fill="transparent"
                legendType="none"
                name="Lower Base"
              />
              <Area
                type="monotone"
                dataKey="bandRange"
                stackId="ci"
                stroke="none"
                fill="#d99b26"
                fillOpacity={0.22}
                name="P10–P90 Spread"
              />
              <Line
                type="monotone"
                dataKey="actual"
                stroke="#1b4d3a"
                strokeWidth={2.5}
                dot={{ r: 3.5 }}
                name="Actual"
              />
              <Line
                type="monotone"
                dataKey="forecastLine"
                stroke="#d99b26"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={{ r: 4, fill: '#d99b26' }}
                name="P50 Forecast"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Campus Risk Watchlist Table */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#d9e2dc] bg-[#f6f8f5]">
          <h2 className="text-sm font-bold text-[#10201a]">Campus-Wide 90-Day Breach Watchlist</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#f6f8f5] text-[#52635b] border-b border-[#d9e2dc]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Building</th>
                <th className="px-4 py-2.5 font-semibold text-right">Latest</th>
                <th className="px-4 py-2.5 font-semibold text-right">Monthly Slope</th>
                <th className="px-4 py-2.5 font-semibold text-right">90-Day Total</th>
                <th className="px-4 py-2.5 font-semibold text-right">Next-Mo Cost</th>
                <th className="px-4 py-2.5 font-semibold text-center">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {campusRiskList.map((row) => (
                <tr
                  key={row.buildingId}
                  onClick={() => setSelectedBuildingId(row.buildingId)}
                  className={`cursor-pointer hover:bg-[#f6f8f5] ${
                    row.buildingId === selectedBuildingId ? 'bg-[#eef6f1]' : ''
                  }`}
                >
                  <td className="px-4 py-2.5 font-semibold text-[#10201a]">
                    <span className="font-mono-tabular text-[#1b4d3a] mr-1.5">{row.buildingCode}</span>
                    {row.buildingName}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular">
                    {row.latestValue.toLocaleString()} {row.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular">
                    {row.slopePerMonth >= 0 ? '+' : ''}
                    {row.slopePerMonth.toLocaleString()} {row.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular font-semibold">
                    {row.projected90dTotal.toLocaleString()} {row.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular">
                    ₹{row.projectedNextMonthCostInr.toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                        row.slabRisk === 'high'
                          ? 'bg-[#fee2e2] text-[#a63d32]'
                          : row.slabRisk === 'elevated'
                            ? 'bg-[#fef9e7] text-[#9c6b12]'
                            : 'bg-[#eef6f1] text-[#1b4d3a]'
                      }`}
                    >
                      {row.slabRisk}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
