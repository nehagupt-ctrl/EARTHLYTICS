import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createEarthlyticsApp } from './src/server/app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const defaultJsonParser = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (req.path === '/api/scan-bill' || req.path === '/api/classify-waste' || req.path === '/api/transcribe-audio') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Bounded per-IP rate limiter helper
function createRateLimiter(maxPerMinute: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (ip: string): boolean => {
    const now = Date.now();
    if (hits.size > 500) {
      for (const [k, v] of hits.entries()) {
        if (now > v.resetAt) hits.delete(k);
      }
    }
    const entry = hits.get(ip);
    if (!entry || now > entry.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= maxPerMinute) return false;
    entry.count += 1;
    return true;
  };
}

const checkEcoMindRateLimit = createRateLimiter(25);
const checkBillRateLimit = createRateLimiter(15);

const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(2000),
});

const CampusSnapshotSchema = z.object({
  campusName: z.string().max(160),
  auditPeriod: z.string().max(40).optional().default('2026-12'),
  baselineRange: z.string().max(80).optional().default('2026-07 to 2026-12'),
  occupancyAssumption: z.string().max(240).optional().default('Active academic term occupancy'),
  tariffAssumption: z.string().max(240).optional().default('INR 8.5/kWh, INR 60/kL, 0.82 kg CO2/kWh'),
  recordCounts: z
    .object({
      auditLogs: z.number().int().min(0).max(5000),
      verifiedLogs: z.number().int().min(0).max(5000),
      conceptBuildings: z.number().int().min(0).max(100),
      anomalies: z.number().int().min(0).max(500),
      tasks: z.number().int().min(0).max(500),
      interventions: z.number().int().min(0).max(500),
    })
    .optional(),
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
        isNearCampusRef: z.boolean().optional(),
        recordId: z.string().max(60).optional(),
        recordType: z.string().max(40).optional(),
        verified: z.boolean().optional(),
        electricityKwh: z.number().min(0).max(1_000_000),
        waterKl: z.number().min(0).max(100_000),
        wasteKg: z.number().min(0).max(1_000_000),
        occupancy: z.number().min(0).max(5000),
        floorAreaSqm: z.number().min(0).max(50000),
        kwhPerSqm: z.number().min(0).max(5000).optional(),
        kwhPerOcc: z.number().min(0).max(50000).optional(),
      })
    )
    .max(30),
  anomalies: z
    .array(
      z.object({
        id: z.string().max(60).optional(),
        buildingCode: z.string().max(10),
        resource: z.string().max(30),
        month: z.string().max(20).optional(),
        severity: z.string().max(20),
        actualValue: z.number().min(0).optional(),
        baselineMean: z.number().min(0).optional(),
        deviationPct: z.number().optional(),
        thresholdRule: z.string().max(220).optional(),
        summary: z.string().max(260),
      })
    )
    .max(25),
  tasks: z
    .array(
      z.object({
        id: z.string().max(60).optional(),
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
        id: z.string().max(60).optional(),
        title: z.string().max(160),
        status: z.string().max(30),
        verificationStatus: z.string().max(40).optional(),
        verifierName: z.string().max(120).optional(),
        evidenceRef: z.string().max(200).optional(),
        baselinePeriod: z.string().max(80).optional(),
        followUpPeriod: z.string().max(80).optional(),
        impactSummary: z.string().max(220),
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

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown, fallbackMessage: string): { status: number; error: string } {
  const message = err instanceof Error ? err.message : 'Upstream AI service error.';
  if (message.includes('429') || message.toLowerCase().includes('quota')) {
    return { status: 429, error: 'AI service reached a temporary quota limit. Please try again shortly.' };
  }
  if (message.includes('401') || message.includes('403') || message.includes('API_KEY')) {
    return {
      status: 502,
      error: 'Could not authenticate with Gemini. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return { status: 500, error: fallbackMessage };
}

app.get('/api/health', (_req: Request, res: Response) => {
  const aiReady = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  res.json({
    status: 'ok',
    service: 'earthlytics-api',
    aiConfigured: aiReady,
    endpoints: ['/api/health', '/api/ecomind', '/api/scan-bill', '/api/classify-waste', '/api/transcribe-audio', '/api/alerts/email', '/api/alerts/dispatch'],
  });
});

app.post('/api/ecomind', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'local';
  if (!checkEcoMindRateLimit(clientIp)) {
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
    'You are EcoMind AI, the campus sustainability analyst for Acharya Bangalore B-School (ABBS), Bengaluru (Andrahalli Main Road, Off Magadi Road).',
    'STRICT GROUNDING & ACCOUNTABILITY RULE: Answer strictly using the LIVE CAMPUS AUDIT SNAPSHOT provided below. Never fabricate readings, meters, savings, or buildings outside the snapshot.',
    'Always cite the audit period, baseline range, and exact record IDs used (e.g., building recordId like cpl-2026-12-e, anomaly id like anom-1, task id like task-1, or intervention id like int-1) in the structured citedRecords array and mention key codes/numbers inside the answer.',
    'Explicitly label whether cited evidence is a verified campus record, near-campus reference (HST), or proposed concept estimate (ENK, WSK, WTK — not verified installed hardware).',
    'Include the exact occupancy, floor-area, and emission-factor assumptions used in the assumptions array.',
    `Current user view mode: ${roleMode}.`,
    `Active audit period: ${campusSnapshot.auditPeriod} (Baseline window: ${campusSnapshot.baselineRange}).`,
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
    ? `Conversation context:\n${priorTranscript}\n\nLatest user question:\n${question}`
    : question;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: {
              type: 'string',
              description:
                'Concise, actionable grounded response with exact building codes, numbers with units, and reference period.',
            },
            auditPeriod: {
              type: 'string',
              description: 'Audit period YYYY-MM used for the recommendation.',
            },
            citedRecords: {
              type: 'array',
              description: 'Specific records from the snapshot supporting this recommendation.',
              items: {
                type: 'object',
                properties: {
                  recordId: { type: 'string' },
                  label: { type: 'string' },
                  recordType: {
                    type: 'string',
                    enum: ['verified', 'near_campus_ref', 'concept_estimate', 'anomaly', 'task', 'intervention'],
                  },
                  period: { type: 'string' },
                  valueSummary: { type: 'string' },
                },
                required: ['recordId', 'label', 'recordType', 'period', 'valueSummary'],
              },
            },
            assumptions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Key assumptions applied (occupancy period, floor area basis, emission factor, verification limits).',
            },
          },
          required: ['answer', 'auditPeriod', 'citedRecords', 'assumptions'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        error: 'EcoMind AI returned an empty response. Please try rephrasing your question.',
      });
      return;
    }

    let answer = rawText;
    let citedPeriod = campusSnapshot.auditPeriod;
    let citedRecords: Array<{
      recordId: string;
      label: string;
      recordType: string;
      period: string;
      valueSummary: string;
    }> = [];
    let assumptions: string[] = [
      campusSnapshot.occupancyAssumption,
      campusSnapshot.tariffAssumption,
    ];

    try {
      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsedOut = JSON.parse(cleaned) as {
        answer?: string;
        auditPeriod?: string;
        citedRecords?: typeof citedRecords;
        assumptions?: string[];
      };
      if (typeof parsedOut.answer === 'string' && parsedOut.answer.trim()) {
        answer = parsedOut.answer.trim();
      }
      if (typeof parsedOut.auditPeriod === 'string' && parsedOut.auditPeriod.trim()) {
        citedPeriod = parsedOut.auditPeriod.trim();
      }
      if (Array.isArray(parsedOut.citedRecords)) {
        citedRecords = parsedOut.citedRecords.slice(0, 12);
      }
      if (Array.isArray(parsedOut.assumptions) && parsedOut.assumptions.length > 0) {
        assumptions = parsedOut.assumptions.slice(0, 8);
      }
    } catch {
      // Keep rawText if model did not return strict JSON
    }

    res.json({
      answer,
      model: 'gemini-helium',
      groundedBuildings: campusSnapshot.buildings.length,
      citations: {
        auditPeriod: citedPeriod,
        baselineRange: campusSnapshot.baselineRange,
        occupancyAssumption: campusSnapshot.occupancyAssumption,
        tariffAssumption: campusSnapshot.tariffAssumption,
        totalLogsConsidered: campusSnapshot.recordCounts?.auditLogs ?? 0,
        verifiedLogsConsidered: campusSnapshot.recordCounts?.verifiedLogs ?? 0,
        citedRecords,
        assumptions,
      },
    });
  } catch (err: unknown) {
    const mapped = mapGeminiError(
      err,
      'EcoMind AI encountered an error analyzing the campus audit snapshot.'
    );
    res.status(mapped.status).json({ error: mapped.error });
  }
});

app.post(
  '/api/scan-bill',
  express.json({ limit: '6mb' }),
  async (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    if (!checkBillRateLimit(clientIp)) {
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
      res.status(400).json({ error: 'Bill file must be between 1 byte and 4 MB.' });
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
      const mapped = mapGeminiError(
        err,
        'Bill Scanner failed to parse this file. Try a clearer photo or enter readings manually.'
      );
      res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

const WasteClassifyRequestSchema = z.object({
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  dataBase64: z.string().min(60).max(10_000_000),
});

const WasteClassifyOutputSchema = z.object({
  itemName: z.string().min(1).max(100),
  stream: z.enum(["wet_compost", "dry_recyclable", "e_waste", "hazardous_reject"]),
  binLabel: z.string().min(1).max(60),
  confidence: z.enum(["high", "medium", "low"]),
  prepTip: z.string().min(1).max(240),
  whyItMatters: z.string().min(1).max(240),
});

const checkWasteRateLimit = createRateLimiter(20);

app.post(
  "/api/classify-waste",
  express.json({ limit: "8mb" }),
  async (req: Request, res: Response) => {
    const ip = req.ip || "local";
    if (!checkWasteRateLimit(ip)) {
      res.status(429).json({ error: "Too many waste scans. Please wait a minute and try again." });
      return;
    }

    const parsed = WasteClassifyRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Upload a valid JPEG, PNG, or WebP photo of the item." });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      res.status(503).json({
        error: "Snap-to-Sort AI requires GEMINI_API_KEY in Settings > Secrets. Use the 4-bin quick guide below meanwhile.",
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: [
          {
            type: "image",
            mime_type: parsed.data.mimeType,
            data: parsed.data.dataBase64,
          },
          {
            type: "text",
            text:
              "Identify the primary waste item in this photo for Acharya Bangalore B-School (ABBS), Bengaluru. " +
              "Classify it into strictly one of the 4 campus waste streams: " +
              "wet_compost (food scraps, fruit peels, coffee grounds, soiled paper plates/napkins), " +
              "dry_recyclable (clean plastic bottles, aluminum cans, paper, cardboard, clean cartons), " +
              "e_waste (batteries, cables, chargers, phones, circuit boards, LED bulbs, electronics), " +
              "hazardous_reject (lab chemicals, sanitary waste, syringes, multi-layer foil chip wrappers, contaminated PPE, broken glass). " +
              "Give a short practical prep tip (e.g. Empty & rinse before binning) and one crisp campus sustainability note.",
          },
        ],
        system_instruction:
          "You are the ABBS Bengaluru campus waste-sorting assistant. Always reply with strictly valid JSON matching the schema.",
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              itemName: { type: "string" },
              stream: {
                type: "string",
                enum: ["wet_compost", "dry_recyclable", "e_waste", "hazardous_reject"],
              },
              binLabel: { type: "string" },
              confidence: { type: "string", enum: ["high", "medium", "low"] },
              prepTip: { type: "string" },
              whyItMatters: { type: "string" },
            },
            required: ["itemName", "stream", "binLabel", "confidence", "prepTip", "whyItMatters"],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() ?? "";
      const cleanedJson = rawJson
        .replace(/^\x60\x60\x60(?:json)?\s*/i, "")
        .replace(/\s*\x60\x60\x60$/i, "")
        .trim();

      let candidate: unknown;
      try {
        candidate = JSON.parse(cleanedJson);
      } catch {
        res.status(502).json({ error: "Could not read classification formatting. Please retry with a clearer photo." });
        return;
      }

      const validated = WasteClassifyOutputSchema.safeParse(candidate);
      if (!validated.success) {
        res.status(502).json({ error: "Waste classification was incomplete. Try taking a closer photo." });
        return;
      }

      res.json({ result: validated.data, xpAwarded: 15, model: "gemini-helium" });
    } catch (err: unknown) {
      const mapped = mapGeminiError(
        err,
        "Snap-to-Sort AI could not classify this photo right now. Please try again."
      );
      res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// Mount verified email-alert, webhook-dispatch, and BMS telemetry routes
const { app: extraApiApp } = createEarthlyticsApp({ isProd });
app.use((req, res, next) => {
  if (
    req.path.startsWith('/api/alerts/') ||
    req.path.startsWith('/api/telemetry/') ||
    req.path === '/api/ingest-meter' || req.path === '/api/transcribe-audio'
  ) {
    extraApiApp(req, res, next);
    return;
  }
  next();
});

async function startServer() {
  if (!isProd) {
    const SELF_DESTROY_SW = `
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
`;
    app.get(['/sw.js', '/dev-sw.js'], (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.send(SELF_DESTROY_SW);
    });
    app.use((req, res, next) => {
      if (req.path === '/' || req.path === '/index.html') {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Earthlytics server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Earthlytics server:', err);
  process.exit(1);
});
