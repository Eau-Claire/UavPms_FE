import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { Auth } from '../../../core/auth/auth';
import { BetaflightSerialService } from '../../../core/services/betaflight-serial.service';
import { ToastService } from '../../../core/toast/toast.service';
import { buildInspectionChecklist } from '../../pre-mission/data-access/inspection-checklist';
import { DroneDetail } from '../pages/drone-detail/drone-detail';
import { DroneManagementApi } from './drone-management-api';
import { BIST_NUMERIC_FIELDS, droneTechnicalState, inspectionForm, inspectionPayload } from './drone-technical-check';

describe('FE-REQ-248 FR-001 / FR-002 / FR-007 No hardcoded BIST/checklist thresholds & W-01 history', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-001: removes hardcoded minimum thresholds from BIST_NUMERIC_FIELDS and sends passed: null for numeric readings', () => {
    for (const field of BIST_NUMERIC_FIELDS) {
      expect('minimum' in field).toBe(false);
    }

    const fb = new FormBuilder();
    const form = inspectionForm(fb);
    form.patchValue({
      sourceType: 'manual',
      conclusion: 'Passed',
      batteryPercent: 20,
      batteryVoltage: 18,
      gpsSatelliteCount: 4,
      rfSignalQuality: 30,
      framePassed: true,
      propellersPassed: true,
      motorsPassed: true,
      cameraPassed: true,
    });

    const payload = inspectionPayload(form);
    expect(payload).not.toBeNull();
    expect(payload?.conclusion).toBe('Passed');

    const numericCodes = new Set(['BATTERY_PERCENT', 'BATTERY_VOLTAGE', 'GPS_SATELLITES', 'RF_LINK_TELEMETRY']);
    const numericMetrics = payload?.metrics.filter((m) => numericCodes.has(m.metricCode)) ?? [];
    expect(numericMetrics).toHaveLength(4);
    for (const metric of numericMetrics) {
      expect(metric.passed).toBeNull();
    }
  });

  it('FR-001: droneTechnicalState trusts backend passed/status instead of re-checking hardcoded numeric thresholds', () => {
    const activeFc = {
      id: 'fc-1',
      droneId: 'd-1',
      flightControllerUid: 'FC-123',
      isActive: true,
      pairedAt: '2026-12-01T00:00:00Z',
    };

    const state = droneTechnicalState(activeFc, {
      status: 'Passed',
      conclusion: 'Passed',
      validUntil: '2099-01-01T00:00:00Z',
      metrics: [
        { metricCode: 'BATTERY_PERCENT', numericValue: 20, boolValue: null, passed: true },
        { metricCode: 'GPS_SATELLITES', numericValue: 4, boolValue: null, passed: true },
      ],
    });
    expect(state).toEqual({ ready: true, label: 'Đạt chuẩn', reason: '' });
  });

  it('FR-001: DroneDetail does not auto-force conclusion=Failed or disable Passed when low numeric readings are entered', () => {
    const drone = {
      id: 'd-1',
      code: 'UAV-01',
      name: 'Matrice 350',
      model: 'M350',
      category: 'Hexacopter',
      serialNumber: 'SN-1',
      assignedRegionId: 'r-1',
      assignedRegionName: 'Phường A',
      operationalStatus: 'Available',
      technicalHealth: 'Healthy',
      flightEnduranceMinutes: 45,
      operationalRangeKm: 15,
      cameraPayloadInfo: 'Cam',
      batteryLevel: 90,
      isActive: true,
      activeFlightController: null,
    };

    TestBed.configureTestingModule({
      imports: [DroneDetail],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'd-1' }) } } },
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Technician' }) } },
        {
          provide: DroneManagementApi,
          useValue: {
            getDrone: () => of(drone),
            getActiveFlightController: () => of(null),
            getLatestUavInspection: () => throwError(() => ({ status: 404 })),
            getTechnicalInspections: () => of([]),
            getRegions: () => of([]),
          },
        },
        { provide: BetaflightSerialService, useValue: { connectionState: signal('idle'), isWebSerialSupported: () => false } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });

    const fixture = TestBed.createComponent(DroneDetail);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const batteryInput = host.querySelector<HTMLInputElement>('#bistBattery');
    expect(batteryInput).not.toBeNull();
    batteryInput!.value = '20';
    batteryInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const conclusionSelect = host.querySelector<HTMLSelectElement>('#bistConclusion');
    expect(conclusionSelect?.value).toBe('Passed');
    expect(conclusionSelect?.querySelector<HTMLOptionElement>('option[value="Passed"]')?.disabled).toBe(false);
  });

  it('FR-002: buildInspectionChecklist omits passed verdict on numeric metrics when preset is not critical', () => {
    const metrics = buildInspectionChecklist({
      preset: 'healthy',
      batteryLevel: 10,
      gpsSatellites: 2,
      rfLinkQuality: 10,
    });

    for (const code of ['BATTERY_HEALTH', 'GPS_FIX', 'RF_LINK_TELEMETRY']) {
      const metric = metrics.find((m) => m.metricCode === code);
      expect(metric).toBeDefined();
      expect(metric?.passed).toBeUndefined();
    }
  });

  it('FR-007 (B-45): keeps GET /drones/{id}/technical-inspections, removes submitBasicTechnicalCheck, and propagates 404', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(DroneManagementApi);
    const http = TestBed.inject(HttpTestingController);

    expect('submitBasicTechnicalCheck' in api).toBe(false);

    let errStatus = 0;
    api.getTechnicalInspections('uav-1').subscribe({
      error: (err: { status?: number }) => (errStatus = err.status ?? 0),
    });

    const req = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/drones/uav-1/technical-inspections`);
    expect(req.request.method).toBe('GET');
    req.flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });
    http.verify();
    expect(errStatus).toBe(404);
  });
});
