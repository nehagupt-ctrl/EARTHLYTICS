import test from 'node:test';
import assert from 'node:assert/strict';
import { ABBS_CAMPUS_CENTER, computeDistanceMeters, verifyCampusGeofence } from './campusGeo.ts';

test('computeDistanceMeters and verifyCampusGeofence validate campus proximity accurately', () => {
  const nearAdm = verifyCampusGeofence('adm', { lat: 12.98945, lng: 77.49622 });
  assert.equal(nearAdm.status, 'verified_on_site');
  assert.ok((nearAdm.distanceMeters ?? 999) < 30);

  const farAway = verifyCampusGeofence('cpl', { lat: 12.9716, lng: 77.5946 }); // ~11km away MG Road
  assert.equal(farAway.status, 'off_site');
  assert.ok((farAway.distanceMeters ?? 0) > 5000);

  const unverified = verifyCampusGeofence('ary', null);
  assert.equal(unverified.status, 'unverified');

  assert.equal(computeDistanceMeters(ABBS_CAMPUS_CENTER, ABBS_CAMPUS_CENTER), 0);
});
