import type { GeoTag, ResourceType } from '../types/earthlytics';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface OfflineFieldSubmission {
  queueId: string;
  buildingId: string;
  buildingCode: string;
  resource: ResourceType;
  month: string;
  value: number;
  unit: 'kWh' | 'kL' | 'kg';
  notes: string;
  source: 'qr_scan' | 'bill_scan' | 'manual';
  photoFileName?: string;
  photoMimeType?: string;
  photoDataUrl?: string;
  geoTag?: GeoTag;
  capturedAt: string;
  queuedAt: string;
  retryCount: number;
  lastError?: string;
}

export const OFFLINE_QUEUE_STORAGE_KEY = 'earthlytics_offline_readings_queue_v1';
export const MAX_OFFLINE_QUEUE_ITEMS = 40;

function resolveStorage(customStorage?: StorageLike | null): StorageLike | null {
  if (customStorage !== undefined) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadOfflineQueue(customStorage?: StorageLike | null): OfflineFieldSubmission[] {
  const storage = resolveStorage(customStorage);
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineFieldSubmission =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as OfflineFieldSubmission).queueId === 'string' &&
        typeof (item as OfflineFieldSubmission).buildingId === 'string' &&
        typeof (item as OfflineFieldSubmission).value === 'number'
    );
  } catch {
    return [];
  }
}

export function saveOfflineQueue(
  items: OfflineFieldSubmission[],
  customStorage?: StorageLike | null
): boolean {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    const bounded = items.slice(0, MAX_OFFLINE_QUEUE_ITEMS);
    if (bounded.length === 0) {
      storage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
    } else {
      storage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(bounded));
    }
    return true;
  } catch {
    return false;
  }
}

export function enqueueOfflineSubmission(
  current: OfflineFieldSubmission[],
  draft: Omit<OfflineFieldSubmission, 'queueId' | 'queuedAt' | 'retryCount'>,
  customStorage?: StorageLike | null
): { items: OfflineFieldSubmission[]; added: OfflineFieldSubmission; persisted: boolean } {
  const nowIso = new Date().toISOString();
  const entry: OfflineFieldSubmission = {
    ...draft,
    queueId: `offq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    queuedAt: nowIso,
    retryCount: 0,
  };

  // Deduplicate identical consecutive taps within the same queue
  const filtered = current.filter(
    (item) =>
      !(
        item.buildingId === entry.buildingId &&
        item.month === entry.month &&
        item.resource === entry.resource &&
        item.value === entry.value &&
        item.source === entry.source &&
        Math.abs(Date.parse(entry.queuedAt) - Date.parse(item.queuedAt)) < 5000
      )
  );

  const next = [entry, ...filtered].slice(0, MAX_OFFLINE_QUEUE_ITEMS);
  const persisted = saveOfflineQueue(next, customStorage);
  return { items: next, added: entry, persisted };
}

export function removeOfflineSubmission(
  current: OfflineFieldSubmission[],
  queueId: string,
  customStorage?: StorageLike | null
): OfflineFieldSubmission[] {
  const next = current.filter((item) => item.queueId !== queueId);
  saveOfflineQueue(next, customStorage);
  return next;
}

export function markOfflineSubmissionFailed(
  current: OfflineFieldSubmission[],
  queueId: string,
  errorMessage: string,
  customStorage?: StorageLike | null
): OfflineFieldSubmission[] {
  const next = current.map((item) =>
    item.queueId === queueId
      ? {
          ...item,
          retryCount: item.retryCount + 1,
          lastError: errorMessage.slice(0, 180),
        }
      : item
  );
  saveOfflineQueue(next, customStorage);
  return next;
}
