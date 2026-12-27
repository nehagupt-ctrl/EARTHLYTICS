import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCampusWrappedSlides,
  buildSpotIssueRecord,
  computeBuildingGreenGrade,
  getSpotIssueMeta,
  resolveCampusSkyPhase,
  scoreToGradeLetter,
} from './campusExperience';
import { TRANSLATIONS, translate } from './i18n';
import { SEED_ANOMALIES, SEED_BUILDINGS, SEED_DEPARTMENTS, SEED_EWASTE_MANIFESTS, SEED_INTERVENTIONS, SEED_SCOPE3_MOBILITY, generateSeedAuditLogs } from '../data/seedData';
import { DEFAULT_AUDIT_ASSUMPTIONS } from './auditWorkflow';

test('resolveCampusSkyPhase handles auto hours and manual overrides cleanly', () => {
  assert.equal(resolveCampusSkyPhase('day', 23), 'day');
  assert.equal(resolveCampusSkyPhase('night', 12), 'night');
  assert.equal(resolveCampusSkyPhase('auto', 10), 'day');
  assert.equal(resolveCampusSkyPhase('auto', 17), 'sunset');
  assert.equal(resolveCampusSkyPhase('auto', 18), 'sunset');
  assert.equal(resolveCampusSkyPhase('auto', 19), 'night');
  assert.equal(resolveCampusSkyPhase('auto', 4), 'night');
  assert.equal(resolveCampusSkyPhase('auto', 6), 'day');
});

test('computeBuildingGreenGrade scores clean buildings high and penalizes open issues', () => {
  const lib = SEED_BUILDINGS.find((b) => b.id === 'lib')!;
  const logs = generateSeedAuditLogs();

  const clean = computeBuildingGreenGrade({
    building: lib,
    logs,
    anomalies: [],
    spotIssues: [],
  });
  assert.ok(clean.score >= 80);
  assert.ok(clean.streakDays > 0);
  assert.equal(scoreToGradeLetter(92), 'A+');
  assert.equal(scoreToGradeLetter(83), 'A');

  const spot = buildSpotIssueRecord({
    building: lib,
    issueType: 'ac_left_on',
    locationHint: '2nd floor study hall',
    reportedByUid: 'u1',
    reportedByName: 'Ananya',
  });
  assert.equal(spot.status, 'open');
  assert.equal(getSpotIssueMeta('ac_left_on').resource, 'electricity');

  const penalized = computeBuildingGreenGrade({
    building: lib,
    logs,
    anomalies: SEED_ANOMALIES.filter((a) => a.buildingId === 'lib'),
    spotIssues: [spot],
  });
  assert.ok(penalized.score < clean.score);
  assert.equal(penalized.streakDays, 0);
});

test('buildCampusWrappedSlides produces 4 populated story cards', () => {
  const logs = generateSeedAuditLogs();
  const slides = buildCampusWrappedSlides({
    buildings: SEED_BUILDINGS,
    logs,
    anomalies: SEED_ANOMALIES,
    spotIssues: [],
    interventions: SEED_INTERVENTIONS,
    assumptions: DEFAULT_AUDIT_ASSUMPTIONS,
    departmentLeaderboard: SEED_DEPARTMENTS.map((d, idx) => ({
      ...d,
      checkinCount: idx + 1,
      livePoints: d.points + (idx === 0 ? 50 : 0),
    })),
    scope3Mobility: SEED_SCOPE3_MOBILITY,
    ewasteManifests: SEED_EWASTE_MANIFESTS,
  });

  assert.equal(slides.length, 4);
  assert.deepEqual(
    slides.map((s) => s.id),
    ['savings', 'leaderboard', 'building', 'action']
  );
  assert.ok(slides[0].bigStat.startsWith('₹'));
});

test('i18n dictionaries contain all keys across en, kn, and hi', () => {
  const enKeys = Object.keys(TRANSLATIONS.en) as Array<keyof typeof TRANSLATIONS.en>;
  for (const key of enKeys) {
    assert.ok(translate('en', key).length > 0, `Missing en translation for ${key}`);
    assert.ok(translate('kn', key).length > 0, `Missing kn translation for ${key}`);
    assert.ok(translate('hi', key).length > 0, `Missing hi translation for ${key}`);
  }
});
