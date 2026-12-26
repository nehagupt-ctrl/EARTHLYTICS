import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_BUILDINGS, generateSeedAuditLogs } from '../data/seedData';
import { DEFAULT_AUDIT_ASSUMPTIONS } from './auditWorkflow';
import {
  buildMailtoAlertHref,
  buildNaacAuditSummary,
  buildQrDeepLinkUrl,
  computeNetZeroScenario,
  computeSolarAndRainwater,
  detectMonthlySpikes,
} from './campusUpgrades';

test('computes rooftop solar capacity, rainwater harvest, and payback for Bengaluru', () => {
  const res = computeSolarAndRainwater({
    buildingRoofAreaSqm: 1000,
    usableSolarSharePct: 55,
    annualRainfallMm: 970,
    runoffCoefficient: 0.85,
    electricityTariffInr: 8.5,
    waterTariffInr: 60,
    gridEmissionFactorKgPerKwh: 0.71,
  });

  assert.equal(res.usableSolarAreaSqm, 550);
  assert.equal(res.solarCapacityKwp, 55);
  assert.equal(res.annualSolarGenerationKwh, 83_600);
  assert.ok(res.simplePaybackYears > 2 && res.simplePaybackYears < 8);
  assert.ok(res.annualRainwaterKl > 600);
  assert.ok(res.recommendedTankLiters >= 50_000);
  assert.equal(res.combinedAnnualSavingInr, res.annualSolarSavingInr + res.annualWaterSavingInr);
});

test('computes 5-year net-zero simulator projections and handles zero interventions', () => {
  const zero = computeNetZeroScenario({
    annualElectricityKwh: 500_000,
    annualWaterKl: 12_000,
    annualWasteKg: 36_000,
    ledRetrofitPct: 0,
    solarOffsetPct: 0,
    aeratorWaterCutPct: 0,
    compostDiversionPct: 0,
    acSetpointDeltaC: 0,
    assumptions: DEFAULT_AUDIT_ASSUMPTIONS,
  });
  assert.equal(zero.annualSavingsInr, 0);
  assert.equal(zero.netZeroProgressPct, 0);
  assert.equal(zero.projection.length, 5);

  const active = computeNetZeroScenario({
    annualElectricityKwh: 500_000,
    annualWaterKl: 12_000,
    annualWasteKg: 36_000,
    ledRetrofitPct: 80,
    solarOffsetPct: 40,
    aeratorWaterCutPct: 25,
    compostDiversionPct: 70,
    acSetpointDeltaC: 2,
    assumptions: DEFAULT_AUDIT_ASSUMPTIONS,
  });
  assert.ok(active.annualSavingsInr > 1_000_000);
  assert.ok(active.netZeroProgressPct > 30 && active.netZeroProgressPct <= 100);
  assert.ok(active.projection[4].cumulativeSavingsInr > active.projection[0].cumulativeSavingsInr);
});

test('detects monthly consumption spikes accurately above threshold and builds safe mailto href', () => {
  const logs = generateSeedAuditLogs();
  // Inject a sharp +50% electricity spike on ADM in latest month
  const months = [...new Set(logs.map((l) => l.month))].sort();
  const latest = months[months.length - 1];
  const tweaked = logs.map((l) =>
    l.buildingId === 'adm' && l.month === latest && l.resource === 'electricity'
      ? { ...l, value: Math.round(l.value * 1.55) }
      : l
  );

  const spikes = detectMonthlySpikes(SEED_BUILDINGS, tweaked, 15);
  const admSpike = spikes.find((s) => s.buildingId === 'adm' && s.resource === 'electricity');
  assert.ok(admSpike);
  assert.ok(admSpike.deviationPct >= 45);
  assert.equal(admSpike.severity, 'high');

  const href = buildMailtoAlertHref({
    recipientEmail: 'estate@abbs.edu.in',
    campusName: 'ABBS Bengaluru',
    spikes,
  });
  assert.ok(href.startsWith('mailto:estate%40abbs.edu.in?subject='));
  assert.ok(href.includes('ADM'));
});

test('builds NAAC Criterion 7 summary and checks CPCB Bulk Waste Generator rules', () => {
  const logs = generateSeedAuditLogs();
  const summary = buildNaacAuditSummary({
    buildings: SEED_BUILDINGS,
    logs,
    assumptions: DEFAULT_AUDIT_ASSUMPTIONS,
  });
  assert.equal(summary.rows.length, 10);
  assert.ok(summary.campusAvgEpi > 0);
  assert.ok(summary.totalAnnualCo2Tons > 0);
  assert.equal(typeof summary.isCpcbBwg, 'boolean');

  const qrUrl = buildQrDeepLinkUrl('https://abbs.edu.in/', 'cpl', 'electricity');
  assert.equal(qrUrl, 'https://abbs.edu.in/?module=qr_log&building=CPL&resource=electricity');
});
