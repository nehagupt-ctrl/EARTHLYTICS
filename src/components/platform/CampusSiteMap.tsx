import { useMemo, useState } from 'react';
import { AlertTriangle, Building2, Droplets, MapPin, QrCode, Recycle, Sun, Zap } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { BUILDING_GEO_COORDS, getCampusSiteMapPosition } from '../../lib/campusGeo';
import type { CampusBuilding, ResourceType } from '../../types/earthlytics';

export function CampusSiteMap({
  title = 'Interactive ABBS Campus Resource Map',
}: {
  title?: string;
}) {
  const {
    buildings,
    logs,
    anomalies,
    setSelectedBuildingId,
    setActiveModule,
  } = useEarthlytics();

  const [resource, setResource] = useState<ResourceType>('electricity');
  const [inspectId, setInspectId] = useState<string>('adm');
  const [showConceptKiosks, setShowConceptKiosks] = useState(true);

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);

  const visibleBuildings = useMemo(
    () => (showConceptKiosks ? buildings : buildings.filter((b) => !b.isConcept)),
    [buildings, showConceptKiosks]
  );

  const metricByBuilding = useMemo(() => {
    const map = new Map<
      string,
      { value: number; unit: string; intensityLabel: string; intensityNum: number; openAnomalies: number }
    >();
    for (const b of buildings) {
      const val = latestLogs.find((l) => l.buildingId === b.id && l.resource === resource)?.value ?? 0;
      const openAnomalies = anomalies.filter((a) => a.buildingId === b.id && a.status !== 'resolved').length;
      const unit = resource === 'electricity' ? 'kWh' : resource === 'water' ? 'kL' : 'kg';
      const intensityNum =
        resource === 'electricity'
          ? Math.round((val / Math.max(1, b.floorAreaSqm)) * 10) / 10
          : resource === 'water'
            ? Math.round((val * 1000) / Math.max(1, b.occupancy) / 30)
            : Math.round((val / Math.max(1, b.occupancy)) * 10) / 10;
      const intensityLabel =
        resource === 'electricity'
          ? `${intensityNum} kWh/m²`
          : resource === 'water'
            ? `${intensityNum} LPCD`
            : `${intensityNum} kg/person`;
      map.set(b.id, { value: val, unit, intensityLabel, intensityNum, openAnomalies });
    }
    return map;
  }, [anomalies, buildings, latestLogs, resource]);

  const maxVal = useMemo(() => {
    let max = 1;
    for (const b of visibleBuildings) {
      const val = metricByBuilding.get(b.id)?.value ?? 0;
      if (val > max) max = val;
    }
    return max;
  }, [metricByBuilding, visibleBuildings]);

  const selected: CampusBuilding =
    buildings.find((b) => b.id === inspectId) ?? buildings[0];
  const selectedMetrics = metricByBuilding.get(selected.id);
  const selectedGeo = BUILDING_GEO_COORDS[selected.id];

  const accentHex =
    resource === 'electricity' ? '#d99b26' : resource === 'water' ? '#145b68' : '#1b4d3a';

  return (
    <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#1b4d3a]" /> {title}
          </h2>
          <p className="text-xs text-[#52635b] mt-0.5">
            Live building intensity pins, open anomaly alerts, and GPS geofence zones ({latestMonth}). Click any block to inspect.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#edf2ee] rounded-lg" role="group" aria-label="Campus map resource overlay">
            {([
              { id: 'electricity', label: 'Electricity', Icon: Zap },
              { id: 'water', label: 'Water', Icon: Droplets },
              { id: 'waste', label: 'Waste', Icon: Recycle },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={resource === id}
                onClick={() => setResource(id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  resource === id ? 'bg-white text-[#10201a] shadow-sm' : 'text-[#52635b]'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#52635b] px-2.5 py-1.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] cursor-pointer">
            <input
              type="checkbox"
              checked={showConceptKiosks}
              onChange={(e) => setShowConceptKiosks(e.target.checked)}
              className="accent-[#1b4d3a]"
            />
            Concept kiosks (3)
          </label>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 items-stretch">
        {/* Interactive Architectural Site Map */}
        <div
          className="lg:col-span-2 relative min-h-[340px] sm:min-h-[380px] rounded-xl border border-[#d9e2dc] bg-[#edf4ef] overflow-hidden"
          data-testid="campus-site-map"
        >
          <svg
            viewBox="0 0 1000 560"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {/* Grid lines */}
            <defs>
              <pattern id="abbs-site-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#dbe6de" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="1000" height="560" fill="url(#abbs-site-grid)" />

            {/* Campus lawn quad */}
            <rect x="260" y="145" width="470" height="245" rx="22" fill="#dfeee4" stroke="#b9d7c5" strokeWidth="1.5" />
            {/* Main Andrahalli perimeter loop & spine road */}
            <path d="M 45 480 L 955 480" stroke="#cbd8cf" strokeWidth="18" strokeLinecap="round" />
            <path d="M 45 480 L 955 480" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="8 8" />
            <path d="M 225 90 L 225 480 M 775 90 L 775 480 M 225 110 L 775 110" fill="none" stroke="#d1ded6" strokeWidth="10" strokeLinejoin="round" />

            {/* Zone watermarks */}
            <text x="500" y="180" textAnchor="middle" fontSize="11" fontWeight="700" fill="#6b8476" letterSpacing="2.5">
              ABBS CENTRAL GREEN QUAD
            </text>
            <rect x="768" y="18" width="212" height="114" rx="12" fill="#f7faf8" stroke="#c7d6cc" strokeDasharray="4 4" />
            <text x="874" y="122" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#52635b">
              NEAR-CAMPUS HOSTEL ZONE (HST)
            </text>
          </svg>

          {/* Interactive Building Pins */}
          {visibleBuildings.map((b) => {
            const { xPct, yPct } = getCampusSiteMapPosition(b);
            const metrics = metricByBuilding.get(b.id);
            const ratio = maxVal > 0 ? (metrics?.value ?? 0) / maxVal : 0;
            const isSelected = selected.id === b.id;
            const hasAlert = (metrics?.openAnomalies ?? 0) > 0;
            const sizeCls = b.isConcept
              ? 'px-2 py-1 text-[10px] border-dashed'
              : ratio >= 0.65
                ? 'px-2.5 py-1.5 text-[11px]'
                : 'px-2 py-1 text-[11px]';

            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setInspectId(b.id)}
                aria-label={`Inspect ${b.code} ${b.shortName}: ${metrics?.value.toLocaleString() ?? 0} ${metrics?.unit ?? ''}`}
                aria-pressed={isSelected}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border transition-transform cursor-pointer shadow-sm ${sizeCls} ${
                  isSelected
                    ? 'bg-[#10201a] text-[#facc15] border-[#10201a] scale-105 z-20'
                    : hasAlert
                      ? 'bg-[#fdf2f2] text-[#a63d32] border-[#a63d32] hover:scale-105 z-10'
                      : b.isConcept
                        ? 'bg-white/90 text-[#145b68] border-[#145b68] hover:scale-105'
                        : 'bg-white text-[#10201a] border-[#1b4d3a]/45 hover:border-[#1b4d3a] hover:scale-105'
                }`}
              >
                <span className="flex items-center gap-1 font-mono-tabular font-bold whitespace-nowrap">
                  {hasAlert && <AlertTriangle className="w-3 h-3 shrink-0" />}
                  {b.code}
                  {!b.isConcept && (
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: isSelected ? '#facc15' : accentHex }}
                    />
                  )}
                </span>
                <span className={`block text-[9px] font-mono-tabular whitespace-nowrap ${isSelected ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                  {b.isConcept ? 'Concept' : `${(metrics?.value ?? 0).toLocaleString()} ${metrics?.unit ?? ''}`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Building Quick Inspector */}
        <aside className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono-tabular font-bold text-[#1b4d3a]">
                  {selected.code} · {selected.isConcept ? 'Proposed Kiosk' : selected.isNearCampusRef ? 'Near-Campus Ref' : selected.category.replace('_', ' ')}
                </div>
                <h3 className="text-base font-bold text-[#10201a] leading-snug mt-0.5">
                  {selected.name}
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1b4d3a] bg-white border border-[#d9e2dc] px-2 py-1 rounded">
                <Sun className="w-3 h-3 text-[#d99b26]" />
                {selected.category === 'solar' ? 'Solar Node' : `${selected.floors}F`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-white border border-[#d9e2dc]">
                <div className="text-[11px] text-[#52635b] capitalize">{resource} ({latestMonth})</div>
                <div className="font-mono-tabular font-bold text-sm text-[#10201a] mt-0.5">
                  {(selectedMetrics?.value ?? 0).toLocaleString()} {selectedMetrics?.unit}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-[#d9e2dc]">
                <div className="text-[11px] text-[#52635b]">Intensity</div>
                <div className="font-mono-tabular font-bold text-sm text-[#145b68] mt-0.5">
                  {selectedMetrics?.intensityLabel}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-[#d9e2dc]">
                <div className="text-[11px] text-[#52635b]">Occupants / Area</div>
                <div className="font-mono-tabular font-semibold text-[#10201a] mt-0.5">
                  {selected.occupancy.toLocaleString()} · {selected.floorAreaSqm.toLocaleString()} m²
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-[#d9e2dc]">
                <div className="text-[11px] text-[#52635b]">GPS Geofence Radius</div>
                <div className="font-mono-tabular font-semibold text-[#10201a] mt-0.5">
                  {selectedGeo ? `${selectedGeo.geofenceRadiusMeters} m` : '150 m'}
                </div>
              </div>
            </div>

            {(selectedMetrics?.openAnomalies ?? 0) > 0 && (
              <div className="p-2.5 rounded-lg bg-[#fdf2f2] border border-[#f5c2c0] text-xs text-[#a63d32] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{selectedMetrics?.openAnomalies} open consumption anomaly flagged in this block.</span>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-[#d9e2dc]">
            <button
              type="button"
              onClick={() => setSelectedBuildingId(selected.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer whitespace-nowrap"
            >
              <Building2 className="w-3.5 h-3.5" /> Open Building Terminal
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('qr_log')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-[#1b4d3a]" /> Open Geofenced QR Logger
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
