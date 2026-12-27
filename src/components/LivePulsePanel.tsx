import { useEffect, useMemo, useState } from 'react';
import { Droplets, Leaf, Lightbulb, Radio, Recycle } from 'lucide-react';
import {
  emitLivePulse,
  PULSE_META,
  subscribeLivePulses,
  type LivePulseEntry,
  type LivePulseType,
} from '../lib/livePulse';

interface LivePulsePanelProps {
  buildingCodes: string[];
  defaultBuildingCode?: string;
  compact?: boolean;
  onPulse?: (entry: LivePulseEntry) => void;
  onPulsesChange?: (pulses: LivePulseEntry[]) => void;
}

const PULSE_BUTTONS: Array<{
  type: LivePulseType;
  label: string;
  icon: typeof Leaf;
  btnClass: string;
}> = [
  {
    type: 'pledge',
    label: 'Eco Pledge',
    icon: Leaf,
    btnClass: 'bg-[#1b4d3a] hover:bg-[#143b2c] text-[#86efac] border-[#22c55e]/40',
  },
  {
    type: 'spot_lights',
    label: 'Lights On',
    icon: Lightbulb,
    btnClass: 'bg-[#422006]/85 hover:bg-[#713f12] text-[#fde68a] border-[#f59e0b]/45',
  },
  {
    type: 'spot_leak',
    label: 'Leak',
    icon: Droplets,
    btnClass: 'bg-[#082f49]/85 hover:bg-[#0c4a6e] text-[#7dd3fc] border-[#0ea5e9]/45',
  },
  {
    type: 'spot_waste',
    label: 'Waste',
    icon: Recycle,
    btnClass: 'bg-[#450a0a]/85 hover:bg-[#7f1d1d] text-[#fca5a5] border-[#ef4444]/45',
  },
];

export function LivePulsePanel({
  buildingCodes,
  defaultBuildingCode,
  compact = false,
  onPulse,
  onPulsesChange,
}: LivePulsePanelProps) {
  const [pulses, setPulses] = useState<LivePulseEntry[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>(
    defaultBuildingCode || buildingCodes[0] || 'ADM'
  );
  const [busy, setBusy] = useState(false);
  const [lastSyncedMsg, setLastSyncedMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeLivePulses((list, newest) => {
      setPulses(list);
      onPulsesChange?.(list);
      if (newest) {
        onPulse?.(newest);
      }
    });
    return unsub;
    // Subscribe once; callbacks propagate newest pulse
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    return {
      pledges: pulses.filter((p) => p.type === 'pledge').length,
      spots: pulses.filter((p) => p.type !== 'pledge').length,
    };
  }, [pulses]);

  const handleTap = async (type: LivePulseType) => {
    if (busy) return;
    setBusy(true);
    try {
      const { entry, syncedCloud } = await emitLivePulse({
        type,
        buildingCode: selectedCode || buildingCodes[0] || 'ADM',
      });
      setLastSyncedMsg(
        syncedCloud
          ? `Live cloud pulse sent to ${entry.buildingCode}`
          : `Pulse triggered on ${entry.buildingCode} (sign in to broadcast across devices)`
      );
      window.setTimeout(() => setLastSyncedMsg(null), 2600);
    } catch {
      setLastSyncedMsg('Could not publish pulse right now.');
      window.setTimeout(() => setLastSyncedMsg(null), 2600);
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    return (
      <div className="rounded-xl bg-[#0e1f19]/92 border border-[#facc15]/30 p-2.5 text-[#f3efe0] shadow-xl w-64 max-w-[calc(100vw-28px)]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#facc15]">
            <Radio className="w-3.5 h-3.5 animate-pulse text-[#22c55e]" />
            Live Spot &amp; Pledge
          </div>
          <span className="font-mono-tabular text-[10px] text-[#c7d6ce]">
            {counts.pledges} pledges · {counts.spots} spots
          </span>
        </div>

        <div className="flex items-center gap-1.5 mb-2">
          <select
            aria-label="Target building for live pulse"
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            className="flex-1 bg-[#162d24] border border-white/15 rounded-md px-2 py-1 text-[10px] font-semibold text-[#f3efe0]"
          >
            {buildingCodes.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {PULSE_BUTTONS.map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.type}
                type="button"
                disabled={busy}
                onClick={() => void handleTap(btn.type)}
                className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer disabled:opacity-60 transition-colors ${btn.btnClass}`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                {btn.label}
              </button>
            );
          })}
        </div>

        {lastSyncedMsg && (
          <div className="mt-1.5 text-[9.5px] text-[#86efac] leading-tight">{lastSyncedMsg}</div>
        )}

        {pulses.length > 0 && (
          <div className="mt-2 pt-1.5 border-t border-white/10 space-y-1 max-h-20 overflow-y-auto">
            {pulses.slice(0, 3).map((p) => {
              const meta = PULSE_META[p.type];
              return (
                <div key={p.id} className="flex items-center justify-between gap-1 text-[10px]">
                  <span className="truncate text-[#e6ede9]">
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full mr-1"
                      style={{ backgroundColor: meta.colorHex }}
                    />
                    <strong className="text-[#facc15]">{p.buildingCode}</strong> · {meta.shortLabel}
                  </span>
                  <span className="text-[9px] text-[#9db0a5] shrink-0">
                    {p.source === 'cloud' ? 'live' : 'local'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Light-surface showcase card for Public Green Report Card (?public=1)
  return (
    <section className="bg-white border border-[#d9e2dc] rounded-2xl p-5 space-y-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#1b4d3a]">
            <Radio className="w-4 h-4 text-[#16a34a] animate-pulse" />
            Live Campus Audience Pulse
          </div>
          <p className="text-xs text-[#52635b] mt-0.5">
            Tap to pledge a green action or flag a campus spot—pulses light up immediately on the 3D Campus Twin.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono-tabular text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-[#f1f7f3] border border-[#b7d6c2] text-[#1b4d3a] font-bold">
            {counts.pledges} Pledges
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#fef9e7] border border-[#e6ad3a]/60 text-[#78350f] font-bold">
            {counts.spots} Spots
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Choose building"
          value={selectedCode}
          onChange={(e) => setSelectedCode(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#d9e2dc] bg-[#f6f8f5] text-xs font-bold text-[#10201a]"
        >
          {buildingCodes.map((code) => (
            <option key={code} value={code}>
              Block: {code}
            </option>
          ))}
        </select>

        {PULSE_BUTTONS.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.type}
              type="button"
              disabled={busy}
              onClick={() => void handleTap(btn.type)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors ${btn.btnClass}`}
            >
              <Icon className="w-3.5 h-3.5" />
              {btn.label}
            </button>
          );
        })}
      </div>

      {lastSyncedMsg && (
        <div className="text-xs font-medium text-[#1b4d3a]">{lastSyncedMsg}</div>
      )}

      {pulses.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {pulses.slice(0, 6).map((p) => {
            const meta = PULSE_META[p.type];
            return (
              <span
                key={p.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#d9e2dc] bg-[#f6f8f5] text-[11px] text-[#10201a]"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: meta.colorHex }}
                />
                <strong>{p.buildingCode}</strong> {meta.shortLabel}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}
