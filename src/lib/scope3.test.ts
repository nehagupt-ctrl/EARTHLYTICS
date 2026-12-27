import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYoYComparisonSeries,
  computeEwasteTotals,
  computeMobilityTotals,
} from './scope3.ts';
import {
  SEED_BUILDINGS,
  generateSeedAuditLogs,
} from '../data/seedData.ts';
import { DEFAULT_AUDIT_ASSUMPTIONS } from './auditWorkflow.ts';
import type { EwasteManifest, Scope3MobilityLog } from '../types/earthlytics.ts';

test('computeMobilityTotals calculates clean mode share and avoided CO2 vs ICE baseline', () => {
  const logs: Scope3MobilityLog[] = [
    {
      id: 'mob-1',
      month: '2026-12',
      mode: 'bicycle',
      participants: 120,
      tripsPerWeek: 10,
      avgDistanceKm: 4,
      submittedByUid: 'seed',
      submittedByName: 'Campus Admin',
      updatedAt: '2026-12-20T00:00:00Z',
    },
    {
      id: 'mob-2',
      month: '2026-12',
      mode: 'solo_car',
      participants: 40,
      tripsPerWeek: 10,
      avgDistanceKm: 12,
      submittedByUid: 'seed',
      submittedByName: 'Campus Admin',
      updatedAt: '2026-12-20T00:00:00Z',
    },
  ];

  const summary = computeMobilityTotals(logs);
  assert.equal(summary.totalParticipants, 160);
  assert.equal(summary.cleanTransitSharePct, 75);
  assert.ok(summary.annualEmissionsKgCo2 > 0);
  assert.ok(summary.annualAvoidedVsIceKgCo2 > 0);
});

test('computeEwasteTotals summarizes certified weight and Form-6 manifest completion', () => {
  const manifests: EwasteManifest[] = [
    {
      id: 'ew-1',
      manifestCode: 'EW-CPL-2026-01',
      buildingId: 'cpl',
      category: 'desktops_monitors',
      weightKg: 340,
      recyclerName: 'E-Parisaraa KSPCB Authorized',
      form6Status: 'recycled_certified',
      disposalDate: '2026-11-18',
      submittedByUid: 'seed',
      updatedAt: '2026-11-18T00:00:00Z',
    },
    {
      id: 'ew-2',
      manifestCode: 'EW-ADM-2026-02',
      buildingId: 'adm',
      category: 'batteries_ups',
      weightKg: 160,
      recyclerName: 'Sogo Synergy Bengaluru',
      form6Status: 'logged',
      disposalDate: '2026-12-10',
      submittedByUid: 'seed',
      updatedAt: '2026-12-10T00:00:00Z',
    },
  ];

  const summary = computeEwasteTotals(manifests);
  assert.equal(summary.totalWeightKg, 500);
  assert.equal(summary.certifiedRecycledKg, 340);
  assert.equal(summary.certifiedSharePct, 68);
  assert.equal(summary.form6IssuedCount, 1);
  assert.ok(summary.hazardousMetalsRecoveredKg > 0);
});

test('buildYoYComparisonSeries emits 2024-25, 2025-26, and 2026-27 (Live) NAAC trend rows', () => {
  const logs = generateSeedAuditLogs();
  const rows = buildYoYComparisonSeries({
    buildings: SEED_BUILDINGS,
    logs,
    mobilityLogs: [],
    assumptions: DEFAULT_AUDIT_ASSUMPTIONS,
    wasteRecyclingTargetPct: 65,
  });

  assert.equal(rows.length, 3);
  assert.deepEqual(
    rows.map((r) => r.academicYear),
    ['2024–25', '2025–26', '2026–27 (Live)']
  );
  assert.ok(rows[0].electricityMwh > rows[2].electricityMwh);
  assert.ok(rows[2].wasteDiversionPct > rows[0].wasteDiversionPct);
});
