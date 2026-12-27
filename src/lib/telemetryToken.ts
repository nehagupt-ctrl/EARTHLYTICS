import crypto from 'node:crypto';

export interface TelemetryTokenPayload {
  jti?: string;
  deviceId: string;
  buildingCode?: string;
  issuedByUid: string;
  iat: number;
  exp: number;
}

const TOKEN_PREFIX = 'etk_v1';

/**
 * Generates an HMAC-SHA256 gateway token for Smart-Meter / BMS HTTP ingestion.
 */
export function signTelemetryToken(
  payload: Omit<TelemetryTokenPayload, 'iat' | 'exp'> & { ttlDays?: number; jti?: string },
  secret: string
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSec = Math.max(3600, (payload.ttlDays ?? 90) * 86400);
  const body: TelemetryTokenPayload = {
    jti: payload.jti?.trim() || crypto.randomBytes(8).toString('hex'),
    deviceId: payload.deviceId.trim().slice(0, 64),
    buildingCode: payload.buildingCode?.trim().toUpperCase().slice(0, 10) || undefined,
    issuedByUid: payload.issuedByUid.trim().slice(0, 128),
    iat: nowSec,
    exp: nowSec + ttlSec,
  };
  const encodedBody = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${TOKEN_PREFIX}.${encodedBody}`)
    .digest('base64url');
  return `${TOKEN_PREFIX}.${encodedBody}.${sig}`;
}

export type VerifyTelemetryTokenResult =
  | { ok: true; source: 'env_secret'; deviceId: string }
  | { ok: true; source: 'hmac'; payload: TelemetryTokenPayload }
  | { ok: false; reason: string };

function safeTimingEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Validates either a configured static BMS_INGEST_TOKEN or an HMAC-signed gateway token.
 */
export function verifyTelemetryToken(
  bearerToken: string,
  options: { envStaticToken?: string; hmacSecret: string }
): VerifyTelemetryTokenResult {
  const token = bearerToken.trim();
  if (!token) {
    return { ok: false, reason: 'Missing telemetry bearer token.' };
  }

  const staticSecret = options.envStaticToken?.trim();
  if (staticSecret && staticSecret !== 'MY_BMS_INGEST_TOKEN' && safeTimingEqual(token, staticSecret)) {
    return { ok: true, source: 'env_secret', deviceId: 'bms-static-gateway' };
  }

  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) {
    return { ok: false, reason: 'Invalid or unrecognized telemetry token.' };
  }

  const [, encodedBody, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', options.hmacSecret)
    .update(`${TOKEN_PREFIX}.${encodedBody}`)
    .digest('base64url');

  if (!safeTimingEqual(providedSig, expectedSig)) {
    return { ok: false, reason: 'Telemetry token signature verification failed.' };
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedBody, 'base64url').toString('utf8')
    ) as TelemetryTokenPayload;
    if (!decoded || typeof decoded.deviceId !== 'string' || typeof decoded.exp !== 'number') {
      return { ok: false, reason: 'Malformed telemetry token payload.' };
    }
    if (decoded.exp < Math.floor(Date.now() / 1000)) {
      return { ok: false, reason: 'Telemetry token has expired. Issue a new device token.' };
    }
    return { ok: true, source: 'hmac', payload: decoded };
  } catch {
    return { ok: false, reason: 'Malformed telemetry token encoding.' };
  }
}
