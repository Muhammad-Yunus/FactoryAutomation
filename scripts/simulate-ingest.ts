import 'dotenv/config';

/**
 * External System Demo & Live Ingest Script
 * -----------------------------------------
 * Seeds initial realistic plant shift snapshots and streams live updates
 * strictly through Factory Automation's external Ingest API
 * (`POST /api/ingest/telemetry`) authenticated via API Key (`x-api-key`).
 *
 * Modes:
 *   - Seed demo baseline once and exit:
 *       npx tsx scripts/simulate-ingest.ts --key=<API_KEY> --once
 *   - Seed demo baseline + continuous live stream:
 *       npx tsx scripts/simulate-ingest.ts --key=<API_KEY> --url=http://localhost:3000
 */

function parseArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

const hasFlag = (name: string): boolean => process.argv.includes(`--${name}`);

const baseUrl = (parseArg('url') || process.env.APP_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
);
const apiKey = parseArg('key') || process.env.INGEST_API_KEY || '';
const intervalMs = Number.parseInt(parseArg('interval') || '2500', 10) || 2500;
const runOnce = hasFlag('once');

if (!apiKey) {
  console.error(
    'Error: Missing Ingest API Key. Pass --key=<api_key> or set INGEST_API_KEY env var.\n' +
      'Generate an API Key inside Factory Automation -> System Console -> Ingest API & Keys.',
  );
  process.exit(1);
}

interface TelemetryPacket {
  sourceSystem: string;
  eventTime: string;
  severity: 'nominal' | 'warning' | 'critical';
  summary: string;
  overview: {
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
  };
  stations: Array<{
    stationCode: string;
    efficiency: number;
    status: 'working' | 'under_repair' | 'to_be_repaired';
    temperatureC: number;
    cycleTimeSec: number;
  }>;
}

async function sendIngestPacket(payload: TelemetryPacket): Promise<void> {
  const response = await fetch(`${baseUrl}/api/ingest/telemetry`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Ingest failed (${response.status}): ${errText}`);
  }

  const result = (await response.json()) as { accepted: boolean; updatedAt: string };
  console.log(
    `[Ingest] ${payload.eventTime} | ${payload.sourceSystem} (${payload.severity}) -> ${result.updatedAt}`,
  );
}

const DEMO_BOOTSTRAP_PACKETS: TelemetryPacket[] = [
  {
    sourceSystem: 'PLC-Line2-Controller',
    eventTime: '10:00',
    severity: 'warning',
    summary: 'Shift start thermal pre-check warning on Line 2 servo rail',
    overview: {
      workingHours: 199.5,
      steamQuantity: 492.4,
      staffActive: 24,
      staffTotal: 30,
      voltageCurrent: 41,
      voltageMax: 60,
      totalDevices: 201,
      workingDevices: 15,
      underRepairDevices: 4,
      toBeRepairedDevices: 5,
      lp2Completed: 14,
      lp2Planned: 53,
      lp3Completed: 32,
      lp3Planned: 84,
    },
    stations: [
      { stationCode: 'R-F3', efficiency: 72, status: 'working', temperatureC: 41.5, cycleTimeSec: 3.2 },
      { stationCode: 'Z-7X', efficiency: 75, status: 'working', temperatureC: 41.1, cycleTimeSec: 3.0 },
      { stationCode: 'T-9R', efficiency: 64, status: 'working', temperatureC: 44.2, cycleTimeSec: 3.5 },
      { stationCode: 'C-T2-A', efficiency: 71, status: 'working', temperatureC: 42.8, cycleTimeSec: 3.3 },
      { stationCode: 'Z-8X', efficiency: 42, status: 'under_repair', temperatureC: 58.2, cycleTimeSec: 6.1 },
      { stationCode: 'T-8R', efficiency: 69, status: 'working', temperatureC: 43.4, cycleTimeSec: 3.4 },
      { stationCode: 'C-T2-B', efficiency: 58, status: 'working', temperatureC: 45.9, cycleTimeSec: 3.9 },
      { stationCode: 'R-F2', efficiency: 56, status: 'working', temperatureC: 46.2, cycleTimeSec: 4.0 },
      { stationCode: 'T-4F', efficiency: 73, status: 'working', temperatureC: 42.5, cycleTimeSec: 3.2 },
    ],
  },
  {
    sourceSystem: 'SCADA-Master-Node',
    eventTime: '10:10',
    severity: 'nominal',
    summary: 'Line 1 & Line 3 robotic calibration synchronized',
    overview: {
      workingHours: 200.0,
      steamQuantity: 496.8,
      staffActive: 24,
      staffTotal: 30,
      voltageCurrent: 42,
      voltageMax: 60,
      totalDevices: 201,
      workingDevices: 15,
      underRepairDevices: 4,
      toBeRepairedDevices: 5,
      lp2Completed: 18,
      lp2Planned: 53,
      lp3Completed: 42,
      lp3Planned: 84,
    },
    stations: [
      { stationCode: 'R-F3', efficiency: 74, status: 'working', temperatureC: 42.6, cycleTimeSec: 3.1 },
      { stationCode: 'Z-7X', efficiency: 77, status: 'working', temperatureC: 41.8, cycleTimeSec: 2.9 },
      { stationCode: 'T-9R', efficiency: 65, status: 'working', temperatureC: 45.1, cycleTimeSec: 3.5 },
      { stationCode: 'C-T2-A', efficiency: 74, status: 'working', temperatureC: 43.2, cycleTimeSec: 3.2 },
      { stationCode: 'Z-8X', efficiency: 35, status: 'under_repair', temperatureC: 62.1, cycleTimeSec: 6.9 },
      { stationCode: 'T-8R', efficiency: 71, status: 'working', temperatureC: 44.0, cycleTimeSec: 3.3 },
      { stationCode: 'C-T2-B', efficiency: 59, status: 'working', temperatureC: 46.5, cycleTimeSec: 3.8 },
      { stationCode: 'R-F2', efficiency: 58, status: 'working', temperatureC: 47.1, cycleTimeSec: 3.9 },
      { stationCode: 'T-4F', efficiency: 74, status: 'working', temperatureC: 42.9, cycleTimeSec: 3.1 },
    ],
  },
  {
    sourceSystem: 'SCADA-Master-Node',
    eventTime: '10:25',
    severity: 'nominal',
    summary: 'Steam manifold pressure stabilized at 500.21 T',
    overview: {
      workingHours: 200.5,
      steamQuantity: 500.21,
      staffActive: 24,
      staffTotal: 30,
      voltageCurrent: 42,
      voltageMax: 60,
      totalDevices: 201,
      workingDevices: 15,
      underRepairDevices: 4,
      toBeRepairedDevices: 5,
      lp2Completed: 21,
      lp2Planned: 53,
      lp3Completed: 49,
      lp3Planned: 84,
    },
    stations: [],
  },
  {
    sourceSystem: 'PLC-Line2-Controller',
    eventTime: '10:35',
    severity: 'warning',
    summary: 'Z-8X torque drop detected (28% efficiency) — flagged under repair',
    overview: {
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
    },
    stations: [
      { stationCode: 'Z-8X', efficiency: 28, status: 'under_repair', temperatureC: 67.4, cycleTimeSec: 7.8 },
    ],
  },
];

const STATION_CODES = [
  'R-F3',
  'Z-7X',
  'T-9R',
  'C-T2-A',
  'Z-8X',
  'T-8R',
  'C-T2-B',
  'R-F2',
  'T-4F',
];

const TIME_SLOTS = [
  '10:00',
  '10:05',
  '10:10',
  '10:15',
  '10:20',
  '10:25',
  '10:30',
  '10:35',
  '10:40',
  '10:45',
  '10:50',
  '10:55',
  '11:00',
];

let tickCount = 0;
let workingHours = 201;
let steamQuantity = 500.21;
let lp2Completed = 24;
let lp3Completed = 56;

async function pushLiveCycle(): Promise<void> {
  tickCount += 1;
  workingHours = Number((workingHours + 0.1).toFixed(1));
  steamQuantity = Number((steamQuantity + (Math.random() * 1.6 - 0.5)).toFixed(2));
  const voltageCurrent = Number((40 + Math.random() * 7).toFixed(1));

  if (tickCount % 3 === 0) {
    lp2Completed = lp2Completed >= 53 ? 20 : lp2Completed + 1;
    lp3Completed = lp3Completed >= 84 ? 50 : lp3Completed + 1;
  }

  const z8xInRepair = tickCount % 6 < 4;
  const stations = STATION_CODES.map((code) => {
    if (code === 'Z-8X') {
      return {
        stationCode: code,
        efficiency: z8xInRepair
          ? Math.round(24 + Math.random() * 12)
          : Math.round(62 + Math.random() * 15),
        status: z8xInRepair ? ('under_repair' as const) : ('working' as const),
        temperatureC: Number((z8xInRepair ? 64 + Math.random() * 5 : 43 + Math.random() * 3).toFixed(1)),
        cycleTimeSec: Number((z8xInRepair ? 7.2 + Math.random() : 3.2 + Math.random() * 0.5).toFixed(1)),
      };
    }

    const baseEff = code === 'R-F2' || code === 'C-T2-B' ? 58 : 72;
    const eff = Math.min(96, Math.max(45, Math.round(baseEff + (Math.random() * 12 - 5))));
    return {
      stationCode: code,
      efficiency: eff,
      status: 'working' as const,
      temperatureC: Number((41 + Math.random() * 5).toFixed(1)),
      cycleTimeSec: Number((2.8 + Math.random() * 1.0).toFixed(1)),
    };
  });

  const workingStations = stations.filter((s) => s.status === 'working').length;
  const repairStations = stations.filter((s) => s.status === 'under_repair').length;
  const eventTime = TIME_SLOTS[(tickCount + 7) % TIME_SLOTS.length];
  const severity = z8xInRepair ? 'warning' : 'nominal';

  await sendIngestPacket({
    sourceSystem: 'External-PLC-Gateway-01',
    eventTime,
    severity,
    summary: z8xInRepair
      ? `Cycle #${tickCount}: Z-8X actuator warning (${stations.find((s) => s.stationCode === 'Z-8X')?.efficiency}%)`
      : `Cycle #${tickCount}: All 3 production lines operating nominally`,
    overview: {
      workingHours,
      steamQuantity,
      staffActive: 24,
      staffTotal: 30,
      voltageCurrent,
      voltageMax: 60,
      totalDevices: 201,
      workingDevices: 14 + (workingStations > 8 ? 2 : 1),
      underRepairDevices: 3 + repairStations,
      toBeRepairedDevices: 5,
      lp2Completed,
      lp2Planned: 53,
      lp3Completed,
      lp3Planned: 84,
    },
    stations,
  });
}

async function main() {
  console.log(`[Demo Ingest] Seeding baseline shift telemetry via ${baseUrl}/api/ingest/telemetry...`);
  for (const packet of DEMO_BOOTSTRAP_PACKETS) {
    await sendIngestPacket(packet);
  }

  if (runOnce) {
    console.log('[Demo Ingest] Baseline snapshot ingested successfully (--once complete).');
    return;
  }

  console.log(`[Demo Ingest] Streaming live telemetry every ${intervalMs}ms (Ctrl+C to stop)...`);
  setInterval(() => {
    void pushLiveCycle().catch((err) => {
      console.error('[Demo Ingest] Error:', err);
    });
  }, intervalMs);
}

main().catch((err) => {
  console.error('[Demo Ingest] Fatal error:', err);
  process.exit(1);
});
