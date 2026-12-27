import type { CampusBuilding } from '../types/earthlytics';

export type FloorCheckKey = 'led' | 'bldc' | 'ac24' | 'aerators' | 'powerStrips';

export interface FloorCheckItemDef {
  key: FloorCheckKey;
  label: string;
  shortLabel: string;
  annualKwhPerRoom: number;
  annualKlPerRoom: number;
}

export const FLOOR_CHECK_ITEMS: FloorCheckItemDef[] = [
  { key: 'led', label: 'LED Retrofits', shortLabel: 'LED', annualKwhPerRoom: 340, annualKlPerRoom: 0 },
  { key: 'bldc', label: 'BLDC Ceiling Fans', shortLabel: 'BLDC', annualKwhPerRoom: 210, annualKlPerRoom: 0 },
  { key: 'ac24', label: 'AC Locked at 24°C', shortLabel: '24°C', annualKwhPerRoom: 520, annualKlPerRoom: 0 },
  { key: 'aerators', label: 'Tap Aerators Installed', shortLabel: 'Aerators', annualKwhPerRoom: 0, annualKlPerRoom: 18 },
  { key: 'powerStrips', label: 'Standby Power Strips', shortLabel: 'Strips', annualKwhPerRoom: 145, annualKlPerRoom: 0 },
];

export interface FloorRoomDef {
  id: string;
  name: string;
  roomType: 'classroom' | 'lab' | 'office' | 'hall' | 'service' | 'dining';
}

export interface BuildingFloorPlan {
  floorNumber: number;
  label: string;
  rooms: FloorRoomDef[];
}

export type FloorAuditState = Record<string, Record<FloorCheckKey, boolean>>;
// keyed by `${buildingId}::${roomId}` -> checks

const STORAGE_KEY = 'earthlytics_floor_audits_v1';

export function buildFloorPlanForBuilding(building: CampusBuilding): BuildingFloorPlan[] {
  const count = Math.max(1, Math.min(8, building.floors || 1));
  const plans: BuildingFloorPlan[] = [];

  for (let f = 0; f < count; f++) {
    const label = f === 0 ? 'Ground Floor' : `Floor ${f}`;
    const rooms: FloorRoomDef[] = [];

    if (building.category === 'library') {
      rooms.push(
        { id: `f${f}-read`, name: f === 0 ? 'Main Reading Hall' : `Silent Study Wing ${f}`, roomType: 'hall' },
        { id: `f${f}-digital`, name: f === 0 ? 'Digital Resource Lab' : `Periodical Archive ${f}`, roomType: 'lab' },
        { id: `f${f}-wash`, name: `Washroom & Drinking Point`, roomType: 'service' }
      );
    } else if (building.category === 'cafeteria') {
      rooms.push(
        { id: `f${f}-dining`, name: 'Student Dining Hall', roomType: 'dining' },
        { id: `f${f}-kitchen`, name: 'Kitchen & Cold Storage', roomType: 'service' },
        { id: `f${f}-wash`, name: 'Handwash & Dish-Rinse Bay', roomType: 'service' }
      );
    } else if (building.category === 'admin') {
      rooms.push(
        { id: `f${f}-office`, name: f === 0 ? 'Admissions & Reception' : `Principal & Dean Offices`, roomType: 'office' },
        { id: `f${f}-board`, name: f === 0 ? 'Accounts & HR Cabin' : `Boardroom ${f}01`, roomType: 'hall' },
        { id: `f${f}-wash`, name: `Restroom & Pantry ${f}`, roomType: 'service' }
      );
    } else if (building.category === 'auditorium') {
      rooms.push(
        { id: `f${f}-stage`, name: 'Main Auditorium Hall', roomType: 'hall' },
        { id: `f${f}-av`, name: 'AV Control & Projection Booth', roomType: 'lab' },
        { id: `f${f}-foyer`, name: 'Foyer & Washroom Block', roomType: 'service' }
      );
    } else if (building.category === 'hostel') {
      rooms.push(
        { id: `f${f}-wing-a`, name: `Wing A (${f}01–${f}08)`, roomType: 'classroom' },
        { id: `f${f}-wing-b`, name: `Wing B (${f}09–${f}16)`, roomType: 'classroom' },
        { id: `f${f}-common`, name: `Common Room & Wash Bay ${f}`, roomType: 'service' }
      );
    } else {
      // Academic / sports / utility / default
      rooms.push(
        { id: `f${f}-r1`, name: `Room ${f + 1}01`, roomType: 'classroom' },
        { id: `f${f}-r2`, name: `Room ${f + 1}02`, roomType: 'classroom' },
        { id: `f${f}-lab`, name: f === 0 ? 'Seminar Hall' : `Computer / Smart Lab ${f + 1}`, roomType: 'lab' },
        { id: `f${f}-wash`, name: `Corridor & Washroom ${f + 1}`, roomType: 'service' }
      );
    }

    plans.push({ floorNumber: f, label, rooms });
  }

  return plans;
}

export function loadFloorAuditState(): FloorAuditState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as FloorAuditState) : {};
  } catch {
    return {};
  }
}

export function saveFloorAuditState(state: FloorAuditState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function makeRoomAuditKey(buildingId: string, roomId: string): string {
  return `${buildingId}::${roomId}`;
}

export function getRoomCheckState(
  state: FloorAuditState,
  building: CampusBuilding,
  roomId: string
): Record<FloorCheckKey, boolean> {
  const key = makeRoomAuditKey(building.id, roomId);
  const existing = state[key];
  if (existing) {
    return {
      led: Boolean(existing.led),
      bldc: Boolean(existing.bldc),
      ac24: Boolean(existing.ac24),
      aerators: Boolean(existing.aerators),
      powerStrips: Boolean(existing.powerStrips),
    };
  }
  // Pre-seed sensible baseline for LED & aerators on non-concept buildings so audits feel alive immediately
  const hash = (building.code.charCodeAt(0) + roomId.charCodeAt(roomId.length - 1)) % 3;
  return {
    led: !building.isConcept && hash !== 0,
    bldc: false,
    ac24: hash === 1,
    aerators: !building.isConcept && roomId.includes('wash'),
    powerStrips: false,
  };
}

export function computeBuildingFloorAuditSummary(building: CampusBuilding, state: FloorAuditState) {
  const floors = buildFloorPlanForBuilding(building);
  let totalChecks = 0;
  let completedChecks = 0;
  let annualKwhSaved = 0;
  let annualKlSaved = 0;

  const floorStats = floors.map((fl) => {
    let fTotal = 0;
    let fDone = 0;
    for (const room of fl.rooms) {
      const checks = getRoomCheckState(state, building, room.id);
      for (const item of FLOOR_CHECK_ITEMS) {
        fTotal += 1;
        totalChecks += 1;
        if (checks[item.key]) {
          fDone += 1;
          completedChecks += 1;
          annualKwhSaved += item.annualKwhPerRoom;
          annualKlSaved += item.annualKlPerRoom;
        }
      }
    }
    return {
      floorNumber: fl.floorNumber,
      label: fl.label,
      done: fDone,
      total: fTotal,
      pct: fTotal > 0 ? Math.round((fDone / fTotal) * 100) : 0,
    };
  });

  const completionPct = totalChecks > 0 ? Math.round((completedChecks / totalChecks) * 100) : 0;
  const gradeBoostPoints = Math.round((completionPct / 100) * 14);

  return {
    floors,
    floorStats,
    totalChecks,
    completedChecks,
    completionPct,
    annualKwhSaved,
    annualKlSaved,
    gradeBoostPoints,
  };
}

export function scoreToGreenGrade(score: number): 'A+' | 'A' | 'B' | 'C' | 'D' {
  if (score >= 90) return 'A+';
  if (score >= 78) return 'A';
  if (score >= 64) return 'B';
  if (score >= 50) return 'C';
  return 'D';
}
