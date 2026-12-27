import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Award,
  CheckCircle2,
  Download,
  Gift,
  Plus,
  Search,
  Sparkles,
  Ticket,
  XCircle,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeLevel } from '../../lib/ecoState';
import type { DepartmentCode } from '../../types/earthlytics';

type RewardCategory = 'canteen' | 'academic' | 'merch' | 'campus_perk';
type RedemptionStatus = 'pending_desk' | 'fulfilled' | 'refunded';

interface EcoRewardPerk {
  id: string;
  title: string;
  description: string;
  costXp: number;
  category: RewardCategory;
  vendorLocation: string;
  stock: number;
}

interface RedemptionRecord {
  id: string;
  voucherCode: string;
  perkId: string;
  perkTitle: string;
  vendorLocation: string;
  costXp: number;
  studentName: string;
  departmentCode: DepartmentCode;
  status: RedemptionStatus;
  requestedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

const REDEMPTIONS_KEY = 'earthlytics_eco_redemptions_v1';
const CUSTOM_PERKS_KEY = 'earthlytics_eco_custom_perks_v1';
const POWERDOWN_HISTORY_KEY = 'earthlytics_powerdown_history_v1';

const SEED_PERKS: EcoRewardPerk[] = [
  {
    id: 'perk-coffee',
    title: 'Filter Coffee / Masala Tea Voucher',
    description: 'One complimentary hot beverage when you bring your own reusable cup.',
    costXp: 50,
    category: 'canteen',
    vendorLocation: 'Main Courtyard Canteen',
    stock: 40,
  },
  {
    id: 'perk-print',
    title: 'Library 25-Page Duplex Print Credit',
    description: 'Eco duplex printing credit usable for assignments or lab records.',
    costXp: 80,
    category: 'academic',
    vendorLocation: 'Central Library Desk',
    stock: 30,
  },
  {
    id: 'perk-ev-bay',
    title: 'Priority EV / Cycle Parking Pass (1 Week)',
    description: 'Reserved shaded slot near Aryabhata gate for green commuters.',
    costXp: 120,
    category: 'campus_perk',
    vendorLocation: 'Security Gate & Facilities',
    stock: 15,
  },
  {
    id: 'perk-meal',
    title: 'Canteen Meal Combo ₹120 Credit',
    description: 'Redeemable on any zero-plastic millet or regular lunch thali.',
    costXp: 160,
    category: 'canteen',
    vendorLocation: 'Main Courtyard Canteen',
    stock: 20,
  },
  {
    id: 'perk-bottle',
    title: 'Earthlytics Insulated Steel Bottle',
    description: '750 mL matte forest-green bottle supporting plastic-free campus drives.',
    costXp: 180,
    category: 'merch',
    vendorLocation: 'Eco-Club Room · Admin Block',
    stock: 12,
  },
  {
    id: 'perk-cert',
    title: 'Signed Sustainability Merit Certificate',
    description: 'Faculty-endorsed participation credential for NAAC/resume portfolios.',
    costXp: 220,
    category: 'academic',
    vendorLocation: 'Dean Office / IQAC Desk',
    stock: 50,
  },
  {
    id: 'perk-tree',
    title: 'Native Sapling Nameplate Dedication',
    description: 'Plant a native Bengaluru sapling with your team name on the campus trail.',
    costXp: 250,
    category: 'campus_perk',
    vendorLocation: 'Campus Garden Zone',
    stock: 10,
  },
  {
    id: 'perk-fest',
    title: 'Fest Green-Ambassador VIP Pass',
    description: 'Front-row seating & backstage sustainability tour during annual fest.',
    costXp: 300,
    category: 'campus_perk',
    vendorLocation: 'Auditorium Registration Desk',
    stock: 8,
  },
];

const CATEGORY_LABELS: Record<RewardCategory, string> = {
  canteen: 'Canteen',
  academic: 'Academic',
  merch: 'Eco Merch',
  campus_perk: 'Campus Perk',
};

function loadRedemptions(): RedemptionRecord[] {
  try {
    const raw = window.localStorage.getItem(REDEMPTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RedemptionRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCustomPerks(): EcoRewardPerk[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_PERKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as EcoRewardPerk[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPowerDownBonusXp(): { runs: number; bonusXp: number } {
  try {
    const raw = window.localStorage.getItem(POWERDOWN_HISTORY_KEY);
    if (!raw) return { runs: 0, bonusXp: 0 };
    const parsed = JSON.parse(raw) as Array<{ savedKwh?: number }>;
    if (!Array.isArray(parsed)) return { runs: 0, bonusXp: 0 };
    const bonusXp = parsed.reduce((s, r) => s + Math.max(25, Math.round((Number(r.savedKwh) || 0) * 10)), 0);
    return { runs: parsed.length, bonusXp };
  } catch {
    return { runs: 0, bonusXp: 0 };
  }
}

function makeVoucherCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `ABBS-ECO-${suffix}`;
}

export function EcoRewardsDeskView() {
  const {
    ecoProgress,
    departments,
    departmentLeaderboard,
    roleMode,
    user,
    showToast,
  } = useEarthlytics();

  const [activeTab, setActiveTab] = useState<'catalog' | 'wallet' | 'desk'>('catalog');
  const [categoryFilter, setCategoryFilter] = useState<'all' | RewardCategory>('all');
  const [redemptions, setRedemptions] = useState<RedemptionRecord[]>(loadRedemptions);
  const [customPerks, setCustomPerks] = useState<EcoRewardPerk[]>(loadCustomPerks);
  const [studentName, setStudentName] = useState<string>(user?.displayName || 'Campus Student');
  const [departmentCode, setDepartmentCode] = useState<DepartmentCode>('ENV');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RedemptionStatus>('all');
  const [selectedVoucher, setSelectedVoucher] = useState<RedemptionRecord | null>(null);
  const [voucherQrUrl, setVoucherQrUrl] = useState('');

  // Admin custom perk form
  const [showAddPerk, setShowAddPerk] = useState(false);
  const [newPerkTitle, setNewPerkTitle] = useState('');
  const [newPerkDesc, setNewPerkDesc] = useState('');
  const [newPerkCost, setNewPerkCost] = useState(100);
  const [newPerkVendor, setNewPerkVendor] = useState('Eco-Club Desk');
  const [newPerkCategory, setNewPerkCategory] = useState<RewardCategory>('campus_perk');
  const [newPerkStock, setNewPerkStock] = useState(15);

  useEffect(() => {
    try {
      window.localStorage.setItem(REDEMPTIONS_KEY, JSON.stringify(redemptions));
    } catch {
      // ignore quota errors
    }
  }, [redemptions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PERKS_KEY, JSON.stringify(customPerks));
    } catch {
      // ignore quota errors
    }
  }, [customPerks]);

  useEffect(() => {
    if (!selectedVoucher) {
      setVoucherQrUrl('');
      return;
    }
    let active = true;
    const payload = JSON.stringify({
      code: selectedVoucher.voucherCode,
      perk: selectedVoucher.perkTitle,
      holder: selectedVoucher.studentName,
      dept: selectedVoucher.departmentCode,
      status: selectedVoucher.status,
    });
    QRCode.toDataURL(payload, {
      width: 220,
      margin: 1,
      color: { dark: '#10201a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setVoucherQrUrl(url);
      })
      .catch(() => {
        if (active) setVoucherQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [selectedVoucher]);

  const powerDownBonus = useMemo(() => loadPowerDownBonusXp(), []);
  const allPerks = useMemo(() => [...SEED_PERKS, ...customPerks], [customPerks]);

  const spentXp = useMemo(
    () =>
      redemptions
        .filter((r) => r.status !== 'refunded')
        .reduce((s, r) => s + r.costXp, 0),
    [redemptions]
  );
  const totalEarnedXp = ecoProgress.xp + powerDownBonus.bonusXp;
  const availableXp = Math.max(0, totalEarnedXp - spentXp);
  const levelInfo = computeLevel(totalEarnedXp);

  const visiblePerks = useMemo(
    () =>
      categoryFilter === 'all'
        ? allPerks
        : allPerks.filter((p) => p.category === categoryFilter),
    [allPerks, categoryFilter]
  );

  const redeemedCountsByPerk = useMemo(() => {
    const map = new Map<string, number>();
    redemptions
      .filter((r) => r.status !== 'refunded')
      .forEach((r) => map.set(r.perkId, (map.get(r.perkId) || 0) + 1));
    return map;
  }, [redemptions]);

  const filteredDeskRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return redemptions.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.voucherCode.toLowerCase().includes(q) ||
        r.studentName.toLowerCase().includes(q) ||
        r.perkTitle.toLowerCase().includes(q) ||
        r.departmentCode.toLowerCase().includes(q)
      );
    });
  }, [redemptions, searchQuery, statusFilter]);

  const deskStats = useMemo(
    () => ({
      pending: redemptions.filter((r) => r.status === 'pending_desk').length,
      fulfilled: redemptions.filter((r) => r.status === 'fulfilled').length,
      refunded: redemptions.filter((r) => r.status === 'refunded').length,
      xpCirculated: redemptions
        .filter((r) => r.status === 'fulfilled')
        .reduce((s, r) => s + r.costXp, 0),
    }),
    [redemptions]
  );

  const canManageDesk = roleMode === 'manage';

  const handleRedeem = (perk: EcoRewardPerk) => {
    const claimed = redeemedCountsByPerk.get(perk.id) || 0;
    const remaining = perk.stock - claimed;
    if (remaining <= 0) {
      showToast('This reward is currently out of stock');
      return;
    }
    if (availableXp < perk.costXp) {
      showToast(`Need ${perk.costXp - availableXp} more Eco XP to redeem this perk`);
      return;
    }
    const cleanName = studentName.trim() || 'Campus Student';
    const record: RedemptionRecord = {
      id: `rdm-${Date.now()}`,
      voucherCode: makeVoucherCode(),
      perkId: perk.id,
      perkTitle: perk.title,
      vendorLocation: perk.vendorLocation,
      costXp: perk.costXp,
      studentName: cleanName,
      departmentCode,
      status: 'pending_desk',
      requestedAt: new Date().toISOString(),
    };
    setRedemptions((prev) => [record, ...prev]);
    setSelectedVoucher(record);
    showToast(`Voucher ${record.voucherCode} issued! Show it at ${perk.vendorLocation}.`);
  };

  const handleUpdateRedemption = (id: string, nextStatus: 'fulfilled' | 'refunded') => {
    if (!canManageDesk) {
      showToast('Switch to Admin mode to approve or refund vouchers');
      return;
    }
    setRedemptions((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              status: nextStatus,
              reviewedBy: user?.displayName || 'Faculty Admin',
              reviewedAt: new Date().toISOString(),
            }
          : r
      )
    );
    if (selectedVoucher?.id === id) {
      setSelectedVoucher((prev) => (prev ? { ...prev, status: nextStatus } : null));
    }
    showToast(
      nextStatus === 'fulfilled'
        ? 'Voucher marked as fulfilled'
        : 'Voucher rejected and Eco XP refunded'
    );
  };

  const handleAddCustomPerk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageDesk || !newPerkTitle.trim()) return;
    const perk: EcoRewardPerk = {
      id: `custom-${Date.now()}`,
      title: newPerkTitle.trim(),
      description: newPerkDesc.trim() || 'Campus sustainability reward.',
      costXp: Math.max(10, Number(newPerkCost) || 50),
      category: newPerkCategory,
      vendorLocation: newPerkVendor.trim() || 'Eco-Club Desk',
      stock: Math.max(1, Number(newPerkStock) || 10),
    };
    setCustomPerks((prev) => [perk, ...prev]);
    setNewPerkTitle('');
    setNewPerkDesc('');
    setShowAddPerk(false);
    showToast(`Added custom reward: ${perk.title}`);
  };

  const handleExportLedgerCsv = () => {
    const headers = ['VoucherCode', 'Perk', 'Student', 'Department', 'XP', 'Status', 'RequestedAt', 'ReviewedBy'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = redemptions.map((r) =>
      [
        esc(r.voucherCode),
        esc(r.perkTitle),
        esc(r.studentName),
        esc(r.departmentCode),
        r.costXp,
        esc(r.status),
        esc(r.requestedAt),
        esc(r.reviewedBy || ''),
      ].join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earthlytics-eco-rewards-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported redemption ledger CSV');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#52635b] mb-1">
            <Gift className="w-3.5 h-3.5 text-[#1b4d3a]" />
            <span>Campus Sustainability Incentives</span>
          </div>
          <h1 className="text-2xl font-bold text-[#10201a]">
            Student Eco-Rewards &amp; Redemption Desk
          </h1>
          <p className="text-sm text-[#52635b] mt-0.5">
            Convert earned Eco XP and Power-Down Challenge wins into verifiable campus vouchers, print credits, and green badges.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-[#d9e2dc] rounded-xl p-1">
          {(
            [
              { id: 'catalog', label: 'Rewards Catalog' },
              { id: 'wallet', label: `My Vouchers (${redemptions.length})` },
              { id: 'desk', label: `Redemption Desk (${deskStats.pending})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === t.id
                  ? 'bg-[#10201a] text-[#facc15]'
                  : 'text-[#52635b] hover:text-[#10201a]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Wallet Hero Band */}
      <section className="bg-[#10201a] text-white rounded-2xl p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-[#9db0a5]">
            Available Eco XP
          </div>
          <div className="font-mono-tabular text-4xl font-bold text-[#facc15] mt-1">
            {availableXp.toLocaleString()}
          </div>
          <div className="text-xs text-[#d9e2dc] mt-1">
            Earned {totalEarnedXp} · Redeemed {spentXp}
          </div>
        </div>

        <div>
          <div className="text-[11px] uppercase tracking-wider text-[#9db0a5]">
            Rank &amp; Streak
          </div>
          <div className="text-lg font-bold text-white mt-1.5 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#facc15]" />
            Lv.{levelInfo.level} {levelInfo.title}
          </div>
          <div className="text-xs text-[#d9e2dc] mt-1">
            {ecoProgress.streakDays}-day streak · {powerDownBonus.runs} Power-Down bonus{powerDownBonus.runs === 1 ? '' : 'es'} (+{powerDownBonus.bonusXp} XP)
          </div>
        </div>

        <div>
          <label htmlFor="er-student" className="block text-[11px] uppercase tracking-wider text-[#9db0a5] mb-1">
            Voucher Holder
          </label>
          <input
            id="er-student"
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Your full name"
            className="w-full px-3 py-2 text-xs rounded-lg bg-white/10 border border-white/15 text-white placeholder:text-white/50"
          />
        </div>

        <div>
          <label htmlFor="er-dept" className="block text-[11px] uppercase tracking-wider text-[#9db0a5] mb-1">
            Department Team
          </label>
          <select
            id="er-dept"
            value={departmentCode}
            onChange={(e) => setDepartmentCode(e.target.value as DepartmentCode)}
            className="w-full px-3 py-2 text-xs rounded-lg bg-white/10 border border-white/15 text-white"
          >
            {departments.map((d) => (
              <option key={d.code} value={d.code} className="text-[#10201a]">
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* TAB 1: Catalog */}
      {activeTab === 'catalog' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'canteen', 'academic', 'merch', 'campus_perk'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                      : 'bg-white text-[#52635b] border-[#d9e2dc] hover:border-[#1b4d3a]'
                  }`}
                >
                  {cat === 'all' ? 'All Perks' : CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {canManageDesk && (
              <button
                type="button"
                onClick={() => setShowAddPerk((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-white text-xs font-semibold hover:bg-[#143b2c] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Campus Perk
              </button>
            )}
          </div>

          {showAddPerk && canManageDesk && (
            <form
              onSubmit={handleAddCustomPerk}
              className="bg-white border border-[#1b4d3a]/40 rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3"
            >
              <input
                type="text"
                required
                placeholder="Reward title"
                value={newPerkTitle}
                onChange={(e) => setNewPerkTitle(e.target.value)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <input
                type="text"
                placeholder="Redemption location"
                value={newPerkVendor}
                onChange={(e) => setNewPerkVendor(e.target.value)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              />
              <select
                value={newPerkCategory}
                onChange={(e) => setNewPerkCategory(e.target.value as RewardCategory)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
              >
                {(Object.keys(CATEGORY_LABELS) as RewardCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Short description"
                value={newPerkDesc}
                onChange={(e) => setNewPerkDesc(e.target.value)}
                className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg sm:col-span-2 lg:col-span-1"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={10}
                  value={newPerkCost}
                  onChange={(e) => setNewPerkCost(Number(e.target.value))}
                  aria-label="XP Cost"
                  placeholder="XP"
                  className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
                <input
                  type="number"
                  min={1}
                  value={newPerkStock}
                  onChange={(e) => setNewPerkStock(Number(e.target.value))}
                  aria-label="Stock"
                  placeholder="Stock"
                  className="px-3 py-2 text-xs font-mono-tabular bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#10201a] text-[#facc15] text-xs font-bold cursor-pointer"
                >
                  Save Perk
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddPerk(false)}
                  className="px-3 py-2 rounded-lg border border-[#d9e2dc] text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {visiblePerks.map((perk) => {
              const claimed = redeemedCountsByPerk.get(perk.id) || 0;
              const remaining = Math.max(0, perk.stock - claimed);
              const affordable = availableXp >= perk.costXp && remaining > 0;
              return (
                <article
                  key={perk.id}
                  className="bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-[#1b4d3a] uppercase tracking-wide">
                        {CATEGORY_LABELS[perk.category]}
                      </span>
                      <span className="font-mono-tabular text-[#52635b]">
                        {remaining} left
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-[#10201a] leading-snug">
                      {perk.title}
                    </h2>
                    <p className="text-xs text-[#52635b] leading-relaxed">
                      {perk.description}
                    </p>
                    <div className="text-[11px] text-[#7c8f85] pt-1">
                      Pickup: {perk.vendorLocation}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#edf2ee] flex items-center justify-between gap-2">
                    <div className="font-mono-tabular text-base font-bold text-[#10201a]">
                      {perk.costXp} <span className="text-[11px] font-medium text-[#52635b]">XP</span>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => handleRedeem(perk)}
                      className="px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold hover:bg-[#143b2c] disabled:bg-[#e5ece8] disabled:text-[#7c8f85] cursor-pointer disabled:cursor-not-allowed"
                    >
                      {remaining === 0 ? 'Sold Out' : affordable ? 'Redeem' : 'Low XP'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: My Vouchers */}
      {activeTab === 'wallet' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#10201a] flex items-center gap-2">
              <Ticket className="w-4 h-4 text-[#1b4d3a]" /> Issued Eco Vouchers
            </h2>
            {redemptions.length === 0 ? (
              <p className="text-xs text-[#52635b] py-10 text-center">
                You have not redeemed any rewards yet. Visit the Rewards Catalog to claim your first campus perk.
              </p>
            ) : (
              <div className="divide-y divide-[#edf2ee]">
                {redemptions.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedVoucher(r)}
                    className={`w-full text-left py-3 px-2 rounded-lg flex flex-wrap items-center justify-between gap-2 hover:bg-[#f6f8f5] cursor-pointer ${
                      selectedVoucher?.id === r.id ? 'bg-[#f1f7f3]' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#10201a]">{r.perkTitle}</div>
                      <div className="text-[11px] text-[#52635b] font-mono-tabular mt-0.5">
                        {r.voucherCode} · {r.studentName} ({r.departmentCode}) · {r.costXp} XP
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wide ${
                        r.status === 'fulfilled'
                          ? 'text-[#1b4d3a]'
                          : r.status === 'refunded'
                            ? 'text-[#a63d32]'
                            : 'text-[#d99b26]'
                      }`}
                    >
                      {r.status === 'pending_desk' ? 'Ready at Desk' : r.status}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-white border border-[#d9e2dc] rounded-xl p-5 flex flex-col items-center justify-center text-center gap-3">
            {selectedVoucher ? (
              <>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a]">
                  Verifiable Campus Voucher
                </div>
                <div className="font-mono-tabular text-xl font-bold text-[#10201a]">
                  {selectedVoucher.voucherCode}
                </div>
                {voucherQrUrl && (
                  <img
                    src={voucherQrUrl}
                    alt={`QR voucher ${selectedVoucher.voucherCode}`}
                    className="w-44 h-44 border border-[#d9e2dc] rounded-xl p-2 bg-white"
                  />
                )}
                <div className="text-sm font-bold text-[#10201a]">{selectedVoucher.perkTitle}</div>
                <div className="text-xs text-[#52635b]">
                  {selectedVoucher.studentName} · {selectedVoucher.departmentCode} · {selectedVoucher.vendorLocation}
                </div>
                <div className="text-[11px] text-[#7c8f85]">
                  Present this QR code at the desk to mark fulfilled.
                </div>
              </>
            ) : (
              <div className="py-10 space-y-2 text-[#52635b]">
                <Sparkles className="w-6 h-6 mx-auto text-[#1b4d3a]" />
                <div className="text-xs font-semibold text-[#10201a]">Select a voucher to display its QR</div>
                <p className="text-[11px]">Show the code at the canteen, library, or Eco-Club desk.</p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: Admin / Faculty Redemption Desk */}
      {activeTab === 'desk' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">Pending Verification</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#d99b26] mt-0.5">
                {deskStats.pending}
              </div>
            </div>
            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">Fulfilled Vouchers</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-0.5">
                {deskStats.fulfilled}
              </div>
            </div>
            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">Refunded</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#a63d32] mt-0.5">
                {deskStats.refunded}
              </div>
            </div>
            <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
              <div className="text-xs text-[#52635b]">XP Fulfilled</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#10201a] mt-0.5">
                {deskStats.xpCirculated.toLocaleString()}
              </div>
            </div>
          </div>

          <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-[#7c8f85] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search code, student, dept..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | RedemptionStatus)}
                  className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending_desk">Pending</option>
                  <option value="fulfilled">Fulfilled</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleExportLedgerCsv}
                disabled={redemptions.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d9e2dc] text-xs font-semibold hover:border-[#1b4d3a] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export Ledger CSV
              </button>
            </div>

            {!canManageDesk && (
              <div className="text-xs text-[#52635b] bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg px-3.5 py-2.5">
                Viewing in read-only mode. Switch to <strong>Admin</strong> mode to fulfill or refund student vouchers.
              </div>
            )}

            {filteredDeskRecords.length === 0 ? (
              <p className="text-xs text-[#52635b] py-8 text-center">
                No voucher requests match your filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#d9e2dc] text-[#52635b]">
                      <th className="py-2 pr-3 font-semibold">Code</th>
                      <th className="py-2 pr-3 font-semibold">Reward</th>
                      <th className="py-2 pr-3 font-semibold">Student</th>
                      <th className="py-2 pr-3 font-semibold">XP</th>
                      <th className="py-2 pr-3 font-semibold">Status</th>
                      <th className="py-2 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf2ee]">
                    {filteredDeskRecords.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-3 font-mono-tabular font-bold text-[#10201a] whitespace-nowrap">
                          {r.voucherCode}
                        </td>
                        <td className="py-2.5 pr-3 text-[#10201a]">{r.perkTitle}</td>
                        <td className="py-2.5 pr-3 text-[#52635b] whitespace-nowrap">
                          {r.studentName} ({r.departmentCode})
                        </td>
                        <td className="py-2.5 pr-3 font-mono-tabular text-[#10201a]">
                          {r.costXp}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold uppercase text-[10px]">
                          <span
                            className={
                              r.status === 'fulfilled'
                                ? 'text-[#1b4d3a]'
                                : r.status === 'refunded'
                                  ? 'text-[#a63d32]'
                                  : 'text-[#d99b26]'
                            }
                          >
                            {r.status === 'pending_desk' ? 'Pending' : r.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {r.status === 'pending_desk' && canManageDesk ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleUpdateRedemption(r.id, 'fulfilled')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1b4d3a] text-[#facc15] text-[11px] font-bold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" /> Fulfill
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateRedemption(r.id, 'refunded')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#a63d32]/40 text-[#a63d32] text-[11px] font-semibold cursor-pointer"
                              >
                                <XCircle className="w-3 h-3" /> Refund
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#7c8f85]">
                              {r.reviewedBy ? `By ${r.reviewedBy}` : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Department XP Standing Strip */}
      <section className="bg-white border border-[#d9e2dc] rounded-xl p-5">
        <div className="text-xs font-bold text-[#10201a] mb-3">
          Department Sustainability Points Standings
        </div>
        <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[...departmentLeaderboard]
            .sort((a, b) => b.livePoints - a.livePoints)
            .map((dept, i) => (
              <div
                key={dept.code}
                className="p-3 rounded-lg bg-[#f6f8f5] border border-[#edf2ee] text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#10201a]">{dept.code}</span>
                  <span className="font-mono-tabular text-[10px] text-[#52635b]">#{i + 1}</span>
                </div>
                <div className="font-mono-tabular text-sm font-bold text-[#1b4d3a] mt-1">
                  {dept.livePoints.toLocaleString()} pts
                </div>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}
