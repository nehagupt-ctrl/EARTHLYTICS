# Earthlytics — ABBS Bengaluru Campus Sustainability

Full-stack campus sustainability auditing, real-time analytics, and interactive **2D Pixel-Art + 3D WebGL Campus Twin** platform built for **Acharya Bangalore B-School (ABBS), Bengaluru**.

---

## Key Highlights

- **Interactive 3D Campus Twin & 2D Pixel Explorer**
  - **24-Hour Bengaluru Sun-Path Scrubber (6 AM – 10 PM):** Dynamically sweeps sky lighting, shadows, rooftop solar output (kW), AC cooling demand, and after-hours night lights.
  - **Energy X-Ray Heatmap Mode:** Highlights thermal/load hotspots across blocks with animated beacons and expanding rings.
  - **BESCOM 2-Hour Peak Outage Stress Test:** Simulates grid outage resilience comparing baseline generator load vs. solar + 24 °C AC setback + sweep savings (liters of diesel, ₹, and CO₂ avoided).
  - **Live Audience Spot & Pledge Pulse:** Real-time Firestore + BroadcastChannel eco-pledges and spot reports that animate 3D rings over buildings during live walkthroughs.
- **Live Bengaluru Weather & Solar/Rain Autopilot**
  - Pulls real-time Andrahalli / Bengaluru conditions (Open-Meteo), converting irradiance and rainfall into expected today's rooftop PV kWh and harvestable rainwater liters, with an RWH first-flush valve reminder & live Facilities alert dispatch.
- **Snap-to-Sort AI Waste Helper ("Which Bin?")**
  - Photo classifier using Gemini AI (`POST /api/classify-waste`) to sort cups, wrappers, electronics, or lab items across ABBS's 4 waste streams (*Wet Compost*, *Dry Recyclable*, *E-Waste*, *Hazardous/Reject*), complete with prep tips and EcoHub XP.
- **Room-by-Room Floor Audit Walkthrough**
  - Clickable per-floor checklists inside every Building Terminal (LED retrofits, BLDC fans, 24 °C AC setpoints, tap aerators, standby strips) syncing with Firestore and rolling up into each block's live **Green Grade**.
- **After-Hours "8 PM Shutdown Sweep"**
  - Identifies high phantom-load blocks after 6:30 PM IST with a one-tap Night Guard sweep checklist, live evening alert button, and daily Firestore sync.
- **Zero-Waste Campus Events & Public Green Report Card (`/?public=1`)**
  - Tracks steel cutlery %, single-use plastic avoided, wet/dry diversion, and DG/chiller surges for fests, placements, and NAAC visits, issuing printable Green Event Certificates.
  - Read-only public showcase (`/?public=1`) tailored for NAAC Criterion VII reviewers, parents, and prospective students.
- **QR Signage Studio & Deep Links**
  - Generates printable A4 posters, A5 plaques, and sticker sheets linking straight to building meters (`?building=CODE`), Floor Audits (`?building=CODE&tab=audit`), *Which Bin?*, *Zero-Waste Events*, and *8 PM Shutdown Sweep*.
- **Full Audit, Compliance & Telemetry Suite**
  - EcoMind AI assistant, Bill Scanner OCR, Voice Note Transcription (`POST /api/transcribe-audio`), CSV/XLSX bulk import, PDF/Excel reports, SHA-256 verification bundles, BESCOM tariff & CapEx ROI modeling, Scope 3 tracking, and Offline Field Mode (PWA).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Three.js (3D Twin), Phaser 4 (2D Pixel Explorer), Recharts, Lucide Icons, i18next, jsPDF, QRCode
- **Backend:** Express + TypeScript (`server.ts`, `src/server/app.ts`), Zod validation, Nodemailer / Resend alerts
- **AI Integration:** Google GenAI SDK (`@google/genai`, server-side proxy routes only)
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore (real-time listeners + offline fallback)

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and fill in the required keys:

```bash
cp .env.example .env
```

| Variable | Purpose | Required |
| --- | --- | --- |
| `PORT` | Server & Vite dev port (default `3000`) | Yes |
| `GEMINI_API_KEY` | Server-side key for EcoMind AI, Bill Scanner, Which Bin? Classifier, and Voice Transcription | For AI features |
| `BMS_INGEST_TOKEN` / `TELEMETRY_SIGNING_SECRET` | Optional smart-meter ingestion auth | Optional |
| `RESEND_API_KEY` / `SMTP_*` | Optional live email alert dispatch | Optional |

> Ensure `firebase-applet-config.json` is configured for your Firebase project and deploy `firestore.rules` before enabling cloud persistence.

### 3. Run in development
```bash
npm run dev
```

### 4. Type-check & production build
```bash
npm run lint
npm run build
npm start
```

---

## Useful Deep-Link Routes

- `/` — Home screen with live campus world, weather autopilot, and impact receipts
- `/?public=1` — Read-only Public Green Report Card (for NAAC reviewers & judges)
- `/?module=campus_3d` — Interactive 3D Campus Twin (Sun Scrubber, Energy X-Ray, Outage Test, Live Pulse)
- `/?module=waste_sorter` — Snap-to-Sort AI Waste Helper
- `/?module=zero_waste_events` — Event & Fest Zero-Waste Tracker
- `/?module=shutdown_sweep` — After-Hours 8 PM Shutdown Sweep
- `/?building=ADM&tab=audit` — Opens a building directly on its Floor Audit checklist
- `/?kiosk=1` — Lobby TV kiosk display mode

---

## Server API Endpoints

- `GET /api/health` — Health status & configured AI readiness
- `POST /api/ecomind` — Campus sustainability Q&A assistant
- `POST /api/scan-bill` — Utility bill OCR extraction
- `POST /api/classify-waste` — Photo waste stream classifier
- `POST /api/transcribe-audio` — Voice field-note transcription (requires Firebase Auth)
- `POST /api/alerts/email` & `POST /api/alerts/dispatch` — Evening sweep & RWH alert dispatch (requires Firebase Auth)
- `POST /api/ingest-meter` — Smart-meter telemetry ingestion

---

## Security & Firestore Rules

- API keys and SMTP/webhook secrets stay strictly server-side (`.env` / Secrets).
- Admin Manage Mode, approval queues, and role management require verified Google sign-in matching the authorized administrator allowlist (`/admins`) enforced in both UI and `firestore.rules`.
- Always review and test `firestore.rules` for your deployment before sharing broadly.
