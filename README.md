<div align="center">

# Factory Automation

**Real-time 3D Industrial Production Line Digital Twin & Telemetry Control Dashboard**

[![React](https://img.shields.io/badge/React-19-149eca?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_3D-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](https://socket.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-4169e1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle-ORM-c5f74f?style=for-the-badge&logo=drizzle&logoColor=091206)](https://orm.drizzle.team/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

</div>

<p align="center">
  <img src="docs/factory-automation-dashboard.png" alt="Factory Automation 3D Production Line Dashboard" width="100%" />
</p>

---

## Overview

**Factory Automation** is a full-stack industrial production line monitoring platform featuring an interactive 3D isometric factory floor digital twin, live shift telemetry gauges, timeline event inspection, and instant WebSocket synchronization backed by PostgreSQL and Drizzle ORM.

- **Interactive 3D Digital Twin**: Orthographic isometric Three.js production floor with 9 articulated 6-axis robotic arms, conveyor gantries, CNC enclosures, glowing status pads, raycast station selection, and a full-viewport foreground matte-black robotic arm overlay.
- **Instant Real-Time Synchronization**: Express + Socket.IO server broadcasts external telemetry updates immediately to all connected authenticated browser sessions.
- **Strict Auth Boundary Separation**: User-facing sessions (`scrypt` password hashing + HMAC-SHA256 `Bearer` JWT) are completely separated from machine-to-machine telemetry ingestion (`x-api-key` SHA-256 verification).
- **External-Only Data Ingestion**: Zero browser-side or backend-side fake timers; live data enters strictly through `POST /api/ingest/telemetry` (with a standalone external CLI simulator script provided for testing).

---

## Project Structure

```text
.
├── docs/
│   └── factory-automation-dashboard.png   # README showcase screenshot
├── scripts/
│   └── simulate-ingest.ts                 # Standalone external SCADA/PLC ingest simulator
├── server/
│   ├── auth.ts                            # scrypt password hashing, JWT signing, API key crypto
│   └── store.ts                           # Drizzle ORM PostgreSQL repository & schema bootstrap
├── src/
│   ├── components/
│   │   ├── AuthGate.tsx                   # First-run admin bootstrap & operator login UI
│   │   ├── DataOverviewCard.tsx           # Accumulated hours, steam, staff, and voltage metrics
│   │   ├── DevicesSummaryCard.tsx         # Total / Working / Under Repair / To be repaired filters
│   │   ├── FactoryViewport3D.tsx          # 3D isometric production floor + projected badges
│   │   ├── ForegroundRobotArm.tsx         # Transparent full-viewport foreground 6-axis robot arm
│   │   ├── IntegrationConsoleModal.tsx    # Ingest API key manager, log viewer, session info
│   │   ├── LineProgressGaugeCard.tsx      # Radial SVG gauges for LP-2 & LP-3 shift targets
│   │   ├── MiniMapCard.tsx                # Interactive isometric zone filter mini-map
│   │   └── TimelineScrubber.tsx           # 10:00–11:00 shift window bracket & event markers
│   ├── db/
│   │   └── schema.ts                      # Drizzle ORM PostgreSQL table definitions
│   ├── types/
│   │   └── factory.ts                     # Shared TypeScript domain interfaces
│   ├── App.tsx                            # Main dashboard layout & Socket.IO client state
│   ├── index.css                          # Tailwind CSS v4 setup & typography tokens
│   └── main.tsx                           # React 19 entry point
├── .env.example                           # Environment variable template (no secrets)
├── drizzle.config.ts                      # Drizzle Kit PostgreSQL configuration
├── index.html                             # HTML entry point & Google Fonts (Plus Jakarta Sans / JetBrains Mono)
├── package.json                           # Scripts & dependencies
├── server.ts                              # Express HTTP + Socket.IO + Vite middleware server
├── tsconfig.json                          # TypeScript compiler configuration
└── vite.config.ts                         # Vite bundler & Tailwind CSS v4 plugin
```

---

## System Architecture

```mermaid
flowchart LR
  subgraph External["External Systems (PLC / SCADA / CLI Simulator)"]
    PLC["External Gateway / scripts/simulate-ingest.ts"]
  end

  subgraph Backend["Node.js Backend (Express + Socket.IO :3000)"]
    INGEST["POST /api/ingest/telemetry\n(x-api-key Auth)"]
    AUTH["/api/auth/* & /api/keys\n(scrypt + HMAC JWT)"]
    STORE["server/store.ts\n(Drizzle ORM)"]
    WS["Socket.IO Server\n(JWT Handshake Auth)"]
  end

  subgraph Database["PostgreSQL (Supabase)"]
    PG[("users\ningest_api_keys\nfactory_overview\nrobot_stations\ntelemetry_ingest_logs")]
  end

  subgraph Browser["React 19 + Three.js Client"]
    UI["Dashboard HUD & Gauges"]
    SCENE["FactoryViewport3D + ForegroundRobotArm"]
  end

  PLC -->|"POST + x-api-key"| INGEST
  INGEST -->|"Zod Validate + Persist"| STORE
  STORE <-->|"Parameterized SQL"| PG
  AUTH <-->|"Verify User / Keys"| STORE
  INGEST -->|"io.emit('factory:telemetry')"| WS
  WS <-->|"WSS + Bearer JWT"| Browser
  UI <-->|"REST + Bearer JWT"| AUTH
```

### Authentication Separation

| Channel | Credential Type | Storage / Transport | Purpose |
| :--- | :--- | :--- | :--- |
| **App UI & Socket.IO** | User Email + Password -> HMAC-SHA256 JWT | `scrypt` salted hash in DB; `Authorization: Bearer` in React memory | Operator login, dashboard reads, timeline window updates, API key management |
| **External Ingest API** | `fa_live_*` API Key | SHA-256 digest in `ingest_api_keys` (or `INGEST_API_KEY` env); `x-api-key` header | Machine-to-machine telemetry ingestion (`POST /api/ingest/telemetry`) |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `socket.io-client`
- **3D Rendering**: Three.js (`OrthographicCamera`, `RoomEnvironment` IBL, `ExtrudeGeometry`, `OrbitControls`, world-to-screen DOM projection)
- **Backend**: Node.js, Express 4, Socket.IO 4, Zod validation
- **Database & ORM**: PostgreSQL (Supabase Pooler compatible), Drizzle ORM, `pg` (`node-postgres`), Drizzle Kit
- **Tooling**: Vite 8, `tsx`

---

## How to Build & Run Locally

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` into `.env` (never commit `.env` to version control) and set your PostgreSQL and security values:

```env
DB_HOST=aws-1-ap-south-1.pooler.supabase.com
DB_PORT=5432
DB_NAME=postgres
DB_USER=postgres.<project_ref>
DB_PASSWORD=<your_database_password>
DB_SSL=true

INGEST_API_KEY=<optional_static_ingest_key>
AUTH_SECRET=<random_32_plus_char_signing_secret>
```

### 3. Push Drizzle Schema (Optional — Server Also Auto-Bootstraps Tables)

```bash
npm run db:push
```

### 4. Start Development Server

```bash
npm run dev
```

Open `http://localhost:3000`. On first launch, create the initial administrator account on the setup screen.

### 5. Simulate External Telemetry Ingestion

On first launch, the dashboard starts idle (`0` metrics) because **zero dummy data is seeded by the backend or browser**. Open **System Console** (top-right button or left rail Sliders icon) to generate an Ingest API Key, then push demo telemetry strictly through the external Ingest API:

```bash
# Seed initial shift baseline once and exit
npm run demo:seed -- --key=fa_live_your_generated_key --url=http://localhost:3000

# Or seed baseline + stream live cycles continuously
npm run demo:live -- --key=fa_live_your_generated_key --url=http://localhost:3000
```

### 6. Build & Type-Check for Production

```bash
npm run lint
npm run build
```

---

## How to Deploy

1. **Provision PostgreSQL**: Use a managed PostgreSQL instance (e.g., Supabase Session/Transaction Pooler on port `5432` with SSL enabled).
2. **Set Runtime Secrets**: Configure `NODE_ENV=production`, `PORT=3000`, `APP_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`, `AUTH_SECRET`, and optionally `INGEST_API_KEY` in your hosting platform's secret manager (Cloud Run, Fly.io, Railway, Render, or Docker).
3. **Build Client Assets**:
   ```bash
   npm ci
   npm run build
   ```
4. **Start Production Server**:
   ```bash
   npm run start
   ```
   The server serves the compiled `dist/` bundle alongside `/api/*` REST endpoints and `/socket.io` WebSocket upgrades on the same port (`3000`). Ensure your reverse proxy / load balancer forwards `Upgrade` and `Connection` headers for Socket.IO WebSockets.
