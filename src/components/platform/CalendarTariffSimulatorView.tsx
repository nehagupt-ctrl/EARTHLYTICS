import { useMemo, useState } from 'react';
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
import { CalendarDays, IndianRupee, Leaf, Zap } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { BESCOM_TARIFF_CATALOG, computeBescomMonthlyBill } from '../../lib/bescomTariffs';
import type { BescomTariffCategory } from '../../types/earthlytics';

interface CalendarPreset {
  id: string;
  label: string;
  teachingDays: number;
  examDays: number;
  festDays: number;
  holidayDays: number;
  summary: string;
}

const CALENDAR_PRESETS: CalendarPreset[] = [
  {
    id: 'regular',
    label: 'Regular Teaching Month',
    teachingDays: 22,
    examDays: 0,
    festDays: 0,
    holidayDays: 8,
    summary: 'Standard weekday lecture timetable with weekends closed.',
  },
  {
    id: 'exam_peak',
    label: 'Summer Exam Peak',
    teachingDays: 8,
    examDays: 16,
    festDays: 0,
    holidayDays: 6,
    summary: 'High Bengaluru cooling load, full-hall occupancy & extended study hours.',
  },
  {
    id: 'fest_week',
    label: 'Fest & Placement Week',
    teachingDays: 14,
    examDays: 0,
    festDays: 8,
    holidayDays: 8,
    summary: 'Auditorium stage lighting, sound PA, and evening AC loads.',
  },
  {
    id: 'semester_break',
    label: 'Semester Break / Holiday',
    teachingDays: 4,
    examDays: 0,
    festDays: 0,
    holidayDays: 26,
    summary: 'Only admin wing, hostel base load, and server cooling active.',
  },
];

export function CalendarTariffSimulatorView() {
  const { logs, buildings, auditAssumptions, settings } = useEarthlytics();

  const [presetId, setPresetId] = useState<string>('exam_peak');
  const [teachingDays, setTeachingDays] = useState(8);
  const [examDays, setExamDays] = useState(16);
  const [festDays, setFestDays] = useState(0);
  const [holidayDays, setHolidayDays] = useState(6);

  const [acSetpointC, setAcSetpointC] = useState<22 | 24 | 26>(24);
  const [eveningSweepPct, setEveningSweepPct] = useState(65);
  const [tariffCategory, setTariffCategory] = useState<BescomTariffCategory>(
    auditAssumptions.tariffCategory || 'ht2b_institutional'
  );
  const [contractDemandKva, setContractDemandKva] = useState<number>(
    auditAssumptions.contractDemandKva || 250
  );

  const latestMonth = useMemo(
    () => [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12',
    [logs]
  );

  const baseMonthlyKwh = useMemo(() => {
    const coreIds = new Set(buildings.filter((b) => !b.isConcept).map((b) => b.id));
    const sum = logs
      .filter((l) => l.month === latestMonth && l.resource === 'electricity' && coreIds.has(l.buildingId))
      .reduce((s, l) => s + l.value, 0);
    if (sum > 0) return sum;
    return buildings
      .filter((b) => !b.isConcept)
      .reduce((s, b) => s + b.baselineElectricityKwh, 0);
  }, [buildings, latestMonth, logs]);

  const applyPreset = (p: CalendarPreset) => {
    setPresetId(p.id);
    setTeachingDays(p.teachingDays);
    setExamDays(p.examDays);
    setFestDays(p.festDays);
    setHolidayDays(p.holidayDays);
  };

  const sim = useMemo(() => {
    const baseDailyKwh = baseMonthlyKwh / 30;
    const totalDays = Math.max(1, teachingDays + examDays + festDays + holidayDays);

    // Day-type load multipliers relative to a regular teaching day
    const rawKwh =
      teachingDays * baseDailyKwh * 1.0 +
      examDays * baseDailyKwh * 1.28 +
      festDays * baseDailyKwh * 1.42 +
      holidayDays * baseDailyKwh * 0.34;

    // Normalize softly to a 30-day billing cycle
    const normalizedCalendarKwh = (rawKwh / totalDays) * 30;

    // Operational control multipliers
    // Every +2°C above 22°C trims ~8% cooling energy (~4.5% total building load)
    const acMultiplier = acSetpointC === 22 ? 1.07 : acSetpointC === 24 ? 1.0 : 0.94;
    // Evening sweep cuts after-hours phantom load (up to ~12% at 100%)
    const sweepMultiplier = 1 - (eveningSweepPct / 100) * 0.1;

    const simulatedKwh = Math.round(normalizedCalendarKwh * acMultiplier * sweepMultiplier);

    // ToD evening peak share rises during fest/exam weeks
    const simPeakSharePct = Math.min(
      38,
      Math.round(14 + (examDays / totalDays) * 8 + (festDays / totalDays) * 16)
    );

    const baselineBill = computeBescomMonthlyBill({
      monthlyKwh: baseMonthlyKwh,
      assumptions: {
        ...auditAssumptions,
        tariffCategory,
        contractDemandKva,
        peakSharePct: 16,
      },
    });

    const simulatedBill = computeBescomMonthlyBill({
      monthlyKwh: simulatedKwh,
      assumptions: {
        ...auditAssumptions,
        tariffCategory,
        contractDemandKva,
        peakSharePct: simPeakSharePct,
      },
    });

    const deltaInr = simulatedBill.totalBillInr - baselineBill.totalBillInr;
    const deltaPct =
      baselineBill.totalBillInr > 0
        ? Math.round((deltaInr / baselineBill.totalBillInr) * 100)
        : 0;
    const simCo2Tonnes = Number(
      ((simulatedKwh * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(2)
    );
    const baseCo2Tonnes = Number(
      ((baseMonthlyKwh * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(2)
    );

    // Annual mix comparison: 7 teaching, 2 exam, 1 fest, 2 holiday months
    const annualStandardKwh =
      baseMonthlyKwh * (7 * 1.0 + 2 * 1.2 + 1 * 1.3 + 2 * 0.45);
    const annualOptimizedKwh = annualStandardKwh * 0.94 * (1 - 0.085); // 26°C AC + 85% evening sweep
    const annualSavingInr = Math.round(
      (annualStandardKwh - annualOptimizedKwh) * simulatedBill.effectiveRateInrPerKwh
    );
    const annualCo2SavedTonnes = Number(
      (((annualStandardKwh - annualOptimizedKwh) * settings.gridEmissionFactorKgPerKwh) / 1000).toFixed(1)
    );

    return {
      totalDays,
      simulatedKwh,
      simPeakSharePct,
      baselineBill,
      simulatedBill,
      deltaInr,
      deltaPct,
      simCo2Tonnes,
      baseCo2Tonnes,
      annualSavingInr,
      annualCo2SavedTonnes,
      chartData: [
        {
          component: 'Energy Charge',
          Baseline: baselineBill.energyChargeInr,
          Simulated: simulatedBill.energyChargeInr,
        },
        {
          component: 'Demand Charge',
          Baseline: baselineBill.demandChargeInr,
          Simulated: simulatedBill.demandChargeInr,
        },
        {
          component: 'ToD & PF Adj.',
          Baseline: Math.max(0, baselineBill.todAdjustmentInr + baselineBill.powerFactorAdjustmentInr),
          Simulated: Math.max(0, simulatedBill.todAdjustmentInr + simulatedBill.powerFactorAdjustmentInr),
        },
        {
          component: 'FPPCA & Duty',
          Baseline: baselineBill.fppcaAndDutyInr,
          Simulated: simulatedBill.fppcaAndDutyInr,
        },
      ],
    };
  }, [
    acSetpointC,
    auditAssumptions,
    baseMonthlyKwh,
    contractDemandKva,
    eveningSweepPct,
    examDays,
    festDays,
    holidayDays,
    settings.gridEmissionFactorKgPerKwh,
    tariffCategory,
    teachingDays,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
          <CalendarDays className="w-3.5 h-3.5 text-[#1b4d3a]" />
          <span>Academic Calendar Billing Planner</span>
        </div>
        <h1 className="text-2xl font-bold text-[#10201a]">
          Exam-Week vs. Holiday Tariff Simulator
        </h1>
        <p className="text-sm text-[#52635b] mt-0.5">
          Preview how teaching days, summer exams, fest weeks, and semester breaks shift your BESCOM energy slabs, evening ToD charges, and carbon footprint.
        </p>
      </div>

      {/* Presets */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {CALENDAR_PRESETS.map((p) => {
          const active = presetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#10201a] text-white border-[#10201a]'
                  : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
              }`}
            >
              <div className={`text-xs font-bold ${active ? 'text-[#facc15]' : 'text-[#1b4d3a]'}`}>
                {p.label}
              </div>
              <p className={`text-[11px] mt-1 ${active ? 'text-[#d9e2dc]' : 'text-[#52635b]'}`}>
                {p.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* KPI Band */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <IndianRupee className="w-3.5 h-3.5 text-[#1b4d3a]" /> Simulated Monthly Bill
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{sim.simulatedBill.totalBillInr.toLocaleString()}
          </div>
          <div
            className={`text-xs font-mono-tabular mt-1 font-semibold ${
              sim.deltaInr > 0 ? 'text-[#a63d32]' : 'text-[#1b4d3a]'
            }`}
          >
            {sim.deltaInr >= 0 ? '+' : ''}₹{sim.deltaInr.toLocaleString()} ({sim.deltaPct >= 0 ? '+' : ''}
            {sim.deltaPct}%) vs baseline
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Zap className="w-3.5 h-3.5 text-[#d99b26]" /> Projected Load
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {sim.simulatedKwh.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWh</span>
          </div>
          <div className="text-xs text-[#52635b] font-mono-tabular mt-1">
            Eff. rate ₹{sim.simulatedBill.effectiveRateInrPerKwh.toFixed(2)} / kWh
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Leaf className="w-3.5 h-3.5 text-[#1b4d3a]" /> Monthly Carbon
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {sim.simCo2Tonnes} <span className="text-xs font-medium text-[#52635b]">tCO₂e</span>
          </div>
          <div className="text-xs text-[#52635b] font-mono-tabular mt-1">
            Baseline: {sim.baseCo2Tonnes} tCO₂e · Peak ToD {sim.simPeakSharePct}%
          </div>
        </div>

        <div className="bg-[#f1f7f3] border border-[#1b4d3a]/30 rounded-xl p-5">
          <div className="text-xs font-semibold text-[#1b4d3a]">
            Annual Policy Opportunity
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            ₹{(sim.annualSavingInr / 100_000).toFixed(2)} L
          </div>
          <div className="text-xs text-[#3b5146] font-mono-tabular mt-1">
            -{sim.annualCo2SavedTonnes} tCO₂e/yr (26°C + evening sweep)
          </div>
        </div>
      </div>

      {/* Controls & Chart */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#10201a]">30-Day Academic Mix</h2>
            <span className="text-xs font-mono-tabular text-[#52635b]">
              Total: {sim.totalDays} days
            </span>
          </div>

          {(
            [
              { label: 'Regular Teaching Days', val: teachingDays, set: setTeachingDays, color: 'accent-[#1b4d3a]' },
              { label: 'Exam Peak Days', val: examDays, set: setExamDays, color: 'accent-[#d99b26]' },
              { label: 'Fest / Placement Days', val: festDays, set: setFestDays, color: 'accent-[#a63d32]' },
              { label: 'Holiday / Break Days', val: holidayDays, set: setHolidayDays, color: 'accent-[#145b68]' },
            ] as const
          ).map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#3b5146] font-medium">{item.label}</span>
                <span className="font-mono-tabular font-bold text-[#10201a]">{item.val} d</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={item.val}
                onChange={(e) => {
                  setPresetId('custom');
                  item.set(Number(e.target.value));
                }}
                className={`w-full cursor-pointer ${item.color}`}
              />
            </div>
          ))}

          <div className="pt-3 border-t border-[#edf2ee] space-y-3">
            <div>
              <div className="text-xs font-semibold text-[#52635b] mb-1.5">AC Setpoint Policy</div>
              <div className="grid grid-cols-3 gap-1.5">
                {([22, 24, 26] as const).map((temp) => (
                  <button
                    key={temp}
                    type="button"
                    onClick={() => setAcSetpointC(temp)}
                    className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      acSetpointC === temp
                        ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                        : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc]'
                    }`}
                  >
                    {temp}°C
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="cts-sweep" className="font-semibold text-[#52635b]">
                  Evening Sweep Compliance
                </label>
                <span className="font-mono-tabular font-bold text-[#1b4d3a]">{eveningSweepPct}%</span>
              </div>
              <input
                id="cts-sweep"
                type="range"
                min={0}
                max={100}
                step={5}
                value={eveningSweepPct}
                onChange={(e) => setEveningSweepPct(Number(e.target.value))}
                className="w-full accent-[#1b4d3a] cursor-pointer"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cts-tariff" className="block text-xs font-semibold text-[#52635b] mb-1">
                  BESCOM Tariff
                </label>
                <select
                  id="cts-tariff"
                  value={tariffCategory}
                  onChange={(e) => setTariffCategory(e.target.value as BescomTariffCategory)}
                  className="w-full px-2.5 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                >
                  {(Object.keys(BESCOM_TARIFF_CATALOG) as BescomTariffCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {k === 'ht2b_institutional'
                        ? 'HT-2(b) Institutional'
                        : k === 'lt3a_commercial'
                          ? 'LT-3(a) Commercial'
                          : 'Custom Flat'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cts-kva" className="block text-xs font-semibold text-[#52635b] mb-1">
                  Contract Demand (kVA)
                </label>
                <input
                  id="cts-kva"
                  type="number"
                  min={50}
                  max={2000}
                  value={contractDemandKva}
                  onChange={(e) => setContractDemandKva(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#10201a]">
              Baseline vs. Simulated BESCOM Bill Breakdown (₹)
            </h2>
            <p className="text-xs text-[#52635b] mt-0.5">
              Compares your latest {latestMonth} baseline ({Math.round(baseMonthlyKwh).toLocaleString()} kWh) against the selected academic calendar mix.
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sim.chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="component" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown) => `₹${Number(val).toLocaleString()}`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Baseline" fill="#9db0a5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Simulated" fill="#1b4d3a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-[#52635b]">
            Uses KERC BESCOM tariff structures (base energy, kVA demand, ToD peak surcharge, PF adjustment, FPPCA &amp; 9% duty). Demand charges stay fixed even during semester breaks.
          </p>
        </section>
      </div>
    </div>
  );
}
