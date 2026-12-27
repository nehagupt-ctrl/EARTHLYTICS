import nodemailer from 'nodemailer';
import type { DetectedSpike } from './campusUpgrades';

export interface EmailProviderStatus {
  configured: boolean;
  provider: 'resend' | 'smtp' | 'none';
}

export function isEmailDeliveryConfigured(
  env: Record<string, string | undefined> = process.env
): EmailProviderStatus {
  const resendKey = env.RESEND_API_KEY?.trim();
  if (resendKey && resendKey !== 'MY_RESEND_API_KEY') {
    return { configured: true, provider: 'resend' };
  }
  const smtpHost = env.SMTP_HOST?.trim();
  const smtpUser = env.SMTP_USER?.trim();
  const smtpPass = env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass && smtpPass !== 'MY_SMTP_PASSWORD') {
    return { configured: true, provider: 'smtp' };
  }
  return { configured: false, provider: 'none' };
}

export function maskEmailRecipient(email: string): string {
  const clean = email.trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 1) return clean;
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  return `${local.slice(0, 2)}***@${domain}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildSpikeDigestEmail(params: {
  campusName: string;
  reportType: 'spike_alert' | 'faculty_digest';
  thresholdPct?: number;
  spikes: DetectedSpike[];
  summaryStats?: {
    totalElectricityKwh?: number;
    totalWaterKl?: number;
    totalWasteKg?: number;
    pendingReviews?: number;
    openTasks?: number;
  };
}): { subject: string; text: string; html: string } {
  const { campusName, reportType, thresholdPct = 15, spikes, summaryStats } = params;
  const safeCampus = campusName.trim() || 'ABBS Bengaluru';

  const subject =
    reportType === 'faculty_digest'
      ? `[Earthlytics] Weekly Sustainability & Audit Digest — ${safeCampus}`
      : `[Earthlytics Alert] ${spikes.length} Consumption Spike(s) >= +${thresholdPct}% — ${safeCampus}`;

  const textLines: string[] = [
    subject,
    '='.repeat(Math.min(72, subject.length)),
    '',
  ];

  if (summaryStats) {
    textLines.push(
      `Campus Snapshot: ${Math.round(summaryStats.totalElectricityKwh ?? 0).toLocaleString()} kWh electricity · ${Math.round(summaryStats.totalWaterKl ?? 0).toLocaleString()} kL water · ${Math.round(summaryStats.totalWasteKg ?? 0).toLocaleString()} kg waste`,
      `Pending Faculty Approvals: ${summaryStats.pendingReviews ?? 0} · Open Conservation Tasks: ${summaryStats.openTasks ?? 0}`,
      ''
    );
  }

  if (spikes.length === 0) {
    textLines.push(`No campus blocks currently exceed the +${thresholdPct}% spike threshold.`);
  } else {
    textLines.push('Flagged Resource Spikes:');
    spikes.slice(0, 15).forEach((s, idx) => {
      textLines.push(
        `${idx + 1}. [${s.severity.toUpperCase()}] ${s.buildingCode} (${s.buildingName}) · ${s.resource}: ${s.latestValue.toLocaleString()} ${s.unit} (+${s.deviationPct}% vs baseline ${s.baselineAvg} ${s.unit})`
      );
    });
  }

  textLines.push('', 'Generated automatically by Earthlytics Sustainability Platform.');

  const spikeRowsHtml =
    spikes.length === 0
      ? `<tr><td colspan="5" style="padding:10px;color:#52635b;">No campus blocks currently exceed the +${thresholdPct}% threshold.</td></tr>`
      : spikes
          .slice(0, 15)
          .map(
            (s) => `<tr>
            <td style="padding:8px 10px;border-bottom:1px solid #edf2ee;"><strong>${escapeHtml(s.buildingCode)}</strong><br><span style="font-size:12px;color:#52635b;">${escapeHtml(s.buildingName)}</span></td>
            <td style="padding:8px 10px;border-bottom:1px solid #edf2ee;text-transform:capitalize;">${escapeHtml(s.resource)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #edf2ee;text-align:right;font-variant-numeric:tabular-nums;">${s.latestValue.toLocaleString()} ${escapeHtml(s.unit)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #edf2ee;text-align:right;font-variant-numeric:tabular-nums;">${s.baselineAvg.toLocaleString()} ${escapeHtml(s.unit)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #edf2ee;text-align:right;font-weight:700;color:${s.severity === 'high' ? '#a63d32' : '#9c6b12'};">+${s.deviationPct}%</td>
          </tr>`
          )
          .join('');

  const summaryHtml = summaryStats
    ? `<div style="display:flex;gap:12px;flex-wrap:wrap;margin:14px 0;">
        <div style="background:#f6f8f5;border:1px solid #d9e2dc;border-radius:8px;padding:10px 14px;">
          <div style="font-size:11px;color:#52635b;">Electricity</div>
          <div style="font-size:16px;font-weight:700;color:#10201a;">${Math.round(summaryStats.totalElectricityKwh ?? 0).toLocaleString()} kWh</div>
        </div>
        <div style="background:#f6f8f5;border:1px solid #d9e2dc;border-radius:8px;padding:10px 14px;">
          <div style="font-size:11px;color:#52635b;">Water</div>
          <div style="font-size:16px;font-weight:700;color:#10201a;">${Math.round(summaryStats.totalWaterKl ?? 0).toLocaleString()} kL</div>
        </div>
        <div style="background:#f6f8f5;border:1px solid #d9e2dc;border-radius:8px;padding:10px 14px;">
          <div style="font-size:11px;color:#52635b;">Pending Approvals / Open Tasks</div>
          <div style="font-size:16px;font-weight:700;color:#10201a;">${summaryStats.pendingReviews ?? 0} pending · ${summaryStats.openTasks ?? 0} tasks</div>
        </div>
      </div>`
    : '';

  const html = `<!doctype html>
<html>
<body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#f6f8f5;color:#10201a;padding:24px;margin:0;">
  <div style="max-width:660px;margin:0 auto;background:#ffffff;border:1px solid #d9e2dc;border-radius:12px;overflow:hidden;">
    <div style="background:#10201a;color:#ffffff;padding:18px 22px;">
      <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#facc15;font-weight:700;">Earthlytics · ${escapeHtml(safeCampus)}</div>
      <h2 style="margin:6px 0 0;font-size:18px;">${reportType === 'faculty_digest' ? 'Weekly Sustainability & Faculty Audit Digest' : `Automated Spike Alert (${spikes.length} Flagged)`}</h2>
    </div>
    <div style="padding:20px 22px;">
      ${summaryHtml}
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px;">
        <thead>
          <tr style="background:#f6f8f5;color:#52635b;">
            <th style="text-align:left;padding:8px 10px;">Building</th>
            <th style="text-align:left;padding:8px 10px;">Resource</th>
            <th style="text-align:right;padding:8px 10px;">Latest</th>
            <th style="text-align:right;padding:8px 10px;">Baseline</th>
            <th style="text-align:right;padding:8px 10px;">Delta</th>
          </tr>
        </thead>
        <tbody>${spikeRowsHtml}</tbody>
      </table>
      <p style="font-size:12px;color:#52635b;margin:18px 0 0;">Sent automatically via Earthlytics server-side alert dispatcher.</p>
    </div>
  </div>
</body>
</html>`;

  return {
    subject,
    text: textLines.join('\n'),
    html,
  };
}

export interface SendAlertEmailResult {
  ok: boolean;
  provider: 'resend' | 'smtp' | 'none';
  messageId?: string;
  status?: number;
  error?: string;
}

export async function sendAlertEmail(
  params: {
    to: string;
    subject: string;
    text: string;
    html: string;
  },
  deps?: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    createTransportFn?: typeof nodemailer.createTransport;
  }
): Promise<SendAlertEmailResult> {
  const env = deps?.env ?? process.env;
  const fetchImpl = deps?.fetchImpl ?? fetch;
  const createTransportFn = deps?.createTransportFn ?? nodemailer.createTransport;

  const status = isEmailDeliveryConfigured(env);
  if (!status.configured) {
    return {
      ok: false,
      provider: 'none',
      status: 503,
      error:
        'Server email delivery is not configured. Add RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS in Settings > Secrets, or use the manual mailto draft fallback.',
    };
  }

  if (status.provider === 'resend') {
    const apiKey = env.RESEND_API_KEY!.trim();
    const from = env.RESEND_FROM_EMAIL?.trim() || 'Earthlytics ABBS <onboarding@resend.dev>';
    try {
      const resp = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
        signal: AbortSignal.timeout(7000),
      });
      const json = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!resp.ok) {
        return {
          ok: false,
          provider: 'resend',
          status: 502,
          error: json.message || `Resend email API responded with HTTP ${resp.status}.`,
        };
      }
      return {
        ok: true,
        provider: 'resend',
        messageId: json.id || `resend-${Date.now()}`,
        status: 200,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: 'resend',
        status: 502,
        error: err instanceof Error ? err.message : 'Resend delivery request failed.',
      };
    }
  }

  // Nodemailer SMTP transport
  const port = Number(env.SMTP_PORT) || 587;
  const secure = port === 465;
  const from = env.SMTP_FROM?.trim() || `Earthlytics ABBS <${env.SMTP_USER!.trim()}>`;
  try {
    const transporter = createTransportFn({
      host: env.SMTP_HOST!.trim(),
      port,
      secure,
      auth: {
        user: env.SMTP_USER!.trim(),
        pass: env.SMTP_PASS!.trim(),
      },
    });
    const info = await transporter.sendMail({
      from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return {
      ok: true,
      provider: 'smtp',
      messageId: info.messageId || `smtp-${Date.now()}`,
      status: 200,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      provider: 'smtp',
      status: 502,
      error: err instanceof Error ? err.message : 'SMTP delivery failed.',
    };
  }
}
