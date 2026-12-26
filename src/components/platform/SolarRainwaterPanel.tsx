import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Droplets, Sun, ExternalLink } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeSolarAndRainwater } from '../../lib/campusUpgrades';
import { GOV_REFERENCE_MAP } from '../../data/govReferences';

export function SolarRainwaterPanel() {
  const { buildings, auditAssumptions } = useEarthlytics();
  const activeBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);

  const [selectedId, setSelectedId] = useState<string>('all');
  const [usableSolarSharePct, setUsableSolarSharePct] = useState(55);
  const [annualRainfallMm, setAnnualRainfallMm] = useState(970); // Bengaluru avg
  const [runoffCoefficient, setRunoffCoefficient] = useState(0.85);

  const selectedRoofAreaSqm = useMemo(() => {
    if (selectedId === 'all') {
      return Math.round(
        activeBuildings.reduce((sum, b) => sum + b.floorAreaSqm / Math.max(1, b.floors), 0)
      );
    }
    const b = activeBuildings.find((x) => x.id === selectedId);
    if (!b) return 1000;
    return Math.round(b.floorAreaSqm / Math.max(1, b.floors));
  }, [activeBuildings, selectedId]);

  const result = useMemo(
    () =>
      computeSolarAndRainwater({
        buildingRoofAreaSqm: selectedRoofAreaSqm,
        usableSolarSharePct,
        annualRainfallMm,
        runoffCoefficient,
        electricityTariffInr: auditAssumptions.electricityTariffInr,
        waterTariffInr: auditAssumptions.waterTariffInr,
        gridEmissionFactorKgPerKwh: auditAssumptions.gridEmissionFactorKgPerKwh,
      }),
    [
      selectedRoofAreaSqm,
      usableSolarSharePct,
      annualRainfallMm,
      runoffCoefficient,
      auditAssumptions.electricityTariffInr,
      auditAssumptions.waterTariffInr,
      auditAssumptions.gridEmissionFactorKgPerKwh,
    ]
  );

  const buildingChartData = useMemo(
    () =>
      activeBuildings.map((b) => {
        const roof = b.floorAreaSqm / Math.max(1, b.floors);
        const calc = computeSolarAndRainwater({
          buildingRoofAreaSqm: roof,
          usableSolarSharePct,
          annualRainfallMm,
          runoffCoefficient,
          electricityTariffInr: auditAssumptions.electricityTariffInr,
          waterTariffInr: auditAssumptions.waterTariffInr,
          gridEmissionFactorKgPerKwh: auditAssumptions.gridEmissionFactorKgPerKwh,
        });
        return {
          code: b.code,
          solarKwp: calc.solarCapacityKwp,
          rainKl: calc.annualRainwaterKl,
        };
      }),
    [
      activeBuildings,
      usableSolarSharePct,
      annualRainfallMm,
      runoffCoefficient,
      auditAssumptions.electricityTariffInr,
      auditAssumptions.waterTariffInr,
      auditAssumptions.gridEmissionFactorKgPerKwh,
    ]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Rooftop Solar &amp; Rainwater Calculator</h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Estimate kWp solar PV capacity, rainwater sump sizing, payback period, and yearly CO₂ savings across ABBS campus blocks.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <a
            href={GOV_REFERENCE_MAP.cea.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#1b4d3a] underline"
          >
            CEA v21.0 ({auditAssumptions.gridEmissionFactorKgPerKwh} kg/kWh) <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={GOV_REFERENCE_MAP.cpheeo.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#145b68] underline"
          >
            CPHEEO / MoHUA <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Controls */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 grid md:grid-cols-4 gap-4 text-xs">
        <div>
          <label htmlFor="sr-building" className="block font-semibold text-[#52635b] mb-1">
            Campus Scope
          </label>
          <select
            id="sr-building"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
          >
            <option value="all">All 10 Campus Blocks</option>
            {activeBuildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.shortName}
              </option>
            ))}
          </select>
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            Est. roof footprint: {selectedRoofAreaSqm.toLocaleString()} m²
          </div>
        </div>

        <div>
          <div className="flex justify-between font-semibold text-[#52635b] mb-1">
            <label htmlFor="sr-share">Usable Solar Roof</label>
            <span className="font-mono-tabular text-[#10201a]">{usableSolarSharePct}%</span>
          </div>
          <input
            id="sr-share"
            type="range"
            min={20}
            max={85}
            step={5}
            value={usableSolarSharePct}
            onChange={(e) => setUsableSolarSharePct(Number(e.target.value))}
            className="w-full accent-[#d99b26]"
          />
          <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
            {result.usableSolarAreaSqm.toLocaleString()} m² unshaded area
          </div>
        </div>

        <div>
          <div className="flex justify-between font-semibold text-[#52635b] mb-1">
            <label htmlFor="sr-rain">Annual Rainfall (mm)</label>
            <span className="font-mono-tabular text-[#10201a]">{annualRainfallMm} mm</span>
          </div>
          <input
            id="sr-rain"
            type="range"
            min={500}
            max={1400}
            step={10}
            value={annualRainfallMm}
            onChange={(e) => setAnnualRainfallMm(Number(e.target.value))}
            className="w-full accent-[#145b68]"
          />
          <div className="text-[11px] text-[#52635b] mt-1">Bengaluru long-term avg ≈ 970 mm/yr</div>
        </div>

        <div>
          <div className="flex justify-between font-semibold text-[#52635b] mb-1">
            <label htmlFor="sr-runoff">Roof Runoff Factor</label>
            <span className="font-mono-tabular text-[#10201a]">{runoffCoefficient.toFixed(2)}</span>
          </div>
          <input
            id="sr-runoff"
            type="range"
            min={0.6}
            max={0.95}
            step={0.05}
            value={runoffCoefficient}
            onChange={(e) => setRunoffCoefficient(Number(e.target.value))}
            className="w-full accent-[#1b4d3a]"
          />
          <div className="text-[11px] text-[#52635b] mt-1">RCC slab ≈ 0.85 · Metal sheet ≈ 0.90</div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Sun className="w-3.5 h-3.5 text-[#d99b26]" /> Solar PV Capacity
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {result.solarCapacityKwp.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kWp</span>
          </div>
          <div className="text-[11px] font-mono-tabular text-[#52635b] mt-1">
            ~{result.annualSolarGenerationKwh.toLocaleString()} kWh/yr
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Solar Payback &amp; Capex</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {result.simplePaybackYears} <span className="text-xs font-medium text-[#52635b]">yrs</span>
          </div>
          <div className="text-[11px] font-mono-tabular text-[#52635b] mt-1">
            Est. ₹{(result.estimatedSolarCapexInr / 100000).toFixed(1)}L · ₹{result.annualSolarSavingInr.toLocaleString()}/yr saved
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="flex items-center gap-1.5 text-xs text-[#52635b]">
            <Droplets className="w-3.5 h-3.5 text-[#145b68]" /> Rainwater Harvest
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            {result.annualRainwaterKl.toLocaleString()} <span className="text-xs font-medium text-[#52635b]">kL/yr</span>
          </div>
          <div className="text-[11px] font-mono-tabular text-[#145b68] mt-1">
            Tank size: {(result.recommendedTankLiters / 1000).toLocaleString()} kL ({result.recommendedTankLiters.toLocaleString()} L)
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Combined Impact</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            ₹{Math.round(result.combinedAnnualSavingInr / 1000).toLocaleString()}k <span className="text-xs font-medium text-[#52635b]">/yr</span>
          </div>
          <div className="text-[11px] font-mono-tabular text-[#52635b] mt-1">
            {(result.annualSolarCo2AvoidedKg / 1000).toFixed(1)} tonnes CO₂e avoided/yr
          </div>
        </div>
      </section>

      {/* Building Comparison Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-4">Solar Potential by Building (kWp)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buildingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown) => [`${val} kWp`, 'Solar PV']} />
                <Bar dataKey="solarKwp" name="kWp" fill="#d99b26" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-4">Annual Rainwater Harvest by Building (kL/yr)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buildingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip formatter={(val: unknown) => [`${val} kL/yr`, 'Rainwater']} />
                <Bar dataKey="rainKl" name="kL/yr" fill="#145b68" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <p className="text-xs text-[#52635b]">
        Assumptions (Indicative Bengaluru benchmarks): Roof area estimated as total floor area ÷ floors; ~10 m²/kWp mono-PERC; 1,520 kWh/kWp/yr solar yield; ₹52,000/kWp capex; 80% rainwater filtration efficiency. Confirm structural load and shading on site before procurement.
      </p>
    </div>
  );
}
