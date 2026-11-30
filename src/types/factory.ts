export type StationStatus = 'working' | 'under_repair' | 'to_be_repaired';

export type LogSeverity = 'nominal' | 'warning' | 'critical';

export interface UserProfile {
  id: number;
  email: string;
  name: string;
  role: string;
}

export interface FactoryOverviewData {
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
  activeWindowStart: string;
  activeWindowEnd: string;
  updatedAt: string;
}

export interface RobotStationData {
  id: number;
  stationCode: string;
  displayName: string;
  lineLabel: string;
  lineIndex: number;
  slotIndex: number;
  efficiency: number;
  status: StationStatus;
  zoneCode: string;
  temperatureC: number;
  cycleTimeSec: number;
  updatedAt: string;
}

export interface TelemetryLogEntry {
  id: number;
  sourceSystem: string;
  eventTime: string;
  severity: LogSeverity;
  summary: string;
  payloadJson: Record<string, unknown>;
  createdAt: string;
}

export interface FactorySnapshotPayload {
  overview: FactoryOverviewData;
  stations: RobotStationData[];
  logs: TelemetryLogEntry[];
  databaseMode: 'postgresql' | 'memory-fallback';
}

export interface IngestApiKeyInfo {
  id: number;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}
