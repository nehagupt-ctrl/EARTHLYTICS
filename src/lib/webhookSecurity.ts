import type { AlertChannelType } from '../types/earthlytics';
import type { DetectedSpike } from './campusUpgrades';

export type WebhookValidationResult =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

const PRIVATE_HOST_NAMES = new Set([
  'localhost',
  'ip6-localhost',
  'metadata.google.internal',
  'metadata',
]);

function isBlockedIpAddress(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();

  // Block integer/hex/octal obfuscated IP literals like 2130706433 or 0x7f000001
  if (/^\d+$/.test(clean) || /^0x[0-9a-f]+$/i.test(clean)) {
    return true;
  }

  // IPv6 checks (loopback, unspecified, link-local, unique-local, mapped IPv4)
  if (clean.includes(':')) {
    if (
      clean === '::1' ||
      clean === '::' ||
      clean.startsWith('fe80:') ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('::ffff:127.') ||
      clean.startsWith('::ffff:10.') ||
      clean.startsWith('::ffff:192.168.') ||
      clean.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    if (/^::ffff:172\.(1[6-9]|2\d|3[01])\./.test(clean)) {
      return true;
    }
    return false;
  }

  // Standard dotted-quad IPv4 checks
  const ipv4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4Match) return false;

  const octets = ipv4Match.slice(1).map((n) => Number(n));
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return true;
  }

  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true; // Unspecified, RFC1918, Loopback
  if (a === 169 && b === 254) return true; // Link-local & Cloud Metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  return false;
}

/**
 * Validates that an outbound alert webhook URL is HTTPS, credential-free,
 * and targets a public domain rather than localhost, metadata, or private subnets.
 */
export function validateWebhookUrl(rawUrl: string): WebhookValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    return { ok: false, reason: 'Webhook URL must be between 1 and 500 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Enter a valid HTTPS webhook URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only encrypted HTTPS webhook endpoints are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Webhook URLs must not embed credentials.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || !hostname.includes('.') || PRIVATE_HOST_NAMES.has(hostname)) {
    return { ok: false, reason: 'Internal, localhost, and unqualified hostnames are blocked.' };
  }

  if (
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost') ||
    isBlockedIpAddress(hostname)
  ) {
    return { ok: false, reason: 'Private, loopback, or cloud metadata addresses are blocked.' };
  }

  return { ok: true, url: parsed };
}

export function maskWebhookTarget(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.hostname}${parsed.pathname.slice(0, 18)}${parsed.pathname.length > 18 ? '…' : ''}`;
  } catch {
    return 'webhook';
  }
}

export function formatSpikeAlertPayload(params: {
  channelType: AlertChannelType;
  campusName: string;
  channelLabel?: string;
  thresholdPct: number;
  recipientEmail?: string;
  spikes: DetectedSpike[];
}): Record<string, unknown> {
  const { channelType, campusName, channelLabel, thresholdPct, recipientEmail, spikes } = params;
  const topLines = spikes.slice(0, 8).map(
    (s, idx) => `${idx + 1}. [${s.severity.toUpperCase()}] ${s.buildingCode} ${s.resource}: ${s.latestValue.toLocaleString()} ${s.unit} (+${s.deviationPct}% vs baseline ${s.baselineAvg} ${s.unit})`
  );
  const headline = `Earthlytics Alert (${campusName}): ${spikes.length} spike(s) >= +${thresholdPct}%`;

  if (channelType === 'slack') {
    return {
      text: `${headline}\n${topLines.join('\n')}`,
      blocks: [
        {
          type: 'header',
          text: { type: 'plain_text', text: headline.slice(0, 140), emoji: true },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text:
              topLines.length > 0
                ? topLines.join('\n')
                : 'Manual alert check triggered — zero blocks currently exceed threshold.',
          },
        },
        {
          type: 'context',
          elements: [
            {
              type: 'mrkdwn',
              text: `Channel: ${channelLabel || 'Campus Operations'} · Escalation contact: ${recipientEmail || 'estate@abbs.edu.in'}`,
            },
          ],
        },
      ],
    };
  }

  if (channelType === 'teams') {
    return {
      '@type': 'MessageCard',
      '@context': 'https://schema.org/extensions',
      themeColor: 'A63D32',
      summary: headline,
      sections: [
        {
          activityTitle: headline,
          activitySubtitle: `${campusName} · Threshold >= +${thresholdPct}%`,
          facts: spikes.slice(0, 6).map((s) => ({
            name: `${s.buildingCode} (${s.resource})`,
            value: `${s.latestValue.toLocaleString()} ${s.unit} (+${s.deviationPct}%)`,
          })),
          text: topLines.join('\n\n') || 'Manual test check completed.',
        },
      ],
    };
  }

  return {
    event: 'earthlytics.spike_alert',
    campusName,
    channelLabel: channelLabel || 'Webhook Endpoint',
    thresholdPct,
    recipientEmail: recipientEmail || '',
    dispatchedAt: new Date().toISOString(),
    spikesCount: spikes.length,
    spikes: spikes.slice(0, 12).map((s) => ({
      buildingCode: s.buildingCode,
      buildingName: s.buildingName,
      resource: s.resource,
      month: s.latestMonth,
      latestValue: s.latestValue,
      baselineAvg: s.baselineAvg,
      unit: s.unit,
      deviationPct: s.deviationPct,
      severity: s.severity,
    })),
  };
}
