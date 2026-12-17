# traCO2 — The Carbon Footprint Tracking System

**Every Watt. Every Mile. Where Data Meets Sustainability.**

traCO2 is a carbon footprint tracking platform that enables users to measure, understand, and reduce their greenhouse gas emissions across electricity, transport, food, waste, and water.

---

## Tech Stack

| Layer | Technology | Description |
|---|---|---|
| Frontend | React (Vite) + TailwindCSS | Single-page application with responsive UI, Recharts visualizations |
| Backend | Node.js + Express | RESTful API with structured routing and error handling |
| Database | Firebase Realtime Database (RTDB) | Cloud RTDB via `firebase-admin` (with `FIREBASE_USE_MOCK=true` in-memory mode for offline tests) |
| Authentication | JWT + bcrypt + Firebase Auth | Access/refresh tokens, role separation (Users vs Admins), organization RBAC |
| AI Assistant | Backend-only AI Client | Supports OpenRouter, Gemini, OpenAI, or deterministic grounded fallback |
| Bill Parsing | Python Subprocess (`pdf_parser.py`) | Child process extracting electricity units consumed from PDF bills |

---

## Project Structure

```
traCo2--The-Carbon-Footprint-Tracking-System/
├── backend/
│   ├── src/
│   │   ├── app.js               # Express application configuration
│   │   ├── server.js            # Server entry point (port 5000)
│   │   ├── db/
│   │   │   ├── schema.sql       # SQLite DDL (10 core tables)
│   │   │   ├── index.js         # node:sqlite database client wrapper
│   │   │   └── seed.js          # Seed script (factors, badges, admin, demo user)
│   │   ├── lib/
│   │   │   ├── co2Calculator.js # Carbon factor lookup & CO2e calculation
│   │   │   ├── pdfBillParser.js # Child process wrapper for pdf_parser.py
│   │   │   ├── recommendations.js # Rule-based period-over-period insights
│   │   │   └── badgeChecker.js  # Automated badge eligibility evaluator
│   │   ├── middleware/
│   │   │   ├── auth.js          # JWT verification (verifyToken, verifyAdmin)
│   │   │   └── upload.js        # Multer disk storage for avatars & PDF bills
│   │   └── routes/
│   │       ├── auth.js          # /api/auth (register, login, refresh, logout)
│   │       ├── admin-auth.js    # /api/admin/auth/login
│   │       ├── user.js          # /api/user/profile (view, edit, avatar)
│   │       ├── emissions.js     # /api/emissions (electricity, transport, food, waste, water)
│   │       ├── dashboard.js     # /api/dashboard (totals, breakdown, trend, score)
│   │       ├── device.js        # /api/device (registration & status)
│   │       ├── reports.js       # /api/reports & CSV export
│   │       ├── recommendations.js # /api/recommendations
│   │       ├── rewards.js       # /api/rewards (badges, credits, challenges)
│   │       └── admin/           # Admin panel APIs (dashboard, users, devices, sensor data, carbon factors, rewards)
│   ├── .env.example
│   ├── .gitignore
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Routes & navigation
│   │   ├── main.jsx             # React DOM root & React Query provider
│   │   ├── api/                 # Axios API clients for all backend endpoints
│   │   ├── context/             # AuthContext (user state & session tokens)
│   │   ├── components/          # Layout, ProtectedRoute, AdminRoute, StatCard, Toast, etc.
│   │   └── pages/
│   │       ├── auth/            # Login, Register, ForgotPassword
│   │       ├── Dashboard.jsx    # Emissions overview, trend chart, breakdown, score
│   │       ├── TrackEmission.jsx# 5-category entry forms + PDF bill upload
│   │       ├── MyDevice.jsx     # Device registration & hardware placeholder (v2)
│   │       ├── Reports.jsx      # Historical analytics & CSV report export
│   │       ├── Recommendations.jsx # Actionable reduction suggestions
│   │       ├── Rewards.jsx      # Badges, credits, active challenges
│   │       ├── Profile.jsx      # Profile settings & defaults
│   │       └── admin/           # Admin Dashboard, Users, Devices, Sensor Data, Carbon Factors, Rewards
│   ├── .gitignore
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
├── pdf_parser.py                # Python utility for parsing electricity bill PDFs
└── README.md
```

---

## Getting Started

### Prerequisites
- Node.js v22.5+ or v24+
- Optional: Python 3.x with `PyPDF2` only if running with `PDF_PARSER_MODE=python` locally (default `PDF_PARSER_MODE=node` parses PDF bills natively in Node.js and works on Vercel)

### 1. Backend Setup

1. Copy `backend/.env.example` to `backend/.env` and configure:
   - **Firebase Admin / RTDB**: `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_URL`, and `FIREBASE_SERVICE_ACCOUNT_JSON` (recommended on Vercel) or `FIREBASE_SERVICE_ACCOUNT_PATH` (local only; never commit key files).
   - **Auth Secrets**: `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `FRONTEND_URL`
   - **Production Uploads (Vercel)**: `BLOB_READ_WRITE_TOKEN` (Vercel Blob store token for persistent uploads)
   - **PDF Bill Parsing**: `PDF_PARSER_MODE=node` (default, serverless-safe) or `PDF_PARSER_MODE=python` with `PYTHON_BIN` and `PYTHON_SCRIPT_DIR`
   - **Password Reset Email**: `RESEND_API_KEY` or `EMAIL_WEBHOOK_URL` (+ `EMAIL_WEBHOOK_SECRET`, `EMAIL_FROM`)
   - **AI Sustainability Assistant (backend-only)**: `AI_PROVIDER` (`openrouter` | `gemini` | `openai` | `deterministic`), `AI_MODEL`, and `OPENROUTER_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY`

```bash
cd backend
npm install
npm run seed
npm start
```
The backend API starts on `http://localhost:5000`.

### 2. Frontend Setup

1. Copy `frontend/.env.example` to `frontend/.env`:
   - `VITE_API_URL` — Leave empty (`VITE_API_URL=`) in local dev to use the Vite `/api` proxy; set to your deployed backend URL (e.g. `https://your-backend.vercel.app`) when deploying to Vercel.
   - Optional public Firebase Client SDK vars: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`.

```bash
cd frontend
npm install
npm run dev
```
The React web app starts on `http://localhost:5173` (public TraCO2 homepage at `/`, user dashboard at `/dashboard`, Green Hub at `/green-hub`).

### 3. Run Tests & Production Build

```bash
# Complete backend test suite (18 suites, 81 tests using in-memory RTDB mock)
cd backend
$env:FIREBASE_USE_MOCK='true'   # PowerShell (or export FIREBASE_USE_MOCK=true on bash)
npm test

# Frontend production build
cd frontend
npm run build
```

---

## Demo Credentials

| Role | Email | Password | Notes |
|---|---|---|---|
| Dummy User | `dummy.user@traco2.local` | `DummyUser@2026` | Has 10 days of continuous emission logs (50 records) |
| Standard User | `demo@traco2.local` | `User@1234` | Fresh demo profile |
| Admin | `admin@traco2.local` | `Admin@1234` | Full access to Admin Panel (`/admin/login`) |

---

## Hardware Integration (Future Scope)

The hardware ingestion pipeline (ESP32 with LDR electricity pulse counting and GPS vehicle tracking) is designed for direct REST ingestion via `POST /api/device/data`. In the current MVP version:
- Users can register hardware devices by entering their device code in the **My Device** page.
- Live hardware telemetry ingestion is scheduled for the v2 release; the placeholder UI and metadata structure are fully wired.
