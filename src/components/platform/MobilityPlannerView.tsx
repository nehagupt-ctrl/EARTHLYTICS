import { useEffect, useMemo, useState } from 'react';
import {
  Bus,
  Car,
  CheckCircle2,
  Plus,
  Sun,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

interface CarpoolListing {
  id: string;
  driverName: string;
  corridor: string;
  departureTime: string;
  totalSeats: number;
  bookedSeats: number;
  joinedByMe: boolean;
  isEv: boolean;
  distanceKm: number;
}

interface BusRouteState {
  id: string;
  routeName: string;
  corridor: string;
  capacity: number;
  riders: number;
  distanceKm: number;
}

interface EvBay {
  id: string;
  label: string;
  chargerType: string;
  solarBacked: boolean;
}

const STORAGE_KEY = 'earthlytics_mobility_planner_v1';

const EV_BAYS: EvBay[] = [
  { id: 'bay-1', label: 'Bay 1 · 2W AC', chargerType: '3.3 kW', solarBacked: true },
  { id: 'bay-2', label: 'Bay 2 · 2W AC', chargerType: '3.3 kW', solarBacked: true },
  { id: 'bay-3', label: 'Bay 3 · Car AC', chargerType: '7.4 kW', solarBacked: true },
  { id: 'bay-4', label: 'Bay 4 · Faculty EV', chargerType: '7.4 kW', solarBacked: false },
];

const TIME_SLOTS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const SOLAR_SLOTS = new Set(['10:00', '11:00', '12:00', '13:00', '14:00']);

const SEED_CARPOOLS: CarpoolListing[] = [
  { id: 'cp-1', driverName: 'Rohan K. (MBA)', corridor: 'Indiranagar → ABBS', departureTime: '08:15', totalSeats: 4, bookedSeats: 2, joinedByMe: false, isEv: true, distanceKm: 19 },
  { id: 'cp-2', driverName: 'Meera S. (CSE)', corridor: 'Hebbal → ABBS', departureTime: '08:30', totalSeats: 3, bookedSeats: 1, joinedByMe: false, isEv: false, distanceKm: 15 },
  { id: 'cp-3', driverName: 'Vikram D. (Faculty)', corridor: 'Jayanagar → ABBS', departureTime: '08:05', totalSeats: 4, bookedSeats: 3, joinedByMe: false, isEv: false, distanceKm: 18 },
  { id: 'cp-4', driverName: 'Divya N. (ENV)', corridor: 'Yeshwanthpur → ABBS', departureTime: '08:40', totalSeats: 3, bookedSeats: 1, joinedByMe: false, isEv: true, distanceKm: 10 },
];

const SEED_BUSES: BusRouteState[] = [
  { id: 'bus-a', routeName: 'Shuttle A', corridor: 'Majestic – Vijayanagar – ABBS', capacity: 45, riders: 39, distanceKm: 14 },
  { id: 'bus-b', routeName: 'Shuttle B', corridor: 'Whitefield – KR Puram – ABBS', capacity: 45, riders: 34, distanceKm: 28 },
  { id: 'bus-c', routeName: 'Shuttle C', corridor: 'Electronic City – Silk Board – ABBS', capacity: 45, riders: 29, distanceKm: 26 },
  { id: 'bus-d', routeName: 'Shuttle D', corridor: 'Yelahanka – Hebbal – ABBS', capacity: 40, riders: 36, distanceKm: 17 },
];

interface PersistedState {
  carpools: CarpoolListing[];
  buses: BusRouteState[];
  evBookings: Record<string, string>; // key: `${bayId}_${slot}`, value: holderName
}

function loadState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        carpools: SEED_CARPOOLS,
        buses: SEED_BUSES,
        evBookings: {
          'bay-1_10:00': 'Ananya R. (Ather 450X)',
          'bay-3_11:00': 'Dr. Rao (Nexon EV)',
          'bay-2_13:00': 'Karthik M. (Ola S1)',
        },
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      carpools: Array.isArray(parsed.carpools) && parsed.carpools.length ? parsed.carpools : SEED_CARPOOLS,
      buses: Array.isArray(parsed.buses) && parsed.buses.length ? parsed.buses : SEED_BUSES,
      evBookings: parsed.evBookings && typeof parsed.evBookings === 'object' ? parsed.evBookings : {},
    };
  } catch {
    return { carpools: SEED_CARPOOLS, buses: SEED_BUSES, evBookings: {} };
  }
}

export function MobilityPlannerView() {
  const { addMobilityLog, user, showToast } = useEarthlytics();
  const [state, setState] = useState<PersistedState>(loadState);
  const [tab, setTab] = useState<'carpool' | 'bus' | 'ev'>('carpool');

  const [vehicleLabel, setVehicleLabel] = useState(user?.displayName || 'Student EV');
  const [showAddRide, setShowAddRide] = useState(false);
  const [newCorridor, setNewCorridor] = useState('');
  const [newTime, setNewTime] = useState('08:20');
  const [newSeats, setNewSeats] = useState(3);
  const [newDist, setNewDist] = useState(14);
  const [newIsEv, setNewIsEv] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  const stats = useMemo(() => {
    const carpoolRiders = state.carpools.reduce((s, c) => s + c.bookedSeats, 0);
    const busRiders = state.buses.reduce((s, b) => s + b.riders, 0);
    // Indicative weekly CO2 avoided vs solo petrol car (~0.17 kg CO2/km, 5 round-trips/week)
    const carpoolCo2Kg = Math.round(
      state.carpools.reduce((s, c) => s + c.bookedSeats * c.distanceKm * 2 * 5 * (c.isEv ? 0.14 : 0.1), 0)
    );
    const busCo2Kg = Math.round(
      state.buses.reduce((s, b) => s + b.riders * b.distanceKm * 2 * 5 * 0.11, 0)
    );
    const evKeys = Object.keys(state.evBookings);
    const solarWindowBookings = evKeys.filter((k) => {
      const [bayId, slot] = k.split('_');
      const bay = EV_BAYS.find((b) => b.id === bayId);
      return bay?.solarBacked && SOLAR_SLOTS.has(slot);
    }).length;
    const solarSharePct =
      evKeys.length > 0 ? Math.round((solarWindowBookings / evKeys.length) * 100) : 0;
    return {
      carpoolRiders,
      busRiders,
      weeklyCo2AvoidedKg: carpoolCo2Kg + busCo2Kg,
      evBookingsCount: evKeys.length,
      solarSharePct,
    };
  }, [state]);

  const toggleJoinCarpool = (id: string) => {
    setState((prev) => ({
      ...prev,
      carpools: prev.carpools.map((c) => {
        if (c.id !== id) return c;
        if (c.joinedByMe) {
          showToast(`Released seat on ${c.corridor}`);
          return { ...c, joinedByMe: false, bookedSeats: Math.max(0, c.bookedSeats - 1) };
        }
        if (c.bookedSeats >= c.totalSeats) {
          showToast('This ride is already full');
          return c;
        }
        showToast(`Seat reserved on ${c.corridor}!`);
        return { ...c, joinedByMe: true, bookedSeats: c.bookedSeats + 1 };
      }),
    }));
  };

  const handleAddRide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCorridor.trim()) return;
    const ride: CarpoolListing = {
      id: `cp-${Date.now()}`,
      driverName: user?.displayName || 'Campus Driver',
      corridor: newCorridor.trim(),
      departureTime: newTime,
      totalSeats: Math.max(1, Number(newSeats) || 3),
      bookedSeats: 0,
      joinedByMe: false,
      isEv: newIsEv,
      distanceKm: Math.max(1, Number(newDist) || 12),
    };
    setState((prev) => ({ ...prev, carpools: [ride, ...prev.carpools] }));
    setNewCorridor('');
    setShowAddRide(false);
    showToast('Published carpool route');
  };

  const adjustBusRiders = (id: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      buses: prev.buses.map((b) =>
        b.id === id ? { ...b, riders: Math.max(0, Math.min(b.capacity, b.riders + delta)) } : b
      ),
    }));
  };

  const handleSyncBusesToScope3 = () => {
    const totalRiders = state.buses.reduce((s, b) => s + b.riders, 0);
    const avgDist =
      totalRiders > 0
        ? Math.round(state.buses.reduce((s, b) => s + b.riders * b.distanceKm, 0) / totalRiders)
        : 18;
    addMobilityLog({
      month: new Date().toISOString().slice(0, 7),
      mode: 'campus_bus',
      participants: totalRiders,
      tripsPerWeek: 5,
      avgDistanceKm: avgDist,
      notes: 'Synced from Campus Shuttle Occupancy Planner',
    });
    showToast(`Logged ${totalRiders} campus shuttle riders to Scope 3!`);
  };

  const toggleEvSlot = (bayId: string, slot: string) => {
    const key = `${bayId}_${slot}`;
    setState((prev) => {
      const nextBookings = { ...prev.evBookings };
      if (nextBookings[key]) {
        delete nextBookings[key];
        showToast(`Released ${bayId.toUpperCase()} at ${slot}`);
      } else {
        nextBookings[key] = vehicleLabel.trim() || 'Campus EV';
        showToast(`Booked ${bayId.toUpperCase()} at ${slot}`);
      }
      return { ...prev, evBookings: nextBookings };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <Car className="w-3.5 h-3.5 text-[#1b4d3a]" />
            <span>Scope 3 Commute &amp; Clean Transit</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">
            Carpool, Bus &amp; EV Charging Slot Planner
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Coordinate shared commutes along Bengaluru corridors, track shuttle occupancy, and schedule EV charging during peak rooftop solar hours.
          </p>
        </div>

        <div className="flex bg-white border border-[#d9e2dc] rounded-xl p-1 gap-1">
          {(
            [
              { id: 'carpool', label: 'Carpool Board' },
              { id: 'bus', label: 'Shuttle Buses' },
              { id: 'ev', label: 'EV Charging Grid' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === item.id ? 'bg-[#10201a] text-[#facc15]' : 'text-[#52635b] hover:text-[#10201a]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Band */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Carpool Seats Filled</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {stats.carpoolRiders}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">{state.carpools.length} active Bengaluru routes</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Shuttle Riders / Day</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {stats.busRiders}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">Across {state.buses.length} campus routes</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Est. CO₂ Avoided / Week</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {stats.weeklyCo2AvoidedKg} <span className="text-xs font-medium text-[#52635b]">kg CO₂e</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1">vs. solo petrol car commutes</div>
        </div>
        <div className="bg-[#10201a] text-white rounded-xl p-5">
          <div className="text-xs text-[#d9e2dc] flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5 text-[#facc15]" /> Solar-Window EV Share
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#facc15] mt-1">
            {stats.solarSharePct}%
          </div>
          <div className="text-[11px] text-[#d9e2dc] mt-1">
            {stats.evBookingsCount} EV bay slots booked today
          </div>
        </div>
      </section>

      {/* CARPOOL TAB */}
      {tab === 'carpool' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAddRide((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Offer Carpool Ride
            </button>
          </div>

          {showAddRide && (
            <form
              onSubmit={handleAddRide}
              className="bg-white border border-[#1b4d3a]/40 rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-3"
            >
              <input
                required
                placeholder="Corridor (e.g. Koramangala → ABBS)"
                value={newCorridor}
                onChange={(e) => setNewCorridor(e.target.value)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg lg:col-span-2"
              />
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={newSeats}
                  onChange={(e) => setNewSeats(Number(e.target.value))}
                  aria-label="Seats"
                  placeholder="Seats"
                  className="px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
                <input
                  type="number"
                  min={1}
                  value={newDist}
                  onChange={(e) => setNewDist(Number(e.target.value))}
                  aria-label="Distance km"
                  placeholder="km"
                  className="px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input type="checkbox" checked={newIsEv} onChange={(e) => setNewIsEv(e.target.checked)} className="accent-[#1b4d3a]" />
                  EV
                </label>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold cursor-pointer">
                  Post
                </button>
              </div>
            </form>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            {state.carpools.map((c) => {
              const seatsLeft = Math.max(0, c.totalSeats - c.bookedSeats);
              return (
                <article
                  key={c.id}
                  className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#10201a] truncate">{c.corridor}</span>
                      {c.isEv && (
                        <span className="text-[10px] font-bold text-[#1b4d3a] uppercase">EV</span>
                      )}
                    </div>
                    <div className="text-xs text-[#52635b]">
                      {c.driverName} · Departs {c.departureTime} · {c.distanceKm} km
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#3b5146]">
                      {seatsLeft} of {c.totalSeats} seats open
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!c.joinedByMe && seatsLeft === 0}
                    onClick={() => toggleJoinCarpool(c.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold shrink-0 cursor-pointer disabled:opacity-40 ${
                      c.joinedByMe
                        ? 'bg-[#f1f7f3] text-[#1b4d3a] border border-[#1b4d3a]'
                        : 'bg-[#10201a] text-[#facc15]'
                    }`}
                  >
                    {c.joinedByMe ? 'Release Seat' : seatsLeft === 0 ? 'Full' : 'Join Ride'}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* BUS TAB */}
      {tab === 'bus' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 bg-[#f1f7f3] border border-[#dce8e0] rounded-xl p-4">
            <div className="flex items-center gap-2.5 text-xs text-[#2b4237]">
              <Bus className="w-4 h-4 text-[#1b4d3a] shrink-0" />
              <span>Adjust daily rider headcounts below, then push one-click totals directly into your <strong>Scope 3 Mobility Inventory</strong>.</span>
            </div>
            <button
              type="button"
              onClick={handleSyncBusesToScope3}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Sync to Scope 3
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {state.buses.map((b) => {
              const pct = Math.round((b.riders / b.capacity) * 100);
              return (
                <article key={b.id} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#10201a]">{b.routeName}</div>
                      <div className="text-xs text-[#52635b]">{b.corridor} · {b.distanceKm} km</div>
                    </div>
                    <div className="font-mono-tabular text-sm font-bold text-[#1b4d3a]">
                      {b.riders}/{b.capacity} ({pct}%)
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#e6ece8] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${pct >= 90 ? 'bg-[#d99b26]' : 'bg-[#1b4d3a]'}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => adjustBusRiders(b.id, -2)}
                      className="px-2.5 py-1 rounded border border-[#d9e2dc] text-xs font-bold hover:border-[#1b4d3a] cursor-pointer"
                    >
                      −2
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustBusRiders(b.id, 2)}
                      className="px-2.5 py-1 rounded bg-[#1b4d3a] text-[#facc15] text-xs font-bold cursor-pointer"
                    >
                      +2
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* EV CHARGING TAB */}
      {tab === 'ev' && (
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#d99b26]" /> Today&apos;s EV Charging Slot Matrix
              </h2>
              <p className="text-xs text-[#52635b]">
                Yellow-tinted columns (10:00–14:00) align with peak rooftop solar generation for lower grid carbon.
              </p>
            </div>
            <input
              type="text"
              value={vehicleLabel}
              onChange={(e) => setVehicleLabel(e.target.value)}
              placeholder="Your name / EV model"
              className="px-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg w-52"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[740px]">
              <thead>
                <tr>
                  <th className="text-left py-2 pr-3 font-semibold text-[#52635b]">Bay</th>
                  {TIME_SLOTS.map((slot) => (
                    <th
                      key={slot}
                      className={`py-2 px-1 text-center font-mono-tabular text-[11px] font-semibold ${
                        SOLAR_SLOTS.has(slot) ? 'bg-[#fef9e7] text-[#9a6b11]' : 'text-[#52635b]'
                      }`}
                    >
                      {slot}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {EV_BAYS.map((bay) => (
                  <tr key={bay.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <div className="font-bold text-[#10201a]">{bay.label}</div>
                      <div className="text-[10px] text-[#52635b]">
                        {bay.chargerType} {bay.solarBacked ? '· Solar Bus' : '· Grid'}
                      </div>
                    </td>
                    {TIME_SLOTS.map((slot) => {
                      const key = `${bay.id}_${slot}`;
                      const bookedBy = state.evBookings[key];
                      const solarHighlight = bay.solarBacked && SOLAR_SLOTS.has(slot);
                      return (
                        <td
                          key={slot}
                          className={`p-1 text-center ${solarHighlight ? 'bg-[#fef9e7]/60' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleEvSlot(bay.id, slot)}
                            title={bookedBy ? `Booked by ${bookedBy} (click to release)` : 'Click to reserve slot'}
                            className={`w-full py-2 px-1 rounded text-[10px] font-semibold truncate cursor-pointer border transition-colors ${
                              bookedBy
                                ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                                : 'bg-white text-[#52635b] border-[#d9e2dc] hover:border-[#1b4d3a]'
                            }`}
                          >
                            {bookedBy ? 'Booked' : 'Open'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
