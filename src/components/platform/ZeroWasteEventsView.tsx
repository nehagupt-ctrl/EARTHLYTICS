import { useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, Cloud, Download, Leaf, Plus, Recycle, Trash2, Zap } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { ImpactReceiptsStrip } from '../ImpactReceiptsStrip';
import { buildCampusImpactReceipts } from '../../lib/impactReceipts';
import {
  deleteZeroWasteEventCloud,
  saveZeroWasteEventCloud,
  subscribeZeroWasteEvents,
} from '../../lib/cloudSync';

interface ZeroWasteEvent {
  id: string;
  name: string;
  category: 'Fest' | 'Placements' | 'NAAC Visit' | 'Seminar' | 'Sports';
  date: string;
  attendees: number;
  steelCutleryPct: number;
  plasticBottlesAvoided: number;
  wetDivertedKg: number;
  dryDivertedKg: number;
  rejectWasteKg: number;
  dgSurgeKwh: number;
  chillerSurgeKwh: number;
}

const EVENTS_KEY = 'earthlytics_zero_waste_events_v1';

const SEED_EVENTS: ZeroWasteEvent[] = [
  {
    id: 'evt-abbs-fest',
    name: 'ABBS Utsav Annual Cultural Fest',
    category: 'Fest',
    date: '2026-11-18',
    attendees: 1450,
    steelCutleryPct: 86,
    plasticBottlesAvoided: 1620,
    wetDivertedKg: 185,
    dryDivertedKg: 140,
    rejectWasteKg: 28,
    dgSurgeKwh: 210,
    chillerSurgeKwh: 320,
  },
  {
    id: 'evt-naac-visit',
    name: 'NAAC Peer Team Campus Review',
    category: 'NAAC Visit',
    date: '2026-12-04',
    attendees: 280,
    steelCutleryPct: 100,
    plasticBottlesAvoided: 490,
    wetDivertedKg: 42,
    dryDivertedKg: 35,
    rejectWasteKg: 4,
    dgSurgeKwh: 45,
    chillerSurgeKwh: 115,
  },
  {
    id: 'evt-placements',
    name: 'Winter Campus Placement Drive',
    category: 'Placements',
    date: '2026-12-16',
    attendees: 620,
    steelCutleryPct: 78,
    plasticBottlesAvoided: 780,
    wetDivertedKg: 68,
    dryDivertedKg: 59,
    rejectWasteKg: 16,
    dgSurgeKwh: 80,
    chillerSurgeKwh: 190,
  },
];

function loadEvents(): ZeroWasteEvent[] {
  if (typeof window === 'undefined') return SEED_EVENTS;
  try {
    const raw = window.localStorage.getItem(EVENTS_KEY);
    if (!raw) return SEED_EVENTS;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as ZeroWasteEvent[]) : SEED_EVENTS;
  } catch {
    return SEED_EVENTS;
  }
}

function saveEvents(events: ZeroWasteEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  } catch {
    // Ignore storage errors
  }
}

function computeEventScore(ev: ZeroWasteEvent) {
  const totalWaste = ev.wetDivertedKg + ev.dryDivertedKg + ev.rejectWasteKg;
  const diversionPct =
    totalWaste > 0
      ? Math.round(((ev.wetDivertedKg + ev.dryDivertedKg) / totalWaste) * 100)
      : 0;
  const energyPerHead = (ev.dgSurgeKwh + ev.chillerSurgeKwh) / Math.max(1, ev.attendees);
  const energyScore = Math.max(0, 100 - energyPerHead * 42);
  const score = Math.round(ev.steelCutleryPct * 0.35 + diversionPct * 0.45 + energyScore * 0.2);
  const grade =
    score >= 90 ? 'A+' : score >= 78 ? 'A' : score >= 65 ? 'B' : score >= 52 ? 'C' : 'D';
  return { totalWaste, diversionPct, score, grade };
}

export function ZeroWasteEventsView() {
  const { buildings, logs, interventions, showToast } = useEarthlytics();
  const [events, setEvents] = useState<ZeroWasteEvent[]>(() => loadEvents());
  const [showForm, setShowForm] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);

  useEffect(() => {
    const unsub = subscribeZeroWasteEvents((cloudEvents) => {
      setEvents(cloudEvents);
      saveEvents(cloudEvents);
      setCloudSynced(true);
    });
    return () => {
      unsub?.();
    };
  }, []);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ZeroWasteEvent['category']>('Fest');
  const [date, setDate] = useState('2026-12-27');
  const [attendees, setAttendees] = useState(350);
  const [steelCutleryPct, setSteelCutleryPct] = useState(90);
  const [plasticBottlesAvoided, setPlasticBottlesAvoided] = useState(400);
  const [wetDivertedKg, setWetDivertedKg] = useState(45);
  const [dryDivertedKg, setDryDivertedKg] = useState(38);
  const [rejectWasteKg, setRejectWasteKg] = useState(6);
  const [dgSurgeKwh, setDgSurgeKwh] = useState(40);
  const [chillerSurgeKwh, setChillerSurgeKwh] = useState(95);

  const totals = useMemo(() => {
    const bottles = events.reduce((s, e) => s + e.plasticBottlesAvoided, 0);
    const divertedKg = events.reduce((s, e) => s + e.wetDivertedKg + e.dryDivertedKg, 0);
    const avgSteel = events.length
      ? Math.round(events.reduce((s, e) => s + e.steelCutleryPct, 0) / events.length)
      : 0;
    const totalSurgeKwh = events.reduce((s, e) => s + e.dgSurgeKwh + e.chillerSurgeKwh, 0);
    return { bottles, divertedKg, avgSteel, totalSurgeKwh };
  }, [events]);

  const receipts = useMemo(
    () =>
      buildCampusImpactReceipts({
        buildings,
        logs,
        interventions,
        extraPlasticBottles: totals.bottles,
      }),
    [buildings, interventions, logs, totals.bottles]
  );

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const next: ZeroWasteEvent = {
      id: `evt-${Date.now()}`,
      name: name.trim(),
      category,
      date,
      attendees: Math.max(1, Number(attendees) || 1),
      steelCutleryPct: Math.min(100, Math.max(0, Number(steelCutleryPct) || 0)),
      plasticBottlesAvoided: Math.max(0, Number(plasticBottlesAvoided) || 0),
      wetDivertedKg: Math.max(0, Number(wetDivertedKg) || 0),
      dryDivertedKg: Math.max(0, Number(dryDivertedKg) || 0),
      rejectWasteKg: Math.max(0, Number(rejectWasteKg) || 0),
      dgSurgeKwh: Math.max(0, Number(dgSurgeKwh) || 0),
      chillerSurgeKwh: Math.max(0, Number(chillerSurgeKwh) || 0),
    };
    const updated = [next, ...events];
    setEvents(updated);
    saveEvents(updated);
    void saveZeroWasteEventCloud(next)
      .then((ok) => {
        if (ok) setCloudSynced(true);
      })
      .catch(() => {
        // Offline / unverified stays in localStorage
      });
    setName('');
    setShowForm(false);
    showToast(`Logged Zero-Waste Event: ${next.name}`);
  };

  const handleDelete = (id: string) => {
    const updated = events.filter((ev) => ev.id !== id);
    setEvents(updated);
    saveEvents(updated);
    void deleteZeroWasteEventCloud(id).catch(() => {
      // Offline / unverified delete stays local
    });
  };

  const downloadCertificate = async (ev: ZeroWasteEvent) => {
    try {
      const { jsPDF } = await import('jspdf');
      const stats = computeEventScore(ev);
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

      // Clean forest-green border certificate
      doc.setFillColor(246, 248, 245);
      doc.rect(0, 0, 297, 210, 'F');
      doc.setDrawColor(27, 77, 58);
      doc.setLineWidth(4);
      doc.rect(12, 12, 273, 186);
      doc.setDrawColor(230, 173, 58);
      doc.setLineWidth(1.2);
      doc.rect(17, 17, 263, 176);

      doc.setTextColor(27, 77, 58);
      doc.setFontSize(13);
      doc.text('EARTHLYTICS · ACHARYA BANGALORE B-SCHOOL (ABBS), BENGALURU', 148.5, 42, { align: 'center' });

      doc.setTextColor(16, 32, 26);
      doc.setFontSize(30);
      doc.text('Green Event Certificate', 148.5, 66, { align: 'center' });

      doc.setFontSize(14);
      doc.setTextColor(82, 99, 91);
      doc.text('This certifies that the campus event below operated under Zero-Waste Mode:', 148.5, 84, {
        align: 'center',
      });

      doc.setFontSize(22);
      doc.setTextColor(27, 77, 58);
      doc.text(ev.name, 148.5, 102, { align: 'center' });

      doc.setFontSize(12);
      doc.setTextColor(16, 32, 26);
      doc.text(`Category: ${ev.category}   ·   Date: ${ev.date}   ·   Attendees: ${ev.attendees.toLocaleString()}`, 148.5, 116, {
        align: 'center',
      });

      // Metrics cards
      const boxes = [
        { label: 'GREEN GRADE', val: `${stats.grade} (${stats.score}/100)` },
        { label: 'WASTE DIVERTED', val: `${stats.diversionPct}%` },
        { label: 'STEEL CUTLERY', val: `${ev.steelCutleryPct}%` },
        { label: 'PLASTIC AVOIDED', val: `${ev.plasticBottlesAvoided.toLocaleString()} bottles` },
      ];
      boxes.forEach((b, i) => {
        const bx = 32 + i * 61;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(217, 226, 220);
        doc.roundedRect(bx, 132, 54, 28, 3, 3, 'FD');
        doc.setFontSize(8);
        doc.setTextColor(82, 99, 91);
        doc.text(b.label, bx + 27, 142, { align: 'center' });
        doc.setFontSize(13);
        doc.setTextColor(27, 77, 58);
        doc.text(b.val, bx + 27, 153, { align: 'center' });
      });

      doc.setFontSize(10);
      doc.setTextColor(82, 99, 91);
      doc.text(
        `Wet compost: ${ev.wetDivertedKg} kg · Dry recyclable: ${ev.dryDivertedKg} kg · DG surge: ${ev.dgSurgeKwh} kWh · Chiller surge: ${ev.chillerSurgeKwh} kWh`,
        148.5,
        175,
        { align: 'center' }
      );
      doc.text('Issued via Earthlytics Campus Sustainability Platform', 148.5, 185, { align: 'center' });

      const safeName = ev.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
      doc.save(`abbs-green-certificate-${safeName}.pdf`);
      showToast('Downloaded Green Event Certificate PDF');
    } catch {
      showToast('Could not generate PDF certificate');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Campus Event &amp; Fest &ldquo;Zero-Waste Mode&rdquo;</h1>
          <p className="text-xs text-[#52635b] mt-1 flex flex-wrap items-center gap-2">
            <span>Track steel cutlery vs. single-use plastic avoided, wet/dry diversion, and DG/chiller surges for fests, placements, and NAAC visits.</span>
            {cloudSynced && (
              <span className="inline-flex items-center gap-1 text-[#1b4d3a] font-semibold">
                <Cloud className="w-3.5 h-3.5" /> Cloud Synced
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Close Form' : 'Log Zero-Waste Event'}
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b] flex items-center gap-1.5">
            <Recycle className="w-3.5 h-3.5 text-[#1b4d3a]" /> Plastic Bottles Avoided
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {totals.bottles.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b] flex items-center gap-1.5">
            <Leaf className="w-3.5 h-3.5 text-[#16a34a]" /> Waste Diverted
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {totals.divertedKg.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kg</span>
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b] flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[#d99b26]" /> Avg Steel Cutlery
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">{totals.avgSteel}%</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
          <div className="text-xs text-[#52635b] flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#a63d32]" /> DG + Chiller Surge
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {totals.totalSurgeKwh.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWh</span>
          </div>
        </div>
      </div>

      {/* Add Event Form */}
      {showForm && (
        <form
          onSubmit={handleAddEvent}
          className="bg-white border border-[#1b4d3a]/35 rounded-2xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
        >
          <label className="text-xs font-semibold text-[#10201a] sm:col-span-2">
            Event Name
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. MBA Leadership Summit 2027"
              className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]"
            />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ZeroWasteEvent['category'])}
              className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]"
            >
              <option>Fest</option>
              <option>Placements</option>
              <option>NAAC Visit</option>
              <option>Seminar</option>
              <option>Sports</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]"
            />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Attendees
            <input type="number" min={1} value={attendees} onChange={(e) => setAttendees(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Steel Cutlery (%)
            <input type="number" min={0} max={100} value={steelCutleryPct} onChange={(e) => setSteelCutleryPct(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Plastic Bottles Avoided
            <input type="number" min={0} value={plasticBottlesAvoided} onChange={(e) => setPlasticBottlesAvoided(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Wet Compost (kg)
            <input type="number" min={0} value={wetDivertedKg} onChange={(e) => setWetDivertedKg(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Dry Recyclable (kg)
            <input type="number" min={0} value={dryDivertedKg} onChange={(e) => setDryDivertedKg(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Reject Waste (kg)
            <input type="number" min={0} value={rejectWasteKg} onChange={(e) => setRejectWasteKg(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            DG Surge (kWh)
            <input type="number" min={0} value={dgSurgeKwh} onChange={(e) => setDgSurgeKwh(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <label className="text-xs font-semibold text-[#10201a]">
            Chiller Surge (kWh)
            <input type="number" min={0} value={chillerSurgeKwh} onChange={(e) => setChillerSurgeKwh(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-[#d9e2dc] bg-[#f6f8f5]" />
          </label>
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer"
            >
              Save Event Record
            </button>
          </div>
        </form>
      )}

      {/* Event Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {events.map((ev) => {
          const stats = computeEventScore(ev);
          return (
            <div
              key={ev.id}
              className="bg-white border border-[#d9e2dc] rounded-2xl p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1b4d3a]">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {ev.category} · {ev.date}
                    </div>
                    <h2 className="text-sm font-bold text-[#10201a] mt-0.5 leading-snug">{ev.name}</h2>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#10201a] border border-[#facc15] text-[#facc15] flex flex-col items-center justify-center shrink-0">
                    <span className="font-pixel-title text-xs leading-none">{stats.grade}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-[#f6f8f5] p-2">
                    <div className="text-[10px] text-[#52635b]">Steel Cutlery</div>
                    <div className="font-mono-tabular font-bold text-[#1b4d3a]">{ev.steelCutleryPct}%</div>
                  </div>
                  <div className="rounded-lg bg-[#f6f8f5] p-2">
                    <div className="text-[10px] text-[#52635b]">Diversion</div>
                    <div className="font-mono-tabular font-bold text-[#1b4d3a]">{stats.diversionPct}%</div>
                  </div>
                  <div className="rounded-lg bg-[#f6f8f5] p-2">
                    <div className="text-[10px] text-[#52635b]">Bottles Avoided</div>
                    <div className="font-mono-tabular font-bold text-[#145b68]">
                      {ev.plasticBottlesAvoided.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#f6f8f5] p-2">
                    <div className="text-[10px] text-[#52635b]">DG + Chiller</div>
                    <div className="font-mono-tabular font-bold text-[#a63d32]">
                      {(ev.dgSurgeKwh + ev.chillerSurgeKwh).toLocaleString()} kWh
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#edf2ee]">
                <button
                  type="button"
                  onClick={() => void downloadCertificate(ev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-semibold hover:bg-[#143b2c] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Green Certificate
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(ev.id)}
                  aria-label={`Delete ${ev.name}`}
                  className="p-1.5 rounded-lg text-[#7c8f85] hover:text-[#a63d32] hover:bg-[#fdf3f2] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <ImpactReceiptsStrip receipts={receipts} title="Event Sustainability Receipts" />
    </div>
  );
}
