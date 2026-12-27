import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cloud,
  Cpu,
  Leaf,
  Loader2,
  Recycle,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { saveWasteScanCloud, subscribeUserWasteScans } from '../../lib/cloudSync';

type WasteStreamId = 'wet_compost' | 'dry_recyclable' | 'e_waste' | 'hazardous_reject';

interface WasteClassificationResult {
  itemName: string;
  stream: WasteStreamId;
  binLabel: string;
  confidence: 'high' | 'medium' | 'low';
  prepTip: string;
  whyItMatters: string;
}

interface ScanHistoryEntry extends WasteClassificationResult {
  id: string;
  scannedAt: string;
  xpAwarded: number;
}

const STREAM_META: Record<
  WasteStreamId,
  {
    title: string;
    colorClass: string;
    badgeClass: string;
    borderClass: string;
    examples: string;
    icon: typeof Leaf;
  }
> = {
  wet_compost: {
    title: 'Wet Compost',
    colorClass: 'bg-[#e6f5ec] text-[#14532d]',
    badgeClass: 'bg-[#16a34a] text-white',
    borderClass: 'border-[#16a34a]',
    examples: 'Food scraps, fruit peels, coffee grounds, soiled paper napkins',
    icon: Leaf,
  },
  dry_recyclable: {
    title: 'Dry Recyclable',
    colorClass: 'bg-[#e0f2fe] text-[#0c4a6e]',
    badgeClass: 'bg-[#0284c7] text-white',
    borderClass: 'border-[#0284c7]',
    examples: 'Clean PET bottles, cans, notebooks, cardboard, rinsed cartons',
    icon: Recycle,
  },
  e_waste: {
    title: 'E-Waste',
    colorClass: 'bg-[#fef3c7] text-[#78350f]',
    badgeClass: 'bg-[#d97706] text-white',
    borderClass: 'border-[#d97706]',
    examples: 'Batteries, chargers, USB cables, LED bulbs, earphones, PCBs',
    icon: Cpu,
  },
  hazardous_reject: {
    title: 'Hazardous / Reject',
    colorClass: 'bg-[#fee2e2] text-[#7f1d1d]',
    badgeClass: 'bg-[#dc2626] text-white',
    borderClass: 'border-[#dc2626]',
    examples: 'Lab chemicals, multi-layer foil wrappers, sanitary waste, broken glass',
    icon: AlertTriangle,
  },
};

const HISTORY_KEY = 'earthlytics_waste_sort_history_v1';

function loadHistory(): ScanHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ScanHistoryEntry[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function WasteSnapSorterPanel() {
  const { showToast, user } = useEarthlytics();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [base64Data, setBase64Data] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WasteClassificationResult | null>(null);
  const [history, setHistory] = useState<ScanHistoryEntry[]>(() => loadHistory());
  const [cloudSynced, setCloudSynced] = useState(false);

  useEffect(() => {
    if (!user) {
      setCloudSynced(false);
      return;
    }
    const unsub = subscribeUserWasteScans((scans) => {
      if (scans.length > 0) {
        setHistory(scans);
        try {
          window.localStorage.setItem(HISTORY_KEY, JSON.stringify(scans));
        } catch {
          // Ignore storage errors
        }
      }
      setCloudSynced(true);
    });
    return () => {
      unsub?.();
    };
  }, [user]);

  const totalSorterXp = history.reduce((sum, item) => sum + item.xpAwarded, 0);

  const handleFileSelected = (file: File | null) => {
    if (!file) return;
    setError(null);
    setResult(null);

    const allowed: Array<'image/jpeg' | 'image/png' | 'image/webp'> = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];
    if (!allowed.includes(file.type as 'image/jpeg' | 'image/png' | 'image/webp')) {
      setError('Please pick a JPEG, PNG, or WebP photo.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return;
      setPreviewUrl(dataUrl);
      setMimeType(file.type as 'image/jpeg' | 'image/png' | 'image/webp');
      setBase64Data(dataUrl.slice(commaIdx + 1));
    };
    reader.readAsDataURL(file);
  };

  const classifyPhoto = async () => {
    if (!base64Data) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/classify-waste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mimeType, dataBase64: base64Data }),
      });
      const json = (await res.json()) as {
        result?: WasteClassificationResult;
        xpAwarded?: number;
        error?: string;
      };
      if (!res.ok || !json.result) {
        setError(json.error || 'Could not identify this waste item right now.');
        return;
      }

      const xp = json.xpAwarded ?? 15;
      setResult(json.result);
      const entry: ScanHistoryEntry = {
        ...json.result,
        id: `${Date.now()}`,
        scannedAt: new Date().toISOString(),
        xpAwarded: xp,
      };
      const nextHistory = [entry, ...history].slice(0, 12);
      setHistory(nextHistory);
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
      } catch {
        // Ignore storage errors
      }
      void saveWasteScanCloud(entry)
        .then((ok) => {
          if (ok) setCloudSynced(true);
        })
        .catch(() => {
          // Local copy remains saved when offline/unverified
        });
      showToast(`Sorted into ${json.result.binLabel}! +${xp} EcoHub XP`);
    } catch {
      setError('Network error reaching Snap-to-Sort AI. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Snap-to-Sort AI Waste Helper (&ldquo;Which Bin?&rdquo;)</h1>
          <p className="text-xs text-[#52635b] mt-1">
            Snap a photo of any cup, wrapper, battery, or lab item to route it into ABBS&apos;s 4 campus waste streams.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#10201a] text-[#facc15] font-mono-tabular text-xs font-bold border border-[#facc15]/40">
          <Sparkles className="w-4 h-4" />
          {totalSorterXp} Sorter XP earned · {history.length} scans
        </div>
      </div>

      {/* 4 Campus Streams Reference Guide */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(STREAM_META) as WasteStreamId[]).map((streamId) => {
          const meta = STREAM_META[streamId];
          const Icon = meta.icon;
          const isMatched = result?.stream === streamId;
          return (
            <div
              key={streamId}
              className={`rounded-xl border-2 p-3.5 transition-all ${meta.colorClass} ${
                isMatched ? `${meta.borderClass} ring-4 ring-[#facc15]/60` : 'border-transparent'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded-md ${meta.badgeClass}`}>
                  <Icon className="w-3.5 h-3.5" />
                  {meta.title}
                </span>
                {isMatched && <CheckCircle2 className="w-4 h-4 text-[#10201a]" />}
              </div>
              <p className="text-[11px] mt-2 leading-snug opacity-90">{meta.examples}</p>
            </div>
          );
        })}
      </div>

      {/* Upload & Classification Workspace */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#d9e2dc] rounded-2xl p-5 space-y-4">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
          />

          {previewUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-[#d9e2dc] bg-[#10201a] aspect-video flex items-center justify-center">
              <img src={previewUrl} alt="Item to sort" className="w-full h-full object-contain" />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full aspect-video rounded-xl border-2 border-dashed border-[#b9d7c5] bg-[#f6f8f5] hover:border-[#1b4d3a] flex flex-col items-center justify-center gap-2 p-6 text-center cursor-pointer transition-colors"
            >
              <div className="w-12 h-12 rounded-xl bg-[#1b4d3a] text-[#facc15] flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-[#10201a]">Tap to Snap or Upload Photo</div>
              <div className="text-xs text-[#52635b]">JPEG, PNG, or WebP · cups, wrappers, batteries, lab items</div>
            </button>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {previewUrl ? 'Change Photo' : 'Choose Photo'}
            </button>

            <button
              type="button"
              onClick={() => void classifyPhoto()}
              disabled={!base64Data || loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {loading ? 'Identifying...' : 'Identify Bin'}
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-[#fdf3f2] border border-[#f5c2c0] p-3 text-xs text-[#a63d32]">
              {error}
            </div>
          )}
        </div>

        {/* Result & Recent Scans */}
        <div className="bg-white border border-[#d9e2dc] rounded-2xl p-5 flex flex-col justify-between gap-4">
          {result ? (
            <div className="space-y-4">
              <div className={`rounded-xl border-2 p-4 ${STREAM_META[result.stream].colorClass} ${STREAM_META[result.stream].borderClass}`}>
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                  Recommended ABBS Bin
                </div>
                <div className="text-xl font-extrabold mt-0.5">{result.binLabel}</div>
                <div className="text-xs font-semibold mt-1">
                  Identified: {result.itemName} · Confidence: {result.confidence}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="rounded-xl bg-[#f6f8f5] border border-[#d9e2dc] p-3.5">
                  <div className="text-[11px] font-bold text-[#1b4d3a] uppercase">Prep Tip Before Binning</div>
                  <p className="text-xs text-[#10201a] mt-1 leading-relaxed">{result.prepTip}</p>
                </div>
                <div className="rounded-xl bg-[#fef9e7] border border-[#f5e3a3] p-3.5">
                  <div className="text-[11px] font-bold text-[#9a6700] uppercase">Why It Matters</div>
                  <p className="text-xs text-[#3b5146] mt-1 leading-relaxed">{result.whyItMatters}</p>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1b4d3a]">
                <CheckCircle2 className="w-4 h-4 text-[#16a34a]" />
                +15 EcoHub XP {cloudSynced ? 'synced to cloud' : 'saved on device'}
                {cloudSynced && <Cloud className="w-3.5 h-3.5 text-[#1b4d3a]" />}
              </div>
            </div>
          ) : (
            <div className="text-center py-8 space-y-2">
              <Recycle className="w-9 h-9 text-[#1b4d3a]/45 mx-auto" />
              <div className="text-sm font-bold text-[#10201a]">Ready to sort your item</div>
              <p className="text-xs text-[#52635b] max-w-sm mx-auto">
                Take a close-up photo of any item on campus and tap <strong>Identify Bin</strong> to see the exact bin stream and prep instructions.
              </p>
            </div>
          )}

          {history.length > 0 && (
            <div className="border-t border-[#edf2ee] pt-3 space-y-2">
              <div className="text-[11px] font-bold text-[#52635b] uppercase tracking-wider">Recent Scans</div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {history.slice(0, 5).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-[#f6f8f5]"
                  >
                    <span className="font-semibold text-[#10201a] truncate">{h.itemName}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap ${STREAM_META[h.stream].badgeClass}`}>
                      {STREAM_META[h.stream].title}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
