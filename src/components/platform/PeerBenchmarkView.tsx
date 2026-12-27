import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Layers, Sparkles } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computePeerBenchmarks } from '../../lib/advancedAnalytics';

export function PeerBenchmarkView() {
  const { buildings, logs, setSelectedBuildingId } = useEarthlytics();
  const [cohortFilter, setCohortFilter] = useState<string>('all');
  const [metric, setMetric] = useState<'euiKwhPerSqm' | 'waterKlPerPerson' | 'wasteKgPerPerson'>('euiKwhPerSqm');

  const rows = useMemo(() => computePeerBenchmarks(buildings, logs), [buildings, logs]);
  const cohorts = useMemo(() => ['all', ...Array.from(new Set(rows.map((r) => r.cohort)))], [rows]);

  const filtered = useMemo(
    () => (cohortFilter === 'all' ? rows : rows.filter((r) => r.cohort === cohortFilter)),
    [rows, cohortFilter]
  );

  const outliersCount = rows.filter((r) => r.cluster === 'outlier').length;
  const watchlistCount = rows.filter((r) => r.cluster === 'watchlist').length;
  const optimalCount = rows.filter((r) => r.cluster === 'optimal').length;

  const metricLabel =
    metric === 'euiKwhPerSqm'
      ? 'EUI (kWh / m²)'
      : metric === 'waterKlPerPerson'
        ? 'Water Intensity (kL / person)'
        : 'Waste Intensity (kg / person)';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
            Normalized Efficiency Intelligence
          </div>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">
            Anomaly Clustering &amp; Peer Benchmarking
          </h1>
          <p className="text-xs text-[#52635b] mt-1 max-w-2xl">
            Rank blocks fairly by floor area and occupancy intensity (EUI, kL/person, kg/person) using composite z-scores instead of raw consumption totals.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={cohortFilter}
            onChange={(e) => setCohortFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg text-[#10201a]"
          >
            {cohorts.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All Cohorts' : c}
              </option>
            ))}
          </select>
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value as typeof metric)}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg text-[#10201a]"
          >
            <option value="euiKwhPerSqm">EUI (kWh/m²)</option>
            <option value="waterKlPerPerson">Water (kL/person)</option>
            <option value="wasteKgPerPerson">Waste (kg/person)</option>
          </select>
        </div>
      </div>

      {/* Cluster Summary */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#b9d7c5] rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase text-[#1b4d3a]">Optimal Peers</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-0.5">{optimalCount}</div>
          </div>
          <Award className="w-6 h-6 text-[#1b4d3a]" />
        </div>
        <div className="bg-white border border-[#e6ad3a]/70 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase text-[#9c6b12]">Watchlist Cluster</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-0.5">{watchlistCount}</div>
          </div>
          <Layers className="w-6 h-6 text-[#b47a10]" />
        </div>
        <div className="bg-white border border-[#fca5a5] rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase text-[#a63d32]">Statistical Outliers</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-0.5">{outliersCount}</div>
          </div>
          <Sparkles className="w-6 h-6 text-[#a63d32]" />
        </div>
      </div>

      {/* Bar Chart */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <h2 className="text-sm font-bold text-[#10201a] mb-4">{metricLabel} by Cluster Classification</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filtered}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
              <Tooltip formatter={(val: unknown) => [Number(val ?? 0).toFixed(2), metricLabel]} />
              <Bar dataKey={metric} radius={[6, 6, 0, 0]}>
                {filtered.map((entry) => (
                  <Cell
                    key={entry.buildingId}
                    fill={
                      entry.cluster === 'outlier'
                        ? '#a63d32'
                        : entry.cluster === 'watchlist'
                          ? '#d99b26'
                          : '#1b4d3a'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#d9e2dc] bg-[#f6f8f5]">
          <h2 className="text-sm font-bold text-[#10201a]">Normalized Efficiency Leaderboard (Z-Score)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#f6f8f5] text-[#52635b] border-b border-[#d9e2dc]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Rank</th>
                <th className="px-4 py-2.5 font-semibold">Building</th>
                <th className="px-4 py-2.5 font-semibold">Cohort</th>
                <th className="px-4 py-2.5 font-semibold text-right">kWh/m²</th>
                <th className="px-4 py-2.5 font-semibold text-right">kL/person</th>
                <th className="px-4 py-2.5 font-semibold text-right">kg/person</th>
                <th className="px-4 py-2.5 font-semibold text-right">Z-Score</th>
                <th className="px-4 py-2.5 font-semibold text-center">Cluster</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {filtered.map((row) => (
                <tr
                  key={row.buildingId}
                  onClick={() => setSelectedBuildingId(row.buildingId)}
                  className="hover:bg-[#f6f8f5] cursor-pointer"
                >
                  <td className="px-4 py-2.5 font-mono-tabular font-bold text-[#1b4d3a]">#{row.rank}</td>
                  <td className="px-4 py-2.5 font-semibold text-[#10201a]">
                    <span className="font-mono-tabular text-[#52635b] mr-1.5">{row.code}</span>
                    {row.name}
                  </td>
                  <td className="px-4 py-2.5 text-[#52635b]">{row.cohort}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular">{row.euiKwhPerSqm.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular">{row.waterKlPerPerson.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular">{row.wasteKgPerPerson.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tabular font-semibold">
                    {row.compositeZScore >= 0 ? '+' : ''}{row.compositeZScore.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                        row.cluster === 'outlier'
                          ? 'bg-[#fee2e2] text-[#a63d32]'
                          : row.cluster === 'watchlist'
                            ? 'bg-[#fef9e7] text-[#9c6b12]'
                            : 'bg-[#eef6f1] text-[#1b4d3a]'
                      }`}
                    >
                      {row.cluster}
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
