import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_BUILDINGS, generateSeedAuditLogs, SEED_SETTINGS, SEED_TASKS } from '../data/seedData';
import {
  DEFAULT_AUDIT_ASSUMPTIONS,
  DEMO_CHANGE_RECORDS,
  MESSY_SAMPLE_CSV,
  buildPlainEnglishReportHtml,
  buildStandardizedRecordsCsv,
  computeChangeDelta,
  computeCompostEnergyImpact,
  computeNormalizedBuildingMetrics,
  computeWaterLpcdBenchmark,
  normalizeMonthString,
  normalizeResourceType,
  standardizeCsvText,
  standardizeReadingValue,
} from './auditWorkflow';

test('normalizes varied month and resource names cleanly', () => {
  assert.equal(normalizeMonthString('2026-12'), '2026-12');
  assert.equal(normalizeMonthString('Dec 2026'), '2026-12');
  assert.equal(normalizeMonthString('2026/7'), '2026-07');
  assert.equal(normalizeMonthString('2026-13'), null);
  assert.equal(normalizeResourceType('Power'), 'electricity');
  assert.equal(normalizeResourceType('solid waste'), 'waste');
  assert.equal(normalizeResourceType('H2O'), 'water');
  assert.equal(normalizeResourceType('mystery'), null);
});

test('standardizes mixed utility units and flags invalid readings', () => {
  const mwh = standardizeReadingValue('electricity', 17.261, 'MWh');
  assert.equal(mwh.value, 17261);
  assert.equal(mwh.unit, 'kWh');
  assert.ok(mwh.conversionNote?.includes('MWh'));

  const litres = standardizeReadingValue('water', 742000, 'litres');
  assert.equal(litres.value, 742);
  assert.equal(litres.unit, 'kL');

  const tonnes = standardizeReadingValue('waste', 0.865, 'tonnes');
  assert.equal(tonnes.value, 865);
  assert.equal(tonnes.unit, 'kg');

  const neg = standardizeReadingValue('electricity', -10, 'kWh');
  assert.ok(neg.error);

  const badUnit = standardizeReadingValue('water', 100, 'barrels');
  assert.ok(badUnit.error);
});

test('standardizes messy sample CSV rows with conversion notes', () => {
  const parsed = standardizeCsvText(MESSY_SAMPLE_CSV, SEED_BUILDINGS);
  assert.equal(parsed.length, 4);
  assert.ok(parsed.every((row) => row.valid));
  assert.equal(parsed[0].buildingCode, 'CPL');
  assert.equal(parsed[0].value, 17261);
  assert.equal(parsed[1].buildingCode, 'HST');
  assert.equal(parsed[1].month, '2026-12');
  assert.equal(parsed[1].value, 742);
  assert.equal(parsed[2].buildingCode, 'CAF');
  assert.equal(parsed[2].value, 865);
});

test('computes normalized building metrics for occupancy and floor area', () => {
  const logs = generateSeedAuditLogs();
  const byOcc = computeNormalizedBuildingMetrics(SEED_BUILDINGS, logs, '2026-12', 'occupancy');
  const byArea = computeNormalizedBuildingMetrics(SEED_BUILDINGS, logs, '2026-12', 'floor_area');

  assert.equal(byOcc.rows.length, 10); // excludes 3 concept kiosks
  assert.equal(byArea.rows.length, 10);
  assert.ok(byOcc.rows[0].electricityUnitLabel.includes('person'));
  assert.ok(byArea.rows[0].electricityUnitLabel.includes('m²'));
  assert.ok(byOcc.campusAvgElectricity > 0);
  assert.ok(byArea.campusAvgElectricity > 0);

  const cplOcc = byOcc.rows.find((r) => r.code === 'CPL');
  assert.ok(cplOcc && cplOcc.electricityKwh > 15000);
});

test('computes before-and-after deltas and annual savings accurately', () => {
  const cplDemo = DEMO_CHANGE_RECORDS[0];
  const delta = computeChangeDelta(cplDemo, DEFAULT_AUDIT_ASSUMPTIONS);
  assert.equal(delta.direction, 'improved');
  assert.equal(delta.monthlySavedUnits, 4081);
  assert.ok(delta.percentChange < -20);
  assert.equal(delta.annualizedSavedUnits, 48972);
  assert.equal(delta.estimatedAnnualCostSavedInr, Math.round(48972 * DEFAULT_AUDIT_ASSUMPTIONS.electricityTariffInr));
  assert.ok(delta.beforePerOccupant > delta.afterPerOccupant);
});

test('computes bio and vermi compost energy conservation savings', () => {
  const impact = computeCompostEnergyImpact(3000, DEFAULT_AUDIT_ASSUMPTIONS);
  assert.ok(impact.divertedWetWasteKg > 1000);
  assert.ok(impact.compostYieldKg > 0);
  assert.ok(impact.haulageEnergySavedKwh > 0);
  assert.ok(impact.fertilizerEnergySavedKwh > 0);
  assert.ok(impact.irrigationEnergySavedKwh > 0);
  assert.ok(impact.biogasEnergyKwh > 0);
  assert.equal(
    Math.round(impact.annualEnergyEquivalentKwh),
    Math.round(impact.totalEnergyEquivalentKwh * 12)
  );
  assert.equal(computeCompostEnergyImpact(0, DEFAULT_AUDIT_ASSUMPTIONS).totalEnergyEquivalentKwh, 0);
});

test('builds plain-English HTML report with Demo Evidence and bio/vermi compost section', () => {
  const logs = generateSeedAuditLogs();
  const html = buildPlainEnglishReportHtml({
    settings: SEED_SETTINGS,
    buildings: SEED_BUILDINGS,
    logs,
    tasks: SEED_TASKS,
    changeRecords: DEMO_CHANGE_RECORDS,
    assumptions: DEFAULT_AUDIT_ASSUMPTIONS,
  });
  assert.ok(html.includes('Demo Evidence (Illustrative)'));
  assert.ok(html.includes('How Bio-Compost &amp; Vermi-Compost Help Conserve Energy'));
  assert.ok(html.includes('Vermi-composting'));
  assert.ok(html.includes('Computer Labs 8 PM Auto-Sleep'));
  assert.ok(html.includes('https://cea.nic.in/cdm-co2-baseline-database'));
  assert.ok(html.includes('https://swmp.cpcb.gov.in'));
  assert.ok(html.includes('https://www.beeindia.gov.in'));
});

test('uses CEA v21.0 grid factor and computes CPHEEO/IS 1172 water LPCD norms', () => {
  assert.equal(DEFAULT_AUDIT_ASSUMPTIONS.gridEmissionFactorKgPerKwh, 0.71);
  const hostel = computeWaterLpcdBenchmark({ monthlyWaterKl: 1200, occupancy: 250, isHostel: true, daysInMonth: 30 });
  assert.equal(hostel.normLpcd, 135);
  assert.equal(hostel.actualLpcd, 160);
  assert.equal(hostel.status, 'above_norm');

  const day = computeWaterLpcdBenchmark({ monthlyWaterKl: 200, occupancy: 400, isHostel: false, daysInMonth: 30 });
  assert.equal(day.normLpcd, 45);
  assert.equal(day.status, 'within_norm');
});

test('escapes user input inside HTML report and formats standardized CSV', () => {
  const logs = generateSeedAuditLogs();
  const html = buildPlainEnglishReportHtml({
    settings: SEED_SETTINGS,
    buildings: SEED_BUILDINGS,
    logs,
    tasks: [{ ...SEED_TASKS[0], title: '<script>alert(1)</script>' }],
    changeRecords: DEMO_CHANGE_RECORDS,
    assumptions: DEFAULT_AUDIT_ASSUMPTIONS,
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const csv = buildStandardizedRecordsCsv(SEED_BUILDINGS, logs);
  assert.ok(csv.startsWith('BuildingCode,BuildingName,Month,Resource,Value,Unit,RecordType'));
  assert.ok(csv.includes('"CPL"'));
});
