import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ClipboardPlus,
  Droplets,
  Leaf,
  Maximize2,
  Minimize2,
  Radio,
  Recycle,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Zap,
  ZapOff,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type { AnomalyAlert } from '../../types/earthlytics';

interface WarRoomLevers {
  solarPct: number;
  ledAcPct: number;
  rainwaterPct: number;
  compostPct: number;
}

const DEFAULT_LEVERS: WarRoomLevers = {
  solarPct: 24,
  ledAcPct: 14,
  rainwaterPct: 18,
  compostPct: 40,
};

const SCHEMATIC_CONDUITS: Array<{
  id: string;
  from: string;
  to: string;
  kind: 'solar' | 'water' | 'waste';
}> = [
  { id: 'c1', from: 'sol', to: 'ary', kind: 'solar' },
  { id: 'c2', from: 'sol', to: 'lib', kind: 'solar' },
  { id: 'c3', from: 'sol', to: 'adm', kind: 'solar' },
  { id: 'c4', from: 'wtk', to: 'caf', kind: 'water' },
  { id: 'c5', from: 'wtk', to: 'rat', kind: 'water' },
  { id: 'c6', from: 'wtk', to: 'hst', kind: 'water' },
  { id: 'c7', from: 'caf', to: 'rec', kind: 'waste' },
  { id: 'c8', from: 'rat', to: 'rec', kind: 'waste' },
];

export function WarRoomView() {
  const {
    buildings,
    logs,
    anomalies,
    settings,
    auditAssumptions,
    updateAnomalyStatus,
    addTask,
    addIntervention,
    setActiveModule,
    setSelectedBuildingId,
    showToast,
  } = useEarthlytics();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [levers, setLevers] = useState<WarRoomLevers>(DEFAULT_LEVERS);
  const [focusedId, setFocusedId] = useState<string>('ary');
  const [showSolarFlow, setShowSolarFlow] = useState(true);
  const [showWaterFlow, setShowWaterFlow] = useState(true);
  const [showWasteFlow, setShowWasteFlow] = useState(true);

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const coreBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const baseTotals = useMemo(() => {
    const coreIds = new Set(coreBuildings.map((b) => b.id));
    const mLogs = logs.filter((l) => l.month === latestMonth && coreIds.has(l.buildingId));
    const elec =
      mLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0) ||
      coreBuildings.reduce((s, b) => s + b.baselineElectricityKwh, 0);
    const water =
      mLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0) ||
      coreBuildings.reduce((s, b) => s + b.baselineWaterKl, 0);
    const waste =
      mLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0) ||
      coreBuildings.reduce((s, b) => s + b.baselineWasteKg, 0);
    const verifiedCount = mLogs.filter((l) => l.verified).length;
    const verifiedPct = mLogs.length > 0 ? Math.round((verifiedCount / mLogs.length) * 100) : 70;
    return { elec, water, waste, verifiedPct };
  }, [coreBuildings, latestMonth, logs]);

  const openAnomalies = useMemo(
    () => anomalies.filter((a) => a.status !== 'resolved'),
    [anomalies]
  );

  const anomalyByBuilding = useMemo(() => {
    const map = new Map<string, AnomalyAlert>();
    openAnomalies.forEach((a) => {
      const existing = map.get(a.buildingId);
      const rank = { high: 3, medium: 2, low: 1 };
      if (!existing || rank[a.severity] > rank[existing.severity]) {
        map.set(a.buildingId, a);
      }
    });
    return map;
  }, [openAnomalies]);

  const sim = useMemo(() => {
    const elecFactor = (1 - levers.solarPct / 100) * (1 - levers.ledAcPct / 100);
    const waterFactor = 1 - levers.rainwaterPct / 100;
    const wasteDivertedKg = Math.round(baseTotals.waste * (levers.compostPct / 100));

    const newElec = Math.round(baseTotals.elec * elecFactor);
    const newWater = Math.round(baseTotals.water * waterFactor);
    const elecSaved = Math.max(0, Math.round(baseTotals.elec - newElec));
    const waterSaved = Math.max(0, Math.round(baseTotals.water - newWater));

    const tariffE = auditAssumptions.electricityTariffInr || settings.electricityTariffInr;
    const tariffW = auditAssumptions.waterTariffInr || settings.waterTariffInr;
    const co2Factor = auditAssumptions.gridEmissionFactorKgPerKwh || settings.gridEmissionFactorKgPerKwh;

    const baseBillInr = Math.round(baseTotals.elec * tariffE + baseTotals.water * tariffW);
    const newBillInr = Math.round(newElec * tariffE + newWater * tariffW);
    const monthlySavedInr = Math.max(0, baseBillInr - newBillInr);
    const annualSavedInr = monthlySavedInr * 12;

    const annualCo2CutTonnes = Number(
      (((elecSaved * co2Factor + wasteDivertedKg * 0.45) * 12) / 1000).toFixed(1)
    );

    const anomalyPenalty = openAnomalies.reduce(
      (s, a) => s + (a.severity === 'high' ? 6 : a.severity === 'medium' ? 3 : 1.5),
      0
    );
    const baseHealth = Math.max(32, Math.min(95, Math.round(baseTotals.verifiedPct * 0.85 + 12 - anomalyPenalty)));
    const leverBoost =
      (levers.solarPct / 65) * 10 +
      (levers.ledAcPct / 35) * 8 +
      (levers.rainwaterPct / 50) * 6 +
      (levers.compostPct / 75) * 5;
    const liveHealthScore = Math.max(25, Math.min(99, Math.round(baseHealth + leverBoost)));

    return {
      newElec,
      newWater,
      elecSaved,
      waterSaved,
      wasteDivertedKg,
      baseBillInr,
      newBillInr,
      monthlySavedInr,
      annualSavedInr,
      annualCo2CutTonnes,
      baseHealth,
      liveHealthScore,
    };
  }, [auditAssumptions, baseTotals, levers, openAnomalies, settings]);

  // Normalize building coordinates onto a crisp 1000 x 500 SVG schematic
  const schematicNodes = useMemo(() => {
    const xs = buildings.map((b) => b.mapX);
    const ys = buildings.map((b) => b.mapY);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    return buildings.map((b) => {
      const nx = maxX === minX ? 500 : 100 + ((b.mapX - minX) / (maxX - minX)) * 800;
      const ny = maxY === minY ? 250 : 75 + ((b.mapY - minY) / (maxY - minY)) * 345;
      const logE = logs.find((l) => l.buildingId === b.id && l.month === latestMonth && l.resource === 'electricity');
      const logW = logs.find((l) => l.buildingId === b.id && l.month === latestMonth && l.resource === 'water');
      return {
        building: b,
        x: Math.round(nx),
        y: Math.round(ny),
        elec: logE?.value ?? b.baselineElectricityKwh,
        water: logW?.value ?? b.baselineWaterKl,
        anomaly: anomalyByBuilding.get(b.id),
      };
    });
  }, [anomalyByBuilding, buildings, latestMonth, logs]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, (typeof schematicNodes)[number]>();
    schematicNodes.forEach((n) => m.set(n.building.id, n));
    return m;
  }, [schematicNodes]);

  const focusedNode = nodeMap.get(focusedId) || schematicNodes[0];

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleSaveScenario = async () => {
    await addIntervention({
      title: `War Room Plan (${levers.solarPct}% Solar · ${levers.ledAcPct}% LED/AC · ${levers.rainwaterPct}% RWH)`,
      buildingId: focusedNode?.building.id || 'adm',
      category: 'energy',
      status: 'proposed',
      beforeMetric: `₹${Math.round(sim.baseBillInr / 1000)}k/mo`,
      afterMetric: `₹${Math.round(sim.newBillInr / 1000)}k/mo`,
      annualSavingInr: sim.annualSavedInr,
      co2SavedKg: Math.round(sim.annualCo2CutTonnes * 1000),
      verificationStatus: 'pending_review',
    });
    showToast('Saved War Room scenario to Impact Tracker');
  };

  const handleQuickTask = async (a: AnomalyAlert) => {
    await addTask({
      title: `Resolve ${a.resource} anomaly (+${a.deviationPct}%) at ${a.buildingId.toUpperCase()}`,
      buildingId: a.buildingId,
      departmentCode: 'FAC',
      priority: a.severity === 'high' ? 'high' : 'medium',
      status: 'planned',
      ownerName: 'War Room Dispatch',
      estimatedSavings: 'Anomaly reduction',
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    await updateAnomalyStatus(a.id, 'investigating');
    showToast(`Dispatched task for ${a.buildingId.toUpperCase()} anomaly`);
  };

  return (
    <div
      ref={rootRef}
      className={`bg-[#081410] text-[#edf4ef] rounded-2xl border border-[#244437] overflow-hidden flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none p-5 sm:p-6 overflow-y-auto' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      {/* Top Command Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-[#facc15]">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>Earthlytics War Room · {latestMonth} Live Twin</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
            Campus Command Center &amp; Live Simulator
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModule('campus_3d')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 border border-white/15 text-xs font-semibold hover:bg-white/15 cursor-pointer"
          >
            <Box className="w-3.5 h-3.5 text-[#7dd3fc]" /> 3D Twin
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('power_down')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 border border-white/15 text-xs font-semibold hover:bg-white/15 cursor-pointer"
          >
            <ZapOff className="w-3.5 h-3.5 text-[#facc15]" /> Power-Down
          </button>
          <button
            type="button"
            onClick={() => void handleSaveScenario()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold hover:bg-[#23634b] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Plan
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#facc15] text-[#10201a] text-xs font-bold cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? 'Exit' : 'Fullscreen'}
          </button>
        </div>
      </header>

      {/* Live Telemetry KPI Ribbon */}
      <section className={`grid sm:grid-cols-2 lg:grid-cols-5 gap-3 ${isFullscreen ? 'mt-4' : ''}`}>
        <div className="bg-[#10201a] border border-[#244437] rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#9db0a5]">Campus Health Score</div>
          <div className="font-mono-tabular text-3xl font-bold text-[#facc15] mt-1">
            {sim.liveHealthScore}
            <span className="text-xs text-[#9db0a5] font-medium"> / 100</span>
          </div>
          <div className="text-[11px] text-[#4ade80] font-mono-tabular mt-0.5">
            {sim.liveHealthScore >= sim.baseHealth ? '+' : ''}
            {sim.liveHealthScore - sim.baseHealth} pts vs live base ({sim.baseHealth})
          </div>
        </div>

        <div className="bg-[#10201a] border border-[#244437] rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#9db0a5]">Projected Monthly Bill</div>
          <div className="font-mono-tabular text-2xl font-bold text-white mt-1">
            ₹{Math.round(sim.newBillInr / 1000).toLocaleString()}k
          </div>
          <div className="text-[11px] text-[#4ade80] font-mono-tabular mt-0.5">
            Saves ₹{(sim.annualSavedInr / 100_000).toFixed(2)} L/yr
          </div>
        </div>

        <div className="bg-[#10201a] border border-[#244437] rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#9db0a5]">Grid Power Shaved</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#fde047] mt-1">
            -{sim.elecSaved.toLocaleString()} <span className="text-xs font-medium text-[#9db0a5]">kWh</span>
          </div>
          <div className="text-[11px] text-[#9db0a5] font-mono-tabular mt-0.5">
            Net load: {sim.newElec.toLocaleString()} kWh/mo
          </div>
        </div>

        <div className="bg-[#10201a] border border-[#244437] rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#9db0a5]">Water Saved</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#7dd3fc] mt-1">
            -{sim.waterSaved.toLocaleString()} <span className="text-xs font-medium text-[#9db0a5]">kL</span>
          </div>
          <div className="text-[11px] text-[#9db0a5] font-mono-tabular mt-0.5">
            {sim.wasteDivertedKg.toLocaleString()} kg/mo composted
          </div>
        </div>

        <div className="bg-[#10201a] border border-[#244437] rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#9db0a5]">Annual CO₂ Cut</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#4ade80] mt-1">
            {sim.annualCo2CutTonnes} <span className="text-xs font-medium text-[#9db0a5]">tCO₂e</span>
          </div>
          <div className="text-[11px] text-[#fca5a5] font-mono-tabular mt-0.5">
            {openAnomalies.length} active alert{openAnomalies.length === 1 ? '' : 's'} open
          </div>
        </div>
      </section>

      {/* Main Schematic + Anomaly Dispatch */}
      <div className={`grid lg:grid-cols-12 gap-4 flex-1 ${isFullscreen ? 'mt-4' : ''}`}>
        {/* Interactive Schematic */}
        <section className="lg:col-span-8 bg-[#0b1b15] border border-[#244437] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#facc15]" />
              Live Campus Conduit Schematic
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setShowSolarFlow((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer ${
                  showSolarFlow ? 'border-[#facc15]/60 text-[#facc15] bg-[#facc15]/10' : 'border-white/10 text-[#9db0a5]'
                }`}
              >
                <Sun className="w-3 h-3" /> Solar
              </button>
              <button
                type="button"
                onClick={() => setShowWaterFlow((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer ${
                  showWaterFlow ? 'border-[#38bdf8]/60 text-[#7dd3fc] bg-[#38bdf8]/10' : 'border-white/10 text-[#9db0a5]'
                }`}
              >
                <Droplets className="w-3 h-3" /> Water
              </button>
              <button
                type="button"
                onClick={() => setShowWasteFlow((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer ${
                  showWasteFlow ? 'border-[#4ade80]/60 text-[#4ade80] bg-[#4ade80]/10' : 'border-white/10 text-[#9db0a5]'
                }`}
              >
                <Recycle className="w-3 h-3" /> Compost
              </button>
            </div>
          </div>

          <div className="w-full rounded-xl bg-[#07120e] border border-[#1d392d] overflow-hidden">
            <svg viewBox="0 0 1000 490" className="w-full h-auto block">
              <defs>
                <pattern id="wr-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(74,222,128,0.06)" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="1000" height="490" fill="url(#wr-grid)" />

              {/* Animated Flow Conduits */}
              {SCHEMATIC_CONDUITS.map((c) => {
                const a = nodeMap.get(c.from);
                const b = nodeMap.get(c.to);
                if (!a || !b) return null;
                if (c.kind === 'solar' && (!showSolarFlow || levers.solarPct === 0)) return null;
                if (c.kind === 'water' && !showWaterFlow) return null;
                if (c.kind === 'waste' && !showWasteFlow) return null;

                const stroke =
                  c.kind === 'solar' ? '#facc15' : c.kind === 'water' ? '#38bdf8' : '#4ade80';
                const opacity =
                  c.kind === 'solar'
                    ? 0.25 + (levers.solarPct / 65) * 0.7
                    : c.kind === 'water'
                      ? 0.25 + (levers.rainwaterPct / 50) * 0.65
                      : 0.25 + (levers.compostPct / 75) * 0.65;
                const width = c.kind === 'solar' ? 1.5 + (levers.solarPct / 65) * 2.5 : 2;
                return (
                  <g key={c.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={stroke}
                      strokeOpacity={opacity * 0.35}
                      strokeWidth={width + 2}
                    />
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={stroke}
                      strokeOpacity={opacity}
                      strokeWidth={width}
                      strokeDasharray="8 8"
                    >
                      <animate attributeName="stroke-dashoffset" from="16" to="0" dur="1.6s" repeatCount="indefinite" />
                    </line>
                  </g>
                );
              })}

              {/* Campus Nodes */}
              {schematicNodes.map((node) => {
                const isSelected = focusedNode?.building.id === node.building.id;
                const hasHigh = node.anomaly?.severity === 'high';
                const hasMed = node.anomaly?.severity === 'medium' || node.anomaly?.severity === 'low';
                const borderColor = hasHigh
                  ? '#ef4444'
                  : hasMed
                    ? '#f59e0b'
                    : node.building.isConcept
                      ? '#38bdf8'
                      : '#4ade80';
                const fill = isSelected ? '#1b4d3a' : '#10201a';
                return (
                  <g
                    key={node.building.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => setFocusedId(node.building.id)}
                    className="cursor-pointer"
                  >
                    {(hasHigh || hasMed) && (
                      <circle r="30" fill="none" stroke={borderColor} strokeWidth="2" opacity="0.7">
                        <animate attributeName="r" values="20;36;20" dur={hasHigh ? '1.3s' : '2.2s'} repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.8;0.05;0.8" dur={hasHigh ? '1.3s' : '2.2s'} repeatCount="indefinite" />
                      </circle>
                    )}
                    <rect
                      x="-36"
                      y="-20"
                      width="72"
                      height="40"
                      rx="8"
                      fill={fill}
                      stroke={isSelected ? '#facc15' : borderColor}
                      strokeWidth={isSelected ? 3 : 2}
                    />
                    <text
                      y="-2"
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.building.code}
                    </text>
                    <text
                      y="12"
                      textAnchor="middle"
                      fill="#9db0a5"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {Math.round(node.elec / 100) / 10}MWh
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {focusedNode && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#10201a] border border-[#244437] text-xs">
              <div>
                <span className="font-bold text-[#facc15] font-mono-tabular mr-2">
                  {focusedNode.building.code}
                </span>
                <span className="font-semibold text-white">{focusedNode.building.name}</span>
                <span className="text-[#9db0a5] ml-2 font-mono-tabular">
                  {focusedNode.elec.toLocaleString()} kWh · {focusedNode.water.toLocaleString()} kL
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBuildingId(focusedNode.building.id)}
                className="text-[11px] font-bold text-[#4ade80] hover:underline cursor-pointer"
              >
                Open Building Terminal
              </button>
            </div>
          )}
        </section>

        {/* Right: Active Anomaly Dispatch Queue */}
        <section className="lg:col-span-4 bg-[#0b1b15] border border-[#244437] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b]" />
              Live Anomaly Dispatch ({openAnomalies.length})
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('anomalies')}
              className="text-[11px] text-[#9db0a5] hover:text-[#facc15] cursor-pointer"
            >
              View All
            </button>
          </div>

          {openAnomalies.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-[#9db0a5] text-xs gap-2">
              <CheckCircle2 className="w-6 h-6 text-[#4ade80]" />
              All active alerts resolved. Campus operating cleanly.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {openAnomalies.map((a) => (
                <div
                  key={a.id}
                  onClick={() => setFocusedId(a.buildingId)}
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    a.severity === 'high'
                      ? 'bg-[#2a1212]/80 border-[#ef4444]/40'
                      : 'bg-[#10201a] border-[#d99b26]/35'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className={a.severity === 'high' ? 'text-[#fca5a5]' : 'text-[#fde047]'}>
                      {a.buildingId.toUpperCase()} · {a.resource} (+{a.deviationPct}%)
                    </span>
                    <span className="uppercase text-[9px] text-[#9db0a5]">{a.status}</span>
                  </div>
                  <p className="text-[11px] text-[#d9e2dc] mt-1 line-clamp-2">{a.summary}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleQuickTask(a);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#facc15] text-[#10201a] text-[10px] font-bold cursor-pointer"
                    >
                      <ClipboardPlus className="w-3 h-3" /> Dispatch Task
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void updateAnomalyStatus(a.id, 'resolved');
                        showToast(`Marked ${a.buildingId.toUpperCase()} alert resolved`);
                      }}
                      className="px-2 py-1 rounded border border-[#4ade80]/40 text-[#4ade80] text-[10px] font-semibold cursor-pointer"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Live Intervention Slider Deck */}
      <section className={`bg-[#10201a] border border-[#244437] rounded-xl p-4 space-y-3 ${isFullscreen ? 'mt-4' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#facc15]" />
            Real-Time Intervention Deck
          </div>
          <button
            type="button"
            onClick={() => setLevers(DEFAULT_LEVERS)}
            className="inline-flex items-center gap-1 text-[11px] text-[#9db0a5] hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset Levers
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="flex items-center gap-1 text-[#fde047] font-semibold">
                <Sun className="w-3.5 h-3.5" /> Rooftop Solar
              </span>
              <span className="font-mono-tabular font-bold">{levers.solarPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={65}
              value={levers.solarPct}
              onChange={(e) => setLevers((p) => ({ ...p, solarPct: Number(e.target.value) }))}
              className="w-full accent-[#facc15] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="flex items-center gap-1 text-[#f3efe0] font-semibold">
                <Zap className="w-3.5 h-3.5 text-[#facc15]" /> LED &amp; AC 26°C
              </span>
              <span className="font-mono-tabular font-bold">{levers.ledAcPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={35}
              value={levers.ledAcPct}
              onChange={(e) => setLevers((p) => ({ ...p, ledAcPct: Number(e.target.value) }))}
              className="w-full accent-[#eab308] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="flex items-center gap-1 text-[#7dd3fc] font-semibold">
                <Droplets className="w-3.5 h-3.5" /> Rainwater / RWH
              </span>
              <span className="font-mono-tabular font-bold">{levers.rainwaterPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              value={levers.rainwaterPct}
              onChange={(e) => setLevers((p) => ({ ...p, rainwaterPct: Number(e.target.value) }))}
              className="w-full accent-[#38bdf8] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="flex items-center gap-1 text-[#4ade80] font-semibold">
                <Leaf className="w-3.5 h-3.5" /> Compost Diversion
              </span>
              <span className="font-mono-tabular font-bold">{levers.compostPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={75}
              value={levers.compostPct}
              onChange={(e) => setLevers((p) => ({ ...p, compostPct: Number(e.target.value) }))}
              className="w-full accent-[#4ade80] cursor-pointer"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
