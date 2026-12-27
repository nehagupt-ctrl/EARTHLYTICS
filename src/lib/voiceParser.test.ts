import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceMeterTranscript } from './voiceParser.ts';
import { SEED_BUILDINGS } from '../data/seedData.ts';

test('parseVoiceMeterTranscript extracts building, resource, and reading value cleanly', () => {
  const parsed1 = parseVoiceMeterTranscript('Hostel water reading 642 kL morning tank dial', SEED_BUILDINGS);
  assert.equal(parsed1.buildingCode, 'HST');
  assert.equal(parsed1.resource, 'water');
  assert.equal(parsed1.value, 642);

  const parsed2 = parseVoiceMeterTranscript('CPL electricity 14,850 kWh after 8 PM check', SEED_BUILDINGS);
  assert.equal(parsed2.buildingCode, 'CPL');
  assert.equal(parsed2.resource, 'electricity');
  assert.equal(parsed2.value, 14850);

  const parsed3 = parseVoiceMeterTranscript('Canteen compost waste 320 kg 2026-11', SEED_BUILDINGS);
  assert.equal(parsed3.buildingCode, 'CAF');
  assert.equal(parsed3.resource, 'waste');
  assert.equal(parsed3.value, 320);
  assert.equal(parsed3.month, '2026-11');
});
