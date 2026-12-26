import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Building2,
  Calculator,
  Download,
  FileSpreadsheet,
  Globe2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { exportCustomCampusExcel, exportCustomCampusPdf } from '../../lib/exports';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { EarthPopupCheckGrid, EarthPopupFocusBox, EarthPopupFrame } from '../EarthPopupFrame';
import type { CustomCampus, CustomCampusArea } from '../../types/earthlytics';

export const CUSTOM_CAMPUS_STORAGE_KEY = 'earthlytics_custom_campuses_v1';

export const AREA_CATEGORIES: CustomCampusArea['category'][] = [
  'Academic Block',
  'Library',
  'Hostel',
  'Cafeteria / Mess',
  'Laboratories',
  'Administrative',
  'Auditorium',
  'Sports / Outdoor',
  'Other',
];

export const CAMPUS_TYPES = [
  'University Campus',
  'Engineering College',
  'Business School',
  'Arts & Science College',
  'Medical / Health Campus',
  'Polytechnic / Institute',
];

export const SAMPLE_PRESET: CustomCampus = {
  id: 'sample-general-college',
  name: 'Sahyadri Institute of Technology (Sample)',
  location: 'Mysuru, Karnataka',
  campusType: 'Engineering College',
  academicYear: '2026–27',
  totalStudents: 2400,
  electricityTariffInr: 8.5,
  waterTariffInr: 35,
  gridEmissionFactorKgPerKwh: 0.72,
  wasteTargetPct: 60,
  updatedAt: new Date().toISOString(),
  areas: [
    {
      id: 'a-1',
      name: 'Main Academic Block',
      category: 'Academic Block',
      areaSqm: 6200,
      occupants: 950,
      electricityKwh: 22400,
      waterKl: 420,
      wasteKg: 540,
      recycledPct: 48,
    },
    {
      id: 'a-2',
      name: 'Central Digital Library',
      category: 'Library',
      areaSqm: 2100,
      occupants: 340,
      electricityKwh: 8900,
      waterKl: 110,
      wasteKg: 140,
      recycledPct: 64,
    },
    {
      id: 'a-3',
      name: 'Research & Computer Labs',
      category: 'Laboratories',
      areaSqm: 3400,
      occupants: 420,
      electricityKwh: 19600,
      waterKl: 190,
      wasteKg: 260,
      recycledPct: 42,
    },
    {
      id: 'a-4',
      name: 'Student Hostel & Mess',
      category: 'Hostel',
      areaSqm: 5800,
      occupants: 620,
      electricityKwh: 16200,
      waterKl: 1120,
      wasteKg: 1180,
      recycledPct: 35,
    },
    {
      id: 'a-5',
      name: 'Campus Cafeteria',
      category: 'Cafeteria / Mess',
      areaSqm: 1100,
      occupants: 280,
      electricityKwh: 6800,
      waterKl: 310,
      wasteKg: 760,
      recycledPct: 52,
    },
  ],
};

export function loadCustomCampuses(): CustomCampus[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_CAMPUS_STORAGE_KEY);
    if (!raw) return [SAMPLE_PRESET];
    const parsed = JSON.parse(raw) as CustomCampus[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [SAMPLE_PRESET];
    return parsed;
  } catch {
    return [SAMPLE_PRESET];
  }
}

export function computeCampusMetrics(campus: CustomCampus) {
  const totalElec = campus.areas.reduce((s, a) => s + (Number(a.electricityKwh) || 0), 0);
  const totalWater = campus.areas.reduce((s, a) => s + (Number(a.waterKl) || 0), 0);
  const totalWaste = campus.areas.reduce((s, a) => s + (Number(a.wasteKg) || 0), 0);
  const totalSqm = campus.areas.reduce((s, a) => s + (Number(a.areaSqm) || 0), 0);
  const recycledWaste = campus.areas.reduce(
    (s, a) => s + ((Number(a.wasteKg) || 0) * Math.min(100, Math.max(0, Number(a.recycledPct) || 0))) / 100,
    0
  );
  const diversionPct = totalWaste > 0 ? Math.round((recycledWaste / totalWaste) * 100) : 0;

  const monthlyCostInr =
    totalElec * campus.electricityTariffInr + totalWater * campus.waterTariffInr;
  const annualCostInr = monthlyCostInr * 12;
  const monthlyCo2Kg = totalElec * campus.gridEmissionFactorKgPerKwh;
  const annualCo2Tonnes = (monthlyCo2Kg * 12) / 1000;

  const students = Math.max(1, Number(campus.totalStudents) || 1);
  const kwhPerStudent = totalElec / students;
  const klPerStudent = totalWater / students;
  const kgWastePerStudent = totalWaste / students;
  const kwhPerSqm = totalSqm > 0 ? totalElec / totalSqm : 0;

  // Dynamic 0–100 score anchored to typical higher-ed benchmarks
  const energyScore = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, kwhPerStudent - 18) * 1.4)));
  const waterScore = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, klPerStudent - 0.5) * 32)));
  const wasteScore = Math.max(0, Math.min(100, diversionPct));
  const overallScore = Math.round(energyScore * 0.4 + waterScore * 0.3 + wasteScore * 0.3);
  const grade =
    overallScore >= 85 ? 'A+' : overallScore >= 75 ? 'A' : overallScore >= 62 ? 'B' : overallScore >= 48 ? 'C' : 'D';

  const topElecArea = [...campus.areas].sort((a, b) => b.electricityKwh - a.electricityKwh)[0] ?? null;
  const topWaterArea = [...campus.areas].sort((a, b) => b.waterKl - a.waterKl)[0] ?? null;
  const lowestRecycleArea = [...campus.areas].sort((a, b) => a.recycledPct - b.recycledPct)[0] ?? null;

  const recommendations: string[] = [];
  if (topElecArea) {
    recommendations.push(
      `Prioritize LED retrofits & 24°C AC setpoints in ${topElecArea.name} (${topElecArea.electricityKwh.toLocaleString()} kWh/mo — highest load).`
    );
  }
  if (topWaterArea) {
    recommendations.push(
      `Install low-flow aerators and rainwater harvesting near ${topWaterArea.name} (${topWaterArea.waterKl.toLocaleString()} kL/mo).`
    );
  }
  if (lowestRecycleArea && lowestRecycleArea.recycledPct < campus.wasteTargetPct) {
    recommendations.push(
      `Launch 4-bin source segregation at ${lowestRecycleArea.name} (currently ${lowestRecycleArea.recycledPct}% vs ${campus.wasteTargetPct}% target).`
    );
  }
  if (annualCo2Tonnes > 50) {
    recommendations.push(
      `Adding a 25% rooftop solar offset could cut roughly ${Math.round(annualCo2Tonnes * 0.25).toLocaleString()} tCO₂e per year.`
    );
  }

  return {
    totalElec,
    totalWater,
    totalWaste,
    totalSqm,
    recycledWaste: Math.round(recycledWaste),
    diversionPct,
    monthlyCostInr: Math.round(monthlyCostInr),
    annualCostInr: Math.round(annualCostInr),
    monthlyCo2Kg: Math.round(monthlyCo2Kg),
    annualCo2Tonnes: Number(annualCo2Tonnes.toFixed(1)),
    kwhPerStudent: Number(kwhPerStudent.toFixed(1)),
    klPerStudent: Number(klPerStudent.toFixed(2)),
    kgWastePerStudent: Number(kgWastePerStudent.toFixed(2)),
    kwhPerSqm: Number(kwhPerSqm.toFixed(2)),
    overallScore,
    energyScore,
    waterScore,
    wasteScore,
    grade,
    recommendations,
  };
}

export function GeneralCampusView() {
  const { showToast } = useEarthlytics();
  const [campuses, setCampuses] = useState<CustomCampus[]>(loadCustomCampuses);
  const [activeId, setActiveId] = useState<string>(() => loadCustomCampuses()[0]?.id || SAMPLE_PRESET.id);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const [newArea, setNewArea] = useState<Omit<CustomCampusArea, 'id'>>({
    name: '',
    category: 'Academic Block',
    areaSqm: 2000,
    occupants: 250,
    electricityKwh: 5000,
    waterKl: 180,
    wasteKg: 240,
    recycledPct: 50,
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_CAMPUS_STORAGE_KEY, JSON.stringify(campuses));
    } catch {
      // Ignore storage quota issues
    }
  }, [campuses]);

  const activeCampus = campuses.find((c) => c.id === activeId) ?? campuses[0];
  const metrics = useMemo(() => computeCampusMetrics(activeCampus), [activeCampus]);

  const chartData = useMemo(
    () =>
      activeCampus.areas.map((a) => ({
        name: a.name.length > 16 ? `${a.name.slice(0, 14)}..` : a.name,
        Electricity: a.electricityKwh,
        Water_x10: a.waterKl * 10,
        Waste_x10: a.wasteKg * 10,
      })),
    [activeCampus.areas]
  );

  const updateActive = (patch: Partial<CustomCampus>) => {
    setCampuses((prev) =>
      prev.map((c) => (c.id === activeCampus.id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c))
    );
  };

  const handleCreateCampus = () => {
    const id = `campus-${Date.now()}`;
    const created: CustomCampus = {
      id,
      name: `New College Campus ${campuses.length + 1}`,
      location: 'City, State',
      campusType: 'University Campus',
      academicYear: '2026–27',
      totalStudents: 1500,
      electricityTariffInr: 8.5,
      waterTariffInr: 35,
      gridEmissionFactorKgPerKwh: 0.72,
      wasteTargetPct: 60,
      updatedAt: new Date().toISOString(),
      areas: [
        {
          id: `area-${Date.now()}-1`,
          name: 'Academic Block A',
          category: 'Academic Block',
          areaSqm: 4000,
          occupants: 500,
          electricityKwh: 12000,
          waterKl: 260,
          wasteKg: 350,
          recycledPct: 45,
        },
      ],
    };
    setCampuses((prev) => [...prev, created]);
    setActiveId(id);
    showToast('Added a new custom college campus');
  };

  const handleDeleteCampus = (id: string) => {
    if (campuses.length <= 1) {
      showToast('Keep at least one campus profile');
      return;
    }
    const remaining = campuses.filter((c) => c.id !== id);
    setCampuses(remaining);
    setActiveId(remaining[0].id);
    showToast('Removed campus profile');
  };

  const handleAddArea = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newArea.name.trim();
    if (!trimmed) {
      showToast('Please enter an area or building name');
      return;
    }
    const entry: CustomCampusArea = {
      id: `area-${Date.now()}`,
      ...newArea,
      name: trimmed,
    };
    updateActive({ areas: [...activeCampus.areas, entry] });
    setNewArea({
      name: '',
      category: 'Academic Block',
      areaSqm: 2000,
      occupants: 250,
      electricityKwh: 5000,
      waterKl: 180,
      wasteKg: 240,
      recycledPct: 50,
    });
    showToast(`Added "${trimmed}" to ${activeCampus.name}`);
  };

  const handleAreaChange = (areaId: string, patch: Partial<CustomCampusArea>) => {
    updateActive({
      areas: activeCampus.areas.map((a) => (a.id === areaId ? { ...a, ...patch } : a)),
    });
  };

  const handleRemoveArea = (areaId: string) => {
    if (activeCampus.areas.length <= 1) {
      showToast('Each campus needs at least one area');
      return;
    }
    updateActive({ areas: activeCampus.areas.filter((a) => a.id !== areaId) });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b4d3a] bg-[#e8efe9] border border-[#b6cab9] px-2.5 py-1 rounded-lg mb-2">
            <Globe2 className="w-3.5 h-3.5" /> Multi-Campus Mode · Works for any university or college
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">General College Sustainability Audit</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Add any university campus, define its buildings or zones, calculate real-time cost &amp; carbon metrics, and generate an instant report.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSummaryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] border border-[#d9a841] rounded-lg hover:brightness-110 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Preview Report Card
          </button>
          <button
            type="button"
            onClick={() => {
              exportCustomCampusPdf(activeCampus, metrics);
              showToast('Downloaded custom campus PDF report');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> PDF Report
          </button>
          <button
            type="button"
            onClick={() => {
              exportCustomCampusExcel(activeCampus, metrics);
              showToast('Downloaded custom campus Excel workbook');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Export
          </button>
        </div>
      </div>

      {/* Campus Switcher Strip */}
      <div className="flex flex-wrap items-center gap-2 bg-white border border-[#d9e2dc] rounded-xl p-3">
        {campuses.map((c) => {
          const active = c.id === activeCampus.id;
          return (
            <div key={c.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1b4d3a] text-[#facc15] border-[#10201a]'
                    : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
                }`}
              >
                {c.name}
              </button>
              {campuses.length > 1 && active && (
                <button
                  type="button"
                  onClick={() => handleDeleteCampus(c.id)}
                  className="ml-1 p-1.5 text-[#a63d32] hover:bg-[#fee2e2] rounded cursor-pointer"
                  aria-label={`Delete ${c.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={handleCreateCampus}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1b4d3a] bg-[#e8efe9] border border-dashed border-[#1b4d3a] rounded-lg hover:bg-[#d8e6da] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add University / College
        </button>
      </div>

      {/* Campus Profile Inputs */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <h2 className="text-sm font-bold text-[#10201a] mb-3 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#1b4d3a]" /> Campus Profile &amp; Calculation Rates
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">University / College Name</span>
            <input
              type="text"
              value={activeCampus.name}
              onChange={(e) => updateActive({ name: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">City / Location</span>
            <input
              type="text"
              value={activeCampus.location}
              onChange={(e) => updateActive({ location: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Institution Type</span>
            <select
              value={activeCampus.campusType}
              onChange={(e) => updateActive({ campusType: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            >
              {CAMPUS_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Total Students</span>
            <input
              type="number"
              min={1}
              value={activeCampus.totalStudents}
              onChange={(e) => updateActive({ totalStudents: Math.max(1, Number(e.target.value) || 1) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Electricity Tariff (₹/kWh)</span>
            <input
              type="number"
              step="0.1"
              min={0}
              value={activeCampus.electricityTariffInr}
              onChange={(e) => updateActive({ electricityTariffInr: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Water Tariff (₹/kL)</span>
            <input
              type="number"
              step="1"
              min={0}
              value={activeCampus.waterTariffInr}
              onChange={(e) => updateActive({ waterTariffInr: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Grid Factor (kg CO₂e/kWh)</span>
            <input
              type="number"
              step="0.01"
              min={0}
              value={activeCampus.gridEmissionFactorKgPerKwh}
              onChange={(e) => updateActive({ gridEmissionFactorKgPerKwh: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Recycling Target (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={activeCampus.wasteTargetPct}
              onChange={(e) =>
                updateActive({ wasteTargetPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
        </div>
      </section>

      {/* Live Calculated KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-[#10201a] text-white border border-[#d9a841] rounded-xl p-4">
          <div className="text-[11px] text-[#facc15] font-semibold uppercase tracking-wide">Sustainability Score</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono-tabular text-3xl font-bold">{metrics.overallScore}</span>
            <span className="text-sm font-bold text-[#86efac]">/ 100 ({metrics.grade})</span>
          </div>
          <div className="text-[11px] text-[#d9e2dc] mt-1">
            {activeCampus.areas.length} areas · {activeCampus.totalStudents.toLocaleString()} students
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Electricity / Month</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {metrics.totalElec.toLocaleString()} <span className="text-xs font-normal">kWh</span>
          </div>
          <div className="text-[11px] text-[#d99b26] mt-1 font-mono-tabular">
            {metrics.kwhPerStudent} kWh/student
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Water / Month</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {metrics.totalWater.toLocaleString()} <span className="text-xs font-normal">kL</span>
          </div>
          <div className="text-[11px] text-[#145b68] mt-1 font-mono-tabular">
            {metrics.klPerStudent} kL/student
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Waste &amp; Diversion</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {metrics.totalWaste.toLocaleString()} <span className="text-xs font-normal">kg</span>
          </div>
          <div className="text-[11px] text-[#1b4d3a] mt-1 font-mono-tabular">
            {metrics.diversionPct}% recycled
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-[11px] text-[#52635b]">Annual Carbon &amp; Cost</div>
          <div className="font-mono-tabular text-xl font-bold text-[#10201a] mt-1">
            {metrics.annualCo2Tonnes} <span className="text-xs font-normal">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#a63d32] mt-1 font-mono-tabular">
            Est. ₹{metrics.annualCostInr.toLocaleString()}/yr
          </div>
        </div>
      </div>

      {/* Add Campus Area / Zone Form */}
      <form onSubmit={handleAddArea} className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <h2 className="text-sm font-bold text-[#10201a] mb-3 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#1b4d3a]" /> Add Campus Area / Building
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Area / Building Name *</span>
            <input
              type="text"
              placeholder="e.g., Girls Hostel, Sports Complex"
              value={newArea.name}
              onChange={(e) => setNewArea({ ...newArea, name: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Category</span>
            <select
              value={newArea.category}
              onChange={(e) => setNewArea({ ...newArea, category: e.target.value as CustomCampusArea['category'] })}
              className="mt-1 w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            >
              {AREA_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Floor Area (sq m)</span>
            <input
              type="number"
              min={0}
              value={newArea.areaSqm}
              onChange={(e) => setNewArea({ ...newArea, areaSqm: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Occupants</span>
            <input
              type="number"
              min={0}
              value={newArea.occupants}
              onChange={(e) => setNewArea({ ...newArea, occupants: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Electricity (kWh/mo)</span>
            <input
              type="number"
              min={0}
              value={newArea.electricityKwh}
              onChange={(e) => setNewArea({ ...newArea, electricityKwh: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Water (kL/mo)</span>
            <input
              type="number"
              min={0}
              value={newArea.waterKl}
              onChange={(e) => setNewArea({ ...newArea, waterKl: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#52635b]">Waste (kg/mo)</span>
            <input
              type="number"
              min={0}
              value={newArea.wasteKg}
              onChange={(e) => setNewArea({ ...newArea, wasteKg: Math.max(0, Number(e.target.value) || 0) })}
              className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </label>
          <div className="flex items-end gap-2">
            <label className="block flex-1">
              <span className="text-[11px] font-semibold text-[#52635b]">Recycled (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={newArea.recycledPct}
                onChange={(e) =>
                  setNewArea({ ...newArea, recycledPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
                }
                className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Area
            </button>
          </div>
        </div>
      </form>

      {/* Areas Table + Comparison Chart */}
      <div className="grid lg:grid-cols-5 gap-5">
        <div className="lg:col-span-3 bg-white border border-[#d9e2dc] rounded-xl p-5 overflow-x-auto">
          <h2 className="text-sm font-bold text-[#10201a] mb-3">Added Campus Areas (Inline Editable)</h2>
          <table className="w-full text-xs text-left min-w-[600px]">
            <thead>
              <tr className="border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-2 pr-2 font-semibold">Area Name</th>
                <th className="py-2 pr-2 font-semibold">kWh/mo</th>
                <th className="py-2 pr-2 font-semibold">kL/mo</th>
                <th className="py-2 pr-2 font-semibold">kg/mo</th>
                <th className="py-2 pr-2 font-semibold">Recycled %</th>
                <th className="py-2 font-semibold text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {activeCampus.areas.map((a) => (
                <tr key={a.id}>
                  <td className="py-2 pr-2">
                    <div className="font-semibold text-[#10201a]">{a.name}</div>
                    <div className="text-[10px] text-[#52635b]">
                      {a.category} · {a.areaSqm.toLocaleString()} sq m
                    </div>
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={a.electricityKwh}
                      onChange={(e) => handleAreaChange(a.id, { electricityKwh: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-20 px-2 py-1 font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={a.waterKl}
                      onChange={(e) => handleAreaChange(a.id, { waterKl: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-16 px-2 py-1 font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min={0}
                      value={a.wasteKg}
                      onChange={(e) => handleAreaChange(a.id, { wasteKg: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-16 px-2 py-1 font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={a.recycledPct}
                      onChange={(e) =>
                        handleAreaChange(a.id, { recycledPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
                      }
                      className="w-14 px-2 py-1 font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                    />
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveArea(a.id)}
                      className="p-1.5 text-[#a63d32] hover:bg-[#fee2e2] rounded cursor-pointer"
                      aria-label={`Remove ${a.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-bold text-[#10201a] mb-3">Resource Comparison by Area</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 10, fill: '#52635b' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="Electricity" name="kWh" fill="#d99b26" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Water_x10" name="Water (kL×10)" fill="#145b68" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Waste_x10" name="Waste (kg×10)" fill="#1b4d3a" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 pt-3 border-t border-[#d9e2dc] space-y-2">
            <div className="text-xs font-bold text-[#1b4d3a]">Auto-Generated Recommendations</div>
            {metrics.recommendations.map((rec, i) => (
              <p key={i} className="text-xs text-[#52635b] leading-relaxed">
                • {rec}
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Unified Popup Executive Report Card Preview */}
      {summaryOpen && (
        <EarthPopupFrame
          kicker={`${activeCampus.campusType.toUpperCase()} · REPORT CARD`}
          title={activeCampus.name}
          subtitle={`${activeCampus.location} · Academic Year ${activeCampus.academicYear}`}
          icon={<Globe2 className="w-5 h-5" />}
          onClose={() => setSummaryOpen(false)}
          closeLabel="Close campus report card"
          maxWidthClass="max-w-[600px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
          footer={
            <>
              <span className="font-mono-tabular text-xs font-bold text-[#1b4d3a]">
                Overall Score: {metrics.overallScore}/100 ({metrics.grade})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportCustomCampusExcel(activeCampus, metrics)}
                  className="font-pixel-ui text-[10px] px-3 py-1.5 rounded-lg bg-[#f4faf3] border border-[#9db4a4] text-[#1e2f26] cursor-pointer"
                >
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => exportCustomCampusPdf(activeCampus, metrics)}
                  className="font-pixel-ui text-[10px] px-3.5 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] border border-[#10201a] cursor-pointer"
                >
                  Download PDF
                </button>
              </div>
            </>
          }
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">
            Earthlytics evaluated <strong>{activeCampus.areas.length} campus zones</strong> serving{' '}
            <strong>{activeCampus.totalStudents.toLocaleString()} students</strong> ({metrics.totalSqm.toLocaleString()} sq m).
          </p>
          <EarthPopupCheckGrid
            items={[
              `Electricity: ${metrics.totalElec.toLocaleString()} kWh/mo (${metrics.kwhPerStudent}/student)`,
              `Water: ${metrics.totalWater.toLocaleString()} kL/mo (${metrics.klPerStudent}/student)`,
              `Waste: ${metrics.totalWaste.toLocaleString()} kg/mo (${metrics.diversionPct}% recycled)`,
              `Est. Footprint: ${metrics.annualCo2Tonnes} tCO₂e & ₹${metrics.annualCostInr.toLocaleString()}/yr`,
            ]}
          />
          <EarthPopupFocusBox label="Top Priority Recommendation">
            {metrics.recommendations[0] ||
              'All campus zones are performing solidly! Continue logging monthly readings to monitor seasonal trends.'}
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}
    </div>
  );
}
