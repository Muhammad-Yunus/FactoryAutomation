import 'dotenv/config';

/**
 * Standalone External System Simulator
 * ------------------------------------
 * Simulates an external SCADA / PLC edge gateway pushing real telemetry packets
 * into Factory Automation's external ingest endpoint (`POST /api/ingest/telemetry`)
 * authenticated solely via API Key (`x-api-key`).
 *
 * Usage:
 *   INGEST_API_KEY="fa_live_..." npm run simulate:ingest
 *   npx tsx scripts/simulate-ingest.ts --key=fa_live_... --url=http://localhost:3000
 */

function parseArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

const baseUrl = (parseArg('url') || process.env.APP_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
);
const apiKey = parseArg('key') || process.env.INGEST_API_KEY || '';
const intervalMs = Number.parseInt(parseArg('interval') || '2500', 10) || 2500;

if (!apiKey) {
  console.error(
    'Error: Missing Ingest API Key. Pass --key=<api_key> or set INGEST_API_KEY env var.\n' +
      'You can create an API Key inside Factory Automation -> Integration Console.',
  );
  process.exit(1);
}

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

async function pushTelemetryPacket(): Promise<void> {
  tickCount += 1;
  workingHours = Number((workingHours + 0.1).toFixed(1));
  steamQuantity = Number((steamQuantity + (Math.random() * 1.8 - 0.5)).toFixed(2));
  const voltageCurrent = Number((40 + Math.random() * 8).toFixed(1));

  if (tickCount % 3 === 0) {
    lp2Completed = lp2Completed >= 53 ? 20 : lp2Completed + 1;
    lp3Completed = lp3Completed >= 84 ? 50 : lp3Completed + 1;
  }

  const z8xInRepair = tickCount % 6 < 4;
  const stations = STATION_CODES.map((code) => {
    if (code === 'Z-8X') {
      return {
        stationCode: code,
        efficiency: z8xInRepair ? Math.round(24 + Math.random() * 12) : Math.round(62 + Math.random() * 15),
        status: z8xInRepair ? ('under_repair' as const) : ('working' as const),
        temperatureC: Number((z8xInRepair ? 64 + Math.random() * 6 : 43 + Math.random() * 3).toFixed(1)),
        cycleTimeSec: Number((z8xInRepair ? 7.2 + Math.random() : 3.2 + Math.random() * 0.5).toFixed(1)),
      };
    }

    const baseEff = code === 'R-F2' || code === 'C-T2-B' ? 58 : 72;
    const eff = Math.min(96, Math.max(45, Math.round(baseEff + (Math.random() * 14 - 6))));
    return {
      stationCode: code,
      efficiency: eff,
      status: 'working' as const,
      temperatureC: Number((41 + Math.random() * 6).toFixed(1)),
      cycleTimeSec: Number((2.8 + Math.random() * 1.1).toFixed(1)),
    };
  });

  const workingStations = stations.filter((s) => s.status === 'working').length;
  const repairStations = stations.filter((s) => s.status === 'under_repair').length;
  const eventTime = TIME_SLOTS[tickCount % TIME_SLOTS.length];
  const severity = z8xInRepair ? 'warning' : 'nominal';

  const payload = {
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
  };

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
    console.error(`[Simulator] Ingest failed (${response.status}): ${errText}`);
    return;
  }

  const result = (await response.json()) as { accepted: boolean; updatedAt: string };
  console.log(
    `[Simulator] Pushed packet #${tickCount} -> ${baseUrl}/api/ingest/telemetry (${severity}) @ ${result.updatedAt}`,
  );
}

console.log(`[Simulator] Starting external SCADA ingest stream to ${baseUrl} every ${intervalMs}ms...`);
void pushTelemetryPacket();
setInterval(() => {
  void pushTelemetryPacket().catch((err) => {
    console.error('[Simulator] Network error:', err);
  });
}, intervalMs);
