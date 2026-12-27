import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Droplets,
  GitBranch,
  Wrench,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { buildFaultTreeForBuilding, type FaultTreeNode } from '../../lib/advancedAnalytics';

function StatusBadge({ status }: { status: 'healthy' | 'warning' | 'critical' | 'ok' }) {
  const normalized = status === 'ok' ? 'healthy' : status;
  const styles =
    normalized === 'critical'
      ? 'bg-[#fee2e2] text-[#a63d32] border-[#fca5a5]'
      : normalized === 'warning'
        ? 'bg-[#fef9e7] text-[#9c6b12] border-[#e6ad3a]/70'
        : 'bg-[#eef6f1] text-[#1b4d3a] border-[#b9d7c5]';
  return (
    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${styles}`}>
      {normalized}
    </span>
  );
}

export function FaultTreeView() {
  const { buildings, logs, setActiveModule } = useEarthlytics();
  const realBuildings = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const [buildingId, setBuildingId] = useState<string>(realBuildings[0]?.id ?? 'cpl');
  const [resource, setResource] = useState<'electricity' | 'water'>('electricity');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const building = realBuildings.find((b) => b.id === buildingId) ?? realBuildings[0];
  const diagnosis = useMemo(() => {
    if (!building) return null;
    return buildFaultTreeForBuilding(building, logs, resource);
  }, [building, logs, resource]);

  if (!building || !diagnosis) return null;

  const tiers: Array<{ tier: 0 | 1 | 2; title: string }> = [
    { tier: 0, title: resource === 'electricity' ? 'Tier 0 · Main Incomer' : 'Tier 0 · Bulk Source' },
    { tier: 1, title: resource === 'electricity' ? 'Tier 1 · Distribution Feeders' : 'Tier 1 · Risers & Lines' },
    { tier: 2, title: 'Tier 2 · Suspected Fault Leaves' },
  ];

  const activeNode: FaultTreeNode =
    diagnosis.nodes.find((n) => n.id === selectedNodeId) ?? diagnosis.nodes[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
            Digital Utility Twin Diagnostics
          </div>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">
            Fault-Tree Root-Cause Analysis
          </h1>
          <p className="text-xs text-[#52635b] mt-1 max-w-2xl">
            Trace consumption spikes down the transformer/sump dependency graph to isolate overnight baseload waste, silent meter drift, or concealed pipe leaks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={buildingId}
            onChange={(e) => {
              setBuildingId(e.target.value);
              setSelectedNodeId(null);
            }}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg text-[#10201a]"
          >
            {realBuildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.shortName}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setResource('electricity');
              setSelectedNodeId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              resource === 'electricity'
                ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                : 'bg-white text-[#10201a] border-[#d9e2dc]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" /> Electricity
          </button>
          <button
            type="button"
            onClick={() => {
              setResource('water');
              setSelectedNodeId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              resource === 'water'
                ? 'bg-[#145b68] text-white border-[#145b68]'
                : 'bg-white text-[#10201a] border-[#d9e2dc]'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" /> Water
          </button>
        </div>
      </div>

      {/* Automated Checks Strip */}
      <div className="grid md:grid-cols-3 gap-4">
        {diagnosis.checks.map((chk) => (
          <div key={chk.id} className="bg-white border border-[#d9e2dc] rounded-xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {chk.severity === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#1b4d3a] shrink-0" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${chk.severity === 'critical' ? 'text-[#a63d32]' : 'text-[#b47a10]'}`}
                  />
                )}
                <h2 className="text-xs font-bold text-[#10201a]">{chk.title}</h2>
              </div>
              <StatusBadge status={chk.severity} />
            </div>
            <div className="font-mono-tabular text-lg font-bold text-[#10201a]">{chk.metric}</div>
            <p className="text-[11px] text-[#52635b] leading-relaxed">{chk.detail}</p>
          </div>
        ))}
      </div>

      {/* Interactive Fault Tree Graph + Inspector */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <GitBranch className="w-4 h-4 text-[#1b4d3a]" />
              {building.code} {resource === 'electricity' ? 'Electrical' : 'Hydraulic'} Dependency Tree
            </div>
            <span className="font-mono-tabular text-xs text-[#52635b]">
              Deviation: {diagnosis.deviationPct >= 0 ? '+' : ''}{diagnosis.deviationPct}% vs baseline
            </span>
          </div>

          <div className="space-y-4">
            {tiers.map((t) => {
              const tierNodes = diagnosis.nodes.filter((n) => n.tier === t.tier);
              return (
                <div key={t.tier} className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#52635b]">
                    {t.title}
                  </div>
                  <div className={`grid gap-3 ${tierNodes.length === 1 ? 'grid-cols-1' : tierNodes.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                    {tierNodes.map((node) => {
                      const selected = node.id === activeNode.id;
                      const borderCol =
                        node.status === 'critical'
                          ? 'border-[#a63d32]'
                          : node.status === 'warning'
                            ? 'border-[#e6ad3a]'
                            : 'border-[#d9e2dc]';
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className={`text-left p-3.5 rounded-xl border-2 transition cursor-pointer ${
                            selected ? 'bg-[#eef6f1] border-[#1b4d3a] shadow-sm' : `bg-[#f6f8f5] ${borderCol} hover:border-[#1b4d3a]`
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-[#10201a] leading-snug">{node.label}</span>
                            <StatusBadge status={node.status} />
                          </div>
                          <div className="text-[11px] text-[#52635b] mt-0.5">{node.subsystem}</div>
                          <div className="mt-2 flex items-baseline justify-between font-mono-tabular">
                            <span className="text-sm font-bold text-[#10201a]">
                              {node.estimatedValue.toLocaleString()} {node.unit}
                            </span>
                            <span className="text-[11px] text-[#52635b]">{node.estimatedSharePct}% share</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#e2e8f0] overflow-hidden">
                            <div
                              className={`h-full ${
                                node.status === 'critical'
                                  ? 'bg-[#a63d32]'
                                  : node.status === 'warning'
                                    ? 'bg-[#d99b26]'
                                    : 'bg-[#1b4d3a]'
                              }`}
                              style={{ width: `${Math.min(100, node.estimatedSharePct)}%` }}
                            />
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

        {/* Selected Node Diagnostic Inspector */}
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1b4d3a]">
              <Activity className="w-4 h-4" /> Node Inspector
            </div>
            <div>
              <h3 className="text-base font-bold text-[#10201a]">{activeNode.label}</h3>
              <p className="text-xs text-[#52635b]">{activeNode.subsystem}</p>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc]">
              <div>
                <div className="text-[10px] uppercase font-bold text-[#52635b]">Est. Load</div>
                <div className="font-mono-tabular text-lg font-bold text-[#10201a]">
                  {activeNode.estimatedValue.toLocaleString()} {activeNode.unit}
                </div>
              </div>
              <StatusBadge status={activeNode.status} />
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#10201a]">Diagnostic Rule</div>
              <p className="text-xs text-[#52635b] leading-relaxed">{activeNode.diagnosticRule}</p>
            </div>
            <div className="space-y-1.5 p-3 rounded-lg bg-[#eef6f1] border border-[#b9d7c5]">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1b4d3a]">
                <Wrench className="w-3.5 h-3.5" /> Recommended Field Action
              </div>
              <p className="text-xs text-[#10201a] leading-relaxed">{activeNode.recommendedCheck}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveModule('tasks')}
            className="w-full py-2.5 px-4 text-xs font-bold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
          >
            Log Work Order in Conservation Tasks
          </button>
        </div>
      </div>
    </div>
  );
}
