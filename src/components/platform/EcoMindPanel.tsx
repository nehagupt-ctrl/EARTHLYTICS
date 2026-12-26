import { useMemo, useState } from 'react';
import { Bot, FileCheck2, Send, Sparkles } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { getActiveOccupancyFactor } from '../../lib/auditMetrics';
import { askEcoMind, type EcoMindCitationRecord, type EcoMindMessage } from '../../lib/ecomind';

const QUICK_PROMPTS = [
  'Which 3 buildings consume the most electricity and what should we prioritize?',
  'Summarize all currently open anomalies and suggested first checks.',
  'How does Chanakya Block compare with Aryabhata Block per square meter?',
  'Which conservation interventions have verified evidence vs unverified proposals?',
];

const CITATION_BADGE_STYLE: Record<EcoMindCitationRecord['recordType'], string> = {
  verified: 'bg-[#dcfce7] text-[#166534] border-[#86efac]',
  near_campus_ref: 'bg-[#e0f2fe] text-[#075985] border-[#7dd3fc]',
  concept_estimate: 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d]',
  anomaly: 'bg-[#fee2e2] text-[#991b1b] border-[#fca5a5]',
  task: 'bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]',
  intervention: 'bg-[#ecfdf5] text-[#065f46] border-[#6ee7b7]',
};

const CITATION_TYPE_LABEL: Record<EcoMindCitationRecord['recordType'], string> = {
  verified: 'Verified',
  near_campus_ref: 'Near-Campus Ref',
  concept_estimate: 'Concept Est.',
  anomaly: 'Anomaly',
  task: 'Task',
  intervention: 'Intervention',
};

export function EcoMindPanel() {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    interventions,
    occupancyPeriods,
    settings,
    roleMode,
    aiFocusBuildingCode,
    setAiFocusBuildingCode,
  } = useEarthlytics();

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>(months[months.length - 1] || '2026-12');

  const occInfo = useMemo(
    () => getActiveOccupancyFactor(selectedPeriod, occupancyPeriods),
    [selectedPeriod, occupancyPeriods]
  );
  const periodLogs = useMemo(() => logs.filter((l) => l.month === selectedPeriod), [logs, selectedPeriod]);
  const verifiedLogsCount = useMemo(() => periodLogs.filter((l) => l.verified).length, [periodLogs]);

  const [messages, setMessages] = useState<EcoMindMessage[]>([
    {
      role: 'assistant',
      content:
        'Hello! I am EcoMind AI, connected to the live ABBS Bengaluru campus audit snapshot. Every answer cites the exact reporting period, underlying record IDs, verification status, and occupancy/emission-factor assumptions used.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setError(null);
    const nextHistory: EcoMindMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const { answer, citations } = await askEcoMind({
        question: trimmed,
        history: nextHistory,
        buildingFocus: aiFocusBuildingCode,
        auditPeriod: selectedPeriod,
        roleMode,
        buildings,
        logs,
        anomalies,
        tasks,
        interventions,
        occupancyPeriods,
        settings,
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: answer, citations }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach EcoMind AI right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 h-[calc(100vh-140px)] flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#1b4d3a] text-[#facc15] flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10201a]">EcoMind AI Assistant</h1>
            <p className="text-xs text-[#52635b]">
              Accountable analysis grounded in period <span className="font-mono-tabular font-semibold">{selectedPeriod}</span> with record-level citations
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#d9e2dc] rounded-lg font-mono-tabular"
            aria-label="Select audit period for EcoMind"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                Period: {m}
              </option>
            ))}
          </select>
          <select
            value={aiFocusBuildingCode || ''}
            onChange={(e) => setAiFocusBuildingCode(e.target.value || undefined)}
            className="px-3 py-2 text-xs bg-white border border-[#d9e2dc] rounded-lg"
            aria-label="Focus building context"
          >
            <option value="">All campus buildings</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.code}>
                Focus: {b.code} — {b.shortName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Grounding Scope Strip */}
      <div className="bg-[#f0f6f2] border border-[#cde0d3] rounded-xl px-4 py-2 text-[11px] text-[#3b5146] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-[#10201a]">Grounding Scope:</strong> {selectedPeriod} ({verifiedLogsCount}/{periodLogs.length} verified logs) ·{' '}
          {anomalies.length} anomaly records · {interventions.length} interventions · {tasks.length} tasks
        </span>
        <span className="font-mono-tabular">
          {occInfo.period?.label || 'Term occupancy'} · {settings.gridEmissionFactorKgPerKwh} kg CO2e/kWh
        </span>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendQuestion(q)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 bg-white border border-[#d9e2dc] rounded-lg text-[#10201a] hover:border-[#1b4d3a] cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3 text-[#d99b26]" />
            {q}
          </button>
        ))}
      </div>

      {/* Chat Transcript */}
      <div className="flex-1 overflow-y-auto bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#1b4d3a] text-white'
                  : 'bg-[#f6f8f5] text-[#10201a] border border-[#d9e2dc]'
              }`}
            >
              {m.content}
            </div>

            {m.role === 'assistant' && m.citations && (
              <div className="mt-2 max-w-[88%] w-full rounded-xl bg-[#f8faf8] border border-[#cde0d3] p-3 text-[11px] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#10201a]">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#1b4d3a]" />
                    Audit Citations &amp; Accountability
                  </span>
                  <span className="font-mono-tabular text-[#52635b]">
                    Period {m.citations.auditPeriod} · Baseline {m.citations.baselineRange} · {m.citations.verifiedLogsConsidered}/{m.citations.totalLogsConsidered} verified logs
                  </span>
                </div>

                {m.citations.citedRecords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {m.citations.citedRecords.map((rec, rIdx) => (
                      <div
                        key={`${rec.recordId}-${rIdx}`}
                        className="inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-[#d9e2dc]"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${
                            CITATION_BADGE_STYLE[rec.recordType] || CITATION_BADGE_STYLE.task
                          }`}
                        >
                          {CITATION_TYPE_LABEL[rec.recordType] || rec.recordType}
                        </span>
                        <span className="font-mono-tabular font-semibold text-[#10201a]">{rec.recordId}</span>
                        <span className="text-[#52635b]">· {rec.label}</span>
                        <span className="font-mono-tabular text-[#145b68]">({rec.period}: {rec.valueSummary})</span>
                      </div>
                    ))}
                  </div>
                )}

                {m.citations.assumptions.length > 0 && (
                  <div className="pt-1 border-t border-[#e2ebe5] text-[#52635b]">
                    <strong className="text-[#10201a]">Assumptions used:</strong>{' '}
                    {m.citations.assumptions.join(' · ')}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl px-4 py-3 text-xs text-[#52635b]">
              Analyzing period {selectedPeriod} audit records &amp; verifying citations...
            </div>
          </div>
        )}
        {error && (
          <div className="text-xs text-[#a63d32] bg-[#fee2e2] border border-[#a63d32]/40 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask about ${selectedPeriod} electricity, water, waste, anomalies, or verified savings...`}
          className="flex-1 px-4 py-3 text-sm bg-white border border-[#d9e2dc] rounded-xl focus:outline-none focus:border-[#1b4d3a]"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="inline-flex items-center gap-2 px-5 py-3 bg-[#1b4d3a] text-white text-sm font-semibold rounded-xl hover:bg-[#143b2c] disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-4 h-4" /> Send
        </button>
      </form>
    </div>
  );
}
