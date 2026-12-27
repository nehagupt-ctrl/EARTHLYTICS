import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  MessageSquare,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';

interface GovernanceComment {
  id: string;
  itemId: string;
  author: string;
  text: string;
  createdAt: string;
}

interface ApprovalStageState {
  stage: 'maker' | 'verifier' | 'principal';
  updatedAt: string;
}

interface GovernanceStore {
  delegateName: string;
  delegationActive: boolean;
  slaHours: number;
  stagesById: Record<string, ApprovalStageState>;
  comments: GovernanceComment[];
}

const STORAGE_KEY = 'earthlytics_approval_governance_v1';

const DEFAULT_STORE: GovernanceStore = {
  delegateName: '',
  delegationActive: false,
  slaHours: 24,
  stagesById: {},
  comments: [],
};

function loadStore(): GovernanceStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STORE;
    const parsed = JSON.parse(raw) as Partial<GovernanceStore>;
    return {
      delegateName: typeof parsed.delegateName === 'string' ? parsed.delegateName : '',
      delegationActive: Boolean(parsed.delegationActive),
      slaHours: typeof parsed.slaHours === 'number' ? Math.max(4, Math.min(168, parsed.slaHours)) : 24,
      stagesById: parsed.stagesById && typeof parsed.stagesById === 'object' ? parsed.stagesById : {},
      comments: Array.isArray(parsed.comments) ? parsed.comments.slice(0, 200) : [],
    };
  } catch {
    return DEFAULT_STORE;
  }
}

export function ApprovalGovernancePanel() {
  const { fieldReadings, anomalies, user, showToast } = useEarthlytics();
  const [store, setStore] = useState<GovernanceStore>(loadStore);
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [commentDraft, setCommentDraft] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota issues
    }
  }, [store]);

  const pendingReadings = useMemo(
    () => fieldReadings.filter((r) => r.approvalStatus === 'pending'),
    [fieldReadings]
  );

  const activeItemId = selectedItemId || pendingReadings[0]?.id || fieldReadings[0]?.id || '';

  const slaBreaches = useMemo(() => {
    const now = Date.now();
    const limitMs = store.slaHours * 3_600_000;
    const readingBreaches = pendingReadings
      .map((r) => {
        const ageHours = Math.max(0, Math.round((now - new Date(r.createdAt).getTime()) / 3_600_000));
        return {
          id: r.id,
          label: `${r.buildingCode} ${r.resource} (${r.value} ${r.unit})`,
          ageHours,
          breached: now - new Date(r.createdAt).getTime() >= limitMs,
          escalationLevel: ageHours >= store.slaHours * 2 ? 'Principal' : ageHours >= store.slaHours ? 'Estate Manager' : 'Lab Coordinator',
        };
      })
      .filter((x) => x.breached);

    const anomalyBreaches = anomalies
      .filter((a) => a.status !== 'resolved' && a.severity === 'high')
      .map((a) => {
        const ageHours = Math.max(0, Math.round((now - new Date(a.detectedAt).getTime()) / 3_600_000));
        return {
          id: a.id,
          label: `[HIGH ANOMALY] ${a.buildingId.toUpperCase()} ${a.resource} (+${a.deviationPct}%)`,
          ageHours,
          breached: ageHours >= store.slaHours,
          escalationLevel: ageHours >= store.slaHours * 2 ? 'Principal' : 'Estate Manager',
        };
      })
      .filter((x) => x.breached);

    return [...anomalyBreaches, ...readingBreaches];
  }, [pendingReadings, anomalies, store.slaHours]);

  const advanceStage = (itemId: string) => {
    const current = store.stagesById[itemId]?.stage ?? 'maker';
    const next: ApprovalStageState['stage'] =
      current === 'maker' ? 'verifier' : current === 'verifier' ? 'principal' : 'principal';
    setStore((prev) => ({
      ...prev,
      stagesById: {
        ...prev.stagesById,
        [itemId]: { stage: next, updatedAt: new Date().toISOString() },
      },
    }));
    showToast(`Moved item to ${next.toUpperCase()} sign-off stage`);
  };

  const addComment = () => {
    const clean = commentDraft.trim();
    if (!clean || !activeItemId) return;
    const entry: GovernanceComment = {
      id: `cmt-${Date.now()}`,
      itemId: activeItemId,
      author: user?.displayName || user?.email || 'Reviewer',
      text: clean,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      comments: [entry, ...prev.comments].slice(0, 200),
    }));
    setCommentDraft('');
  };

  const activeComments = store.comments.filter((c) => c.itemId === activeItemId);
  const currentStage = (activeItemId && store.stagesById[activeItemId]?.stage) || 'maker';

  return (
    <div className="space-y-5 mt-6">
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Multi-Stage Approval Chain &amp; SLA Escalation
            </div>
            <h2 className="text-base font-bold text-[#10201a] mt-0.5">
              Maker → Verifier → Principal Sign-Off &amp; Delegation
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg px-2.5 py-1.5">
              <Clock className="w-3.5 h-3.5 text-[#52635b]" />
              <span>SLA</span>
              <input
                type="number"
                min={4}
                max={168}
                value={store.slaHours}
                onChange={(e) => setStore((prev) => ({ ...prev, slaHours: Math.max(4, Math.min(168, Number(e.target.value) || 24)) }))}
                className="w-12 bg-white border border-[#d9e2dc] rounded px-1 py-0.5 font-mono-tabular text-center"
              />
              <span>h</span>
            </label>
          </div>
        </div>

        {/* Delegation control */}
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-xs">
          <UserCheck className="w-4 h-4 text-[#1b4d3a] shrink-0" />
          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={store.delegationActive}
              onChange={(e) => setStore((prev) => ({ ...prev, delegationActive: e.target.checked }))}
              className="accent-[#1b4d3a]"
            />
            Delegate approvals when on leave
          </label>
          <input
            type="text"
            value={store.delegateName}
            onChange={(e) => setStore((prev) => ({ ...prev, delegateName: e.target.value }))}
            placeholder="Backup reviewer name / email"
            className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-white border border-[#d9e2dc] rounded-lg text-xs"
          />
          {store.delegationActive && store.delegateName && (
            <span className="px-2 py-0.5 rounded bg-[#eef6f1] text-[#1b4d3a] font-bold text-[10px]">
              Routing to {store.delegateName}
            </span>
          )}
        </div>

        {/* SLA Escalation Ladder */}
        {slaBreaches.length > 0 ? (
          <div className="rounded-xl border border-[#fca5a5] bg-[#fee2e2] p-3.5 space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7f1d1d]">
              <AlertTriangle className="w-4 h-4" />
              {slaBreaches.length} item(s) breached {store.slaHours}h SLA — Auto-Escalated
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {slaBreaches.slice(0, 6).map((b) => (
                <div key={b.id} className="bg-white rounded-lg border border-[#fca5a5] px-3 py-2 text-[11px] flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#10201a] truncate">{b.label}</span>
                  <span className="font-mono-tabular font-bold text-[#a63d32] shrink-0">
                    {b.ageHours}h → {b.escalationLevel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#1b4d3a] bg-[#eef6f1] border border-[#b9d7c5] rounded-lg px-3 py-2">
            All pending reviews and high-severity anomalies are within the {store.slaHours}h SLA window.
          </div>
        )}

        {/* Stage Chain & Threaded Comments */}
        {activeItemId && (
          <div className="grid lg:grid-cols-2 gap-4 pt-2">
            <div className="border border-[#d9e2dc] rounded-xl p-4 space-y-3 bg-[#f6f8f5]">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold uppercase text-[#52635b]">Select Reading for Sign-Off Chain</label>
                <select
                  value={activeItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className="text-xs bg-white border border-[#d9e2dc] rounded-lg px-2 py-1 max-w-[200px]"
                >
                  {fieldReadings.slice(0, 20).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.buildingCode} · {r.resource} ({r.month})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                {(['maker', 'verifier', 'principal'] as const).map((step, i) => {
                  const order = { maker: 0, verifier: 1, principal: 2 };
                  const done = order[currentStage] >= i;
                  return (
                    <div key={step} className="flex items-center gap-2 flex-1">
                      <div
                        className={`flex-1 text-center py-2 px-2 rounded-lg text-[11px] font-bold uppercase border ${
                          done
                            ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                            : 'bg-white text-[#52635b] border-[#d9e2dc]'
                        }`}
                      >
                        {i + 1}. {step}
                      </div>
                      {i < 2 && <ArrowRight className="w-3.5 h-3.5 text-[#52635b] shrink-0" />}
                    </div>
                  );
                })}
              </div>

              {currentStage !== 'principal' && (
                <button
                  type="button"
                  onClick={() => advanceStage(activeItemId)}
                  className="w-full py-2 text-xs font-bold rounded-lg bg-[#10201a] text-[#facc15] hover:bg-[#1b4d3a] cursor-pointer"
                >
                  Advance to {currentStage === 'maker' ? 'Verifier' : 'Principal'} Sign-Off
                </button>
              )}
            </div>

            <div className="border border-[#d9e2dc] rounded-xl p-4 space-y-3 bg-[#f6f8f5]">
              <div className="text-[11px] font-bold uppercase text-[#52635b] inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> Threaded Review Notes ({activeComments.length})
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1.5">
                {activeComments.length === 0 ? (
                  <p className="text-[11px] text-[#52635b]">No comments yet for this reading.</p>
                ) : (
                  activeComments.map((c) => (
                    <div key={c.id} className="bg-white border border-[#d9e2dc] rounded-lg px-2.5 py-1.5 text-xs">
                      <div className="flex justify-between text-[10px] text-[#52635b]">
                        <strong className="text-[#10201a]">{c.author}</strong>
                        <span>{new Date(c.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-[#10201a] mt-0.5">{c.text}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addComment();
                  }}
                  placeholder="Add verification note…"
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#d9e2dc] rounded-lg"
                />
                <button
                  type="button"
                  onClick={addComment}
                  className="px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3 h-3" /> Post
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
