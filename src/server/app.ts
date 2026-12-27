import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { z } from 'zod';
import { buildSecurityHeaders } from '../lib/securityHeaders.ts';
import {
  formatSpikeAlertPayload,
  maskWebhookTarget,
  validateWebhookUrl,
} from '../lib/webhookSecurity.ts';
import { signTelemetryToken, verifyTelemetryToken } from '../lib/telemetryToken.ts';
import { TelemetryPersistenceStore } from '../lib/telemetryStore.ts';
import {
  buildSpikeDigestEmail,
  isEmailDeliveryConfigured,
  maskEmailRecipient,
  sendAlertEmail,
  type SendAlertEmailResult,
} from '../lib/emailAlert.ts';
import type {
  EcoMindExecutedAction,
  TelemetryDeviceRecord,
  TelemetryIngestRecord,
} from '../types/earthlytics.ts';

export interface CreateEarthlyticsAppOptions {
  telemetryStorePath?: string;
  hmacSecret?: string;
  isProd?: boolean;
  firebaseProjectId?: string | null;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  verifyIdTokenFn?: (token: string) => Promise<Partial<DecodedIdToken>>;
  aiClientFactory?: () => GoogleGenAI | null;
  audioAiClientFactory?: () => GoogleGenAI | null;
  emailSender?: (params: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }) => Promise<SendAlertEmailResult>;
}

function readDefaultFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: unknown };
    const id = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
    if (!id || id === 'remixed-project-id') return null;
    return id;
  } catch {
    return null;
  }
}

export function extractBearerToken(headerValue?: string | string[]): string | null {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/^\s*Bearer\s+(\S+)\s*$/i);
  return match && match[1] ? match[1].trim() : null;
}

const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(2000),
});

const CampusSnapshotSchema = z.object({
  campusName: z.string().max(160),
  totalBuildings: z.number().int().min(0).max(100),
  totalElectricityKwh: z.number().min(0).max(10_000_000),
  totalWaterKl: z.number().min(0).max(1_000_000),
  totalWasteKg: z.number().min(0).max(10_000_000),
  activeAnomaliesCount: z.number().int().min(0).max(500),
  openTasksCount: z.number().int().min(0).max(500),
  buildings: z
    .array(
      z.object({
        code: z.string().max(10),
        name: z.string().max(120),
        category: z.string().max(40),
        isConcept: z.boolean().optional(),
        electricityKwh: z.number().min(0).max(1_000_000),
        waterKl: z.number().min(0).max(100_000),
        wasteKg: z.number().min(0).max(1_000_000),
        occupancy: z.number().min(0).max(5000),
        floorAreaSqm: z.number().min(0).max(50000),
      })
    )
    .max(30),
  anomalies: z
    .array(
      z.object({
        buildingCode: z.string().max(10),
        resource: z.string().max(30),
        severity: z.string().max(20),
        summary: z.string().max(240),
      })
    )
    .max(25),
  tasks: z
    .array(
      z.object({
        title: z.string().max(160),
        status: z.string().max(30),
        buildingCode: z.string().max(10),
        estimatedSavings: z.string().max(120),
      })
    )
    .max(30),
  interventions: z
    .array(
      z.object({
        title: z.string().max(160),
        status: z.string().max(30),
        impactSummary: z.string().max(200),
      })
    )
    .max(25),
});

const EcoMindRequestSchema = z.object({
  question: z.string().trim().min(1).max(1500),
  history: z.array(MessageSchema).max(12).optional().default([]),
  buildingFocus: z.string().max(10).optional(),
  roleMode: z.enum(['manage', 'monitor', 'explore']).optional().default('explore'),
  campusSnapshot: CampusSnapshotSchema,
});

const ECOMIND_TOOLS = [
  {
    type: 'function' as const,
    name: 'create_conservation_task',
    description:
      'Create a new campus sustainability conservation task for a building and department.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Concise action title for the task.' },
        buildingCode: {
          type: 'string',
          description: '3-letter building code such as CPL, HST, ADM, ARY, CHN, LIB, BMR, CAF, RAT, SPT.',
        },
        departmentCode: {
          type: 'string',
          enum: ['CSE', 'ENV', 'SCI', 'MEC', 'ADM', 'FAC'],
          description: 'Responsible campus department.',
        },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'Task urgency level.',
        },
        estimatedSavings: {
          type: 'string',
          description: 'Estimated resource savings, e.g. 900 kWh / month.',
        },
        dueDate: {
          type: 'string',
          description: 'Due date formatted YYYY-MM-DD.',
        },
      },
      required: ['title', 'buildingCode', 'priority'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_anomaly_status',
    description:
      'Update the investigation status of an existing campus resource anomaly alert.',
    parameters: {
      type: 'object',
      properties: {
        buildingCode: {
          type: 'string',
          description: '3-letter building code of the anomaly (optional if targeting most recent open anomaly).',
        },
        resource: {
          type: 'string',
          enum: ['electricity', 'water', 'waste'],
          description: 'Resource type of the anomaly if specified.',
        },
        status: {
          type: 'string',
          enum: ['open', 'investigating', 'resolved'],
          description: 'New investigation workflow status.',
        },
        note: { type: 'string', description: 'Short context note for the status change.' },
      },
      required: ['status'],
    },
  },
  {
    type: 'function' as const,
    name: 'log_field_meter_reading',
    description:
      'Submit a building utility meter reading into the Earthlytics verification queue.',
    parameters: {
      type: 'object',
      properties: {
        buildingCode: { type: 'string', description: '3-letter campus building code.' },
        resource: { type: 'string', enum: ['electricity', 'water', 'waste'] },
        month: { type: 'string', description: 'Billing month in YYYY-MM format (default 2026-12).' },
        value: { type: 'number', description: 'Measured numeric reading in kWh, kL, or kg.' },
        notes: { type: 'string', description: 'Field verification note.' },
      },
      required: ['buildingCode', 'resource', 'value'],
    },
  },
  {
    type: 'function' as const,
    name: 'prepare_spike_alert',
    description:
      'Queue or open the campus spike alert notification check for a building or threshold.',
    parameters: {
      type: 'object',
      properties: {
        buildingCode: { type: 'string', description: 'Optional 3-letter building focus.' },
        thresholdPct: { type: 'number', description: 'Percentage spike threshold, e.g. 15.' },
      },
    },
  },
];

const TaskToolSchema = z.object({
  title: z.string().trim().min(2).max(160),
  buildingCode: z.string().trim().toUpperCase().max(10),
  departmentCode: z.enum(['CSE', 'ENV', 'SCI', 'MEC', 'ADM', 'FAC']).optional().default('ENV'),
  priority: z.enum(['low', 'medium', 'high']).optional().default('high'),
  estimatedSavings: z.string().max(120).optional().default('TBD'),
  dueDate: z.string().max(20).optional().default('2027-01-31'),
});

const AnomalyToolSchema = z.object({
  buildingCode: z.string().trim().toUpperCase().max(10).optional(),
  resource: z.enum(['electricity', 'water', 'waste']).optional(),
  status: z.enum(['open', 'investigating', 'resolved']),
  note: z.string().max(200).optional().default(''),
});

const MeterToolSchema = z.object({
  buildingCode: z.string().trim().toUpperCase().max(10),
  resource: z.enum(['electricity', 'water', 'waste']),
  month: z.string().regex(/^\d{4}-\d{2}$/).catch('2026-12'),
  value: z.number().min(0.01).max(10_000_000),
  notes: z.string().max(250).optional().default('Logged via EcoMind AI'),
});

const ALLOWED_BILL_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
] as const;

const BillScanRequestSchema = z.object({
  fileBase64: z.string().min(32).max(6_000_000),
  mimeType: z.enum(ALLOWED_BILL_MIMES),
  fileName: z.string().max(160).optional().default('utility-bill'),
});

const BillScanOutputSchema = z.object({
  utilityProvider: z.string().max(80).default('Unknown'),
  resource: z.enum(['electricity', 'water', 'waste']).default('electricity'),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/).catch('2026-12'),
  consumptionValue: z.number().min(0).max(10_000_000),
  consumptionUnit: z.enum(['kWh', 'MWh', 'kL', 'L', 'kg', 'tonnes']).default('kWh'),
  totalAmountInr: z.number().min(0).max(50_000_000).optional().default(0),
  tariffSlab: z.string().max(80).optional().default('Standard'),
  accountOrMeterId: z.string().max(80).optional().default(''),
  confidence: z.enum(['high', 'medium', 'low']).default('medium'),
  notes: z.string().max(300).optional().default(''),
});

const AudioTranscribeRequestSchema = z.object({
  audioBase64: z.string().min(32).max(5_000_000),
  mimeType: z.enum(['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/ogg']),
});

const SpikeItemSchema = z.object({
  id: z.string().max(80),
  buildingId: z.string().max(32),
  buildingCode: z.string().max(10),
  buildingName: z.string().max(120),
  resource: z.enum(['electricity', 'water', 'waste']),
  latestMonth: z.string().max(20),
  latestValue: z.number(),
  baselineAvg: z.number(),
  unit: z.enum(['kWh', 'kL', 'kg']),
  deviationPct: z.number(),
  severity: z.enum(['medium', 'high']),
  summary: z.string().max(300),
});

const AlertDispatchRequestSchema = z.object({
  channelType: z.enum(['slack', 'teams', 'webhook']),
  webhookUrl: z.string().trim().min(10).max(500),
  channelLabel: z.string().max(80).optional().default('Campus Operations'),
  thresholdPct: z.number().min(5).max(100).default(15),
  recipientEmail: z.string().max(160).optional().default(''),
  campusName: z.string().max(160).default('ABBS Bengaluru'),
  spikes: z.array(SpikeItemSchema).max(25),
});

const EmailAlertRequestSchema = z.object({
  to: z.string().trim().email().max(160),
  reportType: z.enum(['spike_alert', 'faculty_digest']).optional().default('spike_alert'),
  campusName: z.string().max(160).optional().default('ABBS Bengaluru'),
  thresholdPct: z.number().min(5).max(100).optional().default(15),
  spikes: z.array(SpikeItemSchema).max(25).optional().default([]),
  summaryStats: z
    .object({
      totalElectricityKwh: z.number().min(0).optional(),
      totalWaterKl: z.number().min(0).optional(),
      totalWasteKg: z.number().min(0).optional(),
      pendingReviews: z.number().int().min(0).optional(),
      openTasks: z.number().int().min(0).optional(),
    })
    .optional(),
});

const TelemetryTokenRequestSchema = z.object({
  deviceId: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-zA-Z0-9_.\-]+$/),
  label: z.string().trim().min(1).max(120).optional(),
  buildingCode: z
    .string()
    .trim()
    .toUpperCase()
    .max(10)
    .regex(/^[A-Z0-9_-]*$/)
    .optional(),
});

const TelemetryDeviceSyncSchema = z.object({
  devices: z
    .array(
      z.object({
        deviceId: z.string().trim().min(2).max(64).regex(/^[a-zA-Z0-9_.\-]+$/),
        label: z.string().trim().min(1).max(120),
        buildingCode: z.string().trim().max(10).optional(),
        status: z.enum(['active', 'revoked']),
        tokenId: z.string().min(1).max(64),
        issuedByUid: z.string().min(1).max(128),
        issuedAt: z.string().max(40),
        expiresAt: z.string().max(40),
        revokedAt: z.string().max(40).optional(),
        lastSeenAt: z.string().max(40).optional(),
        lastReadingSummary: z.string().max(160).optional(),
      })
    )
    .max(100),
});

const SpikeRuleUpdateSchema = z.object({
  enabled: z.boolean(),
  thresholdPct: z.number().min(5).max(100),
  channelType: z.enum(['slack', 'teams', 'webhook', 'email']),
  webhookUrl: z.string().max(500).optional().default(''),
  emailTo: z.string().max(160).optional().default(''),
});

const MarkSyncedSchema = z.object({
  ids: z.array(z.string().min(1).max(80)).max(150),
});

const IngestMeterSchema = z.object({
  deviceId: z.string().trim().min(2).max(64).optional(),
  buildingCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(10)
    .regex(/^[A-Z0-9_-]+$/),
  resource: z.enum(['electricity', 'water', 'waste']),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  value: z.number().min(0).max(10_000_000),
  unit: z.enum(['kWh', 'kL', 'kg']).optional(),
  notes: z.string().max(300).optional().default('Automated BMS / Smart-Meter push'),
});

export function createEarthlyticsApp(options: CreateEarthlyticsAppOptions = {}) {
  const env = options.env ?? process.env;
  const isProd = options.isProd ?? env.NODE_ENV === 'production';
  const fetchImpl = options.fetchImpl ?? fetch;
  const firebaseProjectId =
    options.firebaseProjectId !== undefined
      ? options.firebaseProjectId
      : readDefaultFirebaseProjectId();
  const telemetryHmacSecret =
    options.hmacSecret ??
    (env.TELEMETRY_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex'));

  const telemetryStore = new TelemetryPersistenceStore(options.telemetryStorePath);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const secHeaders = buildSecurityHeaders({ isProd, isHttps });
    for (const [header, value] of Object.entries(secHeaders)) {
      res.setHeader(header, value);
    }
    next();
  });

  const defaultJsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/scan-bill' || req.path === '/api/transcribe-audio') {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  const requestHits = new Map<string, { count: number; resetAt: number }>();
  function checkRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = requestHits.get(ip);
    if (!entry || now > entry.resetAt) {
      requestHits.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= 25) return false;
    entry.count += 1;
    return true;
  }

  const billScanHits = new Map<string, { count: number; resetAt: number }>();
  function checkBillRateLimit(ip: string): boolean {
    const now = Date.now();
    const entry = billScanHits.get(ip);
    if (!entry || now > entry.resetAt) {
      billScanHits.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= 15) return false;
    entry.count += 1;
    return true;
  }

  function getAiClient(): GoogleGenAI | null {
    if (options.aiClientFactory) return options.aiClientFactory();
    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  function getAudioAiClient(): GoogleGenAI | null {
    if (options.audioAiClientFactory) return options.audioAiClientFactory();
    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
    return new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  function getAdminAuth() {
    if (!firebaseProjectId) return null;
    const adminApp = getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId });
    return getAuth(adminApp);
  }

  async function requireFirebaseAuth(
    req: Request,
    res: Response,
    next: express.NextFunction
  ): Promise<void> {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({
        error: 'Please sign in with your Google account to use Earthlytics features.',
      });
      return;
    }

    try {
      let decoded: Partial<DecodedIdToken>;
      if (options.verifyIdTokenFn) {
        decoded = await options.verifyIdTokenFn(token);
      } else {
        const adminAuth = getAdminAuth();
        if (!adminAuth) {
          res.status(503).json({
            error: 'Authentication verification is unavailable because Firebase project configuration is missing.',
          });
          return;
        }
        decoded = await adminAuth.verifyIdToken(token);
      }

      if (decoded.email_verified === false) {
        res.status(403).json({
          error: 'A verified Google account email is required to access protected tools.',
        });
        return;
      }
      res.locals.firebaseUser = decoded;
      next();
    } catch {
      res.status(401).json({
        error: 'Your sign-in session has expired or is invalid. Please sign in again.',
      });
    }
  }

  const dispatchEmail =
    options.emailSender ??
    ((mail) =>
      sendAlertEmail(mail, {
        env,
        fetchImpl,
      }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const aiReady = Boolean(
      env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    const emailStatus = isEmailDeliveryConfigured(env);
    res.json({
      status: 'ok',
      service: 'earthlytics-api',
      aiConfigured: aiReady,
      authRequired: true,
      authConfigured: Boolean(firebaseProjectId || options.verifyIdTokenFn),
      emailConfigured: emailStatus.configured,
      emailProvider: emailStatus.provider,
      persistedTelemetryCount: telemetryStore.getReadings(200).length,
      registeredDevicesCount: telemetryStore.getDevices().length,
    });
  });

  app.post('/api/ecomind', requireFirebaseAuth, async (req: Request, res: Response) => {
    const firebaseUser = res.locals.firebaseUser as DecodedIdToken | undefined;
    const rateLimitKey = firebaseUser?.uid || req.ip || 'local';
    if (!checkRateLimit(rateLimitKey)) {
      res.status(429).json({
        error: 'Too many EcoMind AI requests. Please wait a moment and try again.',
      });
      return;
    }

    const parsed = EcoMindRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid request payload for EcoMind AI.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'EcoMind AI is waiting for GEMINI_API_KEY to be configured in Settings > Secrets.',
      });
      return;
    }

    const { question, history, buildingFocus, roleMode, campusSnapshot } = parsed.data;
    const systemInstruction = [
      'You are EcoMind AI, the campus sustainability analyst & workflow operator for Acharya Bangalore B-School (ABBS), Bengaluru (Andrahalli Main Road, Off Magadi Road).',
      'STRICT GROUNDING RULE: Answer strictly using the LIVE CAMPUS AUDIT SNAPSHOT provided below. Never fabricate readings, meters, savings, or buildings outside the snapshot.',
      'TOOL CALLING RULE: Whenever a user asks to create a conservation task, mark or update an anomaly alert status, log a meter reading, or run a spike alert check, ALWAYS invoke the matching tool function(s) before giving your concise confirmation.',
      'Clearly note when a record refers to a proposed concept kiosk (ENK, WSK, WTK — labeled Concept, not verified installed hardware) or the Hostel Zone (HST — near-campus residential reference).',
      'Keep responses concise, actionable, well-structured with clean headings or bullet points, and cite exact building codes and numbers with units (kWh, kL, kg).',
      `Current user view mode: ${roleMode}.`,
      buildingFocus ? `Primary building focus code: ${buildingFocus}.` : '',
      '',
      'LIVE CAMPUS AUDIT SNAPSHOT (JSON):',
      JSON.stringify(campusSnapshot),
    ]
      .filter(Boolean)
      .join('\n');

    const priorTranscript = history
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'User' : 'EcoMind'}: ${m.content}`)
      .join('\n\n');

    const prompt = priorTranscript
      ? `Conversation context:\n${priorTranscript}\n\nLatest user instruction:\n${question}`
      : question;

    try {
      const interaction1 = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: systemInstruction,
        tools: ECOMIND_TOOLS,
        generation_config: { thinking_level: 'low' },
      });

      const functionCalls = (interaction1.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      const actions: EcoMindExecutedAction[] = [];
      let answer = interaction1.output_text?.trim() || '';

      if (functionCalls.length > 0) {
        const validCodes = new Set(campusSnapshot.buildings.map((b) => b.code.toUpperCase()));
        const resultSteps = functionCalls.map((call) => {
          const rawArgs =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, unknown>)
              : {};

          if (call.name === 'create_conservation_task') {
            const check = TaskToolSchema.safeParse(rawArgs);
            if (!check.success || !validCodes.has(check.data.buildingCode)) {
              return {
                type: 'function_result' as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({ ok: false, error: 'Invalid building code or task parameters.' }),
              };
            }
            const action: EcoMindExecutedAction = {
              type: 'create_task',
              summary: `Created ${check.data.priority}-priority task for ${check.data.buildingCode}: ${check.data.title}`,
              targetModule: 'tasks',
              payload: check.data,
            };
            actions.push(action);
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({ ok: true, scheduled: action.summary }),
            };
          }

          if (call.name === 'update_anomaly_status') {
            const check = AnomalyToolSchema.safeParse(rawArgs);
            if (!check.success) {
              return {
                type: 'function_result' as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({ ok: false, error: 'Invalid anomaly update parameters.' }),
              };
            }
            const action: EcoMindExecutedAction = {
              type: 'update_anomaly',
              summary: `Updated ${check.data.buildingCode || 'latest open'} anomaly to "${check.data.status}"`,
              targetModule: 'anomalies',
              payload: check.data,
            };
            actions.push(action);
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({ ok: true, updated: action.summary }),
            };
          }

          if (call.name === 'log_field_meter_reading') {
            const check = MeterToolSchema.safeParse(rawArgs);
            if (!check.success || !validCodes.has(check.data.buildingCode)) {
              return {
                type: 'function_result' as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({ ok: false, error: 'Invalid building or reading value.' }),
              };
            }
            const unit =
              check.data.resource === 'electricity'
                ? 'kWh'
                : check.data.resource === 'water'
                  ? 'kL'
                  : 'kg';
            const action: EcoMindExecutedAction = {
              type: 'log_meter_reading',
              summary: `Logged ${check.data.value.toLocaleString()} ${unit} (${check.data.resource}) for ${check.data.buildingCode} (${check.data.month})`,
              targetModule: 'review_inbox',
              payload: { ...check.data, unit },
            };
            actions.push(action);
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({ ok: true, logged: action.summary }),
            };
          }

          if (call.name === 'prepare_spike_alert') {
            const thresholdPct =
              typeof rawArgs.thresholdPct === 'number' && rawArgs.thresholdPct >= 5
                ? Math.min(100, rawArgs.thresholdPct)
                : 15;
            const bCode =
              typeof rawArgs.buildingCode === 'string'
                ? rawArgs.buildingCode.trim().toUpperCase().slice(0, 10)
                : '';
            const action: EcoMindExecutedAction = {
              type: 'prepare_spike_alert',
              summary: `Triggered campus spike check${bCode ? ` (${bCode})` : ''} at >= +${thresholdPct}%`,
              targetModule: 'anomalies',
              payload: { buildingCode: bCode, thresholdPct },
            };
            actions.push(action);
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify({ ok: true, executed: action.summary }),
            };
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({ ok: false, error: `Unsupported tool ${call.name}` }),
          };
        });

        const interaction2 = await ai.interactions.create({
          model: 'gemini-helium',
          previous_interaction_id: interaction1.id,
          input: resultSteps,
          system_instruction: systemInstruction,
          tools: ECOMIND_TOOLS,
          generation_config: { thinking_level: 'low' },
        });

        answer =
          interaction2.output_text?.trim() ||
          actions.map((a) => `• ${a.summary}`).join('\n');
      }

      if (!answer) {
        res.status(502).json({
          error: 'EcoMind AI returned an empty response. Please try rephrasing your question.',
        });
        return;
      }

      res.json({
        answer,
        model: 'gemini-helium',
        groundedBuildings: campusSnapshot.buildings.length,
        actions,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upstream AI service error.';
      const status =
        message.includes('429') || message.toLowerCase().includes('quota')
          ? 429
          : message.includes('401') || message.includes('403') || message.includes('API_KEY')
            ? 502
            : 500;
      res.status(status).json({
        error:
          status === 429
            ? 'EcoMind AI reached a temporary quota limit. Please try again shortly.'
            : status === 502
              ? 'EcoMind AI could not authenticate with Gemini. Please verify GEMINI_API_KEY in Settings > Secrets.'
              : 'EcoMind AI encountered an error analyzing the campus audit snapshot.',
      });
    }
  });

  app.post(
    '/api/scan-bill',
    requireFirebaseAuth,
    express.json({ limit: '6mb' }),
    async (req: Request, res: Response) => {
      const firebaseUser = res.locals.firebaseUser as DecodedIdToken | undefined;
      const rateLimitKey = firebaseUser?.uid || req.ip || 'local';
      if (!checkBillRateLimit(rateLimitKey)) {
        res.status(429).json({
          error: 'Too many bill scan requests. Please wait a minute and try again.',
        });
        return;
      }

      const parsed = BillScanRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Upload a valid PNG, JPEG, WebP, or PDF bill (max ~4 MB).',
          details: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const { fileBase64, mimeType, fileName } = parsed.data;
      const strippedBase64 = fileBase64.replace(/^data:[^;]+;base64,/, '').trim();
      const decodedBytes = Math.floor((strippedBase64.length * 3) / 4);
      if (decodedBytes === 0 || decodedBytes > 4 * 1024 * 1024) {
        res.status(400).json({
          error: 'Bill file must be between 1 byte and 4 MB.',
        });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Bill Scanner needs GEMINI_API_KEY configured in Settings > Secrets. You can still enter bill values manually below.',
        });
        return;
      }

      const isPdf = mimeType === 'application/pdf';
      const mediaBlock = isPdf
        ? { type: 'document' as const, mime_type: mimeType, data: strippedBase64 }
        : { type: 'image' as const, mime_type: mimeType, data: strippedBase64 };

      const extractionPrompt = [
        'Extract structured utility bill fields from this Indian utility bill (commonly BESCOM electricity, BWSSB water, or waste haul invoice).',
        'Return consumptionValue as a positive number in its billed unit (kWh, MWh, kL, L, kg, or tonnes).',
        'Normalize billingMonth to YYYY-MM using the bill period end month.',
        'If a field is unreadable or absent, use reasonable empty defaults and set confidence to "low" or "medium".',
        'Never invent meter numbers not present in the document.',
        `Uploaded filename hint: ${fileName.replace(/[\r\n]/g, ' ').slice(0, 100)}`,
      ].join(' ');

      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: [mediaBlock, { type: 'text', text: extractionPrompt }],
          system_instruction:
            'You are an accurate utility bill OCR parser for ABBS Bengaluru campus sustainability audits. Return only verified JSON matching the requested schema.',
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                utilityProvider: { type: 'string' },
                resource: { type: 'string', enum: ['electricity', 'water', 'waste'] },
                billingMonth: { type: 'string' },
                consumptionValue: { type: 'number' },
                consumptionUnit: {
                  type: 'string',
                  enum: ['kWh', 'MWh', 'kL', 'L', 'kg', 'tonnes'],
                },
                totalAmountInr: { type: 'number' },
                tariffSlab: { type: 'string' },
                accountOrMeterId: { type: 'string' },
                confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                notes: { type: 'string' },
              },
              required: [
                'utilityProvider',
                'resource',
                'billingMonth',
                'consumptionValue',
                'consumptionUnit',
                'confidence',
              ],
            },
          },
          store: false,
        });

        const rawJson = interaction.output_text?.trim();
        if (!rawJson) {
          res.status(502).json({ error: 'Bill Scanner could not read text from this file.' });
          return;
        }

        const cleanedJson = rawJson
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        let candidate: unknown;
        try {
          candidate = JSON.parse(cleanedJson);
        } catch {
          res.status(502).json({
            error: 'Bill Scanner received unreadable formatting. Please retry or enter values manually.',
          });
          return;
        }
        const validated = BillScanOutputSchema.safeParse(candidate);
        if (!validated.success) {
          res.status(502).json({
            error: 'Extracted bill fields were incomplete. Please double-check or enter values manually.',
          });
          return;
        }

        res.json({ extracted: validated.data, model: 'gemini-helium' });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Upstream OCR error.';
        const status =
          message.includes('429') || message.toLowerCase().includes('quota')
            ? 429
            : message.includes('401') || message.includes('403') || message.includes('API_KEY')
              ? 502
              : 500;
        res.status(status).json({
          error:
            status === 429
              ? 'Bill Scanner reached a temporary quota limit. Please try again shortly.'
              : status === 502
                ? 'Bill Scanner could not authenticate with Gemini. Check GEMINI_API_KEY in Settings > Secrets.'
                : 'Bill Scanner failed to parse this file. Try a clearer photo or enter readings manually.',
        });
      }
    }
  );

  app.post(
    '/api/transcribe-audio',
    requireFirebaseAuth,
    express.json({ limit: '4mb' }),
    async (req: Request, res: Response) => {
      const parsed = AudioTranscribeRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Provide a valid audio clip (webm, wav, mp3, or ogg).' });
        return;
      }

      const audioAi = getAudioAiClient();
      if (!audioAi) {
        res.status(503).json({
          error: 'Voice transcription requires GEMINI_API_KEY configured in Settings > Secrets.',
        });
        return;
      }

      const cleanedAudio = parsed.data.audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
      try {
        const interaction = await audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: cleanedAudio,
              mime_type: parsed.data.mimeType,
            },
            {
              type: 'text',
              text: 'Transcribe this campus sustainability voice command or meter reading clearly in English. Preserve building codes and numbers faithfully.',
            },
          ],
          store: false,
        });

        const transcript = interaction.output_text?.trim() || '';
        res.json({ transcript, model: 'gemini-3.5-transcribe' });
      } catch {
        res.status(502).json({
          error: 'Could not transcribe audio right now. Try typing or using browser speech input.',
        });
      }
    }
  );

  app.post('/api/alerts/dispatch', requireFirebaseAuth, async (req: Request, res: Response) => {
    const parsed = AlertDispatchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid webhook dispatch configuration payload.' });
      return;
    }

    const urlCheck = validateWebhookUrl(parsed.data.webhookUrl);
    if (!urlCheck.ok) {
      res.status(400).json({ error: urlCheck.reason });
      return;
    }

    const payload = formatSpikeAlertPayload({
      channelType: parsed.data.channelType,
      campusName: parsed.data.campusName,
      channelLabel: parsed.data.channelLabel,
      thresholdPct: parsed.data.thresholdPct,
      recipientEmail: parsed.data.recipientEmail,
      spikes: parsed.data.spikes,
    });

    try {
      const upstream = await fetchImpl(urlCheck.url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Earthlytics-Alerts/1.0',
        },
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      });

      const dispatchedAt = new Date().toISOString();
      const targetSummary = maskWebhookTarget(urlCheck.url.toString());

      if (!upstream.ok) {
        res.status(502).json({
          status: 'failed',
          httpStatus: upstream.status,
          targetSummary,
          dispatchedAt,
          error: `Webhook endpoint responded with HTTP ${upstream.status}.`,
        });
        return;
      }

      res.json({
        status: 'sent',
        httpStatus: upstream.status,
        targetSummary,
        spikesCount: parsed.data.spikes.length,
        dispatchedAt,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Webhook request timed out or failed.';
      res.status(502).json({
        status: 'failed',
        targetSummary: maskWebhookTarget(urlCheck.url.toString()),
        error: `Could not deliver alert to webhook: ${msg}`,
      });
    }
  });

  app.post('/api/alerts/email', requireFirebaseAuth, async (req: Request, res: Response) => {
    const parsed = EmailAlertRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid recipient email address and alert details.' });
      return;
    }

    const mailContent = buildSpikeDigestEmail({
      campusName: parsed.data.campusName,
      reportType: parsed.data.reportType,
      thresholdPct: parsed.data.thresholdPct,
      spikes: parsed.data.spikes,
      summaryStats: parsed.data.summaryStats,
    });

    const sendResult = await dispatchEmail({
      to: parsed.data.to,
      subject: mailContent.subject,
      text: mailContent.text,
      html: mailContent.html,
    });

    const dispatchedAt = new Date().toISOString();
    const targetSummary = maskEmailRecipient(parsed.data.to);

    if (!sendResult.ok) {
      res.status(sendResult.status ?? 502).json({
        status: 'failed',
        provider: sendResult.provider,
        targetSummary,
        dispatchedAt,
        error: sendResult.error,
      });
      return;
    }

    res.json({
      status: 'sent',
      provider: sendResult.provider,
      messageId: sendResult.messageId,
      targetSummary,
      spikesCount: parsed.data.spikes.length,
      dispatchedAt,
    });
  });

  app.get('/api/telemetry/devices', requireFirebaseAuth, (_req: Request, res: Response) => {
    res.json({ devices: telemetryStore.getDevices() });
  });

  app.post('/api/telemetry/token', requireFirebaseAuth, (req: Request, res: Response) => {
    const firebaseUser = res.locals.firebaseUser as DecodedIdToken | undefined;
    const parsed = TelemetryTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Device ID must be 2–64 alphanumeric, dash, dot, or underscore characters.',
      });
      return;
    }

    const issuedByUid = firebaseUser?.uid || 'faculty-admin';
    const token = signTelemetryToken(
      {
        deviceId: parsed.data.deviceId,
        buildingCode: parsed.data.buildingCode || undefined,
        issuedByUid,
        ttlDays: 90,
      },
      telemetryHmacSecret
    );
    const verified = verifyTelemetryToken(token, { hmacSecret: telemetryHmacSecret });
    const jti = verified.ok && verified.source === 'hmac' ? verified.payload.jti || 'rotated' : 'rotated';
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 90 * 86_400_000).toISOString();

    const device: TelemetryDeviceRecord = {
      deviceId: parsed.data.deviceId,
      label: parsed.data.label || parsed.data.deviceId,
      buildingCode: parsed.data.buildingCode || undefined,
      status: 'active',
      tokenId: jti,
      issuedByUid,
      issuedAt: nowIso,
      expiresAt,
    };
    telemetryStore.upsertDevice(device);

    res.json({
      token,
      device,
      deviceId: device.deviceId,
      buildingCode: device.buildingCode || 'ANY',
      expiresInDays: 90,
    });
  });

  app.post('/api/telemetry/devices/:deviceId/revoke', requireFirebaseAuth, (req: Request, res: Response) => {
    const deviceId = String(req.params.deviceId || '').trim();
    if (!/^[a-zA-Z0-9_.\-]{2,64}$/.test(deviceId)) {
      res.status(400).json({ error: 'Invalid device ID format.' });
      return;
    }
    const device = telemetryStore.revokeDevice(deviceId);
    res.json({ ok: true, device });
  });

  app.post('/api/telemetry/devices/sync', requireFirebaseAuth, (req: Request, res: Response) => {
    const parsed = TelemetryDeviceSyncSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid device registry sync payload.' });
      return;
    }

    for (const incoming of parsed.data.devices) {
      const existing = telemetryStore.getDevice(incoming.deviceId);
      if (!existing) {
        telemetryStore.upsertDevice(incoming);
      } else if (incoming.status === 'revoked' && existing.status !== 'revoked') {
        telemetryStore.revokeDevice(incoming.deviceId);
      } else if (incoming.issuedAt > existing.issuedAt) {
        telemetryStore.upsertDevice({
          ...incoming,
          lastSeenAt: existing.lastSeenAt || incoming.lastSeenAt,
          lastReadingSummary: existing.lastReadingSummary || incoming.lastReadingSummary,
        });
      }
    }

    res.json({ ok: true, devices: telemetryStore.getDevices() });
  });

  app.get('/api/telemetry/rules', requireFirebaseAuth, (_req: Request, res: Response) => {
    res.json({ rule: telemetryStore.getSpikeRule() });
  });

  app.put('/api/telemetry/rules', requireFirebaseAuth, (req: Request, res: Response) => {
    const parsed = SpikeRuleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid spike rule configuration.' });
      return;
    }

    if (parsed.data.enabled && parsed.data.channelType !== 'email') {
      const check = validateWebhookUrl(parsed.data.webhookUrl || '');
      if (!check.ok) {
        res.status(400).json({ error: check.reason });
        return;
      }
    }

    if (parsed.data.enabled && parsed.data.channelType === 'email') {
      const emailCheck = z.string().email().safeParse(parsed.data.emailTo?.trim() || '');
      if (!emailCheck.success) {
        res.status(400).json({ error: 'Enter a valid recipient email for automated email triggers.' });
        return;
      }
    }

    const updated = telemetryStore.updateSpikeRule({
      enabled: parsed.data.enabled,
      thresholdPct: parsed.data.thresholdPct,
      channelType: parsed.data.channelType,
      webhookUrl: parsed.data.webhookUrl.trim(),
      emailTo: parsed.data.emailTo.trim(),
    });
    res.json({ ok: true, rule: updated });
  });

  app.get('/api/telemetry/feed', requireFirebaseAuth, (_req: Request, res: Response) => {
    const hasStaticTokenConfigured = Boolean(
      env.BMS_INGEST_TOKEN && env.BMS_INGEST_TOKEN !== 'MY_BMS_INGEST_TOKEN'
    );
    res.json({
      readings: telemetryStore.getReadings(60),
      hasStaticTokenConfigured,
      devices: telemetryStore.getDevices(),
      spikeRule: telemetryStore.getSpikeRule(),
    });
  });

  app.post('/api/telemetry/mark-synced', requireFirebaseAuth, (req: Request, res: Response) => {
    const parsed = MarkSyncedSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide reading IDs to mark synced.' });
      return;
    }
    telemetryStore.markReadingsSynced(parsed.data.ids);
    res.json({ ok: true });
  });

  app.post('/api/ingest-meter', async (req: Request, res: Response) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization: Bearer <telemetry-token> header.' });
      return;
    }

    const verified = verifyTelemetryToken(token, {
      envStaticToken: env.BMS_INGEST_TOKEN,
      hmacSecret: telemetryHmacSecret,
    });
    if (!verified.ok) {
      res.status(401).json({ error: verified.reason });
      return;
    }

    const parsed = IngestMeterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid smart-meter telemetry payload.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const resolvedDeviceId =
      verified.source === 'hmac'
        ? verified.payload.deviceId
        : parsed.data.deviceId || verified.deviceId;
    const tokenId = verified.source === 'hmac' ? verified.payload.jti : undefined;

    const authCheck = telemetryStore.isTokenAuthorized(resolvedDeviceId, tokenId);
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.reason });
      return;
    }

    if (
      verified.source === 'hmac' &&
      verified.payload.buildingCode &&
      verified.payload.buildingCode !== parsed.data.buildingCode
    ) {
      res.status(403).json({
        error: `Token is scoped to building ${verified.payload.buildingCode}, cannot ingest ${parsed.data.buildingCode}.`,
      });
      return;
    }

    const defaultUnit =
      parsed.data.resource === 'electricity'
        ? 'kWh'
        : parsed.data.resource === 'water'
          ? 'kL'
          : 'kg';

    const record: TelemetryIngestRecord = {
      id: `bms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      deviceId: resolvedDeviceId,
      tokenId,
      buildingCode: parsed.data.buildingCode,
      resource: parsed.data.resource,
      month: parsed.data.month,
      value: parsed.data.value,
      unit: parsed.data.unit || defaultUnit,
      receivedAt: new Date().toISOString(),
      notes: parsed.data.notes.replace(/[\r\n]/g, ' ').slice(0, 300),
      syncedToAudit: false,
    };

    telemetryStore.appendReading(record);
    const spikeEvaluation = telemetryStore.evaluateIncomingSpike(record);
    const rule = telemetryStore.getSpikeRule();

    if (spikeEvaluation.isSpike && rule.enabled) {
      const spikeItem = {
        id: record.id,
        buildingId: record.buildingCode.toLowerCase(),
        buildingCode: record.buildingCode,
        buildingName: `${record.buildingCode} Meter (${record.deviceId})`,
        resource: record.resource,
        latestMonth: record.month,
        latestValue: record.value,
        baselineAvg: spikeEvaluation.baselineValue,
        unit: record.unit,
        deviationPct: spikeEvaluation.deviationPct,
        severity: (spikeEvaluation.deviationPct >= 30 ? 'high' : 'medium') as 'high' | 'medium',
        summary: `Unattended BMS reading ${record.value} ${record.unit} exceeded baseline ${spikeEvaluation.baselineValue} ${record.unit} by +${spikeEvaluation.deviationPct}%.`,
      };

      let autoAlertStatus = 'Skipped';
      try {
        if (rule.channelType === 'email' && rule.emailTo) {
          const emailMsg = buildSpikeDigestEmail({
            campusName: 'ABBS Bengaluru',
            reportType: 'spike_alert',
            thresholdPct: rule.thresholdPct,
            spikes: [spikeItem],
          });
          const mailRes = await dispatchEmail({
            to: rule.emailTo,
            subject: emailMsg.subject,
            text: emailMsg.text,
            html: emailMsg.html,
          });
          autoAlertStatus = mailRes.ok
            ? `Email dispatched via ${mailRes.provider} (+${spikeEvaluation.deviationPct}%)`
            : `Email failed: ${mailRes.error || 'unconfigured'}`;
        } else {
          const urlCheck = validateWebhookUrl(rule.webhookUrl);
          if (urlCheck.ok) {
            const payload = formatSpikeAlertPayload({
              channelType: rule.channelType === 'email' ? 'webhook' : rule.channelType,
              campusName: 'ABBS Bengaluru',
              channelLabel: `Unattended BMS (${record.deviceId})`,
              thresholdPct: rule.thresholdPct,
              recipientEmail: rule.emailTo,
              spikes: [spikeItem],
            });
            const upstream = await fetchImpl(urlCheck.url.toString(), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Earthlytics-Unattended-Trigger/1.0',
              },
              body: JSON.stringify(payload),
              redirect: 'error',
              signal: AbortSignal.timeout(4500),
            });
            autoAlertStatus = upstream.ok
              ? `Dispatched ${rule.channelType} alert (+${spikeEvaluation.deviationPct}%)`
              : `Webhook HTTP ${upstream.status}`;
          } else {
            autoAlertStatus = `Blocked unsafe webhook: ${urlCheck.reason}`;
          }
        }
      } catch (err: unknown) {
        autoAlertStatus = err instanceof Error ? err.message : 'Auto-alert dispatch failed';
      }

      telemetryStore.updateReadingAlertStatus(record.id, true, autoAlertStatus);
      record.autoAlertTriggered = true;
      record.autoAlertStatus = autoAlertStatus;
    }

    res.status(201).json({ ok: true, reading: record, spikeEvaluation });
  });

  return { app, telemetryStore };
}
