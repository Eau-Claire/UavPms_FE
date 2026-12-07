import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import type { FeatureCollection, LineString, Point } from 'geojson';
import { of, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import type { RegionLookup } from '../../../../models/assets.models';
import {
  GIS_LINE_COLOR,
  GIS_NEUTRAL_NODE_COLOR,
  GIS_SEVERITY_COLORS,
  GIS_TOWER_NORMAL_FILL,
  GIS_TOWER_NORMAL_STROKE,
} from '../../../../shared/gis/gis-style';
import { TowersApi } from '../../../towers/data-access/towers-api';
import type {
  GisAnomalyFeature,
  GisDataSnapshot,
  GisSpan,
  GisTower,
} from '../../data-access/gis-api';
import { GisApi } from '../../data-access/gis-api';
import { GisMonitoring } from './gis-monitoring';

/** FE-REQ-207-gis-anchor — trang /gis: màu tài sản, zoom theo cấp, thẻ chi tiết, lọc 2 cấp. Dữ liệu synthetic. */

type CardKind = 'province' | 'ward' | 'line' | 'tower' | 'span';
interface CardTarget {
  kind: CardKind;
  id: string;
}
interface Option {
  id: string;
  name: string;
}
interface SearchResult {
  kind: 'tower' | 'span' | 'line';
  id: string;
}
interface Harness {
  towerFeatures(): FeatureCollection<Point>;
  spanFeatures(): FeatureCollection<LineString>;
  regionNodeFeatures(): FeatureCollection<Point>;
  lineLabelFeatures(): FeatureCollection<Point>;
  onlyDefects(): boolean;
  toggleOnlyDefects(): void;
  onZoomChanged(zoom: number): void;
  onMapFeatureClick(kind: CardKind, id: string): void;
  openCard(target: CardTarget): void;
  closeCard(): void;
  card(): CardTarget | null;
  fitToCoordinates(coordinates: readonly (readonly [number, number])[]): void;
  provinceOptions(): readonly Option[];
  wardOptions(): readonly Option[];
  changeProvince(id: string): void;
  changeWard(id: string): void;
  lineOptions(): readonly { id: string; lineCode: string }[];
  setSearchQuery(query: string): void;
  searchResults(): readonly SearchResult[];
  selectSearchResult(result: SearchResult): void;
}

const REGIONS: RegionLookup[] = [
  { id: 'p1', name: 'Thành phố Hồ Chí Minh', code: 'HCM', parentId: null, type: 'City' },
  { id: 'p2', name: 'Tỉnh Bình Dương', code: 'BD', parentId: null, type: 'Province' },
  { id: 'w1', name: 'Phường Bình Thạnh', code: 'HCM-BT', parentId: 'p1', type: 'Ward' },
  { id: 'w2', name: 'Phường Tân Sơn Nhất Mới', code: 'HCM-TSN', parentId: 'p1', type: 'Ward' },
  { id: 'w3', name: 'Xã Long Hòa', code: 'BD-LH', parentId: 'p-hidden', type: 'Ward' },
  { id: 'w4', name: 'Phường Trống', code: 'HCM-TR', parentId: 'p1', type: 'Ward' },
];

function tower(
  id: string,
  code: string,
  regionId: string,
  lineId: string,
  seq: number,
  lng: number,
  lat: number,
): GisTower {
  return {
    id,
    towerCode: code,
    regionId,
    transmissionLineId: lineId,
    sequenceOrder: seq,
    latitude: lat,
    longitude: lng,
  };
}

function span(
  id: string,
  lineId: string,
  code: string,
  from: string,
  to: string,
  length: number,
  open: number,
  max: number | null,
): GisSpan {
  return {
    id,
    transmissionLineId: lineId,
    spanCode: code,
    fromTowerId: from,
    toTowerId: to,
    sequenceOrder: 1,
    lengthMeters: length,
    openAnomalyCount: open,
    maxSeverity: max,
    coordinates: [
      [106.7, 10.8],
      [106.72, 10.82],
    ],
  };
}

function anomaly(
  id: string,
  target: 'Tower' | 'Span',
  assetId: string,
  severity: number,
  status: string,
  at: string,
): GisAnomalyFeature {
  return {
    id,
    anomalyId: id,
    towerId: target === 'Tower' ? assetId : undefined,
    towerCode: '',
    spanId: target === 'Span' ? assetId : undefined,
    spanCode: target === 'Span' ? 'LN-110-HCM-182:VT01-VT02' : undefined,
    targetAssetType: target,
    category: `Lỗi ${id}`,
    severity,
    latitude: 10.8,
    longitude: 106.7,
    anchorLatitude: 10.8,
    anchorLongitude: 106.7,
    status,
    detectedAt: at,
  };
}

function snapshot(): GisDataSnapshot {
  return {
    towers: [
      tower('t1', 'VT01', 'w1', 'l1', 1, 106.7, 10.8),
      tower('t2', 'VT02', 'w1', 'l1', 2, 106.72, 10.82),
      tower('t3', 'VT03', 'w2', 'l1', 3, 106.74, 10.84),
      tower('t4', 'VT04', 'w2', 'l2', 1, 106.76, 10.86),
      tower('t5', 'VT05', 'w3', 'l3', 1, 106.6, 11.0),
      tower('t7', 'VT07', 'p2', 'l4', 1, 106.65, 11.1),
    ],
    lines: [
      { id: 'l1', regionId: 'w1', lineCode: 'LN-110-HCM-182', name: 'Tuyến 182', voltageKv: 110 },
      { id: 'l2', regionId: 'w2', lineCode: 'LN-110-HCM-171', name: 'Tuyến 171', voltageKv: 110 },
      {
        id: 'l3',
        regionId: 'w3',
        lineCode: 'LN-110-BD-010',
        name: 'Tuyến Long Hòa',
        voltageKv: 110,
      },
      {
        id: 'l4',
        regionId: 'p2',
        lineCode: 'LN-110-BD-020',
        name: 'Tuyến Bình Dương',
        voltageKv: 110,
      },
    ],
    spans: [
      span('s1', 'l1', 'LN-110-HCM-182:VT01-VT02', 't1', 't2', 300, 1, 4.5),
      span('s2', 'l1', 'LN-110-HCM-182:VT02-VT03', 't2', 't3', 250, 0, null),
    ],
    anomalies: [
      anomaly('a1', 'Tower', 't4', 3, 'Pending', '2026-12-01T00:00:00Z'),
      anomaly('a2', 'Tower', 't1', 1, 'Resolved', '2026-11-01T00:00:00Z'),
      anomaly('a3', 'Span', 's1', 4.5, 'Confirmed', '2026-12-02T00:00:00Z'),
      anomaly('a4', 'Tower', 't5', 4.5, 'Rejected', '2026-11-05T00:00:00Z'),
      anomaly('a5', 'Tower', 't4', 2, 'InReview', '2026-12-03T00:00:00Z'),
    ],
    alerts: [],
  };
}

describe('GisMonitoring FE-REQ-207-gis-anchor', () => {
  let fixture: ComponentFixture<GisMonitoring>;
  let api: {
    spatialQuery: ReturnType<typeof vi.fn>;
    getAllGisData: ReturnType<typeof vi.fn>;
    getRegions: ReturnType<typeof vi.fn>;
  };
  let towersApi: { history: ReturnType<typeof vi.fn> };

  function setup() {
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as Harness;
    const fit = vi.spyOn(component, 'fitToCoordinates');
    return { component, root: fixture.nativeElement as HTMLElement, fit };
  }

  function props(collection: FeatureCollection, id: string): Record<string, unknown> {
    const feature = collection.features.find((item) => item.properties?.['id'] === id);
    return feature?.properties ?? {};
  }

  function drawerText(root: HTMLElement): string {
    return root.querySelector('.gis-detail-drawer')?.textContent ?? '';
  }

  function clickTab(root: HTMLElement, label: string): void {
    const tab = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (item) => item.textContent?.trim() === label,
    );
    expect(tab).toBeDefined();
    tab!.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      spatialQuery: vi.fn().mockReturnValue(of([])),
      getAllGisData: vi.fn().mockReturnValue(of(snapshot())),
      getRegions: vi.fn().mockReturnValue(of(REGIONS)),
    };
    towersApi = { history: vi.fn() };
    TestBed.configureTestingModule({
      imports: [GisMonitoring],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParams: {}, params: {} } } },
        { provide: GisApi, useValue: api },
        { provide: TowersApi, useValue: towersApi },
        { provide: Router, useValue: { navigate: vi.fn(), navigateByUrl: vi.fn() } },
        {
          provide: Auth,
          useValue: { user: signal({ id: 'u1', email: 'manager@example.test', role: 'Manager' }) },
        },
      ],
    });
    fixture = TestBed.createComponent(GisMonitoring);
  });

  describe('FR-005 không còn lớp lỗi rời', () => {
    it('không còn defectFeatures; chú giải không có Cụm cột / Khẩn cấp', () => {
      const { component, root } = setup();
      expect('defectFeatures' in component).toBe(false);
      const legend = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-floating-toolbar button'),
      ).find((button) => button.textContent?.trim() === 'Chú giải');
      legend!.click();
      fixture.detectChanges();
      const text = root.querySelector('.gis-legend-panel')?.textContent ?? '';
      expect(text).not.toContain('Cụm cột');
      expect(text).not.toContain('Khẩn cấp');
    });
  });

  describe('FR-006 / FR-007 màu tài sản', () => {
    it('cột bình thường trắng viền #475569; cột có lỗi mở tô màu mức cao nhất, to hơn 1px', () => {
      const { component } = setup();
      const towers = component.towerFeatures();
      expect(props(towers, 't1')).toMatchObject({
        fill: GIS_TOWER_NORMAL_FILL,
        stroke: GIS_TOWER_NORMAL_STROKE,
        radiusBump: 0,
        code: 'VT01',
      });
      expect(props(towers, 't4')).toMatchObject({
        fill: GIS_SEVERITY_COLORS.watch,
        radiusBump: 1,
      });
      // Chỉ lỗi Rejected → bình thường.
      expect(props(towers, 't5')).toMatchObject({ fill: GIS_TOWER_NORMAL_FILL });
    });

    it('G5: dây bình thường 1 màu tím ×1 (mọi tuyến); dây có lỗi mở màu mức ×2', () => {
      const { component } = setup();
      const spans = component.spanFeatures();
      expect(props(spans, 's1')).toMatchObject({
        color: GIS_SEVERITY_COLORS.emergency,
        widthFactor: 2,
      });
      expect(props(spans, 's2')).toMatchObject({ color: GIS_LINE_COLOR, widthFactor: 1 });
    });
  });

  describe('FR-008 nút Tỉnh / Phường và nhãn tuyến', () => {
    it('G2: nút chỉ mang chữ viết tắt (không tên đầy đủ, không "N tuyến · M cột"), tô theo mức lỗi lan lên', () => {
      const { component } = setup();
      const nodes = component.regionNodeFeatures();
      expect(props(nodes, 'p1')).toMatchObject({
        level: 'province',
        color: GIS_SEVERITY_COLORS.emergency,
        label: 'HCM',
        name: 'Thành phố Hồ Chí Minh',
      });
      expect(props(nodes, 'w1')).toMatchObject({
        level: 'ward',
        color: GIS_SEVERITY_COLORS.emergency,
        label: 'BT',
      });
      expect(props(nodes, 'w2')).toMatchObject({ level: 'ward', label: 'TSNM' });
      for (const feature of nodes.features) {
        expect(String(feature.properties?.['label'])).not.toMatch(/tuyến|cột|·/);
      }
      // Nút có lỗi nặng hơn được đặt trước khi né chồng (sortKey nhỏ hơn).
      expect(Number(props(nodes, 'p1')['sortKey'])).toBeLessThan(
        Number(props(nodes, 'p2')['sortKey']),
      );
      expect(props(nodes, 'w3')).toMatchObject({
        level: 'province',
        color: GIS_NEUTRAL_NODE_COLOR,
      });
      expect(nodes.features.some((feature) => feature.properties?.['id'] === 'w4')).toBe(false);
    });

    it('G3: thẻ tuyến ở điểm giữa theo chiều dài span, chữ = số lộ, màu theo mức, tooltip "mã · tên · N cột"', () => {
      const { component } = setup();
      const labels = component.lineLabelFeatures();
      const l1 = labels.features.find((feature) => feature.properties?.['id'] === 'l1')!;
      // s1 300 m + s2 250 m → nửa 275 m nằm trong s1 ([106.70,10.80]→[106.72,10.82]) tại 275/300.
      expect(l1.geometry.coordinates[0]).toBeCloseTo(106.71833, 4);
      expect(l1.geometry.coordinates[1]).toBeCloseTo(10.81833, 4);
      expect(l1.properties).toMatchObject({
        badge: '182',
        color: GIS_SEVERITY_COLORS.emergency,
        tooltip: 'LN-110-HCM-182 · Tuyến 182 · 3 cột',
      });
      expect(props(labels, 'l2')).toMatchObject({ badge: '171', color: GIS_SEVERITY_COLORS.watch });
      expect(props(labels, 'l3')).toMatchObject({ badge: '010', color: GIS_NEUTRAL_NODE_COLOR });
      // Tuyến lỗi nặng được đặt trước khi né chồng.
      expect(Number(props(labels, 'l1')['sortKey'])).toBeLessThan(
        Number(props(labels, 'l2')['sortKey']),
      );
      expect(Number(props(labels, 'l2')['sortKey'])).toBeLessThan(
        Number(props(labels, 'l3')['sortKey']),
      );
    });

    it('G3: bấm thẻ tuyến = fitBounds theo cột của tuyến + mở thẻ chi tiết tuyến', () => {
      const { component, fit } = setup();
      const l1 = component.lineLabelFeatures().features.find(
        (feature) => feature.properties?.['id'] === 'l1',
      )!;
      component.onMapFeatureClick('line', String(l1.properties?.['id']));
      expect(component.card()).toEqual({ kind: 'line', id: 'l1' });
      expect(fit).toHaveBeenCalledWith([
        [106.7, 10.8],
        [106.72, 10.82],
        [106.74, 10.84],
      ]);
    });
  });

  describe('FR-010 gợi ý theo zoom', () => {
    it('zoom 10 → đang xem theo phường', () => {
      const { component, root } = setup();
      component.onZoomChanged(10);
      fixture.detectChanges();
      expect(root.querySelector('.gis-zoom-hint')?.textContent).toContain(
        'Đang xem theo phường — bấm để xem tuyến',
      );
    });
  });

  describe('FR-011 / FR-012 bấm = zoom + mở thẻ; breadcrumb', () => {
    it('mở thẻ phường: fitBounds theo cột của phường và hiện thẻ trong drawer', () => {
      const { component, root, fit } = setup();
      component.openCard({ kind: 'ward', id: 'w1' });
      fixture.detectChanges();
      expect(fit).toHaveBeenCalledWith([
        [106.7, 10.8],
        [106.72, 10.82],
      ]);
      expect(component.card()).toEqual({ kind: 'ward', id: 'w1' });
      expect(drawerText(root)).toContain('Phường Bình Thạnh');
    });

    it('breadcrumb Tỉnh › Phường › Tuyến › Cột; bấm Tỉnh → thẻ Tỉnh', () => {
      const { component, root } = setup();
      component.openCard({ kind: 'tower', id: 't3' });
      fixture.detectChanges();
      const crumbs = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-card-breadcrumb button'),
      );
      expect(crumbs.map((item) => item.textContent?.trim())).toEqual([
        'Thành phố Hồ Chí Minh',
        'Phường Tân Sơn Nhất Mới',
        'LN-110-HCM-182',
      ]);
      expect(root.querySelector('.gis-card-breadcrumb')?.textContent).toContain('VT03');
      crumbs[0].click();
      fixture.detectChanges();
      expect(component.card()).toEqual({ kind: 'province', id: 'p1' });
    });

    it('đóng thẻ không đổi zoom', () => {
      const { component, fit } = setup();
      component.openCard({ kind: 'line', id: 'l1' });
      const calls = fit.mock.calls.length;
      component.closeCard();
      expect(component.card()).toBeNull();
      expect(fit.mock.calls.length).toBe(calls);
    });
  });

  describe('FR-013 / FR-014 nội dung thẻ và tab', () => {
    it('thẻ Tỉnh: số tuyến/cột/khoảng cột, lỗi theo 3 mức, tuyến sắp theo mức lỗi', () => {
      const { component, root } = setup();
      component.openCard({ kind: 'province', id: 'p1' });
      fixture.detectChanges();
      const text = drawerText(root);
      expect(text).toContain('Thành phố Hồ Chí Minh');
      expect(text).toMatch(/2\s*tuyến/);
      expect(text).toMatch(/4\s*cột/);
      expect(text).toMatch(/2\s*khoảng cột/);
      const lines = Array.from(root.querySelectorAll('.gis-card-lines li')).map(
        (item) => item.textContent ?? '',
      );
      expect(lines[0]).toContain('LN-110-HCM-182');
      expect(lines[1]).toContain('LN-110-HCM-171');
    });

    it('thẻ Tuyến: tổng chiều dài; thẻ Khoảng cột: mã + chiều dài', () => {
      const { component, root } = setup();
      component.openCard({ kind: 'line', id: 'l1' });
      fixture.detectChanges();
      expect(drawerText(root)).toContain('550');
      expect(drawerText(root)).toContain('110');
      component.openCard({ kind: 'span', id: 's1' });
      fixture.detectChanges();
      expect(drawerText(root)).toContain('LN-110-HCM-182:VT01-VT02');
      expect(drawerText(root)).toContain('300');
    });

    it('tab Đang mở / Lịch sử từ anomalies[]; rỗng hiện thông báo', () => {
      const { component, root } = setup();
      component.openCard({ kind: 'line', id: 'l3' });
      fixture.detectChanges();
      expect(drawerText(root)).toContain('Không có lỗi đang mở');
      clickTab(root, 'Lịch sử');
      expect(drawerText(root)).toContain('Lỗi a4');
      component.openCard({ kind: 'line', id: 'l4' });
      fixture.detectChanges();
      clickTab(root, 'Lịch sử');
      expect(drawerText(root)).toContain('Chưa có lịch sử lỗi');
    });

    it('thẻ Cột: tab Lịch sử gọi GET /towers/{id}/history trang 1, 10 dòng', () => {
      towersApi.history.mockReturnValue(
        of({
          tower: { id: 't1' },
          anomalies: [
            {
              id: 'h1',
              categoryName: 'Lỗi lịch sử h1',
              validationStatus: 'Resolved',
              severity: 3,
              createdAt: '2026-10-01T00:00:00Z',
            },
          ],
          maintenanceHistory: [],
          stats: {},
          anomaliesPagination: { page: 1, pageSize: 10, totalCount: 1, totalPages: 1 },
          maintenancePagination: { page: 1, pageSize: 10, totalCount: 0, totalPages: 1 },
        }),
      );
      const { component, root } = setup();
      component.openCard({ kind: 'tower', id: 't1' });
      fixture.detectChanges();
      clickTab(root, 'Lịch sử');
      expect(towersApi.history).toHaveBeenCalledWith('t1', { page: 1, pageSize: 10 });
      expect(drawerText(root)).toContain('Lỗi lịch sử h1');
    });

    it('thẻ Cột: lịch sử lỗi 500 → hiện thông báo lỗi, không danh sách rỗng', () => {
      towersApi.history.mockReturnValue(throwError(() => ({ status: 500 })));
      const { component, root } = setup();
      component.openCard({ kind: 'tower', id: 't1' });
      fixture.detectChanges();
      clickTab(root, 'Lịch sử');
      expect(root.querySelector('.gis-card-error')?.textContent).toContain(
        'Không tải được lịch sử lỗi',
      );
      expect(drawerText(root)).not.toContain('Chưa có lịch sử lỗi');
    });

    it('Q6: dòng lỗi có nút mở chi tiết lỗi khi role vào được /ai-review', () => {
      const { component, root } = setup();
      component.openCard({ kind: 'province', id: 'p1' });
      fixture.detectChanges();
      const buttons = Array.from(root.querySelectorAll('.gis-card-anomalies button')).filter(
        (item) => item.textContent?.includes('Chi tiết lỗi'),
      );
      expect(buttons.length).toBe(3);
    });
  });

  describe('FR-015 lọc 2 cấp', () => {
    it('Tỉnh/Thành → Phường/Xã → Tuyến; chọn tỉnh tải lại theo administrativeAreaId', () => {
      const { component, root } = setup();
      expect(root.querySelector('label[for="gis-filter-province"]')).not.toBeNull();
      expect(root.querySelector('label[for="gis-filter-ward"]')).not.toBeNull();
      expect(root.querySelector('label[for="gis-filter-line"]')).not.toBeNull();
      expect(root.querySelector('#gis-filter-region')).toBeNull();
      expect(component.provinceOptions().map((item) => item.id)).toEqual(['p1', 'p2', 'w3']);
      component.changeProvince('p1');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({ administrativeAreaId: 'p1' });
      expect(component.wardOptions().map((item) => item.id)).toEqual(['w1', 'w2']);
      expect(component.lineOptions().map((item) => item.lineCode)).toEqual([
        'LN-110-HCM-171',
        'LN-110-HCM-182',
      ]);
      component.changeWard('w1');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({ administrativeAreaId: 'w1' });
      expect(component.lineOptions().map((item) => item.lineCode)).toEqual(['LN-110-HCM-182']);
    });

    it('Q7: panel Cột điện không còn ô Khu vực / Vùng phẳng', () => {
      const { root } = setup();
      const button = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-floating-toolbar button'),
      ).find((item) => item.textContent?.trim() === 'Cột điện');
      button!.click();
      fixture.detectChanges();
      expect(root.querySelector('#region-select')).toBeNull();
    });
  });

  describe('FR-016 chỉ hiện tài sản có lỗi', () => {
    it('ẩn cột, dây, nhãn tuyến, nút không có lỗi mở', () => {
      const { component, root } = setup();
      const toggle = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
        (item) => item.textContent?.trim() === 'Chỉ hiện tài sản có lỗi',
      );
      expect(toggle).toBeDefined();
      expect(toggle!.getAttribute('aria-pressed')).toBe('false');
      toggle!.click();
      fixture.detectChanges();
      expect(component.onlyDefects()).toBe(true);
      expect(toggle!.getAttribute('aria-pressed')).toBe('true');
      expect(component.towerFeatures().features.map((item) => item.properties?.['id'])).toEqual([
        't4',
      ]);
      expect(component.spanFeatures().features.map((item) => item.properties?.['id'])).toEqual([
        's1',
      ]);
      expect(
        component
          .lineLabelFeatures()
          .features.map((item) => item.properties?.['id'])
          .sort(),
      ).toEqual(['l1', 'l2']);
      expect(
        component
          .regionNodeFeatures()
          .features.map((item) => item.properties?.['id'])
          .sort(),
      ).toEqual(['p1', 'w1', 'w2']);
    });
  });

  describe('FR-017 tìm kiếm', () => {
    it('tìm mã khoảng cột → chọn → mở thẻ khoảng cột', () => {
      const { component } = setup();
      component.setSearchQuery('VT01-VT02');
      const results = component.searchResults();
      expect(results.map((item) => [item.kind, item.id])).toEqual([['span', 's1']]);
      component.selectSearchResult(results[0]);
      expect(component.card()).toEqual({ kind: 'span', id: 's1' });
    });
  });

  describe('FR-018 chú giải', () => {
    it('G4/G5 chú giải gọn: cột, dây tím, 2 mức, thẻ tuyến = số lộ, nút = viết tắt; không còn màu từng tuyến', () => {
      const { component, root } = setup();
      component.onZoomChanged(10);
      const legend = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-floating-toolbar button'),
      ).find((button) => button.textContent?.trim() === 'Chú giải');
      legend!.click();
      fixture.detectChanges();
      const text = root.querySelector('.gis-legend-panel')?.textContent ?? '';
      expect(text).toContain('bấm để xem các tuyến');
      expect(text).toContain('Cột bình thường');
      expect(text).toContain('Dây bình thường');
      expect(text).toContain('Cần theo dõi');
      expect(text).toContain('Khẩn cấp');
      expect(text).toContain('Thẻ tuyến');
      expect(text).toContain('số lộ');
      expect(text).toContain('viết tắt');
      expect(text).not.toMatch(/Thấp|Trung bình/);
      expect(text).not.toContain('Chưa gắn tuyến');
      expect(root.querySelector('.gis-legend-panel .legend-scroll')).toBeNull();
    });

    it('G3: bảng số lộ cho tuyến đang xem, sắp theo mức lỗi rồi mã; bấm dòng = zoom + mở thẻ tuyến', () => {
      const { component, root, fit } = setup();
      component.onZoomChanged(12);
      const legend = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-floating-toolbar button'),
      ).find((button) => button.textContent?.trim() === 'Chú giải');
      legend!.click();
      fixture.detectChanges();
      const rows = Array.from(root.querySelectorAll<HTMLButtonElement>('.gis-legend-lines button'));
      expect(rows.map((row) => (row.textContent ?? '').replace(/\s+/g, ' ').trim())).toEqual([
        '182 — LN-110-HCM-182 · Tuyến 182',
        '171 — LN-110-HCM-171 · Tuyến 171',
        '010 — LN-110-BD-010 · Tuyến Long Hòa',
        '020 — LN-110-BD-020 · Tuyến Bình Dương',
      ]);
      rows[1].click();
      fixture.detectChanges();
      expect(component.card()).toEqual({ kind: 'line', id: 'l2' });
      expect(fit).toHaveBeenCalled();
      // Tầng phường không hiện bảng số lộ.
      component.onZoomChanged(10);
      fixture.detectChanges();
      expect(root.querySelectorAll('.gis-legend-lines button')).toHaveLength(0);
    });

    it('G4: badge mức trong thẻ chi tiết dùng 2 mức', () => {
      const { component, root } = setup();
      component.openCard({ kind: 'province', id: 'p1' });
      fixture.detectChanges();
      const text = drawerText(root);
      expect(text).toMatch(/Cần theo dõi\s*2/);
      expect(text).toMatch(/Khẩn cấp\s*1/);
      expect(text).not.toMatch(/Thấp|Trung bình/);
    });

    it('G2: bảng viết tắt các nút đang xem, sắp theo mức lỗi rồi tên; bấm dòng = zoom + mở thẻ', () => {
      const { component, root, fit } = setup();
      component.onZoomChanged(10);
      const legend = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.gis-floating-toolbar button'),
      ).find((button) => button.textContent?.trim() === 'Chú giải');
      legend!.click();
      fixture.detectChanges();
      const rowText = () =>
        Array.from(root.querySelectorAll('.gis-legend-nodes button')).map((row) =>
          (row.textContent ?? '').replace(/\s+/g, ' ').trim(),
        );
      // Phường: w1 (Khẩn cấp) trước w2 (Cần theo dõi).
      expect(rowText()).toEqual([
        'BT — Phường Bình Thạnh · 1 tuyến · 2 cột',
        'TSNM — Phường Tân Sơn Nhất Mới · 2 tuyến · 2 cột',
      ]);
      root.querySelectorAll<HTMLButtonElement>('.gis-legend-nodes button')[1].click();
      fixture.detectChanges();
      expect(component.card()).toEqual({ kind: 'ward', id: 'w2' });
      expect(fit).toHaveBeenCalled();

      component.onZoomChanged(8);
      fixture.detectChanges();
      // Tỉnh: HCM (Khẩn cấp) trước; BD, LH không lỗi → theo tên.
      expect(rowText()).toEqual([
        'HCM — Thành phố Hồ Chí Minh · 2 tuyến · 4 cột',
        'BD — Tỉnh Bình Dương · 1 tuyến · 1 cột',
        'LH — Xã Long Hòa · 1 tuyến · 1 cột',
      ]);
    });
  });

  describe('G1 thanh lọc + tìm kiếm nằm ngoài bản đồ (góp ý UI Human Owner 2026-12-07)', () => {
    it('thanh lọc và ô tìm kiếm ở 1 hàng phía trên khung bản đồ, không nằm trong khung', () => {
      const { root } = setup();
      const frame = root.querySelector('.gis-page-wrapper');
      const bar = root.querySelector('.gis-filter-bar');
      expect(frame).not.toBeNull();
      expect(bar).not.toBeNull();
      expect(frame!.contains(bar)).toBe(false);
      expect(bar!.querySelector('#gis-search')).not.toBeNull();
      expect(bar!.querySelector('#gis-filter-province')).not.toBeNull();
      expect(bar!.compareDocumentPosition(frame!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Thống kê và công cụ bản đồ giữ nguyên trong khung.
      expect(frame!.querySelector('.gis-metrics-bar')).not.toBeNull();
      expect(frame!.querySelector('.gis-floating-toolbar')).not.toBeNull();
    });
  });

  describe('FR-019 thống kê', () => {
    it('giữ Cột điện / Sự cố / Cảnh báo; Sự cố = số lỗi mở', () => {
      const { root } = setup();
      const text = root.querySelector('.gis-metrics-bar')?.textContent ?? '';
      expect(text).toContain('Cột điện');
      expect(text).toContain('Sự cố');
      expect(text).toContain('Cảnh báo');
      expect(text).toMatch(/Sự cố\s*3/);
    });
  });
});
