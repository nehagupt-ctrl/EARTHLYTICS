import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  Bot,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  Pencil,
  QrCode,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../data/assets';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { computeBuildingGreenGrade, getSpotIssueMeta } from '../lib/campusExperience';
import { exportAuditExcel, exportAuditPdf } from '../lib/exports';
import { BuildingPortrait } from './PixelArt';
import { EarthPopupFrame } from './EarthPopupFrame';
import { FloorAuditChecklist } from './FloorAuditChecklist';
import type { CampusBuilding } from '../types/earthlytics';

export function BuildingTerminal() {
  const {
    selectedBuildingId,
    setSelectedBuildingId,
    buildingTerminalTab,
    setBuildingTerminalTab,
    buildings,
    logs,
    anomalies,
    spotIssues,
    tasks,
    settings,
    roleMode,
    user,
    setAccessModalOpen,
    updateBuilding,
    navigateToModule,
    setAiFocusBuildingCode,
    openSpotModal,
    resolveSpotIssue,
  } = useEarthlytics();

  const building = buildings.find((b) => b.id === selectedBuildingId) ?? null;

  const tab = buildingTerminalTab;
  const setTab = setBuildingTerminalTab;
  const [resourceView, setResourceView] = useState<'electricity' | 'water' | 'waste'>('electricity');

  // Concept kiosk simulator slider
  const [simScale, setSimScale] = useState(50);

  // Admin inline edit state
  const [editDraft, setEditDraft] = useState<Partial<CampusBuilding> | null>(null);

  const chartData = useMemo(() => {
    if (!building) return [];
    const months = [...new Set(logs.map((l) => l.month))].sort();
    return months.map((m) => ({
      month: m.slice(5),
      value: logs.find((l) => l.buildingId === building.id && l.month === m && l.resource === resourceView)?.value ?? 0,
    }));
  }, [building, logs, resourceView]);

  if (!building) return null;

  const buildingAnomalies = anomalies.filter((a) => a.buildingId === building.id && a.status !== 'resolved');
  const buildingOpenSpots = spotIssues.filter((s) => s.buildingId === building.id && s.status === 'open');
  const greenGrade = computeBuildingGreenGrade({ building, logs, anomalies, spotIssues });
  const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
  const latestE = logs.find((l) => l.buildingId === building.id && l.month === latestMonth && l.resource === 'electricity')?.value ?? building.baselineElectricityKwh;
  const latestW = logs.find((l) => l.buildingId === building.id && l.month === latestMonth && l.resource === 'water')?.value ?? building.baselineWaterKl;
  const latestS = logs.find((l) => l.buildingId === building.id && l.month === latestMonth && l.resource === 'waste')?.value ?? building.baselineWasteKg;

  const startEdit = () => {
    setEditDraft({
      name: building.name,
      floors: building.floors,
      floorAreaSqm: building.floorAreaSqm,
      occupancy: building.occupancy,
      description: building.description,
    });
    setTab('edit');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    await updateBuilding(building.id, editDraft);
    setTab('overview');
  };

  const unit = resourceView === 'electricity' ? 'kWh' : resourceView === 'water' ? 'kL' : 'kg';
  const chartColor = resourceView === 'electricity' ? '#d99b26' : resourceView === 'water' ? '#145b68' : '#1b4d3a';

  return (
    <EarthPopupFrame
      kicker={`${building.code} · BUILDING TERMINAL`}
      title={building.name}
      subtitle={`${building.floors} floor${building.floors === 1 ? '' : 's'} · ${building.floorAreaSqm.toLocaleString()} sq m · Occupancy ${building.occupancy}`}
      icon={<Building2 className="w-5 h-5" />}
      onClose={() => {
        setSelectedBuildingId(null);
        setTab('overview');
      }}
      closeLabel="Close Building Terminal"
      maxWidthClass="max-w-4xl"
      bodyClassName="p-0 flex flex-col overflow-hidden"
      headerActions={
        <a
          href={CAMPUS_ASSETS.turiya360Url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 font-pixel-ui text-[10px] font-semibold px-3 py-1.5 rounded-lg bg-[#1e3a8a] text-white border border-[#facc15] hover:brightness-110 whitespace-nowrap"
        >
          360° Tour <ExternalLink className="w-3.5 h-3.5" />
        </a>
      }
    >

        {/* Dynamic Role Banner */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-xs border-b ${
            roleMode === 'manage'
              ? 'bg-[#dcfce7] border-[#86efac] text-[#10201a]'
              : roleMode === 'monitor'
                ? 'bg-[#e0f2fe] border-[#bae6fd] text-[#10201a]'
                : 'bg-[#fef9c3] border-[#fde047] text-[#10201a]'
          }`}
        >
          <span className="font-semibold">
            {roleMode === 'manage'
              ? 'Manage Mode · Full edit access enabled for this building'
              : roleMode === 'monitor'
                ? 'Monitor Mode · Verified read-only metrics & report downloads'
                : user
                  ? 'Explore Mode · Student learning & sustainability tips'
                  : 'Guest Explore Mode · Sign in to track persistent progress or unlock role tools'}
          </span>
          <div className="flex items-center gap-2">
            {roleMode === 'manage' && (
              <>
                <button
                  type="button"
                  onClick={startEdit}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#1b4d3a] text-white rounded font-semibold cursor-pointer"
                >
                  <Pencil className="w-3 h-3" /> Edit Building
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBuildingId(null);
                    navigateToModule('overview');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#1b4d3a] text-[#1b4d3a] rounded font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-3 h-3" /> Admin Dashboard
                </button>
              </>
            )}
            {roleMode === 'monitor' && (
              <>
                <button
                  type="button"
                  onClick={() => exportAuditPdf({ buildings, logs, anomalies, tasks, settings })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#145b68] text-white rounded font-semibold cursor-pointer"
                >
                  <Download className="w-3 h-3" /> PDF Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void exportAuditExcel(buildings, logs, tasks);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#145b68] text-[#145b68] rounded font-semibold cursor-pointer"
                >
                  Excel
                </button>
              </>
            )}
            {roleMode === 'explore' && !user && (
              <button
                type="button"
                onClick={() => setAccessModalOpen(true)}
                className="px-2.5 py-1 bg-[#10201a] text-[#facc15] rounded font-semibold cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Concept / Near-Campus disclaimers */}
          {building.isConcept && (
            <div className="px-4 py-2.5 rounded-lg bg-[#fef3c7] border border-[#d99b26] text-xs text-[#10201a]">
              <strong>Proposed Concept Station:</strong> This lawn kiosk is an illustrative sustainability proposal, not verified installed campus hardware.
            </div>
          )}
          {building.isNearCampusRef && (
            <div className="px-4 py-2.5 rounded-lg bg-[#e0f2fe] border border-[#145b68]/40 text-xs text-[#10201a]">
              <strong>Near-Campus Residential Reference:</strong> Tracked alongside main ABBS blocks for residential water, power, and waste benchmarking.
            </div>
          )}
          {buildingAnomalies.map((a) => (
            <div
              key={a.id}
              className="flex items-start gap-2.5 px-4 py-2.5 rounded-lg bg-[#fee2e2] border border-[#a63d32]/50 text-xs text-[#7f1d1d]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#a63d32]" />
              <div>
                <strong className="uppercase">{a.severity} Anomaly · {a.resource} (+{a.deviationPct}%):</strong> {a.summary}
              </div>
            </div>
          ))}

          {buildingOpenSpots.map((spot) => (
            <div
              key={spot.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-[#fef3c7] border border-[#d99b26]/60 text-xs text-[#10201a]"
            >
              <div>
                <strong>Spotted Issue · {getSpotIssueMeta(spot.issueType).label}:</strong>{' '}
                {spot.locationHint || 'Needs quick check'}
              </div>
              <button
                type="button"
                onClick={() => void resolveSpotIssue(spot.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1b4d3a] text-white text-[11px] font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3 text-[#86efac]" /> Mark Fixed
              </button>
            </div>
          ))}

          {/* Portrait + Summary Header */}
          <div className="grid md:grid-cols-[260px_1fr] gap-5 items-stretch">
            <div className="rounded-lg overflow-hidden border-2 border-[#10201a] h-48 md:h-auto bg-[#10201a]">
              <BuildingPortrait building={building} className="w-full h-full" />
            </div>
            <div className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <div className="text-xs text-[#52635b]">
                    {building.category.replace('_', ' ')} · {building.floors} floor{building.floors > 1 ? 's' : ''} ·{' '}
                    <span className="font-mono-tabular">{building.floorAreaSqm.toLocaleString()}</span> m² ·{' '}
                    <span className="font-mono-tabular">{building.occupancy}</span> occupants
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#eef6f1] border border-[#1b4d3a]/30 text-xs font-bold text-[#1b4d3a]">
                    <Award className="w-3.5 h-3.5 text-[#d99b26]" />
                    Green Grade {greenGrade.grade} ({greenGrade.score}/100)
                  </div>
                </div>
                <p className="text-sm text-[#10201a] leading-relaxed">{building.description}</p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white border border-[#d9e2dc] rounded-lg p-3">
                  <div className="text-[11px] text-[#52635b]">Electricity ({latestMonth})</div>
                  <div className="font-mono-tabular text-base font-bold text-[#d99b26] mt-0.5">
                    {latestE.toLocaleString()} kWh
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-lg p-3">
                  <div className="text-[11px] text-[#52635b]">Water ({latestMonth})</div>
                  <div className="font-mono-tabular text-base font-bold text-[#145b68] mt-0.5">
                    {latestW.toLocaleString()} kL
                  </div>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-lg p-3">
                  <div className="text-[11px] text-[#52635b]">Waste ({latestMonth})</div>
                  <div className="font-mono-tabular text-base font-bold text-[#1b4d3a] mt-0.5">
                    {latestS.toLocaleString()} kg
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-navigation tabs */}
          <div className="flex items-center gap-1 bg-[#e8efe9] p-1 rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                tab === 'overview' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
              }`}
            >
              Trends & Metrics
            </button>
            <button
              type="button"
              onClick={() => setTab('rooms')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                tab === 'rooms' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
              }`}
            >
              Floor Audit &amp; Spaces
            </button>
            {building.isConcept && (
              <button
                type="button"
                onClick={() => setTab('simulator')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  tab === 'simulator' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" /> Eco Simulator
              </button>
            )}
            {roleMode === 'manage' && (
              <button
                type="button"
                onClick={startEdit}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  tab === 'edit' ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                }`}
              >
                Edit Building
              </button>
            )}
          </div>

          {tab === 'overview' && (
            <div className="bg-white border border-[#d9e2dc] rounded-lg p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-bold text-[#10201a]">6-Month Resource Trend</h3>
                <div className="flex gap-1 bg-[#f6f8f5] p-1 rounded border border-[#d9e2dc]">
                  {(['electricity', 'water', 'waste'] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setResourceView(res)}
                      className={`px-2.5 py-1 text-xs font-semibold capitalize rounded cursor-pointer ${
                        resourceView === res ? 'bg-[#10201a] text-white' : 'text-[#52635b]'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52635b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                    <Tooltip
                      formatter={(val: unknown) => [`${Number(val).toLocaleString()} ${unit}`, resourceView]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={chartColor}
                      fill={chartColor}
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {tab === 'rooms' && (
            <div className="space-y-5">
              <FloorAuditChecklist building={building} baseGradeScore={greenGrade.score} />
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-white border border-[#d9e2dc] rounded-lg p-4">
                  <div className="flex items-center gap-2 text-[#10201a] font-bold text-sm mb-3">
                    <Building2 className="w-4 h-4 text-[#1b4d3a]" />
                    Key Interior Spaces
                  </div>
                  <ul className="space-y-2 text-xs text-[#52635b]">
                    {building.interiorRooms.map((room) => (
                      <li key={room} className="pb-2 border-b border-[#f0f4f1] last:border-b-0 last:pb-0 text-[#10201a]">
                        {room}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="bg-white border border-[#d9e2dc] rounded-lg p-4">
                  <h3 className="text-sm font-bold text-[#10201a] mb-3">Conservation Guidance</h3>
                  <ul className="space-y-2.5 text-xs text-[#52635b] leading-relaxed">
                    {building.tips.map((tip) => (
                      <li key={tip} className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {tab === 'simulator' && building.isConcept && (
            <div className="bg-white border border-[#d9e2dc] rounded-lg p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#10201a]">
                {building.name} — Interactive Sizing Simulator
              </h3>
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1.5">
                  <span>Deployment Scale ({simScale}% capacity)</span>
                  <span className="font-mono-tabular text-[#1b4d3a]">{simScale}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={simScale}
                  onChange={(e) => setSimScale(Number(e.target.value))}
                  className="w-full accent-[#1b4d3a]"
                />
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                {building.code === 'ENK' && (
                  <>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Simulated PV Size</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                        {(0.2 * simScale).toFixed(1)} kWp
                      </div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Monthly Solar Yield</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#d99b26]">
                        {Math.round(25 * simScale).toLocaleString()} kWh
                      </div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Est. Annual Offset</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#145b68]">
                        {Math.round(25 * simScale * 12 * settings.gridEmissionFactorKgPerKwh).toLocaleString()} kg CO2
                      </div>
                    </div>
                  </>
                )}
                {building.code === 'WTK' && (
                  <>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Roof Catchment Modeled</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#145b68]">
                        {Math.round(12 * simScale).toLocaleString()} m²
                      </div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Annual Harvest Potential</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                        {Math.round(12 * simScale * 0.97 * 0.8).toLocaleString()} kL/yr
                      </div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Est. Water Value</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#d99b26]">
                        ₹{Math.round(12 * simScale * 0.97 * 0.8 * settings.waterTariffInr).toLocaleString()}
                      </div>
                    </div>
                  </>
                )}
                {building.code === 'WSK' && (
                  <>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Sorting Capture Rate</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#1b4d3a]">
                        {Math.round(simScale * 0.9)}%
                      </div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Diverted Organics / Mo</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#d99b26]">
                        {Math.round(12 * simScale)} kg
                      </div>
                    </div>
                    <div className="bg-[#f6f8f5] p-3 rounded border border-[#d9e2dc]">
                      <div className="text-[11px] text-[#52635b]">Compost Output / Mo</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#145b68]">
                        {Math.round(3.6 * simScale)} kg
                      </div>
                    </div>
                  </>
                )}
              </div>
              <p className="text-xs text-[#52635b]">
                Illustrative concept estimates only. Verify site engineering before capital procurement.
              </p>
            </div>
          )}

          {tab === 'edit' && roleMode === 'manage' && editDraft && (
            <form onSubmit={handleSaveEdit} className="bg-white border border-[#d9e2dc] rounded-lg p-5 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#52635b] mb-1">Building Name</label>
                  <input
                    type="text"
                    required
                    value={editDraft.name ?? ''}
                    onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#52635b] mb-1">Floors</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={editDraft.floors ?? 1}
                      onChange={(e) => setEditDraft({ ...editDraft, floors: Number(e.target.value) })}
                      className="w-full px-2 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5] font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52635b] mb-1">Area m²</label>
                    <input
                      type="number"
                      min={10}
                      value={editDraft.floorAreaSqm ?? 100}
                      onChange={(e) => setEditDraft({ ...editDraft, floorAreaSqm: Number(e.target.value) })}
                      className="w-full px-2 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5] font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#52635b] mb-1">Occ.</label>
                    <input
                      type="number"
                      min={1}
                      value={editDraft.occupancy ?? 10}
                      onChange={(e) => setEditDraft({ ...editDraft, occupancy: Number(e.target.value) })}
                      className="w-full px-2 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5] font-mono-tabular"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#52635b] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editDraft.description ?? ''}
                  onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#d9e2dc] rounded bg-[#f6f8f5]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTab('overview')}
                  className="px-4 py-2 text-xs font-semibold border border-[#d9e2dc] rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          )}

          {/* Quick Module Links */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#d9e2dc]">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedBuildingId(null);
                  navigateToModule('electricity');
                }}
                className="text-xs font-semibold px-3 py-1.5 bg-white border border-[#d9e2dc] rounded hover:border-[#d99b26] cursor-pointer"
              >
                Electricity Audit
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedBuildingId(null);
                  navigateToModule('water');
                }}
                className="text-xs font-semibold px-3 py-1.5 bg-white border border-[#d9e2dc] rounded hover:border-[#145b68] cursor-pointer"
              >
                Water Audit
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedBuildingId(null);
                  navigateToModule('waste');
                }}
                className="text-xs font-semibold px-3 py-1.5 bg-white border border-[#d9e2dc] rounded hover:border-[#1b4d3a] cursor-pointer"
              >
                Waste Management
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedBuildingId(null);
                  navigateToModule('green_grades');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 bg-white border border-[#d9e2dc] rounded hover:border-[#1b4d3a] cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#1b4d3a]" />
                Door Poster ({building.code})
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = building.id;
                  setSelectedBuildingId(null);
                  openSpotModal(id);
                }}
                className="text-xs font-semibold px-3 py-1.5 bg-[#fdf2f2] border border-[#f5c2c0] text-[#a63d32] rounded hover:border-[#a63d32] cursor-pointer"
              >
                Spot Leak / AC
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setAiFocusBuildingCode(building.code);
                setSelectedBuildingId(null);
                navigateToModule('ecomind');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 bg-[#1b4d3a] text-[#facc15] rounded hover:bg-[#143b2c] cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              Ask EcoMind AI about {building.code}
            </button>
          </div>
        </div>
    </EarthPopupFrame>
  );
}
