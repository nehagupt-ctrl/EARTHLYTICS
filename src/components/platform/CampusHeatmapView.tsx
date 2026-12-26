import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Box,
  Building2,
  Droplets,
  Flame,
  Minus,
  Recycle,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type { ResourceType } from '../../types/earthlytics';

type BasisMode = 'area' | 'occupant';

const RESOURCE_META: Record<
  ResourceType,
  { label: string; unit: string; areaUnit: string; occUnit: string; colorHigh: string; colorLow: string }
> = {
  electricity: {
    label: 'Electricity',
    unit: 'kWh',
    areaUnit: 'kWh/m²',
    occUnit: 'kWh/occ',
    colorHigh: '#c2410c',
    colorLow: '#1b4d3a',
  },
  water: {
    label: 'Water',
    unit: 'kL',
    areaUnit: 'kL/100m²',
    occUnit: 'kL/occ',
    colorHigh: '#0369a1',
    colorLow: '#0f766e',
  },
  waste: {
    label: 'Waste',
    unit: 'kg',
    areaUnit: 'kg/100m²',
    occUnit: 'kg/occ',
    colorHigh: '#b45309',
    colorLow: '#15803d',
  },
};

function heatColor(ratio: number): { bg: string; border: string; text: string; bar: string } {
  if (ratio >= 0.78) {
    return { bg: 'bg-[#fef2f2]', border: 'border-[#f5b4b1]', text: 'text-[#991b1b]', bar: 'bg-[#dc2626]' };
  }
  if (ratio >= 0.52) {
    return { bg: 'bg-[#fffbeb]', border: 'border-[#fcd34d]', text: 'text-[#92400e]', bar: 'bg-[#d97706]' };
  }
  if (ratio >= 0.28) {
    return { bg: 'bg-[#f0fdf4]', border: 'border-[#bbf7d0]', text: 'text-[#166534]', bar: 'bg-[#16a34a]' };
  }
  return { bg: 'bg-[#ecfdf5]', border: 'border-[#a7f3d0]', text: 'text-[#065f46]', bar: 'bg-[#059669]' };
}

export function CampusHeatmapView() {
  const { buildings, logs, setActiveModule, setSelectedBuildingId } = useEarthlytics();

  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const months = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort(),
    [logs]
  );

  const [resource, setResource] = useState<ResourceType>('electricity');
  const [basis, setBasis] = useState<BasisMode>('area');
  const [targetMonth, setTargetMonth] = useState<string>(() => months[months.length - 1] || '2026-12');
  const [baselineMonth, setBaselineMonth] = useState<string>(() =>
    months.length > 1 ? months[months.length - 2] : months[0] || '2026-11'
  );
  const [selectedId, setSelectedId] = useState<string>(() => nonConcept[0]?.id || 'adm');

  const effectiveTarget = months.includes(targetMonth) ? targetMonth : months[months.length - 1] || '2026-12';
  const effectiveBaseline = months.includes(baselineMonth)
    ? baselineMonth
    : months.length > 1
      ? months[months.length - 2]
      : effectiveTarget;

  const tiles = useMemo(() => {
    const raw = nonConcept.map((b) => {
      const targetVal = logs
        .filter((l) => l.buildingId === b.id && l.resource === resource && l.month === effectiveTarget)
        .reduce((s, l) => s + l.value, 0);
      const baseVal = logs
        .filter((l) => l.buildingId === b.id && l.resource === resource && l.month === effectiveBaseline)
        .reduce((s, l) => s + l.value, 0);

      const fallbackBase =
        resource === 'electricity'
          ? b.baselineElectricityKwh
          : resource === 'water'
            ? b.baselineWaterKl
            : b.baselineWasteKg;

      const tRaw = targetVal > 0 ? targetVal : fallbackBase;
      const bRaw = baseVal > 0 ? baseVal : fallbackBase;

      const divisor =
        basis === 'area'
          ? resource === 'electricity'
            ? Math.max(1, b.floorAreaSqm)
            : Math.max(1, b.floorAreaSqm / 100)
          : Math.max(1, b.occupancy);

      const targetIntensity = Number((tRaw / divisor).toFixed(2));
      const baseIntensity = Number((bRaw / divisor).toFixed(2));
      const deltaPct = bRaw > 0 ? Number((((tRaw - bRaw) / bRaw) * 100).toFixed(1)) : 0;

      return {
        building: b,
        targetTotal: Math.round(tRaw),
        baselineTotal: Math.round(bRaw),
        targetIntensity,
        baseIntensity,
        deltaPct,
      };
    });

    const maxInt = Math.max(0.01, ...raw.map((r) => r.targetIntensity));
    return raw
      .map((r) => ({ ...r, ratio: Math.min(1, r.targetIntensity / maxInt) }))
      .sort((a, b) => b.targetIntensity - a.targetIntensity);
  }, [basis, effectiveBaseline, effectiveTarget, logs, nonConcept, resource]);

  const activeTile = tiles.find((t) => t.building.id === selectedId) ?? tiles[0];

  const totals = useMemo(() => {
    const tSum = tiles.reduce((s, t) => s + t.targetTotal, 0);
    const bSum = tiles.reduce((s, t) => s + t.baselineTotal, 0);
    const pct = bSum > 0 ? Number((((tSum - bSum) / bSum) * 100).toFixed(1)) : 0;
    const risers = tiles.filter((t) => t.deltaPct > 2).length;
    const savers = tiles.filter((t) => t.deltaPct < -2).length;
    return { tSum, bSum, pct, risers, savers };
  }, [tiles]);

  const chartData = useMemo(
    () =>
      tiles.map((t) => ({
        code: t.building.code,
        Baseline: t.baselineTotal,
        Target: t.targetTotal,
      })),
    [tiles]
  );

  const meta = RESOURCE_META[resource];
  const intensityUnit = basis === 'area' ? meta.areaUnit : meta.occUnit;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#52635b]">Spatial Intensity Explorer · Month-over-Month</p>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">Campus Heatmap &amp; Comparison</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-[#edf2ee] border border-[#d9e2dc]">
            {([
              { id: 'electricity' as const, label: 'Power', icon: Zap },
              { id: 'water' as const, label: 'Water', icon: Droplets },
              { id: 'waste' as const, label: 'Waste', icon: Recycle },
            ]).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setResource(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    resource === item.id
                      ? 'bg-[#1b4d3a] text-[#facc15]'
                      : 'text-[#52635b] hover:text-[#10201a]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Normalization basis"
            value={basis}
            onChange={(e) => setBasis(e.target.value as BasisMode)}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg text-[#10201a]"
          >
            <option value="area">By floor area</option>
            <option value="occupant">By occupant</option>
          </select>
        </div>
      </div>

      {/* Month Picker Bar */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 text-[#52635b] font-semibold">
            Baseline
            <select
              value={effectiveBaseline}
              onChange={(e) => setBaselineMonth(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] font-mono-tabular text-[#10201a]"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <ArrowRight className="w-4 h-4 text-[#9db0a5]" />
          <label className="flex items-center gap-2 text-[#52635b] font-semibold">
            Target
            <select
              value={effectiveTarget}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] font-mono-tabular text-[#10201a]"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div>
            <span className="text-[#52635b]">Campus delta: </span>
            <span
              className={`font-mono-tabular font-bold ${
                totals.pct > 0 ? 'text-[#b91c1c]' : totals.pct < 0 ? 'text-[#15803d]' : 'text-[#52635b]'
              }`}
            >
              {totals.pct > 0 ? '+' : ''}
              {totals.pct}%
            </span>
          </div>
          <div className="text-[#52635b]">
            <span className="font-mono-tabular font-bold text-[#b91c1c]">{totals.risers}</span> rising ·{' '}
            <span className="font-mono-tabular font-bold text-[#15803d]">{totals.savers}</span> reduced
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">{meta.label} Total ({effectiveTarget})</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {totals.tSum.toLocaleString()} <span className="text-sm font-medium text-[#52635b]">{meta.unit}</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            vs {totals.bSum.toLocaleString()} {meta.unit} in {effectiveBaseline}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Highest Intensity Block</div>
          <div className="text-lg font-bold text-[#10201a] mt-1 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-[#dc2626]" />
            {tiles[0]?.building.shortName || '—'}
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            {tiles[0]?.targetIntensity ?? 0} {intensityUnit}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Lowest Intensity Block</div>
          <div className="text-lg font-bold text-[#10201a] mt-1">
            {tiles[tiles.length - 1]?.building.shortName || '—'}
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            {tiles[tiles.length - 1]?.targetIntensity ?? 0} {intensityUnit}
          </div>
        </div>
      </div>

      {/* Heatmap Grid + Quick-Jump Inspector */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#10201a]">
              Building Intensity Grid ({intensityUnit})
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-[#52635b]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#059669]" /> Low
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#16a34a]" /> Moderate
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#d97706]" /> Elevated
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#dc2626]" /> Hotspot
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
            {tiles.map((t) => {
              const tone = heatColor(t.ratio);
              const isSelected = activeTile?.building.id === t.building.id;
              return (
                <button
                  key={t.building.id}
                  type="button"
                  onClick={() => setSelectedId(t.building.id)}
                  className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${tone.bg} ${
                    isSelected ? 'border-[#10201a] ring-2 ring-[#10201a]/15' : tone.border
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#10201a]">{t.building.code}</span>
                    <span
                      className={`inline-flex items-center gap-0.5 font-mono-tabular text-[11px] font-bold ${
                        t.deltaPct > 0.5
                          ? 'text-[#b91c1c]'
                          : t.deltaPct < -0.5
                            ? 'text-[#15803d]'
                            : 'text-[#52635b]'
                      }`}
                    >
                      {t.deltaPct > 0.5 ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : t.deltaPct < -0.5 ? (
                        <ArrowDownRight className="w-3 h-3" />
                      ) : (
                        <Minus className="w-3 h-3" />
                      )}
                      {t.deltaPct > 0 ? '+' : ''}
                      {t.deltaPct}%
                    </span>
                  </div>
                  <div className="text-[11px] text-[#3b5146] truncate mt-0.5">{t.building.shortName}</div>
                  <div className={`font-mono-tabular text-lg font-bold mt-2 ${tone.text}`}>
                    {t.targetIntensity}
                    <span className="text-[10px] font-medium ml-1">{intensityUnit}</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                    <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${Math.max(8, t.ratio * 100)}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Building Inspector */}
        {activeTile && (
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div>
                <div className="text-[11px] font-semibold text-[#52635b]">{activeTile.building.code} · {activeTile.building.floors} floors</div>
                <h3 className="text-base font-bold text-[#10201a] mt-0.5">{activeTile.building.name}</h3>
                <p className="text-xs text-[#52635b] mt-1">{activeTile.building.description}</p>
              </div>

              <div className="divide-y divide-[#edf2ee] text-xs border-y border-[#edf2ee]">
                <div className="py-2 flex justify-between">
                  <span className="text-[#52635b]">Baseline ({effectiveBaseline})</span>
                  <span className="font-mono-tabular font-semibold text-[#10201a]">
                    {activeTile.baselineTotal.toLocaleString()} {meta.unit}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#52635b]">Target ({effectiveTarget})</span>
                  <span className="font-mono-tabular font-semibold text-[#10201a]">
                    {activeTile.targetTotal.toLocaleString()} {meta.unit}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#52635b]">Intensity ({intensityUnit})</span>
                  <span className="font-mono-tabular font-semibold text-[#10201a]">
                    {activeTile.baseIntensity} → {activeTile.targetIntensity}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#52635b]">Floor Area / Occupants</span>
                  <span className="font-mono-tabular font-semibold text-[#10201a]">
                    {activeTile.building.floorAreaSqm.toLocaleString()} m² · {activeTile.building.occupancy}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedBuildingId(activeTile.building.id);
                  setActiveModule('buildings');
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                Inspect in Building Management
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedBuildingId(activeTile.building.id);
                  setActiveModule('campus_3d');
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
              >
                <Box className="w-3.5 h-3.5" />
                Open in 3D Campus Twin
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Grouped Bar Comparison */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <h2 className="text-sm font-bold text-[#10201a] mb-3">
          {meta.label} Comparison: {effectiveBaseline} vs {effectiveTarget} ({meta.unit})
        </h2>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Baseline" name={effectiveBaseline} fill="#9db0a5" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Target" name={effectiveTarget} fill="#1b4d3a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
