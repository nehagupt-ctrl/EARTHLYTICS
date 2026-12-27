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
  Download,
  Flame,
  Leaf,
  Plus,
  Recycle,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

type MealSlot = 'breakfast' | 'lunch' | 'snacks' | 'dinner';

interface CanteenWasteLog {
  id: string;
  date: string;
  meal: MealSlot;
  servings: number;
  plateWasteKg: number;
  prepWasteKg: number;
  plasticsAvoided: number;
  routedToCompost: boolean;
  note: string;
}

const STORAGE_KEY = 'earthlytics_canteen_waste_v1';

const MEAL_LABELS: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snacks: 'Snacks',
  dinner: 'Dinner',
};

function dateOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

const SEED_LOGS: CanteenWasteLog[] = [
  { id: 'cw-1', date: dateOffset(6), meal: 'lunch', servings: 540, plateWasteKg: 26, prepWasteKg: 18, plasticsAvoided: 490, routedToCompost: true, note: 'Steel plates used for millet thali' },
  { id: 'cw-2', date: dateOffset(5), meal: 'breakfast', servings: 310, plateWasteKg: 11, prepWasteKg: 9, plasticsAvoided: 280, routedToCompost: true, note: 'Refillable steel tumblers for filter coffee' },
  { id: 'cw-3', date: dateOffset(4), meal: 'lunch', servings: 560, plateWasteKg: 31, prepWasteKg: 22, plasticsAvoided: 520, routedToCompost: true, note: 'High rice leftover from south Indian counter' },
  { id: 'cw-4', date: dateOffset(3), meal: 'snacks', servings: 410, plateWasteKg: 9, prepWasteKg: 6, plasticsAvoided: 360, routedToCompost: false, note: 'Zero paper cups drive' },
  { id: 'cw-5', date: dateOffset(2), meal: 'lunch', servings: 520, plateWasteKg: 21, prepWasteKg: 16, plasticsAvoided: 500, routedToCompost: true, note: 'Smaller default rice scoop lowered waste' },
  { id: 'cw-6', date: dateOffset(1), meal: 'dinner', servings: 240, plateWasteKg: 12, prepWasteKg: 8, plasticsAvoided: 225, routedToCompost: true, note: 'Hostel mess batch sync' },
];

function loadLogs(): CanteenWasteLog[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_LOGS;
    const parsed = JSON.parse(raw) as CanteenWasteLog[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_LOGS;
  } catch {
    return SEED_LOGS;
  }
}

export function CanteenWasteTrackerView() {
  const { showToast, settings } = useEarthlytics();
  const [entries, setEntries] = useState<CanteenWasteLog[]>(loadLogs);

  // Entry form
  const [date, setDate] = useState(dateOffset(0));
  const [meal, setMeal] = useState<MealSlot>('lunch');
  const [servings, setServings] = useState(480);
  const [plateWasteKg, setPlateWasteKg] = useState(19);
  const [prepWasteKg, setPrepWasteKg] = useState(14);
  const [plasticsAvoided, setPlasticsAvoided] = useState(450);
  const [routedToCompost, setRoutedToCompost] = useState(true);
  const [note, setNote] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore quota errors
    }
  }, [entries]);

  const metrics = useMemo(() => {
    const totalServings = entries.reduce((s, e) => s + e.servings, 0);
    const totalPlateKg = entries.reduce((s, e) => s + e.plateWasteKg, 0);
    const totalPrepKg = entries.reduce((s, e) => s + e.prepWasteKg, 0);
    const totalWetKg = totalPlateKg + totalPrepKg;
    const divertedWetKg = entries
      .filter((e) => e.routedToCompost)
      .reduce((s, e) => s + e.plateWasteKg + e.prepWasteKg, 0);
    const avgPlateGramsPerServing =
      totalServings > 0 ? Math.round((totalPlateKg * 1000) / totalServings) : 0;
    const diversionPct = totalWetKg > 0 ? Math.round((divertedWetKg / totalWetKg) * 100) : 0;
    const compostYieldKg = Math.round(divertedWetKg * 0.35);
    // Indicative biogas/LPG equivalent for institutional digester: ~0.04 kg LPG/kg wet @ ₹105/kg
    const lpgEquivalentKg = Number((divertedWetKg * 0.04).toFixed(1));
    const lpgSavingInr = Math.round(lpgEquivalentKg * 105);
    // Landfill methane avoided proxy: ~0.45 kg CO2e / kg wet food waste diverted
    const co2AvoidedKg = Number((divertedWetKg * 0.45).toFixed(1));
    const totalPlasticsAvoided = entries.reduce((s, e) => s + e.plasticsAvoided, 0);
    const plasticMassKg = Number(((totalPlasticsAvoided * 11) / 1000).toFixed(1)); // ~11g avg item

    // Daily chart data
    const byDate = new Map<string, { date: string; diverted: number; landfill: number }>();
    [...entries]
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((e) => {
        const cur = byDate.get(e.date) || { date: e.date.slice(5), diverted: 0, landfill: 0 };
        const total = e.plateWasteKg + e.prepWasteKg;
        if (e.routedToCompost) cur.diverted += total;
        else cur.landfill += total;
        byDate.set(e.date, cur);
      });

    // Meal intensity chart
    const mealMap = new Map<MealSlot, { kg: number; servings: number }>();
    entries.forEach((e) => {
      const cur = mealMap.get(e.meal) || { kg: 0, servings: 0 };
      cur.kg += e.plateWasteKg;
      cur.servings += e.servings;
      mealMap.set(e.meal, cur);
    });
    const mealChart = (['breakfast', 'lunch', 'snacks', 'dinner'] as MealSlot[]).map((m) => {
      const d = mealMap.get(m) || { kg: 0, servings: 0 };
      return {
        meal: MEAL_LABELS[m],
        gramsPerServing: d.servings > 0 ? Math.round((d.kg * 1000) / d.servings) : 0,
      };
    });

    return {
      totalServings,
      totalWetKg: Number(totalWetKg.toFixed(1)),
      divertedWetKg: Number(divertedWetKg.toFixed(1)),
      avgPlateGramsPerServing,
      diversionPct,
      compostYieldKg,
      lpgEquivalentKg,
      lpgSavingInr,
      co2AvoidedKg,
      totalPlasticsAvoided,
      plasticMassKg,
      dailyChart: [...byDate.values()],
      mealChart,
    };
  }, [entries]);

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    const record: CanteenWasteLog = {
      id: `cw-${Date.now()}`,
      date,
      meal,
      servings: Math.max(1, Number(servings) || 100),
      plateWasteKg: Math.max(0, Number(plateWasteKg) || 0),
      prepWasteKg: Math.max(0, Number(prepWasteKg) || 0),
      plasticsAvoided: Math.max(0, Number(plasticsAvoided) || 0),
      routedToCompost,
      note: note.trim(),
    };
    setEntries((prev) => [record, ...prev]);
    setNote('');
    showToast(`Logged ${MEAL_LABELS[meal]} weigh-in for ${date}`);
  };

  const handleExportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Date', 'Meal', 'Servings', 'PlateWasteKg', 'PrepWasteKg', 'PlasticsAvoided', 'Composted', 'Note'].join(','),
      ...entries.map((e) =>
        [e.date, esc(e.meal), e.servings, e.plateWasteKg, e.prepWasteKg, e.plasticsAvoided, e.routedToCompost ? 'Yes' : 'No', esc(e.note)].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-canteen-waste-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported canteen waste CSV');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <Utensils className="w-3.5 h-3.5 text-[#1b4d3a]" />
            <span>Cafeteria &amp; Mess Circularity</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">
            Canteen Food-Waste &amp; Zero-Plastic Tracker
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Track daily plate &amp; prep waste weigh-ins, composting/biogas yield, single-use plastics avoided, and LPG cost offsets across {settings.campusName}.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#d9e2dc] text-xs font-semibold hover:border-[#1b4d3a] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {/* KPI Strip */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Utensils className="w-3.5 h-3.5 text-[#d99b26]" /> Plate Waste / Serving
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {metrics.avgPlateGramsPerServing} <span className="text-xs font-medium text-[#52635b]">g / meal</span>
          </div>
          <div
            className={`text-[11px] font-medium mt-1 ${
              metrics.avgPlateGramsPerServing <= 45 ? 'text-[#1b4d3a]' : 'text-[#9a6b11]'
            }`}
          >
            {metrics.avgPlateGramsPerServing <= 45 ? 'Within ≤45g best-practice norm' : 'Above 45g target — test portion sizing'}
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Recycle className="w-3.5 h-3.5 text-[#1b4d3a]" /> Wet Waste Diverted
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {metrics.diversionPct}% <span className="text-xs font-medium text-[#52635b]">({metrics.divertedWetKg} kg)</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            ~{metrics.compostYieldKg} kg rich compost yield
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Flame className="w-3.5 h-3.5 text-[#a63d32]" /> Biogas / LPG Offset
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{metrics.lpgSavingInr.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            ~{metrics.lpgEquivalentKg} kg LPG eq. · -{metrics.co2AvoidedKg} kg CO₂e
          </div>
        </div>

        <div className="bg-[#10201a] text-white rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#d9e2dc]">
            <Leaf className="w-3.5 h-3.5 text-[#facc15]" /> Single-Use Plastics Avoided
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#facc15] mt-1">
            {metrics.totalPlasticsAvoided.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#d9e2dc] mt-1 font-mono-tabular">
            ~{metrics.plasticMassKg} kg plastic kept off campus
          </div>
        </div>
      </section>

      {/* Form + Charts */}
      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleAddLog}
          className="lg:col-span-4 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3"
        >
          <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-[#1b4d3a]" /> Log Daily Meal Weigh-In
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cw-date" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Date
              </label>
              <input
                id="cw-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="cw-meal" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Meal Slot
              </label>
              <select
                id="cw-meal"
                value={meal}
                onChange={(e) => setMeal(e.target.value as MealSlot)}
                className="w-full px-2.5 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              >
                {(Object.keys(MEAL_LABELS) as MealSlot[]).map((k) => (
                  <option key={k} value={k}>
                    {MEAL_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cw-servings" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Servings
              </label>
              <input
                id="cw-servings"
                type="number"
                min={1}
                value={servings}
                onChange={(e) => setServings(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="cw-plastics" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Plastics Avoided
              </label>
              <input
                id="cw-plastics"
                type="number"
                min={0}
                value={plasticsAvoided}
                onChange={(e) => setPlasticsAvoided(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cw-plate" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Plate Waste (kg)
              </label>
              <input
                id="cw-plate"
                type="number"
                min={0}
                step={0.5}
                value={plateWasteKg}
                onChange={(e) => setPlateWasteKg(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="cw-prep" className="block text-[11px] font-semibold text-[#52635b] mb-1">
                Prep Peelings (kg)
              </label>
              <input
                id="cw-prep"
                type="number"
                min={0}
                step={0.5}
                value={prepWasteKg}
                onChange={(e) => setPrepWasteKg(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#3b5146] pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={routedToCompost}
              onChange={(e) => setRoutedToCompost(e.target.checked)}
              className="accent-[#1b4d3a]"
            />
            Routed to on-site composting / biogas digester
          </label>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional menu or zero-plastic note..."
            className="w-full px-2.5 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
          />

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold hover:bg-[#143b2c] cursor-pointer"
          >
            Save Meal Weigh-In
          </button>
        </form>

        <div className="lg:col-span-8 grid gap-5">
          <section className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#10201a] mb-3">
              Daily Wet Waste Diverted vs. Uncomposted (kg)
            </h2>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.dailyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#52635b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                  <Tooltip formatter={(val: unknown) => `${val} kg`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="diverted" stackId="a" name="Compost / Biogas" fill="#1b4d3a" />
                  <Bar dataKey="landfill" stackId="a" name="Sent to Landfill" fill="#d99b26" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#10201a] mb-3">
              Average Plate Waste by Meal Slot (grams / serving)
            </h2>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.mealChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="meal" tick={{ fontSize: 11, fill: '#52635b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                  <Tooltip formatter={(val: unknown) => `${val} g/serving`} />
                  <Bar dataKey="gramsPerServing" name="Plate Waste (g/meal)" fill="#145b68" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Recent Entries Table */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#10201a]">Recent Weigh-In Log ({entries.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-2 pr-3 font-semibold">Date</th>
                <th className="py-2 pr-3 font-semibold">Meal</th>
                <th className="py-2 pr-3 font-semibold text-right">Servings</th>
                <th className="py-2 pr-3 font-semibold text-right">Plate / Prep (kg)</th>
                <th className="py-2 pr-3 font-semibold text-right">Plastics Saved</th>
                <th className="py-2 pr-3 font-semibold">Routing</th>
                <th className="py-2 font-semibold text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 pr-3 font-mono-tabular">{e.date}</td>
                  <td className="py-2 pr-3 font-semibold text-[#10201a]">
                    {MEAL_LABELS[e.meal]}
                    {e.note && <span className="block text-[11px] font-normal text-[#52635b]">{e.note}</span>}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono-tabular">{e.servings}</td>
                  <td className="py-2 pr-3 text-right font-mono-tabular">
                    {e.plateWasteKg} / {e.prepWasteKg}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono-tabular text-[#1b4d3a] font-semibold">
                    {e.plasticsAvoided}
                  </td>
                  <td className="py-2 pr-3 text-[11px] font-semibold">
                    <span className={e.routedToCompost ? 'text-[#1b4d3a]' : 'text-[#9a6b11]'}>
                      {e.routedToCompost ? 'Compost / Biogas' : 'General Waste'}
                    </span>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setEntries((prev) => prev.filter((item) => item.id !== e.id))}
                      aria-label={`Delete ${e.date} ${e.meal} entry`}
                      className="p-1 text-[#7c8f85] hover:text-[#a63d32] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
