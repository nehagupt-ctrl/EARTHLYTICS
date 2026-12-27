import test from 'node:test';
import assert from 'node:assert/strict';
import { CEA_GRID_PRESETS, computeBescomMonthlyBill } from './bescomTariffs.ts';

test('computeBescomMonthlyBill calculates HT-2(b) ToD, PF incentive/penalty, demand, and blended rate', () => {
  const incentiveBill = computeBescomMonthlyBill({
    monthlyKwh: 50000,
    assumptions: {
      electricityTariffInr: 8.5,
      tariffCategory: 'ht2b_institutional',
      contractDemandKva: 400,
      powerFactor: 0.98,
      peakSharePct: 24,
      offPeakSharePct: 16,
    },
  });

  assert.equal(incentiveBill.pfStatus, 'incentive');
  assert.ok(incentiveBill.demandChargeInr > 0);
  assert.ok(incentiveBill.powerFactorAdjustmentInr < 0);
  assert.ok(incentiveBill.effectiveRateInrPerKwh > 7 && incentiveBill.effectiveRateInrPerKwh < 12);

  const penaltyBill = computeBescomMonthlyBill({
    monthlyKwh: 50000,
    assumptions: {
      electricityTariffInr: 8.5,
      tariffCategory: 'ht2b_institutional',
      contractDemandKva: 400,
      powerFactor: 0.85,
      peakSharePct: 24,
      offPeakSharePct: 16,
    },
  });

  assert.equal(penaltyBill.pfStatus, 'penalty');
  assert.ok(penaltyBill.powerFactorAdjustmentInr > 0);
  assert.ok(penaltyBill.totalBillInr > incentiveBill.totalBillInr);
});

test('computeBescomMonthlyBill handles custom flat tariff and CEA grid presets', () => {
  const customBill = computeBescomMonthlyBill({
    monthlyKwh: 10000,
    assumptions: {
      electricityTariffInr: 9.2,
      tariffCategory: 'custom_flat',
    },
  });

  assert.equal(customBill.totalBillInr, 92000);
  assert.equal(customBill.effectiveRateInrPerKwh, 9.2);
  assert.ok(CEA_GRID_PRESETS.some((p) => p.id === 'cea_v21_national' && p.factorKgPerKwh === 0.727));
});
