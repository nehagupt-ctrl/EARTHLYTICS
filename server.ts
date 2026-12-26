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
app.use(express.json({ limit: '1mb' }));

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
