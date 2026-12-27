import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { CheckCircle2, Clock, Plus, TrendingUp, XCircle } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

const CAPEX_STORAGE_KEY = 'earthlytics_capex_planner_v1';

type FundingStatus = 'proposed' | 'funded' | 'deferred';

interface CapexProject {
  id: string;
  title: string;
  category: 'Solar' | 'Lighting' | 'HVAC' | 'Water' | 'Waste';
  capexInr: number;
  annualSavingInr: number;
  annualCo2Tonnes: number;
  status: FundingStatus;
}

const DEFAULT_PROJECTS: CapexProject[] = [
  {
    id: 'cap-led-retro',
    title: 'Smart LED & Motion Sensors (Academic + Library)',
    category: 'Lighting',
    capexInr: 420000,
    annualSavingInr: 185000,
    annualCo2Tonnes: 14.2,
    status: 'funded',
  },
  {
    id: 'cap-solar-60kw',
    title: '60 kWp Rooftop Solar Phase II Expansion',
    category: 'Solar',
    capexInr: 2650000,
    annualSavingInr: 680000,
    annualCo2Tonnes: 58.6,
    status: 'proposed',
  },
  {
    id: 'cap-rwh-pits',
    title: 'Rainwater Harvesting Recharge Pits & Metering',
    category: 'Water',
    capexInr: 310000,
    annualSavingInr: 112000,
    annualCo2Tonnes: 3.1,
    status: 'funded',
  },
  {
    id: 'cap-compost-auto',
    title: 'In-Vessel Organic Composting Unit (Cafeteria)',
    category: 'Waste',
    capexInr: 540000,
    annualSavingInr: 145000,
    annualCo2Tonnes: 11.4,
    status: 'proposed',
  },
  {
    id: 'cap-hvac-vfd',
    title: 'HVAC Smart Controls & VFD Retrofits',
    category: 'HVAC',
    capexInr: 780000,
    annualSavingInr: 230000,
    annualCo2Tonnes: 18.8,
    status: 'deferred',
  },
];

function loadProjects(): CapexProject[] {
  try {
    const raw = window.localStorage.getItem(CAPEX_STORAGE_KEY);
    if (!raw) return DEFAULT_PROJECTS;
    const parsed = JSON.parse(raw) as CapexProject[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PROJECTS;
  } catch {
    return DEFAULT_PROJECTS;
  }
}

export function CapexPlannerView() {
  const { roleMode, showToast } = useEarthlytics();
  const isAdmin = roleMode === 'manage';

  const [projects, setProjects] = useState<CapexProject[]>(loadProjects);
  const [horizonYears, setHorizonYears] = useState(5);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CapexProject['category']>('Solar');
  const [capexInr, setCapexInr] = useState(500000);
  const [annualSavingInr, setAnnualSavingInr] = useState(160000);
  const [annualCo2Tonnes, setAnnualCo2Tonnes] = useState(12);

  useEffect(() => {
    try {
      window.localStorage.setItem(CAPEX_STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore quota errors
    }
  }, [projects]);

  const summary = useMemo(() => {
    const funded = projects.filter((p) => p.status === 'funded');
    const totalCapex = funded.reduce((s, p) => s + p.capexInr, 0);
    const totalAnnualSaving = funded.reduce((s, p) => s + p.annualSavingInr, 0);
    const totalAnnualCo2 = funded.reduce((s, p) => s + p.annualCo2Tonnes, 0);
    const blendedPayback = totalAnnualSaving > 0 ? Number((totalCapex / totalAnnualSaving).toFixed(1)) : 0;
    const netHorizonReturn = totalAnnualSaving * horizonYears - totalCapex;

    const chartData = Array.from({ length: horizonYears }, (_, idx) => {
      const year = idx + 1;
      const cumulativeSaving = Math.round((totalAnnualSaving * year) / 100000);
      const capexLakhs = Number((totalCapex / 100000).toFixed(1));
      return {
        year: `Year ${year}`,
        CumulativeSavingsL: cumulativeSaving,
        CapExInvestedL: capexLakhs,
      };
    });

    return {
      fundedCount: funded.length,
      totalCapex,
      totalAnnualSaving,
      totalAnnualCo2: Number(totalAnnualCo2.toFixed(1)),
      blendedPayback,
      netHorizonReturn,
      chartData,
    };
  }, [horizonYears, projects]);

  const handleStatusChange = (id: string, status: FundingStatus) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    showToast(`Marked project as ${status}`);
  };

  const handleAddProject = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const next: CapexProject = {
      id: `cap-${Date.now()}`,
      title: title.trim(),
      category,
      capexInr: Math.max(10000, Number(capexInr) || 0),
      annualSavingInr: Math.max(1000, Number(annualSavingInr) || 0),
      annualCo2Tonnes: Math.max(0.1, Number(annualCo2Tonnes) || 0),
      status: 'proposed',
    };
    setProjects((prev) => [next, ...prev]);
    setTitle('');
    showToast(`Added "${next.title}" for funding review`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#52635b]">Capital Planning &amp; Management Sign-Off</p>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">3–5 Year CapEx &amp; Payback Planner</h1>
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-[#edf2ee] border border-[#d9e2dc]">
          {[3, 4, 5].map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setHorizonYears(y)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                horizonYears === y ? 'bg-[#1b4d3a] text-[#facc15]' : 'text-[#52635b]'
              }`}
            >
              {y}-Year View
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Funded CapEx ({summary.fundedCount} projects)</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">
            ₹{(summary.totalCapex / 100000).toFixed(2)} L
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Approved capital commitment</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Blended Payback</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
            {summary.blendedPayback} <span className="text-sm font-medium text-[#52635b]">yrs</span>
          </div>
          <div className="text-[11px] text-[#15803d] mt-0.5 font-mono-tabular">
            ₹{(summary.totalAnnualSaving / 100000).toFixed(2)} L / yr saved
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">{horizonYears}-Year Net Benefit</div>
          <div className={`font-mono-tabular text-2xl font-bold mt-1 ${summary.netHorizonReturn >= 0 ? 'text-[#15803d]' : 'text-[#b45309]'}`}>
            {summary.netHorizonReturn >= 0 ? '+' : ''}₹{(summary.netHorizonReturn / 100000).toFixed(2)} L
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Savings minus upfront CapEx</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Annual CO₂ Reduction</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#0369a1] mt-1">
            {summary.totalAnnualCo2} <span className="text-xs font-medium text-[#52635b]">tCO₂e/yr</span>
          </div>
          <div className="text-[11px] text-[#52635b] mt-0.5 font-mono-tabular">
            {(summary.totalAnnualCo2 * horizonYears).toFixed(1)} t over {horizonYears} years
          </div>
        </div>
      </div>

      {/* Payback Chart */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <h2 className="text-sm font-bold text-[#10201a] mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#1b4d3a]" />
          Cumulative Savings vs. Funded CapEx (₹ Lakhs)
        </h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#52635b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="CapExInvestedL" name="Funded CapEx (₹L)" fill="#9db0a5" radius={[4, 4, 0, 0]} />
              <Bar dataKey="CumulativeSavingsL" name="Cumulative Savings (₹L)" fill="#1b4d3a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Admin Add Proposal Form */}
      {isAdmin && (
        <form onSubmit={handleAddProject} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
            <Plus className="w-4 h-4 text-[#1b4d3a]" />
            Propose Capital Project
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Project title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CapexProject['category'])}
              className="px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            >
              <option value="Solar">Solar</option>
              <option value="Lighting">Lighting</option>
              <option value="HVAC">HVAC</option>
              <option value="Water">Water</option>
              <option value="Waste">Waste</option>
            </select>
            <input
              type="number"
              value={capexInr}
              onChange={(e) => setCapexInr(Number(e.target.value))}
              placeholder="CapEx (INR)"
              aria-label="Upfront CapEx in INR"
              className="px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
            />
            <input
              type="number"
              value={annualSavingInr}
              onChange={(e) => setAnnualSavingInr(Number(e.target.value))}
              placeholder="Annual Saving (INR)"
              aria-label="Annual saving in INR"
              className="px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2 text-[#52635b] font-semibold">
              Annual CO₂ cut (t)
              <input
                type="number"
                step="0.5"
                value={annualCo2Tonnes}
                onChange={(e) => setAnnualCo2Tonnes(Number(e.target.value))}
                className="w-24 px-3 py-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
            >
              Add to Review Board
            </button>
          </div>
        </form>
      )}

      {/* Funding Decision Table */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">CapEx</th>
                <th className="py-3 px-4 text-right">Annual Saving</th>
                <th className="py-3 px-4 text-right">Payback</th>
                <th className="py-3 px-4 text-right">CO₂ Cut</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Decision</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {projects.map((p) => {
                const payback = p.annualSavingInr > 0 ? (p.capexInr / p.annualSavingInr).toFixed(1) : '—';
                return (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-semibold text-[#10201a]">{p.title}</td>
                    <td className="py-3 px-4 text-[#52635b]">{p.category}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">₹{(p.capexInr / 100000).toFixed(2)} L</td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-[#15803d]">₹{(p.annualSavingInr / 100000).toFixed(2)} L/yr</td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold">{payback} yrs</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{p.annualCo2Tonnes} t/yr</td>
                    <td className="py-3 px-4 capitalize font-semibold">
                      <span
                        className={
                          p.status === 'funded'
                            ? 'text-[#15803d]'
                            : p.status === 'deferred'
                              ? 'text-[#52635b]'
                              : 'text-[#b45309]'
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStatusChange(p.id, 'funded')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#eef6f1] text-[#15803d] font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Fund
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(p.id, 'proposed')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#fefce8] text-[#b45309] font-semibold cursor-pointer"
                          >
                            <Clock className="w-3 h-3" /> Hold
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(p.id, 'deferred')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#f1f5f9] text-[#52635b] font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" /> Defer
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
