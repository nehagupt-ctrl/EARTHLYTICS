import { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Cloud, Droplets, RotateCcw, Zap } from 'lucide-react';
import {
  FLOOR_CHECK_ITEMS,
  computeBuildingFloorAuditSummary,
  getRoomCheckState,
  loadFloorAuditState,
  makeRoomAuditKey,
  saveFloorAuditState,
  scoreToGreenGrade,
  type FloorAuditState,
  type FloorCheckKey,
} from '../lib/floorAudit';
import { saveBuildingFloorAuditCloud, subscribeBuildingFloorAudit } from '../lib/cloudSync';
import type { CampusBuilding } from '../types/earthlytics';

export function FloorAuditChecklist({
  building,
  baseGradeScore,
  onStateChange,
}: {
  building: CampusBuilding;
  baseGradeScore: number;
  onStateChange?: (boostPoints: number, completionPct: number) => void;
}) {
  const [auditState, setAuditState] = useState<FloorAuditState>(() => loadFloorAuditState());
  const [selectedFloor, setSelectedFloor] = useState(0);
  const [cloudSynced, setCloudSynced] = useState(false);

  const summary = useMemo(
    () => computeBuildingFloorAuditSummary(building, auditState),
    [auditState, building]
  );

  const serializeCheckedKeys = (state: FloorAuditState): string[] => {
    const keys: string[] = [];
    for (const fl of summary.floors) {
      for (const room of fl.rooms) {
        const roomState = getRoomCheckState(state, building, room.id);
        for (const item of FLOOR_CHECK_ITEMS) {
          if (roomState[item.key]) {
            keys.push(`${room.id}:${item.key}`);
          }
        }
      }
    }
    return keys;
  };

  useEffect(() => {
    const unsub = subscribeBuildingFloorAudit(building.id, (checkedKeys) => {
      const checkedSet = new Set(checkedKeys);
      setAuditState((prev) => {
        const next: FloorAuditState = { ...prev };
        for (const fl of summary.floors) {
          for (const room of fl.rooms) {
            next[makeRoomAuditKey(building.id, room.id)] = {
              led: checkedSet.has(`${room.id}:led`),
              bldc: checkedSet.has(`${room.id}:bldc`),
              ac24: checkedSet.has(`${room.id}:ac24`),
              aerators: checkedSet.has(`${room.id}:aerators`),
              powerStrips: checkedSet.has(`${room.id}:powerStrips`),
            };
          }
        }
        saveFloorAuditState(next);
        return next;
      });
      setCloudSynced(true);
    });
    return () => {
      unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [building.id]);

  const persistAndNotify = (nextState: FloorAuditState) => {
    setAuditState(nextState);
    saveFloorAuditState(nextState);
    const nextSummary = computeBuildingFloorAuditSummary(building, nextState);
    onStateChange?.(nextSummary.gradeBoostPoints, nextSummary.completionPct);
    void saveBuildingFloorAuditCloud({
      buildingId: building.id,
      checkedKeys: serializeCheckedKeys(nextState),
      totalCount: nextSummary.totalChecks,
    })
      .then((ok) => {
        if (ok) setCloudSynced(true);
      })
      .catch(() => {
        // Keep local state intact when offline or unverified
      });
  };

  const activeFloor =
    summary.floors.find((f) => f.floorNumber === selectedFloor) ?? summary.floors[0];

  const liveScore = Math.min(100, Math.round(baseGradeScore * 0.86 + summary.gradeBoostPoints));
  const liveGrade = scoreToGreenGrade(liveScore);

  const toggleCheck = (roomId: string, checkKey: FloorCheckKey) => {
    const currentRoom = getRoomCheckState(auditState, building, roomId);
    const updatedRoom = { ...currentRoom, [checkKey]: !currentRoom[checkKey] };
    const nextState: FloorAuditState = {
      ...auditState,
      [makeRoomAuditKey(building.id, roomId)]: updatedRoom,
    };
    persistAndNotify(nextState);
  };

  const resetBuildingChecks = () => {
    const nextState: FloorAuditState = { ...auditState };
    for (const fl of summary.floors) {
      for (const room of fl.rooms) {
        nextState[makeRoomAuditKey(building.id, room.id)] = {
          led: false,
          bldc: false,
          ac24: false,
          aerators: false,
          powerStrips: false,
        };
      }
    }
    persistAndNotify(nextState);
  };

  const markFloorComplete = (floorNumber: number) => {
    const fl = summary.floors.find((item) => item.floorNumber === floorNumber);
    if (!fl) return;
    const nextState: FloorAuditState = { ...auditState };
    for (const room of fl.rooms) {
      nextState[makeRoomAuditKey(building.id, room.id)] = {
        led: true,
        bldc: true,
        ac24: true,
        aerators: true,
        powerStrips: true,
      };
    }
    persistAndNotify(nextState);
  };

  return (
    <div className="space-y-4">
      {/* Summary & Rolled-Up Green Grade Banner */}
      <div className="rounded-xl bg-[#10201a] text-white p-4 flex flex-wrap items-center justify-between gap-4 border border-[#facc15]/35">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[10px] font-pixel-ui text-[#facc15] tracking-wider uppercase">
            <span>Live Floor Audit Roll-Up</span>
            {cloudSynced && (
              <span className="inline-flex items-center gap-1 text-[#86efac] normal-case font-sans font-semibold">
                <Cloud className="w-3 h-3" /> Cloud Synced
              </span>
            )}
          </div>
          <div className="text-sm font-bold">
            {summary.completedChecks} / {summary.totalChecks} checks verified ({summary.completionPct}%)
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#d9e2dc]">
            <span className="inline-flex items-center gap-1 font-mono-tabular">
              <Zap className="w-3.5 h-3.5 text-[#facc15]" />
              {summary.annualKwhSaved.toLocaleString()} kWh/yr saved
            </span>
            <span className="inline-flex items-center gap-1 font-mono-tabular">
              <Droplets className="w-3.5 h-3.5 text-[#38bdf8]" />
              {summary.annualKlSaved.toLocaleString()} kL/yr saved
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[10px] text-[#c7d6ce]">Live Green Grade</div>
            <div className="font-mono-tabular text-xs text-[#86efac]">
              Score {liveScore}/100 (+{summary.gradeBoostPoints} audit pts)
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#1b4d3a] border-2 border-[#facc15] flex flex-col items-center justify-center">
            <Award className="w-3.5 h-3.5 text-[#facc15]" />
            <span className="font-pixel-title text-sm text-white leading-none">{liveGrade}</span>
          </div>
        </div>
      </div>

      {/* Floor Selector Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {summary.floorStats.map((fs) => {
            const active = fs.floorNumber === activeFloor.floorNumber;
            return (
              <button
                key={fs.floorNumber}
                type="button"
                onClick={() => setSelectedFloor(fs.floorNumber)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1b4d3a] border-[#1b4d3a] text-[#facc15]'
                    : 'bg-white border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a]'
                }`}
              >
                {fs.label}{' '}
                <span className="font-mono-tabular opacity-80">({fs.pct}%)</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => markFloorComplete(activeFloor.floorNumber)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#e6efe9] hover:bg-[#d7e8dc] text-[#1b4d3a] text-[11px] font-semibold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Check All Floor
          </button>
          <button
            type="button"
            onClick={resetBuildingChecks}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d9e2dc] text-[#52635b] hover:text-[#10201a] text-[11px] font-medium cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      {/* Room-by-Room Checklist Grid */}
      <div className="space-y-2.5">
        {activeFloor.rooms.map((room) => {
          const checks = getRoomCheckState(auditState, building, room.id);
          const doneCount = FLOOR_CHECK_ITEMS.filter((item) => checks[item.key]).length;
          return (
            <div
              key={room.id}
              className="rounded-xl border border-[#d9e2dc] bg-[#f6f8f5] p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#10201a]">{room.name}</div>
                  <div className="text-[10px] uppercase tracking-wider text-[#52635b]">
                    {room.roomType}
                  </div>
                </div>
                <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#d9e2dc] text-[#1b4d3a]">
                  {doneCount}/{FLOOR_CHECK_ITEMS.length}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {FLOOR_CHECK_ITEMS.map((item) => {
                  const checked = checks[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleCheck(room.id, item.key)}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer ${
                        checked
                          ? 'bg-[#1b4d3a] border-[#1b4d3a] text-[#facc15]'
                          : 'bg-white border-[#d9e2dc] text-[#3b5146] hover:border-[#1b4d3a]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold leading-tight">{item.shortLabel}</span>
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${checked ? 'text-[#86efac]' : 'text-[#c7d3cc]'}`}
                        />
                      </div>
                      <div
                        className={`text-[9px] mt-1 font-mono-tabular ${
                          checked ? 'text-[#d9e2dc]' : 'text-[#7c8f85]'
                        }`}
                      >
                        {item.annualKwhPerRoom > 0
                          ? `~${item.annualKwhPerRoom} kWh/yr`
                          : `~${item.annualKlPerRoom} kL/yr`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
