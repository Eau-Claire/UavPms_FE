import { TestBed } from '@angular/core/testing';
import { MissionTelemetryService, parseTelemetryPayload } from './mission-telemetry.service';

describe('parseTelemetryPayload', () => {
  it('parses a complete valid telemetry JSON payload', () => {
    const raw = JSON.stringify({
      lat: 10.776889,
      lng: 106.700806,
      alt: 48.5,
      battery: 78,
      speed: 12.4,
      heading: 135,
      timestamp: '2026-12-02T15:00:00Z',
    });

    expect(parseTelemetryPayload(raw)).toEqual({
      lat: 10.776889,
      lng: 106.700806,
      alt: 48.5,
      battery: 78,
      speed: 12.4,
      heading: 135,
      timestamp: '2026-12-02T15:00:00Z',
    });
  });

  it('keeps missing fields as null without inventing default values', () => {
    const raw = JSON.stringify({
      lat: 10.5,
      lng: 106.6,
    });

    expect(parseTelemetryPayload(raw)).toEqual({
      lat: 10.5,
      lng: 106.6,
      alt: null,
      battery: null,
      speed: null,
      heading: null,
      timestamp: null,
    });
  });

  it('converts numeric timestamps to string and rejects out-of-range coordinates', () => {
    const raw = JSON.stringify({
      lat: 95,
      lng: -181,
      alt: 30,
      timestamp: 1764687600,
    });

    expect(parseTelemetryPayload(raw)).toEqual({
      lat: null,
      lng: null,
      alt: 30,
      battery: null,
      speed: null,
      heading: null,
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
