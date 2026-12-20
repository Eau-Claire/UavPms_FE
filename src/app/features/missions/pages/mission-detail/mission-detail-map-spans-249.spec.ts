import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Map as MapLibreMap } from 'maplibre-gl';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { SpanSummary } from '../../../../models/lines.models';
import { Mission } from '../../../../models/missions.models';
import { GIS_LINE_COLOR } from '../../../../shared/gis/gis-style';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionDetail } from './mission-detail';

interface MockGeoFeature {
  readonly properties?: Record<string, unknown>;
  readonly geometry: { readonly coordinates: number[][] };
}

interface MockGeoSource {
  data: { features: MockGeoFeature[] };
  setData(next: { features: MockGeoFeature[] }): void;
}

interface MockLayer {
  readonly id: string;
  readonly paint?: Record<string, unknown>;
}

function createInteractiveMockMap() {
  const sources = new Map<string, MockGeoSource>();
  const layers = new Map<string, MockLayer>();
  const clickHandlers = new Map<string, (e: unknown) => void>();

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
    addLayer: (layer: MockLayer) => {
      layers.set(layer.id, layer);
    },
    setPaintProperty: vi.fn(),
    getCanvas: () => ({ style: { cursor: '' } }),
    easeTo: vi.fn(),
    on: (event: string, layerIdOrCb: string | (() => void), cb?: (e: unknown) => void) => {
      if (event === 'click' && typeof layerIdOrCb === 'string' && cb) {
        clickHandlers.set(layerIdOrCb, cb);
      }
    },
    remove: vi.fn(),
  } as unknown as MapLibreMap;

  return { map, sources, layers, clickHandlers };
}

const span12: SpanSummary = {
  id: 's-1-2',
  spanCode: 'SP-1-2',
  transmissionLineId: 'line-1',
  transmissionLineCode: 'LN-1',
  regionId: 'r1',
  sequenceOrder: 1,
  lengthMeters: 315,
  createdAt: null,
  fromTowerId: 't1',
  fromTowerCode: 'C1',
  toTowerId: 't2',
  toTowerCode: 'C2',
  isActive: true,
  geometry: { type: 'LineString', coordinates: [[106.7, 10.8], [106.71, 10.81]] },
};

const span23: SpanSummary = {
  id: 's-2-3',
  spanCode: 'SP-2-3',
  transmissionLineId: 'line-1',
  transmissionLineCode: 'LN-1',
  regionId: 'r1',
  sequenceOrder: 2,
  lengthMeters: 280,
  createdAt: null,
  fromTowerId: 't2',
  fromTowerCode: 'C2',
  toTowerId: 't3',
  toTowerCode: 'C3',
  isActive: true,
  geometry: { type: 'LineString', coordinates: [[106.71, 10.81], [106.72, 10.82]] },
};

function makeMission(): Mission {
  return {
    id: 'm-249-map',
    missionCode: 'MS-249-MAP',
    title: 'Bản đồ khoảng cột',
    assignedToUserId: 'u1',
    assignedToUsername: 'insp1',
    droneCode: 'UAV-1',
    status: 'InProgress',
    description: '',
    managerId: 'mgr1',
    createdByFullName: 'Quản lý A',
    managerUsername: 'm@evn.vn',
    createdAt: '2026-12-14T00:00:00Z',
    updatedAt: null,
    targets: [
      { id: 'tar-1', towerId: 't1', towerCode: 'C1', sequence: 1, inspectionStatus: '', latitude: 10.8, longitude: 106.7 },
      { id: 'tar-2', towerId: 't2', towerCode: 'C2', sequence: 2, inspectionStatus: '', latitude: 10.81, longitude: 106.71 },
      { id: 'tar-3', towerId: 't3', towerCode: 'C3', sequence: 3, inspectionStatus: '', latitude: 10.82, longitude: 106.72 },
    ],
    team: [],
  };
}

describe('FE-REQ-249 FR-007 (Q-249-2=PA1): Mission Overview map renders & selects spans matching GIS', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function setup() {
    const realtime = {
      status$: new Subject(),
      aiAnalysisStatus$: new Subject(),
      missionEvents$: new Subject(),
      notifications$: new Subject(),
      resync$: new Subject(),
      maintenanceEvents$: new Subject(),
      connect: vi.fn(),
      joinMission: vi.fn(),
      leaveMission: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: LinesApi,
          useValue: {
            getSpansForTowerLine: vi.fn(() => of([span12, span23])),
            getMissionSpanContext: vi.fn(() => of([])),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: 'm-249-map' }), queryParamMap: convertToParamMap({ tab: 'overview' }) },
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
        { provide: NotificationsRealtime, useValue: realtime },
        {
          provide: MissionsApi,
          useValue: {
            get: () => of(makeMission()),
            getAssignmentsOverview: () => of({ missionId: 'm-249-map', totalRequiredCount: 0, confirmedCount: 0, allConfirmed: true, assignments: [] }),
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
    const mock = createInteractiveMockMap();
    const internal = fixture.componentInstance as unknown as {
      map: MapLibreMap | null;
      drawMissionSpans(): void;
      selectTarget(towerId: string): void;
    };
    internal.map = mock.map;
    internal.drawMissionSpans();
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement, mock, internal };
  }

  it('FR-007 (Q-249-2=PA1 & BUG-7): draws GIS #7c3aed spans + 12px hit layer, renders Khoảng cột group inside right panel, and lets user select span into Tài sản đang chọn', () => {
    const { fixture, host, mock, internal } = setup();

    // 1. flight-span-selection uses GIS_LINE_COLOR (#7c3aed) and hit layer 12px
    expect(mock.layers.get('flight-span-selection')?.paint?.['line-color']).toBe(GIS_LINE_COLOR);
    expect(mock.layers.get('flight-span-selection-hit')?.paint?.['line-width']).toBe(12);
    expect(mock.layers.get('flight-span-selection-hit')?.paint?.['line-opacity']).toBe(0);

    const selectedFeatures = mock.sources.get('flight-span-selection')?.data.features ?? [];
    expect(selectedFeatures).toHaveLength(2);
    expect(selectedFeatures[0].properties?.['spanId']).toBe('s-1-2');
    expect(selectedFeatures[0].properties?.['spanCode']).toBe('SP-1-2');

    // No flight-sequence connector source (Q-249-2 = PA1)
    expect(mock.sources.has('flight-sequence-connector')).toBe(false);

    // 2. Right-side camera panel contains "Khoảng cột (2)" section (FE-REQ-250: fromTower → toTower + Chi tiết link)
    const spansPanel = host.querySelector('.mission-camera-panel [aria-labelledby="mission-spans-title"]');
    expect(spansPanel).not.toBeNull();
    // Bu 2026-12-20: danh sách khoảng cột không đánh số, không ghi tổng.
    expect(spansPanel?.querySelector('#mission-spans-title')?.textContent?.trim()).toBe('Khoảng cột');
    expect(spansPanel?.querySelector('.waypoint-index')).toBeNull();
    expect(spansPanel?.textContent).toContain('C1 → C2');
    expect(spansPanel?.textContent).toContain('C2 → C3');
    expect(spansPanel?.querySelector('a')).toBeNull();

    // 3. Clicking a span on map or in list switches "Tài sản đang chọn" to span + /spans/:id link
    const mapClickHandler = mock.clickHandlers.get('flight-span-selection-hit');
    expect(mapClickHandler).toBeDefined();
    mapClickHandler?.({ features: [{ properties: { spanId: 's-1-2' } }] });
    fixture.detectChanges();

    // Bu 2026-12-20: bỏ khung "Tài sản đang chọn"; khoảng cột được chọn đánh dấu ngay trong danh sách.
    expect(host.querySelector('[aria-label="Tài sản mục tiêu kiểm tra"]')).toBeNull();
    const selectedRows = () => Array.from(spansPanel?.querySelectorAll('.mission-span-row.selected') ?? []);
    expect(selectedRows()).toHaveLength(1);
    expect(selectedRows()[0].textContent).toContain('C1 → C2');

    // 4. Selecting a tower clears the span selection in the list
    internal.selectTarget('t2');
    fixture.detectChanges();
    expect(selectedRows()).toHaveLength(0);
  });
});
