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
  closePopover(): void;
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

const P1_TOWERS = [T1, T2, T3, T4];
const L1_TOWERS = [T1, T2, T3];

interface SetupOptions {
  query?: Record<string, string>;
  role?: string;
  data?: GisDataSnapshot;
  dataError?: unknown;
}

describe('GisMonitoring FE-REQ-207-gis-anchor bản chốt', () => {
  let fixture: ComponentFixture<GisMonitoring>;
  let api: {
    spatialQuery: ReturnType<typeof vi.fn>;
    getAllGisData: ReturnType<typeof vi.fn>;
    getRegions: ReturnType<typeof vi.fn>;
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
      getRegions: vi.fn().mockReturnValue(of(REGIONS)),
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

  function popoverEl(root: HTMLElement): HTMLElement | null {
    return root.querySelector<HTMLElement>('.gis-popover[role="dialog"]');
  }

  function openHotspots(root: HTMLElement): void {
    buttonByText(root, 'Điểm nóng')!.click();
    render();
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
      expect(body!.querySelector('.gis-side-panel')).not.toBeNull();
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
        toolbar.querySelector('#gis-filter-province'),
        toolbar.querySelector('.gis-filter-sep'),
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
      expect(text(toolbar.querySelector('.gis-filter-sep'))).toBe('›');
      expect(text(toolbar.querySelector('label[for="gis-filter-province"]'))).toBe('Tỉnh:');
      expect(text(toolbar.querySelector('label[for="gis-filter-ward"]'))).toBe('Phường:');
      expect(text(toolbar.querySelector('#gis-filter-province option'))).toBe('Tất cả');
      expect(text(toolbar.querySelector('#gis-filter-ward option'))).toBe('Tất cả');
      expect(toolbar.querySelector('#gis-filter-province')?.getAttribute('aria-label')).toBe(
        'Tỉnh/Thành',
      );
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
      const select = root.querySelector<HTMLSelectElement>('#gis-filter-province')!;
      select.value = 'p1';
      select.dispatchEvent(new Event('change'));
      render();
      expect(component.provinceFilter()).toBe('p1');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({ administrativeAreaId: 'p1' });
      component.setChip('emergency');
      render();
      buttonByText(root, 'Toàn bộ')!.click();
      render();
      expect(component.provinceFilter()).toBe('');
      expect(component.wardFilter()).toBe('');
      expect(component.chip()).toBe('all');
      expect(api.getAllGisData).toHaveBeenLastCalledWith({});
      expect(fit.mock.calls.at(-1)?.[0]).toHaveLength(6);
    });
  });

  describe('FR-006 bảng trái thu gọn, nhớ trạng thái', () => {
    it('thu gọn → ẩn bảng, hiện "Điểm nóng (N)" trên bản đồ, lưu localStorage; bấm lại → mở', () => {
      const { component, root } = setup();
      expect(component.panelCollapsed()).toBe(false);
      root.querySelector<HTMLButtonElement>('button[aria-label="Thu gọn bảng"]')!.click();
      render();
      expect(component.panelCollapsed()).toBe(true);
      expect(root.querySelector('.gis-side-panel')).toBeNull();
      expect(localStorage.getItem(PANEL_KEY)).toBe('true');
      const reopen = buttonByText(root, 'Điểm nóng (1)');
      expect(reopen).toBeDefined();
      expect(root.querySelector('.gis-map-frame')!.contains(reopen!)).toBe(true);
      reopen!.click();
      render();
      expect(component.panelCollapsed()).toBe(false);
      expect(root.querySelector('.gis-side-panel')).not.toBeNull();
      expect(localStorage.getItem(PANEL_KEY)).toBe('false');
    });

    it('vào lại trang khi đã lưu "true" → bảng vẫn thu gọn', () => {
      localStorage.setItem(PANEL_KEY, 'true');
      const { component, root } = setup();
      expect(component.panelCollapsed()).toBe(true);
      expect(root.querySelector('.gis-side-panel')).toBeNull();
    });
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
      [8, 'Đang xem theo tỉnh/thành — bấm nút tỉnh để xem phường'],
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

  describe('FR-011 view ban đầu', () => {
    it('không deep link → fit theo cột của tỉnh nhiều lỗi Khẩn cấp nhất (TP.HCM)', () => {
      const { fit } = setup();
      const first = fit.mock.calls.find((call) => call[0].length > 0)?.[0];
      expect(first).toEqual(P1_TOWERS);
    });
  });

  describe('FR-012 thuộc tính ký hiệu', () => {
    it('cột: thường trắng viền tím; Cần theo dõi cam viền tối 1.5; to hơn', () => {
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

    it('cột Khẩn cấp: nền đỏ + vòng trắng (vòng tối ở layer -ring); to nhất', () => {
      const data = snapshot();
      const { component } = setup({
        data: {
          ...data,
          anomalies: [
            ...data.anomalies,
            anomaly('a9', 'Tower', 't2', 4.5, 'Pending', '2026-12-04T00:00:00Z', T2),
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

    it('nút Tỉnh/Phường: ảnh theo loại + mức, chữ viết tắt, tooltip tên đầy đủ + đếm lỗi', () => {
      const { component } = setup();
      const nodes = component.regionNodeFeatures();
      expect(props(nodes, 'p1')).toMatchObject({
        level: 'province',
        icon: 'gis-province-emergency',
        label: 'HCM',
        tooltip: 'Thành phố Hồ Chí Minh · 1 khẩn cấp · 2 cần theo dõi',
      });
      expect(props(nodes, 'w1')).toMatchObject({
        level: 'ward',
        icon: 'gis-ward-emergency',
        label: 'BT',
      });
      expect(props(nodes, 'w2')).toMatchObject({
        level: 'ward',
        icon: 'gis-ward-watch',
        label: 'TSNM',
      });
      expect(props(nodes, 'w3')).toMatchObject({
        level: 'province',
        icon: 'gis-province-none',
        tooltip: 'Xã Long Hòa · Không có lỗi mở',
      });
      expect(Number(props(nodes, 'p1')['sortKey'])).toBeLessThan(
        Number(props(nodes, 'p2')['sortKey']),
      );
      expect(nodes.features.some((item) => item.properties?.['id'] === 'w4')).toBe(false);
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
        ['province', 'p1', 'Thành phố Hồ Chí Minh · 1 khẩn cấp · 2 cần theo dõi'],
        ['ward', 'w2', 'Phường Tân Sơn Nhất Mới · 0 khẩn cấp · 2 cần theo dõi'],
        ['line', 'l1', 'LN-110-HCM-182 · Tuyến 182 · 3 cột'],
        ['span', 's1', 'VT01–VT02 · Khẩn cấp · Lỗi a3'],
        ['tower', 't4', 'VT04 · LN-110-HCM-171 · Cần theo dõi'],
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

    it('bấm nút Tỉnh → fit cột của tỉnh + ô Tỉnh đổi; không mở popover', () => {
      const { component, fit } = setup();
      fit.mockClear();
      component.onMapFeatureClick('province', 'p1');
      expect(fit).toHaveBeenCalledWith(P1_TOWERS);
      expect(component.provinceFilter()).toBe('p1');
      expect(component.popover()).toBeNull();
    });

    it('bấm nút Phường → fit cột của phường + ô Phường đổi', () => {
      const { component, fit } = setup();
      fit.mockClear();
      component.onMapFeatureClick('ward', 'w1');
      expect(fit).toHaveBeenCalledWith([T1, T2]);
      expect(component.wardFilter()).toBe('w1');
      expect(component.provinceFilter()).toBe('p1');
    });

    it('bấm thẻ số lộ → popover Tuyến; bấm đúp → fit tuyến', () => {
      const { component, fit } = setup();
      component.onMapFeatureClick('line', 'l1');
      expect(component.popover()).toEqual({ kind: 'line', id: 'l1' });
      fit.mockClear();
      component.onMapFeatureDoubleClick('line', 'l1');
      expect(fit).toHaveBeenCalledWith(L1_TOWERS);
    });

    it('FR-032 dblclick chỉ fit tuyến của khoảng cột, không zoom riêng cho cột', () => {
      const { component, fit, fly } = setup();
      component.onMapFeatureClick('tower', 't4');
      expect(component.popover()).toEqual({ kind: 'tower', id: 't4' });
      fit.mockClear();
      component.onMapFeatureDoubleClick('tower', 't4');
      expect(fly).not.toHaveBeenCalled();
      expect(fit).not.toHaveBeenCalled();
      component.onMapFeatureClick('span', 's1');
      expect(component.popover()).toEqual({ kind: 'span', id: 's1' });
      component.onMapFeatureDoubleClick('span', 's1');
      expect(fit).toHaveBeenCalledWith(L1_TOWERS);
    });
  });

  describe('FR-014 popover', () => {
    it('FR-027 cột có tiêu đề thường, link phường và đúng một nút chi tiết', () => {
      const { component, root } = setup();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      component.onMapFeatureClick('tower', 't4');
      render();
      const pop = popoverEl(root)!;
      const title = pop.querySelector('.gis-popover-title');
      expect(text(title)).toBe('Cột VT04 · LN-110-HCM-171');
      expect(title?.querySelector('a')).toBeNull();
      expect(text(pop)).toContain('P. Tân Sơn Nhất Mới · Cột thép');
      expect(pop.querySelector('app-entity-link a')?.getAttribute('href')).toBe('/towers?regionId=w2');
      expect(text(pop.querySelector('.gis-status-text'))).toBe('Cần theo dõi');
      expect(text(pop)).not.toMatch(/Lỗi a1|Xử lý:|và \d+ lỗi khác/);
      expect(pop.querySelector('a[href^="/ai-review/"]')).toBeNull();
      const actions = pop.querySelectorAll<HTMLButtonElement>('button[nz-button]');
      expect(actions).toHaveLength(1);
      expect(text(actions[0])).toBe('Xem chi tiết cột');
      actions[0].click();
      expect(navigate).toHaveBeenCalledWith(['/towers', 't4']);
    });

    it('Cột thiếu loại cột → "—", không "N/A"', () => {
      const { component, root } = setup();
      component.onMapFeatureClick('tower', 't1');
      render();
      const body = text(popoverEl(root));
      expect(body).toContain('P. Bình Thạnh · —');
      expect(body).toContain('Không có lỗi mở');
      expect(body).not.toContain('N/A');
    });

    it.each([
      ['span', 's1', 'Khoảng cột VT01–VT02', 'LN-110-HCM-182 · dài 300 m'],
      ['line', 'l1', 'LN-110-HCM-182 · Tuyến 182', '3 cột · 550 m'],
    ] as const)('FR-028 %s có một nút chi tiết tuyến, giữ span query', (kind, id, title, metadata) => {
      const { component, root } = setup();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      component.onMapFeatureClick(kind, id);
      render();
      const pop = popoverEl(root)!;
      expect(text(pop.querySelector('.gis-popover-title'))).toBe(title);
      expect(text(pop)).toContain(metadata);
      expect(text(pop.querySelector('.gis-status-text'))).toBe('Khẩn cấp');
      expect(text(pop)).not.toMatch(/Zoom vừa tuyến|Xử lý:|Lỗi a3/);
      expect(pop.querySelector('a[href^="/lines"], a[href^="/ai-review"]')).toBeNull();
      const actions = pop.querySelectorAll<HTMLButtonElement>('button[nz-button]');
      expect(actions).toHaveLength(1);
      expect(text(actions[0])).toBe('Xem chi tiết tuyến');
      actions[0].click();
      const extras = kind === 'span' ? { queryParams: { span: id } } : {};
      expect(navigate).toHaveBeenCalledWith(['/lines', 'l1'], extras);
    });

    it('Tuyến không lỗi mở → "Không có lỗi mở"', () => {
      const { component, root } = setup();
      component.onMapFeatureClick('line', 'l3');
      render();
      expect(text(popoverEl(root))).toContain('Không có lỗi mở');
    });

    it('chỉ 1 popover; nút đóng và Esc đóng popover', () => {
      const { component, root } = setup();
      component.onMapFeatureClick('tower', 't4');
      component.onMapFeatureClick('span', 's1');
      render();
      expect(root.querySelectorAll('.gis-popover')).toHaveLength(1);
      root.querySelector<HTMLButtonElement>('.gis-popover button[aria-label="Đóng"]')!.click();
      render();
      expect(component.popover()).toBeNull();
      component.onMapFeatureClick('tower', 't4');
      render();
      popoverEl(root)!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      render();
      expect(component.popover()).toBeNull();
      expect(popoverEl(root)).toBeNull();
    });

    it('Inspector không vào được /lines → không link/nút chi tiết tuyến, mã tuyến là chữ thường', () => {
      const { component, root } = setup({ role: 'Inspector' });
      component.onMapFeatureClick('line', 'l1');
      render();
      let pop = popoverEl(root)!;
      expect(pop.querySelector('a[href^="/lines"]')).toBeNull();
      expect(text(pop)).not.toContain('Xem chi tiết tuyến');
      expect(text(pop)).toContain('LN-110-HCM-182');
      component.onMapFeatureClick('span', 's1');
      render();
      pop = popoverEl(root)!;
      expect(pop.querySelector('a[href^="/lines"]')).toBeNull();
      expect(pop.querySelector('a[href="/ai-review/a3"]')).toBeNull();
      expect(buttonByText(pop, 'Xem chi tiết tuyến')).toBeUndefined();
    });
  });

  describe('FR-015 / FR-016 bảng Điểm nóng', () => {
    it('đầu bảng "TRONG KHUNG NHÌN" + đếm; dòng sắp Khẩn cấp → chưa thẩm định → mới nhất', () => {
      const { root } = setup();
      openHotspots(root);
      const panel = root.querySelector('.gis-side-panel')!;
      expect(text(panel)).toContain('TRONG KHUNG NHÌN');
      expect(text(panel.querySelector('.gis-panel-summary'))).toBe('1 khẩn cấp · 2 cần theo dõi');
      const rows = Array.from(panel.querySelectorAll('.gis-hotspot-row'));
      expect(rows).toHaveLength(3);
      expect(text(rows[0])).toContain('VT01–VT02 · HCM-182');
      expect(text(rows[0])).toContain('Lỗi a3');
      expect(text(rows[0])).toContain('P. Bình Thạnh · Đã xác nhận');
      expect(text(rows[1])).toContain('VT04 · HCM-171');
      expect(text(rows[1])).toContain('Lỗi a5');
      expect(text(rows[2])).toContain('Lỗi a1');
      expect(rows[0].querySelector('a[href="/ai-review/a3"]')).not.toBeNull();
    });

    it('bấm thân dòng → flyTo (zoom ≥ 15) + popover tài sản', () => {
      const { component, root, fly } = setup();
      openHotspots(root);
      root.querySelector<HTMLButtonElement>('.gis-hotspot-row .gis-hotspot-main')!.click();
      render();
      expect(fly).toHaveBeenLastCalledWith(S1_ANCHOR, GIS_FOCUS_ZOOM);
      expect(component.popover()).toEqual({ kind: 'span', id: 's1' });
    });

    it('moveend cập nhật sau debounce 200 ms theo bbox', () => {
      vi.useFakeTimers();
      const { component, root } = setup();
      component.onViewportChanged(AROUND_T4);
      vi.advanceTimersByTime(199);
      expect(component.hotspots()).toHaveLength(3);
      vi.advanceTimersByTime(1);
      expect(component.hotspots().map((row) => row.anomalyId)).toEqual(['a5', 'a1']);
      render();
      expect(text(root.querySelector('.gis-panel-summary'))).toBe('0 khẩn cấp · 2 cần theo dõi');
    });

    it('rỗng → "Không có lỗi đang mở trong khung nhìn"', () => {
      vi.useFakeTimers();
      const { component, root } = setup();
      openHotspots(root);
      component.setChip('emergency');
      component.onViewportChanged(AROUND_T4);
      vi.advanceTimersByTime(200);
      render();
      expect(root.querySelectorAll('.gis-hotspot-row')).toHaveLength(0);
      expect(text(root.querySelector('.gis-hotspots-empty'))).toBe(
        'Không có lỗi đang mở trong khung nhìn',
      );
    });
  });

  it('FR-029 Khu vực & tuyến đứng trước và được chọn mặc định', () => {
    const { root } = setup();
    const tabs = Array.from(root.querySelectorAll('[role="tab"]'));
    expect(tabs.map(text)).toEqual(['Khu vực & tuyến', 'Điểm nóng']);
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false']);
  });

  it('FR-030 nhãn phân cấp trong bảng trái không có mũi tên', () => {
    const { component, root } = setup();
    component.onZoomChanged(10);
    render();
    const rows = root.querySelectorAll('.gis-area-row');
    expect(rows.length).toBeGreaterThan(0);
    expect(Array.from(rows).map(text).join(' ')).not.toMatch(/[→›>]/);
  });

  it('FR-033 URL mới không có history state vẫn mở đúng selection và tab', () => {
    const { component, root, fly } = setup({ query: { sel: 'tower:t4', tab: 'hotspots' } });
    expect(component.popover()).toEqual({ kind: 'tower', id: 't4' });
    expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    expect(root.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe('Điểm nóng');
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
      queryParams: expect.objectContaining({ sel: 'tower:t4', tab: 'areas', z: 15 }),
      replaceUrl: false,
    }));
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ replaceUrl: true }));
    for (const [, extras] of navigate.mock.calls) {
      expect(JSON.stringify(extras?.queryParams)).not.toMatch(/lat|lng|-170\.125|-65\.375/);
    }
  });

  describe('FR-017 tab Khu vực & tuyến', () => {
    function openAreas(root: HTMLElement): void {
      const tab = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
        (item) => text(item) === 'Khu vực & tuyến',
      );
      expect(tab).toBeDefined();
      tab!.click();
      render();
    }

    it('tầng Phường: viết tắt ↔ tên, sắp theo mức rồi tên, viền theo mức; bấm = như bấm nút', () => {
      const { component, root, fit } = setup();
      component.onZoomChanged(10);
      openAreas(root);
      const rows = Array.from(root.querySelectorAll('.gis-area-row'));
      expect(rows).toHaveLength(2);
      expect(text(rows[0].querySelector('.gis-area-abbr'))).toBe('BT');
      expect(text(rows[0])).toContain('Phường Bình Thạnh');
      expect(rows[0].querySelector('.gis-area-abbr')!.classList).toContain('grade-emergency');
      expect(text(rows[1].querySelector('.gis-area-abbr'))).toBe('TSNM');
      expect(rows[1].querySelector('.gis-area-abbr')!.classList).toContain('grade-watch');
      expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/towers?regionId=w1');
      fit.mockClear();
      rows[1].querySelector<HTMLButtonElement>('button.gis-area-abbr')!.click();
      expect(component.wardFilter()).toBe('w2');
      expect(fit).toHaveBeenCalledWith([T3, T4]);
    });

    it('tầng Tuyến: số lộ ↔ mã · tên; tầng Tỉnh: tỉnh', () => {
      const { component, root } = setup();
      openAreas(root);
      component.onZoomChanged(13);
      render();
      const lineRows = Array.from(root.querySelectorAll('.gis-area-row'));
      expect(text(lineRows[0].querySelector('.gis-area-abbr'))).toBe('182');
      expect(text(lineRows[0])).toContain('LN-110-HCM-182 · Tuyến 182');
      expect(lineRows[0].querySelector('a')?.getAttribute('href')).toBe('/lines/l1');
      component.onZoomChanged(8);
      render();
      const provinceRows = Array.from(root.querySelectorAll('.gis-area-row'));
      expect(text(provinceRows[0].querySelector('.gis-area-abbr'))).toBe('HCM');
      expect(text(provinceRows[0])).toContain('Thành phố Hồ Chí Minh');
    });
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
        'Khẩn cấp',
        'Cần theo dõi',
        'Chưa xử lý',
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

    it('Khẩn cấp → ký hiệu chỉ còn phần có lỗi Khẩn cấp', () => {
      const { component } = setup();
      component.setChip('emergency');
      expect(ids(component.towerFeatures())).toEqual([]);
      expect(ids(component.spanFeatures())).toEqual(['s1']);
      expect(ids(component.regionNodeFeatures())).toEqual(['p1', 'w1']);
      expect(ids(component.lineLabelFeatures())).toEqual(['l1']);
    });

    it('Chưa xử lý → lỗi mở Pending/InReview; Tất cả hiện lại tài sản bình thường', () => {
      const { component } = setup();
      component.setChip('unprocessed');
      expect(ids(component.towerFeatures())).toEqual(['t4']);
      expect(ids(component.spanFeatures())).toEqual([]);
      expect(component.hotspots().map((row) => row.anomalyId)).toEqual(['a5', 'a1']);
      component.setChip('all');
      expect(ids(component.towerFeatures())).toHaveLength(6);
    });
  });

  describe('FR-019 deep link', () => {
    it('?tower= → flyTo + popover cột', () => {
      const { component, fly } = setup({ query: { tower: 't4' } });
      expect(component.popover()).toEqual({ kind: 'tower', id: 't4' });
      expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    });

    it('?line= → fit tuyến + popover tuyến', () => {
      const { component, fit } = setup({ query: { line: 'l1' } });
      expect(component.popover()).toEqual({ kind: 'line', id: 'l1' });
      expect(fit).toHaveBeenCalledWith(L1_TOWERS);
    });

    it('?span= → flyTo + popover khoảng cột', () => {
      const { component, fly } = setup({ query: { span: 's1' } });
      expect(component.popover()).toEqual({ kind: 'span', id: 's1' });
      expect(fly).toHaveBeenCalled();
    });

    it('?anomaly= → popover tài sản của lỗi', () => {
      const { component, fly } = setup({ query: { anomaly: 'a1' } });
      expect(component.popover()).toEqual({ kind: 'tower', id: 't4' });
      expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    });

    it('id không có trong phạm vi → thông báo nhẹ, giữ view ban đầu', () => {
      const { component, fit } = setup({ query: { tower: 'khong-co' } });
      expect(component.popover()).toBeNull();
      expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('Không tìm thấy'));
      expect(fit).toHaveBeenCalledWith(P1_TOWERS);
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
        'Cần theo dõi',
        'Khẩn cấp',
        'Tỉnh/Thành',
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
    it('placeholder, gợi ý ghép; chọn cột → flyTo + popover', () => {
      const { component, root, fly } = setup();
      const input = root.querySelector<HTMLInputElement>('#gis-search')!;
      expect(input.getAttribute('placeholder')).toBe('Tìm mã cột, tuyến, phường…');
      component.setSearchQuery('VT04 171');
      render();
      const results = component.searchResults();
      expect(results.map((item) => item.label)).toEqual([
        'VT04 · LN-110-HCM-171 · P. Tân Sơn Nhất Mới',
      ]);
      expect(root.querySelectorAll('.gis-search-results li')).toHaveLength(1);
      component.selectSearchResult(results[0]);
      expect(component.popover()).toEqual({ kind: 'tower', id: 't4' });
      expect(fly).toHaveBeenCalledWith(T4, GIS_FOCUS_ZOOM);
    });

    it('chọn vùng → fit như bấm nút, không popover', () => {
      const { component, fit } = setup();
      component.setSearchQuery('binh thanh');
      const region = component.searchResults().find((item) => item.kind === 'region')!;
      expect(region).toMatchObject({ id: 'w1', label: 'P. Bình Thạnh' });
      fit.mockClear();
      component.selectSearchResult(region);
      expect(fit).toHaveBeenCalledWith([T1, T2]);
      expect(component.popover()).toBeNull();
    });
  });

  describe('FR-025 entity-link trong bảng Điểm nóng', () => {
    it('mã lỗi trong dòng là app-entity-link', () => {
      const { root } = setup();
      openHotspots(root);
      expect(root.querySelectorAll('.gis-hotspot-row app-entity-link').length).toBeGreaterThan(0);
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
      expect(root.querySelector('.gis-panel-summary .gis-status-text')).not.toBeNull();
      expect(popoverEl(root)!.querySelector('.gis-status-text')).not.toBeNull();
      expect(root.querySelector('nz-tag, .ant-tag, .pill, .status-pill')).toBeNull();
    });
  });
});
