import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSpikeDigestEmail,
  isEmailDeliveryConfigured,
  maskEmailRecipient,
  sendAlertEmail,
} from './emailAlert';

test('isEmailDeliveryConfigured detects resend, smtp, and unconfigured states safely', () => {
  assert.deepEqual(isEmailDeliveryConfigured({}), { configured: false, provider: 'none' });
  assert.deepEqual(isEmailDeliveryConfigured({ RESEND_API_KEY: 'MY_RESEND_API_KEY' }), {
    configured: false,
    provider: 'none',
  });
  assert.deepEqual(isEmailDeliveryConfigured({ RESEND_API_KEY: 're_live_12345' }), {
    configured: true,
    provider: 'resend',
  });
  assert.deepEqual(
    isEmailDeliveryConfigured({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_USER: 'estate@abbs.edu.in',
      SMTP_PASS: 'app-pass',
    }),
    { configured: true, provider: 'smtp' }
  );
  assert.equal(maskEmailRecipient('kavitha.nair@abbs.edu.in'), 'ka***@abbs.edu.in');
});

test('buildSpikeDigestEmail escapes user-controlled text and formats faculty digests cleanly', () => {
  const email = buildSpikeDigestEmail({
    campusName: 'ABBS <Bengaluru>',
    reportType: 'faculty_digest',
    thresholdPct: 15,
    spikes: [
      {
        id: 'sp-1',
        buildingId: 'cpl',
        buildingCode: 'CPL',
        buildingName: 'Computer Labs <script>alert(1)</script>',
        resource: 'electricity',
        latestMonth: '2026-12',
        latestValue: 18500,
        baselineAvg: 13920,
        unit: 'kWh',
        deviationPct: 33,
        severity: 'high',
        summary: 'Evening lab HVAC spike',
      },
    ],
    summaryStats: {
      totalElectricityKwh: 80000,
      totalWaterKl: 2400,
      totalWasteKg: 3200,
      pendingReviews: 4,
      openTasks: 7,
    },
  });

  assert.match(email.subject, /Weekly Sustainability & Audit Digest/);
  assert.ok(!email.html.includes('<script>alert(1)</script>'));
  assert.ok(email.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.match(email.text, /CPL/);
});

test('sendAlertEmail dispatches through Resend and Nodemailer SMTP transports cleanly', async () => {
  const unconfigured = await sendAlertEmail(
    { to: 'estate@abbs.edu.in', subject: 'Test', text: 'Body', html: '<p>Body</p>' },
    { env: {} }
  );
  assert.equal(unconfigured.ok, false);
  assert.equal(unconfigured.status, 503);

  const resendResult = await sendAlertEmail(
    { to: 'estate@abbs.edu.in', subject: 'Spike', text: 'Body', html: '<p>Body</p>' },
    {
      env: { RESEND_API_KEY: 're_test_123' },
      fetchImpl: (async () =>
        new Response(JSON.stringify({ id: 'email_123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch,
    }
  );
  assert.equal(resendResult.ok, true);
  assert.equal(resendResult.provider, 'resend');
  assert.equal(resendResult.messageId, 'email_123');

  let capturedTo = '';
  const smtpResult = await sendAlertEmail(
    { to: 'dean@abbs.edu.in', subject: 'Digest', text: 'Body', html: '<p>Body</p>' },
    {
      env: {
        SMTP_HOST: 'smtp.abbs.edu.in',
        SMTP_PORT: '587',
        SMTP_USER: 'audit@abbs.edu.in',
        SMTP_PASS: 'secret',
      },
      createTransportFn: (() => ({
        sendMail: async (mail: { to: string }) => {
          capturedTo = mail.to;
          return { messageId: 'smtp_msg_42' };
        },
      })) as unknown as typeof import('nodemailer').createTransport,
    }
  );
  assert.equal(smtpResult.ok, true);
  assert.equal(smtpResult.provider, 'smtp');
  assert.equal(capturedTo, 'dean@abbs.edu.in');
});
