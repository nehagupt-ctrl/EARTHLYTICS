import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Moon,
  Power,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

interface BlockSweepState {
  lights: boolean;
  acs: boolean;
  labPcs: boolean;
  corridors: boolean;
  waterHeaters: boolean;
}

const SWEEP_STORAGE_KEY = 'earthlytics_night_sweep_v1';

const SWEEP_ITEMS: Array<{ key: keyof BlockSweepState; label: string; kwEst: number }> = [
  { key: 'lights', label: 'Class/Office Lights Off', kwEst: 2.4 },
  { key: 'acs', label: 'ACs & Chillers Off', kwEst: 6.2 },
  { key: 'labPcs', label: 'Lab PCs & Projectors Shutdown', kwEst: 3.1 },
  { key: 'corridors', label: 'Corridor Fans & Plugs Off', kwEst: 1.5 },
  { key: 'waterHeaters', label: 'Water Heaters & Aux Pumps Off', kwEst: 1.9 },
];

function getTodayIstKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function getCurrentIstMinutes(): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '20');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return h * 60 + m;
  } catch {
    return 20 * 60;
  }
}

function loadSweepState(dateKey: string): Record<string, BlockSweepState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SWEEP_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Record<string, BlockSweepState>>;
    return parsed[dateKey] ?? {};
  } catch {
    return {};
  }
}

function saveSweepState(dateKey: string, data: Record<string, BlockSweepState>): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(SWEEP_STORAGE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, Record<string, BlockSweepState>>) : {};
    all[dateKey] = data;
    window.localStorage.setItem(SWEEP_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
}

export function ShutdownSweepView() {
  const { buildings, logs, settings, showToast } = useEarthlytics();
  const dateKey = useMemo(() => getTodayIstKey(), []);
  const istMins = useMemo(() => getCurrentIstMinutes(), []);
  const isAfterHoursNow = istMins >= 18 * 60 + 30 || istMins < 6 * 60;

  const [sweepMap, setSweepMap] = useState<Record<string, BlockSweepState>>(() =>
    loadSweepState(dateKey)
  );

  const activeBlocks = useMemo(
    () => buildings.filter((b) => !b.isConcept && b.category !== 'sports'),
    [buildings]
  );

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const blockLoads = useMemo(() => {
    return activeBlocks.map((b, idx) => {
      const monthlyKwh =
        logs.find((l) => l.buildingId === b.id && l.month === latestMonth && l.resource === 'electricity')
          ?.value ?? b.baselineElectricityKwh;
      // Estimate evening phantom draw after 6:30 PM based on baseline consumption
      const baseKw = Number((monthlyKwh / 30 / 16).toFixed(1));
      const estAfterHoursKw = Number(
        (baseKw * (idx % 3 === 0 ? 0.58 : idx % 3 === 1 ? 0.36 : 0.22)).toFixed(1)
      );
      const isFlagged = estAfterHoursKw >= 3.2;

      const state: BlockSweepState = sweepMap[b.id] ?? {
        lights: !isFlagged && idx % 2 === 0,
        acs: !isFlagged,
        labPcs: false,
        corridors: idx % 3 === 2,
        waterHeaters: b.category !== 'hostel',
      };
      const doneCount = SWEEP_ITEMS.filter((it) => state[it.key]).length;
      const fullySwept = doneCount === SWEEP_ITEMS.length;

      return { building: b, estAfterHoursKw, isFlagged, state, doneCount, fullySwept };
    });
  }, [activeBlocks, latestMonth, logs, sweepMap]);

  const summary = useMemo(() => {
    const flaggedCount = blockLoads.filter((b) => b.isFlagged && !b.fullySwept).length;
    const sweptBlocks = blockLoads.filter((b) => b.fullySwept).length;
    const savedTonightKwh = blockLoads.reduce((sum, b) => {
      return (
        sum +
        SWEEP_ITEMS.reduce(
          (s, it) => s + (b.state[it.key] ? it.kwEst * 2.5 : 0),
          0
        )
      );
    }, 0);
    const savedInr = Math.round(savedTonightKwh * settings.electricityTariffInr);
    return { flaggedCount, sweptBlocks, savedTonightKwh: Math.round(savedTonightKwh), savedInr };
  }, [blockLoads, settings.electricityTariffInr]);

  const toggleItem = (buildingId: string, curState: BlockSweepState, key: keyof BlockSweepState) => {
    const updated = {
      ...sweepMap,
      [buildingId]: { ...curState, [key]: !curState[key] },
    };
    setSweepMap(updated);
    saveSweepState(dateKey, updated);
  };

  const markBlockSwept = (buildingId: string, name: string) => {
    const updated = {
      ...sweepMap,
      [buildingId]: {
        lights: true,
        acs: true,
        labPcs: true,
        corridors: true,
        waterHeaters: true,
      },
    };
    setSweepMap(updated);
    saveSweepState(dateKey, updated);
    showToast(`Night guard sweep verified for ${name}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">After-Hours &ldquo;8 PM Shutdown Sweep&rdquo;</h1>
          <p className="text-xs text-[#52635b] mt-1">
            Evening phantom-load monitor flagging blocks still drawing high baseline power after 6:30 PM IST, paired with a one-tap night guard sweep checklist.
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold ${
            isAfterHoursNow
              ? 'bg-[#10201a] border-[#facc15] text-[#facc15]'
              : 'bg-[#fef9e7] border-[#f5e3a3] text-[#9a6700]'
          }`}
        >
          {isAfterHoursNow ? <Moon className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
          {isAfterHoursNow ? 'Evening Sweep Window ACTIVE (IST)' : 'Preview Mode · Live window starts 6:30 PM IST'}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-[#a63d32]" /> Flagged High-Draw Blocks
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#a63d32] mt-1">
            {summary.flaggedCount}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1b4d3a]" /> Blocks Swept Tonight
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {summary.sweptBlocks} / {blockLoads.length}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b] flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#d99b26]" /> Est. Saved Tonight
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {summary.savedTonightKwh.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWh</span>
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b]">Est. Cost Avoided</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            ₹{summary.savedInr.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Block Sweep Cards */}
      <div className="space-y-3">
        {blockLoads.map(({ building, estAfterHoursKw, isFlagged, state, doneCount, fullySwept }) => (
          <div
            key={building.id}
            className={`rounded-2xl border p-4 space-y-3 transition-colors ${
              fullySwept
                ? 'bg-[#f1f7f3] border-[#b7d6c2]'
                : isFlagged
                  ? 'bg-[#fdf3f2] border-[#f5c2c0]'
                  : 'bg-white border-[#d9e2dc]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[#10201a] text-[#facc15]">
                    {building.code}
                  </span>
                  <h2 className="text-sm font-bold text-[#10201a]">{building.name}</h2>
                  {fullySwept ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1b4d3a]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" /> Cleared
                    </span>
                  ) : isFlagged ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#a63d32]">
                      <AlertTriangle className="w-3.5 h-3.5" /> Phantom Load Flagged (~{estAfterHoursKw} kW)
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-[#52635b] font-mono-tabular">
                      ~{estAfterHoursKw} kW baseline
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-xs font-semibold text-[#52635b]">
                  {doneCount}/{SWEEP_ITEMS.length}
                </span>
                <button
                  type="button"
                  onClick={() => markBlockSwept(building.id, building.name)}
                  disabled={fullySwept}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  {fullySwept ? 'Sweep Done' : '1-Tap Sweep All'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {SWEEP_ITEMS.map((item) => {
                const checked = state[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleItem(building.id, state, item.key)}
                    className={`px-2.5 py-2 rounded-lg border text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[#1b4d3a] border-[#1b4d3a] text-[#facc15]'
                        : 'bg-white border-[#d9e2dc] text-[#3b5146] hover:border-[#1b4d3a]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="leading-tight">{item.label}</span>
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${checked ? 'text-[#86efac]' : 'text-[#c7d3cc]'}`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
