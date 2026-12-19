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
import { MinusOutline, PlusOutline } from '@ant-design/icons-angular/icons';
import { NzIconModule, provideNzIconsPatch } from 'ng-zorro-antd/icon';
import { finalize, type Subscription } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { canAccess } from '../../../../core/auth/route-access';
import { ToastService } from '../../../../core/toast/toast.service';
import type { RegionLookup } from '../../../../models/assets.models';
import {
  buildGisMapLayers,
  buildGisSymbolImages,
  GIS_FOCUS_ZOOM,
  GIS_SOURCE_IDS,
  GIS_ZOOM_BANDS,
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
import { GisDetailPanel } from '../../components/gis-detail-panel/gis-detail-panel';
import { GisLegendBar } from '../../components/gis-legend-bar/gis-legend-bar';
import { GisToolbar } from '../../components/gis-toolbar/gis-toolbar';
import {
  GisAlert,
  GisAnomalyFeature,
  GisApi,
  GisDataSnapshot,
  GisLine,
  GisSpan,
  GisTabAnomalyItem,
  GisTabTicketItem,
  GisTower,
} from '../../data-access/gis-api';
import {
  anomalyAssetType,
  anomalyLevel,
  anomaliesInScope,
  buildGisHierarchy,
  GisAssetScope,
  GisHierarchy,
  GisHierarchyInput,
  GisRegionNode,
  GisSearchResult,
  isOpenAnomalyStatus,
  normalizeCategoryName,
  searchGisAssets,
  wardOptions,
} from '../../data-access/gis-hierarchy';
import {
  buildDetailPanelView,
  buildLineLabelFeatures,
  buildRegionNodeFeatures,
  buildSpanFeatures,
  buildTowerFeatures,
  chipAssets,
  GisChip,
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
/** Giới hạn zoom khi fit Khu vực để dừng ở tầng Tuyến (12..14), luôn hiện thẻ số lộ. */
const REGION_FIT_MAX_ZOOM = GIS_ZOOM_BANDS.lineMax - 0.5;
const GIS_CAMERA_DURATION_MS = 700;
const GIS_CAMERA_SAVE_DELAY_MS = 200;
const GIS_ZOOM_STEP = 1;
const HTTP_FORBIDDEN = 403;
const REGIONS_LOAD_ERROR = 'Không tải được khu vực';
const DATA_FORBIDDEN = '403 — Bạn không có quyền xem dữ liệu GIS.';
const DATA_LOAD_ERROR = 'Không thể tải dữ liệu GIS. Vui lòng thử lại.';
const TAB2_FORBIDDEN = '403 — Bạn không có quyền xem lịch sử khiếm khuyết và bảo trì.';
const TAB2_LOAD_ERROR = 'Không tải được dữ liệu khiếm khuyết và bảo trì.';
const DRONE_COUNT_FORBIDDEN = 'Không có quyền xem số UAV';
const DRONE_COUNT_ERROR = 'Không tải được số UAV';

const LAYER_IDS = {
  ward: `${GIS_SOURCE_IDS.nodes}-ward`,
  badge: `${GIS_SOURCE_IDS.badges}-badges`,
  tower: `${GIS_SOURCE_IDS.towers}-points`,
  span: `${GIS_SOURCE_IDS.spans}-hit`,
} as const;
/** Thứ tự ưu tiên khi trùng điểm bấm: nút vùng → thẻ số lộ → cột → dây. */
const INTERACTIVE_LAYERS: readonly { readonly id: string; readonly kind: GisMapKind }[] = [
  { id: LAYER_IDS.ward, kind: 'ward' },
  { id: LAYER_IDS.badge, kind: 'line' },
  { id: LAYER_IDS.tower, kind: 'tower' },
  { id: LAYER_IDS.span, kind: 'span' },
];

const ZOOM_HINTS: Readonly<Record<GisZoomBand, string>> = {
  ward: 'Đang xem theo phường — bấm nút phường để xem tuyến',
  line: 'Đang xem tuyến — bấm thẻ số lộ để xem thông tin',
  tower: 'Đang xem cột — bấm cột hoặc dây để xem lỗi',
};
const BAND_LABELS: Readonly<Record<GisZoomBand, string>> = {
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
  readonly ward: string;
}

function readHistoryView(state: unknown): GisHistoryView | null {
  if (!state || typeof state !== 'object' || !('gisView' in state)) return null;
  const view = state.gisView;
  if (!view || typeof view !== 'object' || !('center' in view) || !('zoom' in view)) return null;
  const { center, zoom } = view;
  if (!Array.isArray(center) || center.length !== 2 || !center.every(Number.isFinite)) return null;
  if (typeof zoom !== 'number' || !Number.isFinite(zoom)) return null;
  const ward = 'ward' in view && typeof view.ward === 'string' ? view.ward : '';
  return { center: [center[0], center[1]], zoom, ward };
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

@Component({
  selector: 'app-gis-monitoring',
  imports: [GisToolbar, GisDetailPanel, GisLegendBar, NzIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gis-monitoring.html',
  styleUrl: './gis-monitoring.scss',
  host: { class: 'gis-monitoring-page' },
  // HC-07: icon chức năng (phóng to/thu nhỏ) — đăng ký tại trang để dùng được độc lập.
  providers: [provideNzIconsPatch([PlusOutline, MinusOutline])],
})
export class GisMonitoring implements OnInit, AfterViewInit, OnDestroy {
  private readonly auth = inject(Auth);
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
  private nextFitMaxZoom: number | null = null;
  private gisRequest?: Subscription;
  private wardDroneRequest?: Subscription;
  private tab2Request?: Subscription;
  private tab2LoadedKey: string | null = null;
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
  protected readonly categoryError = signal('');
  private readonly emergencyCategories = signal<ReadonlySet<string> | null>(null);
  protected readonly categoryReady = computed(() => this.emergencyCategories() !== null);
  /** Cột của lần tải toàn phạm vi: giữ danh sách Tỉnh/Phường không co lại sau khi lọc 1 vùng. */
  private readonly fullScopeTowers = signal<readonly GisTower[]>([]);
  private readonly fullScopeLines = signal<readonly GisLine[]>([]);
  private fullScopeSpans: readonly GisSpan[] = [];

  // ── Lọc ─────────────────────────────────────────────────────
  /** Phường gửi lên BE bằng `administrativeAreaId`. */
  protected readonly regionFilter = signal('');
  protected readonly wardFilter = signal('');
  /** Lọc 1 tuyến trên dữ liệu đã tải (FE-REQ-206; ô chọn Tuyến đã bỏ theo Q-D). */
  protected readonly selectedLineId = signal('');
  protected readonly chip = signal<GisChip>('all');

  // ── Trạng thái bản đồ / giao diện ───────────────────────────
  protected readonly mapMode = signal<LocalMapMode>('pmtiles');
  protected readonly mapZoom = signal(DEFAULT_LOCAL_MAP_ZOOM);
  protected readonly selectedTarget = signal<GisMapTarget | null>(null);
  protected readonly panelHistory = signal<readonly GisMapTarget[]>([]);
  protected readonly canGoBack = computed(() => this.selectedTarget() !== null);
  protected readonly activePanelTab = signal<'info' | 'issues'>('info');
  protected readonly wardDroneCount = signal<number | null>(null);
  protected readonly wardDroneLoading = signal(false);
  protected readonly wardDroneError = signal('');
  protected readonly tab2Loading = signal(false);
  protected readonly tab2Error = signal('');
  protected readonly tab2Notice = signal('');
  protected readonly tab2Anomalies = signal<readonly GisTabAnomalyItem[]>([]);
  protected readonly tab2Tickets = signal<readonly GisTabTicketItem[]>([]);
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
    emergencyCategories: this.emergencyCategories() ?? undefined,
    isOpen: (anomaly) => this.categoryReady() && isOpenAnomalyStatus(anomaly.status),
  }));
  private readonly hierarchy = computed<GisHierarchy>(() =>
    buildGisHierarchy(this.hierarchyInput()),
  );
  private readonly optionsHierarchy = computed<GisHierarchy>(() =>
    buildGisHierarchy({
      towers: this.fullScopeTowers(),
      lines: this.fullScopeLines(),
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
  private readonly chipAssets = computed(() => chipAssets(this.hierarchy(), this.chip()));

  protected readonly wardOptions = computed(() => {
    const options = new Map(wardOptions(this.optionsHierarchy()).map((item) => [item.id, item]));
    const regions = new Map(
      this.regions().map((region) => [region.id, region.name || region.code || '']),
    );
    for (const line of this.fullScopeLines()) {
      if (!line.regionId || options.has(line.regionId)) continue;
      const name = regions.get(line.regionId);
      if (name) options.set(line.regionId, { id: line.regionId, name });
    }
    return [...options.values()]
      .filter((item) => item.name && item.name !== '—')
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  });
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
  /** Quầng sáng (FR-012): đối tượng đang rê chuột, không thì đối tượng đang chọn trên Right Panel. */
  private readonly haloFeatures = computed<FeatureCollection<Point | LineString>>(() =>
    this.haloFor(this.hoverTarget() ?? this.selectedTarget()),
  );

  protected readonly zoomBand = computed(() => zoomBandFor(this.mapZoom()));
  protected readonly zoomHint = computed(() => ZOOM_HINTS[this.zoomBand()]);
  protected readonly bandLabel = computed(() => BAND_LABELS[this.zoomBand()]);
  protected readonly tooltip = computed(() => {
    const target = this.hoverTarget();
    return target ? mapTooltip(target, this.lookup()) : null;
  });
  protected readonly detailPanelView = computed(() => {
    const target = this.selectedTarget();
    return target ? buildDetailPanelView(target, this.lookup()) : null;
  });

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
    this.loadCategories();
    this.loadRegions();
    this.loadGisData('initial');
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnDestroy(): void {
    if (this.viewportTimer) clearTimeout(this.viewportTimer);
    this.viewportTimer = null;
    this.wardDroneRequest?.unsubscribe();
    this.tab2Request?.unsubscribe();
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
        // Không nuốt lỗi (HC-05): báo lỗi thật ngay trên bản đồ (không gọi toast trùng — FE-REQ-251 FR-005).
        error: (error: unknown) => {
          const message = httpStatus(error) === HTTP_FORBIDDEN ? DATA_FORBIDDEN : DATA_LOAD_ERROR;
          this.error.set(message);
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
    if (after === 'visible') this.fitVisibleTowers();
  }

  private fitVisibleTowers(): void {
    const points = this.fitCoordinates();
    if (points.length === 0) return;
    if (this.wardFilter() && !this.selectedLineId()) {
      this.fitRegionCoordinates(points);
      return;
    }
    this.fitToCoordinates(points);
  }

  private storeFullGeometry(data: GisDataSnapshot): void {
    this.fullScopeTowers.set(data.towers);
    this.fullScopeLines.set(data.lines);
    this.fullScopeSpans = data.spans;
  }

  private loadCategories(): void {
    this.gisApi
      .getDefectCategories()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (categories) =>
          this.emergencyCategories.set(
            new Set(
              categories
                .filter((item) => item.isEmergencyClass)
                .map((item) => normalizeCategoryName(item.categoryName)),
            ),
          ),
        error: (error: unknown) => {
          const message =
            httpStatus(error) === HTTP_FORBIDDEN
              ? 'Bạn không có quyền xem danh mục lỗi.'
              : 'Không tải được danh mục lỗi.';
          this.categoryError.set(message);
        },
      });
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
    const ward = saved?.ward ?? '';
    const region = ward;
    this.wardFilter.set(ward);
    this.selectedLineId.set('');
    this.restoringView = true;
    this.closePanel(false);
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
      if (target) this.openPanel(target);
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
    this.fitVisibleTowers();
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
    if (target.kind === 'ward') {
      this.onMapFeatureClick(target.kind, target.id);
      return;
    }
    this.focusTarget(target);
  }

  private selectionKey(target: GisMapTarget): string {
    const kind = target.kind === 'ward' ? 'region' : target.kind;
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
      ward: this.wardFilter(),
    };
  }

  private viewQuery(zoom: number): Record<string, string | number | null> {
    const queryParams: Record<string, string | number | null> = {
      z: zoom,
      sel: this.historySelection,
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

  // ─────────────────────────────────────────────────────────────
  // Lọc (thanh công cụ)
  // ─────────────────────────────────────────────────────────────

  protected changeWard(wardId: string, after: AfterLoad = 'visible', clearHistory = true): void {
    this.wardFilter.set(wardId);
    this.changeRegion(wardId, after, clearHistory);
    if (after !== 'visible') return;
    if (wardId) this.rememberSelection({ kind: 'ward', id: wardId });
    else {
      this.historySelection = null;
      this.writeHistory(true);
    }
  }

  /** Lọc vùng phía BE: `GET /gis/infrastructure?administrativeAreaId=` (BE gồm cả vùng con). */
  protected changeRegion(regionId: string, after: AfterLoad = 'visible', clearHistory = true): void {
    if (this.regionFilter() === regionId) return;
    this.regionFilter.set(regionId);
    this.selectedLineId.set('');
    this.closePanel(false, clearHistory);
    this.loadGisData(after);
  }

  /** Lọc 1 tuyến trên dữ liệu đã tải và căn khung theo các cột của tuyến. */
  protected selectLine(lineId: string): void {
    this.selectedLineId.set(lineId);
    this.fitToCoordinates(this.fitCoordinates());
  }

  protected setChip(chip: GisChip): void {
    if (chip === 'all' || this.categoryReady()) this.chip.set(chip);
  }

  /** "Toàn bộ": bỏ mọi lọc và căn theo toàn bộ dữ liệu trong phạm vi được phân quyền. */
  protected showFullExtent(): void {
    this.selectedLineId.set('');
    this.wardFilter.set('');
    this.chip.set('all');
    this.closePanel();
    this.historySelection = null;
    this.writeHistory(true);
    if (this.regionFilter()) {
      this.changeRegion('', 'visible');
      return;
    }
    this.fitVisibleTowers();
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
      this.pushPanelHistory(this.selectedTarget(), target);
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

  protected onViewportChanged(): void {
    if (this.viewportTimer) clearTimeout(this.viewportTimer);
    this.viewportTimer = setTimeout(() => {
      this.viewportTimer = null;
      if (!this.map?.isMoving?.()) this.writeHistory(true);
    }, GIS_CAMERA_SAVE_DELAY_MS);
  }

  protected onMapFeatureHover(kind: GisMapKind, id: string): void {
    this.hoverTarget.set({ kind, id });
  }

  protected onMapFeatureLeave(): void {
    this.hoverTarget.set(null);
    this.tooltipPoint.set(null);
  }

  protected onMapFeatureClick(kind: GisMapKind, id: string): void {
    const next: GisMapTarget = { kind, id };
    this.pushPanelHistory(this.selectedTarget(), next);
    if (kind === 'ward') {
      this.focusRegion(id, () => this.changeWard(id, 'none', false));
      this.openPanel(next);
      this.rememberSelection(next);
      return;
    }
    if (kind === 'line' || kind === 'span') {
      this.activateNavigatedTarget(next);
      return;
    }
    this.syncSelectedLineForTarget(next);
    this.openPanel(next);
    this.rememberSelection(next);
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

  protected openPanel(target: GisMapTarget): void {
    const current = this.selectedTarget();
    const sameTarget = Boolean(current && current.kind === target.kind && current.id === target.id);
    if (!sameTarget) {
      this.resetTab2State();
      this.resetWardDroneState();
    }
    this.selectedTarget.set(target);
    if (!sameTarget && target.kind === 'ward') {
      this.loadWardDroneCount(target.id);
    }
    if (!sameTarget && this.activePanelTab() === 'issues') {
      this.loadTab2(target, true);
    }
    queueMicrotask(() => this.map?.resize());
  }

  protected navigatePanelTarget(target: GisMapTarget): void {
    this.pushPanelHistory(this.selectedTarget(), target);
    this.activateNavigatedTarget(target);
  }

  protected goBackPanel(): void {
    const history = this.panelHistory();
    const previous =
      history.length > 0
        ? history[history.length - 1]
        : this.parentTarget(this.selectedTarget());
    if (!previous) {
      this.showFullExtent();
      return;
    }
    if (history.length > 0) {
      this.panelHistory.set(history.slice(0, -1));
    }
    if (!this.hasTargetInScope(previous) && this.regionFilter()) {
      this.wardFilter.set('');
      this.regionFilter.set('');
      this.selectedLineId.set('');
      this.loadGisData('none', () => this.activateNavigatedTarget(previous));
      return;
    }
    this.activateNavigatedTarget(previous);
  }

  protected closePanel(save = true, clearHistory = true): void {
    const wasOpen = this.selectedTarget() !== null;
    this.selectedTarget.set(null);
    if (wasOpen && this.selectedLineId()) this.selectedLineId.set('');
    if (clearHistory) this.panelHistory.set([]);
    this.activePanelTab.set('info');
    this.resetWardDroneState();
    this.resetTab2State();
    queueMicrotask(() => this.map?.resize());
    if (!save || !wasOpen) return;
    this.historySelection = null;
    this.writeHistory(true);
  }

  private pushPanelHistory(previous: GisMapTarget | null, next: GisMapTarget): void {
    if (!previous) return;
    if (previous.kind === next.kind && previous.id === next.id) return;
    this.panelHistory.update((items) => [...items, previous]);
  }

  private parentTarget(target: GisMapTarget | null): GisMapTarget | null {
    if (!target || target.kind === 'ward') return null;
    const lookup = this.lookup();
    if (target.kind === 'tower') {
      const lineId = lookup.towers.get(target.id)?.transmissionLineId;
      if (lineId && lookup.hierarchy.lines.some((line) => line.id === lineId)) {
        return { kind: 'line', id: lineId };
      }
      const wardId = lookup.hierarchy.towerPlacement.get(target.id)?.wardId;
      return wardId && this.regionNode(wardId) ? { kind: 'ward', id: wardId } : null;
    }
    if (target.kind === 'span') {
      const lineId = lookup.spans.get(target.id)?.transmissionLineId;
      if (!lineId || !lookup.hierarchy.lines.some((line) => line.id === lineId)) return null;
      return { kind: 'line', id: lineId };
    }
    const line = lookup.hierarchy.lines.find((item) => item.id === target.id);
    const wardId = line?.wardIds.find((id) => Boolean(this.regionNode(id)));
    return wardId ? { kind: 'ward', id: wardId } : null;
  }

  private hasTargetInScope(target: GisMapTarget): boolean {
    return buildDetailPanelView(target, this.lookup()) !== null;
  }

  private activateNavigatedTarget(target: GisMapTarget): void {
    this.syncSelectedLineForTarget(target);
    this.zoomToTarget(target);
    this.openPanel(target);
    this.rememberSelection(target);
  }

  private syncSelectedLineForTarget(target: GisMapTarget): void {
    if (target.kind === 'line') {
      this.selectedLineId.set(target.id);
      return;
    }
    if (target.kind === 'ward') {
      this.selectedLineId.set('');
      return;
    }
    if (target.kind === 'span') {
      const lineId = this.lookup().spans.get(target.id)?.transmissionLineId ?? '';
      if (lineId) this.selectedLineId.set(lineId);
      return;
    }
    if (!this.selectedLineId()) return;
    const towerLineId = this.lookup().towers.get(target.id)?.transmissionLineId ?? '';
    if (towerLineId !== this.selectedLineId()) this.selectedLineId.set(towerLineId);
  }

  private zoomToTarget(target: GisMapTarget): void {
    if (target.kind === 'line') {
      this.fitLine(target.id);
      return;
    }
    if (target.kind === 'ward') {
      const node = this.regionNode(target.id);
      const coordinates = node ? this.towerCoordinates(node.towerIds) : [];
      if (coordinates.length > 0) this.fitRegionCoordinates(coordinates);
      return;
    }
    if (target.kind === 'span') {
      const span = this.lookup().spans.get(target.id);
      if (span && span.coordinates.length >= 2) {
        this.fitToCoordinates(span.coordinates);
        return;
      }
    }
    const coordinate = targetCoordinate(target, this.lookup());
    if (coordinate) this.flyToCoordinate(coordinate, GIS_FOCUS_ZOOM);
  }

  protected selectPanelTab(tab: 'info' | 'issues'): void {
    this.activePanelTab.set(tab);
    const target = this.selectedTarget();
    if (tab === 'issues' && target) {
      this.loadTab2(target);
    }
  }

  protected retryTab2(): void {
    const target = this.selectedTarget();
    if (target) this.loadTab2(target, true);
  }

  private resetWardDroneState(): void {
    this.wardDroneRequest?.unsubscribe();
    this.wardDroneRequest = undefined;
    this.wardDroneLoading.set(false);
    this.wardDroneError.set('');
    this.wardDroneCount.set(null);
  }

  private resetTab2State(): void {
    this.tab2Request?.unsubscribe();
    this.tab2Request = undefined;
    this.tab2LoadedKey = null;
    this.tab2Loading.set(false);
    this.tab2Error.set('');
    this.tab2Notice.set('');
    this.tab2Anomalies.set([]);
    this.tab2Tickets.set([]);
  }

  private isCurrentTarget(target: GisMapTarget): boolean {
    const active = this.selectedTarget();
    return Boolean(active && active.kind === target.kind && active.id === target.id);
  }

  private loadWardDroneCount(wardId: string): void {
    this.wardDroneRequest?.unsubscribe();
    if (typeof this.gisApi.getWardDroneCount !== 'function') {
      this.wardDroneLoading.set(false);
      this.wardDroneCount.set(null);
      return;
    }
    this.wardDroneLoading.set(true);
    this.wardDroneError.set('');
    this.wardDroneCount.set(null);
    this.wardDroneRequest = this.gisApi
      .getWardDroneCount(wardId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.wardDroneLoading.set(false)),
      )
      .subscribe({
        next: (count) => {
          if (!this.isCurrentTarget({ kind: 'ward', id: wardId })) return;
          this.wardDroneLoading.set(false);
          this.wardDroneCount.set(count);
        },
        error: (error: unknown) => {
          if (!this.isCurrentTarget({ kind: 'ward', id: wardId })) return;
          this.wardDroneLoading.set(false);
          this.wardDroneError.set(
            httpStatus(error) === HTTP_FORBIDDEN ? DRONE_COUNT_FORBIDDEN : DRONE_COUNT_ERROR,
          );
        },
      });
  }

  private loadTab2(target: GisMapTarget, force = false): void {
    const key = `${target.kind}:${target.id}`;
    if (!force && this.tab2LoadedKey === key) return;
    this.tab2Request?.unsubscribe();
    this.tab2Loading.set(true);
    this.tab2Error.set('');
    this.tab2Notice.set('');
    this.tab2Anomalies.set([]);
    this.tab2Tickets.set([]);

    if (target.kind === 'tower') {
      this.tab2Request = this.gisApi
        .getTowerHistory(target.id)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.tab2Loading.set(false)),
        )
        .subscribe({
          next: (history) => {
            if (!this.isCurrentTarget(target)) return;
            this.tab2Loading.set(false);
            this.tab2Anomalies.set(history.anomalies);
            this.tab2Tickets.set(history.tickets);
            this.tab2LoadedKey = key;
          },
          error: (error: unknown) => {
            if (!this.isCurrentTarget(target)) return;
            this.tab2Loading.set(false);
            this.tab2Error.set(
              httpStatus(error) === HTTP_FORBIDDEN ? TAB2_FORBIDDEN : TAB2_LOAD_ERROR,
            );
          },
        });
      return;
    }

    const scope = this.scopeForTarget(target);
    const scopedAnomalies = this.scopedTabAnomalies(scope);
    const canReadTickets = canAccess(this.auth.user()?.role, [
      'Admin',
      'SystemAdmin',
      'Manager',
      'Technician',
    ]);
    if (!canReadTickets) {
      this.tab2Anomalies.set(scopedAnomalies);
      this.tab2Tickets.set([]);
      this.tab2Notice.set('Vai trò hiện tại chỉ xem phiếu bảo trì trong chi tiết vị trí cột.');
      this.tab2Loading.set(false);
      this.tab2LoadedKey = key;
      return;
    }

    const anomalyIds = new Set(scopedAnomalies.map((item) => item.id));
    const towerIds = new Set(scope.towerIds);
    const spanIds = new Set(scope.spanIds);
    this.tab2Request = this.gisApi
      .getMaintenanceTickets(50)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.tab2Loading.set(false)),
      )
      .subscribe({
        next: (tickets) => {
          if (!this.isCurrentTarget(target)) return;
          this.tab2Loading.set(false);
          const matching = tickets.filter(
            (ticket) =>
              (ticket.anomalyId && anomalyIds.has(ticket.anomalyId)) ||
              (ticket.towerId && towerIds.has(ticket.towerId)) ||
              (ticket.spanId && spanIds.has(ticket.spanId)),
          );
          this.tab2Anomalies.set(scopedAnomalies);
          this.tab2Tickets.set(matching);
          this.tab2LoadedKey = key;
        },
        error: (error: unknown) => {
          if (!this.isCurrentTarget(target)) return;
          this.tab2Loading.set(false);
          this.tab2Error.set(
            httpStatus(error) === HTTP_FORBIDDEN ? TAB2_FORBIDDEN : TAB2_LOAD_ERROR,
          );
        },
      });
  }

  private scopeForTarget(target: GisMapTarget): GisAssetScope {
    if (target.kind === 'span') {
      return { towerIds: [], spanIds: [target.id], lineIds: [] };
    }
    if (target.kind === 'line') {
      const line = this.hierarchy().lines.find((item) => item.id === target.id);
      return line ?? { towerIds: [], spanIds: [], lineIds: [target.id] };
    }
    if (target.kind === 'ward') {
      const ward = this.regionNode(target.id);
      return ward ?? { towerIds: [], spanIds: [], lineIds: [] };
    }
    return { towerIds: [target.id], spanIds: [], lineIds: [] };
  }

  private scopedTabAnomalies(scope: GisAssetScope): GisTabAnomalyItem[] {
    const input = this.hierarchyInput();
    return anomaliesInScope(scope, this.anomalies())
      .slice()
      .sort((a, b) => (b.detectedAt ?? '').localeCompare(a.detectedAt ?? ''))
      .map((anomaly) => ({
        id: anomaly.anomalyId || anomaly.id,
        categoryName: anomaly.category || '—',
        status: anomaly.status,
        isEmergency: anomalyLevel(input, anomaly) === 'emergency',
        ...(anomaly.detectedAt ? { detectedAt: anomaly.detectedAt } : {}),
        ...(anomaly.towerCode ? { towerCode: anomaly.towerCode } : {}),
        ...(anomaly.spanCode ? { spanCode: anomaly.spanCode } : {}),
      }));
  }

  // ─────────────────────────────────────────────────────────────
  // Camera
  // ─────────────────────────────────────────────────────────────

  protected fitToCoordinates(coordinates: readonly GisCoordinate[]): void {
    const maxZoom = this.nextFitMaxZoom ?? FIT_MAX_ZOOM;
    const points = coordinates.map(([lng, lat]): [number, number] => [lng, lat]);
    this.withCamera((map) =>
      fitLocalGisBounds(map, points, FIT_PADDING_PX, maxZoom, this.cameraAnimation()),
    );
  }

  private fitRegionCoordinates(coordinates: readonly GisCoordinate[]): void {
    this.nextFitMaxZoom = REGION_FIT_MAX_ZOOM;
    try {
      this.fitToCoordinates(coordinates);
    } finally {
      this.nextFitMaxZoom = null;
    }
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
    this.syncSelectedLineForTarget(target);
    if (target.kind === 'line') {
      this.fitLine(target.id);
      this.openPanel(target);
      return;
    }
    const coordinate = targetCoordinate(target, this.lookup());
    if (coordinate) this.flyToCoordinate(coordinate, GIS_FOCUS_ZOOM);
    this.openPanel(target);
  }

  /** Bấm nút vùng: fit cột của vùng rồi cập nhật ô lọc (tải lại theo vùng, giữ camera vừa fit). */
  private focusRegion(regionId: string, applyFilter: () => void): void {
    const node = this.regionNode(regionId);
    if (!node) return;
    this.fitRegionCoordinates(this.towerCoordinates(node.towerIds));
    applyFilter();
  }

  // ─────────────────────────────────────────────────────────────
  // Tra cứu
  // ─────────────────────────────────────────────────────────────

  private regionNode(regionId: string): GisRegionNode | undefined {
    const hierarchy = this.hierarchy();
    return hierarchy.wards.find((node) => node.id === regionId);
  }

  private towerInRegion(tower: GisTower, regionId: string): boolean {
    return tower.regionId === regionId;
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
    map.on('moveend', () => this.onViewportChanged());
    map.on('mousemove', (event: MapMouseEvent) => this.onPointerMove(event));
    map.on('mouseout', () => this.onMapFeatureLeave());
    map.on('click', (event: MapMouseEvent) => this.onPointerClick(event));
    map.on('dblclick', (event: MapMouseEvent) => this.onPointerDoubleClick(event));

    this.pendingCamera?.(map);
    this.pendingCamera = null;
    this.onZoomChanged(map.getZoom());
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
      this.closePanel();
      return;
    }
    this.onMapFeatureClick(target.kind, target.id);
  }

  private onPointerDoubleClick(event: MapMouseEvent): void {
    const target = this.targetAt(event.point);
    if (target) this.onMapFeatureDoubleClick(target.kind, target.id);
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
