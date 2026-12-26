import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
const defaultJsonParser = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (req.path === '/api/scan-bill') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Lightweight per-IP rate limiter for /api/ecomind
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

app.get('/api/health', (_req: Request, res: Response) => {
  const aiReady = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  res.json({ status: 'ok', service: 'earthlytics-api', aiConfigured: aiReady });
});

app.post('/api/ecomind', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'local';
  if (!checkRateLimit(clientIp)) {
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
      error:
        'EcoMind AI is waiting for GEMINI_API_KEY to be configured in Settings > Secrets.',
    });
    return;
  }

  const { question, history, buildingFocus, roleMode, campusSnapshot } = parsed.data;

  const systemInstruction = [
    'You are EcoMind AI, the campus sustainability analyst for Acharya Bangalore B-School (ABBS), Bengaluru (Andrahalli Main Road, Off Magadi Road).',
    'STRICT GROUNDING RULE: Answer strictly using the LIVE CAMPUS AUDIT SNAPSHOT provided below. Never fabricate readings, meters, savings, or buildings outside the snapshot.',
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
    ? `Conversation context:\n${priorTranscript}\n\nLatest user question:\n${question}`
    : question;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer = interaction.output_text?.trim();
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

// Separate rate limit tracker for bill scans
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

async function startServer() {
  if (!isProd) {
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
