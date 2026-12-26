import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { jsPDF } from 'jspdf';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Download,
  Flag,
  Plus,
  Trophy,
  Users,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import type { ResourceType } from '../../types/earthlytics';

const CAMPAIGNS_STORAGE_KEY = 'earthlytics_eco_campaigns_v1';

interface EcoCampaign {
  id: string;
  title: string;
  description: string;
  buildingId: string;
  resource: ResourceType;
  targetReductionPct: number;
  startDate: string;
  endDate: string;
  rewardXp: number;
  participants: string[];
  status: 'active' | 'completed';
  winnerName?: string;
}

const DEFAULT_CAMPAIGNS: EcoCampaign[] = [
  {
    id: 'camp-lights-out',
    title: 'Zero-Idle Classroom Sprint',
    description: 'Cut after-hours projector, fan, and AC load across academic blocks for 30 days.',
    buildingId: 'adm',
    resource: 'electricity',
    targetReductionPct: 12,
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    rewardXp: 250,
    participants: ['Green Club Leads', 'CSE Eco Rep'],
    status: 'active',
  },
  {
    id: 'camp-hostel-water',
    title: 'Hostel Drop-Saver Drive',
    description: 'Flag leaky taps and promote 5-minute shower targets across student residences.',
    buildingId: 'hst',
    resource: 'water',
    targetReductionPct: 10,
    startDate: '2026-12-01',
    endDate: '2027-01-10',
    rewardXp: 200,
    participants: ['Hostel Council'],
    status: 'active',
  },
  {
    id: 'camp-compost-nov',
    title: 'Zero-Wet-Waste November',
    description: 'Segregate cafeteria organic scraps cleanly into the campus composting pits.',
    buildingId: 'caf',
    resource: 'waste',
    targetReductionPct: 15,
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    rewardXp: 300,
    participants: ['Campus Volunteer', 'ENV Department', 'Cafeteria Team'],
    status: 'completed',
    winnerName: 'ENV Department',
  },
];

function loadCampaigns(): EcoCampaign[] {
  try {
    const raw = window.localStorage.getItem(CAMPAIGNS_STORAGE_KEY);
    if (!raw) return DEFAULT_CAMPAIGNS;
    const parsed = JSON.parse(raw) as EcoCampaign[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CAMPAIGNS;
  } catch {
    return DEFAULT_CAMPAIGNS;
  }
}

export function EcoCampaignsView() {
  const { buildings, logs, tasks, roleMode, user, settings, showToast } = useEarthlytics();
  const isAdmin = roleMode === 'manage';
  const currentUserName = user?.displayName || (isAdmin ? 'Admin Coordinator' : 'Campus Volunteer');

  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const [campaigns, setCampaigns] = useState<EcoCampaign[]>(loadCampaigns);
  const [certName, setCertName] = useState(currentUserName);

  // Admin create form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [buildingId, setBuildingId] = useState(nonConcept[0]?.id || 'adm');
  const [resource, setResource] = useState<ResourceType>('electricity');
  const [targetReductionPct, setTargetReductionPct] = useState(10);
  const [rewardXp, setRewardXp] = useState(200);
  const [endDate, setEndDate] = useState('2027-01-31');

  useEffect(() => {
    try {
      window.localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(campaigns));
    } catch {
      // Ignore quota errors
    }
  }, [campaigns]);

  const computeProgressPct = (c: EcoCampaign): number => {
    const matchingTasks = tasks.filter((t) => t.buildingId === c.buildingId);
    const doneRatio =
      matchingTasks.length > 0
        ? matchingTasks.filter((t) => t.status === 'completed').length / matchingTasks.length
        : 0;
    const bLogs = logs
      .filter((l) => l.buildingId === c.buildingId && l.resource === c.resource)
      .sort((a, b) => a.month.localeCompare(b.month));
    let logProgress = 0;
    if (bLogs.length >= 2) {
      const prev = bLogs[bLogs.length - 2].value;
      const latest = bLogs[bLogs.length - 1].value;
      const actualDrop = prev > 0 ? ((prev - latest) / prev) * 100 : 0;
      logProgress = Math.max(0, Math.min(1, actualDrop / Math.max(1, c.targetReductionPct)));
    }
    if (c.status === 'completed') return 100;
    return Math.round(Math.max(0.25, doneRatio * 0.55 + logProgress * 0.45) * 100);
  };

  const handleCreateCampaign = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const next: EcoCampaign = {
      id: `camp-${Date.now()}`,
      title: title.trim(),
      description: description.trim() || `Target ${targetReductionPct}% reduction in ${resource}.`,
      buildingId,
      resource,
      targetReductionPct: Math.max(1, Math.min(80, Number(targetReductionPct) || 10)),
      startDate: new Date().toISOString().slice(0, 10),
      endDate,
      rewardXp: Math.max(50, Number(rewardXp) || 200),
      participants: [currentUserName],
      status: 'active',
    };
    setCampaigns((prev) => [next, ...prev]);
    setTitle('');
    setDescription('');
    showToast(`Launched campaign "${next.title}"`);
  };

  const handleToggleJoin = (id: string) => {
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const joined = c.participants.includes(currentUserName);
        return {
          ...c,
          participants: joined
            ? c.participants.filter((p) => p !== currentUserName)
            : [...c.participants, currentUserName],
        };
      })
    );
  };

  const handleCompleteCampaign = (id: string) => {
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        return {
          ...c,
          status: 'completed',
          winnerName: c.participants[0] || 'Green Club',
        };
      })
    );
    showToast('Campaign completed — certificates ready!');
  };

  const handleDownloadCertificate = (c: EcoCampaign) => {
    const bName = buildings.find((b) => b.id === c.buildingId)?.name || c.buildingId.toUpperCase();
    const recipient = certName.trim() || currentUserName;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    // Border & framing
    doc.setFillColor(246, 248, 245);
    doc.rect(0, 0, 297, 210, 'F');
    doc.setDrawColor(27, 77, 58);
    doc.setLineWidth(3);
    doc.rect(12, 12, 273, 186);
    doc.setDrawColor(217, 155, 38);
    doc.setLineWidth(0.8);
    doc.rect(16, 16, 265, 178);

    // Header
    doc.setTextColor(27, 77, 58);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`${settings.campusName.toUpperCase()} · EARTHLYTICS`, 148.5, 42, { align: 'center' });

    doc.setTextColor(16, 32, 26);
    doc.setFontSize(30);
    doc.text('Certificate of Sustainability Impact', 148.5, 66, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(82, 99, 91);
    doc.text('This certifies that', 148.5, 84, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    doc.setTextColor(27, 77, 58);
    doc.text(recipient, 148.5, 102, { align: 'center' });

    doc.setDrawColor(217, 155, 38);
    doc.setLineWidth(0.6);
    doc.line(85, 107, 212, 107);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(16, 32, 26);
    doc.text(`actively contributed to "${c.title}"`, 148.5, 122, { align: 'center' });
    doc.setFontSize(11);
    doc.setTextColor(82, 99, 91);
    doc.text(
      `Zone: ${bName}  ·  Resource: ${c.resource.toUpperCase()}  ·  Goal: ${c.targetReductionPct}% reduction`,
      148.5,
      134,
      { align: 'center' }
    );

    // XP badge box
    doc.setFillColor(27, 77, 58);
    doc.roundedRect(120, 145, 57, 13, 3, 3, 'F');
    doc.setTextColor(250, 204, 21);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`+${c.rewardXp} ECO XP EARNED`, 148.5, 153.2, { align: 'center' });

    // Footer signatures
    doc.setTextColor(82, 99, 91);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Date: ${new Date().toISOString().slice(0, 10)}`, 40, 180);
    doc.text('Sustainability Audit Cell', 148.5, 180, { align: 'center' });
    doc.text(`Campaign ID: ${c.id.slice(-8).toUpperCase()}`, 257, 180, { align: 'right' });

    doc.save(`earthlytics-certificate-${c.id}.pdf`);
    showToast(`Downloaded certificate for ${recipient}`);
  };

  const activeCount = campaigns.filter((c) => c.status === 'active').length;
  const completedCount = campaigns.filter((c) => c.status === 'completed').length;
  const joinedCount = campaigns.filter((c) => c.participants.includes(currentUserName)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#52635b]">Campus Challenges · Verified Participation</p>
          <h1 className="text-2xl font-bold text-[#10201a] mt-0.5">Student Eco Campaigns &amp; Certificates</h1>
        </div>

        <label className="flex items-center gap-2 text-xs bg-white border border-[#d9e2dc] rounded-lg px-3 py-1.5">
          <Award className="w-4 h-4 text-[#d99b26]" />
          <span className="text-[#52635b] font-semibold">Certificate Name:</span>
          <input
            type="text"
            value={certName}
            onChange={(e) => setCertName(e.target.value)}
            className="w-36 outline-none text-[#10201a] font-semibold bg-transparent"
          />
        </label>
      </div>

      {/* Summary KPIs */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Active Campaigns</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">{activeCount}</div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Open for student participation</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Campaigns You Joined</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-1">{joinedCount}</div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Signed up as {currentUserName}</div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <div className="text-xs text-[#52635b]">Completed Drives</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#d99b26] mt-1">{completedCount}</div>
          <div className="text-[11px] text-[#52635b] mt-0.5">Printable PDF certificates ready</div>
        </div>
      </div>

      {/* Admin Launch Form */}
      {isAdmin && (
        <form onSubmit={handleCreateCampaign} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
            <Plus className="w-4 h-4 text-[#1b4d3a]" />
            Launch New Campus Campaign
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Campaign title (e.g. Lights-Out Lab Week)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
            <select
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              className="px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            >
              {nonConcept.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.shortName}
                </option>
              ))}
            </select>
            <select
              value={resource}
              onChange={(e) => setResource(e.target.value as ResourceType)}
              className="px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            >
              <option value="electricity">Electricity</option>
              <option value="water">Water</option>
              <option value="waste">Waste</option>
            </select>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              placeholder="Short description / goal"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="sm:col-span-2 px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
            <input
              type="number"
              min={1}
              max={80}
              value={targetReductionPct}
              onChange={(e) => setTargetReductionPct(Number(e.target.value) || 10)}
              placeholder="Target %"
              aria-label="Target reduction percent"
              className="px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={50}
                step={50}
                value={rewardXp}
                onChange={(e) => setRewardXp(Number(e.target.value) || 200)}
                aria-label="Reward Eco XP"
                className="w-24 px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="End date"
                className="flex-1 min-w-0 px-2 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            Publish Campaign
          </button>
        </form>
      )}

      {/* Campaign Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {campaigns.map((c) => {
          const bShort = buildings.find((b) => b.id === c.buildingId)?.shortName || c.buildingId.toUpperCase();
          const joined = c.participants.includes(currentUserName);
          const progress = computeProgressPct(c);

          return (
            <div
              key={c.id}
              className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="capitalize text-[#52635b]">
                    {bShort} · {c.resource}
                  </span>
                  <span
                    className={
                      c.status === 'completed' ? 'text-[#15803d]' : 'text-[#b45309]'
                    }
                  >
                    {c.status === 'completed' ? 'Completed' : 'Active'}
                  </span>
                </div>

                <h2 className="text-base font-bold text-[#10201a]">{c.title}</h2>
                <p className="text-xs text-[#52635b] leading-relaxed">{c.description}</p>

                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px] text-[#52635b]">
                    <span>Progress toward {c.targetReductionPct}% cut</span>
                    <span className="font-mono-tabular font-bold text-[#10201a]">{progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#edf2ee] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${c.status === 'completed' ? 'bg-[#15803d]' : 'bg-[#1b4d3a]'}`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52635b] pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span className="font-mono-tabular">{c.participants.length}</span> joined
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="w-3.5 h-3.5" />
                    Ends {c.endDate}
                  </span>
                  <span className="font-mono-tabular font-bold text-[#b45309]">+{c.rewardXp} XP</span>
                </div>

                {c.winnerName && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] rounded-lg px-2.5 py-1.5">
                    <Trophy className="w-3.5 h-3.5" />
                    Winner: {c.winnerName}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#edf2ee]">
                {c.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleToggleJoin(c.id)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                      joined
                        ? 'bg-[#eef6f1] text-[#1b4d3a] border border-[#b9d7c5]'
                        : 'bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c]'
                    }`}
                  >
                    {joined ? 'Joined ✓' : 'Join Campaign'}
                  </button>
                )}

                {isAdmin && c.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleCompleteCampaign(c.id)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    End &amp; Award
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleDownloadCertificate(c)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[#10201a] hover:border-[#1b4d3a] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Certificate (PDF)
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
