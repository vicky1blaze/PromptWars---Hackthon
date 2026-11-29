# ShopSense — AI-Powered Inventory Intelligence & Hyperlocal Promo Assistant

**PromptWars × TechVanza Hackathon**

ShopSense helps independent local merchants (starting with a neighborhood grocery store workflow) transform daily product, batch, and sales records into **automated, explainable stock triage** and **merchant-approved, multilingual hyperlocal promotions**.

---

## 1. The Problem It Solves

Independent local shops face pressure from quick-commerce platforms while still tracking stock manually on paper or spreadsheets. This leads to:
- **Missed product expiry dates** (safety risk and avoidable waste)
- **Avoidable dead stock and excess inventory** (capital trapped on shelves)
- **Unexpected stockouts of fast-moving staples** (lost daily sales)
- **Limited marketing time and tools** to turn eligible excess or near-expiry stock into timely neighborhood promotions via WhatsApp or in-store displays.

## 2. Major Capabilities

- **Public No-Login Demo Store:** Preloaded 18-product neighborhood grocery dataset (*Annapurna Neighborhood Mart*) covering expired batches, due-today/near-expiry items, potential dead stock, slow-moving items, excess coverage, low stock, stockout risk, no-sales-history items, fast-moving staples, and normal stock—with confirmed **Reset Demo Dataset**.
- **Deterministic Inventory Intelligence Engine:**
  - **Batch-level expiry tracking** in shop-local calendar dates (due-today items remain sellable today; expired batches are quarantined from sellable stock and promotions).
  - **Atomic FEFO (First Expired, First Out) sales allocation** and append-only stock movement ledger (`RECEIPT`, `SALE`, `RESTOCK`, `DAMAGE_WRITE_OFF`, `RETURN`, `CORRECTION`, `EXPIRED_DISPOSAL`), with `409 Conflict` atomic oversell rejection.
  - **Sales velocity & stock coverage (days)** over a configurable window, explicitly displaying *"Insufficient history"* / *"No sales basis"* when no sales records exist (never fabricating velocity or false dead-stock labels).
  - **Multi-condition alert triage** (`Critical`, `High`, `Medium`, `Low`) preserving all simultaneous conditions, evidence, calculation basis, data limitations, and workflow statuses (`OPEN`, `SNOOZED`, `RESOLVED`, `DISMISSED`).
- **Backend-Only Gemini Multilingual Promo Studio:**
  - Server-side eligibility and pricing-floor enforcement (expired stock and below-floor discounts are blocked server-side before AI invocation).
  - Generates promotional drafts in any requested language (quick presets for English, Hindi, Marathi, Tamil, Gujarati, Bengali + custom language input) with Zod-validated structured JSON output.
  - **Resilient deterministic template fallback** when Gemini is unconfigured, unavailable, rate-limited, or returns invalid output—inventory and alerts keep working uninterrupted.
  - **Merchant review & approval workflow:** Drafts must be reviewed/edited and explicitly approved before saving, copying to clipboard, opening a user-initiated WhatsApp share link (`wa.me`), or previewing an in-store display card.

---

## 3. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 6, Tailwind CSS 4, Recharts |
| Backend | Node.js (ESM), Express 4 |
| Database | Firebase Firestore (`firebase-admin`) + Firestore rules & indexes (with transactional in-memory adapter for automated tests and credential-free local evaluation) |
| AI Integration | Google Gemini REST API (backend-only) |
| Validation | Zod |
| Testing | Vitest + Supertest |

---

## 4. Project Structure

```text
PromptWars/
├── backend/
│   └── src/
│       ├── config/        # Environment configuration
│       ├── controllers/   # Thin HTTP request/response controllers
│       ├── data/          # Demo grocery catalog definitions
│       ├── middleware/    # CORS, rate limiter, Zod boundary validation, error handler
│       ├── repositories/  # FirestoreRepository & InMemoryRepository
│       ├── routes/        # Health, inventory/sales/alerts, promotions routes
│       ├── schemas/       # Zod schemas for API & Gemini output
│       ├── services/      # Intelligence rules, FEFO, alerts, Gemini client, promotions, products, sales
│       └── utils/         # Async handler, serializers, shop-local date & money helpers, errors
├── frontend/
│   └── src/
│       ├── components/    # Accessible modals, reusable product forms, poster & promo review panels
│       ├── pages/         # Dashboard, Inventory & Batches, Alerts, Sales & Ledger, Promotions Studio, Settings
│       ├── services/      # API client
│       ├── styles/        # Tailwind CSS + focus/reduced-motion/print accessibility rules
│       └── utils/         # Formatters & WhatsApp share link builder
├── tests/
│   ├── unit/              # Domain calculations, FEFO, Gemini parsing/errors, formatters & UI accessibility
│   └── integration/       # Express API workflows, security headers, oversell 409, Gemini fallback & cache
├── firestore.rules
├── firestore.indexes.json
├── .editorconfig
├── .env.example
└── package.json
```

---

## 5. Prerequisites & Installation

- **Node.js** >= 20 LTS (verified with Node v22.16.0)
- **npm** >= 10

```bash
npm install
```

## 6. Environment Configuration

Copy `.env.example` to `.env` in the repository root and configure as needed:

```bash
cp .env.example .env
```

Key variables (never commit `.env` or credential JSON files):
- `PORT`: Backend HTTP port (default `4000`)
- `CORS_ORIGIN`: Allowed frontend origin(s), comma-separated (default `http://localhost:5173`)
- `STORAGE_MODE`: `auto` (uses Firestore when Firebase credentials or `FIRESTORE_EMULATOR_HOST` are set; otherwise uses the in-memory demo store), `firestore`, or `memory`
- `FIREBASE_PROJECT_ID` / `GOOGLE_APPLICATION_CREDENTIALS` / `FIREBASE_SERVICE_ACCOUNT_JSON` / `FIRESTORE_EMULATOR_HOST`: Server-side Firebase Firestore configuration
- `GEMINI_API_KEY`: Server-side Google Gemini API key (optional for local demo; falls back to labeled deterministic templates when absent)
- `GEMINI_MODEL`: Gemini model identifier (default `gemini-3.5-flash`)
- `VITE_API_BASE_URL`: Leave empty during Vite dev (proxied to `/api`); set to deployed backend base URL when hosting frontend separately

---

## 7. Running Locally

Start both backend (`http://localhost:4000`) and frontend (`http://localhost:5173`) together:

```bash
npm run dev
```

Or run separately:

```bash
npm run dev:backend
npm run dev:frontend
```

## 8. Running Tests

Run the full Vitest unit and integration test suite:

```bash
npm test
```

Run unit or integration suites individually:

```bash
npm run test:unit
npm run test:integration
```

## 9. Production Build & Start

Build the frontend bundle (`frontend/dist`):

```bash
npm run build
```

Start the production Express server (serves `/api/*` and, when `NODE_ENV=production`, also serves `frontend/dist` if built):

```bash
NODE_ENV=production npm start
```

---

## 10. Known Scope & Implementation Notes

- **Deterministic-first AI boundary:** Gemini never computes stock quantities, expiry states, velocity, margins, or discounts; all inventory truths and offer price floors are computed server-side in deterministic code.
- **No automated WhatsApp delivery:** Version 1 provides copy-to-clipboard and a user-initiated `https://wa.me/?text=...` handoff rather than WhatsApp Business API bulk messaging.
- **Estimated gross margin only:** Displayed margins are `selling price - unit cost` estimates excluding taxes, fees, and overheads.
- **Persistence fallback:** In `STORAGE_MODE=auto`, Firestore is used whenever Firebase Admin credentials or the Firestore emulator are configured; otherwise an in-memory transactional store runs the seeded demo store so evaluators can test locally without external secrets.
