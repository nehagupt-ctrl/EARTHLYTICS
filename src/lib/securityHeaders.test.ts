import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContentSecurityPolicy, buildSecurityHeaders } from './securityHeaders.ts';

test('buildContentSecurityPolicy allows Firebase, Google Fonts, AI Studio iframe, and workers without unsafe-eval', () => {
  const csp = buildContentSecurityPolicy({ isProd: true });
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("worker-src 'self' blob:"));
  assert.ok(csp.includes('https://firebasestorage.googleapis.com'));
  assert.ok(csp.includes('https://aistudio.google.com'));
  assert.ok(!csp.includes("'unsafe-eval'"));
  assert.ok(!csp.includes('ws://localhost'));
});

test('buildContentSecurityPolicy adds localhost websocket connect-src only in development', () => {
  const devCsp = buildContentSecurityPolicy({ isProd: false });
  assert.ok(devCsp.includes('ws://localhost:*'));
});

test('buildSecurityHeaders emits COOP same-origin-allow-popups, nosniff, and conditional HSTS', () => {
  const httpHeaders = buildSecurityHeaders({ isProd: false, isHttps: false });
  assert.equal(httpHeaders['X-Content-Type-Options'], 'nosniff');
  assert.equal(httpHeaders['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
  assert.ok(httpHeaders['Permissions-Policy'].includes('microphone=(self)'));
  assert.equal(httpHeaders['Strict-Transport-Security'], undefined);
  assert.equal(httpHeaders['X-Frame-Options'], undefined);

  const httpsHeaders = buildSecurityHeaders({ isProd: true, isHttps: true });
  assert.equal(httpsHeaders['Strict-Transport-Security'], 'max-age=31536000; includeSubDomains');
});
