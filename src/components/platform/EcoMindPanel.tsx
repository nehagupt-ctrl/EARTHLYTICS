import { useState } from 'react';
import { Bot, LogIn, Send, Sparkles } from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { askEcoMind, type EcoMindMessage } from '../../lib/ecomind';

const QUICK_PROMPTS = [
  'Which 3 buildings consume the most electricity and what should we prioritize?',
  'Summarize all currently open anomalies and suggested first checks.',
  'How does Chanakya Block compare with Aryabhata Block per square meter?',
  'Which proposed concept kiosk gives the strongest annual savings outlook?',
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
  } = useEarthlytics();

  const [messages, setMessages] = useState<EcoMindMessage[]>([
    {
      role: 'assistant',
      content:
        'Hello! I am EcoMind AI, connected to the live ABBS Bengaluru campus audit snapshot. Ask me about electricity, water, waste rankings, anomalies, conservation tasks, or normalization metrics.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    if (!user) {
      setError('Sign in with your Google account above to query EcoMind AI.');
      return;
    }
    setError(null);
    const nextHistory: EcoMindMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const { answer } = await askEcoMind({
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
      setMessages((prev) => [...prev, { role: 'assistant', content: answer }]);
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
              Grounded strictly in {buildings.length} ABBS campus records, open anomalies & active tasks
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
            your campus Google account to verify requests before running EcoMind AI analysis.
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
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 bg-white border border-[#d9e2dc] rounded-lg text-[#10201a] hover:border-[#1b4d3a] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-3 h-3 text-[#d99b26]" />
            {q}
          </button>
        ))}
      </div>

      {/* Chat Transcript */}
      <div className="flex-1 overflow-y-auto bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#1b4d3a] text-white'
                  : 'bg-[#f6f8f5] text-[#10201a] border border-[#d9e2dc]'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl px-4 py-3 text-xs text-[#52635b]">
              Analyzing live ABBS audit records...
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
          disabled={!user}
          placeholder={
            user
              ? 'Ask about campus electricity, water, waste, anomalies, or savings...'
              : 'Sign in with Google above to ask EcoMind AI...'
          }
          className="flex-1 px-4 py-3 text-sm bg-white border border-[#d9e2dc] rounded-xl focus:outline-none focus:border-[#1b4d3a] disabled:bg-[#f6f8f5] disabled:text-[#52635b]"
        />
        <button
          type="submit"
          disabled={!user || !input.trim() || loading}
          className="inline-flex items-center gap-2 px-5 py-3 bg-[#1b4d3a] text-white text-sm font-semibold rounded-xl hover:bg-[#143b2c] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4" /> Send
        </button>
      </form>
    </div>
  );
}
