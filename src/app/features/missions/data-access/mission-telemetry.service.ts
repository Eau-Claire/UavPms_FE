import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import mqtt, { type MqttClient } from 'mqtt';
import { environment } from '../../../../environments/environment';

export interface DroneTelemetry {
  readonly lat: number | null;
  readonly lng: number | null;
  readonly alt: number | null;
  readonly battery: number | null;
  readonly speed: number | null;
  readonly heading: number | null;
  readonly timestamp: string | null;
}

export type TelemetryConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

function readFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readTimestamp(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

/**
 * Parses a raw JSON telemetry message into a normalized `DroneTelemetry` snapshot.
 * Missing or invalid fields remain `null` so the UI never displays fabricated defaults.
 */
export function parseTelemetryPayload(raw: string): DroneTelemetry | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  const rawLat = readFiniteNumber(record['lat']);
  const rawLng = readFiniteNumber(record['lng']);

  const lat = rawLat !== null && rawLat >= -90 && rawLat <= 90 ? rawLat : null;
  const lng = rawLng !== null && rawLng >= -180 && rawLng <= 180 ? rawLng : null;

  return {
    lat,
    lng,
    alt: readFiniteNumber(record['alt']),
    battery: readFiniteNumber(record['battery']),
    speed: readFiniteNumber(record['speed']),
    heading: readFiniteNumber(record['heading']),
    timestamp: readTimestamp(record['timestamp']),
  };
}

@Injectable({ providedIn: 'root' })
export class MissionTelemetryService {
  private readonly destroyRef = inject(DestroyRef);
  private client: MqttClient | null = null;

  private readonly statusState = signal<TelemetryConnectionStatus>('disconnected');
  private readonly telemetryState = signal<DroneTelemetry | null>(null);
  private readonly errorMessageState = signal<string | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly telemetry = this.telemetryState.asReadonly();
  readonly errorMessage = this.errorMessageState.asReadonly();

  constructor() {
    this.destroyRef.onDestroy(() => this.disconnect());
  }

  connect(topicOverride?: string): void {
    const { brokerUrl, topic, username, password } = environment.mqttTelemetry;
    if (!brokerUrl) {
      this.statusState.set('error');
      this.errorMessageState.set('Chưa cấu hình MQTT broker.');
      return;
    }

    this.disconnect();
    this.statusState.set('connecting');
    this.errorMessageState.set(null);

    const targetTopic = topicOverride || topic;
    const client = mqtt.connect(brokerUrl, {
      username: username || undefined,
      password: password || undefined,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 10000,
    });
    this.client = client;

    client.on('connect', () => {
      if (this.client !== client) return;
      this.statusState.set('connected');
      this.errorMessageState.set(null);

      if (!targetTopic) {
        this.statusState.set('error');
        this.errorMessageState.set('Chưa cấu hình MQTT topic.');
        return;
      }

      client.subscribe(targetTopic, (err) => {
        if (this.client !== client || !err) return;
        this.statusState.set('error');
        this.errorMessageState.set(err.message || 'Không thể đăng ký topic MQTT.');
      });
    });

    client.on('message', (_topic, payload) => {
      if (this.client !== client) return;
      const normalized = parseTelemetryPayload(payload.toString());
      if (normalized) {
        this.telemetryState.set(normalized);
      }
    });

    client.on('error', (err) => {
      if (this.client !== client) return;
      this.statusState.set('error');
      this.errorMessageState.set(err.message || 'Lỗi kết nối MQTT.');
    });

    client.on('reconnect', () => {
      if (this.client !== client) return;
      this.statusState.set('connecting');
    });

    client.on('close', () => {
      if (this.client !== client) return;
      if (this.statusState() !== 'error') {
        this.statusState.set('disconnected');
      }
    });
  }

  disconnect(): void {
    if (this.client) {
      const activeClient = this.client;
      this.client = null;
      activeClient.end(true);
    }
    this.statusState.set('disconnected');
  }
}
