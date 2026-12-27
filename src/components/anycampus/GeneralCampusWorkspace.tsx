import { useEffect, useMemo, useState } from 'react';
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
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  Calculator,
  Download,
  FileSpreadsheet,
  FileText,
  Globe2,
  Home,
  LayoutDashboard,
  Menu,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { exportCustomCampusExcel, exportCustomCampusPdf } from '../../lib/exports';
import {
  AREA_CATEGORIES,
  CAMPUS_TYPES,
  CUSTOM_CAMPUS_STORAGE_KEY,
  SAMPLE_PRESET,
  computeCampusMetrics,
  loadCustomCampuses,
} from '../platform/GeneralCampusView';
import { EarthPopupCheckGrid, EarthPopupFocusBox, EarthPopupFrame } from '../EarthPopupFrame';
import { ThemeToggle } from '../ThemeToggle';
import type { CustomCampus, CustomCampusArea } from '../../types/earthlytics';

type AnyCampusTab = 'overview' | 'profile' | 'areas' | 'compare' | 'reports';

const TABS: Array<{ id: AnyCampusTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview & Score', icon: LayoutDashboard },
  { id: 'profile', label: 'Campus Profile', icon: Settings2 },
  { id: 'areas', label: 'Buildings & Zones', icon: Building2 },
  { id: 'compare', label: 'Compare Campuses', icon: ArrowRightLeft },
  { id: 'reports', label: 'Reports & Export', icon: FileText },
];

export function GeneralCampusWorkspace() {
  const { setActivePage, buildings, logs, settings, showToast } = useEarthlytics();

  const [campuses, setCampuses] = useState<CustomCampus[]>(loadCustomCampuses);
  const [activeId, setActiveId] = useState<string>(() => loadCustomCampuses()[0]?.id || SAMPLE_PRESET.id);
  const [activeTab, setActiveTab] = useState<AnyCampusTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [includeAbbsRef, setIncludeAbbsRef] = useState(true);
  const [reportModalOpen, setReportModalOpen] = useState(false);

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
      // Ignore storage quota errors
    }
  }, [campuses]);

  const activeCampus = campuses.find((c) => c.id === activeId) ?? campuses[0];
  const metrics = useMemo(() => computeCampusMetrics(activeCampus), [activeCampus]);

  // Optional ABBS live benchmark computed from Earthlytics ABBS records
  const abbsBenchmark = useMemo(() => {
    const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
    const monthLogs = logs.filter((l) => l.month === latestMonth);
    const nonConcept = buildings.filter((b) => !b.isConcept);
    const ids = new Set(nonConcept.map((b) => b.id));
    const totalElec = monthLogs.filter((l) => l.resource === 'electricity' && ids.has(l.buildingId)).reduce((s, l) => s + l.value, 0);
    const totalWater = monthLogs.filter((l) => l.resource === 'water' && ids.has(l.buildingId)).reduce((s, l) => s + l.value, 0);
    const totalWaste = monthLogs.filter((l) => l.resource === 'waste' && ids.has(l.buildingId)).reduce((s, l) => s + l.value, 0);
    const totalOcc = Math.max(1, nonConcept.reduce((s, b) => s + b.occupancy, 0));
    const annualCo2Tonnes = Number(((totalElec * settings.gridEmissionFactorKgPerKwh * 12) / 1000).toFixed(1));
    return {
      name: 'ABBS Bengaluru (Ref)',
      location: settings.location,
      students: totalOcc,
      kwhPerStudent: Number((totalElec / totalOcc).toFixed(1)),
      klPerStudent: Number((totalWater / totalOcc).toFixed(2)),
      diversionPct: settings.wasteRecyclingTargetPct,
      annualCo2Tonnes,
      latestMonth,
    };
  }, [buildings, logs, settings]);

  const allCampusSummaries = useMemo(
    () =>
      campuses.map((c) => ({
        campus: c,
        metrics: computeCampusMetrics(c),
      })),
    [campuses]
  );

  const areaChartData = useMemo(
    () =>
      activeCampus.areas.map((a) => ({
        name: a.name.length > 16 ? `${a.name.slice(0, 14)}…` : a.name,
        Electricity: a.electricityKwh,
        Water_x10: a.waterKl * 10,
        Waste_x10: a.wasteKg * 10,
      })),
    [activeCampus.areas]
  );

  const comparisonData = useMemo(() => {
    const rows = allCampusSummaries.map(({ campus, metrics: m }) => ({
      name: campus.name.length > 18 ? `${campus.name.slice(0, 16)}…` : campus.name,
      fullName: campus.name,
      kwhPerStudent: m.kwhPerStudent,
      klPerStudent: m.klPerStudent,
      diversionPct: m.diversionPct,
      annualCo2Tonnes: m.annualCo2Tonnes,
      score: m.overallScore,
      grade: m.grade,
      isCurrent: campus.id === activeCampus.id,
      isRef: false,
    }));
    if (includeAbbsRef) {
      rows.push({
        name: 'ABBS (Ref)',
        fullName: abbsBenchmark.name,
        kwhPerStudent: abbsBenchmark.kwhPerStudent,
        klPerStudent: abbsBenchmark.klPerStudent,
        diversionPct: abbsBenchmark.diversionPct,
        annualCo2Tonnes: abbsBenchmark.annualCo2Tonnes,
        score: 78,
        grade: 'A',
        isCurrent: false,
        isRef: true,
      });
    }
    return rows;
  }, [abbsBenchmark, activeCampus.id, allCampusSummaries, includeAbbsRef]);

  const rankedLeaderboard = useMemo(
    () => [...comparisonData].sort((a, b) => b.score - a.score || b.diversionPct - a.diversionPct),
    [comparisonData]
  );

  const handleDownloadNaacPack = () => {
    const esc = (v: unknown) =>
      String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const areaRows = activeCampus.areas
      .map(
        (a) => `<tr>
          <td>${esc(a.name)}</td>
          <td>${esc(a.category)}</td>
          <td style="text-align:right">${a.areaSqm.toLocaleString()}</td>
          <td style="text-align:right">${a.occupants.toLocaleString()}</td>
          <td style="text-align:right">${a.electricityKwh.toLocaleString()}</td>
          <td style="text-align:right">${a.waterKl.toLocaleString()}</td>
          <td style="text-align:right">${a.wasteKg.toLocaleString()}</td>
          <td style="text-align:right">${a.recycledPct}%</td>
        </tr>`
      )
      .join('');
    const leaderRows = rankedLeaderboard
      .map(
        (r, i) => `<tr>
          <td>#${i + 1}</td>
          <td>${esc(r.fullName)}</td>
          <td style="text-align:right">${r.score}/100</td>
          <td style="text-align:right">${esc(r.grade)}</td>
          <td style="text-align:right">${r.kwhPerStudent}</td>
          <td style="text-align:right">${r.klPerStudent}</td>
          <td style="text-align:right">${r.diversionPct}%</td>
          <td style="text-align:right">${r.annualCo2Tonnes} t</td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>NAAC Criterion 7 Readiness Pack — ${esc(activeCampus.name)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0d2630; max-width: 920px; margin: 28px auto; padding: 0 20px; line-height: 1.45; }
  h1 { margin: 0; font-size: 24px; color: #145b68; }
  .sub { font-size: 13px; color: #4b6772; margin: 4px 0 20px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 22px; }
  .card { border: 1px solid #d2dfe4; border-radius: 10px; padding: 12px; background: #f7fafb; }
  .val { font-size: 20px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
  h2 { font-size: 15px; border-bottom: 2px solid #145b68; padding-bottom: 4px; margin-top: 24px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th, td { border: 1px solid #d2dfe4; padding: 7px 9px; }
  th { background: #eef4f6; text-align: left; }
  .crit { font-size: 12px; background: #f7fafb; border: 1px solid #d2dfe4; border-radius: 8px; padding: 12px; margin-top: 8px; }
  @media print { body { margin: 10px; } }
</style>
</head>
<body>
  <h1>NAAC Criterion 7 — Green Audit Readiness Pack</h1>
  <div class="sub">${esc(activeCampus.name)} · ${esc(activeCampus.location)} · Academic Year ${esc(activeCampus.academicYear)} · Generated ${new Date().toISOString().slice(0, 10)}</div>
  <div class="grid">
    <div class="card"><div>Overall Score</div><div class="val">${metrics.overallScore}/100 (${esc(metrics.grade)})</div></div>
    <div class="card"><div>Energy / Student</div><div class="val">${metrics.kwhPerStudent} kWh/mo</div></div>
    <div class="card"><div>Waste Diversion</div><div class="val">${metrics.diversionPct}%</div></div>
    <div class="card"><div>Annual CO₂</div><div class="val">${metrics.annualCo2Tonnes} tCO₂e</div></div>
  </div>
  <h2>Criterion Coverage Matrix</h2>
  <div class="crit"><strong>7.1.2 Alternate Energy &amp; Conservation Measures:</strong> Tracked across ${activeCampus.areas.length} campus zones with monthly power intensity (${metrics.kwhPerStudent} kWh/student) and grid factor (${activeCampus.gridEmissionFactorKgPerKwh} kg CO₂/kWh).</div>
  <div class="crit"><strong>7.1.3 Waste Management &amp; Recycling:</strong> Documented segregation &amp; diversion rate of ${metrics.diversionPct}% against target ${activeCampus.wasteTargetPct}%.</div>
  <div class="crit"><strong>7.1.6 Quality Audits (Green, Energy &amp; Environment):</strong> Multi-zone evidence inventory and benchmark ranking included below for peer-team inspection.</div>
  <h2>Building &amp; Zone Evidence Inventory (${esc(activeCampus.name)})</h2>
  <table>
    <thead><tr><th>Zone</th><th>Category</th><th style="text-align:right">Area (m²)</th><th style="text-align:right">Occupants</th><th style="text-align:right">Power (kWh)</th><th style="text-align:right">Water (kL)</th><th style="text-align:right">Waste (kg)</th><th style="text-align:right">Diversion</th></tr></thead>
    <tbody>${areaRows}</tbody>
  </table>
  <h2>Peer Campus Leaderboard Comparison</h2>
  <table>
    <thead><tr><th>Rank</th><th>Campus</th><th style="text-align:right">Score</th><th style="text-align:right">Grade</th><th style="text-align:right">kWh/Student</th><th style="text-align:right">kL/Student</th><th style="text-align:right">Diversion</th><th style="text-align:right">Annual CO₂</th></tr></thead>
    <tbody>${leaderRows}</tbody>
  </table>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `naac-criterion-7-pack-${activeCampus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded NAAC Criterion 7 Readiness Pack');
  };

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
    setActiveTab('profile');
    setMobileMenuOpen(false);
    showToast('Created a new college campus profile');
  };

  const handleDeleteCampus = (id: string) => {
    if (campuses.length <= 1) {
      showToast('Keep at least one campus profile');
      return;
    }
    const remaining = campuses.filter((c) => c.id !== id);
    setCampuses(remaining);
    if (activeId === id) setActiveId(remaining[0].id);
    showToast('Removed campus profile');
  };

  const handleAddArea = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newArea.name.trim();
    if (!trimmed) {
      showToast('Please enter an area or building name');
      return;
    }
    updateActive({
      areas: [...activeCampus.areas, { id: `area-${Date.now()}`, ...newArea, name: trimmed }],
    });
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
    showToast(`Added "${trimmed}"`);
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

  const handleDownloadCsv = () => {
    const header = ['Area Name', 'Category', 'Area (sqm)', 'Occupants', 'Electricity (kWh/mo)', 'Water (kL/mo)', 'Waste (kg/mo)', 'Recycled (%)'];
    const rows = activeCampus.areas.map((a) => [
      `"${a.name.replace(/"/g, '""')}"`,
      `"${a.category}"`,
      a.areaSqm,
      a.occupants,
      a.electricityKwh,
      a.waterKl,
      a.wasteKg,
      a.recycledPct,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeCampus.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-audit.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded CSV sheet');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0d2630] text-white">
      {/* Standalone Any Campus Brand */}
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[#facc15] font-bold text-sm tracking-wide">
            <Globe2 className="w-4 h-4 shrink-0" />
            <span>ANY CAMPUS</span>
          </div>
          <div className="text-[11px] text-[#b4cfd9] mt-0.5 truncate">
            Universal College Audit Suite
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-white/80 cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Module Navigation */}
      <nav className="px-3 py-3 space-y-1 border-b border-white/10">
        <div className="px-2.5 text-[10px] font-semibold tracking-wider text-[#8cb3c2] mb-1.5">
          Workspace
        </div>
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'bg-[#145b68] text-[#facc15] font-semibold' : 'text-[#d4e5eb] hover:bg-white/8'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Saved Campuses Directory */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
        <div className="px-2.5 flex items-center justify-between">
          <span className="text-[10px] font-semibold tracking-wider text-[#8cb3c2]">
            Saved Campuses ({campuses.length})
          </span>
          <button
            type="button"
            onClick={handleCreateCampus}
            title="Add new college campus"
            aria-label="Add new college campus"
            className="p-1 rounded hover:bg-white/10 text-[#facc15] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {allCampusSummaries.map(({ campus, metrics: m }) => {
          const active = campus.id === activeCampus.id;
          return (
            <div
              key={campus.id}
              className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                active
                  ? 'bg-[#163f4c] border-[#facc15]/50 text-white'
                  : 'border-transparent text-[#cfe0e6] hover:bg-white/8'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveId(campus.id);
                  setMobileMenuOpen(false);
                }}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <div className="text-xs font-semibold truncate">{campus.name}</div>
                <div className="text-[10px] text-[#9ec0cc] truncate">
                  {campus.location} · Grade {m.grade}
                </div>
              </button>
              {campuses.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteCampus(campus.id)}
                  aria-label={`Delete ${campus.name}`}
                  className="p-1 text-[#fca5a5] opacity-70 hover:opacity-100 cursor-pointer shrink-0"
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
          className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#facc15] border border-dashed border-[#facc15]/40 rounded-lg hover:bg-white/8 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add University / College
        </button>
      </div>

      {/* Back / Switch Workspace Links */}
      <div className="p-3 border-t border-white/10 space-y-1.5">
        <button
          type="button"
          onClick={() => setActivePage('home')}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" />
          Back to Home
        </button>
        <button
          type="button"
          onClick={() => setActivePage('platform')}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#b4cfd9] hover:text-white hover:bg-white/8 rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Switch to ABBS Dashboard
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f2f6f8] text-[#0d2630]">
      {/* Desktop Standalone Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 h-screen sticky top-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[82vw] h-full">{sidebarContent}</div>
          <div className="flex-1 bg-[#0d2630]/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-5 bg-white border-b border-[#d2dfe4] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded hover:bg-[#f2f6f8] cursor-pointer"
              aria-label="Open Any Campus menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#4b6772] truncate">
              Any Campus · <span className="font-semibold text-[#0d2630]">{activeCampus.name}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#d2dfe4] rounded-lg hover:border-[#145b68] cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#145b68]" />
              Report Card
            </button>
            <button
              type="button"
              onClick={() => {
                exportCustomCampusPdf(activeCampus, metrics);
                showToast('Downloaded campus PDF report');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#145b68] text-[#facc15] rounded-lg hover:bg-[#0f4650] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export PDF
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-6xl w-full mx-auto space-y-6">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-[#4b6772]">
                    {activeCampus.campusType} · {activeCampus.location} · {activeCampus.academicYear}
                  </p>
                  <h1 className="text-2xl font-bold text-[#0d2630] mt-0.5">{activeCampus.name}</h1>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('areas')}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#0d2630] text-[#facc15] rounded-lg hover:bg-[#145b68] cursor-pointer"
                  >
                    Edit Buildings &amp; Data
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('compare')}
                    className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#d2dfe4] text-[#0d2630] rounded-lg hover:border-[#145b68] cursor-pointer"
                  >
                    Compare Campuses
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-[#0d2630] text-white rounded-xl p-5 border border-[#145b68]">
                  <div className="text-xs text-[#facc15] font-medium">Overall Grade</div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="font-mono-tabular text-3xl font-bold">{metrics.overallScore}</span>
                    <span className="text-sm font-bold text-[#86efac]">/ 100 ({metrics.grade})</span>
                  </div>
                  <div className="text-[11px] text-[#b4cfd9] mt-1">
                    {activeCampus.areas.length} zones · {activeCampus.totalStudents.toLocaleString()} students
                  </div>
                </div>
                <div className="bg-white border border-[#d2dfe4] rounded-xl p-5">
                  <div className="text-xs text-[#4b6772]">Electricity / mo</div>
                  <div className="font-mono-tabular text-2xl font-bold mt-1">
                    {metrics.totalElec.toLocaleString()} <span className="text-xs font-normal text-[#4b6772]">kWh</span>
                  </div>
                  <div className="text-[11px] text-[#d99b26] font-mono-tabular mt-1">
                    {metrics.kwhPerStudent} kWh/student
                  </div>
                </div>
                <div className="bg-white border border-[#d2dfe4] rounded-xl p-5">
                  <div className="text-xs text-[#4b6772]">Water / mo</div>
                  <div className="font-mono-tabular text-2xl font-bold mt-1">
                    {metrics.totalWater.toLocaleString()} <span className="text-xs font-normal text-[#4b6772]">kL</span>
                  </div>
                  <div className="text-[11px] text-[#145b68] font-mono-tabular mt-1">
                    {metrics.klPerStudent} kL/student
                  </div>
                </div>
                <div className="bg-white border border-[#d2dfe4] rounded-xl p-5">
                  <div className="text-xs text-[#4b6772]">Waste Diversion</div>
                  <div className="font-mono-tabular text-2xl font-bold mt-1">
                    {metrics.diversionPct}<span className="text-xs font-normal text-[#4b6772]">%</span>
                  </div>
                  <div className="text-[11px] text-[#1b4d3a] font-mono-tabular mt-1">
                    {metrics.recycledWaste.toLocaleString()} / {metrics.totalWaste.toLocaleString()} kg
                  </div>
                </div>
                <div className="bg-white border border-[#d2dfe4] rounded-xl p-5">
                  <div className="text-xs text-[#4b6772]">Annual Footprint</div>
                  <div className="font-mono-tabular text-2xl font-bold mt-1">
                    {metrics.annualCo2Tonnes} <span className="text-xs font-normal text-[#4b6772]">tCO₂e</span>
                  </div>
                  <div className="text-[11px] text-[#a63d32] font-mono-tabular mt-1">
                    ₹{(metrics.annualCostInr / 100000).toFixed(2)} L / yr
                  </div>
                </div>
              </div>

              {/* Pillar Breakdown + Recommendations */}
              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 bg-white border border-[#d2dfe4] rounded-xl p-5 space-y-4">
                  <h2 className="text-sm font-bold text-[#0d2630]">Score Breakdown by Pillar</h2>
                  {[
                    { label: 'Energy Efficiency (40% weight)', score: metrics.energyScore, color: 'bg-[#d99b26]', note: `${metrics.kwhPerSqm} kWh/m²` },
                    { label: 'Water Stewardship (30% weight)', score: metrics.waterScore, color: 'bg-[#145b68]', note: `${metrics.klPerStudent} kL/student` },
                    { label: 'Waste Diversion (30% weight)', score: metrics.wasteScore, color: 'bg-[#1b4d3a]', note: `Target ${activeCampus.wasteTargetPct}%` },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0d2630]">{item.label}</span>
                        <span className="font-mono-tabular font-bold text-[#0d2630]">{item.score}/100</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#e6eef1] overflow-hidden">
                        <div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.score}%` }} />
                      </div>
                      <div className="text-[11px] text-[#4b6772]">{item.note}</div>
                    </div>
                  ))}
                </div>

                <div className="lg:col-span-7 bg-white border border-[#d2dfe4] rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#0d2630] mb-3">Priority Action Recommendations</h2>
                    <div className="space-y-2.5">
                      {metrics.recommendations.map((rec, i) => (
                        <div key={i} className="text-xs text-[#23414c] leading-relaxed pb-2.5 border-b border-[#eaf0f2] last:border-b-0">
                          <span className="font-mono-tabular font-bold text-[#145b68] mr-2">0{i + 1}.</span>
                          {rec}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="pt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="text-xs font-semibold text-[#145b68] underline cursor-pointer"
                    >
                      Open full report &amp; downloads
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* PROFILE & TARIFFS TAB */}
          {activeTab === 'profile' && (
            <section className="bg-white border border-[#d2dfe4] rounded-xl p-6 space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[#0d2630]">Campus Profile &amp; Calculation Rates</h1>
                <p className="text-xs text-[#4b6772] mt-0.5">
                  Customize institution details, student headcount, tariffs, and grid emission factors. Changes save automatically.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-[#4b6772]">University / College Name</span>
                  <input
                    type="text"
                    value={activeCampus.name}
                    onChange={(e) => updateActive({ name: e.target.value })}
                    className="mt-1 w-full px-3 py-2 text-sm bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">City / Location</span>
                  <input
                    type="text"
                    value={activeCampus.location}
                    onChange={(e) => updateActive({ location: e.target.value })}
                    className="mt-1 w-full px-3 py-2 text-sm bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">Academic Year</span>
                  <input
                    type="text"
                    value={activeCampus.academicYear}
                    onChange={(e) => updateActive({ academicYear: e.target.value })}
                    className="mt-1 w-full px-3 py-2 text-sm bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">Institution Type</span>
                  <select
                    value={activeCampus.campusType}
                    onChange={(e) => updateActive({ campusType: e.target.value })}
                    className="mt-1 w-full px-3 py-2 text-sm bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  >
                    {CAMPUS_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">Total Students</span>
                  <input
                    type="number"
                    min={1}
                    value={activeCampus.totalStudents}
                    onChange={(e) => updateActive({ totalStudents: Math.max(1, Number(e.target.value) || 1) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">Electricity Tariff (₹/kWh)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={activeCampus.electricityTariffInr}
                    onChange={(e) => updateActive({ electricityTariffInr: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">Water Tariff (₹/kL)</span>
                  <input
                    type="number"
                    step="1"
                    min={0}
                    value={activeCampus.waterTariffInr}
                    onChange={(e) => updateActive({ waterTariffInr: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">Grid Factor (kg CO₂e/kWh)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={activeCampus.gridEmissionFactorKgPerKwh}
                    onChange={(e) => updateActive({ gridEmissionFactorKgPerKwh: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#4b6772]">Recycling Target (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={activeCampus.wasteTargetPct}
                    onChange={(e) => updateActive({ wasteTargetPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                  />
                </label>
              </div>
            </section>
          )}

          {/* BUILDINGS & ZONES TAB */}
          {activeTab === 'areas' && (
            <div className="space-y-5">
              <form onSubmit={handleAddArea} className="bg-white border border-[#d2dfe4] rounded-xl p-5">
                <h2 className="text-sm font-bold text-[#0d2630] mb-3 flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-[#145b68]" /> Add Building or Campus Zone
                </h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#4b6772]">Name *</span>
                    <input
                      type="text"
                      placeholder="e.g., Girls Hostel, Science Block"
                      value={newArea.name}
                      onChange={(e) => setNewArea({ ...newArea, name: e.target.value })}
                      className="mt-1 w-full px-3 py-2 text-xs bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#4b6772]">Category</span>
                    <select
                      value={newArea.category}
                      onChange={(e) => setNewArea({ ...newArea, category: e.target.value as CustomCampusArea['category'] })}
                      className="mt-1 w-full px-3 py-2 text-xs bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                    >
                      {AREA_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#4b6772]">Floor Area (m²)</span>
                    <input
                      type="number"
                      min={0}
                      value={newArea.areaSqm}
                      onChange={(e) => setNewArea({ ...newArea, areaSqm: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#4b6772]">Occupants</span>
                    <input
                      type="number"
                      min={0}
                      value={newArea.occupants}
                      onChange={(e) => setNewArea({ ...newArea, occupants: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#4b6772]">Electricity (kWh/mo)</span>
                    <input
                      type="number"
                      min={0}
                      value={newArea.electricityKwh}
                      onChange={(e) => setNewArea({ ...newArea, electricityKwh: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#4b6772]">Water (kL/mo)</span>
                    <input
                      type="number"
                      min={0}
                      value={newArea.waterKl}
                      onChange={(e) => setNewArea({ ...newArea, waterKl: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[#4b6772]">Waste (kg/mo)</span>
                    <input
                      type="number"
                      min={0}
                      value={newArea.wasteKg}
                      onChange={(e) => setNewArea({ ...newArea, wasteKg: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                    />
                  </label>
                  <div className="flex items-end gap-2">
                    <label className="block flex-1">
                      <span className="text-[11px] font-semibold text-[#4b6772]">Recycled (%)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={newArea.recycledPct}
                        onChange={(e) => setNewArea({ ...newArea, recycledPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                        className="mt-1 w-full px-3 py-2 text-xs font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded-lg"
                      />
                    </label>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold bg-[#145b68] text-[#facc15] rounded-lg hover:bg-[#0f4650] whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>
              </form>

              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-white border border-[#d2dfe4] rounded-xl p-5 overflow-x-auto">
                  <h2 className="text-sm font-bold text-[#0d2630] mb-3">Buildings &amp; Zones (Editable)</h2>
                  <table className="w-full text-xs text-left min-w-[540px]">
                    <thead>
                      <tr className="border-b border-[#d2dfe4] text-[#4b6772]">
                        <th className="py-2 pr-2 font-semibold">Zone</th>
                        <th className="py-2 pr-2 font-semibold">kWh/mo</th>
                        <th className="py-2 pr-2 font-semibold">kL/mo</th>
                        <th className="py-2 pr-2 font-semibold">kg/mo</th>
                        <th className="py-2 pr-2 font-semibold">Recycled %</th>
                        <th className="py-2 text-right font-semibold">Delete</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eaf0f2]">
                      {activeCampus.areas.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2 pr-2">
                            <div className="font-semibold text-[#0d2630]">{a.name}</div>
                            <div className="text-[10px] text-[#4b6772]">
                              {a.category} · {a.areaSqm.toLocaleString()} m²
                            </div>
                          </td>
                          <td className="py-2 pr-2">
                            <input
                              type="number"
                              min={0}
                              value={a.electricityKwh}
                              onChange={(e) => handleAreaChange(a.id, { electricityKwh: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-20 px-2 py-1 font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded"
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <input
                              type="number"
                              min={0}
                              value={a.waterKl}
                              onChange={(e) => handleAreaChange(a.id, { waterKl: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-16 px-2 py-1 font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded"
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <input
                              type="number"
                              min={0}
                              value={a.wasteKg}
                              onChange={(e) => handleAreaChange(a.id, { wasteKg: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-16 px-2 py-1 font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded"
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={a.recycledPct}
                              onChange={(e) => handleAreaChange(a.id, { recycledPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                              className="w-14 px-2 py-1 font-mono-tabular bg-[#f2f6f8] border border-[#d2dfe4] rounded"
                            />
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveArea(a.id)}
                              aria-label={`Remove ${a.name}`}
                              className="p-1.5 text-[#a63d32] hover:bg-[#fee2e2] rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#d2dfe4] rounded-xl p-5">
                  <h2 className="text-sm font-bold text-[#0d2630] mb-3">Resource Mix by Zone</h2>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={areaChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#4b6772' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#4b6772' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="Electricity" name="kWh" fill="#d99b26" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Water_x10" name="Water (kL×10)" fill="#145b68" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Waste_x10" name="Waste (kg×10)" fill="#1b4d3a" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* COMPARE CAMPUSES TAB */}
          {activeTab === 'compare' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-[#0d2630]">Multi-Campus Benchmark Comparison</h1>
                  <p className="text-xs text-[#4b6772] mt-0.5">
                    Compare per-student efficiency across all saved colleges.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0d2630] bg-white border border-[#d2dfe4] px-3 py-2 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAbbsRef}
                    onChange={(e) => setIncludeAbbsRef(e.target.checked)}
                    className="accent-[#145b68]"
                  />
                  Include ABBS Bengaluru ({abbsBenchmark.latestMonth}) reference
                </label>
              </div>

              {/* Ranked Campus Leaderboard Podium */}
              <div className="bg-white border border-[#d2dfe4] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0d2630] flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#d99b26]" />
                    Live Campus Leaderboard
                  </h2>
                  <span className="text-[11px] text-[#4b6772] font-mono-tabular">
                    {rankedLeaderboard.length} campus{rankedLeaderboard.length === 1 ? '' : 'es'} ranked
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {rankedLeaderboard.slice(0, 3).map((entry, idx) => (
                    <div
                      key={entry.fullName}
                      className={`rounded-xl border p-4 space-y-2 ${
                        idx === 0
                          ? 'bg-[#fefce8] border-[#e6ad3a]'
                          : entry.isCurrent
                            ? 'bg-[#eef6f8] border-[#145b68]'
                            : 'bg-[#f7fafb] border-[#d2dfe4]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className={idx === 0 ? 'text-[#92400e]' : 'text-[#145b68]'}>
                          #{idx + 1} {idx === 0 ? 'Leader' : idx === 1 ? 'Runner-Up' : 'Third Place'}
                        </span>
                        <span className="font-mono-tabular text-[#0d2630]">{entry.grade}</span>
                      </div>
                      <div className="text-sm font-bold text-[#0d2630] truncate">{entry.fullName}</div>
                      <div className="flex items-end justify-between">
                        <div>
                          <div className="font-mono-tabular text-2xl font-bold text-[#0d2630]">{entry.score}</div>
                          <div className="text-[10px] text-[#4b6772]">Composite Score / 100</div>
                        </div>
                        <div className="text-right text-[11px] text-[#4b6772] font-mono-tabular space-y-0.5">
                          <div>{entry.kwhPerStudent} kWh/st</div>
                          <div>{entry.diversionPct}% diverted</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-5">
                <div className="bg-white border border-[#d2dfe4] rounded-xl p-5">
                  <h2 className="text-sm font-bold text-[#0d2630] mb-3">Electricity per Student (kWh/mo)</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparisonData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4b6772' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#4b6772' }} />
                        <Tooltip />
                        <Bar dataKey="kwhPerStudent" name="kWh / student" fill="#d99b26" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-[#d2dfe4] rounded-xl p-5">
                  <h2 className="text-sm font-bold text-[#0d2630] mb-3">Recycling / Diversion Rate (%)</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparisonData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4b6772' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#4b6772' }} domain={[0, 100]} />
                        <Tooltip />
                        <Bar dataKey="diversionPct" name="Diversion %" fill="#145b68" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#d2dfe4] rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#f2f6f8] border-b border-[#d2dfe4] text-left text-[#4b6772]">
                      <th className="py-2.5 px-4 font-semibold">Campus</th>
                      <th className="py-2.5 px-4 font-semibold text-right">kWh / Student</th>
                      <th className="py-2.5 px-4 font-semibold text-right">kL / Student</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Diversion %</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Annual CO₂ (t)</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf0f2]">
                    {comparisonData.map((row) => (
                      <tr key={row.fullName} className={row.isCurrent ? 'bg-[#e8f2f5]' : ''}>
                        <td className="py-3 px-4 font-semibold text-[#0d2630]">
                          {row.fullName}
                          {row.isCurrent && <span className="ml-2 text-[10px] font-medium text-[#145b68]">(Selected)</span>}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular">{row.kwhPerStudent}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular">{row.klPerStudent}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular">{row.diversionPct}%</td>
                        <td className="py-3 px-4 text-right font-mono-tabular">{row.annualCo2Tonnes}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#145b68]">{row.grade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REPORTS & EXPORT TAB */}
          {activeTab === 'reports' && (
            <div className="bg-white border border-[#d2dfe4] rounded-xl p-6 space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[#0d2630]">Reports &amp; Downloads</h1>
                <p className="text-xs text-[#4b6772] mt-0.5">
                  Export a standalone sustainability audit package strictly for <strong>{activeCampus.name}</strong>.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    exportCustomCampusPdf(activeCampus, metrics);
                    showToast('Downloaded PDF report');
                  }}
                  className="text-left p-5 rounded-xl border border-[#d2dfe4] hover:border-[#145b68] bg-[#f7fafb] cursor-pointer space-y-2"
                >
                  <Download className="w-5 h-5 text-[#145b68]" />
                  <div className="text-sm font-bold text-[#0d2630]">PDF Audit Report</div>
                  <div className="text-xs text-[#4b6772]">Executive summary, scores, zones, and action priorities.</div>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadNaacPack}
                  className="text-left p-5 rounded-xl border border-[#145b68]/45 hover:border-[#145b68] bg-[#eef6f8] cursor-pointer space-y-2"
                >
                  <Trophy className="w-5 h-5 text-[#145b68]" />
                  <div className="text-sm font-bold text-[#0d2630]">NAAC Criterion 7 Pack</div>
                  <div className="text-xs text-[#4b6772]">Printable evidence binder covering 7.1.2, 7.1.3 &amp; 7.1.6.</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportCustomCampusExcel(activeCampus, metrics);
                    showToast('Downloaded Excel workbook');
                  }}
                  className="text-left p-5 rounded-xl border border-[#d2dfe4] hover:border-[#145b68] bg-[#f7fafb] cursor-pointer space-y-2"
                >
                  <FileSpreadsheet className="w-5 h-5 text-[#1b4d3a]" />
                  <div className="text-sm font-bold text-[#0d2630]">Excel Workbook (.xlsx)</div>
                  <div className="text-xs text-[#4b6772]">Structured building-level metrics and tariff inputs.</div>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="text-left p-5 rounded-xl border border-[#d2dfe4] hover:border-[#145b68] bg-[#f7fafb] cursor-pointer space-y-2"
                >
                  <FileText className="w-5 h-5 text-[#d99b26]" />
                  <div className="text-sm font-bold text-[#0d2630]">CSV Data Table</div>
                  <div className="text-xs text-[#4b6772]">Portable spreadsheet ready for Google Sheets or BI tools.</div>
                </button>
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0d2630] text-[#facc15] rounded-lg hover:bg-[#145b68] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Preview Executive Report Card
                </button>
                <button
                  type="button"
                  onClick={handleDownloadNaacPack}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white border border-[#d2dfe4] text-[#0d2630] rounded-lg hover:border-[#145b68] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export NAAC Binder (HTML)
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Report Card Preview Modal */}
      {reportModalOpen && (
        <EarthPopupFrame
          kicker={`${activeCampus.campusType.toUpperCase()} · REPORT CARD`}
          title={activeCampus.name}
          subtitle={`${activeCampus.location} · Academic Year ${activeCampus.academicYear}`}
          icon={<Globe2 className="w-5 h-5" />}
          onClose={() => setReportModalOpen(false)}
          closeLabel="Close report card"
          maxWidthClass="max-w-[600px]"
          bodyClassName="p-5 sm:p-6 space-y-4"
          footer={
            <>
              <span className="font-mono-tabular text-xs font-bold text-[#145b68]">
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
                  className="font-pixel-ui text-[10px] px-3.5 py-1.5 rounded-lg bg-[#145b68] text-[#facc15] border border-[#0d2630] cursor-pointer"
                >
                  Download PDF
                </button>
              </div>
            </>
          }
        >
          <p className="text-[14px] text-[#1e2f26] leading-relaxed">
            Evaluated <strong>{activeCampus.areas.length} campus zones</strong> serving{' '}
            <strong>{activeCampus.totalStudents.toLocaleString()} students</strong> ({metrics.totalSqm.toLocaleString()} m²).
          </p>
          <EarthPopupCheckGrid
            items={[
              `Electricity: ${metrics.totalElec.toLocaleString()} kWh/mo (${metrics.kwhPerStudent}/student)`,
              `Water: ${metrics.totalWater.toLocaleString()} kL/mo (${metrics.klPerStudent}/student)`,
              `Waste: ${metrics.totalWaste.toLocaleString()} kg/mo (${metrics.diversionPct}% recycled)`,
              `Footprint: ${metrics.annualCo2Tonnes} tCO₂e & ₹${metrics.annualCostInr.toLocaleString()}/yr`,
            ]}
          />
          <EarthPopupFocusBox label="Top Priority Recommendation">
            {metrics.recommendations[0] ||
              'All campus zones are performing solidly! Continue logging monthly readings to monitor trends.'}
          </EarthPopupFocusBox>
        </EarthPopupFrame>
      )}
    </div>
  );
}
