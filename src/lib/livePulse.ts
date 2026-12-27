import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  doc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export type LivePulseType = 'pledge' | 'spot_lights' | 'spot_leak' | 'spot_waste';

export interface LivePulseEntry {
  id: string;
  type: LivePulseType;
  buildingCode: string;
  label: string;
  createdAtMs: number;
  source: 'cloud' | 'local';
}

const LOCAL_STORAGE_KEY = 'earthlytics_live_pulses_v1';
const BROADCAST_CHANNEL_NAME = 'earthlytics_live_pulse_v1';
const MAX_LOCAL_PULSES = 24;

export const PULSE_META: Record<
  LivePulseType,
  { title: string; shortLabel: string; colorHex: string; ringHex: number; emojiLabel: string }
> = {
  pledge: {
    title: 'Zero-Waste Pledge',
    shortLabel: 'Pledged Eco Action',
    colorHex: '#22c55e',
    ringHex: 0x22c55e,
    emojiLabel: 'Pledge',
  },
  spot_lights: {
    title: 'Lights/AC Left On',
    shortLabel: 'Flagged Lights/AC',
    colorHex: '#f59e0b',
    ringHex: 0xf59e0b,
    emojiLabel: 'Lights On',
  },
  spot_leak: {
    title: 'Water Leak Spotted',
    shortLabel: 'Spotted Leak',
    colorHex: '#0ea5e9',
    ringHex: 0x0ea5e9,
    emojiLabel: 'Leak',
  },
  spot_waste: {
    title: 'Bin / Waste Alert',
    shortLabel: 'Spotted Waste',
    colorHex: '#ef4444',
    ringHex: 0xef4444,
    emojiLabel: 'Waste',
  },
};

function sanitizePulseId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || `p-${Date.now()}`;
}

function readLocalPulses(): LivePulseEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LivePulseEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_LOCAL_PULSES);
  } catch {
    return [];
  }
}

function writeLocalPulses(entries: LivePulseEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_LOCAL_PULSES))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function mergePulses(a: LivePulseEntry[], b: LivePulseEntry[]): LivePulseEntry[] {
  const byId = new Map<string, LivePulseEntry>();
  for (const item of [...a, ...b]) {
    byId.set(item.id, item);
  }
  return [...byId.values()]
    .sort((x, y) => y.createdAtMs - x.createdAtMs)
    .slice(0, MAX_LOCAL_PULSES);
}

/**
 * Subscribe to real-time Spot & Pledge pulses from Firestore (public read, bounded to 20)
 * merged with instant BroadcastChannel/localStorage updates so guest viewers also get
 * responsive feedback inside the same session.
 */
export function subscribeLivePulses(
  onUpdate: (pulses: LivePulseEntry[], newest: LivePulseEntry | null) => void
): () => void {
  let localList: LivePulseEntry[] = readLocalPulses();
  let cloudList: LivePulseEntry[] = [];
  let lastSeenId: string | null = localList[0]?.id ?? null;

  const emit = (candidateNewest?: LivePulseEntry | null) => {
    const merged = mergePulses(cloudList, localList);
    let newest: LivePulseEntry | null = candidateNewest ?? null;
    if (!newest && merged[0] && merged[0].id !== lastSeenId) {
      newest = merged[0];
    }
    if (merged[0]) {
      lastSeenId = merged[0].id;
    }
    onUpdate(merged, newest);
  };

  // Emit initial local cache immediately
  emit(null);

  // Instant cross-tab broadcast for online demos
  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = (evt) => {
        const incoming = evt.data as LivePulseEntry | undefined;
        if (!incoming || !incoming.id || !incoming.type) return;
        localList = mergePulses([incoming], localList);
        writeLocalPulses(localList);
        emit(incoming);
      };
    } catch {
      bc = null;
    }
  }

  // Real-time Firestore listener (bounded with limit(20))
  let unsubFirestore: Unsubscribe | null = null;
  try {
    const q = query(
      collection(db, 'livePulses'),
      orderBy('createdAtMs', 'desc'),
      limit(20)
    );
    unsubFirestore = onSnapshot(
      q,
      (snap) => {
        const prevIds = new Set(cloudList.map((c) => c.id));
        const nextCloud: LivePulseEntry[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: String(data.id || d.id),
            type: (data.type as LivePulseType) || 'pledge',
            buildingCode: String(data.buildingCode || 'ADM').slice(0, 12),
            label: String(data.label || PULSE_META.pledge.title).slice(0, 80),
            createdAtMs: Number(data.createdAtMs) || Date.now(),
            source: 'cloud',
          };
        });
        const newlyAdded =
          prevIds.size > 0 ? nextCloud.find((item) => !prevIds.has(item.id)) ?? null : null;
        cloudList = nextCloud;
        emit(newlyAdded);
      },
      (err) => {
        console.warn('Live pulses cloud listener skipped:', err.message);
      }
    );
  } catch (err) {
    console.warn('Live pulses query setup skipped:', err);
  }

  return () => {
    if (bc) bc.close();
    if (unsubFirestore) unsubFirestore();
  };
}

export async function emitLivePulse(params: {
  type: LivePulseType;
  buildingCode: string;
  customLabel?: string;
}): Promise<{ entry: LivePulseEntry; syncedCloud: boolean }> {
  const meta = PULSE_META[params.type];
  const id = sanitizePulseId(`lp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const buildingCode = (params.buildingCode || 'ADM').replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 12) || 'ADM';
  const label = (params.customLabel || meta.title).slice(0, 80);
  const createdAtMs = Date.now();

  const localEntry: LivePulseEntry = {
    id,
    type: params.type,
    buildingCode,
    label,
    createdAtMs,
    source: 'local',
  };

  // Always update local cache & BroadcastChannel for zero-latency demo responsiveness
  const updatedLocal = mergePulses([localEntry], readLocalPulses());
  writeLocalPulses(updatedLocal);
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.postMessage(localEntry);
      bc.close();
    } catch {
      // Ignore broadcast errors
    }
  }

  // Persist globally to Firestore when signed in with a verified Google account
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { entry: localEntry, syncedCloud: false };
  }

  const path = `livePulses/${id}`;
  try {
    await setDoc(doc(db, 'livePulses', id), {
      id,
      type: params.type,
      buildingCode,
      label,
      createdAtMs,
      submittedByUid: user.uid,
      createdAt: serverTimestamp(),
    });
    return { entry: { ...localEntry, source: 'cloud' }, syncedCloud: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
