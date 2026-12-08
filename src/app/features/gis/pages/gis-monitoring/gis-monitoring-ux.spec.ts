import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import type { FeatureCollection, Point } from 'geojson';
import { of, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { GIS_TOWER_NORMAL_FILL } from '../../../../shared/gis/gis-style';
import { GisApi, GisDataSnapshot } from '../../data-access/gis-api';
import { GisMonitoring } from './gis-monitoring';

/** FE-REQ-206-gis-ux Phần A — trang /gis. Dữ liệu synthetic, tọa độ giả. */

interface UxHarness {
  outsideCoverageCount(): number;
  wardOptions(): readonly { id: string; name: string }[];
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
        { provide: GisApi, useValue: { ...api, getDefectCategories: () => of([]) } },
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

  // FE-REQ-207 supersede (Human Owner 2026-12-07): cột không còn tô màu tuyến; bình thường = nền trắng (FE-REQ-207 FR-006).
  describe('FR-003 / FR-005 dữ liệu cột cho layer cột', () => {
    it('mỗi cột là 1 Point [lng, lat] mang id, mã cột; cột không lỗi nền trắng', () => {
      const { component } = setup();
      const features = component.towerFeatures().features;
      expect(features).toHaveLength(4);
      const t1 = features.find((f) => f.properties?.['id'] === 't1')!;
      expect(t1.geometry.coordinates).toEqual([106.7, 10.8]);
      expect(t1.properties?.['code']).toBe('VT01');
      expect(t1.properties?.['fill']).toBe(GIS_TOWER_NORMAL_FILL);
      const t4 = features.find((f) => f.properties?.['id'] === 't4')!;
      expect(t4.properties?.['fill']).toBe(GIS_TOWER_NORMAL_FILL);
    });
  });

  // FE-REQ-207 supersede (Human Owner 2026-12-07): bỏ case FR-007 icon lỗi / Emergency (defectFeatures).

  describe('FR-008 thanh lọc Khu vực → Tuyến', () => {
    // FE-REQ-207 supersede (Human Owner 2026-12-07): ô Khu vực phẳng → ô Tỉnh/Thành của lọc 2 cấp (vùng không có parentId là cấp 1).
    it('Tỉnh/Thành sắp theo tên, chỉ gồm vùng có cột', () => {
      const { component, root } = setup();
      fixture.detectChanges();
      expect(component.wardOptions().map((r) => r.name)).toEqual(['Quận 1', 'Thủ Đức']);
      const options = Array.from(
        root.querySelectorAll<HTMLOptionElement>('#gis-filter-ward option'),
      ).map((o) => o.textContent?.trim());
      expect(options.slice(1)).toEqual(['Quận 1', 'Thủ Đức']);
      expect(root.querySelector('label[for="gis-filter-ward"]')).not.toBeNull();
      // FE-REQ-207 bản chốt cuối theo mockup Human Owner 2026-12-07 (Q-D): bỏ ô chọn Tuyến trên thanh công cụ.
      expect(root.querySelector('#gis-filter-line')).toBeNull();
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

    it('không còn nút "Toàn bộ" trên thanh công cụ; showFullExtent() vẫn xóa lọc và tải lại toàn phạm vi', () => {
      const { component, root } = setup();
      component.changeRegion('r-td');
      component.selectLine('l171');
      fixture.detectChanges();
      const button = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-filter-bar button'),
      ).find((b) => b.textContent?.trim() === 'Toàn bộ');
      expect(button).toBeUndefined();
      component.showFullExtent();
      fixture.detectChanges();
      expect(component.regionFilter()).toBe('');
      expect(component.selectedLineId()).toBe('');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({});
      expect(component.fitCoordinates()).toHaveLength(4);
    });

    // FE-REQ-207 bản chốt cuối theo mockup Human Owner 2026-12-07 (FR-008): bỏ nút "Căn giữa" — "Toàn bộ" thay thế.
    it('không còn thanh công cụ nổi / nút "Căn giữa"', () => {
      const { root } = setup();
      expect(root.querySelector('.gis-floating-toolbar')).toBeNull();
      expect(root.textContent).not.toContain('Căn giữa');
    });
  });

  describe('FR-009 chú giải', () => {
    // FE-REQ-207 supersede (Human Owner 2026-12-07): chú giải không còn Emergency / cụm cột → cột bình thường, dây có lỗi.
    // FE-REQ-207 G4/G5 (Human Owner 2026-12-07): 2 mức lỗi, dây 1 màu → bỏ danh sách mã tuyến theo màu, bỏ Thấp/Trung bình/Cao.
    // FE-REQ-207 bản chốt cuối theo mockup Human Owner 2026-12-07 (FR-020): chú giải là thanh cố định ở đáy bản đồ, không nút bật/tắt.
    it('thanh chú giải cố định: cột, dây bình thường, 2 mức bằng chữ', () => {
      const { root } = setup();
      const text = root.querySelector('.gis-legend-bar')?.textContent ?? '';
      expect(text).toContain('Cột');
      expect(text).toContain('Dây bình thường');
      expect(text).toContain('Thông thường');
      expect(text).toContain('Nghiêm trọng');
      expect(text).not.toMatch(/Thấp|Trung bình/);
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

// FE-REQ-207 supersede (Human Owner 2026-12-07): bỏ FR-004 popup MapLibre — popover DOM bản chốt thay thế (FE-REQ-207 FR-014).
