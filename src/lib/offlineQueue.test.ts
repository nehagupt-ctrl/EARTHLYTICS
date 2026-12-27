import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineSubmission,
  loadOfflineQueue,
  markOfflineSubmissionFailed,
  removeOfflineSubmission,
  type StorageLike,
} from './offlineQueue.ts';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

test('enqueueOfflineSubmission persists and reloads submissions across sessions', () => {
  const storage = createMemoryStorage();
  const res = enqueueOfflineSubmission(
    [],
    {
      buildingId: 'hst',
      buildingCode: 'HST',
      resource: 'water',
      month: '2026-12',
      value: 245,
      unit: 'kL',
      notes: 'Basement sump gauge',
      source: 'qr_scan',
      capturedAt: '2026-12-26T10:00:00.000Z',
    },
    storage
  );

  assert.equal(res.persisted, true);
  assert.equal(res.items.length, 1);

  const reloaded = loadOfflineQueue(storage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].buildingCode, 'HST');
  assert.equal(reloaded[0].value, 245);
});

test('markOfflineSubmissionFailed increments retryCount and removeOfflineSubmission clears storage when empty', () => {
  const storage = createMemoryStorage();
  const first = enqueueOfflineSubmission(
    [],
    {
      buildingId: 'adm',
      buildingCode: 'ADM',
      resource: 'electricity',
      month: '2026-12',
      value: 8900,
      unit: 'kWh',
      notes: 'Meter panel A',
      source: 'qr_scan',
      capturedAt: '2026-12-26T10:05:00.000Z',
    },
    storage
  );

  const failed = markOfflineSubmissionFailed(first.items, first.added.queueId, 'Network offline', storage);
  assert.equal(failed[0].retryCount, 1);
  assert.equal(failed[0].lastError, 'Network offline');

  const cleared = removeOfflineSubmission(failed, first.added.queueId, storage);
  assert.equal(cleared.length, 0);
  assert.equal(loadOfflineQueue(storage).length, 0);
});
