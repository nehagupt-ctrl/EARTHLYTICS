import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Droplets,
  Lightbulb,
  Loader2,
  Trash2,
  Wind,
} from 'lucide-react';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { getSpotIssueMeta } from '../lib/campusExperience';
import { prepareEvidenceFile } from '../lib/evidenceStorage';
import { EarthPopupFrame } from './EarthPopupFrame';
import type { SpotIssueType } from '../types/earthlytics';

const ISSUE_CARDS: Array<{
  type: SpotIssueType;
  labelKey: 'spot.issue.ac_left_on' | 'spot.issue.water_leak' | 'spot.issue.lights_empty_room' | 'spot.issue.waste_overflow';
  icon: typeof Wind;
  accent: string;
}> = [
  { type: 'ac_left_on', labelKey: 'spot.issue.ac_left_on', icon: Wind, accent: 'text-[#d97706] bg-[#fef3c7] border-[#f59e0b]/60' },
  { type: 'water_leak', labelKey: 'spot.issue.water_leak', icon: Droplets, accent: 'text-[#0369a1] bg-[#e0f2fe] border-[#38bdf8]/60' },
  { type: 'lights_empty_room', labelKey: 'spot.issue.lights_empty_room', icon: Lightbulb, accent: 'text-[#ca8a04] bg-[#fef9c3] border-[#facc15]/60' },
  { type: 'waste_overflow', labelKey: 'spot.issue.waste_overflow', icon: Trash2, accent: 'text-[#15803d] bg-[#dcfce7] border-[#4ade80]/60' },
];

export function QuickSpotModal() {
  const {
    buildings,
    spotIssues,
    spotModalOpen,
    setSpotModalOpen,
    spotPresetBuildingId,
    reportSpotIssue,
    resolveSpotIssue,
    t,
  } = useEarthlytics();

  const nonConcept = useMemo(() => buildings.filter((b) => !b.isConcept), [buildings]);
  const [tab, setTab] = useState<'report' | 'open'>('report');
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(() => spotPresetBuildingId || nonConcept[0]?.id || 'cpl');
  const [selectedIssue, setSelectedIssue] = useState<SpotIssueType | null>(null);
  const [locationHint, setLocationHint] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (spotModalOpen && spotPresetBuildingId) {
      setSelectedBuildingId(spotPresetBuildingId);
      setTab('report');
    }
  }, [spotModalOpen, spotPresetBuildingId]);

  if (!spotModalOpen) return null;

  const openSpots = spotIssues.filter((s) => s.status === 'open');
  const fixedSpots = spotIssues.filter((s) => s.status === 'fixed').slice(0, 6);

  const openCountByBuilding = new Map<string, number>();
  for (const s of openSpots) {
    openCountByBuilding.set(s.buildingId, (openCountByBuilding.get(s.buildingId) ?? 0) + 1);
  }

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreparingPhoto(true);
    try {
      const prepared = await prepareEvidenceFile(file);
      setPhotoDataUrl(prepared.dataUrl);
      setPhotoName(prepared.fileName);
    } catch {
      setPhotoDataUrl(undefined);
      setPhotoName(null);
    } finally {
      setPreparingPhoto(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedBuildingId || !selectedIssue) return;
    setSubmitting(true);
    try {
      await reportSpotIssue({
        buildingId: selectedBuildingId,
        issueType: selectedIssue,
        locationHint,
        photoDataUrl,
      });
      setSelectedIssue(null);
      setLocationHint('');
      setPhotoDataUrl(undefined);
      setPhotoName(null);
      setTab('open');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <EarthPopupFrame
      kicker="2-TAP CAMPUS ACTION"
      title={t('spot.title')}
      subtitle={t('spot.subtitle')}
      icon={<AlertCircle className="w-5 h-5" />}
      onClose={() => setSpotModalOpen(false)}
      closeLabel={t('common.close')}
      maxWidthClass="max-w-2xl"
      bodyClassName="p-0 flex flex-col overflow-hidden"
    >
      {/* Tab Switcher */}
      <div className="px-5 py-3 bg-[#edf3ee] border-b border-[#c9d7cd] flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('report')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'report' ? 'bg-[#1b4d3a] text-[#facc15]' : 'bg-white text-[#10201a] border border-[#c9d7cd]'
          }`}
        >
          {t('spot.reportTab')}
        </button>
        <button
          type="button"
          onClick={() => setTab('open')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'open' ? 'bg-[#1b4d3a] text-[#facc15]' : 'bg-white text-[#10201a] border border-[#c9d7cd]'
          }`}
        >
          {t('spot.openTab')} (<span className="font-mono-tabular">{openSpots.length}</span>)
        </button>
      </div>

      <div className="p-5 overflow-y-auto space-y-5 max-h-[72vh]">
        {tab === 'report' ? (
          <>
            {/* Tap 1: Pick Building */}
            <div>
              <div className="text-xs font-bold text-[#10201a] mb-2">{t('spot.step1')}</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {nonConcept.map((b) => {
                  const selected = selectedBuildingId === b.id;
                  const count = openCountByBuilding.get(b.id) ?? 0;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBuildingId(b.id)}
                      className={`relative px-2.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#1b4d3a] text-white border-[#10201a]'
                          : 'bg-white text-[#10201a] border-[#c9d7cd] hover:border-[#1b4d3a]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`font-pixel-ui text-[10px] font-bold ${selected ? 'text-[#facc15]' : 'text-[#1b4d3a]'}`}>
                          {b.code}
                        </span>
                        {count > 0 && (
                          <span className="font-mono-tabular text-[10px] font-bold text-[#dc2626] bg-[#fee2e2] px-1.5 rounded">
                            {count}
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] truncate mt-0.5 ${selected ? 'text-[#e2ece5]' : 'text-[#52635b]'}`}>
                        {b.shortName}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tap 2: Pick Issue */}
            <div>
              <div className="text-xs font-bold text-[#10201a] mb-2">{t('spot.step2')}</div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {ISSUE_CARDS.map((card) => {
                  const Icon = card.icon;
                  const active = selectedIssue === card.type;
                  return (
                    <button
                      key={card.type}
                      type="button"
                      onClick={() => setSelectedIssue(card.type)}
                      className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#1b4d3a] bg-[#e6f3ea] shadow-sm'
                          : 'border-[#d9e2dc] bg-white hover:border-[#84a98c]'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${card.accent}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[#10201a]">{t(card.labelKey)}</div>
                        <div className="text-[11px] text-[#52635b]">
                          {getSpotIssueMeta(card.type).urgency === 'high' ? 'High savings priority' : 'Quick conservation win'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Note + Photo */}
            <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
              <div>
                <label htmlFor="spot-hint" className="block text-xs font-semibold text-[#52635b] mb-1">
                  Room / Floor (optional)
                </label>
                <input
                  id="spot-hint"
                  type="text"
                  maxLength={140}
                  value={locationHint}
                  onChange={(e) => setLocationHint(e.target.value)}
                  placeholder={t('spot.hintPlaceholder')}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#c9d7cd] rounded-lg text-[#10201a]"
                />
              </div>
              <div>
                <label
                  htmlFor="spot-photo"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#c9d7cd] rounded-lg hover:border-[#1b4d3a] text-[#10201a] cursor-pointer"
                >
                  {preparingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5 text-[#1b4d3a]" />}
                  {photoName ? 'Photo Ready' : 'Add Photo'}
                </label>
                <input
                  id="spot-photo"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePhotoSelect(e)}
                  className="sr-only"
                />
              </div>
            </div>

            {photoDataUrl && (
              <div className="flex items-center gap-3 p-2.5 rounded-lg bg-white border border-[#c9d7cd]">
                <img src={photoDataUrl} alt="Spot issue preview" className="w-12 h-12 rounded object-cover border border-[#d9e2dc]" />
                <div className="text-xs text-[#1b4d3a] font-medium truncate flex-1">{photoName}</div>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(undefined);
                    setPhotoName(null);
                  }}
                  className="text-xs text-[#a63d32] font-semibold cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!selectedIssue || submitting}
              onClick={() => void handleSubmit()}
              className="w-full py-3 rounded-xl bg-[#e6ad3a] hover:bg-[#f0ba4b] disabled:opacity-45 text-[#10201a] font-pixel-ui text-xs font-bold border border-[#7d5a12] shadow-[0_2px_0_#7d5a12] transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting...' : t('spot.submit')}
            </button>
          </>
        ) : (
          <div className="space-y-4">
            {openSpots.length === 0 ? (
              <div className="p-6 rounded-xl bg-white border border-[#d9e2dc] text-center text-xs text-[#52635b]">
                {t('spot.noneOpen')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {openSpots.map((spot) => {
                  const meta = getSpotIssueMeta(spot.issueType);
                  return (
                    <div
                      key={spot.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-[#e5c1be]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {spot.photoDataUrl && (
                          <img
                            src={spot.photoDataUrl}
                            alt={`Spot ${spot.buildingCode}`}
                            className="w-11 h-11 rounded object-cover border border-[#d9e2dc] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-bold text-[#10201a]">
                            <span className="font-pixel-ui text-[10px] text-[#a63d32]">{spot.buildingCode}</span>
                            <span>·</span>
                            <span>{t(`spot.issue.${spot.issueType}` as const)}</span>
                          </div>
                          <div className="text-xs text-[#52635b] truncate mt-0.5">
                            {spot.locationHint || `${meta.resource} alert`} · by {spot.reportedByName}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void resolveSpotIssue(spot.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b4d3a] hover:bg-[#143b2c] text-white text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#86efac]" />
                        {t('spot.markFixed')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {fixedSpots.length > 0 && (
              <div className="pt-2 border-t border-[#c9d7cd]">
                <div className="text-[11px] font-bold text-[#52635b] mb-2">Recently Fixed</div>
                <div className="space-y-1.5">
                  {fixedSpots.map((spot) => (
                    <div
                      key={spot.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/75 border border-[#d9e2dc] text-xs text-[#52635b]"
                    >
                      <span>
                        <strong className="text-[#1b4d3a]">{spot.buildingCode}</strong> · {t(`spot.issue.${spot.issueType}` as const)}
                      </span>
                      <span className="text-[11px] text-[#1b4d3a] font-semibold">
                        Fixed {spot.fixedByName ? `by ${spot.fixedByName}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </EarthPopupFrame>
  );
}
