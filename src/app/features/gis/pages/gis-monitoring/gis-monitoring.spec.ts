import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import type { FeatureCollection, Point } from 'geojson';
import { of, Subject, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { GIS_ZOOM_BANDS, zoomBandFor } from '../../../../shared/gis/gis-style';
import { GisAnomalyFeature, GisApi, GisDataSnapshot } from '../../data-access/gis-api';
import { GisMonitoring } from './gis-monitoring';

/**
 * Case chung của trang /gis (tải dữ liệu, lỗi, lọc vùng, lỗi mở/đóng).
 * FE-REQ-207-gis-anchor bản chốt: đã bỏ case của tính năng bị gỡ (vẽ vùng / tạo nhiệm vụ, drawer,
 * panel "Cột điện", nút Chú giải / Căn giữa, bật-tắt lớp dây) — hành vi mới ở gis-monitoring-207.spec.ts.
 */

interface GisHarness {
  loadGisData(): void;
  loading(): boolean;
  error(): string;
  towers(): readonly unknown[];
  changeRegion(regionId: string): void;
  changeWard(wardId: string): void;
  selectedLineId(): string;
  onMapFeatureClick(kind: 'ward' | 'line' | 'span' | 'tower', id: string): void;
  goBackPanel(): void;
  closePanel(): void;
  fitLine(lineId: string): void;
  openAnomalyCount(): number;
  towerFeatures(): FeatureCollection<Point>;
  lineLabelFeatures(): FeatureCollection<Point>;
}

describe('GisMonitoring', () => {
  let fixture: ComponentFixture<GisMonitoring>;
  let api: {
    spatialQuery: ReturnType<typeof vi.fn>;
    getAllGisData: ReturnType<typeof vi.fn>;
    getRegions: ReturnType<typeof vi.fn>;
    getDefectCategories: GisApi['getDefectCategories'];
  };
  let authMock: { user: WritableSignal<{ id: string; email: string; role: string } | null> };

  beforeEach(() => {
    api = {
      spatialQuery: vi.fn().mockReturnValue(of([])),
      getAllGisData: vi.fn(),
      getRegions: vi.fn().mockReturnValue(of([])),
      getDefectCategories: () => of([{ categoryName: 'Bát cách điện vỡ', isEmergencyClass: true }]),
    };
    authMock = {
      user: signal<{ id: string; email: string; role: string } | null>({
        id: 'u1',
        email: 'manager@example.test',
        role: 'Manager',
      }),
    };

    TestBed.configureTestingModule({
      imports: [GisMonitoring],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParams: {}, params: {} } } },
        { provide: GisApi, useValue: api },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: Auth, useValue: authMock },
      ],
    });
    fixture = TestBed.createComponent(GisMonitoring);
  });

  it('keeps GIS empty while loading and distinguishes successful empty data', () => {
    const pending = new Subject<GisDataSnapshot>();
    api.getAllGisData.mockReturnValue(pending);
    const component = fixture.componentInstance as unknown as GisHarness;
    component.loadGisData();
    expect(component.loading()).toBe(true);
    expect(component.towers()).toEqual([]);
    pending.next({ towers: [], lines: [], spans: [], anomalies: [], alerts: [] });
    pending.complete();
    expect(component.loading()).toBe(false);
    expect(component.error()).toBe('');
    expect(component.towers()).toEqual([]);
  });

  it.each([403, 500])('shows a distinct GIS failure for status %s without markers', (status) => {
    api.getAllGisData.mockReturnValue(throwError(() => ({ status })));
    const component = fixture.componentInstance as unknown as GisHarness;
    component.loadGisData();
    expect(component.loading()).toBe(false);
    expect(component.towers()).toEqual([]);
    expect(component.error()).toContain(status === 403 ? '403' : 'Không thể tải');
  });

  it('reloads GIS data for the selected region', () => {
    api.getAllGisData.mockReturnValue(
      of({ towers: [], lines: [], spans: [], anomalies: [], alerts: [] }),
    );
    const component = fixture.componentInstance as unknown as GisHarness;
    component.changeRegion('r1');
    expect(api.getAllGisData).toHaveBeenLastCalledWith({ administrativeAreaId: 'r1' });
  });

  describe('anomaly filtering and false alarm handling', () => {
    const sampleOpenAnomaly: GisAnomalyFeature = {
      id: 'anom-1',
      anomalyId: 'anom-1',
      towerId: 'tow-1',
      towerCode: 'HCM-TB-T01',
      category: 'Bát cách điện vỡ',
      severity: 4,
      latitude: 10.77,
      longitude: 106.7,
      status: 'Pending',
    };

    const sampleResolvedAnomaly: GisAnomalyFeature = {
      id: 'anom-2',
      anomalyId: 'anom-2',
      towerId: 'tow-1',
      towerCode: 'HCM-TB-T01',
      category: 'Tổ chim',
      severity: 3,
      latitude: 10.78,
      longitude: 106.71,
      status: 'Resolved',
    };

    const sampleRejectedAnomaly: GisAnomalyFeature = {
      id: 'anom-3',
      anomalyId: 'anom-3',
      towerId: 'tow-2',
      towerCode: 'HCM-TB-T02',
      category: 'Rỉ sét',
      severity: 2,
      latitude: 10.79,
      longitude: 106.72,
      status: 'Rejected',
    };

    it('filters out resolved and rejected anomalies by default', () => {
      api.getAllGisData.mockReturnValue(
        of({
          lines: [],
          spans: [],
          towers: [],
          anomalies: [sampleOpenAnomaly, sampleResolvedAnomaly, sampleRejectedAnomaly],
          alerts: [],
        }),
      );
      const component = fixture.componentInstance as unknown as GisHarness;
      component.loadGisData();

      expect(component.openAnomalyCount()).toBe(1);
    });

    it('counts only open anomalies for towers', () => {
      api.getAllGisData.mockReturnValue(
        of({
          lines: [],
          spans: [],
          towers: [
            {
              id: 'tow-1',
              regionId: 'r1',
              towerCode: 'HCM-TB-T01',
              latitude: 10.77,
              longitude: 106.7,
            },
            {
              id: 'tow-2',
              regionId: 'r1',
              towerCode: 'HCM-TB-T02',
              latitude: 10.79,
              longitude: 106.72,
            },
          ],
          anomalies: [sampleOpenAnomaly, sampleResolvedAnomaly, sampleRejectedAnomaly],
          alerts: [],
        }),
      );
      const component = fixture.componentInstance as unknown as GisHarness;
      component.loadGisData();

      fixture.detectChanges();
      const grade = (id: string) =>
        component.towerFeatures().features.find((item) => item.properties?.['id'] === id)
          ?.properties?.['grade'];
      // tow-1: 1 lỗi mở (danh mục nghiêm trọng) + 1 lỗi đã xử lý → chỉ tính lỗi mở.
      expect(grade('tow-1')).toBe('emergency');
      // tow-2: chỉ có lỗi Rejected (báo nhầm) → bình thường.
      expect(grade('tow-2')).toBe('none');
    });
  });

  it('filters towers by Phường filter bar (FR-037) and reloads GIS data', () => {
    api.getRegions.mockReturnValue(
      of([
        { id: 'reg-1', name: 'Thủ Đức' },
        { id: 'reg-2', name: 'Quận 1' },
      ]),
    );
    api.getAllGisData.mockReturnValue(
      of({
        lines: [],
        spans: [],
        towers: [
          { id: 't1', regionId: 'reg-1', towerCode: 'TD-01', latitude: 10.8, longitude: 106.7 },
          { id: 't2', regionId: 'reg-2', towerCode: 'Q1-01', latitude: 10.77, longitude: 106.7 },
        ],
        anomalies: [],
        alerts: [],
      }),
    );
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as GisHarness;
    const codes = () =>
      component.towerFeatures().features.map((item) => String(item.properties?.['code']));
    expect(codes()).toEqual(['TD-01', 'Q1-01']);

    const root = fixture.nativeElement as HTMLElement;
    const regionSelect = root.querySelector<HTMLSelectElement>('#gis-filter-ward');
    expect(regionSelect).not.toBeNull();
    regionSelect!.value = 'reg-1';
    regionSelect!.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(api.getAllGisData).toHaveBeenLastCalledWith({ administrativeAreaId: 'reg-1' });
    expect(codes()).toEqual(['TD-01']);
  });

  describe('region zoom cap (Tầng: Tuyến)', () => {
    const setupRegionMap = () => {
      const fitBounds = vi.fn();
      const mapMock = {
        fitBounds,
        easeTo: vi.fn(),
        flyTo: vi.fn(),
        jumpTo: vi.fn(),
        resize: vi.fn(),
        remove: vi.fn(),
        isMoving: () => false,
        isStyleLoaded: () => false,
        getSource: vi.fn(),
        getCenter: () => ({ lng: 106.71, lat: 10.78 }),
        getZoom: () => 11,
      };
      api.getRegions.mockReturnValue(of([{ id: 'r1', name: 'Khu vực 1' }]));
      api.getAllGisData.mockReturnValue(
        of({
          lines: [{ id: 'l1', regionId: 'r1', lineCode: 'LN-171', name: 'Tuyến 171', voltageKv: 110 }],
          spans: [],
          towers: [
            {
              id: 't1',
              regionId: 'r1',
              transmissionLineId: 'l1',
              towerCode: 'T01',
              latitude: 10.77,
              longitude: 106.7,
            },
            {
              id: 't2',
              regionId: 'r1',
              transmissionLineId: 'l1',
              towerCode: 'T02',
              latitude: 10.772,
              longitude: 106.702,
            },
          ],
          anomalies: [],
          alerts: [],
        }),
      );
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as GisHarness & {
        map: { remove?: () => void } | null;
      };
      component.map?.remove?.();
      component.map = mapMock;
      fitBounds.mockClear();
      return { component, fitBounds };
    };

    it('caps zoom at line tier (13.5) when clicking a ward on map', () => {
      const { component, fitBounds } = setupRegionMap();
      const expectedMaxZoom = GIS_ZOOM_BANDS.lineMax - 0.5;
      component.onMapFeatureClick('ward', 'r1');

      expect(zoomBandFor(expectedMaxZoom)).toBe('line');
      expect(fitBounds).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ maxZoom: expectedMaxZoom }),
      );
    });

    it('caps zoom at line tier (13.5) when selecting a ward from dropdown', () => {
      const { component, fitBounds } = setupRegionMap();
      const expectedMaxZoom = GIS_ZOOM_BANDS.lineMax - 0.5;
      component.changeWard('r1');

      expect(fitBounds).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ maxZoom: expectedMaxZoom }),
      );
    });

    it('keeps full FIT_MAX_ZOOM (15) when fitting a specific line', () => {
      const { component, fitBounds } = setupRegionMap();
      component.fitLine('l1');

      expect(fitBounds).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ maxZoom: 15 }),
      );
    });
  });

  describe('line isolation & zoom hierarchy', () => {
    const setupMultiLineMap = () => {
      const fitBounds = vi.fn();
      const mapMock = {
        fitBounds,
        easeTo: vi.fn(),
        flyTo: vi.fn(),
        jumpTo: vi.fn(),
        resize: vi.fn(),
        remove: vi.fn(),
        isMoving: () => false,
        isStyleLoaded: () => false,
        getSource: vi.fn(),
        getCenter: () => ({ lng: 106.71, lat: 10.78 }),
        getZoom: () => 13.5,
      };
      api.getRegions.mockReturnValue(of([{ id: 'r1', name: 'Khu vực 1' }]));
      api.getAllGisData.mockReturnValue(
        of({
          lines: [
            { id: 'l1', regionId: 'r1', lineCode: 'LN-171', name: 'Tuyến 171', voltageKv: 110 },
            { id: 'l2', regionId: 'r1', lineCode: 'LN-172', name: 'Tuyến 172', voltageKv: 110 },
          ],
          spans: [
            {
              id: 's1',
              transmissionLineId: 'l1',
              spanCode: 'S1',
              sequenceOrder: 1,
              lengthMeters: 200,
              fromTowerId: 't1',
              toTowerId: 't2',
              coordinates: [
                [106.7, 10.77],
                [106.702, 10.772],
              ],
            },
            {
              id: 's2',
              transmissionLineId: 'l2',
              spanCode: 'S2',
              sequenceOrder: 1,
              lengthMeters: 250,
              fromTowerId: 't3',
              toTowerId: 't4',
              coordinates: [
                [106.705, 10.775],
                [106.708, 10.778],
              ],
            },
          ],
          towers: [
            {
              id: 't1',
              regionId: 'r1',
              transmissionLineId: 'l1',
              towerCode: 'T01',
              latitude: 10.77,
              longitude: 106.7,
            },
            {
              id: 't2',
              regionId: 'r1',
              transmissionLineId: 'l1',
              towerCode: 'T02',
              latitude: 10.772,
              longitude: 106.702,
            },
            {
              id: 't3',
              regionId: 'r1',
              transmissionLineId: 'l2',
              towerCode: 'T03',
              latitude: 10.775,
              longitude: 106.705,
            },
            {
              id: 't4',
              regionId: 'r1',
              transmissionLineId: 'l2',
              towerCode: 'T04',
              latitude: 10.778,
              longitude: 106.708,
            },
          ],
          anomalies: [],
          alerts: [],
        }),
      );
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as GisHarness & {
        map: { remove?: () => void } | null;
      };
      component.map?.remove?.();
      component.map = mapMock;
      fitBounds.mockClear();
      return { component, fitBounds };
    };

    const featureIds = (collection: FeatureCollection<Point>) =>
      collection.features.map((item) => String(item.properties?.['id']));

    it('isolates selected line, hides other lines, and zooms to line when clicking a line badge', () => {
      const { component, fitBounds } = setupMultiLineMap();
      component.onMapFeatureClick('ward', 'r1');
      fitBounds.mockClear();

      component.onMapFeatureClick('line', 'l1');

      expect(component.selectedLineId()).toBe('l1');
      expect(featureIds(component.towerFeatures())).toEqual(['t1', 't2']);
      expect(featureIds(component.lineLabelFeatures())).toEqual(['l1']);
      expect(fitBounds).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ maxZoom: 15 }),
      );
    });

    it('isolates the parent line and zooms when clicking a span', () => {
      const { component, fitBounds } = setupMultiLineMap();
      component.onMapFeatureClick('span', 's1');

      expect(component.selectedLineId()).toBe('l1');
      expect(featureIds(component.towerFeatures())).toEqual(['t1', 't2']);
      expect(featureIds(component.lineLabelFeatures())).toEqual(['l1']);
      expect(fitBounds).toHaveBeenCalled();
    });

    it('restores all region lines and zooms back to line tier (13.5) on goBackPanel', () => {
      const { component, fitBounds } = setupMultiLineMap();
      const expectedRegionZoom = GIS_ZOOM_BANDS.lineMax - 0.5;
      component.onMapFeatureClick('ward', 'r1');
      component.onMapFeatureClick('line', 'l1');
      expect(component.selectedLineId()).toBe('l1');
      fitBounds.mockClear();

      component.goBackPanel();

      expect(component.selectedLineId()).toBe('');
      expect(featureIds(component.towerFeatures())).toEqual(['t1', 't2', 't3', 't4']);
      expect(featureIds(component.lineLabelFeatures())).toEqual(['l1', 'l2']);
      expect(fitBounds).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ maxZoom: expectedRegionZoom }),
      );
    });

    it('clears isolated line when closing the panel', () => {
      const { component } = setupMultiLineMap();
      component.onMapFeatureClick('line', 'l1');
      expect(component.selectedLineId()).toBe('l1');

      component.closePanel();

      expect(component.selectedLineId()).toBe('');
      expect(featureIds(component.lineLabelFeatures())).toEqual(['l1', 'l2']);
    });
  });
});
