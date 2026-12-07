import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { Location } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { GeoJSONSource, Map as MapLibreMap, MapMouseEvent, PointLike } from 'maplibre-gl';
import {
  CloseOutline,
  LeftOutline,
  MinusOutline,
  PlusOutline,
  RightOutline,
} from '@ant-design/icons-angular/icons';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { finalize, type Subscription } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import type { RegionLookup } from '../../../../models/assets.models';
import {
  buildGisMapLayers,
  buildGisSymbolImages,
  GIS_FOCUS_ZOOM,
  GIS_SOURCE_IDS,
  GisZoomBand,
  zoomBandFor,
} from '../../../../shared/gis/gis-style';
import {
  countOutsideCoverage,
  createLocalGisMap,
  DEFAULT_LOCAL_MAP_ZOOM,
  filterValidCoordinates,
  fitLocalGisBounds,
  localCoverageMaxBounds,
  LocalMapMode,
} from '../../../../shared/gis/local-gis';
import { AnomalyHistoryService } from '../../../analyst-review/data-access/anomaly-history.service';
import { GisLegendBar } from '../../components/gis-legend-bar/gis-legend-bar';
import { GisPopover } from '../../components/gis-popover/gis-popover';
import { GisSidePanel, GisSideTab } from '../../components/gis-side-panel/gis-side-panel';
import { GisToolbar } from '../../components/gis-toolbar/gis-toolbar';
import {
  GisAlert,
  GisAnomalyFeature,
  GisApi,
  GisDataSnapshot,
  GisLine,
  GisSpan,
  GisTower,
} from '../../data-access/gis-api';
import {
  anomalyAssetType,
  buildGisHierarchy,
  buildHotspots,
  countHotspots,
  GIS_VIEWPORT_DEBOUNCE_MS,
  GisBBox,
  GisChip,
  GisHierarchy,
  GisHierarchyInput,
  GisHotspot,
  GisRegionNode,
  GisSearchResult,
  isOpenAnomalyStatus,
  pickInitialProvince,
  provinceOptions,
  searchGisAssets,
  wardOptions,
} from '../../data-access/gis-hierarchy';
import {
  buildAreaRows,
  buildLineLabelFeatures,
  buildPopoverView,
  buildRegionNodeFeatures,
  buildSpanFeatures,
  buildTowerFeatures,
  chipAssets,
  GisAreaRow,
  GisCoordinate,
  GisMapKind,
  GisMapTarget,
  GisTooltipLookup,
  mapTooltip,
  targetCoordinate,
} from '../../data-access/gis-map-view';

/**
 * FE-REQ-207-gis-anchor — trang /gis toàn màn hình: thanh công cụ → (bảng trái + bản đồ).
 * Dữ liệu = đúng `GET /gis/infrastructure` + `GET /regions` theo phạm vi user (HC-05); không log tọa độ (HC-02).
 * Bản đồ chỉ dùng nền local qua `shared/gis/local-gis` (C-01).
 */

const FIT_PADDING_PX = 48;
const FIT_MAX_ZOOM = 15;
const GIS_CAMERA_DURATION_MS = 700;
const GIS_PANEL_FIT_INSET_PX = 32;
const GIS_ZOOM_STEP = 1;
const HTTP_FORBIDDEN = 403;
const REGIONS_LOAD_ERROR = 'Không tải được khu vực';
const DATA_FORBIDDEN = '403 — Bạn không có quyền xem dữ liệu GIS.';
const DATA_LOAD_ERROR = 'Không thể tải dữ liệu GIS. Vui lòng thử lại.';
/** FR-006: nhớ trạng thái thu gọn bảng trái giữa các lần vào trang. */
const PANEL_STORAGE_KEY = 'uavpms.gis.panelCollapsed';
/** Khoảng cách popover với điểm neo và mép khung bản đồ. */
const POPOVER_OFFSET_PX = 14;
const POPOVER_WIDTH_PX = 300;
const FRAME_MARGIN_PX = 8;

const LAYER_IDS = {
  province: `${GIS_SOURCE_IDS.nodes}-province`,
  ward: `${GIS_SOURCE_IDS.nodes}-ward`,
  badge: `${GIS_SOURCE_IDS.badges}-badges`,
  tower: `${GIS_SOURCE_IDS.towers}-points`,
  span: `${GIS_SOURCE_IDS.spans}-hit`,
} as const;
/** Thứ tự ưu tiên khi trùng điểm bấm: nút vùng → thẻ số lộ → cột → dây. */
const INTERACTIVE_LAYERS: readonly { readonly id: string; readonly kind: GisMapKind }[] = [
  { id: LAYER_IDS.province, kind: 'province' },
  { id: LAYER_IDS.ward, kind: 'ward' },
  { id: LAYER_IDS.badge, kind: 'line' },
  { id: LAYER_IDS.tower, kind: 'tower' },
  { id: LAYER_IDS.span, kind: 'span' },
];

const ZOOM_HINTS: Readonly<Record<GisZoomBand, string>> = {
  province: 'Đang xem theo tỉnh/thành — bấm nút tỉnh để xem phường',
  ward: 'Đang xem theo phường — bấm nút phường để xem tuyến',
  line: 'Đang xem tuyến — bấm thẻ số lộ để xem thông tin',
  tower: 'Đang xem cột — bấm cột hoặc dây để xem lỗi',
};
const BAND_LABELS: Readonly<Record<GisZoomBand, string>> = {
  province: 'Tỉnh/Thành',
  ward: 'Phường/Xã',
  line: 'Tuyến',
  tower: 'Cột',
};

type DeepLinkKey = 'tower' | 'line' | 'span' | 'anomaly' | 'region';
const DEEP_LINK_KEYS: readonly DeepLinkKey[] = ['tower', 'line', 'span', 'anomaly', 'region'];
const DEEP_LINK_NOUNS: Readonly<Record<DeepLinkKey, string>> = {
  tower: 'cột',
  line: 'tuyến',
  span: 'khoảng cột',
  anomaly: 'lỗi',
  region: 'khu vực',
};

interface GisHistoryView {
  readonly center: [number, number];
  readonly zoom: number;
  readonly province: string;
  readonly ward: string;
}

function readHistoryView(state: unknown): GisHistoryView | null {
  if (!state || typeof state !== 'object' || !('gisView' in state)) return null;
  const view = state.gisView;
  if (!view || typeof view !== 'object' || !('center' in view) || !('zoom' in view)) return null;
  const { center, zoom } = view;
  if (!Array.isArray(center) || center.length !== 2 || !center.every(Number.isFinite)) return null;
  if (typeof zoom !== 'number' || !Number.isFinite(zoom)) return null;
  const province = 'province' in view && typeof view.province === 'string' ? view.province : '';
  const ward = 'ward' in view && typeof view.ward === 'string' ? view.ward : '';
  return { center: [center[0], center[1]], zoom, province, ward };
}

/** Sau khi tải xong: view ban đầu (FR-011), căn theo cột đang hiện, hoặc giữ nguyên camera. */
type AfterLoad = 'initial' | 'visible' | 'none';

interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

const EMPTY_POINTS: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] };

function httpStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('status' in error)) return null;
  const status = (error as { status: unknown }).status;
  return typeof status === 'number' ? status : null;
}

function readPanelCollapsed(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return localStorage.getItem(PANEL_STORAGE_KEY) === 'true';
}

@Component({
  selector: 'app-gis-monitoring',
  imports: [GisToolbar, GisSidePanel, GisPopover, GisLegendBar, NzIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gis-monitoring.html',
  styleUrl: './gis-monitoring.scss',
  host: { class: 'gis-monitoring-page' },
  // HC-07: chỉ 5 icon chức năng (đóng, thu gọn/mở bảng, phóng to/thu nhỏ) — đăng ký tại trang để dùng được độc lập.
  providers: [
    provideNzIconsPatch([CloseOutline, LeftOutline, RightOutline, PlusOutline, MinusOutline]),
  ],
})
export class GisMonitoring implements OnInit, AfterViewInit, OnDestroy {
  private readonly gisApi = inject(GisApi);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly anomalyHistory = inject(AnomalyHistoryService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mapContainer = viewChild<ElementRef<HTMLDivElement>>('mapContainer');
  private map: MapLibreMap | null = null;
  /** Camera yêu cầu trước khi bản đồ sẵn sàng (dữ liệu về trước `load`). */
  private pendingCamera: ((map: MapLibreMap) => void) | null = null;
  private gisRequest?: Subscription;
  private historySelection: string | null = null;
  private restoringView = false;
  private viewportTimer: ReturnType<typeof setTimeout> | null = null;
  private dataLoaded = false;
  private regionsSettled = false;
  private initialViewDone = false;

  // ── Dữ liệu BE ──────────────────────────────────────────────
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly towers = signal<readonly GisTower[]>([]);
  protected readonly lines = signal<readonly GisLine[]>([]);
  protected readonly spans = signal<readonly GisSpan[]>([]);
  private readonly rawAnomalies = signal<readonly GisAnomalyFeature[]>([]);
  protected readonly alerts = signal<readonly GisAlert[]>([]);
  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly regionsError = signal('');
  /** Cột của lần tải toàn phạm vi: giữ danh sách Tỉnh/Phường không co lại sau khi lọc 1 vùng. */
  private readonly fullScopeTowers = signal<readonly GisTower[]>([]);
  private fullScopeSpans: readonly GisSpan[] = [];

  // ── Lọc ─────────────────────────────────────────────────────
  /** Vùng gửi lên BE (`administrativeAreaId`): phường nếu đã chọn, không thì tỉnh. */
  protected readonly regionFilter = signal('');
  protected readonly provinceFilter = signal('');
  protected readonly wardFilter = signal('');
  /** Lọc 1 tuyến trên dữ liệu đã tải (FE-REQ-206; ô chọn Tuyến đã bỏ theo Q-D). */
  protected readonly selectedLineId = signal('');
  protected readonly chip = signal<GisChip>('all');

  // ── Trạng thái bản đồ / giao diện ───────────────────────────
  protected readonly mapMode = signal<LocalMapMode>('pmtiles');
  protected readonly mapZoom = signal(DEFAULT_LOCAL_MAP_ZOOM);
  private readonly viewBBox = signal<GisBBox | null>(null);
  protected readonly panelCollapsed = signal(readPanelCollapsed());
  protected readonly sideTab = signal<GisSideTab>('areas');
  protected readonly popover = signal<GisMapTarget | null>(null);
  protected readonly popoverPoint = signal<ScreenPoint | null>(null);
  private readonly hoverTarget = signal<GisMapTarget | null>(null);
  protected readonly tooltipPoint = signal<ScreenPoint | null>(null);
  protected readonly searchQuery = signal('');
  protected readonly searchOpen = signal(false);

  // ── Dẫn xuất ────────────────────────────────────────────────
  /** FR-001: trạng thái sau ghi đè thẩm định cục bộ (AnomalyHistoryService). */
  private readonly anomalies = computed<readonly GisAnomalyFeature[]>(() =>
    this.rawAnomalies().map((anomaly) => {
      const review =
        this.anomalyHistory.getReview(anomaly.anomalyId) ??
        this.anomalyHistory.getReview(anomaly.id);
      return review ? { ...anomaly, status: review.validationStatus } : anomaly;
    }),
  );
  private readonly hierarchyInput = computed<GisHierarchyInput>(() => ({
    towers: this.towers(),
    lines: this.lines(),
    spans: this.spans(),
    anomalies: this.anomalies(),
    regions: this.regions(),
    isOpen: (anomaly) => isOpenAnomalyStatus(anomaly.status),
  }));
  private readonly hierarchy = computed<GisHierarchy>(() =>
    buildGisHierarchy(this.hierarchyInput()),
  );
  private readonly optionsHierarchy = computed<GisHierarchy>(() =>
    buildGisHierarchy({
      towers: this.fullScopeTowers(),
      lines: [],
      spans: [],
      anomalies: [],
      regions: this.regions(),
      isOpen: () => false,
    }),
  );
  private readonly lookup = computed<GisTooltipLookup>(() => ({
    input: this.hierarchyInput(),
    hierarchy: this.hierarchy(),
    towers: new Map(this.towers().map((tower) => [tower.id, tower])),
    spans: new Map(this.spans().map((span) => [span.id, span])),
    lineCodes: new Map(this.lines().map((line) => [line.id, line.lineCode])),
  }));
  private readonly chipAssets = computed(() => chipAssets(this.hierarchyInput(), this.chip()));

  protected readonly provinceOptions = computed(() => provinceOptions(this.optionsHierarchy()));
  protected readonly wardOptions = computed(() =>
    wardOptions(this.optionsHierarchy(), this.provinceFilter()),
  );
  protected readonly lineOptions = computed(() => {
    const regionId = this.regionFilter();
    const node = regionId ? this.regionNode(regionId) : undefined;
    const list = this.lines().filter((line) => {
      if (!regionId) return true;
      return node ? node.lineIds.includes(line.id) : line.regionId === regionId;
    });
    return [...list].sort((a, b) => a.lineCode.localeCompare(b.lineCode, 'vi'));
  });

  protected readonly visibleTowers = computed(() => {
    const regionId = this.regionFilter();
    const lineId = this.selectedLineId();
    let list = this.towers();
    if (regionId) list = list.filter((tower) => this.towerInRegion(tower, regionId));
    if (lineId) list = list.filter((tower) => tower.transmissionLineId === lineId);
    return list;
  });
  private readonly drawableTowers = computed(() =>
    filterValidCoordinates(this.visibleTowers(), (tower) => ({
      latitude: tower.latitude,
      longitude: tower.longitude,
    })),
  );
  private readonly visibleSpans = computed(() => {
    const lineId = this.selectedLineId();
    if (!lineId) return this.spans();
    return this.spans().filter((span) => span.transmissionLineId === lineId);
  });
  /** Khung căn theo đúng các cột đang hiện (toàn phạm vi, vùng hoặc tuyến đã chọn). */
  protected readonly fitCoordinates = computed<readonly GisCoordinate[]>(() =>
    this.drawableTowers().map((tower) => [tower.longitude, tower.latitude] as const),
  );
  /** FE-REQ-206 FR-002: điểm ngoài vùng phủ PMTiles vẫn vẽ; chỉ báo số lượng. */
  protected readonly outsideCoverageCount = computed(() =>
    countOutsideCoverage(this.visibleTowers()),
  );

  protected readonly towerFeatures = computed(() =>
    buildTowerFeatures(this.drawableTowers(), this.hierarchy().towerLevels, this.chipAssets()),
  );
  protected readonly spanFeatures = computed(() =>
    buildSpanFeatures(this.visibleSpans(), this.hierarchy().spanLevels, this.chipAssets()),
  );
  protected readonly regionNodeFeatures = computed(() =>
    buildRegionNodeFeatures(this.hierarchy(), this.chipAssets()),
  );
  protected readonly lineLabelFeatures = computed(() => {
    const lineId = this.selectedLineId();
    const lines = this.hierarchy().lines.filter((line) => !lineId || line.id === lineId);
    return buildLineLabelFeatures(lines, this.chipAssets());
  });
  /** Quầng sáng (FR-012): đối tượng đang rê chuột, không thì đối tượng đang mở popover. */
  private readonly haloFeatures = computed<FeatureCollection<Point | LineString>>(() =>
    this.haloFor(this.hoverTarget() ?? this.popover()),
  );

  protected readonly zoomBand = computed(() => zoomBandFor(this.mapZoom()));
  protected readonly zoomHint = computed(() => ZOOM_HINTS[this.zoomBand()]);
  protected readonly bandLabel = computed(() => BAND_LABELS[this.zoomBand()]);
  protected readonly tooltip = computed(() => {
    const target = this.hoverTarget();
    return target ? mapTooltip(target, this.lookup()) : null;
  });
  protected readonly popoverView = computed(() => {
    const target = this.popover();
    return target ? buildPopoverView(target, this.lookup()) : null;
  });

  protected readonly hotspots = computed<readonly GisHotspot[]>(() =>
    buildHotspots(this.hierarchyInput(), this.hierarchy(), this.viewBBox(), this.chip()),
  );
  protected readonly hotspotCounts = computed(() => countHotspots(this.hotspots()));
  protected readonly areaRows = computed<readonly GisAreaRow[]>(() =>
    buildAreaRows(this.zoomBand(), this.hierarchy(), this.chipAssets(), this.viewBBox()),
  );
  protected readonly searchResults = computed<readonly GisSearchResult[]>(() =>
    searchGisAssets(this.searchQuery(), this.hierarchyInput(), this.hierarchy()),
  );

  /** FR-007: thẻ thống kê giữ chỉ số cũ. */
  protected readonly towerCount = computed(() => this.visibleTowers().length);
  protected readonly openAnomalyCount = computed(
    () => this.anomalies().filter((anomaly) => isOpenAnomalyStatus(anomaly.status)).length,
  );
  /** `GET /gis/infrastructure` chỉ trả cảnh báo còn Active. */
  protected readonly activeAlertCount = computed(() => this.alerts().length);

  constructor() {
    // Đồng bộ GeoJSON lên MapLibre mỗi khi dữ liệu / lọc / quầng sáng đổi.
    effect(() => {
      const data = {
        halo: this.haloFeatures(),
        spans: this.spanFeatures(),
        towers: this.towerFeatures(),
        badges: this.lineLabelFeatures(),
        nodes: this.regionNodeFeatures(),
      };
      this.mapMode();
      this.renderMapData(data);
    });
  }

  ngOnInit(): void {
    const entryNavigationId = this.router.currentNavigation?.()?.id;
    this.router.events?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (!(event instanceof NavigationEnd) || event.id === entryNavigationId) return;
      if (this.router.currentNavigation()?.trigger !== 'popstate') return;
      this.restoreHistoryView();
    });
    this.loadRegions();
    this.loadGisData('initial');
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnDestroy(): void {
    if (this.viewportTimer) clearTimeout(this.viewportTimer);
    this.viewportTimer = null;
    this.map?.remove();
    this.map = null;
  }

  // ─────────────────────────────────────────────────────────────
  // Tải dữ liệu
  // ─────────────────────────────────────────────────────────────

  protected loadGisData(after: AfterLoad = 'visible', restore?: () => void): void {
    this.gisRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    const regionId = this.regionFilter();
    this.gisRequest = this.gisApi
      .getAllGisData(regionId ? { administrativeAreaId: regionId } : {})
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => {
          this.towers.set(data.towers);
          this.lines.set(data.lines);
          this.spans.set(data.spans);
          this.rawAnomalies.set(data.anomalies);
          this.alerts.set(data.alerts);
          if (!regionId) this.storeFullGeometry(data);
          this.dataLoaded = true;
          this.afterLoad(after);
          restore?.();
        },
        // Không nuốt lỗi (HC-05): báo lỗi thật, bản đồ trống.
        error: (error: unknown) => {
          const message = httpStatus(error) === HTTP_FORBIDDEN ? DATA_FORBIDDEN : DATA_LOAD_ERROR;
          this.error.set(message);
          this.toast.error(message);
          this.towers.set([]);
          this.lines.set([]);
          this.spans.set([]);
          this.rawAnomalies.set([]);
          restore?.();
          this.alerts.set([]);
        },
      });
  }

  private afterLoad(after: AfterLoad): void {
    if (after === 'initial') {
      this.applyInitialView();
      return;
    }
    if (after === 'visible') this.fitToCoordinates(this.fitCoordinates());
  }

  private storeFullGeometry(data: GisDataSnapshot): void {
    this.fullScopeTowers.set(data.towers);
    this.fullScopeSpans = data.spans;
  }

  private loadRegions(): void {
    this.gisApi
      .getRegions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (regions) => {
          this.regions.set(regions);
          this.regionsError.set('');
          this.regionsSettled = true;
          this.applyInitialView();
        },
        // FE-REQ-206 FR-011: thanh lọc hiện lỗi, bản đồ vẫn dùng được với dữ liệu GIS.
        error: () => {
          this.regions.set([]);
          this.regionsError.set(REGIONS_LOAD_ERROR);
          this.regionsSettled = true;
          this.applyInitialView();
        },
      });
  }

  /** FR-011 / FR-019: chạy 1 lần khi cả dữ liệu GIS lẫn danh sách vùng đã về. */
  private applyInitialView(): void {
    if (this.initialViewDone || !this.dataLoaded || !this.regionsSettled) return;
    this.initialViewDone = true;
    this.restoreHistoryView();
  }

  private restoreHistoryView(): void {
    if (this.viewportTimer) clearTimeout(this.viewportTimer);
    const query = this.route.snapshot?.queryParams ?? {};
    const saved = readHistoryView(this.location.getState());
    this.sideTab.set(query['tab'] === 'hotspots' ? 'hotspots' : 'areas');
    const province = saved?.province ?? '';
    const ward = saved?.ward ?? '';
    const region = ward || province;
    this.provinceFilter.set(province);
    this.wardFilter.set(ward);
    this.selectedLineId.set('');
    this.restoringView = true;
    this.closePopover(false);
    const restore = () => {
      this.applyHistorySelection(query, saved);
      this.restoringView = false;
    };
    if (region !== this.regionFilter()) {
      this.regionFilter.set(region);
      this.loadGisData('none', restore);
      return;
    }
    restore();
  }

  private applyHistorySelection(
    query: Record<string, unknown>,
    saved: GisHistoryView | null,
  ): void {
    const selection = typeof query['sel'] === 'string' ? query['sel'] : '';
    const [kind, id] = selection.split(':');
    const key = DEEP_LINK_KEYS.find((value) => value === kind && value !== 'anomaly');
    const target = key && id ? this.resolveDeepLink(key, id) : null;
    this.historySelection = target ? selection : null;
    if (saved) {
      if (target) this.openPopover(target);
      this.withCamera((map) =>
        map.easeTo({
          center: saved.center,
          zoom: saved.zoom,
          ...this.cameraAnimation(),
        }),
      );
      return;
    }
    if (target) {
      this.focusRestoredTarget(target);
      return;
    }
    if (this.applyDeepLink(query)) return;
    const province = pickInitialProvince(this.hierarchy().provinces);
    if (province) this.fitToCoordinates(this.towerCoordinates(province.towerIds));
  }

  private applyDeepLink(query: Record<string, unknown>): boolean {
    const key = DEEP_LINK_KEYS.find((item) => typeof query[item] === 'string' && query[item]);
    if (!key) return false;
    const target = this.resolveDeepLink(key, String(query[key]));
    if (!target) {
      this.toast.info(`Không tìm thấy ${DEEP_LINK_NOUNS[key]} trong phạm vi bản đồ của bạn`);
      return false;
    }
    this.historySelection = this.selectionKey(target);
    this.focusRestoredTarget(target);
    return true;
  }

  private resolveDeepLink(key: DeepLinkKey, id: string): GisMapTarget | null {
    const lookup = this.lookup();
    if (key === 'region') {
      const node = this.regionNode(id);
      return node ? { kind: node.level, id } : null;
    }
    if (key === 'tower') return lookup.towers.has(id) ? { kind: 'tower', id } : null;
    if (key === 'span') return lookup.spans.has(id) ? { kind: 'span', id } : null;
    if (key === 'line') {
      return lookup.hierarchy.lines.some((line) => line.id === id) ? { kind: 'line', id } : null;
    }
    const anomaly = this.anomalies().find((item) => item.anomalyId === id || item.id === id);
    if (!anomaly) return null;
    if (anomalyAssetType(anomaly) === 'Span') {
      return anomaly.spanId && lookup.spans.has(anomaly.spanId)
        ? { kind: 'span', id: anomaly.spanId }
        : null;
    }
    return anomaly.towerId && lookup.towers.has(anomaly.towerId)
      ? { kind: 'tower', id: anomaly.towerId }
      : null;
  }

  private focusRestoredTarget(target: GisMapTarget): void {
    if (target.kind === 'province' || target.kind === 'ward') {
      this.onMapFeatureClick(target.kind, target.id);
      return;
    }
    this.focusTarget(target);
  }

  private selectionKey(target: GisMapTarget): string {
    const kind = target.kind === 'province' || target.kind === 'ward' ? 'region' : target.kind;
    return `${kind}:${target.id}`;
  }

  private rememberSelection(target: GisMapTarget): void {
    const selection = this.selectionKey(target);
    if (this.historySelection === selection) return;
    this.historySelection = selection;
    this.writeHistory(false);
  }

  private writeHistory(replaceUrl: boolean): void {
    const map = this.map;
    if (!map || this.restoringView) return;
    const gisView = this.captureView(map);
    const queryParams = this.viewQuery(gisView.zoom);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl,
      state: { gisView },
      onSameUrlNavigation: 'reload',
    });
  }

  private captureView(map: MapLibreMap): GisHistoryView {
    const center = map.getCenter();
    return {
      center: [center.lng, center.lat],
      zoom: map.getZoom(),
      province: this.provinceFilter(),
      ward: this.wardFilter(),
    };
  }

  private viewQuery(zoom: number): Record<string, string | number | null> {
    const queryParams: Record<string, string | number | null> = {
      z: zoom,
      sel: this.historySelection,
      tab: this.sideTab(),
    };
    // Tâm chính xác ở state của trình duyệt theo HC-09.
    const source = this.route.snapshot?.queryParams ?? {};
    for (const key of DEEP_LINK_KEYS) {
      if (typeof source[key] === 'string') queryParams[key] = source[key];
    }
    return queryParams;
  }

  protected saveDetailView(): void {
    const map = this.map;
    if (!map) return;
    const gisView = this.captureView(map);
    const url = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: this.viewQuery(gisView.zoom),
    });
    const currentState = this.location.getState();
    // Lưu ngay trước khi rời trang, kể cả khi debounce moveend chưa chạy.
    this.location.replaceState(this.router.serializeUrl(url), '', {
      ...(typeof currentState === 'object' ? currentState : {}),
      gisView,
    });
  }

  protected changeSideTab(tab: GisSideTab): void {
    if (this.sideTab() === tab) return;
    this.sideTab.set(tab);
    this.writeHistory(true);
  }

  // ─────────────────────────────────────────────────────────────
  // Lọc (thanh công cụ)
  // ─────────────────────────────────────────────────────────────

  protected changeProvince(provinceId: string, after: AfterLoad = 'visible'): void {
    this.provinceFilter.set(provinceId);
    this.wardFilter.set('');
    this.changeRegion(provinceId, after);
  }

  protected changeWard(wardId: string, after: AfterLoad = 'visible'): void {
    this.wardFilter.set(wardId);
    this.changeRegion(wardId || this.provinceFilter(), after);
  }

  /** Lọc vùng phía BE: `GET /gis/infrastructure?administrativeAreaId=` (BE gồm cả vùng con). */
  protected changeRegion(regionId: string, after: AfterLoad = 'visible'): void {
    if (this.regionFilter() === regionId) return;
    this.regionFilter.set(regionId);
    this.selectedLineId.set('');
    this.closePopover(false);
    this.loadGisData(after);
  }

  /** Lọc 1 tuyến trên dữ liệu đã tải và căn khung theo các cột của tuyến. */
  protected selectLine(lineId: string): void {
    this.selectedLineId.set(lineId);
    this.fitToCoordinates(this.fitCoordinates());
  }

  protected setChip(chip: GisChip): void {
    this.chip.set(chip);
  }

  /** "Toàn bộ": bỏ mọi lọc và căn theo toàn bộ dữ liệu trong phạm vi được phân quyền. */
  protected showFullExtent(): void {
    this.selectedLineId.set('');
    this.provinceFilter.set('');
    this.wardFilter.set('');
    this.chip.set('all');
    this.closePopover();
    this.historySelection = null;
    this.writeHistory(true);
    if (this.regionFilter()) {
      this.changeRegion('', 'visible');
      return;
    }
    this.fitToCoordinates(this.fitCoordinates());
  }

  protected setSearchQuery(query: string): void {
    this.searchQuery.set(query);
    this.searchOpen.set(query.trim().length > 0);
  }

  protected closeSearch(): void {
    this.searchOpen.set(false);
  }

  /** FR-021: vùng → như bấm nút; cột / khoảng cột / tuyến → flyTo + popover. */
  protected selectSearchResult(result: GisSearchResult): void {
    this.searchOpen.set(false);
    this.searchQuery.set(result.label);
    if (result.kind !== 'region') {
      const target = { kind: result.kind, id: result.id };
      this.focusTarget(target);
      this.rememberSelection(target);
      return;
    }
    const node = this.regionNode(result.id);
    if (node) this.onMapFeatureClick(node.level, node.id);
  }

  // ─────────────────────────────────────────────────────────────
  // Tương tác bản đồ (FR-013)
  // ─────────────────────────────────────────────────────────────

  protected onZoomChanged(zoom: number): void {
    this.mapZoom.set(zoom);
  }

  /** FR-016: cập nhật Điểm nóng sau khi người dùng dừng kéo/zoom. */
  protected onViewportChanged(bbox: GisBBox, saveCamera = false): void {
    if (this.viewportTimer) clearTimeout(this.viewportTimer);
    this.viewportTimer = setTimeout(() => {
      this.viewportTimer = null;
      this.viewBBox.set(bbox);
      if (saveCamera && !this.map?.isMoving?.()) this.writeHistory(true);
    }, GIS_VIEWPORT_DEBOUNCE_MS);
  }

  protected onMapFeatureHover(kind: GisMapKind, id: string): void {
    this.hoverTarget.set({ kind, id });
  }

  protected onMapFeatureLeave(): void {
    this.hoverTarget.set(null);
    this.tooltipPoint.set(null);
  }

  protected onMapFeatureClick(kind: GisMapKind, id: string): void {
    if (kind === 'province') {
      this.focusRegion(id, () => this.changeProvince(id, 'none'));
      this.rememberSelection({ kind, id });
      return;
    }
    if (kind === 'ward') {
      const parentId = this.regionNode(id)?.parentId ?? '';
      this.focusRegion(id, () => {
        this.provinceFilter.set(parentId);
        this.changeWard(id, 'none');
      });
      this.rememberSelection({ kind, id });
      return;
    }
    this.openPopover({ kind, id });
    this.rememberSelection({ kind, id });
  }

  protected onMapFeatureDoubleClick(kind: GisMapKind, id: string): void {
    if (kind === 'line') {
      this.fitLine(id);
      return;
    }
    if (kind !== 'span') return;
    const lineId = this.lookup().spans.get(id)?.transmissionLineId;
    if (lineId) this.fitLine(lineId);
  }

  protected fitLine(lineId: string): void {
    const allTowers = this.fullScopeTowers();
    const coordinates: GisCoordinate[] = allTowers
      .filter((tower) => tower.transmissionLineId === lineId)
      .map((tower) => [tower.longitude, tower.latitude]);
    // Khung tuyến phải giữ cả các đoạn nằm ngoài phường đang lọc.
    const seen = new Set(coordinates.map((point) => point.join(',')));
    const spans = this.fullScopeSpans.filter((span) => span.transmissionLineId === lineId);
    for (const point of spans.flatMap((span) => span.coordinates)) {
      const key = point.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      coordinates.push(point);
    }
    if (coordinates.length > 0) this.fitToCoordinates(coordinates);
  }

  protected openPopover(target: GisMapTarget): void {
    this.popover.set(target);
    this.updatePopoverPoint();
  }

  protected closePopover(save = true): void {
    const wasOpen = this.popover() !== null;
    this.popover.set(null);
    this.popoverPoint.set(null);
    if (!save || !wasOpen) return;
    this.historySelection = null;
    this.writeHistory(true);
  }

  protected selectHotspot(row: GisHotspot): void {
    if (row.coordinate) this.flyToCoordinate(row.coordinate, GIS_FOCUS_ZOOM);
    this.openPopover({ kind: row.assetKind, id: row.assetId });
    this.rememberSelection({ kind: row.assetKind, id: row.assetId });
  }

  /** FR-017: bấm dòng = như bấm nút đó trên bản đồ. */
  protected selectArea(row: GisAreaRow): void {
    this.onMapFeatureClick(row.kind, row.id);
  }

  protected setPanelCollapsed(collapsed: boolean): void {
    this.panelCollapsed.set(collapsed);
    localStorage.setItem(PANEL_STORAGE_KEY, String(collapsed));
    // Khung bản đồ đổi bề rộng → MapLibre cần đo lại canvas.
    requestAnimationFrame(() => this.map?.resize());
  }

  // ─────────────────────────────────────────────────────────────
  // Camera
  // ─────────────────────────────────────────────────────────────

  protected fitToCoordinates(coordinates: readonly GisCoordinate[]): void {
    const points = coordinates.map(([lng, lat]): [number, number] => [lng, lat]);
    this.withCamera((map) => {
      const left = this.panelCollapsed() ? FIT_PADDING_PX : FIT_PADDING_PX + GIS_PANEL_FIT_INSET_PX;
      const padding = { left, top: FIT_PADDING_PX, right: FIT_PADDING_PX, bottom: FIT_PADDING_PX };
      fitLocalGisBounds(map, points, padding, FIT_MAX_ZOOM, this.cameraAnimation());
    });
  }

  protected flyToCoordinate(coordinate: GisCoordinate, zoom: number): void {
    const center: [number, number] = [coordinate[0], coordinate[1]];
    this.withCamera((map) =>
      map.flyTo({ center, zoom: Math.max(zoom, map.getZoom()), ...this.cameraAnimation() }),
    );
  }

  private withCamera(action: (map: MapLibreMap) => void): void {
    if (this.map) action(this.map);
    else this.pendingCamera = action;
  }

  private cameraAnimation(): { duration: number; essential: boolean } {
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return { duration: reduced ? 0 : GIS_CAMERA_DURATION_MS, essential: true };
  }

  protected zoomIn(): void {
    this.zoomBy(GIS_ZOOM_STEP);
  }

  protected zoomOut(): void {
    this.zoomBy(-GIS_ZOOM_STEP);
  }

  private zoomBy(step: number): void {
    const map = this.map;
    if (map) map.easeTo({ zoom: map.getZoom() + step, ...this.cameraAnimation() });
  }

  private focusTarget(target: GisMapTarget): void {
    if (target.kind === 'line') {
      this.fitLine(target.id);
      this.openPopover(target);
      return;
    }
    const coordinate = targetCoordinate(target, this.lookup());
    if (coordinate) this.flyToCoordinate(coordinate, GIS_FOCUS_ZOOM);
    this.openPopover(target);
  }

  /** Bấm nút vùng: fit cột của vùng rồi cập nhật ô lọc (tải lại theo vùng, giữ camera vừa fit). */
  private focusRegion(regionId: string, applyFilter: () => void): void {
    const node = this.regionNode(regionId);
    if (!node) return;
    this.closePopover(false);
    this.fitToCoordinates(this.towerCoordinates(node.towerIds));
    applyFilter();
  }

  // ─────────────────────────────────────────────────────────────
  // Tra cứu
  // ─────────────────────────────────────────────────────────────

  private regionNode(regionId: string): GisRegionNode | undefined {
    const hierarchy = this.hierarchy();
    return [...hierarchy.provinces, ...hierarchy.wards].find((node) => node.id === regionId);
  }

  private towerInRegion(tower: GisTower, regionId: string): boolean {
    if (tower.regionId === regionId) return true;
    return this.hierarchy().towerPlacement.get(tower.id)?.provinceId === regionId;
  }

  private towerCoordinates(towerIds: readonly string[]): GisCoordinate[] {
    const towers = this.lookup().towers;
    const coordinates: GisCoordinate[] = [];
    for (const id of towerIds) {
      const tower = towers.get(id);
      if (tower) coordinates.push([tower.longitude, tower.latitude]);
    }
    return coordinates;
  }

  private haloFor(target: GisMapTarget | null): FeatureCollection<Point | LineString> {
    if (!target) return EMPTY_POINTS;
    const lookup = this.lookup();
    if (target.kind === 'tower') {
      const coordinate = targetCoordinate(target, lookup);
      return coordinate ? collection([pointFeature(coordinate)]) : EMPTY_POINTS;
    }
    if (target.kind === 'span') {
      const span = lookup.spans.get(target.id);
      return span ? collection([lineFeature(span)]) : EMPTY_POINTS;
    }
    if (target.kind !== 'line') return EMPTY_POINTS;
    const spans = this.spans().filter((span) => span.transmissionLineId === target.id);
    return collection(spans.map(lineFeature));
  }

  // ─────────────────────────────────────────────────────────────
  // MapLibre
  // ─────────────────────────────────────────────────────────────

  private initMap(): void {
    const container = this.mapContainer()?.nativeElement;
    if (!container) return;
    const map = createLocalGisMap(container, {
      mode: this.mapMode(),
      basemapVariant: 'light',
      maxBounds: localCoverageMaxBounds(),
      showZoomControl: false,
      onFallbackToSchematic: () => this.mapMode.set('schematic'),
    });
    this.map = map;
    if (!map) return;

    // FR-013: bấm đúp trên đối tượng có hành vi riêng → tắt zoom bấm đúp mặc định.
    map.doubleClickZoom.disable();
    map.on('load', () => {
      map.resize();
      this.onZoomChanged(map.getZoom());
    });
    // setStyle (PMTiles lỗi → schematic) xóa ảnh + source/layer: đăng ký và vẽ lại.
    map.on('style.load', () => this.renderMapData());
    map.on('zoomend', () => this.onZoomChanged(map.getZoom()));
    map.on('moveend', () => this.onViewportChanged(this.currentBBox(map), true));
    map.on('move', () => this.updatePopoverPoint());
    map.on('mousemove', (event: MapMouseEvent) => this.onPointerMove(event));
    map.on('mouseout', () => this.onMapFeatureLeave());
    map.on('click', (event: MapMouseEvent) => this.onPointerClick(event));
    map.on('dblclick', (event: MapMouseEvent) => this.onPointerDoubleClick(event));

    this.pendingCamera?.(map);
    this.pendingCamera = null;
    this.onZoomChanged(map.getZoom());
  }

  private currentBBox(map: MapLibreMap): GisBBox {
    const bounds = map.getBounds();
    return {
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    };
  }

  private targetAt(point: PointLike): GisMapTarget | null {
    const map = this.map;
    if (!map) return null;
    const layers = INTERACTIVE_LAYERS.filter((layer) => map.getLayer(layer.id));
    if (layers.length === 0) return null;
    const [feature] = map.queryRenderedFeatures(point, { layers: layers.map((item) => item.id) });
    const id = feature?.properties?.['id'];
    if (typeof id !== 'string') return null;
    const kind = layers.find((layer) => layer.id === feature.layer.id)?.kind;
    return kind ? { kind, id } : null;
  }

  private onPointerMove(event: MapMouseEvent): void {
    const target = this.targetAt(event.point);
    if (this.map) this.map.getCanvas().style.cursor = target ? 'pointer' : '';
    if (!target) {
      if (this.hoverTarget()) this.onMapFeatureLeave();
      return;
    }
    this.tooltipPoint.set({ x: event.point.x, y: event.point.y });
    const current = this.hoverTarget();
    if (current?.kind === target.kind && current.id === target.id) return;
    this.onMapFeatureHover(target.kind, target.id);
  }

  private onPointerClick(event: MapMouseEvent): void {
    const target = this.targetAt(event.point);
    if (!target) {
      this.closePopover();
      return;
    }
    this.onMapFeatureClick(target.kind, target.id);
  }

  private onPointerDoubleClick(event: MapMouseEvent): void {
    const target = this.targetAt(event.point);
    if (target) this.onMapFeatureDoubleClick(target.kind, target.id);
  }

  /** Neo popover cạnh đối tượng, kẹp trong khung bản đồ. */
  private updatePopoverPoint(): void {
    const map = this.map;
    const target = this.popover();
    if (!map || !target) return;
    const coordinate = targetCoordinate(target, this.lookup());
    if (!coordinate) return;
    const projected = map.project([coordinate[0], coordinate[1]]);
    const frame = map.getContainer();
    const maxX = frame.clientWidth - POPOVER_WIDTH_PX - FRAME_MARGIN_PX;
    const x = Math.min(Math.max(projected.x + POPOVER_OFFSET_PX, FRAME_MARGIN_PX), maxX);
    const y = Math.max(projected.y - POPOVER_OFFSET_PX, FRAME_MARGIN_PX);
    this.popoverPoint.set({ x, y });
  }

  private registerSymbolImages(map: MapLibreMap): void {
    for (const image of buildGisSymbolImages()) {
      if (map.hasImage(image.id)) continue;
      map.addImage(image.id, { width: image.width, height: image.height, data: image.data });
    }
  }

  private renderMapData(
    data: Record<keyof typeof GIS_SOURCE_IDS, FeatureCollection<Point | LineString>> = {
      halo: this.haloFeatures(),
      spans: this.spanFeatures(),
      towers: this.towerFeatures(),
      badges: this.lineLabelFeatures(),
      nodes: this.regionNodeFeatures(),
    },
  ): void {
    const map = this.map;
    if (!map) return;
    try {
      this.registerSymbolImages(map);
      const keys = Object.keys(GIS_SOURCE_IDS) as (keyof typeof GIS_SOURCE_IDS)[];
      const missing = !map.getSource(GIS_SOURCE_IDS.towers);
      for (const key of keys) this.upsertSource(map, GIS_SOURCE_IDS[key], data[key]);
      if (!missing) return;
      // Nền schematic không có glyph nên bỏ layer chữ.
      for (const layer of buildGisMapLayers({ withText: this.mapMode() === 'pmtiles' })) {
        map.addLayer(layer);
      }
    } catch {
      // Stylesheet đang nạp (setStyle) nên chưa thêm được ảnh/source/layer; `style.load` sẽ vẽ lại.
    }
  }

  private upsertSource(
    map: MapLibreMap,
    sourceId: string,
    data: FeatureCollection<Point | LineString>,
  ): void {
    const existing = map.getSource<GeoJSONSource>(sourceId);
    if (existing) {
      existing.setData(data);
      return;
    }
    map.addSource(sourceId, { type: 'geojson', data });
  }
}

function pointFeature(coordinate: GisCoordinate): Feature<Point> {
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Point', coordinates: [coordinate[0], coordinate[1]] },
  };
}

function lineFeature(span: GisSpan): Feature<LineString> {
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: span.coordinates.map(([lng, lat]) => [lng, lat]) },
  };
}

function collection(
  features: Feature<Point | LineString>[],
): FeatureCollection<Point | LineString> {
  return { type: 'FeatureCollection', features };
}
