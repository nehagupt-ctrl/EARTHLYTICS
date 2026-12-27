import { useState } from 'react';
import { ArrowRight, Bot, CheckCircle2, LogIn, Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { askEcoMind, type EcoMindMessage } from '../../lib/ecomind';
import type { DepartmentCode, EcoMindExecutedAction, ResourceType } from '../../types/earthlytics';

const QUICK_PROMPTS = [
  'Create a high-priority task for CPL after 8 PM and mark yesterday\'s anomaly investigating',
  'Which 3 buildings consume the most electricity and what should we prioritize?',
  'Summarize all currently open anomalies and suggested first checks.',
  'How does Chanakya Block compare with Aryabhata Block per square meter?',
];

export function EcoMindPanel() {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    interventions,
    roleMode,
    user,
    signInWithGoogle,
    aiFocusBuildingCode,
    setAiFocusBuildingCode,
    addTask,
    updateAnomalyStatus,
    submitFieldReading,
    runSpikeScan,
    setActiveModule,
    showToast,
  } = useEarthlytics();

  const [messages, setMessages] = useState<EcoMindMessage[]>([
    {
      role: 'assistant',
      content:
        'Hello! I am EcoMind AI, connected to the live ABBS Bengaluru campus audit snapshot. You can ask questions, tap the mic to dictate instructions, or ask me to create tasks, update anomalies, or log meter readings directly.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const voice = useVoiceCapture({
    onTranscript: (text) => setInput(text),
  });

  const executeReturnedActions = async (actions: EcoMindExecutedAction[]) => {
    for (const act of actions) {
      const p = act.payload;
      if (act.type === 'create_task') {
        const bCode = String(p.buildingCode || 'CPL').toUpperCase();
        const bObj = buildings.find((b) => b.code.toUpperCase() === bCode) || buildings[0];
        await addTask({
          title: String(p.title || 'Follow-up conservation check'),
          buildingId: bObj?.id || 'cpl',
          departmentCode: (p.departmentCode as DepartmentCode) || 'ENV',
          priority: (p.priority as 'low' | 'medium' | 'high') || 'high',
          status: 'planned',
          ownerName: user?.displayName || 'EcoMind AI Action',
          estimatedSavings: String(p.estimatedSavings || 'TBD'),
          dueDate: String(p.dueDate || '2027-01-31'),
        });
      } else if (act.type === 'update_anomaly') {
        const reqCode = typeof p.buildingCode === 'string' ? p.buildingCode.toUpperCase() : '';
        const reqRes = p.resource as ResourceType | undefined;
        const reqStatus = (p.status as 'open' | 'investigating' | 'resolved') || 'investigating';
        const bObj = reqCode ? buildings.find((b) => b.code.toUpperCase() === reqCode) : undefined;
        const match =
          anomalies.find(
            (a) =>
              a.status !== 'resolved' &&
              (!bObj || a.buildingId === bObj.id) &&
              (!reqRes || a.resource === reqRes)
          ) || anomalies.find((a) => !bObj || a.buildingId === bObj.id);
        if (match) {
          await updateAnomalyStatus(match.id, reqStatus);
        }
      } else if (act.type === 'log_meter_reading') {
        const bCode = String(p.buildingCode || 'ADM').toUpperCase();
        const bObj = buildings.find((b) => b.code.toUpperCase() === bCode);
        const res = (p.resource as ResourceType) || 'electricity';
        const unit = res === 'electricity' ? 'kWh' : res === 'water' ? 'kL' : 'kg';
        const val = Number(p.value);
        if (bObj && Number.isFinite(val) && val > 0) {
          await submitFieldReading({
            buildingId: bObj.id,
            buildingCode: bObj.code,
            resource: res,
            month: String(p.month || '2026-12'),
            value: val,
            unit,
            notes: String(p.notes || 'Logged via EcoMind AI'),
            hasPhotoProof: false,
            source: 'manual',
          });
        }
      } else if (act.type === 'prepare_spike_alert') {
        const pct = typeof p.thresholdPct === 'number' ? p.thresholdPct : undefined;
        runSpikeScan(pct);
      }
    }
    if (actions.length > 0) {
      showToast(`EcoMind executed ${actions.length} workflow action(s)`);
    }
  };

  const sendQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    if (!user) {
      setError('Sign in with your Google account above to query EcoMind AI.');
      return;
    }
    setError(null);
    voice.clearVoiceError();
    const nextHistory: EcoMindMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const { answer, actions } = await askEcoMind({
        question: trimmed,
        history: nextHistory,
        buildingFocus: aiFocusBuildingCode,
        roleMode,
        buildings,
        logs,
        anomalies,
        tasks,
        interventions,
      });

      if (actions.length > 0) {
        await executeReturnedActions(actions);
      }

      setMessages((prev) => [...prev, { role: 'assistant', content: answer, actions }]);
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
              Actionable analyst with tool calling &amp; voice command support across {buildings.length} ABBS blocks
            </p>
          </div>
        </div>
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

      {!user && (
        <div
          role="region"
          aria-label="Sign in required for EcoMind AI"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#fef9e7] border border-[#e6ad3a]/70 text-xs text-[#4a3208]"
        >
          <div>
            <strong className="text-[#10201a]">Google Sign-In required for AI queries:</strong> Sign in with
            your campus Google account to verify requests before running EcoMind AI analysis or actions.
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" /> Sign in with Google
          </button>
        </div>
      )}

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendQuestion(q)}
            disabled={loading || !user}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 bg-white border border-[#d9e2dc] rounded-lg text-[#10201a] hover:border-[#1b4d3a] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-left"
          >
            <Sparkles className="w-3 h-3 text-[#d99b26] shrink-0" />
            <span>{q}</span>
          </button>
        ))}
      </div>

      {/* Chat Transcript */}
      <div className="flex-1 overflow-y-auto bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className="max-w-[85%] space-y-2">
              <div
                className={`rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#1b4d3a] text-white'
                    : 'bg-[#f6f8f5] text-[#10201a] border border-[#d9e2dc]'
                }`}
              >
                {m.content}
              </div>

              {m.actions && m.actions.length > 0 && (
                <div className="rounded-lg bg-[#eef6f1] border border-[#b9d7c5] p-3 space-y-1.5 text-xs">
                  <div className="font-bold text-[#1b4d3a] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Executed Campus Actions
                  </div>
                  {m.actions.map((act, aIdx) => (
                    <div key={aIdx} className="flex flex-wrap items-center justify-between gap-2 text-[#10201a]">
                      <span>{act.summary}</span>
                      <button
                        type="button"
                        onClick={() => setActiveModule(act.targetModule)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1b4d3a] underline cursor-pointer whitespace-nowrap"
                      >
                        Open {act.targetModule.replace('_', ' ')} <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl px-4 py-3 text-xs text-[#52635b]">
              Analyzing live ABBS audit records &amp; executing requested actions...
            </div>
          </div>
        )}
        {(error || voice.voiceError) && (
          <div className="text-xs text-[#a63d32] bg-[#fee2e2] border border-[#a63d32]/40 px-4 py-3 rounded-lg">
            {error || voice.voiceError}
          </div>
        )}
      </div>

      {/* Composer with Voice Dictation */}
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
          disabled={!user}
          placeholder={
            voice.isListening
              ? 'Listening... speak your question or workflow command'
              : voice.isTranscribing
                ? 'Transcribing voice command...'
                : user
                  ? 'Ask or command (e.g. "Create a high-priority task for CPL after 8 PM")...'
                  : 'Sign in with Google above to ask EcoMind AI...'
          }
          className="flex-1 px-4 py-3 text-sm bg-white border border-[#d9e2dc] rounded-xl focus:outline-none focus:border-[#1b4d3a] disabled:bg-[#f6f8f5] disabled:text-[#52635b]"
        />
        {voice.supported && (
          <button
            type="button"
            disabled={!user || loading || voice.isTranscribing}
            onClick={() => void (voice.isListening ? voice.stopListening() : voice.startListening())}
            aria-label={voice.isListening ? 'Stop voice dictation' : 'Dictate prompt by voice'}
            title={voice.isListening ? 'Stop voice input' : 'Speak prompt'}
            className={`inline-flex items-center justify-center p-3 rounded-xl border text-sm font-semibold cursor-pointer disabled:opacity-40 ${
              voice.isListening
                ? 'bg-[#a63d32] text-white border-[#a63d32]'
                : 'bg-white text-[#10201a] border-[#d9e2dc] hover:border-[#1b4d3a]'
            }`}
          >
            {voice.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#1b4d3a]" />}
          </button>
        )}
        <button
          type="submit"
          disabled={!user || !input.trim() || loading}
          className="inline-flex items-center gap-2 px-5 py-3 bg-[#1b4d3a] text-white text-sm font-semibold rounded-xl hover:bg-[#143b2c] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
        >
          <Send className="w-4 h-4" /> Send
        </button>
      </form>
    </div>
  );
}
