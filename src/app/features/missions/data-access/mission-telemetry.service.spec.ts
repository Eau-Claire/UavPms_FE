import { TestBed } from '@angular/core/testing';
import { MissionTelemetryService, parseTelemetryPayload } from './mission-telemetry.service';

describe('parseTelemetryPayload', () => {
  it('parses the nested MQTT drone telemetry JSON payload (gps + battery + drone_id)', () => {
    const raw = JSON.stringify({
      drone_id: 'DRONE_01',
      timestamp: '2026-12-03T09:30:00Z',
      gps: {
        latitude: 10.8231,
        longitude: 106.6297,
        altitude: 35.5,
      },
      speed: 12.6,
      battery: {
        voltage: 11.4,
        remaining: 85,
      },
    });

    expect(parseTelemetryPayload(raw)).toEqual({
      droneId: 'DRONE_01',
      lat: 10.8231,
      lng: 106.6297,
      alt: 35.5,
      speed: 12.6,
      batteryRemaining: 85,
      batteryVoltage: 11.4,
      timestamp: '2026-12-03T09:30:00Z',
    });
  });

  it('supports legacy flat coordinate and battery fields', () => {
    const raw = JSON.stringify({
      lat: 10.776889,
      lng: 106.700806,
      alt: 48.5,
      battery: 78,
      speed: 12.4,
      timestamp: '2026-12-02T15:00:00Z',
    });

    expect(parseTelemetryPayload(raw)).toEqual({
      droneId: null,
      lat: 10.776889,
      lng: 106.700806,
      alt: 48.5,
      speed: 12.4,
      batteryRemaining: 78,
      batteryVoltage: null,
      timestamp: '2026-12-02T15:00:00Z',
    });
  });

  it('keeps missing fields as null without inventing default values', () => {
    const raw = JSON.stringify({
      drone_id: 'DRONE_01',
      gps: { latitude: 10.5, longitude: 106.6 },
    });

    expect(parseTelemetryPayload(raw)).toEqual({
      droneId: 'DRONE_01',
      lat: 10.5,
      lng: 106.6,
      alt: null,
      speed: null,
      batteryRemaining: null,
      batteryVoltage: null,
      timestamp: null,
    });
  });

  it('converts numeric timestamps to string and rejects out-of-range coordinates', () => {
    const raw = JSON.stringify({
      gps: {
        latitude: 95,
        longitude: -181,
        altitude: 30,
      },
      timestamp: 1764687600,
    });

    expect(parseTelemetryPayload(raw)).toEqual({
      droneId: null,
      lat: null,
      lng: null,
      alt: 30,
      speed: null,
      batteryRemaining: null,
      batteryVoltage: null,
      timestamp: '1764687600',
    });
  });

  it('returns null for invalid JSON or non-object JSON payloads', () => {
    expect(parseTelemetryPayload('{invalid')).toBeNull();
    expect(parseTelemetryPayload('null')).toBeNull();
    expect(parseTelemetryPayload('[1, 2, 3]')).toBeNull();
    expect(parseTelemetryPayload('"hello"')).toBeNull();
  });
});

describe('MissionTelemetryService', () => {
  it('starts in disconnected state with null telemetry and errorMessage, and disconnects cleanly', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(MissionTelemetryService);

    expect(service.status()).toBe('disconnected');
    expect(service.telemetry()).toBeNull();
    expect(service.errorMessage()).toBeNull();

    service.disconnect();
    expect(service.status()).toBe('disconnected');
  });
});
