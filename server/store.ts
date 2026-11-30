import { asc, desc, eq, isNull } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../src/db/schema.ts';
import type {
  FactoryOverviewData,
  FactorySnapshotPayload,
  IngestApiKeyInfo,
  LogSeverity,
  RobotStationData,
  StationStatus,
  TelemetryLogEntry,
  UserProfile,
} from '../src/types/factory.ts';

const { Pool } = pg;

export interface IngestTelemetryInput {
  sourceSystem: string;
  eventTime?: string;
  severity?: LogSeverity;
  summary?: string;
  overview?: Partial<{
    workingHours: number;
    steamQuantity: number;
    staffActive: number;
    staffTotal: number;
    voltageCurrent: number;
    voltageMax: number;
    totalDevices: number;
    workingDevices: number;
    underRepairDevices: number;
    toBeRepairedDevices: number;
    lp2Completed: number;
    lp2Planned: number;
    lp3Completed: number;
    lp3Planned: number;
  }>;
  stations?: Array<{
    stationCode: string;
    efficiency?: number;
    status?: StationStatus;
    temperatureC?: number;
    cycleTimeSec?: number;
  }>;
}

interface StoredUser extends UserProfile {
  passwordHash: string;
}

interface StoredApiKey extends IngestApiKeyInfo {
  keyHash: string;
  createdByUserId: number | null;
}

const BASELINE_OVERVIEW: Omit<FactoryOverviewData, 'updatedAt'> = {
  workingHours: 201,
  steamQuantity: 500.21,
  staffActive: 24,
  staffTotal: 30,
  voltageCurrent: 42,
  voltageMax: 60,
  totalDevices: 201,
  workingDevices: 15,
  underRepairDevices: 4,
  toBeRepairedDevices: 5,
  lp2Completed: 24,
  lp2Planned: 53,
  lp3Completed: 56,
  lp3Planned: 84,
  activeWindowStart: '10:20',
  activeWindowEnd: '10:40',
};

const BASELINE_STATIONS: Array<Omit<RobotStationData, 'id' | 'updatedAt'>> = [
  {
    stationCode: 'R-F3',
    displayName: 'R - F3',
    lineLabel: 'Line/ 1 R/ 01',
    lineIndex: 1,
    slotIndex: 1,
    efficiency: 74,
    status: 'working',
    zoneCode: 'Line/ 3',
    temperatureC: 42.6,
    cycleTimeSec: 3.1,
  },
  {
    stationCode: 'Z-7X',
    displayName: 'Z - 7X',
    lineLabel: 'Line/ 1 R/ 02',
    lineIndex: 1,
    slotIndex: 2,
    efficiency: 77,
    status: 'working',
    zoneCode: 'Line/ 4',
    temperatureC: 41.8,
    cycleTimeSec: 2.9,
  },
  {
    stationCode: 'T-9R',
    displayName: 'T - 9R',
    lineLabel: 'Line/ 1 R/ 03',
    lineIndex: 1,
    slotIndex: 3,
    efficiency: 65,
    status: 'working',
    zoneCode: 'M/ 7',
    temperatureC: 45.1,
    cycleTimeSec: 3.5,
  },
  {
    stationCode: 'C-T2-A',
    displayName: 'C - T2',
    lineLabel: 'Line/ 2 R/ 01',
    lineIndex: 2,
    slotIndex: 1,
    efficiency: 74,
    status: 'working',
    zoneCode: 'M/ 7',
    temperatureC: 43.2,
    cycleTimeSec: 3.2,
  },
  {
    stationCode: 'Z-8X',
    displayName: 'Z - 8X',
    lineLabel: 'Line/ 2 R/ 02',
    lineIndex: 2,
    slotIndex: 2,
    efficiency: 28,
    status: 'under_repair',
    zoneCode: 'M/ 7',
    temperatureC: 67.4,
    cycleTimeSec: 7.8,
  },
  {
    stationCode: 'T-8R',
    displayName: 'T - 8R',
    lineLabel: 'Line/ 2 R/ 03',
    lineIndex: 2,
    slotIndex: 3,
    efficiency: 71,
    status: 'working',
    zoneCode: 'M/ 8',
    temperatureC: 44.0,
    cycleTimeSec: 3.3,
  },
  {
    stationCode: 'C-T2-B',
    displayName: 'C - T2',
    lineLabel: 'Line/ 3 R/ 01',
    lineIndex: 3,
    slotIndex: 1,
    efficiency: 59,
    status: 'working',
    zoneCode: 'M/ 7',
    temperatureC: 46.5,
    cycleTimeSec: 3.8,
  },
  {
    stationCode: 'R-F2',
    displayName: 'R - F2',
    lineLabel: 'Line/ 3 R/ 02',
    lineIndex: 3,
    slotIndex: 2,
    efficiency: 58,
    status: 'working',
    zoneCode: 'M/ 7',
    temperatureC: 47.1,
    cycleTimeSec: 3.9,
  },
  {
    stationCode: 'T-4F',
    displayName: 'T - 4F',
    lineLabel: 'Line/ 3 R/ 03',
    lineIndex: 3,
    slotIndex: 3,
    efficiency: 74,
    status: 'working',
    zoneCode: 'M/ 8',
    temperatureC: 42.9,
    cycleTimeSec: 3.1,
  },
];

const BASELINE_LOGS: Array<Omit<TelemetryLogEntry, 'id' | 'createdAt'>> = [
  {
    sourceSystem: 'PLC-Line2-Controller',
    eventTime: '10:00',
    severity: 'warning',
    summary: 'Shift start thermal pre-check warning on Line 2 servo rail',
    payloadJson: { stationCode: 'Z-8X', temperatureC: 58.2 },
  },
  {
    sourceSystem: 'SCADA-Master-Node',
    eventTime: '10:10',
    severity: 'nominal',
    summary: 'Line 1 & Line 3 robotic calibration synchronized',
    payloadJson: { lp2Completed: 18, lp3Completed: 42 },
  },
  {
    sourceSystem: 'SCADA-Master-Node',
    eventTime: '10:25',
    severity: 'nominal',
    summary: 'Steam manifold pressure stabilized at 500.21 T',
    payloadJson: { steamQuantity: 500.21, voltageCurrent: 42 },
  },
  {
    sourceSystem: 'PLC-Line2-Controller',
    eventTime: '10:35',
    severity: 'warning',
    summary: 'Z-8X torque drop detected (28% efficiency) — flagged under repair',
    payloadJson: { stationCode: 'Z-8X', efficiency: 28, status: 'under_repair' },
  },
  {
    sourceSystem: 'SCADA-Master-Node',
    eventTime: '10:50',
    severity: 'nominal',
    summary: 'LP-3 batch target checkpoint reached (56/84 units)',
    payloadJson: { lp3Completed: 56, lp3Planned: 84 },
  },
  {
    sourceSystem: 'SCADA-Master-Node',
    eventTime: '11:00',
    severity: 'nominal',
    summary: 'End-of-hour shift telemetry snapshot verified',
    payloadJson: { workingHours: 201, totalDevices: 201 },
  },
];

interface DbConnectionConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: boolean;
}

function getDbConfigFromEnv(): DbConnectionConfig | null {
  const host = process.env.DB_HOST?.trim();
  const user = process.env.DB_USER?.trim();
  const password = process.env.DB_PASSWORD;
  const database = process.env.DB_NAME?.trim() || 'postgres';
  const port = Number.parseInt(process.env.DB_PORT?.trim() || '5432', 10) || 5432;

  if (!host || !user || !password) {
    return null;
  }

  const ssl =
    process.env.DB_SSL === 'true' ||
    (process.env.DB_SSL !== 'false' && host.includes('supabase.com'));

  return { host, port, database, user, password, ssl };
}

class FactoryStore {
  private pool: pg.Pool | null = null;
  private db: NodePgDatabase<typeof schema> | null = null;
  private mode: 'postgresql' | 'memory-fallback' = 'memory-fallback';

  // In-memory fallback state (only used when DB_HOST / DB_USER / DB_PASSWORD are not set)
  private memUsers: StoredUser[] = [];
  private memKeys: StoredApiKey[] = [];
  private memOverview: FactoryOverviewData = {
    ...BASELINE_OVERVIEW,
    updatedAt: new Date().toISOString(),
  };
  private memStations: RobotStationData[] = BASELINE_STATIONS.map((s, idx) => ({
    ...s,
    id: idx + 1,
    updatedAt: new Date().toISOString(),
  }));
  private memLogs: TelemetryLogEntry[] = BASELINE_LOGS.map((l, idx) => ({
    ...l,
    id: idx + 1,
    createdAt: new Date().toISOString(),
  }));
  private memSeq = 100;

  async init(): Promise<void> {
    const dbConfig = getDbConfigFromEnv();
    if (!dbConfig) {
      this.mode = 'memory-fallback';
      console.log(
        '[DB] DB_HOST/DB_USER/DB_PASSWORD not set; running in preview memory-fallback mode.',
      );
      return;
    }

    try {
      this.pool = new Pool({
        host: dbConfig.host,
        port: dbConfig.port,
        database: dbConfig.database,
        user: dbConfig.user,
        password: dbConfig.password,
        ssl: dbConfig.ssl ? { rejectUnauthorized: false } : undefined,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      });

      await this.pool.query('SELECT 1');
      this.db = drizzle(this.pool, { schema });
      await this.ensureSchemaTables();
      await this.seedBaselineIfEmpty();
      this.mode = 'postgresql';
      console.log('[DB] Connected to PostgreSQL with Drizzle ORM.');
    } catch (err) {
      console.error('[DB] Failed to connect to PostgreSQL, falling back to memory mode:', err);
      this.pool = null;
      this.db = null;
      this.mode = 'memory-fallback';
    }
  }

  private async ensureSchemaTables(): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'operator',
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ingest_api_keys (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        last_used_at TIMESTAMPTZ,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS factory_overview (
        id SERIAL PRIMARY KEY,
        working_hours DOUBLE PRECISION NOT NULL DEFAULT 201,
        steam_quantity DOUBLE PRECISION NOT NULL DEFAULT 500.21,
        staff_active INTEGER NOT NULL DEFAULT 24,
        staff_total INTEGER NOT NULL DEFAULT 30,
        voltage_current DOUBLE PRECISION NOT NULL DEFAULT 42,
        voltage_max DOUBLE PRECISION NOT NULL DEFAULT 60,
        total_devices INTEGER NOT NULL DEFAULT 201,
        working_devices INTEGER NOT NULL DEFAULT 15,
        under_repair_devices INTEGER NOT NULL DEFAULT 4,
        to_be_repaired_devices INTEGER NOT NULL DEFAULT 5,
        lp2_completed INTEGER NOT NULL DEFAULT 24,
        lp2_planned INTEGER NOT NULL DEFAULT 53,
        lp3_completed INTEGER NOT NULL DEFAULT 56,
        lp3_planned INTEGER NOT NULL DEFAULT 84,
        active_window_start TEXT NOT NULL DEFAULT '10:20',
        active_window_end TEXT NOT NULL DEFAULT '10:40',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS robot_stations (
        id SERIAL PRIMARY KEY,
        station_code TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        line_label TEXT NOT NULL,
        line_index INTEGER NOT NULL,
        slot_index INTEGER NOT NULL,
        efficiency INTEGER NOT NULL DEFAULT 70,
        status TEXT NOT NULL DEFAULT 'working',
        zone_code TEXT NOT NULL DEFAULT 'M/ 7',
        temperature_c DOUBLE PRECISION NOT NULL DEFAULT 44.2,
        cycle_time_sec DOUBLE PRECISION NOT NULL DEFAULT 3.4,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS telemetry_ingest_logs (
        id SERIAL PRIMARY KEY,
        source_system TEXT NOT NULL,
        event_time TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'nominal',
        summary TEXT NOT NULL,
        payload_json JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  private async seedBaselineIfEmpty(): Promise<void> {
    if (!this.db) return;

    const existingOverview = await this.db
      .select({ id: schema.factoryOverview.id })
      .from(schema.factoryOverview)
      .limit(1);

    if (existingOverview.length === 0) {
      await this.db.insert(schema.factoryOverview).values({ ...BASELINE_OVERVIEW });
    }

    const existingStations = await this.db
      .select({ id: schema.robotStations.id })
      .from(schema.robotStations)
      .limit(1);

    if (existingStations.length === 0) {
      await this.db.insert(schema.robotStations).values(BASELINE_STATIONS);
    }

    const existingLogs = await this.db
      .select({ id: schema.telemetryIngestLogs.id })
      .from(schema.telemetryIngestLogs)
      .limit(1);

    if (existingLogs.length === 0) {
      await this.db.insert(schema.telemetryIngestLogs).values(BASELINE_LOGS);
    }
  }

  getMode(): 'postgresql' | 'memory-fallback' {
    return this.mode;
  }

  async hasAnyUser(): Promise<boolean> {
    if (this.db) {
      const rows = await this.db.select({ id: schema.users.id }).from(schema.users).limit(1);
      return rows.length > 0;
    }
    return this.memUsers.length > 0;
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.trim().toLowerCase();
    if (this.db) {
      const rows = await this.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, normalized))
        .limit(1);
      const u = rows[0];
      if (!u) return null;
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash: u.passwordHash,
      };
    }
    return this.memUsers.find((u) => u.email === normalized) ?? null;
  }

  async findUserById(id: number): Promise<UserProfile | null> {
    if (this.db) {
      const rows = await this.db
        .select({
          id: schema.users.id,
          email: schema.users.email,
          name: schema.users.name,
          role: schema.users.role,
        })
        .from(schema.users)
        .where(eq(schema.users.id, id))
        .limit(1);
      return rows[0] ?? null;
    }
    const found = this.memUsers.find((u) => u.id === id);
    if (!found) return null;
    return { id: found.id, email: found.email, name: found.name, role: found.role };
  }

  async createUser(input: {
    email: string;
    name: string;
    role: string;
    passwordHash: string;
  }): Promise<UserProfile> {
    const normalized = input.email.trim().toLowerCase();
    if (this.db) {
      const [created] = await this.db
        .insert(schema.users)
        .values({
          email: normalized,
          name: input.name.trim(),
          role: input.role,
          passwordHash: input.passwordHash,
        })
        .returning({
          id: schema.users.id,
          email: schema.users.email,
          name: schema.users.name,
          role: schema.users.role,
        });
      return created;
    }
    const newUser: StoredUser = {
      id: ++this.memSeq,
      email: normalized,
      name: input.name.trim(),
      role: input.role,
      passwordHash: input.passwordHash,
    };
    this.memUsers.push(newUser);
    return { id: newUser.id, email: newUser.email, name: newUser.name, role: newUser.role };
  }

  async listApiKeys(): Promise<IngestApiKeyInfo[]> {
    if (this.db) {
      const rows = await this.db
        .select({
          id: schema.ingestApiKeys.id,
          name: schema.ingestApiKeys.name,
          keyPrefix: schema.ingestApiKeys.keyPrefix,
          lastUsedAt: schema.ingestApiKeys.lastUsedAt,
          revokedAt: schema.ingestApiKeys.revokedAt,
          createdAt: schema.ingestApiKeys.createdAt,
        })
        .from(schema.ingestApiKeys)
        .orderBy(desc(schema.ingestApiKeys.createdAt));

      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        keyPrefix: r.keyPrefix,
        lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
        revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      }));
    }
    return this.memKeys.map((k) => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      lastUsedAt: k.lastUsedAt,
      revokedAt: k.revokedAt,
      createdAt: k.createdAt,
    }));
  }

  async createApiKey(input: {
    name: string;
    keyPrefix: string;
    keyHash: string;
    createdByUserId: number;
  }): Promise<IngestApiKeyInfo> {
    if (this.db) {
      const [row] = await this.db
        .insert(schema.ingestApiKeys)
        .values({
          name: input.name.trim(),
          keyPrefix: input.keyPrefix,
          keyHash: input.keyHash,
          createdByUserId: input.createdByUserId,
        })
        .returning();
      return {
        id: row.id,
        name: row.name,
        keyPrefix: row.keyPrefix,
        lastUsedAt: null,
        revokedAt: null,
        createdAt: row.createdAt.toISOString(),
      };
    }
    const created: StoredApiKey = {
      id: ++this.memSeq,
      name: input.name.trim(),
      keyPrefix: input.keyPrefix,
      keyHash: input.keyHash,
      createdByUserId: input.createdByUserId,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.memKeys.unshift(created);
    return {
      id: created.id,
      name: created.name,
      keyPrefix: created.keyPrefix,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: created.createdAt,
    };
  }

  async verifyDbApiKey(keyHash: string): Promise<boolean> {
    if (this.db) {
      const rows = await this.db
        .select({ id: schema.ingestApiKeys.id })
        .from(schema.ingestApiKeys)
        .where(eq(schema.ingestApiKeys.keyHash, keyHash))
        .limit(1);
      const activeRows = await this.db
        .select({ id: schema.ingestApiKeys.id })
        .from(schema.ingestApiKeys)
        .where(isNull(schema.ingestApiKeys.revokedAt));

      const matched = activeRows.find((r) => rows.some((x) => x.id === r.id));
      if (!matched) return false;
      await this.db
        .update(schema.ingestApiKeys)
        .set({ lastUsedAt: new Date() })
        .where(eq(schema.ingestApiKeys.id, matched.id));
      return true;
    }
    const found = this.memKeys.find((k) => k.keyHash === keyHash && !k.revokedAt);
    if (!found) return false;
    found.lastUsedAt = new Date().toISOString();
    return true;
  }

  async revokeApiKey(id: number): Promise<boolean> {
    if (this.db) {
      const updated = await this.db
        .update(schema.ingestApiKeys)
        .set({ revokedAt: new Date() })
        .where(eq(schema.ingestApiKeys.id, id))
        .returning({ id: schema.ingestApiKeys.id });
      return updated.length > 0;
    }
    const found = this.memKeys.find((k) => k.id === id);
    if (!found) return false;
    found.revokedAt = new Date().toISOString();
    return true;
  }

  async getSnapshot(): Promise<FactorySnapshotPayload> {
    if (this.db) {
      const [overviewRow] = await this.db
        .select()
        .from(schema.factoryOverview)
        .orderBy(asc(schema.factoryOverview.id))
        .limit(1);

      const stationRows = await this.db
        .select()
        .from(schema.robotStations)
        .orderBy(asc(schema.robotStations.lineIndex), asc(schema.robotStations.slotIndex));

      const logRows = await this.db
        .select()
        .from(schema.telemetryIngestLogs)
        .orderBy(desc(schema.telemetryIngestLogs.id))
        .limit(40);

      const overview: FactoryOverviewData = overviewRow
        ? {
            workingHours: overviewRow.workingHours,
            steamQuantity: overviewRow.steamQuantity,
            staffActive: overviewRow.staffActive,
            staffTotal: overviewRow.staffTotal,
            voltageCurrent: overviewRow.voltageCurrent,
            voltageMax: overviewRow.voltageMax,
            totalDevices: overviewRow.totalDevices,
            workingDevices: overviewRow.workingDevices,
            underRepairDevices: overviewRow.underRepairDevices,
            toBeRepairedDevices: overviewRow.toBeRepairedDevices,
            lp2Completed: overviewRow.lp2Completed,
            lp2Planned: overviewRow.lp2Planned,
            lp3Completed: overviewRow.lp3Completed,
            lp3Planned: overviewRow.lp3Planned,
            activeWindowStart: overviewRow.activeWindowStart,
            activeWindowEnd: overviewRow.activeWindowEnd,
            updatedAt: overviewRow.updatedAt.toISOString(),
          }
        : { ...BASELINE_OVERVIEW, updatedAt: new Date().toISOString() };

      const stations: RobotStationData[] = stationRows.map((s) => ({
        id: s.id,
        stationCode: s.stationCode,
        displayName: s.displayName,
        lineLabel: s.lineLabel,
        lineIndex: s.lineIndex,
        slotIndex: s.slotIndex,
        efficiency: s.efficiency,
        status: s.status as StationStatus,
        zoneCode: s.zoneCode,
        temperatureC: s.temperatureC,
        cycleTimeSec: s.cycleTimeSec,
        updatedAt: s.updatedAt.toISOString(),
      }));

      const logs: TelemetryLogEntry[] = logRows.map((l) => ({
        id: l.id,
        sourceSystem: l.sourceSystem,
        eventTime: l.eventTime,
        severity: l.severity as LogSeverity,
        summary: l.summary,
        payloadJson: (l.payloadJson ?? {}) as Record<string, unknown>,
        createdAt: l.createdAt.toISOString(),
      }));

      return { overview, stations, logs, databaseMode: this.mode };
    }

    return {
      overview: { ...this.memOverview },
      stations: this.memStations.map((s) => ({ ...s })),
      logs: this.memLogs.slice(0, 40).map((l) => ({ ...l })),
      databaseMode: this.mode,
    };
  }

  async updateActiveWindow(start: string, end: string): Promise<FactoryOverviewData> {
    if (this.db) {
      const [first] = await this.db
        .select({ id: schema.factoryOverview.id })
        .from(schema.factoryOverview)
        .orderBy(asc(schema.factoryOverview.id))
        .limit(1);

      if (first) {
        const [updated] = await this.db
          .update(schema.factoryOverview)
          .set({
            activeWindowStart: start,
            activeWindowEnd: end,
            updatedAt: new Date(),
          })
          .where(eq(schema.factoryOverview.id, first.id))
          .returning();

        return {
          workingHours: updated.workingHours,
          steamQuantity: updated.steamQuantity,
          staffActive: updated.staffActive,
          staffTotal: updated.staffTotal,
          voltageCurrent: updated.voltageCurrent,
          voltageMax: updated.voltageMax,
          totalDevices: updated.totalDevices,
          workingDevices: updated.workingDevices,
          underRepairDevices: updated.underRepairDevices,
          toBeRepairedDevices: updated.toBeRepairedDevices,
          lp2Completed: updated.lp2Completed,
          lp2Planned: updated.lp2Planned,
          lp3Completed: updated.lp3Completed,
          lp3Planned: updated.lp3Planned,
          activeWindowStart: updated.activeWindowStart,
          activeWindowEnd: updated.activeWindowEnd,
          updatedAt: updated.updatedAt.toISOString(),
        };
      }
    }

    this.memOverview = {
      ...this.memOverview,
      activeWindowStart: start,
      activeWindowEnd: end,
      updatedAt: new Date().toISOString(),
    };
    return { ...this.memOverview };
  }

  async applyIngestTelemetry(input: IngestTelemetryInput): Promise<FactorySnapshotPayload> {
    const now = new Date();
    const fallbackClock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const eventTime = input.eventTime?.trim() || fallbackClock;
    const severity: LogSeverity = input.severity ?? 'nominal';
    const summary =
      input.summary?.trim() ||
      `External telemetry packet received from ${input.sourceSystem}`;

    if (this.db) {
      await this.db.transaction(async (tx) => {
        if (input.overview && Object.keys(input.overview).length > 0) {
          const [first] = await tx
            .select({ id: schema.factoryOverview.id })
            .from(schema.factoryOverview)
            .orderBy(asc(schema.factoryOverview.id))
            .limit(1);

          if (first) {
            await tx
              .update(schema.factoryOverview)
              .set({
                ...input.overview,
                updatedAt: now,
              })
              .where(eq(schema.factoryOverview.id, first.id));
          }
        }

        if (input.stations && input.stations.length > 0) {
          for (const st of input.stations) {
            const updatePatch: Partial<typeof schema.robotStations.$inferInsert> = {
              updatedAt: now,
            };
            if (typeof st.efficiency === 'number') {
              updatePatch.efficiency = Math.max(0, Math.min(100, Math.round(st.efficiency)));
            }
            if (st.status) {
              updatePatch.status = st.status;
            }
            if (typeof st.temperatureC === 'number') {
              updatePatch.temperatureC = st.temperatureC;
            }
            if (typeof st.cycleTimeSec === 'number') {
              updatePatch.cycleTimeSec = st.cycleTimeSec;
            }

            await tx
              .update(schema.robotStations)
              .set(updatePatch)
              .where(eq(schema.robotStations.stationCode, st.stationCode));
          }
        }

        await tx.insert(schema.telemetryIngestLogs).values({
          sourceSystem: input.sourceSystem,
          eventTime,
          severity,
          summary,
          payloadJson: input as unknown as Record<string, unknown>,
        });
      });

      return this.getSnapshot();
    }

    if (input.overview) {
      this.memOverview = {
        ...this.memOverview,
        ...input.overview,
        updatedAt: now.toISOString(),
      };
    }

    if (input.stations) {
      for (const patch of input.stations) {
        const target = this.memStations.find((s) => s.stationCode === patch.stationCode);
        if (target) {
          if (typeof patch.efficiency === 'number') {
            target.efficiency = Math.max(0, Math.min(100, Math.round(patch.efficiency)));
          }
          if (patch.status) target.status = patch.status;
          if (typeof patch.temperatureC === 'number') target.temperatureC = patch.temperatureC;
          if (typeof patch.cycleTimeSec === 'number') target.cycleTimeSec = patch.cycleTimeSec;
          target.updatedAt = now.toISOString();
        }
      }
    }

    this.memLogs.unshift({
      id: ++this.memSeq,
      sourceSystem: input.sourceSystem,
      eventTime,
      severity,
      summary,
      payloadJson: input as unknown as Record<string, unknown>,
      createdAt: now.toISOString(),
    });
    if (this.memLogs.length > 60) {
      this.memLogs = this.memLogs.slice(0, 60);
    }

    return this.getSnapshot();
  }
}

export const factoryStore = new FactoryStore();
