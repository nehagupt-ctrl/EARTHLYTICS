import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStorageEvidencePath,
  formatGeoTag,
  sanitizeEvidenceFileName,
} from './evidenceStorage.ts';

test('sanitizeEvidenceFileName strips unsafe path characters and preserves extension', () => {
  assert.equal(sanitizeEvidenceFileName('../../meter dial #1 (hostel).jpg'), 'meter_dial_1_hostel_.jpg');
  assert.equal(sanitizeEvidenceFileName('   '), 'meter_evidence.jpg');
});

test('buildStorageEvidencePath scopes uploads cleanly under evidence/{uid}/', () => {
  const path = buildStorageEvidencePath('user-123', 'qr_scan', 'bescom meter.png', 'fld-99');
  assert.equal(path, 'evidence/user-123/qr_scan_fld-99_bescom_meter.png');
});

test('formatGeoTag renders human-readable Bengaluru coordinates and accuracy', () => {
  assert.equal(
    formatGeoTag({ lat: 12.997812, lng: 77.498234, accuracyMeters: 14.4 }),
    '12.9978° N, 77.4982° E (±14m)'
  );
  assert.equal(formatGeoTag(null), '');
});
