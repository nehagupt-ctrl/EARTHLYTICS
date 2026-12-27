import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Building2,
  Download,
  Globe2,
  Plus,
  Trophy,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import {
  CUSTOM_CAMPUS_STORAGE_KEY,
  loadCustomCampuses,
} from './GeneralCampusView';
import { GOV_CALCULATION_CONSTANTS } from '../../data/govReferences';
import type { CustomCampus } from '../../types/earthlytics';

type MetricKey = 'compositeScore' | 'epi' | 'lpcd' | 'carbonPerSqm' | 'tariff';
type BenchScope = 'portfolio' | 'blocks';

interface BenchRow {
  id: string;
  name: string;
  location: string;
  provenance: 'Live Audited' | 'Custom Workspace' | 'Reference Norm' | 'Block Meter';
  areaSqm: number;
  occupants: number;
  epi: number; // kWh / m2 / yr
  lpcd: number; // L / person / day
  wasteDiversionPct: number;
  tariffInr: number; // effective INR / kWh
  carbonPerSqm: number; // kg CO2e / m2 / yr
  compositeScore: number; // 0..100
}

function scoreCampus(m: {
  epi: number;
  lpcd: number;
  wasteDiversionPct: number;
  carbonPerSqm: number;
  tariffInr: number;
}): {
  energyScore: number;
  waterScore: number;
  wasteScore: number;
  carbonScore: number;
  tariffScore: number;
  compositeScore: number;
} {
  const energyScore = Math.max(15, Math.min(100, Math.round(125 - m.epi * 0.7)));
  const waterScore = Math.max(15, Math.min(100, Math.round(130 - m.lpcd * 0.85)));
  const wasteScore = Math.max(15, Math.min(100, Math.round(m.wasteDiversionPct)));
  const carbonScore = Math.max(15, Math.min(100, Math.round(120 - m.carbonPerSqm * 0.85)));
  const tariffScore = Math.max(15, Math.min(100, Math.round(135 - m.tariffInr * 6)));
  const compositeScore = Math.round(
    energyScore * 0.3 +
      waterScore * 0.25 +
      wasteScore * 0.15 +
      carbonScore * 0.2 +
      tariffScore * 0.1
  );
  return { energyScore, waterScore, wasteScore, carbonScore, tariffScore, compositeScore };
}

const REFERENCE_PEERS: Array<Omit<BenchRow, 'compositeScore'>> = [
  {
    id: 'ref-bee-ecbc',
    name: 'BEE ECBC+ Green Campus',
    location: 'India Benchmark Target',
    provenance: 'Reference Norm',
    areaSqm: 20000,
    occupants: 1800,
    epi: 58,
    lpcd: 42,
    wasteDiversionPct: 80,
    tariffInr: 7.4,
    carbonPerSqm: 38,
  },
  {
    id: 'ref-urban-college',
    name: 'Typical Tier-1 Urban College',
    location: 'Bengaluru Peer Avg.',
    provenance: 'Reference Norm',
    areaSqm: 18000,
    occupants: 1600,
    epi: 112,
    lpcd: 68,
    wasteDiversionPct: 42,
    tariffInr: 9.2,
    carbonPerSqm: 79,
  },
  {
    id: 'ref-residential-univ',
    name: 'Hostel-Heavy University',
    location: 'South India Norm',
    provenance: 'Reference Norm',
    areaSqm: 32000,
    occupants: 2400,
    epi: 94,
    lpcd: 118,
    wasteDiversionPct: 55,
    tariffInr: 8.6,
    carbonPerSqm: 67,
  },
];

const METRIC_META: Record<
  MetricKey,
  { label: string; unit: string; lowerIsBetter: boolean; targetLine: number; targetLabel: string }
> = {
  compositeScore: {
    label: 'Composite Green Score',
    unit: '/100',
    lowerIsBetter: false,
    targetLine: 75,
    targetLabel: 'Target 75',
  },
  epi: {
    label: 'Energy Intensity (EPI)',
    unit: 'kWh/m²/yr',
    lowerIsBetter: true,
    targetLine: 70,
    targetLabel: 'BEE ~70',
  },
  lpcd: {
    label: 'Water Intensity (LPCD)',
    unit: 'LPCD',
    lowerIsBetter: true,
    targetLine: GOV_CALCULATION_CONSTANTS.cpheeoDayCollegeLpcd,
    targetLabel: `IS 1172 (${GOV_CALCULATION_CONSTANTS.cpheeoDayCollegeLpcd})`,
  },
  carbonPerSqm: {
    label: 'Carbon Intensity',
    unit: 'kg CO₂e/m²/yr',
    lowerIsBetter: true,
    targetLine: 50,
    targetLabel: 'Target 50',
  },
  tariff: {
    label: 'Effective Tariff',
    unit: '₹/kWh',
    lowerIsBetter: true,
    targetLine: 8.2,
    targetLabel: '₹8.20',
  },
};

export function MultiCampusBenchmarkView() {
  const { buildings, logs, settings, auditAssumptions, showToast } = useEarthlytics();

  const [scope, setScope] = useState<BenchScope>('portfolio');
  const [metric, setMetric] = useState<MetricKey>('compositeScore');
  const [includePeers, setIncludePeers] = useState<boolean>(true);
  const [customCampuses, setCustomCampuses] = useState<CustomCampus[]>(loadCustomCampuses);
  const [selectedId, setSelectedId] = useState<string>('abbs-primary');

  // Quick add sister campus form
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCity, setNewCity] = useState('Bengaluru');
  const [newArea, setNewArea] = useState(12000);
  const [newOcc, setNewOcc] = useState(900);
  const [newKwhMo, setNewKwhMo] = useState(68000);
  const [newKlMo, setNewKlMo] = useState(1100);
  const [newTariff, setNewTariff] = useState(8.8);
  const [newWastePct, setNewWastePct] = useState(55);

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const abbsPrimaryRow = useMemo<BenchRow>(() => {
    const core = buildings.filter((b) => !b.isConcept);
    const coreIds = new Set(core.map((b) => b.id));
    const monthLogs = logs.filter((l) => l.month === latestMonth && coreIds.has(l.buildingId));
    const kwhMo = monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0);
    const klMo = monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0);
    const areaSqm = Math.max(1, core.reduce((s, b) => s + Math.max(0, b.floorAreaSqm), 0));
    const occupants = Math.max(1, core.reduce((s, b) => s + Math.max(0, b.occupancy), 0));
    const epi = Number(((kwhMo * 12) / areaSqm).toFixed(1));
    const lpcd = Number(((klMo * 1000) / (occupants * 26)).toFixed(1));
    const factor = auditAssumptions.gridEmissionFactorKgPerKwh || settings.gridEmissionFactorKgPerKwh;
    const carbonPerSqm = Number((epi * factor).toFixed(1));
    const tariffInr = Number((auditAssumptions.electricityTariffInr || settings.electricityTariffInr).toFixed(2));
    const wasteDiversionPct = settings.wasteRecyclingTargetPct;
    const { compositeScore } = scoreCampus({ epi, lpcd, wasteDiversionPct, carbonPerSqm, tariffInr });
    return {
      id: 'abbs-primary',
      name: settings.campusName,
      location: settings.location,
      provenance: 'Live Audited',
      areaSqm: Math.round(areaSqm),
      occupants,
      epi,
      lpcd,
      wasteDiversionPct,
      tariffInr,
      carbonPerSqm,
      compositeScore,
    };
  }, [auditAssumptions, buildings, latestMonth, logs, settings]);

  const portfolioRows = useMemo<BenchRow[]>(() => {
    const customRows: BenchRow[] = customCampuses.map((c) => {
      const areaSqm = Math.max(1, c.areas.reduce((s, a) => s + a.areaSqm, 0));
      const occupants = Math.max(1, c.areas.reduce((s, a) => s + a.occupants, 0) || c.totalStudents || 100);
      const kwhMo = c.areas.reduce((s, a) => s + a.electricityKwh, 0);
      const klMo = c.areas.reduce((s, a) => s + a.waterKl, 0);
      const wasteSum = c.areas.reduce((s, a) => s + a.wasteKg, 0);
      const weightedWasteDiversion =
        wasteSum > 0
          ? Math.round(c.areas.reduce((s, a) => s + a.wasteKg * a.recycledPct, 0) / wasteSum)
          : c.wasteTargetPct;
      const epi = Number(((kwhMo * 12) / areaSqm).toFixed(1));
      const lpcd = Number(((klMo * 1000) / (occupants * 26)).toFixed(1));
      const carbonPerSqm = Number((epi * c.gridEmissionFactorKgPerKwh).toFixed(1));
      const { compositeScore } = scoreCampus({
        epi,
        lpcd,
        wasteDiversionPct: weightedWasteDiversion,
        carbonPerSqm,
        tariffInr: c.electricityTariffInr,
      });
      return {
        id: c.id,
        name: c.name,
        location: c.location,
        provenance: 'Custom Workspace',
        areaSqm: Math.round(areaSqm),
        occupants,
        epi,
        lpcd,
        wasteDiversionPct: weightedWasteDiversion,
        tariffInr: Number(c.electricityTariffInr.toFixed(2)),
        carbonPerSqm,
        compositeScore,
      };
    });

    const peerRows: BenchRow[] = includePeers
      ? REFERENCE_PEERS.map((p) => ({ ...p, compositeScore: scoreCampus(p).compositeScore }))
      : [];

    return [abbsPrimaryRow, ...customRows, ...peerRows];
  }, [abbsPrimaryRow, customCampuses, includePeers]);

  const blockRows = useMemo<BenchRow[]>(() => {
    const core = buildings.filter((b) => !b.isConcept);
    const factor = auditAssumptions.gridEmissionFactorKgPerKwh || settings.gridEmissionFactorKgPerKwh;
    const tariffInr = Number((auditAssumptions.electricityTariffInr || settings.electricityTariffInr).toFixed(2));
    return core.map((b) => {
      const kwhLog = logs.find((l) => l.buildingId === b.id && l.month === latestMonth && l.resource === 'electricity');
      const klLog = logs.find((l) => l.buildingId === b.id && l.month === latestMonth && l.resource === 'water');
      const kwhMo = kwhLog ? kwhLog.value : b.baselineElectricityKwh;
      const klMo = klLog ? klLog.value : b.baselineWaterKl;
      const areaSqm = Math.max(1, b.floorAreaSqm);
      const occupants = Math.max(1, b.occupancy);
      const epi = Number(((kwhMo * 12) / areaSqm).toFixed(1));
      const lpcd = Number(((klMo * 1000) / (occupants * 26)).toFixed(1));
      const carbonPerSqm = Number((epi * factor).toFixed(1));
      const wasteDiversionPct = settings.wasteRecyclingTargetPct;
      const { compositeScore } = scoreCampus({ epi, lpcd, wasteDiversionPct, carbonPerSqm, tariffInr });
      return {
        id: b.id,
        name: `${b.code} — ${b.shortName}`,
        location: b.isNearCampusRef ? 'Near-Campus Ref' : 'ABBS Main Campus',
        provenance: b.isNearCampusRef ? 'Reference Norm' : 'Block Meter',
        areaSqm: Math.round(areaSqm),
        occupants,
        epi,
        lpcd,
        wasteDiversionPct,
        tariffInr,
        carbonPerSqm,
        compositeScore,
      };
    });
  }, [auditAssumptions, buildings, latestMonth, logs, settings]);

  const activeRows = useMemo(() => {
    const base = scope === 'portfolio' ? portfolioRows : blockRows;
    const meta = METRIC_META[metric];
    return [...base].sort((a, b) => {
      const diff = getMetricValue(a, metric) - getMetricValue(b, metric);
      return meta.lowerIsBetter ? diff : -diff;
    });
  }, [blockRows, metric, portfolioRows, scope]);

  const bestRow = activeRows[0] || abbsPrimaryRow;
  const focusedRow = activeRows.find((r) => r.id === selectedId) || activeRows[0] || abbsPrimaryRow;

  const radarData = useMemo(() => {
    const bestScores = scoreCampus(bestRow);
    const focusScores = scoreCampus(focusedRow);
    const abbsScores = scoreCampus(abbsPrimaryRow);
    return [
      { axis: 'Energy', Selected: focusScores.energyScore, Best: bestScores.energyScore, ABBS: abbsScores.energyScore },
      { axis: 'Water', Selected: focusScores.waterScore, Best: bestScores.waterScore, ABBS: abbsScores.waterScore },
      { axis: 'Waste', Selected: focusScores.wasteScore, Best: bestScores.wasteScore, ABBS: abbsScores.wasteScore },
      { axis: 'Carbon', Selected: focusScores.carbonScore, Best: bestScores.carbonScore, ABBS: abbsScores.carbonScore },
      { axis: 'Tariff', Selected: focusScores.tariffScore, Best: bestScores.tariffScore, ABBS: abbsScores.tariffScore },
    ];
  }, [abbsPrimaryRow, bestRow, focusedRow]);

  const handleAddSisterCampus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created: CustomCampus = {
      id: `campus-${Date.now()}`,
      name: newName.trim(),
      location: newCity.trim() || 'India',
      campusType: 'College / University',
      academicYear: settings.academicYear,
      totalStudents: Math.max(50, Number(newOcc) || 500),
      electricityTariffInr: Math.max(1, Number(newTariff) || 8.5),
      waterTariffInr: settings.waterTariffInr,
      gridEmissionFactorKgPerKwh: settings.gridEmissionFactorKgPerKwh,
      wasteTargetPct: Math.min(100, Math.max(0, Number(newWastePct) || 50)),
      updatedAt: new Date().toISOString(),
      areas: [
        {
          id: `area-${Date.now()}`,
          name: 'Main Campus Combined',
          category: 'Academic Block',
          areaSqm: Math.max(200, Number(newArea) || 10000),
          occupants: Math.max(20, Number(newOcc) || 500),
          electricityKwh: Math.max(100, Number(newKwhMo) || 50000),
          waterKl: Math.max(10, Number(newKlMo) || 800),
          wasteKg: Math.round((Number(newOcc) || 500) * 1.4),
          recycledPct: Math.min(100, Math.max(0, Number(newWastePct) || 50)),
        },
      ],
    };
    const next = [...customCampuses, created];
    setCustomCampuses(next);
    try {
      window.localStorage.setItem(CUSTOM_CAMPUS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
    setSelectedId(created.id);
    setNewName('');
    setShowAdd(false);
    showToast(`Added ${created.name} to portfolio & Any-Campus Workspace`);
  };

  const handleExportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Name', 'Location', 'Provenance', 'AreaSqm', 'Occupants', 'CompositeScore', 'EPI_kWh_m2_yr', 'LPCD', 'WasteDiversionPct', 'Carbon_kg_m2_yr', 'Tariff_INR_kWh'].join(','),
      ...activeRows.map((r) =>
        [
          esc(r.name),
          esc(r.location),
          esc(r.provenance),
          r.areaSqm,
          r.occupants,
          r.compositeScore,
          r.epi,
          r.lpcd,
          r.wasteDiversionPct,
          r.carbonPerSqm,
          r.tariffInr,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-benchmark-${scope}-${latestMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported benchmarking CSV');
  };

  const meta = METRIC_META[metric];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <Globe2 className="w-3.5 h-3.5 text-[#1b4d3a]" />
            <span>Executive Portfolio Analytics</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">
            Multi-Campus Benchmarking Console
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Compare ABBS Bengaluru, sister campuses from your workspace, and internal building wings side-by-side on EPI, LPCD, carbon intensity, and tariff efficiency.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white border border-[#d9e2dc] rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setScope('portfolio')}
              className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                scope === 'portfolio' ? 'bg-[#10201a] text-[#facc15]' : 'text-[#52635b]'
              }`}
            >
              Portfolio Campuses
            </button>
            <button
              type="button"
              onClick={() => setScope('blocks')}
              className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                scope === 'blocks' ? 'bg-[#10201a] text-[#facc15]' : 'text-[#52635b]'
              }`}
            >
              ABBS Blocks
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold hover:bg-[#143b2c] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Sister Campus
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold hover:border-[#1b4d3a] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Add Sister Campus Drawer */}
      {showAdd && (
        <form
          onSubmit={handleAddSisterCampus}
          className="bg-white border border-[#1b4d3a]/40 rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <input
            required
            placeholder="Campus Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <input
            placeholder="City / Location"
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <input
            type="number"
            min={200}
            placeholder="Built Area (m²)"
            value={newArea}
            onChange={(e) => setNewArea(Number(e.target.value))}
            aria-label="Built Area sqm"
            className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <input
            type="number"
            min={20}
            placeholder="Occupants"
            value={newOcc}
            onChange={(e) => setNewOcc(Number(e.target.value))}
            aria-label="Occupants"
            className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <input
            type="number"
            min={100}
            placeholder="Monthly Electricity (kWh)"
            value={newKwhMo}
            onChange={(e) => setNewKwhMo(Number(e.target.value))}
            aria-label="Monthly kWh"
            className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <input
            type="number"
            min={10}
            placeholder="Monthly Water (kL)"
            value={newKlMo}
            onChange={(e) => setNewKlMo(Number(e.target.value))}
            aria-label="Monthly kL"
            className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step={0.1}
              min={1}
              placeholder="₹/kWh"
              value={newTariff}
              onChange={(e) => setNewTariff(Number(e.target.value))}
              aria-label="Effective Tariff"
              className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
            <input
              type="number"
              min={0}
              max={100}
              placeholder="Waste %"
              value={newWastePct}
              onChange={(e) => setNewWastePct(Number(e.target.value))}
              aria-label="Waste Diversion Pct"
              className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold cursor-pointer"
            >
              Add to Portfolio
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-2 rounded-lg border border-[#d9e2dc] text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Leader KPI Strip */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#10201a] text-white rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-[#9db0a5] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-[#facc15]" /> #1 Leader ({meta.label})
          </div>
          <div className="text-base font-bold mt-1 truncate">{bestRow.name}</div>
          <div className="font-mono-tabular text-xl font-bold text-[#facc15] mt-0.5">
            {getMetricValue(bestRow, metric)} {meta.unit}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">ABBS Composite Score</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {abbsPrimaryRow.compositeScore} <span className="text-xs font-medium text-[#52635b]">/100</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            EPI {abbsPrimaryRow.epi} · {Math.round(abbsPrimaryRow.lpcd)} LPCD
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Entities Compared</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {activeRows.length}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">
            {scope === 'portfolio' ? `${customCampuses.length} custom workspace` : `Active ${latestMonth} blocks`}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">ABBS Carbon Intensity</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {abbsPrimaryRow.carbonPerSqm}{' '}
            <span className="text-xs font-medium text-[#52635b]">kg/m²/yr</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            Tariff ₹{abbsPrimaryRow.tariffInr.toFixed(2)}/kWh
          </div>
        </div>
      </section>

      {/* Metric Tabs & Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(METRIC_META) as MetricKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setMetric(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                metric === k
                  ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                  : 'bg-white text-[#52635b] border-[#d9e2dc] hover:border-[#1b4d3a]'
              }`}
            >
              {METRIC_META[k].label}
            </button>
          ))}
        </div>

        {scope === 'portfolio' && (
          <label className="inline-flex items-center gap-2 text-xs text-[#3b5146] cursor-pointer">
            <input
              type="checkbox"
              checked={includePeers}
              onChange={(e) => setIncludePeers(e.target.checked)}
              className="accent-[#1b4d3a]"
            />
            Show Indian Reference Benchmarks
          </label>
        )}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">
              Ranked Comparison — {meta.label} ({meta.unit})
            </h2>
            <p className="text-xs text-[#52635b]">
              {meta.lowerIsBetter ? 'Lower values indicate higher efficiency.' : 'Higher scores indicate stronger overall sustainability performance.'}
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activeRows.map((r) => ({
                  name: r.name.length > 16 ? `${r.name.slice(0, 15)}…` : r.name,
                  value: getMetricValue(r, metric),
                }))}
                layout="vertical"
                margin={{ left: 10, right: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: '#10201a' }} />
                <Tooltip formatter={(val: unknown) => `${val} ${meta.unit}`} />
                <ReferenceLine
                  x={meta.targetLine}
                  stroke="#d99b26"
                  strokeDasharray="4 4"
                  label={{ value: meta.targetLabel, fill: '#9a6b11', fontSize: 10, position: 'top' }}
                />
                <Bar dataKey="value" fill="#1b4d3a" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[#1b4d3a]" /> Multi-Axis Profile Radar
            </h2>
            <p className="text-xs text-[#52635b]">
              Comparing <strong>{focusedRow.name}</strong> vs. Portfolio Best &amp; ABBS Live.
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#d9e2dc" />
                <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: '#10201a' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#7c8f85' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Radar name="Selected" dataKey="Selected" stroke="#145b68" fill="#145b68" fillOpacity={0.25} />
                <Radar name="Best" dataKey="Best" stroke="#d99b26" fill="#d99b26" fillOpacity={0.08} />
                <Radar name="ABBS Live" dataKey="ABBS" stroke="#1b4d3a" fill="#1b4d3a" fillOpacity={0.14} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Executive Matrix Table */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#10201a]">Portfolio Efficiency Matrix</h2>
          <span className="text-[11px] text-[#52635b]">Click any row to inspect on the radar chart</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-2 pr-3 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">Entity</th>
                <th className="py-2 pr-3 font-semibold">Source</th>
                <th className="py-2 pr-3 font-semibold text-right">Score</th>
                <th className="py-2 pr-3 font-semibold text-right">EPI (kWh/m²)</th>
                <th className="py-2 pr-3 font-semibold text-right">LPCD</th>
                <th className="py-2 pr-3 font-semibold text-right">Waste %</th>
                <th className="py-2 pr-3 font-semibold text-right">CO₂/m²</th>
                <th className="py-2 font-semibold text-right">₹/kWh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {activeRows.map((r, idx) => {
                const selected = focusedRow.id === r.id;
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    className={`cursor-pointer transition-colors ${
                      selected ? 'bg-[#f1f7f3]' : 'hover:bg-[#f6f8f5]'
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-mono-tabular font-bold text-[#10201a]">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-[#10201a]">{r.name}</div>
                      <div className="text-[11px] text-[#52635b]">{r.location}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] text-[#52635b] whitespace-nowrap">
                      {r.provenance}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular font-bold text-[#1b4d3a]">
                      {r.compositeScore}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular">{r.epi}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular">{Math.round(r.lpcd)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular">{r.wasteDiversionPct}%</td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular">{r.carbonPerSqm}</td>
                    <td className="py-2.5 text-right font-mono-tabular">₹{r.tariffInr.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-[#52635b]">
          Composite score weights: Energy EPI 30% · Water LPCD 25% · Carbon Intensity 20% · Waste Diversion 15% · Effective Tariff 10%. Reference norms are illustrative Indian benchmarks labeled transparently alongside audited records.
        </p>
      </section>
    </div>
  );
}

function getMetricValue(row: BenchRow, key: MetricKey): number {
  switch (key) {
    case 'compositeScore':
      return row.compositeScore;
    case 'epi':
      return row.epi;
    case 'lpcd':
      return Math.round(row.lpcd);
    case 'carbonPerSqm':
      return row.carbonPerSqm;
    case 'tariff':
      return Number(row.tariffInr.toFixed(2));
  }
}
