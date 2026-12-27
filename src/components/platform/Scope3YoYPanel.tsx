import { useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bike, Cpu, Leaf, Plus } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import {
  EWASTE_CATEGORY_LABEL,
  MOBILITY_EMISSION_FACTOR_KG_PER_PKM,
  MOBILITY_MODE_LABEL,
  buildYoYComparisonSeries,
  computeEwasteTotals,
  computeMobilityTotals,
} from '../../lib/scope3';
import type { EwasteManifest, Scope3MobilityLog } from '../../types/earthlytics';

export function Scope3YoYPanel() {
  const {
    buildings,
    logs,
    settings,
    auditAssumptions,
    scope3Mobility,
    ewasteManifests,
    roleMode,
    addMobilityLog,
    addEwasteManifest,
    updateEwasteStatus,
  } = useEarthlytics();

  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const mobilitySummary = useMemo(() => computeMobilityTotals(scope3Mobility), [scope3Mobility]);
  const ewasteSummary = useMemo(() => computeEwasteTotals(ewasteManifests), [ewasteManifests]);
  const yoySeries = useMemo(
    () =>
      buildYoYComparisonSeries({
        buildings,
        logs,
        mobilityLogs: scope3Mobility,
        assumptions: auditAssumptions,
        wasteRecyclingTargetPct: settings.wasteRecyclingTargetPct,
      }),
    [auditAssumptions, buildings, logs, scope3Mobility, settings.wasteRecyclingTargetPct]
  );

  // Commute form state
  const [mobMode, setMobMode] = useState<Scope3MobilityLog['mode']>('campus_bus');
  const [mobParticipants, setMobParticipants] = useState('45');
  const [mobTrips, setMobTrips] = useState('10');
  const [mobDist, setMobDist] = useState('8.5');
  const [mobMonth, setMobMonth] = useState('2026-12');
  const [mobNotes, setMobNotes] = useState('');

  // E-waste form state
  const [ewCode, setEwCode] = useState('EW-CPL-2027-01');
  const [ewBuildingId, setEwBuildingId] = useState(nonConcept.find((b) => b.code === 'CPL')?.id || nonConcept[0]?.id || 'cpl');
  const [ewCategory, setEwCategory] = useState<EwasteManifest['category']>('desktops_monitors');
  const [ewWeight, setEwWeight] = useState('120');
  const [ewRecycler, setEwRecycler] = useState('E-Parisaraa (KSPCB Authorized Recycler)');
  const [ewDate, setEwDate] = useState('2026-12-26');
  const [ewNote, setEwNote] = useState('');

  const handleAddMobility = (e: FormEvent) => {
    e.preventDefault();
    const participants = Number(mobParticipants);
    const tripsPerWeek = Number(mobTrips);
    const avgDistanceKm = Number(mobDist);
    if (!Number.isFinite(participants) || participants <= 0 || !Number.isFinite(avgDistanceKm) || avgDistanceKm <= 0) {
      return;
    }
    addMobilityLog({
      month: /^\d{4}-\d{2}$/.test(mobMonth) ? mobMonth : '2026-12',
      mode: mobMode,
      participants: Math.round(participants),
      tripsPerWeek: Math.max(1, Math.round(tripsPerWeek || 10)),
      avgDistanceKm,
      notes: mobNotes.trim(),
    });
    setMobNotes('');
  };

  const handleAddEwaste = (e: FormEvent) => {
    e.preventDefault();
    const weightKg = Number(ewWeight);
    if (!ewCode.trim() || !ewRecycler.trim() || !Number.isFinite(weightKg) || weightKg <= 0) {
      return;
    }
    addEwasteManifest({
      manifestCode: ewCode.trim().toUpperCase(),
      buildingId: ewBuildingId,
      category: ewCategory,
      weightKg,
      recyclerName: ewRecycler.trim(),
      form6Status: 'manifest_issued',
      disposalDate: ewDate || '2026-12-26',
      hazardousRecoveryNote: ewNote.trim(),
    });
    setEwCode(`EW-ABBS-${Math.floor(100 + Math.random() * 899)}`);
    setEwNote('');
  };

  const latestYoY = yoySeries[yoySeries.length - 1];
  const baseYoY = yoySeries[0];
  const carbonDeltaPct =
    baseYoY && latestYoY && baseYoY.totalCarbonTons > 0
      ? Math.round(((latestYoY.totalCarbonTons - baseYoY.totalCarbonTons) / baseYoY.totalCarbonTons) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Scope 3 Mobility, IT E-Waste &amp; YoY Trends</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Track campus commuter emissions, KSPCB Form-6 e-waste manifests for labs, and multi-year NAAC performance (2024–25 vs. 2025–26 vs. 2026–27).
          </p>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Scope 3 Mobility Footprint</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {(mobilitySummary.annualEmissionsKgCo2 / 1000).toFixed(1)}{' '}
            <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#1b4d3a] mt-1 font-mono-tabular">
            {mobilitySummary.totalParticipants.toLocaleString()} logged commuters
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Clean / Shared Transit Share</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {mobilitySummary.cleanTransitSharePct}%
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            {(mobilitySummary.annualAvoidedVsIceKgCo2 / 1000).toFixed(1)} tCO₂e avoided vs. ICE
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Certified IT E-Waste Recycled</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#145b68] mt-1">
            {ewasteSummary.certifiedRecycledKg.toLocaleString()}{' '}
            <span className="text-xs font-medium text-[#52635b]">/ {ewasteSummary.totalWeightKg.toLocaleString()} kg</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            {ewasteSummary.totalManifests} Form-6 manifests · ~{ewasteSummary.hazardousMetalsRecoveredKg} kg metals
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">3-Year Total Carbon Change</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#d99b26] mt-1">
            {carbonDeltaPct > 0 ? `+${carbonDeltaPct}%` : `${carbonDeltaPct}%`}
          </div>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            {baseYoY?.academicYear} → {latestYoY?.academicYear}
          </div>
        </div>
      </div>

      {/* Multi-Year NAAC Year-over-Year Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-1">
            NAAC Multi-Year Carbon Footprint (Scope 2 + Scope 3 Commute)
          </h2>
          <p className="text-xs text-[#52635b] mb-4">
            Annualized tonnes CO₂e comparison across FY 2024–25, FY 2025–26, and live FY 2026–27
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yoySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="academicYear" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="scope2CarbonTons" stackId="co2" name="Scope 2 Electricity (tCO₂e)" fill="#1b4d3a" />
                <Bar dataKey="scope3CarbonTons" stackId="co2" name="Scope 3 Mobility (tCO₂e)" fill="#d99b26" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-1">
            Multi-Year Utility Demand &amp; Diversion Progress
          </h2>
          <p className="text-xs text-[#52635b] mb-4">
            Electricity (MWh/yr) &amp; Waste Diversion (%) trajectory
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={yoySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="academicYear" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#145b68' }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#1b4d3a' }} />
                <Tooltip />
                <Legend />
                <Line yAxisId="left" type="monotone" dataKey="electricityMwh" name="Electricity (MWh/yr)" stroke="#145b68" strokeWidth={2.5} />
                <Line yAxisId="right" type="monotone" dataKey="wasteDiversionPct" name="Waste Diversion (%)" stroke="#1b4d3a" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* YoY NAAC Comparison Table */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#edf2ee] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#10201a]">NAAC Criterion 7 Year-over-Year Summary</h2>
          <span className="text-xs text-[#52635b]">Campus perimeter benchmark</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-2.5 px-4">Academic Year</th>
                <th className="py-2.5 px-4 text-right">Electricity (MWh)</th>
                <th className="py-2.5 px-4 text-right">Campus EPI (kWh/m²)</th>
                <th className="py-2.5 px-4 text-right">Water (kL/yr)</th>
                <th className="py-2.5 px-4 text-right">Diversion %</th>
                <th className="py-2.5 px-4 text-right">Total Carbon (tCO₂e)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {yoySeries.map((row) => (
                <tr key={row.academicYear}>
                  <td className="py-2.5 px-4 font-semibold text-[#10201a]">{row.academicYear}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{row.electricityMwh.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{row.epiKwhPerSqmYr}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{row.waterKl.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular text-[#1b4d3a] font-semibold">{row.wasteDiversionPct}%</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[#10201a]">{row.totalCarbonTons.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Scope 3 Mobility Section */}
      <section className="grid lg:grid-cols-5 gap-5">
        <form
          onSubmit={handleAddMobility}
          className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
            <Bike className="w-4 h-4 text-[#1b4d3a]" /> Log Campus Mobility Cohort
          </div>
          <p className="text-[#52635b] text-[11px]">
            Record bicycle, EV shuttle, BMTC/campus bus, carpool, or petrol commute surveys for Scope 3 accounting.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label htmlFor="mob-mode" className="block font-semibold text-[#52635b] mb-1">
                Commute Mode
              </label>
              <select
                id="mob-mode"
                value={mobMode}
                onChange={(e) => setMobMode(e.target.value as Scope3MobilityLog['mode'])}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                {(Object.keys(MOBILITY_MODE_LABEL) as Scope3MobilityLog['mode'][]).map((m) => (
                  <option key={m} value={m}>
                    {MOBILITY_MODE_LABEL[m]} ({MOBILITY_EMISSION_FACTOR_KG_PER_PKM[m]} kg/pkm)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mob-part" className="block font-semibold text-[#52635b] mb-1">
                Participants
              </label>
              <input
                id="mob-part"
                type="number"
                min={1}
                required
                value={mobParticipants}
                onChange={(e) => setMobParticipants(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="mob-dist" className="block font-semibold text-[#52635b] mb-1">
                Avg Trip (km)
              </label>
              <input
                id="mob-dist"
                type="number"
                step="0.5"
                min={0.5}
                required
                value={mobDist}
                onChange={(e) => setMobDist(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="mob-trips" className="block font-semibold text-[#52635b] mb-1">
                Trips / Week
              </label>
              <input
                id="mob-trips"
                type="number"
                min={1}
                max={30}
                value={mobTrips}
                onChange={(e) => setMobTrips(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="mob-month" className="block font-semibold text-[#52635b] mb-1">
                Audit Month
              </label>
              <input
                id="mob-month"
                type="text"
                value={mobMonth}
                onChange={(e) => setMobMonth(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mob-notes" className="block font-semibold text-[#52635b] mb-1">
              Corridor / Cohort Note
            </label>
            <input
              id="mob-notes"
              type="text"
              value={mobNotes}
              onChange={(e) => setMobNotes(e.target.value)}
              placeholder="e.g. Hostel bicycle club or Magadi Rd shuttle"
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Commute Log
          </button>
        </form>

        <div className="lg:col-span-3 bg-white border border-[#d9e2dc] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-[#edf2ee] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#10201a]">Campus Commute Cohorts</h2>
            <span className="text-xs font-mono-tabular text-[#52635b]">
              {mobilitySummary.totalMonthlyKm.toLocaleString()} pkm / mo
            </span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4 text-right">Commuters</th>
                  <th className="py-2.5 px-4 text-right">Distance</th>
                  <th className="py-2.5 px-4 text-right">kg CO₂e/mo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {scope3Mobility.map((m) => {
                  const monthlyKg = Math.round(
                    m.participants * m.tripsPerWeek * 4.3 * m.avgDistanceKm * MOBILITY_EMISSION_FACTOR_KG_PER_PKM[m.mode]
                  );
                  return (
                    <tr key={m.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#10201a]">{MOBILITY_MODE_LABEL[m.mode]}</div>
                        <div className="text-[11px] text-[#52635b] truncate max-w-[240px]">
                          {m.notes || m.submittedByName}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{m.participants.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{m.avgDistanceKm} km</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[#1b4d3a]">
                        {monthlyKg.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* IT E-Waste Form-6 Manifests */}
      <section className="grid lg:grid-cols-5 gap-5">
        <form
          onSubmit={handleAddEwaste}
          className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
            <Cpu className="w-4 h-4 text-[#145b68]" /> Log IT E-Waste Manifest (Form-6)
          </div>
          <p className="text-[#52635b] text-[11px]">
            Document retired Computer Labs desktops, UPS batteries, and lab electronics handed over to KSPCB-authorized recyclers.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ew-code" className="block font-semibold text-[#52635b] mb-1">
                Manifest Code
              </label>
              <input
                id="ew-code"
                type="text"
                required
                value={ewCode}
                onChange={(e) => setEwCode(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="ew-bldg" className="block font-semibold text-[#52635b] mb-1">
                Source Block
              </label>
              <select
                id="ew-bldg"
                value={ewBuildingId}
                onChange={(e) => setEwBuildingId(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                {nonConcept.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.shortName}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label htmlFor="ew-cat" className="block font-semibold text-[#52635b] mb-1">
                Equipment Category
              </label>
              <select
                id="ew-cat"
                value={ewCategory}
                onChange={(e) => setEwCategory(e.target.value as EwasteManifest['category'])}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                {(Object.keys(EWASTE_CATEGORY_LABEL) as EwasteManifest['category'][]).map((c) => (
                  <option key={c} value={c}>
                    {EWASTE_CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ew-wt" className="block font-semibold text-[#52635b] mb-1">
                Weight (kg)
              </label>
              <input
                id="ew-wt"
                type="number"
                step="0.5"
                min={0.5}
                required
                value={ewWeight}
                onChange={(e) => setEwWeight(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
            <div>
              <label htmlFor="ew-date" className="block font-semibold text-[#52635b] mb-1">
                Handover Date
              </label>
              <input
                id="ew-date"
                type="text"
                value={ewDate}
                onChange={(e) => setEwDate(e.target.value)}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ew-rec" className="block font-semibold text-[#52635b] mb-1">
              Authorized Recycler
            </label>
            <input
              id="ew-rec"
              type="text"
              required
              value={ewRecycler}
              onChange={(e) => setEwRecycler(e.target.value)}
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          <div>
            <label htmlFor="ew-note" className="block font-semibold text-[#52635b] mb-1">
              Batch &amp; Recovery Notes
            </label>
            <input
              id="ew-note"
              type="text"
              value={ewNote}
              onChange={(e) => setEwNote(e.target.value)}
              placeholder="e.g. 18 retired monitors & UPS batteries"
              className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] cursor-pointer"
          >
            <Leaf className="w-3.5 h-3.5" /> Record E-Waste Manifest
          </button>
        </form>

        <div className="lg:col-span-3 bg-white border border-[#d9e2dc] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-[#edf2ee] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#10201a]">E-Waste Disposal Manifest Register</h2>
            <span className="text-xs font-mono-tabular text-[#52635b]">
              {ewasteSummary.certifiedSharePct}% certified recycled
            </span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2.5 px-4">Manifest · Block</th>
                  <th className="py-2.5 px-4">Category &amp; Recycler</th>
                  <th className="py-2.5 px-4 text-right">Weight</th>
                  <th className="py-2.5 px-4">Form-6 Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {ewasteManifests.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-mono-tabular font-bold text-[#10201a]">{m.manifestCode}</div>
                      <div className="text-[11px] text-[#52635b]">
                        {m.buildingId.toUpperCase()} · {m.disposalDate}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-[#10201a]">{EWASTE_CATEGORY_LABEL[m.category]}</div>
                      <div className="text-[11px] text-[#52635b] truncate max-w-[230px]">{m.recyclerName}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">
                      {m.weightKg.toLocaleString()} kg
                    </td>
                    <td className="py-2.5 px-4">
                      {roleMode === 'manage' ? (
                        <select
                          aria-label={`Form-6 status for ${m.manifestCode}`}
                          value={m.form6Status}
                          onChange={(e) =>
                            updateEwasteStatus(m.id, e.target.value as EwasteManifest['form6Status'])
                          }
                          className="px-2 py-1 bg-[#f6f8f5] border border-[#d9e2dc] rounded text-[#10201a]"
                        >
                          <option value="logged">Logged</option>
                          <option value="manifest_issued">Manifest Issued</option>
                          <option value="recycled_certified">Recycled Certified</option>
                        </select>
                      ) : (
                        <span className="capitalize text-[#1b4d3a] font-semibold">
                          {m.form6Status.replace('_', ' ')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
