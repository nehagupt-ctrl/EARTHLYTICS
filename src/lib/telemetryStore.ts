import fs from 'node:fs';
import path from 'node:path';
import type {
  ResourceType,
  TelemetryDeviceRecord,
  TelemetryIngestRecord,
  UnattendedSpikeRule,
} from '../types/earthlytics';

export interface PersistedTelemetryState {
  readings: TelemetryIngestRecord[];
  devices: TelemetryDeviceRecord[];
  spikeRule: UnattendedSpikeRule;
}

const DEFAULT_BASELINES: Record<string, Partial<Record<ResourceType, number>>> = {
  ADM: { electricity: 6420, water: 145, waste: 210 },
  ARY: { electricity: 14850, water: 310, waste: 420 },
  CHN: { electricity: 16240, water: 390, waste: 350 },
  CPL: { electricity: 13920, water: 85, waste: 145 },
  LIB: { electricity: 4380, water: 92, waste: 118 },
  BMR: { electricity: 8960, water: 120, waste: 265 },
  CAF: { electricity: 5120, water: 245, waste: 680 },
  RAT: { electricity: 740, water: 165, waste: 95 },
  SPT: { electricity: 3250, water: 210, waste: 185 },
  HST: { electricity: 11400, water: 620, waste: 540 },
};

export function createDefaultPersistedTelemetryState(): PersistedTelemetryState {
  return {
    readings: [],
    devices: [],
    spikeRule: {
      enabled: false,
      thresholdPct: 15,
      channelType: 'slack',
      webhookUrl: '',
      emailTo: 'estate@abbs.edu.in',
      buildingBaselines: DEFAULT_BASELINES,
      updatedAt: new Date().toISOString(),
    },
  };
}

export class TelemetryPersistenceStore {
  private readonly filePath: string;
  private state: PersistedTelemetryState;

  constructor(filePath: string = path.resolve(process.cwd(), 'data', 'telemetry-store.json')) {
    this.filePath = filePath;
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedTelemetryState {
    try {
      if (!fs.existsSync(this.filePath)) {
        return createDefaultPersistedTelemetryState();
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedTelemetryState>;
      const def = createDefaultPersistedTelemetryState();
      return {
        readings: Array.isArray(parsed.readings) ? parsed.readings.slice(0, 200) : [],
        devices: Array.isArray(parsed.devices) ? parsed.devices.slice(0, 100) : [],
        spikeRule: parsed.spikeRule
          ? {
              ...def.spikeRule,
              ...parsed.spikeRule,
              buildingBaselines: {
                ...def.spikeRule.buildingBaselines,
                ...(parsed.spikeRule.buildingBaselines ?? {}),
              },
            }
          : def.spikeRule,
      };
    } catch {
      return createDefaultPersistedTelemetryState();
    }
  }

  private saveToDisk(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Ignore transient disk write failures in read-only sandboxes
    }
  }

  getReadings(maxCount = 60): TelemetryIngestRecord[] {
    return this.state.readings.slice(0, maxCount);
  }

  getDevices(): TelemetryDeviceRecord[] {
    return this.state.devices;
  }

  getDevice(deviceId: string): TelemetryDeviceRecord | undefined {
    return this.state.devices.find((d) => d.deviceId === deviceId);
  }

  getSpikeRule(): UnattendedSpikeRule {
    return this.state.spikeRule;
  }

  upsertDevice(device: TelemetryDeviceRecord): TelemetryDeviceRecord {
    const idx = this.state.devices.findIndex((d) => d.deviceId === device.deviceId);
    if (idx >= 0) {
      this.state.devices[idx] = device;
    } else {
      this.state.devices.unshift(device);
    }
    if (this.state.devices.length > 100) {
      this.state.devices.length = 100;
    }
    this.saveToDisk();
    return device;
  }

  revokeDevice(deviceId: string): TelemetryDeviceRecord | null {
    const existing = this.state.devices.find((d) => d.deviceId === deviceId);
    if (!existing) {
      const revokedRecord: TelemetryDeviceRecord = {
        deviceId,
        label: deviceId,
        status: 'revoked',
        tokenId: 'revoked',
        issuedByUid: 'faculty-admin',
        issuedAt: new Date().toISOString(),
        expiresAt: new Date().toISOString(),
        revokedAt: new Date().toISOString(),
      };
      this.state.devices.unshift(revokedRecord);
      this.saveToDisk();
      return revokedRecord;
    }
    existing.status = 'revoked';
    existing.revokedAt = new Date().toISOString();
    this.saveToDisk();
    return existing;
  }

  isTokenAuthorized(deviceId: string, tokenId?: string): { ok: true } | { ok: false; reason: string } {
    const record = this.state.devices.find((d) => d.deviceId === deviceId);
    if (!record) return { ok: true };
    if (record.status === 'revoked') {
      return { ok: false, reason: `Device "${deviceId}" has been revoked by a faculty administrator.` };
    }
    if (tokenId && record.tokenId && record.tokenId !== tokenId) {
      return {
        ok: false,
        reason: `Token for "${deviceId}" has been superseded by a newer rotated key.`,
      };
    }
    return { ok: true };
  }

  appendReading(reading: TelemetryIngestRecord): void {
    this.state.readings.unshift(reading);
    if (this.state.readings.length > 200) {
      this.state.readings.length = 200;
    }
    const dev = this.state.devices.find((d) => d.deviceId === reading.deviceId);
    if (dev) {
      dev.lastSeenAt = reading.receivedAt;
      dev.lastReadingSummary = `${reading.buildingCode} ${reading.value} ${reading.unit}`;
    }
    this.saveToDisk();
  }

  updateReadingAlertStatus(readingId: string, triggered: boolean, status: string): void {
    const rec = this.state.readings.find((r) => r.id === readingId);
    if (!rec) return;
    rec.autoAlertTriggered = triggered;
    rec.autoAlertStatus = status.slice(0, 140);
    this.saveToDisk();
  }

  markReadingsSynced(ids: string[]): void {
    const idSet = new Set(ids);
    let changed = false;
    for (const r of this.state.readings) {
      if (idSet.has(r.id) && !r.syncedToAudit) {
        r.syncedToAudit = true;
        changed = true;
      }
    }
    if (changed) this.saveToDisk();
  }

  updateSpikeRule(patch: Partial<UnattendedSpikeRule>): UnattendedSpikeRule {
    this.state.spikeRule = {
      ...this.state.spikeRule,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.saveToDisk();
    return this.state.spikeRule;
  }

  evaluateIncomingSpike(reading: TelemetryIngestRecord): {
    isSpike: boolean;
    baselineValue: number;
    deviationPct: number;
  } {
    const baselines = this.state.spikeRule.buildingBaselines ?? DEFAULT_BASELINES;
    const baselineValue = baselines[reading.buildingCode]?.[reading.resource] ?? 0;
    if (baselineValue <= 0) {
      return { isSpike: false, baselineValue: 0, deviationPct: 0 };
    }
    const deviationPct = Math.round(((reading.value - baselineValue) / baselineValue) * 100);
    return {
      isSpike: deviationPct >= this.state.spikeRule.thresholdPct,
      baselineValue,
      deviationPct,
    };
  }
}
