import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Leaf, RotateCcw, TreePine } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

const CARBON_INPUTS_KEY = 'earthlytics_carbon_ledger_v1';

interface CarbonInputs {
  dieselLitersPerMonth: number;
  lpgKgPerMonth: number;
  busKmPerMonth: number;
  rooftopSolarKwhPerMonth: number;
  commuterCount: number;
  avgCommuteKmRoundTrip: number;
  paperReamsPerMonth: number;
  plannedTrees: number;
}

const DEFAULT_INPUTS: CarbonInputs = {
  dieselLitersPerMonth: 420,
  lpgKgPerMonth: 180,
  busKmPerMonth: 3600,
  rooftopSolarKwhPerMonth: 4800,
  commuterCount: 850,
  avgCommuteKmRoundTrip: 18,
  paperReamsPerMonth: 65,
  plannedTrees: 120,
};

// Standard emission factors (kg CO2e per unit)
const EF_DIESEL_PER_L = 2.68;
const EF_LPG_PER_KG = 2.98;
const EF_BUS_PER_KM = 0.82;
const EF_COMMUTE_PER_KM_MIXED = 0.085; // blended public transit / 2-wheeler / car
const EF_WASTE_LANDFILL_PER_KG = 0.52;
const EF_PAPER_PER_REAM = 2.3;
const TREE_ABSORB_KG_PER_YEAR = 21.7;

function loadInputs(): CarbonInputs {
  try {
    const raw = window.localStorage.getItem(CARBON_INPUTS_KEY);
    if (!raw) return DEFAULT_INPUTS;
    return { ...DEFAULT_INPUTS, ...(JSON.parse(raw) as Partial<CarbonInputs>) };
  } catch {
    return DEFAULT_INPUTS;
  }
}

export function CarbonLedgerView() {
  const { buildings, logs, settings, showToast } = useEarthlytics();
  const [inputs, setInputs] = useState<CarbonInputs>(loadInputs);

  useEffect(() => {
    try {
      window.localStorage.setItem(CARBON_INPUTS_KEY, JSON.stringify(inputs));
    } catch {
      // Ignore quota errors
    }
  }, [inputs]);

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const ledger = useMemo(() => {
    const nonConceptIds = new Set(buildings.filter((b) => !b.isConcept).map((b) => b.id));
    const totalOcc = Math.max(
      1,
      buildings.filter((b) => !b.isConcept).reduce((s, b) => s + b.occupancy, 0)
    );
    const monthlyElecKwh = logs
      .filter((l) => l.month === latestMonth && l.resource === 'electricity' && nonConceptIds.has(l.buildingId))
      .reduce((s, l) => s + l.value, 0);
    const monthlyWasteKg = logs
      .filter((l) => l.month === latestMonth && l.resource === 'waste' && nonConceptIds.has(l.buildingId))
      .reduce((s, l) => s + l.value, 0);

    // Annualized emissions in tonnes CO2e
    const scope1Diesel = (inputs.dieselLitersPerMonth * EF_DIESEL_PER_L * 12) / 1000;
    const scope1Lpg = (inputs.lpgKgPerMonth * EF_LPG_PER_KG * 12) / 1000;
    const scope1Bus = (inputs.busKmPerMonth * EF_BUS_PER_KM * 12) / 1000;
    const scope1Total = scope1Diesel + scope1Lpg + scope1Bus;

    const netGridKwh = Math.max(0, monthlyElecKwh - inputs.rooftopSolarKwhPerMonth);
    const scope2GridGross = (monthlyElecKwh * settings.gridEmissionFactorKgPerKwh * 12) / 1000;
    const scope2SolarAvoided = (inputs.rooftopSolarKwhPerMonth * settings.gridEmissionFactorKgPerKwh * 12) / 1000;
    const scope2Total = (netGridKwh * settings.gridEmissionFactorKgPerKwh * 12) / 1000;

    // Assume 200 academic commuting days/year
    const scope3Commute = (inputs.commuterCount * inputs.avgCommuteKmRoundTrip * 200 * EF_COMMUTE_PER_KM_MIXED) / 1000;
    const landfillShare = Math.max(0, 1 - settings.wasteRecyclingTargetPct / 100);
    const scope3Waste = (monthlyWasteKg * landfillShare * EF_WASTE_LANDFILL_PER_KG * 12) / 1000;
    const scope3Paper = (inputs.paperReamsPerMonth * EF_PAPER_PER_REAM * 12) / 1000;
    const scope3Total = scope3Commute + scope3Waste + scope3Paper;

    const grossAnnual = scope1Total + scope2Total + scope3Total;
    const treeOffsetTonnes = (inputs.plannedTrees * TREE_ABSORB_KG_PER_YEAR) / 1000;
    const netAnnual = Math.max(0, grossAnnual - treeOffsetTonnes);
    const perOccupantKg = Math.round((netAnnual * 1000) / totalOcc);
    const treesForNetZero = Math.ceil((grossAnnual * 1000) / TREE_ABSORB_KG_PER_YEAR);

    const breakdown = [
      { name: 'Grid Power (S2)', tonnes: Number(scope2Total.toFixed(1)), scope: 'Scope 2' },
      { name: 'Commuting (S3)', tonnes: Number(scope3Commute.toFixed(1)), scope: 'Scope 3' },
      { name: 'Campus Buses (S1)', tonnes: Number(scope1Bus.toFixed(1)), scope: 'Scope 1' },
      { name: 'Diesel Genset (S1)', tonnes: Number(scope1Diesel.toFixed(1)), scope: 'Scope 1' },
      { name: 'LPG Kitchen (S1)', tonnes: Number(scope1Lpg.toFixed(1)), scope: 'Scope 1' },
      { name: 'Landfill Waste (S3)', tonnes: Number(scope3Waste.toFixed(1)), scope: 'Scope 3' },
      { name: 'Paper Use (S3)', tonnes: Number(scope3Paper.toFixed(1)), scope: 'Scope 3' },
    ];

    const scopePie = [
      { name: 'Scope 1 (Direct Fuel)', value: Number(scope1Total.toFixed(1)), color: '#b45309' },
      { name: 'Scope 2 (Purchased Power)', value: Number(scope2Total.toFixed(1)), color: '#1b4d3a' },
      { name: 'Scope 3 (Value Chain)', value: Number(scope3Total.toFixed(1)), color: '#0369a1' },
    ];

    return {
      monthlyElecKwh,
      scope1Total: Number(scope1Total.toFixed(1)),
      scope2Total: Number(scope2Total.toFixed(1)),
      scope2GridGross: Number(scope2GridGross.toFixed(1)),
      scope2SolarAvoided: Number(scope2SolarAvoided.toFixed(1)),
      scope3Total: Number(scope3Total.toFixed(1)),
      grossAnnual: Number(grossAnnual.toFixed(1)),
      treeOffsetTonnes: Number(treeOffsetTonnes.toFixed(1)),
      netAnnual: Number(netAnnual.toFixed(1)),
      perOccupantKg,
      treesForNetZero,
      breakdown,
      scopePie,
    };
  }, [buildings, inputs, latestMonth, logs, settings.gridEmissionFactorKgPerKwh, settings.wasteRecyclingTargetPct]);

  const handleExportCsv = () => {
    const rows = [
      ['Source', 'Scope', 'Annual Emissions (tCO2e)'],
      ...ledger.breakdown.map((r) => [r.name, r.scope, r.tonnes]),
      ['Solar Offset Avoided', 'Credit', -ledger.scope2SolarAvoided],
      ['Planned Tree Offset', 'Offset', -ledger.treeOffsetTonnes],
      ['Net Annual Footprint', 'Total', ledger.netAnnual],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v)}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-scope123-ledger-${latestMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported Scope 1, 2 & 3 CSV ledger');
  };

  const setNum = (key: keyof CarbonInputs, value: string) => {
    const n = Math.max(0, Number(value) || 0);
    setInputs((prev) => ({ ...prev, [key]: n }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#52635b]">GHG Inventory · Annualized from {latestMonth}</p>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">Scope 1, 2 &amp; 3 Carbon Footprint Ledger</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInputs(DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Ledger CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Scope 1 · Direct Fuel</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#b45309] mt-1">
            {ledger.scope1Total} <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Diesel genset, LPG &amp; buses</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Scope 2 · Net Electricity</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {ledger.scope2Total} <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#15803d] mt-0.5 font-mono-tabular">
            Solar avoids {ledger.scope2SolarAvoided} t/yr
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Scope 3 · Value Chain</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#0369a1] mt-1">
            {ledger.scope3Total} <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Commute, landfill waste &amp; paper</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Net Annual Footprint</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {ledger.netAnnual} <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            {ledger.perOccupantKg} kg / occupant / yr
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-3">Share by Scope</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={ledger.scopePie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                  {ledger.scopePie.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => `${val ?? 0} tCO₂e`} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 text-xs mt-2">
            {ledger.scopePie.map((s) => (
              <div key={s.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#52635b]">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                  {s.name}
                </span>
                <span className="font-mono-tabular font-bold text-[#10201a]">{s.value} t</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-3">Emissions by Source (tCO₂e / year)</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ledger.breakdown} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis type="category" dataKey="name" width={122} tick={{ fontSize: 11, fill: '#10201a' }} />
                <Tooltip formatter={(val) => `${val ?? 0} tCO₂e`} />
                <Bar dataKey="tonnes" fill="#1b4d3a" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Inputs + Offset Planner */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <Leaf className="w-4 h-4 text-[#1b4d3a]" />
            Activity Data Inputs (Monthly / Academic Year)
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#52635b] font-semibold block">Diesel Generator (L/mo)</span>
              <input type="number" value={inputs.dieselLitersPerMonth} onChange={(e) => setNum('dieselLitersPerMonth', e.target.value)} className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </label>
            <label className="space-y-1">
              <span className="text-[#52635b] font-semibold block">LPG Kitchen Fuel (kg/mo)</span>
              <input type="number" value={inputs.lpgKgPerMonth} onChange={(e) => setNum('lpgKgPerMonth', e.target.value)} className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </label>
            <label className="space-y-1">
              <span className="text-[#52635b] font-semibold block">Campus Bus Travel (km/mo)</span>
              <input type="number" value={inputs.busKmPerMonth} onChange={(e) => setNum('busKmPerMonth', e.target.value)} className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </label>
            <label className="space-y-1">
              <span className="text-[#52635b] font-semibold block">Rooftop Solar Offset (kWh/mo)</span>
              <input type="number" value={inputs.rooftopSolarKwhPerMonth} onChange={(e) => setNum('rooftopSolarKwhPerMonth', e.target.value)} className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </label>
            <label className="space-y-1">
              <span className="text-[#52635b] font-semibold block">Daily Commuters</span>
              <input type="number" value={inputs.commuterCount} onChange={(e) => setNum('commuterCount', e.target.value)} className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </label>
            <label className="space-y-1">
              <span className="text-[#52635b] font-semibold block">Avg Commute (km round-trip)</span>
              <input type="number" value={inputs.avgCommuteKmRoundTrip} onChange={(e) => setNum('avgCommuteKmRoundTrip', e.target.value)} className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </label>
            <label className="space-y-1">
              <span className="text-[#52635b] font-semibold block">Paper Usage (reams/mo)</span>
              <input type="number" value={inputs.paperReamsPerMonth} onChange={(e) => setNum('paperReamsPerMonth', e.target.value)} className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </label>
          </div>
          <p className="text-[11px] text-[#52635b]">
            Grid power ({ledger.monthlyElecKwh.toLocaleString()} kWh/mo) and waste totals are pulled live from your {latestMonth} campus audit logs using grid factor {settings.gridEmissionFactorKgPerKwh} kg CO₂e/kWh.
          </p>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <TreePine className="w-4 h-4 text-[#15803d]" />
            Offset &amp; Plantation Planner
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between font-semibold">
              <span className="text-[#52635b]">Mature Trees Planted</span>
              <span className="font-mono-tabular text-[#10201a]">{inputs.plannedTrees.toLocaleString()} trees</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(1000, ledger.treesForNetZero)}
              step={20}
              value={inputs.plannedTrees}
              onChange={(e) => setNum('plannedTrees', e.target.value)}
              className="w-full accent-[#1b4d3a]"
            />
          </div>
          <div className="divide-y divide-[#edf2ee] text-xs border-y border-[#edf2ee]">
            <div className="py-2 flex justify-between">
              <span className="text-[#52635b]">Gross annual emissions</span>
              <span className="font-mono-tabular font-semibold">{ledger.grossAnnual} tCO₂e</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-[#52635b]">Tree sink offset</span>
              <span className="font-mono-tabular font-semibold text-[#15803d]">-{ledger.treeOffsetTonnes} tCO₂e</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-[#52635b]">Trees needed for net-zero</span>
              <span className="font-mono-tabular font-bold text-[#10201a]">{ledger.treesForNetZero.toLocaleString()}</span>
            </div>
          </div>
          <p className="text-[11px] text-[#52635b]">
            Uses 21.7 kg CO₂/tree/year sequestration estimate. Combine offsets with Scope 2 solar expansion for real zero-carbon cuts.
          </p>
        </div>
      </div>
    </div>
  );
}
