import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import type { FeatureCollection, LineString, Point } from 'geojson';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import type { RegionLookup } from '../../../../models/assets.models';
import {
  GIS_FOCUS_ZOOM,
  GIS_LINE_COLOR,
  GIS_SEVERITY_COLORS,
  GIS_SYMBOL_OUTLINE_COLOR,
  GIS_TOWER_NORMAL_FILL,
  GIS_TOWER_NORMAL_STROKE,
} from '../../../../shared/gis/gis-style';
import type {
  GisAnomalyFeature,
  GisDataSnapshot,
  GisSpan,
  GisTower,
} from '../../data-access/gis-api';
import { GisApi } from '../../data-access/gis-api';
import { GisMonitoring } from './gis-monitoring';

/**
 * FE-REQ-207-gis-anchor bản chốt cuối theo mockup Human Owner 2026-12-07 — trang /gis.
 * Thay toàn bộ case drawer / breadcrumb / tab Lịch sử / ô Tuyến / "Chỉ hiện tài sản có lỗi" / chú giải bật-tắt (acceptance §2).
 * Dữ liệu synthetic, tọa độ giả.
 */

type MapKind = 'province' | 'ward' | 'line' | 'span' | 'tower';
type Chip = 'all' | 'emergency' | 'watch' | 'unprocessed';
interface Target {
  kind: MapKind;
  id: string;
}
interface BBox {
  west: number;
  south: number;
  east: number;
  north: number;
}
interface SearchResult {
  kind: 'tower' | 'span' | 'line' | 'region';
  id: string;
  label: string;
}
interface Harness {
  towerFeatures(): FeatureCollection<Point>;
  spanFeatures(): FeatureCollection<LineString>;
  regionNodeFeatures(): FeatureCollection<Point>;
  lineLabelFeatures(): FeatureCollection<Point>;
  onZoomChanged(zoom: number): void;
  onViewportChanged(bbox: BBox, userMoved?: boolean): void;
  onMapFeatureHover(kind: MapKind, id: string): void;
  onMapFeatureLeave(): void;
  tooltip(): string | null;
  onMapFeatureClick(kind: MapKind, id: string): void;
  onMapFeatureDoubleClick(kind: MapKind, id: string): void;
  popover(): Target | null;
  selectedTarget(): Target | null;
  closePopover(): void;
  closePanel(): void;
  fitToCoordinates(coordinates: readonly (readonly [number, number])[]): void;
  flyToCoordinate(coordinate: readonly [number, number], zoom: number): void;
  zoomIn(): void;
  zoomOut(): void;
  provinceFilter(): string;
  wardFilter(): string;
  chip(): Chip;
  setChip(chip: Chip): void;
  panelCollapsed(): boolean;
  hotspots(): readonly { anomalyId: string }[];
  setSearchQuery(query: string): void;
  searchResults(): readonly SearchResult[];
  selectSearchResult(result: SearchResult): void;
}

const PANEL_KEY = 'uavpms.gis.panelCollapsed';

const REGIONS: RegionLookup[] = [
  { id: 'p1', name: 'Thành phố Hồ Chí Minh', code: 'HCM', parentId: null, type: 'City' },
  { id: 'p2', name: 'Tỉnh Bình Dương', code: 'BD', parentId: null, type: 'Province' },
  { id: 'w1', name: 'Phường Bình Thạnh', code: 'HCM-BT', parentId: 'p1', type: 'Ward' },
  { id: 'w2', name: 'Phường Tân Sơn Nhất Mới', code: 'HCM-TSN', parentId: 'p1', type: 'Ward' },
  { id: 'w3', name: 'Xã Long Hòa', code: 'BD-LH', parentId: 'p-hidden', type: 'Ward' },
  { id: 'w4', name: 'Phường Trống', code: 'HCM-TR', parentId: 'p1', type: 'Ward' },
];

const T1: [number, number] = [106.7, 10.8];
const T2: [number, number] = [106.72, 10.82];
const T3: [number, number] = [106.74, 10.84];
const T4: [number, number] = [106.76, 10.86];
const S1_ANCHOR: [number, number] = [106.71, 10.81];
const AROUND_T4: BBox = { west: 106.75, south: 10.85, east: 106.77, north: 10.87 };

function tower(
  id: string,
  code: string,
  regionId: string,
  lineId: string,
  seq: number,
  at: [number, number],
  towerType?: string,
): GisTower {
  return {
    id,
    towerCode: code,
    regionId,
    transmissionLineId: lineId,
    sequenceOrder: seq,
    longitude: at[0],
    latitude: at[1],
    towerType,
  };
}

function span(
  id: string,
  code: string,
  from: string,
  to: string,
  length: number,
  open: number,
  max: number | null,
  coordinates: [number, number][],
): GisSpan {
  return {
    id,
    transmissionLineId: 'l1',
    spanCode: code,
    fromTowerId: from,
    toTowerId: to,
    sequenceOrder: 1,
    lengthMeters: length,
    openAnomalyCount: open,
    maxSeverity: max,
    coordinates,
  };
}

function anomaly(
  id: string,
  target: 'Tower' | 'Span',
  assetId: string,
  severity: number,
  status: string,
  at: string,
  anchor: [number, number],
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
    latitude: anchor[1],
    longitude: anchor[0],
    anchorLatitude: anchor[1],
    anchorLongitude: anchor[0],
    status,
    detectedAt: at,
  };
}

function snapshot(): GisDataSnapshot {
  return {
    towers: [
      tower('t1', 'VT01', 'w1', 'l1', 1, T1),
      tower('t2', 'VT02', 'w1', 'l1', 2, T2),
      tower('t3', 'VT03', 'w2', 'l1', 3, T3),
      tower('t4', 'VT04', 'w2', 'l2', 1, T4, 'Cột thép'),
      tower('t5', 'VT05', 'w3', 'l3', 1, [106.6, 11.0]),
      tower('t7', 'VT07', 'p2', 'l4', 1, [106.65, 11.1]),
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
      span('s1', 'LN-110-HCM-182:VT01-VT02', 't1', 't2', 300, 1, 4.5, [T1, T2]),
      span('s2', 'LN-110-HCM-182:VT02-VT03', 't2', 't3', 250, 0, null, [T2, T3]),
    ],
    anomalies: [
      anomaly('a1', 'Tower', 't4', 3, 'Pending', '2026-12-01T00:00:00Z', T4),
      anomaly('a2', 'Tower', 't1', 1, 'Resolved', '2026-11-01T00:00:00Z', T1),
      anomaly('a3', 'Span', 's1', 4.5, 'Confirmed', '2026-12-02T00:00:00Z', S1_ANCHOR),
      anomaly('a4', 'Tower', 't5', 4.5, 'Rejected', '2026-11-05T00:00:00Z', [106.6, 11.0]),
      anomaly('a5', 'Tower', 't4', 2, 'InReview', '2026-12-03T00:00:00Z', T4),
    ],
    alerts: [],
  };
}

const L1_TOWERS = [T1, T2, T3];

interface SetupOptions {
  query?: Record<string, string>;
  role?: string;
  regions?: RegionLookup[];
  categoryError?: number;
  data?: GisDataSnapshot;
  dataError?: unknown;
}

describe('GisMonitoring FE-REQ-207-gis-anchor bản chốt', () => {
  let fixture: ComponentFixture<GisMonitoring>;
  let api: {
    spatialQuery: ReturnType<typeof vi.fn>;
    getAllGisData: ReturnType<typeof vi.fn>;
    getRegions: ReturnType<typeof vi.fn>;
    getDefectCategories: ReturnType<typeof vi.fn>;
  };
  let toast: Record<'info' | 'error' | 'success' | 'warning' | 'show', ReturnType<typeof vi.fn>>;

  function setup(options: SetupOptions = {}) {
    const query = options.query ?? {};
    api = {
      spatialQuery: vi.fn().mockReturnValue(of([])),
      getAllGisData: vi
        .fn()
        .mockReturnValue(
          options.dataError ? throwError(() => options.dataError) : of(options.data ?? snapshot()),
        ),
      getRegions: vi.fn().mockReturnValue(of(options.regions ?? REGIONS)),
      getDefectCategories: vi.fn().mockReturnValue(options.categoryError
        ? throwError(() => ({ status: options.categoryError }))
        : of([
          { categoryName: ' LỖI A3 ', isEmergencyClass: true },
          { categoryName: 'Lỗi a9', isEmergencyClass: true },
          { categoryName: 'Lỗi a5', isEmergencyClass: false },
        ])),
    };
    toast = {
      info: vi.fn(),
      error: vi.fn(),
      success: vi.fn(),
      warning: vi.fn(),
      show: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [GisMonitoring],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: query, queryParamMap: convertToParamMap(query), params: {} },
            queryParamMap: of(convertToParamMap(query)),
            queryParams: of(query),
          },
        },
        { provide: GisApi, useValue: api },
        { provide: ToastService, useValue: toast },
        {
          provide: Auth,
          useValue: {
            user: signal({ id: 'u1', email: 'user@example.test', role: options.role ?? 'Manager' }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(GisMonitoring);
    const component = fixture.componentInstance as unknown as Harness;
    const fit = vi.spyOn(component, 'fitToCoordinates');
    const fly = vi.spyOn(component, 'flyToCoordinate');
    fixture.detectChanges();
    return { component, root: fixture.nativeElement as HTMLElement, fit, fly };
  }

  const render = () => fixture.detectChanges();

  function props(collection: FeatureCollection, id: string): Record<string, unknown> {
    const feature = collection.features.find((item) => item.properties?.['id'] === id);
    return feature?.properties ?? {};
  }

  const ids = (collection: FeatureCollection) =>
    collection.features.map((item) => String(item.properties?.['id'])).sort();

  const text = (element: Element | null | undefined) =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

  function buttonByText(root: HTMLElement, label: string): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (item) => text(item) === label,
    );
  }

  function detailPanelEl(root: HTMLElement): HTMLElement | null {
    return root.querySelector<HTMLElement>('app-gis-detail-panel');
  }

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  describe('FR-004 toàn màn hình', () => {
    it('không tiêu đề lớn, breadcrumb, card bao; thanh công cụ + thân (bảng trái + bản đồ)', () => {
      const { root } = setup();
      expect(root.querySelector('h1')).toBeNull();
      expect(root.querySelector('.page-header, .page-breadcrumb')).toBeNull();
      expect(root.querySelector('.gis-page-wrapper')).toBeNull();
      const toolbar = root.querySelector('.gis-toolbar');
      const body = root.querySelector('.gis-body');
      expect(toolbar).not.toBeNull();
      expect(body).not.toBeNull();
      expect(body!.querySelector('.gis-side-panel')).toBeNull();
      expect(body!.querySelector('.gis-map-frame')).not.toBeNull();
      expect(
        toolbar!.compareDocumentPosition(body!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  describe('FR-005 thanh công cụ 1 hàng', () => {
    it('thứ tự: tìm kiếm · Tỉnh › Phường · chip · Toàn bộ; tên ô nằm trong ô', () => {
      const { root } = setup();
      const toolbar = root.querySelector<HTMLElement>('.gis-toolbar')!;
      const order = [
        toolbar.querySelector('#gis-search'),
        toolbar.querySelector('#gis-filter-ward'),
        toolbar.querySelector('.gis-chips'),
        buttonByText(toolbar, 'Toàn bộ'),
      ];
      order.forEach((element, index) => expect(element, `phần tử ${index}`).toBeTruthy());
      for (let index = 1; index < order.length; index += 1) {
        expect(
          order[index - 1]!.compareDocumentPosition(order[index]!) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
      expect(text(toolbar.querySelector('label[for="gis-filter-ward"]'))).toBe('Phường:');
      expect(text(toolbar.querySelector('#gis-filter-ward option'))).toBe('Tất cả');
      expect(toolbar.querySelector('#gis-filter-province')).toBeNull();
      expect(toolbar.querySelector('#gis-filter-ward')?.getAttribute('aria-label')).toBe(
        'Phường/Xã',
      );
    });

    it('Q-D: không còn ô Tuyến và nút "Chỉ hiện tài sản có lỗi"', () => {
      const { root } = setup();
      expect(root.querySelector('#gis-filter-line')).toBeNull();
      expect(root.textContent).not.toContain('Chỉ hiện tài sản có lỗi');
    });

    it('chọn Tỉnh → tải lại theo administrativeAreaId; "Toàn bộ" xóa Tỉnh/Phường/chip, tải toàn phạm vi, fit mọi cột', () => {
      const { component, root, fit } = setup();
      const select = root.querySelector<HTMLSelectElement>('#gis-filter-ward')!;
      select.value = 'w1';
      select.dispatchEvent(new Event('change'));
      render();
      expect(component.wardFilter()).toBe('w1');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({ administrativeAreaId: 'w1' });
      component.setChip('emergency');
      render();
      buttonByText(root, 'Toàn bộ')!.click();
      render();
      expect(component.wardFilter()).toBe('');
      expect(component.chip()).toBe('all');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({});
      expect(fit.mock.calls.at(-1)?.[0]).toHaveLength(6);
    });
  });

  it('FR-034 bỏ bảng trái, tab Điểm nóng và nút mở lại kể cả khi có preference cũ', () => {
    localStorage.setItem(PANEL_KEY, 'true');
    const { root } = setup();
    expect(root.querySelector('.gis-side-panel, app-gis-detail-panel, .gis-reopen-panel')).toBeNull();
    expect(root.querySelector('.gis-toolbar #gis-search')).not.toBeNull();
    expect(root.querySelector('.gis-map-frame')).not.toBeNull();
  });

  describe('FR-007 trong khung bản đồ', () => {
    it('thẻ thống kê Cột · Sự cố · Cảnh báo; nút Phóng to / Thu nhỏ', () => {
      const { component, root } = setup();
      const frame = root.querySelector('.gis-map-frame')!;
      const metrics = text(frame.querySelector('.gis-metrics-bar'));
      expect(metrics).toContain('Cột');
      expect(metrics).toMatch(/Sự cố\s*3/);
      expect(metrics).toContain('Cảnh báo');
      const zoomIn = vi.spyOn(component, 'zoomIn');
      const zoomOut = vi.spyOn(component, 'zoomOut');
      frame.querySelector<HTMLButtonElement>('button[aria-label="Phóng to"]')!.click();
      frame.querySelector<HTMLButtonElement>('button[aria-label="Thu nhỏ"]')!.click();
      expect(zoomIn).toHaveBeenCalledTimes(1);
      expect(zoomOut).toHaveBeenCalledTimes(1);
    });

    it('lỗi tải dữ liệu GIS 500 → báo lỗi, không im lặng', () => {
      setup({ dataError: { status: 500 } });
      expect(toast.error).toHaveBeenCalled();
    });
  });

  describe('FR-008 bỏ drawer, tab Lịch sử, nút thừa', () => {
    it('không còn Chú giải / Cột điện / Căn giữa / drawer / Lịch sử', () => {
      const { root } = setup();
      expect(root.querySelector('.gis-floating-toolbar')).toBeNull();
      expect(root.querySelector('.gis-detail-drawer')).toBeNull();
      expect(root.querySelector('.gis-assets-panel')).toBeNull();
      for (const label of ['Chú giải', 'Cột điện', 'Căn giữa', 'Lịch sử']) {
        expect(buttonByText(root, label), label).toBeUndefined();
      }
      expect(root.textContent).not.toContain('Lịch sử');
    });
  });

  describe('FR-009 gợi ý theo 4 tầng', () => {
    it.each([
      [8, 'Đang xem theo phường — bấm nút phường để xem tuyến'],
      [10, 'Đang xem theo phường — bấm nút phường để xem tuyến'],
      [13, 'Đang xem tuyến — bấm thẻ số lộ để xem thông tin'],
      [15, 'Đang xem cột — bấm cột hoặc dây để xem lỗi'],
    ])('zoom %s → "%s"', (zoom, hint) => {
      const { component, root } = setup();
      component.onZoomChanged(zoom);
      render();
      expect(text(root.querySelector('.gis-map-frame .gis-zoom-hint'))).toBe(hint);
    });
  });

  it('FR-037 role chỉ có Phường vẫn fit tất cả cột BE trả về', () => {
    const data = snapshot();
    const { fit, component } = setup({ data, role: 'Inspector', regions: REGIONS.filter((r) => r.type === 'Ward') });
    expect(fit).toHaveBeenCalledWith(data.towers.map((tower) => [tower.longitude, tower.latitude]));
    expect(props(component.regionNodeFeatures(), 'p2')['label']).toBe('—');
    expect(GisMonitoring.toString()).not.toMatch(/["'](?:HCM|Hồ Chí Minh)["']/i);
  });

  it('FR-037 tập cột rỗng → hiện trạng thái trống và giữ bản đồ', () => {
    const { root, fit } = setup({ data: { ...snapshot(), towers: [], lines: [], spans: [], anomalies: [] } });
    expect(root.textContent).toContain('Không có dữ liệu bản đồ');
    expect(root.querySelector('.gis-map-frame')).not.toBeNull();
    expect(fit).not.toHaveBeenCalled();
  });

  it.each([401, 403, 404, 500])('FR-039 danh mục lỗi HTTP %i có thông báo và khóa chip mức', (categoryError) => {
    const { root, component } = setup({ categoryError });
    expect(root.querySelector('.gis-category-error')?.textContent?.trim()).toBeTruthy();
    expect(buttonByText(root, 'Nghiêm trọng')?.disabled).toBe(true);
    expect(props(component.towerFeatures(), 't4')['grade']).toBe('none');
  });

  describe('FR-012 thuộc tính ký hiệu', () => {
    it('cột: thường trắng viền tím; Thông thường cam viền tối 1.5; to hơn', () => {
      const { component } = setup();
      const towers = component.towerFeatures();
      expect(props(towers, 't1')).toMatchObject({
        fill: GIS_TOWER_NORMAL_FILL,
        stroke: GIS_TOWER_NORMAL_STROKE,
        grade: 'none',
        code: 'VT01',
      });
      expect(props(towers, 't4')).toMatchObject({
        fill: GIS_SEVERITY_COLORS.watch,
        stroke: GIS_SYMBOL_OUTLINE_COLOR,
        strokeWidth: 1.5,
        grade: 'watch',
      });
      expect(Number(props(towers, 't4')['radiusBump'])).toBeGreaterThan(
        Number(props(towers, 't1')['radiusBump']),
      );
      // Chỉ lỗi Rejected → bình thường.
      expect(props(towers, 't5')).toMatchObject({ fill: GIS_TOWER_NORMAL_FILL, grade: 'none' });
    });

    it('cột Nghiêm trọng: nền đỏ + vòng trắng (vòng tối ở layer -ring); to nhất', () => {
      const data = snapshot();
      const { component } = setup({
        data: {
          ...data,
          anomalies: [
            ...data.anomalies,
            anomaly('a9', 'Tower', 't2', 1, 'Pending', '2026-12-04T00:00:00Z', T2),
          ],
        },
      });
      const towers = component.towerFeatures();
      expect(props(towers, 't2')).toMatchObject({
        fill: GIS_SEVERITY_COLORS.emergency,
        stroke: '#ffffff',
        grade: 'emergency',
      });
      expect(Number(props(towers, 't2')['radiusBump'])).toBeGreaterThan(
        Number(props(towers, 't4')['radiusBump']),
      );
    });

    it('dây: thường tím ×1; có lỗi màu mức × hệ số', () => {
      const { component } = setup();
      const spans = component.spanFeatures();
      expect(props(spans, 's1')).toMatchObject({
        color: GIS_SEVERITY_COLORS.emergency,
        widthFactor: 2,
      });
      expect(props(spans, 's2')).toMatchObject({ color: GIS_LINE_COLOR, widthFactor: 1 });
    });

    it('FR-037 nút Phường dùng nhãn vùng và không sinh nút Tỉnh', () => {
      const { component } = setup();
      const nodes = component.regionNodeFeatures();
      expect(props(nodes, 'w1')).toMatchObject({ level: 'ward', icon: 'gis-ward-emergency', label: 'BT' });
      expect(props(nodes, 'w2')).toMatchObject({ level: 'ward', icon: 'gis-ward-watch', label: 'TSNM' });
      expect(nodes.features.every(({ properties }) => properties?.['level'] === 'ward')).toBe(true);
      expect(ids(nodes)).not.toContain('w4');
    });

    it('thẻ số lộ: ảnh theo mức, chữ số lộ, tooltip "mã · tên · N cột", ưu tiên lỗi nặng', () => {
      const { component } = setup();
      const badges = component.lineLabelFeatures();
      expect(props(badges, 'l1')).toMatchObject({
        icon: 'gis-badge-emergency',
        badge: '182',
        tooltip: 'LN-110-HCM-182 · Tuyến 182 · 3 cột',
      });
      expect(props(badges, 'l2')).toMatchObject({ icon: 'gis-badge-watch', badge: '171' });
      expect(props(badges, 'l3')).toMatchObject({ icon: 'gis-badge-none', badge: '010' });
      expect(Number(props(badges, 'l1')['sortKey'])).toBeLessThan(
        Number(props(badges, 'l2')['sortKey']),
      );
      expect(Number(props(badges, 'l2')['sortKey'])).toBeLessThan(
        Number(props(badges, 'l3')['sortKey']),
      );
    });
  });

  describe('FR-013 tooltip / bấm / bấm đúp', () => {
    it('tooltip 1 dòng, chỉ chữ, theo từng loại đối tượng; rời chuột → ẩn', () => {
      const { component, root } = setup();
      const cases: [MapKind, string, string][] = [
        ['ward', 'w2', 'Phường Tân Sơn Nhất Mới'],
        ['line', 'l1', 'LN-110-HCM-182 · Tuyến 182 · 3 cột'],
        ['span', 's1', 'VT01–VT02 · Nghiêm trọng · Lỗi a3'],
        ['tower', 't4', 'VT04 · LN-110-HCM-171 · Thông thường'],
      ];
      for (const [kind, id, expected] of cases) {
        component.onMapFeatureHover(kind, id);
        render();
        expect(component.tooltip(), `${kind} ${id}`).toBe(expected);
        const tip = root.querySelector('.gis-map-tooltip');
        expect(text(tip)).toBe(expected);
        expect(tip!.querySelector('button, a')).toBeNull();
      }
      component.onMapFeatureLeave();
      render();
      expect(component.tooltip()).toBeNull();
      expect(root.querySelector('.gis-map-tooltip')).toBeNull();
    });

    it('bấm nút Phường → fit cột của phường + ô Phường đổi', () => {
      const { component, fit } = setup();
      fit.mockClear();
      component.onMapFeatureClick('ward', 'w1');
      expect(fit).toHaveBeenCalledWith([T1, T2]);
      expect(component.wardFilter()).toBe('w1');
    });

    it('bấm thẻ số lộ → Right Panel Tuyến; bấm đúp → fit tuyến', () => {
      const { component, fit } = setup();
      component.onMapFeatureClick('line', 'l1');
      expect(component.selectedTarget()).toEqual({ kind: 'line', id: 'l1' });
      fit.mockClear();
      component.onMapFeatureDoubleClick('line', 'l1');
      expect(fit).toHaveBeenCalledWith(L1_TOWERS);
    });

    it('FR-032 dblclick chỉ fit tuyến của khoảng cột, không zoom riêng cho cột', () => {
      const { component, fit, fly } = setup();
      component.onMapFeatureClick('tower', 't4');
      expect(component.selectedTarget()).toEqual({ kind: 'tower', id: 't4' });
      fit.mockClear();
      component.onMapFeatureDoubleClick('tower', 't4');
      expect(fly).not.toHaveBeenCalled();
      expect(fit).not.toHaveBeenCalled();
      component.onMapFeatureClick('span', 's1');
      expect(component.selectedTarget()).toEqual({ kind: 'span', id: 's1' });
      component.onMapFeatureDoubleClick('span', 's1');
      expect(fit).toHaveBeenCalledWith(L1_TOWERS);
    });
  });

  describe('FR-014 Right Panel (thay popover)', () => {
    it('FR-027 cột không lặp tiêu đề ở header, có link phường và đúng một nút chi tiết .app-btn-primary', () => {
      const { component, root } = setup();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      component.onMapFeatureClick('tower', 't4');
      render();
      const panel = detailPanelEl(root)!;
      expect(panel.querySelector('.gis-detail-title')).toBeNull();
      expect(text(panel)).toContain('VT04');
      expect(text(panel)).toContain('LN-110-HCM-171');
      expect(text(panel)).toContain('P. Tân Sơn Nhất Mới');
      expect(text(panel)).toContain('Cột thép');
      expect(panel.querySelector('app-entity-link a')?.getAttribute('href')).toBe('/towers?regionId=w2');
      expect(text(panel.querySelector('.gis-status-text'))).toBe('Thông thường');
      expect(text(panel)).not.toMatch(/Lỗi a1|Xử lý:|và \d+ lỗi khác/);
      expect(panel.querySelector('a[href^="/ai-review/"]')).toBeNull();
      const actions = panel.querySelectorAll<HTMLButtonElement>('button.app-btn-primary');
      expect(actions).toHaveLength(1);
      expect(text(actions[0])).toBe('Chi tiết cột');
      actions[0].click();
      expect(navigate).toHaveBeenCalledWith(['/towers', 't4']);
    });

    it('Cột thiếu loại cột → "—", không "N/A"', () => {
      const { component, root } = setup();
      component.onMapFeatureClick('tower', 't1');
      render();
      const body = text(detailPanelEl(root));
      expect(body).toContain('P. Bình Thạnh');
      expect(body).toContain('—');
      expect(body).toContain('Không có lỗi mở');
      expect(body).not.toContain('N/A');
    });

    it.each([
      ['span', 's1', 'VT01–VT02', 'LN-110-HCM-182', '300 m'],
      ['line', 'l1', 'Tuyến 182', '3', '550 m'],
    ] as const)('FR-028 %s có một nút chi tiết đường dây, giữ span query', (kind, id, title, meta1, meta2) => {
      const { component, root } = setup();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      component.onMapFeatureClick(kind, id);
      render();
      const panel = detailPanelEl(root)!;
      expect(panel.querySelector('.gis-detail-title')).toBeNull();
      expect(text(panel)).toContain(title);
      expect(text(panel)).toContain(meta1);
      expect(text(panel)).toContain(meta2);
      expect(text(panel.querySelector('.gis-status-text'))).toBe('Nghiêm trọng');
      expect(text(panel)).not.toMatch(/Zoom vừa tuyến|Xử lý:|Lỗi a3/);
      expect(panel.querySelector('a[href^="/lines"], a[href^="/ai-review"]')).toBeNull();
      const actions = panel.querySelectorAll<HTMLButtonElement>('button.app-btn-primary');
      expect(actions).toHaveLength(1);
      expect(text(actions[0])).toBe('Chi tiết đường dây');
      actions[0].click();
      const extras = kind === 'span' ? { queryParams: { span: id } } : {};
      expect(navigate).toHaveBeenCalledWith(['/lines', 'l1'], extras);
    });

    it('Tuyến không lỗi mở → "Không có lỗi mở"', () => {
      const { component, root } = setup();
      component.onMapFeatureClick('line', 'l3');
      render();
      expect(text(detailPanelEl(root))).toContain('Không có lỗi mở');
    });

    it('chỉ 1 Right Panel; nút đóng và Esc đóng panel', () => {
      const { component, root } = setup();
      component.onMapFeatureClick('tower', 't4');
      component.onMapFeatureClick('span', 's1');
      render();
      expect(root.querySelectorAll('app-gis-detail-panel')).toHaveLength(1);
      root.querySelector<HTMLButtonElement>('app-gis-detail-panel button[aria-label="Đóng"]')!.click();
      render();
      expect(component.selectedTarget()).toBeNull();
      component.onMapFeatureClick('tower', 't4');
      render();
      detailPanelEl(root)!
        .querySelector<HTMLElement>('.gis-detail-panel')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      render();
      expect(component.selectedTarget()).toBeNull();
      expect(detailPanelEl(root)).toBeNull();
    });

    it('Inspector không vào được /lines → không link/nút chi tiết đường dây, mã đường dây là chữ thường', () => {
      const { component, root } = setup({ role: 'Inspector' });
      component.onMapFeatureClick('line', 'l1');
      render();
      let panel = detailPanelEl(root)!;
      expect(panel.querySelector('a[href^="/lines"]')).toBeNull();
      expect(text(panel)).not.toContain('Chi tiết đường dây');
      expect(text(panel)).toContain('LN-110-HCM-182');
      component.onMapFeatureClick('span', 's1');
      render();
      panel = detailPanelEl(root)!;
      expect(panel.querySelector('a[href^="/lines"]')).toBeNull();
      expect(panel.querySelector('a[href="/ai-review/a3"]')).toBeNull();
      expect(buttonByText(panel, 'Chi tiết đường dây')).toBeUndefined();
    });
  });

  it('FR-033 URL mới không có history state vẫn mở selection ở Right Panel (không có tab Điểm nóng)', () => {
    const { component, root, fly } = setup({ query: { sel: 'tower:t4', tab: 'hotspots' } });
    expect(component.selectedTarget()).toEqual({ kind: 'tower', id: 't4' });
    expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    expect(text(root)).not.toContain('Điểm nóng');
    expect(root.querySelectorAll('app-gis-detail-panel [role="tab"]')).toHaveLength(2);
  });

  it('HC-09 chọn rồi pan/zoom tạo push và replace với URL không lộ tâm camera', () => {
    vi.useFakeTimers();
    const { component } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    Object.assign(component, { map: {
      getCenter: () => ({ lng: -170.125, lat: -65.375 }),
      getZoom: () => 15,
      project: () => ({ x: 0, y: 0 }),
      getContainer: () => ({ clientWidth: 800, clientHeight: 600 }),
      remove: vi.fn(),
    } });
    component.onMapFeatureClick('tower', 't4');
    component.onViewportChanged(AROUND_T4, true);
    vi.advanceTimersByTime(200);
    Object.assign(component, { map: null });
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: expect.objectContaining({ sel: 'tower:t4', z: 15 }),
      replaceUrl: false,
    }));
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ replaceUrl: true }));
    for (const [, extras] of navigate.mock.calls) {
      expect(JSON.stringify(extras?.queryParams)).not.toMatch(/tab|lat|lng|-170\.125|-65\.375/);
    }
  });

  describe('FR-018 chip mức lỗi', () => {
    it('4 chip kiểu segmented chung, aria-pressed, không nền đỏ/cam', () => {
      const { component, root } = setup();
      const group = root.querySelector('.gis-chips')!;
      expect(group.classList).toContain('app-segmented');
      expect(group.getAttribute('role')).toBe('group');
      const chips = Array.from(group.querySelectorAll<HTMLButtonElement>('button'));
      expect(chips.map((chip) => text(chip))).toEqual([
        'Tất cả',
        'Nghiêm trọng',
        'Thông thường',
      ]);
      expect(chips[0].getAttribute('aria-pressed')).toBe('true');
      chips[1].click();
      render();
      expect(component.chip()).toBe('emergency');
      expect(chips[1].getAttribute('aria-pressed')).toBe('true');
      expect(chips[0].getAttribute('aria-pressed')).toBe('false');
      for (const chip of chips) {
        expect(chip.className).not.toMatch(/danger|warning|red|orange/);
      }
    });

    it('Nghiêm trọng → ký hiệu chỉ còn phần có lỗi Nghiêm trọng', () => {
      const { component } = setup();
      component.setChip('emergency');
      expect(ids(component.towerFeatures())).toEqual([]);
      expect(ids(component.spanFeatures())).toEqual(['s1']);
      expect(ids(component.regionNodeFeatures())).toEqual(['w1']);
      expect(ids(component.lineLabelFeatures())).toEqual(['l1']);
    });

    it('Chưa xử lý → lỗi mở Pending/InReview; Tất cả hiện lại tài sản bình thường', () => {
      const { component } = setup();
      component.setChip('watch');
      expect(ids(component.towerFeatures())).toEqual(['t4']);
      expect(ids(component.spanFeatures())).toEqual([]);

      component.setChip('all');
      expect(ids(component.towerFeatures())).toHaveLength(6);
    });
  });

  describe('FR-019 deep link', () => {
    it('?tower= → flyTo + Right Panel cột', () => {
      const { component, fly } = setup({ query: { tower: 't4' } });
      expect(component.selectedTarget()).toEqual({ kind: 'tower', id: 't4' });
      expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    });

    it('?line= → fit tuyến + Right Panel đường dây', () => {
      const { component, fit } = setup({ query: { line: 'l1' } });
      expect(component.selectedTarget()).toEqual({ kind: 'line', id: 'l1' });
      expect(fit).toHaveBeenCalledWith(L1_TOWERS);
    });

    it('?span= → flyTo + Right Panel khoảng cột', () => {
      const { component, fly } = setup({ query: { span: 's1' } });
      expect(component.selectedTarget()).toEqual({ kind: 'span', id: 's1' });
      expect(fly).toHaveBeenCalled();
    });

    it('?anomaly= → Right Panel tài sản của lỗi', () => {
      const { component, fly } = setup({ query: { anomaly: 'a1' } });
      expect(component.selectedTarget()).toEqual({ kind: 'tower', id: 't4' });
      expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    });

    it('id không có trong phạm vi → thông báo nhẹ, giữ view ban đầu', () => {
      const { component, fit } = setup({ query: { tower: 'khong-co' } });
      expect(component.selectedTarget()).toBeNull();
      expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('Không tìm thấy'));
      expect(fit).toHaveBeenCalledWith(snapshot().towers.map((tower) => [tower.longitude, tower.latitude]));
    });
  });

  describe('FR-020 thanh chú giải cố định', () => {
    it('7 mục + "Tầng: …"; không nút ẩn; không danh sách tuyến', () => {
      const { component, root } = setup();
      component.onZoomChanged(10);
      render();
      const bar = root.querySelector('.gis-map-frame .gis-legend-bar')!;
      expect(bar).not.toBeNull();
      const content = text(bar);
      for (const item of [
        'Cột',
        'Dây bình thường',
        'Thông thường',
        'Nghiêm trọng',
        'Phường/Xã',
        'Số lộ tuyến',
        'Tầng: Phường/Xã',
      ]) {
        expect(content).toContain(item);
      }
      expect(bar.querySelector('button')).toBeNull();
      expect(content).not.toContain('LN-110');
      component.onZoomChanged(15);
      render();
      expect(text(bar)).toContain('Tầng: Cột');
    });
  });

  describe('FR-021 tìm kiếm', () => {
    it('placeholder, gợi ý ghép; chọn cột → flyTo + Right Panel', () => {
      const { component, root, fly } = setup();
      const input = root.querySelector<HTMLInputElement>('#gis-search')!;
      expect(input.getAttribute('placeholder')).toBe('Tìm theo mã, tên đường dây, mã cột hoặc phường');
      component.setSearchQuery('VT04 171');
      render();
      const results = component.searchResults();
      expect(results.map((item) => item.label)).toEqual([
        'VT04 · LN-110-HCM-171 · P. Tân Sơn Nhất Mới',
      ]);
      expect(root.querySelectorAll('.gis-search-results li')).toHaveLength(1);
      component.selectSearchResult(results[0]);
      expect(component.selectedTarget()).toEqual({ kind: 'tower', id: 't4' });
      expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    });

    it('chọn vùng → fit như bấm nút và mở Right Panel khu vực', () => {
      const { component, fit } = setup();
      component.setSearchQuery('binh thanh');
      const region = component.searchResults().find((item) => item.kind === 'region')!;
      expect(region).toMatchObject({ id: 'w1', label: 'P. Bình Thạnh' });
      fit.mockClear();
      component.selectSearchResult(region);
      expect(fit).toHaveBeenCalledWith([T1, T2]);
      expect(component.selectedTarget()).toEqual({ kind: 'ward', id: 'w1' });
    });
  });

  describe('HC-07 / HC-08 icon và chữ trạng thái', () => {
    it('không emoji, không icon kính lúp', () => {
      const { root } = setup();
      expect(root.innerHTML).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
      expect(root.querySelector('[nztype="search"], [nzType="search"]')).toBeNull();
    });

    it('chữ mức lỗi ngoài bản đồ là chữ màu (status-text), không pill/tag', () => {
      const { component, root } = setup();
      component.onMapFeatureClick('tower', 't4');
      render();
      expect(root.querySelector('.gis-panel-summary')).toBeNull();
      expect(detailPanelEl(root)!.querySelector('.gis-status-text')).not.toBeNull();
      expect(root.querySelector('nz-tag, .ant-tag, .pill, .status-pill')).toBeNull();
    });
  });
});
