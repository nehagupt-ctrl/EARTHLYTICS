import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelemetryPersistenceStore } from './telemetryStore.ts';

test('TelemetryPersistenceStore persists readings across reloads, enforces device revocation, and flags spikes', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'earthlytics-telemetry-'));
  const storePath = path.join(tmpDir, 'telemetry.json');

  const store1 = new TelemetryPersistenceStore(storePath);
  store1.upsertDevice({
    deviceId: 'cpl-meter-01',
    label: 'Computer Labs Submeter',
    buildingCode: 'CPL',
    status: 'active',
    tokenId: 'jti-111',
    issuedByUid: 'admin-1',
    issuedAt: '2026-12-26T00:00:00.000Z',
    expiresAt: '2027-03-26T00:00:00.000Z',
  });

  store1.appendReading({
    id: 'bms-1',
    deviceId: 'cpl-meter-01',
    tokenId: 'jti-111',
    buildingCode: 'CPL',
    resource: 'electricity',
    month: '2026-12',
    value: 19500,
    unit: 'kWh',
    receivedAt: '2026-12-26T10:00:00.000Z',
  });

  // Reload from disk in a new store instance
  const store2 = new TelemetryPersistenceStore(storePath);
  assert.equal(store2.getReadings().length, 1);
  assert.equal(store2.getReadings()[0].value, 19500);
  assert.equal(store2.isTokenAuthorized('cpl-meter-01', 'jti-111').ok, true);
  assert.equal(store2.isTokenAuthorized('cpl-meter-01', 'jti-old').ok, false);

  const spikeEval = store2.evaluateIncomingSpike(store2.getReadings()[0]);
  assert.equal(spikeEval.isSpike, true);
  assert.ok(spikeEval.deviationPct >= 35);

  store2.revokeDevice('cpl-meter-01');
  const revokedCheck = store2.isTokenAuthorized('cpl-meter-01', 'jti-111');
  assert.equal(revokedCheck.ok, false);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
