import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSpikeAlertPayload, validateWebhookUrl } from './webhookSecurity.ts';
import type { DetectedSpike } from './campusUpgrades.ts';

test('validateWebhookUrl accepts public HTTPS Slack/Teams endpoints and blocks SSRF/HTTP targets', () => {
  const validSlack = validateWebhookUrl('https://hooks.slack.com/services/T00/B00/XXXX');
  assert.equal(validSlack.ok, true);

  assert.equal(validateWebhookUrl('http://hooks.slack.com/services/T00').ok, false);
  assert.equal(validateWebhookUrl('https://localhost:3000/hook').ok, false);
  assert.equal(validateWebhookUrl('https://127.0.0.1/hook').ok, false);
  assert.equal(validateWebhookUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateWebhookUrl('https://10.0.1.5/internal').ok, false);
  assert.equal(validateWebhookUrl('https://192.168.1.1/hook').ok, false);
  assert.equal(validateWebhookUrl('https://172.16.0.12/hook').ok, false);
  assert.equal(validateWebhookUrl('https://[::1]/hook').ok, false);
  assert.equal(validateWebhookUrl('https://user:pass@example.com/hook').ok, false);
});

test('formatSpikeAlertPayload generates distinct Slack blocks, Teams card, and structured webhook JSON', () => {
  const sampleSpike: DetectedSpike = {
    id: 'spike-cpl-electricity-2026-12',
    buildingId: 'cpl',
    buildingCode: 'CPL',
    buildingName: 'Computer Labs Wing',
    resource: 'electricity',
    latestMonth: '2026-12',
    latestValue: 14200,
    baselineAvg: 11400,
    unit: 'kWh',
    deviationPct: 25,
    severity: 'high',
    summary: 'CPL electricity spiked +25%',
  };

  const slack = formatSpikeAlertPayload({
    channelType: 'slack',
    campusName: 'ABBS Bengaluru',
    thresholdPct: 15,
    spikes: [sampleSpike],
  });
  assert.ok(Array.isArray(slack.blocks));
  assert.ok(String(slack.text).includes('CPL'));

  const teams = formatSpikeAlertPayload({
    channelType: 'teams',
    campusName: 'ABBS Bengaluru',
    thresholdPct: 15,
    spikes: [sampleSpike],
  });
  assert.equal(teams['@type'], 'MessageCard');

  const jsonPayload = formatSpikeAlertPayload({
    channelType: 'webhook',
    campusName: 'ABBS Bengaluru',
    thresholdPct: 15,
    spikes: [sampleSpike],
  });
  assert.equal(jsonPayload.event, 'earthlytics.spike_alert');
  assert.equal(jsonPayload.spikesCount, 1);
});
