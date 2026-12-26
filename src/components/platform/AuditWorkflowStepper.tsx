import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Gauge,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type { PlatformModule } from '../../types/earthlytics';

interface AuditWorkflowStepperProps {
  currentStep: 1 | 2 | 3 | 4 | 5;
  compact?: boolean;
}

export function AuditWorkflowStepper({ currentStep, compact = false }: AuditWorkflowStepperProps) {
  const {
    logs,
    anomalies,
    tasks,
    interventions,
    setActiveModule,
  } = useEarthlytics();

  const openAlerts = anomalies.filter((a) => a.status !== 'resolved').length;
  const activeTasks = tasks.filter((t) => t.status !== 'completed').length;
  const verifiedInterventions = interventions.filter((i) => i.verificationStatus === 'verified').length;

  const steps: Array<{
    step: 1 | 2 | 3 | 4 | 5;
    label: string;
    shortLabel: string;
    metric: string;
    target: PlatformModule;
    icon: typeof Zap;
  }> = [
    {
      step: 1,
      label: 'Resource Audit',
      shortLabel: 'Audit Entry',
      metric: `${logs.length} logs`,
      target: 'electricity',
      icon: Zap,
    },
    {
      step: 2,
      label: 'Normalization',
      shortLabel: 'Normalize',
      metric: 'per m² / occ',
      target: 'normalization',
      icon: Gauge,
    },
    {
      step: 3,
      label: 'Anomaly Detection',
      shortLabel: 'Anomalies',
      metric: `${openAlerts} open`,
      target: 'anomalies',
      icon: AlertTriangle,
    },
    {
      step: 4,
      label: 'Conservation Tasks',
      shortLabel: 'Tasks',
      metric: `${activeTasks} active`,
      target: 'tasks',
      icon: CheckSquare,
    },
    {
      step: 5,
      label: 'Before & After Impact',
      shortLabel: 'Impact',
      metric: `${verifiedInterventions}/${interventions.length} verified`,
      target: 'interventions',
      icon: TrendingUp,
    },
  ];

  return (
    <div className={`bg-white border border-[#d9e2dc] rounded-xl ${compact ? 'p-3' : 'p-4'} space-y-2.5`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-[#10201a] tracking-wide uppercase">
          HLT-EI-15 End-to-End Sustainability Workflow
        </span>
        <span className="text-[#52635b]">
          Click any stage to trace live data from meter entry to verified impact
        </span>
      </div>
      <div className="flex items-stretch gap-1.5 overflow-x-auto pb-0.5">
        {steps.map((s, idx) => {
          const Icon = s.icon;
          const isCurrent = s.step === currentStep;
          const isDone = s.step < currentStep;
          return (
            <div key={s.step} className="flex items-center gap-1.5 flex-1 min-w-[140px]">
              <button
                type="button"
                onClick={() => setActiveModule(s.target)}
                className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#1b4d3a] border-[#1b4d3a] text-white shadow-sm'
                    : isDone
                      ? 'bg-[#f0f6f2] border-[#b7d6c2] text-[#10201a] hover:border-[#1b4d3a]'
                      : 'bg-[#f8faf8] border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular opacity-85">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? 'text-[#facc15]' : 'text-[#1b4d3a]'}`} />
                  <span>Step {s.step}</span>
                </div>
                <div className="text-xs font-bold mt-0.5 truncate">
                  {compact ? s.shortLabel : s.label}
                </div>
                <div className={`text-[10px] font-mono-tabular mt-0.5 ${isCurrent ? 'text-[#dbe9e0]' : 'text-[#52635b]'}`}>
                  {s.metric}
                </div>
              </button>
              {idx < steps.length - 1 && (
                <ArrowRight className="w-3.5 h-3.5 text-[#94a39b] shrink-0 hidden sm:block" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
