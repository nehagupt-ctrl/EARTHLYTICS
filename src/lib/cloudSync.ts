import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function getVerifiedUid(): string | null {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  return user.uid;
}

function sanitizeId(raw: string, maxLen = 64): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen) || `id-${Date.now()}`;
}

// ---------------------------------------------------------------------------
// 1. Floor Audit Checklists (/floorAudits/{buildingId})
// ---------------------------------------------------------------------------
export interface CloudFloorAuditDoc {
  buildingId: string;
  checkedKeys: string[];
  completedCount: number;
  totalCount: number;
  isPublic: boolean;
  updatedByUid: string;
}

export function subscribeBuildingFloorAudit(
  buildingId: string,
  onData: (checkedKeys: string[]) => void
): Unsubscribe | null {
  const safeId = sanitizeId(buildingId, 32);
  const path = `floorAudits/${safeId}`;
  try {
    return onSnapshot(
      doc(db, 'floorAudits', safeId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<CloudFloorAuditDoc>;
        if (Array.isArray(data.checkedKeys)) {
          onData(data.checkedKeys.filter((k): k is string => typeof k === 'string').slice(0, 120));
        }
      },
      (err) => {
        // Non-fatal offline/unauthenticated listener notice
        console.warn(`Floor audit sync skipped (${path}):`, err.message);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveBuildingFloorAuditCloud(params: {
  buildingId: string;
  checkedKeys: string[];
  totalCount: number;
}): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!uid) return false;
  const safeId = sanitizeId(params.buildingId, 32);
  const path = `floorAudits/${safeId}`;
  const boundedKeys = params.checkedKeys
    .map((k) => String(k).slice(0, 64))
    .slice(0, 120);
  try {
    await setDoc(doc(db, 'floorAudits', safeId), {
      buildingId: safeId,
      checkedKeys: boundedKeys,
      completedCount: Math.max(0, Math.min(500, boundedKeys.length)),
      totalCount: Math.max(1, Math.min(500, Math.round(params.totalCount))),
      isPublic: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// 2. Snap-to-Sort Waste Scans (/wasteScans/{scanId})
// ---------------------------------------------------------------------------
export interface CloudWasteScanEntry {
  id: string;
  itemName: string;
  stream: 'wet_compost' | 'dry_recyclable' | 'e_waste' | 'hazardous_reject';
  binLabel: string;
  confidence: 'high' | 'medium' | 'low';
  prepTip: string;
  whyItMatters: string;
  xpAwarded: number;
  scannedAt: string;
}

export function subscribeUserWasteScans(
  onData: (scans: CloudWasteScanEntry[]) => void
): Unsubscribe | null {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const path = 'wasteScans';
  try {
    const q = query(
      collection(db, 'wasteScans'),
      where('submittedByUid', '==', uid),
      limit(12)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items: CloudWasteScanEntry[] = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: String(data.id || d.id),
              itemName: String(data.itemName || 'Campus item'),
              stream: (data.stream as CloudWasteScanEntry['stream']) || 'dry_recyclable',
              binLabel: String(data.binLabel || 'Dry Recyclable'),
              confidence: (data.confidence as CloudWasteScanEntry['confidence']) || 'medium',
              prepTip: String(data.prepTip || ''),
              whyItMatters: String(data.whyItMatters || ''),
              xpAwarded: Number(data.xpAwarded) || 15,
              scannedAt: String(data.scannedAt || new Date().toISOString()),
            };
          })
          .sort((a, b) => b.scannedAt.localeCompare(a.scannedAt))
          .slice(0, 12);
        onData(items);
      },
      (err) => {
        console.warn('Waste scans sync skipped:', err.message);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWasteScanCloud(entry: CloudWasteScanEntry): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!uid) return false;
  const safeId = sanitizeId(`scan-${entry.id}`, 64);
  const path = `wasteScans/${safeId}`;
  try {
    await setDoc(doc(db, 'wasteScans', safeId), {
      id: safeId,
      itemName: entry.itemName.slice(0, 100),
      stream: entry.stream,
      binLabel: entry.binLabel.slice(0, 80),
      confidence: entry.confidence,
      prepTip: entry.prepTip.slice(0, 240),
      whyItMatters: entry.whyItMatters.slice(0, 240),
      xpAwarded: Math.max(0, Math.min(100, Math.round(entry.xpAwarded))),
      scannedAt: entry.scannedAt.slice(0, 40),
      submittedByUid: uid,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// 3. Zero-Waste Events (/zeroWasteEvents/{eventId})
// ---------------------------------------------------------------------------
export interface CloudZeroWasteEvent {
  id: string;
  name: string;
  category: 'Fest' | 'Placements' | 'NAAC Visit' | 'Seminar' | 'Sports';
  date: string;
  attendees: number;
  steelCutleryPct: number;
  plasticBottlesAvoided: number;
  wetDivertedKg: number;
  dryDivertedKg: number;
  rejectWasteKg: number;
  dgSurgeKwh: number;
  chillerSurgeKwh: number;
}

export function subscribeZeroWasteEvents(
  onData: (events: CloudZeroWasteEvent[]) => void
): Unsubscribe | null {
  const path = 'zeroWasteEvents';
  try {
    const q = query(
      collection(db, 'zeroWasteEvents'),
      where('isPublic', '==', true),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        const events = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: String(data.id || d.id),
              name: String(data.name || 'Campus Event'),
              category: (data.category as CloudZeroWasteEvent['category']) || 'Fest',
              date: String(data.date || '2026-12-27'),
              attendees: Number(data.attendees) || 100,
              steelCutleryPct: Number(data.steelCutleryPct) || 0,
              plasticBottlesAvoided: Number(data.plasticBottlesAvoided) || 0,
              wetDivertedKg: Number(data.wetDivertedKg) || 0,
              dryDivertedKg: Number(data.dryDivertedKg) || 0,
              rejectWasteKg: Number(data.rejectWasteKg) || 0,
              dgSurgeKwh: Number(data.dgSurgeKwh) || 0,
              chillerSurgeKwh: Number(data.chillerSurgeKwh) || 0,
            };
          })
          .sort((a, b) => b.date.localeCompare(a.date));
        onData(events);
      },
      (err) => {
        console.warn('Zero-waste events sync skipped:', err.message);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveZeroWasteEventCloud(ev: CloudZeroWasteEvent): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!uid) return false;
  const safeId = sanitizeId(ev.id, 64);
  const path = `zeroWasteEvents/${safeId}`;
  try {
    await setDoc(doc(db, 'zeroWasteEvents', safeId), {
      id: safeId,
      name: ev.name.slice(0, 120),
      category: ev.category,
      date: ev.date.slice(0, 10),
      attendees: Math.max(1, Math.min(50000, Math.round(ev.attendees))),
      steelCutleryPct: Math.max(0, Math.min(100, Math.round(ev.steelCutleryPct))),
      plasticBottlesAvoided: Math.max(0, Math.min(500000, Math.round(ev.plasticBottlesAvoided))),
      wetDivertedKg: Math.max(0, Math.min(100000, Number(ev.wetDivertedKg.toFixed(1)))),
      dryDivertedKg: Math.max(0, Math.min(100000, Number(ev.dryDivertedKg.toFixed(1)))),
      rejectWasteKg: Math.max(0, Math.min(100000, Number(ev.rejectWasteKg.toFixed(1)))),
      dgSurgeKwh: Math.max(0, Math.min(100000, Number(ev.dgSurgeKwh.toFixed(1)))),
      chillerSurgeKwh: Math.max(0, Math.min(100000, Number(ev.chillerSurgeKwh.toFixed(1)))),
      isPublic: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteZeroWasteEventCloud(eventId: string): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!uid) return false;
  const safeId = sanitizeId(eventId, 64);
  const path = `zeroWasteEvents/${safeId}`;
  try {
    await deleteDoc(doc(db, 'zeroWasteEvents', safeId));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// 4. After-Hours 8 PM Shutdown Sweep (/nightSweeps/{dateKey})
// ---------------------------------------------------------------------------
export function subscribeNightSweep(
  dateKey: string,
  onData: (checkedTokens: string[]) => void
): Unsubscribe | null {
  if (!auth.currentUser) return null;
  const safeKey = sanitizeId(dateKey, 20);
  const path = `nightSweeps/${safeKey}`;
  try {
    return onSnapshot(
      doc(db, 'nightSweeps', safeKey),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { checkedTokens?: unknown };
        if (Array.isArray(data.checkedTokens)) {
          onData(
            data.checkedTokens
              .filter((t): t is string => typeof t === 'string')
              .slice(0, 150)
          );
        }
      },
      (err) => {
        console.warn(`Night sweep sync skipped (${path}):`, err.message);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveNightSweepCloud(params: {
  dateKey: string;
  checkedTokens: string[];
  totalCount: number;
}): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!uid) return false;
  const safeKey = sanitizeId(params.dateKey, 20);
  const path = `nightSweeps/${safeKey}`;
  const boundedTokens = params.checkedTokens
    .map((t) => String(t).slice(0, 48))
    .slice(0, 150);
  try {
    await setDoc(doc(db, 'nightSweeps', safeKey), {
      dateKey: safeKey,
      checkedTokens: boundedTokens,
      completedCount: Math.max(0, Math.min(500, boundedTokens.length)),
      totalCount: Math.max(1, Math.min(500, Math.round(params.totalCount))),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
