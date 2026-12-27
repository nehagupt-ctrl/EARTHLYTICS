import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createEarthlyticsApp } from './app';

function createTempStorePath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'earthlytics-api-test-'));
  return path.join(dir, 'telemetry.json');
}

async function startTestServer(options: Parameters<typeof createEarthlyticsApp>[0] = {}) {
  const storePath = options.telemetryStorePath ?? createTempStorePath();
  const webhookCalls: Array<{ url: string; body: string }> = [];
  const emailCalls: Array<{ to: string; subject: string }> = [];

  const { app, telemetryStore } = createEarthlyticsApp({
    telemetryStorePath: storePath,
    hmacSecret: 'test-telemetry-secret-key',
    env: { RESEND_API_KEY: 're_test_key', GEMINI_API_KEY: 'test_gemini_key' },
    verifyIdTokenFn: async (token) => {
      if (token === 'valid-faculty-token') {
        return { uid: 'faculty-uid-1', email: 'faculty@abbs.edu.in', email_verified: true };
      }
      if (token === 'unverified-token') {
        return { uid: 'student-unverified', email_verified: false };
      }
      throw new Error('Invalid Firebase ID token');
    },
    fetchImpl: (async (url, init) => {
      webhookCalls.push({ url: String(url), body: String(init?.body ?? '') });
      return new Response('ok', { status: 200 });
    }) as typeof fetch,
    emailSender: async (mail) => {
      emailCalls.push({ to: mail.to, subject: mail.subject });
      return { ok: true, provider: 'resend', messageId: 'msg-test-1', status: 200 };
    },
    ...options,
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    storePath,
    telemetryStore,
    webhookCalls,
    emailCalls,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
    },
  };
}

test('GET /api/health returns security headers and auth gates reject unauthenticated AI/alert calls', async () => {
  const srv = await startTestServer();
  try {
    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(healthRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
    const healthBody = (await healthRes.json()) as { status: string; emailConfigured: boolean };
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.emailConfigured, true);

    const protectedPaths = [
      '/api/ecomind',
      '/api/scan-bill',
      '/api/alerts/dispatch',
      '/api/alerts/email',
      '/api/telemetry/token',
    ];
    for (const route of protectedPaths) {
      const res = await fetch(`${srv.baseUrl}${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(res.status, 401, `${route} must require authentication`);
    }

    const unverifiedRes = await fetch(`${srv.baseUrl}/api/alerts/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer unverified-token',
      },
      body: JSON.stringify({ to: 'dean@abbs.edu.in' }),
    });
    assert.equal(unverifiedRes.status, 403);
  } finally {
    await srv.close();
  }
});

test('POST /api/alerts/dispatch blocks SSRF endpoints and forwards valid HTTPS webhooks; /api/alerts/email sends digests', async () => {
  const srv = await startTestServer();
  try {
    const ssrfBlocked = await fetch(`${srv.baseUrl}/api/alerts/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        channelType: 'slack',
        webhookUrl: 'https://169.254.169.254/latest/meta-data',
        thresholdPct: 15,
        campusName: 'ABBS Bengaluru',
        spikes: [],
      }),
    });
    assert.equal(ssrfBlocked.status, 400);
    assert.equal(srv.webhookCalls.length, 0);

    const validWebhook = await fetch(`${srv.baseUrl}/api/alerts/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        channelType: 'slack',
        webhookUrl: 'https://hooks.slack.com/services/T000/B000/TEST1234',
        thresholdPct: 15,
        campusName: 'ABBS Bengaluru',
        spikes: [
          {
            id: 'sp-cpl',
            buildingId: 'cpl',
            buildingCode: 'CPL',
            buildingName: 'Computer Labs',
            resource: 'electricity',
            latestMonth: '2026-12',
            latestValue: 18500,
            baselineAvg: 13920,
            unit: 'kWh',
            deviationPct: 33,
            severity: 'high',
            summary: 'Lab AC load spike',
          },
        ],
      }),
    });
    assert.equal(validWebhook.status, 200);
    assert.equal(srv.webhookCalls.length, 1);

    const emailRes = await fetch(`${srv.baseUrl}/api/alerts/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        to: 'dean@abbs.edu.in',
        reportType: 'faculty_digest',
        campusName: 'ABBS Bengaluru',
        spikes: [],
        summaryStats: { totalElectricityKwh: 82000, pendingReviews: 2, openTasks: 5 },
      }),
    });
    assert.equal(emailRes.status, 200);
    const emailJson = (await emailRes.json()) as { status: string; targetSummary: string };
    assert.equal(emailJson.status, 'sent');
    assert.equal(emailJson.targetSummary, 'de***@abbs.edu.in');
    assert.equal(srv.emailCalls.length, 1);
  } finally {
    await srv.close();
  }
});

test('Telemetry device issuance, unattended spike alert trigger, key rotation, and revocation enforce security end-to-end', async () => {
  const srv = await startTestServer();
  try {
    // 1. Configure unattended spike trigger rule
    const badRule = await fetch(`${srv.baseUrl}/api/telemetry/rules`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        enabled: true,
        thresholdPct: 15,
        channelType: 'webhook',
        webhookUrl: 'http://127.0.0.1:8080/hook',
        emailTo: '',
      }),
    });
    assert.equal(badRule.status, 400);

    const ruleRes = await fetch(`${srv.baseUrl}/api/telemetry/rules`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        enabled: true,
        thresholdPct: 15,
        channelType: 'slack',
        webhookUrl: 'https://hooks.slack.com/services/T1/B1/AUTO',
        emailTo: 'estate@abbs.edu.in',
      }),
    });
    assert.equal(ruleRes.status, 200);

    // 2. Issue scoped device token for CPL
    const tokRes1 = await fetch(`${srv.baseUrl}/api/telemetry/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        deviceId: 'cpl-main-meter-01',
        label: 'Computer Labs Main Incomer',
        buildingCode: 'CPL',
      }),
    });
    assert.equal(tokRes1.status, 200);
    const tokData1 = (await tokRes1.json()) as { token: string };

    // 3. Reject cross-building injection attempt
    const wrongBlock = await fetch(`${srv.baseUrl}/api/ingest-meter`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokData1.token}`,
      },
      body: JSON.stringify({
        buildingCode: 'HST',
        resource: 'electricity',
        month: '2026-12',
        value: 19500,
      }),
    });
    assert.equal(wrongBlock.status, 403);

    // 4. Ingest valid spike reading -> triggers unattended Slack alert
    const ingestOk = await fetch(`${srv.baseUrl}/api/ingest-meter`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokData1.token}`,
      },
      body: JSON.stringify({
        buildingCode: 'CPL',
        resource: 'electricity',
        month: '2026-12',
        value: 19500,
      }),
    });
    assert.equal(ingestOk.status, 201);
    const ingestBody = (await ingestOk.json()) as {
      reading: { id: string; autoAlertTriggered: boolean; autoAlertStatus: string };
      spikeEvaluation: { isSpike: boolean; deviationPct: number };
    };
    assert.equal(ingestBody.spikeEvaluation.isSpike, true);
    assert.equal(ingestBody.reading.autoAlertTriggered, true);
    assert.equal(srv.webhookCalls.length, 1);

    // 5. Rotate device token -> old token immediately rejected with 403
    const tokRes2 = await fetch(`${srv.baseUrl}/api/telemetry/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        deviceId: 'cpl-main-meter-01',
        buildingCode: 'CPL',
      }),
    });
    assert.equal(tokRes2.status, 200);
    const tokData2 = (await tokRes2.json()) as { token: string };

    const oldTokenAttempt = await fetch(`${srv.baseUrl}/api/ingest-meter`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokData1.token}`,
      },
      body: JSON.stringify({
        buildingCode: 'CPL',
        resource: 'electricity',
        month: '2026-12',
        value: 14100,
      }),
    });
    assert.equal(oldTokenAttempt.status, 403);

    // 6. Revoke device -> even new token rejected with 403
    const revokeRes = await fetch(`${srv.baseUrl}/api/telemetry/devices/cpl-main-meter-01/revoke`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-faculty-token' },
    });
    assert.equal(revokeRes.status, 200);

    const revokedAttempt = await fetch(`${srv.baseUrl}/api/ingest-meter`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokData2.token}`,
      },
      body: JSON.stringify({
        buildingCode: 'CPL',
        resource: 'electricity',
        month: '2026-12',
        value: 14100,
      }),
    });
    assert.equal(revokedAttempt.status, 403);

    // 7. Mark reading synced & verify persistence
    const syncMark = await fetch(`${srv.baseUrl}/api/telemetry/mark-synced`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({ ids: [ingestBody.reading.id] }),
    });
    assert.equal(syncMark.status, 200);

    const feedRes = await fetch(`${srv.baseUrl}/api/telemetry/feed`, {
      headers: { Authorization: 'Bearer valid-faculty-token' },
    });
    const feedJson = (await feedRes.json()) as {
      readings: Array<{ id: string; syncedToAudit: boolean }>;
      devices: Array<{ deviceId: string; status: string }>;
    };
    assert.equal(feedJson.readings[0].syncedToAudit, true);
    assert.equal(feedJson.devices[0].status, 'revoked');
  } finally {
    await srv.close();
  }
});

test('POST /api/ecomind validates payloads and executes grounded function tool actions', async () => {
  const srv = await startTestServer({
    aiClientFactory: () =>
      ({
        interactions: {
          create: async (args: { previous_interaction_id?: string }) => {
            if (!args.previous_interaction_id) {
              return {
                id: 'int-1',
                steps: [
                  {
                    type: 'function_call',
                    id: 'call-1',
                    name: 'create_conservation_task',
                    arguments: {
                      title: 'Auto-sleep CPL lab monitors at 8 PM',
                      buildingCode: 'CPL',
                      departmentCode: 'CSE',
                      priority: 'high',
                      estimatedSavings: '850 kWh / month',
                    },
                  },
                ],
                output_text: '',
              };
            }
            return {
              id: 'int-2',
              steps: [],
              output_text: 'Created high-priority conservation task for CPL.',
            };
          },
        },
      }) as unknown as import('@google/genai').GoogleGenAI,
  });

  try {
    const res = await fetch(`${srv.baseUrl}/api/ecomind`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-faculty-token',
      },
      body: JSON.stringify({
        question: 'Create a high priority task for CPL monitors at 8 PM',
        campusSnapshot: {
          campusName: 'ABBS Bengaluru',
          totalBuildings: 1,
          totalElectricityKwh: 13920,
          totalWaterKl: 85,
          totalWasteKg: 145,
          activeAnomaliesCount: 1,
          openTasksCount: 2,
          buildings: [
            {
              code: 'CPL',
              name: 'Computer Labs',
              category: 'computer_lab',
              electricityKwh: 13920,
              waterKl: 85,
              wasteKg: 145,
              occupancy: 280,
              floorAreaSqm: 1940,
            },
          ],
          anomalies: [],
          tasks: [],
          interventions: [],
        },
      }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      answer: string;
      actions: Array<{ type: string; targetModule: string }>;
    };
    assert.match(body.answer, /CPL/);
    assert.equal(body.actions.length, 1);
    assert.equal(body.actions[0].type, 'create_task');
    assert.equal(body.actions[0].targetModule, 'tasks');
  } finally {
    await srv.close();
  }
});
