import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import type { FeatureCollection, Point } from 'geojson';
import { of, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { lineColorFor } from '../../../../shared/gis/gis-style';
import { GisApi, GisDataSnapshot } from '../../data-access/gis-api';
import { GisMonitoring } from './gis-monitoring';
import { buildTowerPopupContent } from './gis-tower-popup';

/** FE-REQ-206-gis-ux Phần A — trang /gis. Dữ liệu synthetic, tọa độ giả. */

interface UxHarness {
  outsideCoverageCount(): number;
  regionOptions(): readonly { id: string; name: string }[];
  lineOptions(): readonly { id: string; lineCode: string }[];
  selectLine(lineId: string): void;
  selectedLineId(): string;
  changeRegion(regionId: string): void;
  regionFilter(): string;
  visibleTowers(): readonly { id: string }[];
  fitCoordinates(): readonly (readonly [number, number])[];
  showFullExtent(): void;
  regionsError(): string;
  towerFeatures(): FeatureCollection<Point>;
  defectFeatures(): FeatureCollection<Point>;
}

const REGIONS = [
  { id: 'r-td', name: 'Thủ Đức' },
  { id: 'r-q1', name: 'Quận 1' },
  { id: 'r-bc', name: 'Bình Chánh' },
];

function snapshot(overrides: Partial<GisDataSnapshot> = {}): GisDataSnapshot {
  return {
    towers: [
      {
        id: 't1',
        towerCode: 'VT01',
        regionId: 'r-td',
        latitude: 10.8,
        longitude: 106.7,
        transmissionLineId: 'l171',
      },
      {
        id: 't2',
        towerCode: 'VT02',
        regionId: 'r-td',
        latitude: 10.81,
        longitude: 106.71,
        transmissionLineId: 'l171',
      },
      {
        id: 't3',
        towerCode: 'VT01',
        regionId: 'r-q1',
        latitude: 10.77,
        longitude: 106.69,
        transmissionLineId: 'l182',
      },
      { id: 't4', towerCode: 'VT09', regionId: 'r-q1', latitude: 10.76, longitude: 106.68 },
    ],
    lines: [
      { id: 'l182', regionId: 'r-q1', lineCode: 'LN-110-HCM-182', name: 'Tuyến 182' },
      { id: 'l171', regionId: 'r-td', lineCode: 'LN-110-HCM-171', name: 'Tuyến 171' },
    ],
    spans: [],
    anomalies: [],
    alerts: [],
    ...overrides,
  };
}

describe('GisMonitoring FE-REQ-206-gis-ux', () => {
  let fixture: ComponentFixture<GisMonitoring>;
  let api: {
    spatialQuery: ReturnType<typeof vi.fn>;
    getAllGisData: ReturnType<typeof vi.fn>;
    getRegions: ReturnType<typeof vi.fn>;
  };

  function setup(data: GisDataSnapshot = snapshot()) {
    api.getAllGisData.mockReturnValue(of(data));
    fixture.detectChanges();
    return {
      component: fixture.componentInstance as unknown as UxHarness,
      root: fixture.nativeElement as HTMLElement,
    };
  }

  beforeEach(() => {
    api = {
      spatialQuery: vi.fn().mockReturnValue(of([])),
      getAllGisData: vi.fn(),
      getRegions: vi.fn().mockReturnValue(of(REGIONS)),
    };
    TestBed.configureTestingModule({
      imports: [GisMonitoring],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParams: {}, params: {} } } },
        { provide: GisApi, useValue: api },
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: Auth,
          useValue: { user: signal({ id: 'u1', email: 'manager@example.test', role: 'Manager' }) },
        },
      ],
    });
    fixture = TestBed.createComponent(GisMonitoring);
  });

  describe('FR-002 badge điểm ngoài vùng bản đồ nội bộ', () => {
    it('hiện "2 điểm ngoài vùng bản đồ nội bộ" khi có 2 cột ngoài vùng phủ, vẫn giữ các cột đó', () => {
      const data = snapshot();
      const { component, root } = setup({
        ...data,
        towers: [
          ...data.towers,
          { id: 'x1', towerCode: 'HN01', regionId: 'r-q1', latitude: 21.0, longitude: 105.8 },
          { id: 'x2', towerCode: 'HN02', regionId: 'r-q1', latitude: 21.1, longitude: 105.9 },
        ],
      });
      fixture.detectChanges();
      expect(component.outsideCoverageCount()).toBe(2);
      expect(root.querySelector('.gis-coverage-badge')?.textContent?.trim()).toBe(
        '2 điểm ngoài vùng bản đồ nội bộ',
      );
      expect(component.towerFeatures().features.map((f) => f.properties?.['id'])).toContain('x1');
    });

    it('không hiện badge khi mọi cột nằm trong vùng phủ', () => {
      const { component, root } = setup();
      fixture.detectChanges();
      expect(component.outsideCoverageCount()).toBe(0);
      expect(root.querySelector('.gis-coverage-badge')).toBeNull();
    });
  });

  describe('FR-003 / FR-005 dữ liệu cột cho layer cluster', () => {
    it('mỗi cột là 1 Point [lng, lat] mang id, mã cột và màu tuyến; thiếu tuyến → màu trung tính', () => {
      const { component } = setup();
      const features = component.towerFeatures().features;
      expect(features).toHaveLength(4);
      const t1 = features.find((f) => f.properties?.['id'] === 't1')!;
      expect(t1.geometry.coordinates).toEqual([106.7, 10.8]);
      expect(t1.properties?.['code']).toBe('VT01');
      expect(t1.properties?.['color']).toBe(lineColorFor('l171'));
      const t4 = features.find((f) => f.properties?.['id'] === 't4')!;
      expect(t4.properties?.['color']).toBe(lineColorFor(null));
    });
  });

  describe('FR-007 lỗi/cảnh báo trên cột', () => {
    it('chỉ tính lỗi đang mở, lấy mức cao nhất; cột có cảnh báo mở là Emergency', () => {
      const anomaly = (id: string, towerId: string, severity: number, status: string) => ({
        id,
        anomalyId: id,
        towerId,
        towerCode: '',
        category: 'Nứt sứ',
        severity,
        latitude: 10.8,
        longitude: 106.7,
        status,
      });
      const { component } = setup(
        snapshot({
          anomalies: [
            anomaly('a1', 't1', 3, 'Pending'),
            anomaly('a2', 't1', 4.5, 'Resolved'),
            anomaly('a3', 't2', 3, 'Confirmed'),
            anomaly('a4', 't2', 4.5, 'InReview'),
            anomaly('a5', 't3', 4.5, 'Rejected'),
          ],
          alerts: [
            {
              id: 'al1',
              anomalyId: 'a9',
              towerId: 't4',
              towerCode: 'VT09',
              latitude: 10.76,
              longitude: 106.68,
              status: 'Open',
              priority: 'Critical',
              title: 'Cháy',
              triggeredAt: '2026-12-01T00:00:00Z',
            },
          ],
        }),
      );
      const byTower = new Map(
        component
          .defectFeatures()
          .features.map((f) => [f.properties?.['towerId'], f.properties ?? {}]),
      );
      expect(byTower.get('t1')).toMatchObject({
        defectLevel: 'medium',
        emergency: false,
        openCount: 1,
      });
      expect(byTower.get('t2')).toMatchObject({
        defectLevel: 'high',
        emergency: false,
        openCount: 2,
      });
      expect(byTower.has('t3')).toBe(false);
      expect(byTower.get('t4')).toMatchObject({ defectLevel: 'high', emergency: true });
    });
  });

  describe('FR-008 thanh lọc Khu vực → Tuyến', () => {
    it('Khu vực sắp theo tên, chỉ gồm khu vực có tuyến', () => {
      const { component, root } = setup();
      fixture.detectChanges();
      expect(component.regionOptions().map((r) => r.name)).toEqual(['Quận 1', 'Thủ Đức']);
      const options = Array.from(
        root.querySelectorAll<HTMLOptionElement>('#gis-filter-region option'),
      ).map((o) => o.textContent?.trim());
      expect(options.slice(1)).toEqual(['Quận 1', 'Thủ Đức']);
      expect(root.querySelector('label[for="gis-filter-region"]')).not.toBeNull();
      expect(root.querySelector('label[for="gis-filter-line"]')).not.toBeNull();
    });

    it('chọn khu vực → danh sách tuyến chỉ còn tuyến của khu vực đó', () => {
      const { component } = setup();
      expect(component.lineOptions().map((l) => l.lineCode)).toEqual([
        'LN-110-HCM-171',
        'LN-110-HCM-182',
      ]);
      component.changeRegion('r-td');
      expect(component.lineOptions().map((l) => l.lineCode)).toEqual(['LN-110-HCM-171']);
    });

    it('chọn tuyến → chỉ còn cột của tuyến và khung căn theo các cột đó', () => {
      const { component } = setup();
      component.selectLine('l171');
      expect(component.selectedLineId()).toBe('l171');
      expect(component.visibleTowers().map((t) => t.id)).toEqual(['t1', 't2']);
      expect(component.fitCoordinates()).toEqual([
        [106.7, 10.8],
        [106.71, 10.81],
      ]);
    });

    it('"Toàn bộ" xóa lọc khu vực + tuyến và tải lại toàn bộ phạm vi', () => {
      const { component, root } = setup();
      component.changeRegion('r-td');
      component.selectLine('l171');
      fixture.detectChanges();
      const button = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-filter-bar button'),
      ).find((b) => b.textContent?.trim() === 'Toàn bộ');
      expect(button).toBeDefined();
      button!.click();
      fixture.detectChanges();
      expect(component.regionFilter()).toBe('');
      expect(component.selectedLineId()).toBe('');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({});
      expect(component.fitCoordinates()).toHaveLength(4);
    });

    it('giữ nút "Căn giữa" trên thanh công cụ', () => {
      const { root } = setup();
      expect(root.querySelector('.gis-floating-toolbar')?.textContent).toContain('Căn giữa');
    });
  });

  describe('FR-009 chú giải', () => {
    it('liệt kê mã tuyến đang hiện, 3 mức severity bằng chữ, Emergency và cụm', () => {
      const { root } = setup();
      const legendButton = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-floating-toolbar button'),
      ).find((b) => b.textContent?.trim() === 'Chú giải');
      legendButton!.click();
      fixture.detectChanges();
      const text = root.querySelector('.gis-legend-panel')?.textContent ?? '';
      expect(text).toContain('LN-110-HCM-171');
      expect(text).toContain('LN-110-HCM-182');
      expect(text).toContain('Thấp');
      expect(text).toContain('Trung bình');
      expect(text).toContain('Cao');
      expect(text).toContain('Khẩn cấp');
      expect(text).toContain('Cụm cột');
      expect(text).toContain('Khoảng cột');
    });
  });

  describe('FR-011 lỗi tải khu vực', () => {
    it('GET /regions lỗi 500 → hiện "Không tải được khu vực", không im lặng', () => {
      api.getRegions.mockReturnValue(throwError(() => ({ status: 500 })));
      const { component, root } = setup();
      fixture.detectChanges();
      expect(component.regionsError()).toBe('Không tải được khu vực');
      expect(root.querySelector('.gis-filter-bar')?.textContent).toContain(
        'Không tải được khu vực',
      );
    });
  });
});

describe('FE-REQ-206 FR-004 popup cột', () => {
  it('có mã cột, mã – tên tuyến, loại cột, địa chỉ, số lỗi mở và link Chi tiết; không lộ tọa độ', () => {
    const el = buildTowerPopupContent({
      towerId: 't1',
      towerCode: 'VT01',
      lineCode: 'LN-110-HCM-171',
      lineName: 'Tuyến 171',
      towerType: 'Cột thép',
      address: 'Phường Thủ Đức',
      openDefects: 2,
    });
    const text = el.textContent ?? '';
    expect(text).toContain('VT01');
    expect(text).toContain('LN-110-HCM-171 – Tuyến 171');
    expect(text).toContain('Cột thép');
    expect(text).toContain('Phường Thủ Đức');
    expect(text).toContain('2');
    expect(text).not.toMatch(/10\.\d{3}|106\.\d{3}/);
    const link = el.querySelector('a');
    expect(link?.textContent?.trim()).toBe('Chi tiết');
    expect(link?.getAttribute('href')).toBe('/towers/t1?from=gis');
  });

  it('thiếu tuyến / loại cột / địa chỉ → "—", không bịa', () => {
    const el = buildTowerPopupContent({
      towerId: 't4',
      towerCode: 'VT09',
      lineCode: null,
      lineName: null,
      towerType: undefined,
      address: undefined,
      openDefects: 0,
    });
    const text = el.textContent ?? '';
    expect(text).toContain('VT09');
    expect((text.match(/—/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(text).not.toContain('undefined');
    expect(text).not.toContain('null');
  });
});
