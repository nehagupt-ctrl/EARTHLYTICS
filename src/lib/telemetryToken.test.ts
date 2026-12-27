import test from 'node:test';
import assert from 'node:assert/strict';
import { signTelemetryToken, verifyTelemetryToken } from './telemetryToken.ts';

test('signTelemetryToken & verifyTelemetryToken validate HMAC tokens and static env tokens safely', () => {
  const secret = 'test-telemetry-signing-secret-32chars';
  const token = signTelemetryToken(
    { deviceId: 'cpl-submeter-01', buildingCode: 'CPL', issuedByUid: 'admin-1', ttlDays: 30 },
    secret
  );

  const valid = verifyTelemetryToken(token, { hmacSecret: secret });
  assert.equal(valid.ok, true);
  if (valid.ok && valid.source === 'hmac') {
    assert.equal(valid.payload.deviceId, 'cpl-submeter-01');
    assert.equal(valid.payload.buildingCode, 'CPL');
  }

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifyTelemetryToken(tampered, { hmacSecret: secret }).ok, false);

  const staticOk = verifyTelemetryToken('bms-prod-token-999', {
    envStaticToken: 'bms-prod-token-999',
    hmacSecret: secret,
  });
  assert.equal(staticOk.ok, true);
  if (staticOk.ok) {
    assert.equal(staticOk.source, 'env_secret');
  }
});
