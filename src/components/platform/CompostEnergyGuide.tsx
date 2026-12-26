import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { ExternalLink } from 'lucide-react';
import { computeCompostEnergyImpact } from '../../lib/auditWorkflow';
import { GOV_REFERENCE_MAP } from '../../data/govReferences';
import type { AuditAssumptions } from '../../types/earthlytics';

interface CompostEnergyGuideProps {
  monthlyCampusWasteKg: number;
  assumptions: AuditAssumptions;
  onUpdateAssumptions?: (patch: Partial<AuditAssumptions>) => void;
  compact?: boolean;
}

const MECHANISMS = [
  {
    step: '01',
    title: 'Less garbage truck fuel',
    body: 'When wet food scraps stay on campus instead of going to a distant landfill, diesel garbage trucks make fewer heavy trips.',
  },
  {
    step: '02',
    title: 'Replaces factory chemical fertilizer',
    body: 'Factories use large amounts of natural gas and electricity to make synthetic fertilizer. Campus compost feeds lawns and gardens naturally.',
  },
  {
    step: '03',
    title: 'Water pumps run less often',
    body: 'Compost-rich soil holds rainwater like a sponge, so borewell and garden sprinkler pumps run fewer hours and consume fewer kWh.',
  },
  {
    step: '04',
    title: 'Cleaner recycling & cooler shade',
    body: 'Keeping wet food separate keeps dry paper and plastic clean (less sorting energy). Healthy compost-fed trees also shade buildings and cut AC demand.',
  },
];

export function CompostEnergyGuide({
  monthlyCampusWasteKg,
  assumptions,
  onUpdateAssumptions,
  compact = false,
}: CompostEnergyGuideProps) {
  const impact = useMemo(
    () => computeCompostEnergyImpact(monthlyCampusWasteKg, assumptions),
    [monthlyCampusWasteKg, assumptions]
  );

  const chartData = useMemo(
    () => [
      { name: 'Fertilizer avoided', kwh: Math.round(impact.fertilizerEnergySavedKwh), color: '#1b4d3a' },
      { name: 'Pump electricity', kwh: Math.round(impact.irrigationEnergySavedKwh), color: '#145b68' },
      { name: 'Biogas option', kwh: Math.round(impact.biogasEnergyKwh), color: '#d99b26' },
      { name: 'Truck fuel saved', kwh: Math.round(impact.haulageEnergySavedKwh), color: '#52635b' },
    ],
    [impact]
  );

  return (
    <section
      aria-labelledby="compost-energy-heading"
      className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#edf2ee] pb-4">
        <div className="max-w-2xl space-y-1.5">
          <p className="text-xs font-medium text-[#1b4d3a]">
            Plain-Language Energy Guide · Demo Evidence (Illustrative)
          </p>
          <h2 id="compost-energy-heading" className="text-lg font-bold text-[#10201a] text-balance">
            How Bio-Compost &amp; Vermi-Compost Help Conserve Energy
          </h2>
          <p className="text-sm text-[#52635b] leading-relaxed">
            Composting waste into soil looks like a gardening project, yet it quietly cuts diesel fuel,
            factory power, and pump electricity across a college campus.
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <div className="text-xs text-[#52635b]">Estimated Annual Energy Saved</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-0.5">
            {Math.round(impact.annualEnergyEquivalentKwh).toLocaleString()}{' '}
            <span className="text-xs font-medium text-[#52635b]">kWh-eq/yr</span>
          </div>
          <div className="font-mono-tabular text-xs text-[#52635b] mt-0.5">
            Est. ₹{impact.estimatedAnnualSavingInr.toLocaleString()}/yr ·{' '}
            {impact.estimatedCo2AvoidedKgPerYear.toLocaleString()} kg CO₂e avoided
          </div>
        </div>
      </div>

      {/* Simple two-column definitions */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="pb-4 md:pb-0 md:pr-6 border-b md:border-b-0 md:border-r border-[#edf2ee]">
          <h3 className="text-sm font-bold text-[#10201a]">What is Bio-Composting?</h3>
          <p className="text-sm text-[#52635b] mt-1.5 leading-relaxed">
            Natural microbes, air, and moisture turn wet canteen scraps, tea leaves, and dry garden leaves
            into dark soil inside an aerobic drum or pit. Because air flows freely, it avoids methane gas
            buildup.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#10201a]">What is Vermi-Composting?</h3>
          <p className="text-sm text-[#52635b] mt-1.5 leading-relaxed">
            Earthworms eat soft fruit peels, vegetable trimmings, and shredded paper, turning them into
            fine, nutrient-rich plant food called vermicompost in just 6–8 weeks with zero electricity.
          </p>
        </div>
      </div>

      {/* Four simple ways composting saves energy */}
      <div className="grid sm:grid-cols-2 gap-x-8 gap-y-5 pt-2 border-t border-[#edf2ee]">
        {MECHANISMS.map((m) => (
          <div key={m.step} className="space-y-1">
            <div className="text-xs font-mono-tabular font-semibold text-[#1b4d3a]">{m.step}.</div>
            <h3 className="text-sm font-bold text-[#10201a]">{m.title}</h3>
            <p className="text-xs text-[#52635b] leading-relaxed">{m.body}</p>
          </div>
        ))}
      </div>

      {/* Simple visual flow diagram */}
      <div className="pt-4 border-t border-[#edf2ee]">
        <div className="text-xs font-semibold text-[#52635b] mb-3">Campus Waste-to-Energy-Savings Loop</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            <div className="font-semibold text-[#10201a]">1. Sort Wet Scraps</div>
            <div className="text-[#52635b] mt-1 font-mono-tabular">
              {Math.round(impact.divertedWetWasteKg).toLocaleString()} kg / month
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            <div className="font-semibold text-[#10201a]">2. Bio &amp; Vermi Beds</div>
            <div className="text-[#52635b] mt-1 font-mono-tabular">
              ~{Math.round(impact.compostYieldKg).toLocaleString()} kg compost / mo
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
            <div className="font-semibold text-[#10201a]">3. Feed Campus Lawns</div>
            <div className="text-[#52635b] mt-1">Less fertilizer &amp; pumping</div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#eef6f1] border border-[#b9d7c5]">
            <div className="font-semibold text-[#10201a]">4. Energy Conserved</div>
            <div className="text-[#1b4d3a] font-bold mt-1 font-mono-tabular">
              {Math.round(impact.totalEnergyEquivalentKwh).toLocaleString()} kWh-eq / mo
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Calculator + Chart */}
      {!compact && (
        <div className="grid lg:grid-cols-5 gap-6 pt-4 border-t border-[#edf2ee] items-center">
          <div className="lg:col-span-2 space-y-4">
            <div className="text-xs font-semibold text-[#10201a]">
              Try Adjusting Composting Assumptions
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="compost-diversion-slider" className="text-[#52635b] font-medium">
                  Wet waste composted
                </label>
                <span className="font-mono-tabular font-semibold text-[#10201a]">
                  {assumptions.compostDiversionTargetPct}%
                </span>
              </div>
              <input
                id="compost-diversion-slider"
                type="range"
                min={10}
                max={95}
                step={5}
                value={assumptions.compostDiversionTargetPct}
                disabled={!onUpdateAssumptions}
                onChange={(e) =>
                  onUpdateAssumptions?.({ compostDiversionTargetPct: Number(e.target.value) })
                }
                className="w-full accent-[#1b4d3a]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="biogas-share-slider" className="text-[#52635b] font-medium">
                  Share sent to biogas digester
                </label>
                <span className="font-mono-tabular font-semibold text-[#10201a]">
                  {assumptions.biogasSharePct}%
                </span>
              </div>
              <input
                id="biogas-share-slider"
                type="range"
                min={0}
                max={50}
                step={5}
                value={assumptions.biogasSharePct}
                disabled={!onUpdateAssumptions}
                onChange={(e) => onUpdateAssumptions?.({ biogasSharePct: Number(e.target.value) })}
                className="w-full accent-[#d99b26]"
              />
            </div>

            <p className="text-[11px] text-[#52635b] leading-relaxed">
              Based on {monthlyCampusWasteKg.toLocaleString()} kg/mo recorded campus waste (assuming{' '}
              {assumptions.wetWasteSharePct}% wet organic share; national urban benchmark 50–60% per{' '}
              <a
                href={GOV_REFERENCE_MAP.sbm.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-[#1b4d3a] hover:text-[#143b2c]"
              >
                SBM-Urban
              </a>
              ). Factors:{' '}
              <span className="font-mono-tabular">{assumptions.fertilizerEnergySavedKwhPerKg}</span> kWh/kg
              fertilizer avoided (synthetic urea LCA: 9–14 kWh-eq/kg),{' '}
              <span className="font-mono-tabular">{assumptions.irrigationPumpEnergyKwhPerKg}</span> kWh/kg
              pump power saved,{' '}
              <span className="font-mono-tabular">{assumptions.landfillHaulEnergyKwhPerKg}</span> kWh/kg
              diesel haulage saved.
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-medium pt-1">
              {[GOV_REFERENCE_MAP.sbm, GOV_REFERENCE_MAP.cpcb, GOV_REFERENCE_MAP.cea].map((src) => (
                <a
                  key={src.id}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1b4d3a] hover:underline whitespace-nowrap"
                >
                  {src.shortName} <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 6, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#52635b' }} unit=" kWh" />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={142}
                  tick={{ fontSize: 11, fill: '#10201a' }}
                />
                <Tooltip
                  formatter={(value: unknown) => [
                    `${Number(value).toLocaleString()} kWh-eq / month`,
                    'Energy saved',
                  ]}
                />
                <Bar dataKey="kwh" radius={[0, 4, 4, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}
