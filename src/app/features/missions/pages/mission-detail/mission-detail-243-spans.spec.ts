import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Map as MapLibreMap } from 'maplibre-gl';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { SpanSummary } from '../../../../models/lines.models';
import { Mission } from '../../../../models/missions.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionDetail } from './mission-detail';

interface MockGeoSource {
  data: { features: { geometry: { coordinates: number[][] } }[] };
  setData(data: { features: { geometry: { coordinates: number[][] } }[] }): void;
}

function createMockMap(): {
  map: MapLibreMap;
  sources: Map<string, MockGeoSource>;
  layers: Map<string, { paint?: Record<string, unknown> }>;
} {
  const sources = new Map<string, MockGeoSource>();
  const layers = new Map<string, { paint?: Record<string, unknown> }>();
  const map = {
    getSource: (id: string) => sources.get(id),
    addSource: (id: string, source: { data: MockGeoSource['data'] }) => {
      const stored: MockGeoSource = {
        data: source.data,
        setData(next) {
          this.data = next;
        },
      };
      sources.set(id, stored);
    },
    getLayer: (id: string) => layers.get(id),
    addLayer: (layer: { id: string; paint?: Record<string, unknown> }) => {
      layers.set(layer.id, layer);
    },
    setPaintProperty: vi.fn(),
    on: vi.fn(),
    remove: vi.fn(),
  } as unknown as MapLibreMap;
  return { map, sources, layers };
}

const span12: SpanSummary = {
  id: 's-1-2',
  spanCode: 'SP-1-2',
  transmissionLineId: 'line-1',
  transmissionLineCode: 'LN-1',
  regionId: 'r1',
  sequenceOrder: 1,
  lengthMeters: 300,
  createdAt: null,
  fromTowerId: 't1',
  fromTowerCode: 'C1',
  toTowerId: 't2',
  toTowerCode: 'C2',
  isActive: true,
  geometry: { type: 'LineString', coordinates: [[106.7, 10.8], [106.705, 10.805], [106.71, 10.81]] },
};

const span23: SpanSummary = {
  id: 's-2-3',
  spanCode: 'SP-2-3',
  transmissionLineId: 'line-1',
  transmissionLineCode: 'LN-1',
  regionId: 'r1',
  sequenceOrder: 2,
  lengthMeters: 300,
  createdAt: null,
  fromTowerId: 't2',
  fromTowerCode: 'C2',
  toTowerId: 't3',
  toTowerCode: 'C3',
  isActive: true,
  geometry: { type: 'LineString', coordinates: [[106.71, 10.81], [106.72, 10.82]] },
};

const span34Outside: SpanSummary = {
  id: 's-3-4',
  spanCode: 'SP-3-4',
  transmissionLineId: 'line-1',
  transmissionLineCode: 'LN-1',
  regionId: 'r1',
  sequenceOrder: 3,
  lengthMeters: 300,
  createdAt: null,
  fromTowerId: 't3',
  fromTowerCode: 'C3',
  toTowerId: 't4',
  toTowerCode: 'C4',
  isActive: true,
  geometry: { type: 'LineString', coordinates: [[106.72, 10.82], [106.73, 10.83]] },
};

const spanInactive: SpanSummary = {
  id: 's-inactive',
  spanCode: 'SP-OLD',
  transmissionLineId: 'line-1',
  transmissionLineCode: 'LN-1',
  regionId: 'r1',
  sequenceOrder: 1,
  lengthMeters: 300,
  createdAt: null,
  fromTowerId: 't1',
  fromTowerCode: 'C1',
  toTowerId: 't2',
  toTowerCode: 'C2',
  isActive: false,
  geometry: { type: 'LineString', coordinates: [[106.7, 10.8], [106.71, 10.81]] },
};

const makeMission = (targetCount = 3): Mission => ({
  id: 'm-243',
  missionCode: 'MS-243',
  title: 'Bay kiểm tra tuyến 110kV',
  assignedToUserId: 'u1',
  assignedToUsername: 'Phi công A',
  droneCode: 'UAV-01',
  status: 'Confirmed',
  description: '',
  managerId: 'mgr1',
  managerUsername: 'Quản lý A',
  createdAt: '2026-12-13T00:00:00Z',
  updatedAt: null,
  spans: [],
  targets: [
    { id: 'mt1', towerId: 't1', towerCode: 'C1', sequence: 1, inspectionStatus: 'Pending', latitude: 10.8, longitude: 106.7 },
    { id: 'mt2', towerId: 't2', towerCode: 'C2', sequence: 2, inspectionStatus: 'Pending', latitude: 10.81, longitude: 106.71 },
    { id: 'mt3', towerId: 't3', towerCode: 'C3', sequence: 3, inspectionStatus: 'Pending', latitude: 10.82, longitude: 106.72 },
  ].slice(0, targetCount),
  team: [],
});

describe('FE-REQ-243 — Draw mission map transmission line spans from tower line', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-001 (LinesApi): looks up transmissionLineId from GET /towers/{towerId} then loads active spans for that line', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const linesApi = TestBed.inject(LinesApi);
    const http = TestBed.inject(HttpTestingController);
    let result: readonly SpanSummary[] | undefined;

    linesApi.getSpansForTowerLine('t1').subscribe((rows) => (result = rows));
    http.expectOne(`${environment.apiBaseUrl}/towers/t1`).flush({
      success: true,
      data: { id: 't1', towerCode: 'C1', transmissionLineId: 'line-1' },
    });
    const spanReq = http.expectOne((req) =>
      req.url === `${environment.apiBaseUrl}/spans` && req.params.get('transmissionLineId') === 'line-1',
    );
    expect(spanReq.request.params.get('includeInactive')).toBeNull();
    spanReq.flush({
      success: true,
      data: {
        items: [
          {
            id: 's-1-2',
            spanCode: 'SP-1-2',
            transmissionLineId: 'line-1',
            fromTowerId: 't1',
            toTowerId: 't2',
            isActive: true,
            geometry: { type: 'LineString', coordinates: [[106.7, 10.8], [106.705, 10.805], [106.71, 10.81]] },
          },
        ],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      },
    });

    expect(result).toHaveLength(1);
    expect(result![0].geometry?.coordinates).toEqual([[106.7, 10.8], [106.705, 10.805], [106.71, 10.81]]);
    http.verify();
  });

  it('FR-001 + FR-002: loads line spans once when mission.spans is empty, filters selectedSpans, and renders real LineString layers', () => {
    const getSpansForTowerLine = vi.fn(() => of([span12, span23, span34Outside, spanInactive]));
    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        { provide: LinesApi, useValue: { getSpansForTowerLine, getMissionSpanContext: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: 'm-243' }), queryParamMap: convertToParamMap({ tab: 'overview' }) },
            queryParamMap: new BehaviorSubject(convertToParamMap({ tab: 'overview' })),
          },
        },
        {
          provide: Auth,
          useValue: {
            user: signal({ id: 'mgr1', email: 'm@evn.vn', fullName: 'Quản lý A', role: 'Manager', mustChangePassword: false }),
            session: signal(null),
          },
        },
        { provide: UsersApi, useValue: { getAll: () => of([]), getAssignable: () => of([]), getGeographicScopes: () => of({ userId: 'mgr1', regions: [] }) } },
        {
          provide: NotificationsRealtime,
          useValue: {
            status$: new Subject(),
            aiAnalysisStatus$: new Subject(),
            missionEvents$: new Subject(),
            notifications$: new Subject(),
            resync$: new Subject(),
            maintenanceEvents$: new Subject(),
            connect: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
          },
        },
        {
          provide: MissionsApi,
          useValue: {
            get: () => of(makeMission(3)),
            getAssignmentsOverview: () => of({ missionId: 'm-243', totalRequiredCount: 0, confirmedCount: 0, allConfirmed: true, assignments: [] }),
            getMissionDetections: () => of([]),
            getMissionMediaReviewStatuses: () => of({ statuses: new Map(), hasIncompleteRows: false, files: [] }),
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();

    const mock = createMockMap();
    const internal = fixture.componentInstance as unknown as { map: MapLibreMap | null; drawMissionSpans(): void };
    internal.map = mock.map;
    internal.drawMissionSpans();
    internal.drawMissionSpans();

    expect(getSpansForTowerLine).toHaveBeenCalledTimes(1);
    expect(getSpansForTowerLine).toHaveBeenCalledWith('t1');

    const contextFeatures = mock.sources.get('flight-span-context')?.data.features ?? [];
    const selectedFeatures = mock.sources.get('flight-span-selection')?.data.features ?? [];
    expect(contextFeatures).toHaveLength(3);
    expect(selectedFeatures).toHaveLength(2);
    expect(selectedFeatures[0].geometry.coordinates).toEqual([[106.7, 10.8], [106.705, 10.805], [106.71, 10.81]]);
    expect(mock.layers.get('flight-span-context')?.paint?.['line-color']).toBe('#94a3b8');
    expect(mock.layers.get('flight-span-selection')?.paint?.['line-color']).toBe('#164397');
  });

  it('FR-003 + HC-02 + HC-03: skips API when < 2 targets and surfaces ToastService.error on failure without fake chord', () => {
    const getSpansForTowerLine = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })));
    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        { provide: LinesApi, useValue: { getSpansForTowerLine, getMissionSpanContext: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: 'm-243' }), queryParamMap: convertToParamMap({ tab: 'overview' }) },
            queryParamMap: new BehaviorSubject(convertToParamMap({ tab: 'overview' })),
          },
        },
        {
          provide: Auth,
          useValue: {
            user: signal({ id: 'mgr1', email: 'm@evn.vn', fullName: 'Quản lý A', role: 'Manager', mustChangePassword: false }),
            session: signal(null),
          },
        },
        { provide: UsersApi, useValue: { getAll: () => of([]), getAssignable: () => of([]), getGeographicScopes: () => of({ userId: 'mgr1', regions: [] }) } },
        {
          provide: NotificationsRealtime,
          useValue: {
            status$: new Subject(),
            aiAnalysisStatus$: new Subject(),
            missionEvents$: new Subject(),
            notifications$: new Subject(),
            resync$: new Subject(),
            maintenanceEvents$: new Subject(),
            connect: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
          },
        },
        {
          provide: MissionsApi,
          useValue: {
            get: () => of(makeMission(1)),
            getAssignmentsOverview: () => of({ missionId: 'm-243', totalRequiredCount: 0, confirmedCount: 0, allConfirmed: true, assignments: [] }),
            getMissionDetections: () => of([]),
            getMissionMediaReviewStatuses: () => of({ statuses: new Map(), hasIncompleteRows: false, files: [] }),
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
          },
        },
      ],
    });
    const toastErrorSpy = vi.spyOn(TestBed.inject(ToastService), 'error');
    const fixture = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();

    const mock = createMockMap();
    const internal = fixture.componentInstance as unknown as {
      map: MapLibreMap | null;
      mission: { set(value: Mission): void };
      drawMissionSpans(): void;
    };
    internal.map = mock.map;
    internal.drawMissionSpans();
    expect(getSpansForTowerLine).not.toHaveBeenCalled();

    internal.mission.set(makeMission(2));
    internal.drawMissionSpans();
    expect(getSpansForTowerLine).toHaveBeenCalledOnce();
    expect(toastErrorSpy).toHaveBeenCalled();
    expect(mock.sources.get('flight-span-selection')?.data.features ?? []).toHaveLength(0);
  });
});
