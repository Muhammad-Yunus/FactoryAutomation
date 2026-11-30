import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('operator'),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const ingestApiKeys = pgTable('ingest_api_keys', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  keyPrefix: text('key_prefix').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const factoryOverview = pgTable('factory_overview', {
  id: serial('id').primaryKey(),
  workingHours: doublePrecision('working_hours').notNull().default(201),
  steamQuantity: doublePrecision('steam_quantity').notNull().default(500.21),
  staffActive: integer('staff_active').notNull().default(24),
  staffTotal: integer('staff_total').notNull().default(30),
  voltageCurrent: doublePrecision('voltage_current').notNull().default(42),
  voltageMax: doublePrecision('voltage_max').notNull().default(60),
  totalDevices: integer('total_devices').notNull().default(201),
  workingDevices: integer('working_devices').notNull().default(15),
  underRepairDevices: integer('under_repair_devices').notNull().default(4),
  toBeRepairedDevices: integer('to_be_repaired_devices').notNull().default(5),
  lp2Completed: integer('lp2_completed').notNull().default(24),
  lp2Planned: integer('lp2_planned').notNull().default(53),
  lp3Completed: integer('lp3_completed').notNull().default(56),
  lp3Planned: integer('lp3_planned').notNull().default(84),
  activeWindowStart: text('active_window_start').notNull().default('10:20'),
  activeWindowEnd: text('active_window_end').notNull().default('10:40'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const robotStations = pgTable('robot_stations', {
  id: serial('id').primaryKey(),
  stationCode: text('station_code').notNull().unique(),
  displayName: text('display_name').notNull(),
  lineLabel: text('line_label').notNull(),
  lineIndex: integer('line_index').notNull(),
  slotIndex: integer('slot_index').notNull(),
  efficiency: integer('efficiency').notNull().default(70),
  status: text('status').notNull().default('working'),
  zoneCode: text('zone_code').notNull().default('M/ 7'),
  temperatureC: doublePrecision('temperature_c').notNull().default(44.2),
  cycleTimeSec: doublePrecision('cycle_time_sec').notNull().default(3.4),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const telemetryIngestLogs = pgTable('telemetry_ingest_logs', {
  id: serial('id').primaryKey(),
  sourceSystem: text('source_system').notNull(),
  eventTime: text('event_time').notNull(),
  severity: text('severity').notNull().default('nominal'),
  summary: text('summary').notNull(),
  payloadJson: jsonb('payload_json').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
