import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import {
  GeoJSONSource,
  LayerSpecification,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapMouseEvent,
  Marker,
} from 'maplibre-gl';
import { finalize } from 'rxjs';
import {
  LocalMapMode,
  buildLocalGisStyle,
  countOutsideCoverage,
  createLocalGisMap,
  filterValidCoordinates,
  fitLocalGisBounds,
} from '../../../../shared/gis/local-gis';
import {
  buildAssetTowerLayers,
  buildLineLabelLayers,
  buildRegionNodeLayers,
  buildSpanLayers,
  buildLineBadgeIcon,
  buildRegionNodeIcon,
  GIS_LINE_BADGE_ICON_ID,
  GIS_LINE_COLOR,
  GIS_NEUTRAL_NODE_COLOR,
  GIS_REGION_NODE_ICON_ID,
  GIS_SEVERITY_COLORS,
  GIS_SEVERITY_LABELS,
  GIS_SEVERITY_LEVELS,
  GIS_TOWER_NORMAL_FILL,
  GIS_TOWER_NORMAL_STROKE,
  GisSeverityLevel,
  GisZoomBand,
  lineBadgeLabel,
  SPAN_DEFECT_WIDTH_FACTOR,
  severityFillColor,
  openSeverityLevel,
  severityRank,
  TOWER_DEFECT_RADIUS_BUMP_PX,
  zoomBandFor,
} from '../../../../shared/gis/gis-style';
import { AsiaDatePipe } from '../../../../shared/pipes/asia-date.pipe';
import { ToastService } from '../../../../core/toast/toast.service';
import {
  GeoJsonPolygon,
  RegionLookup,
  SelectableAsset,
  TowerAnomaly,
} from '../../../../models/assets.models';
import { Auth } from '../../../../core/auth/auth';
import { isManagerRole } from '../../../../core/auth/roles';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import {
  MissionTargetSelection,
  MissionTargetTower,
} from '../../../missions/data-access/mission-target-selection';
import { NotificationsStore } from '../../../notifications/data-access/notifications-store';
import { anomalyStatusLabel } from '../../../towers/data-access/tower-labels';
import { TowersApi } from '../../../towers/data-access/towers-api';
import {
  AnomalyItem,
  AnomalyValidationStatus,
} from '../../../analyst-review/data-access/anomaly-api';
import { AnomalyHistoryService } from '../../../analyst-review/data-access/anomaly-history.service';
import {
  GisAlert,
  GisAnomalyFeature,
  GisApi,
  GisLine,
  GisSpan,
  GisTower,
} from '../../data-access/gis-api';
import {
  anomalyAssetType,
  buildGisHierarchy,
  GisAssetScope,
  GisHierarchy,
  GisHierarchyInput,
  GisLineNode,
  GisRegionNode,
  GisScopeSummary,
  GisSearchKind,
  GisSearchResult,
  GisTowerPlacement,
  HISTORY_PAGE_SIZE,
  pageItems,
  provinceOptions,
  searchGisAssets,
  summarizeScope,
  wardOptions,
} from '../../data-access/gis-hierarchy';

export type MapType = LocalMapMode;
export type GisFloatingPanel = 'towers' | 'legend' | null;
export type SelectionDrawMode = 'none' | 'rectangle' | 'polygon';
export type SelectionUxState =
  | 'idle'
  | 'choosing'
  | 'drawing-rectangle'
  | 'drawing-polygon'
  | 'editing'
  | 'querying'
  | 'success'
  | 'empty'
  | 'error';
/** FE-REQ-207 FR-011: đối tượng có thẻ chi tiết. */
export type GisCardKind = 'province' | 'ward' | 'line' | 'tower' | 'span';
export interface GisCardTarget {
  readonly kind: GisCardKind;
  readonly id: string;
}
export type GisCardTab = 'open' | 'history';

interface GisLatLng {
  lat: number;
  lng: number;
}
interface CardCrumb {
  readonly target: GisCardTarget;
  readonly label: string;
}
interface CardFact {
  readonly label: string;
  readonly value: string;
}
interface GisCardView {
  readonly target: GisCardTarget;
  readonly kindLabel: string;
  readonly title: string;
  readonly crumbs: readonly CardCrumb[];
  readonly currentLabel: string;
  readonly counts: string | null;
  readonly facts: readonly CardFact[];
  readonly summary: GisScopeSummary;
  readonly showLines: boolean;
  readonly towerLinkId: string | null;
}
interface TowerHistoryState {
  readonly loading: boolean;
  readonly error: string;
  readonly items: readonly TowerAnomaly[];
  readonly page: number;
  readonly totalPages: number;
}
type Lnglat = readonly [number, number];
type ViewBounds = readonly [west: number, south: number, east: number, north: number];

const SELECTION_SOURCE_ID = 'gis-selection-overlay';
const SELECTION_FILL_LAYER_ID = 'gis-selection-fill';
const SELECTION_LINE_LAYER_ID = 'gis-selection-line';
/** FE-REQ-207: 4 source GeoJSON tính sẵn ở FE; tầng hiển thị do minzoom/maxzoom của layer quyết định. */
const NODE_SOURCE_ID = 'gis-region-nodes';
const LINE_LABEL_SOURCE_ID = 'gis-line-labels';
const SPAN_SOURCE_ID = 'gis-span-lines';
const TOWER_SOURCE_ID = 'gis-towers';
const PROVINCE_LAYER_ID = `${NODE_SOURCE_ID}-province`;
const WARD_LAYER_ID = `${NODE_SOURCE_ID}-ward`;
const LINE_BADGE_LAYER_ID = `${LINE_LABEL_SOURCE_ID}-badges`;
/** G3: bấm/hover dây qua lớp trong suốt 12px (nét vẽ hiển thị là `-lines`). */
const SPAN_LAYER_ID = `${SPAN_SOURCE_ID}-hit`;
const TOWER_POINTS_LAYER_ID = `${TOWER_SOURCE_ID}-points`;
/** Ảnh đĩa nút vùng vẽ ở mật độ 2× cho màn hình nét. */
const REGION_NODE_ICON_PIXEL_RATIO = 2;
/** sortKey nhỏ được đặt trước khi né chồng: lỗi Cao = 0 … không lỗi = 3. */
const MAX_SEVERITY_RANK = 3;
/** Hover hiện tooltip từ thuộc tính `tooltip` của feature (G2 tên vùng, G3 mã · tên · số cột). */
const TOOLTIP_LAYER_IDS = [PROVINCE_LAYER_ID, WARD_LAYER_ID, LINE_BADGE_LAYER_ID];
const HOVER_LAYER_IDS = [
  PROVINCE_LAYER_ID,
  WARD_LAYER_ID,
  LINE_BADGE_LAYER_ID,
  SPAN_LAYER_ID,
  TOWER_POINTS_LAYER_ID,
];
const EMPTY_POINTS: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] };
const EMPTY_LINES: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
const INITIAL_ZOOM = 12;
const FIT_PADDING_PX = 48;
const FIT_MAX_ZOOM = 15;
const REGIONS_LOAD_ERROR = 'Không tải được khu vực';
const HISTORY_LOAD_ERROR = 'Không tải được lịch sử lỗi. Vui lòng thử lại.';
const HISTORY_FORBIDDEN = 'Không tải được lịch sử lỗi: bạn không có quyền xem cột này.';
const MISSING = '—';
const HTTP_FORBIDDEN = 403;
const ZOOM_HINTS: Readonly<Record<GisZoomBand, string>> = {
  province: 'Đang xem theo tỉnh/thành — bấm để xem phường/xã',
  ward: 'Đang xem theo phường — bấm để xem tuyến',
  line: 'Đang xem theo tuyến — bấm tuyến để xem cột',
  tower: 'Đang xem cột điện — bấm cột hoặc dây để xem chi tiết',
};
const CARD_KIND_LABELS: Readonly<Record<GisCardKind, string>> = {
  province: 'Tỉnh/Thành',
  ward: 'Phường/Xã',
  line: 'Tuyến',
  tower: 'Cột điện',
  span: 'Khoảng cột',
};
const SEARCH_KIND_LABELS: Readonly<Record<GisSearchKind, string>> = {
  tower: 'Cột',
  span: 'Khoảng cột',
  line: 'Tuyến',
};
const EMPTY_HISTORY: TowerHistoryState = {
  loading: false,
  error: '',
  items: [],
  page: 1,
  totalPages: 1,
};

export const rectangleToPolygon = (
  first: { lat: number; lng: number },
  second: { lat: number; lng: number },
): GeoJsonPolygon => {
  const west = Math.min(first.lng, second.lng);
  const east = Math.max(first.lng, second.lng);
  const south = Math.min(first.lat, second.lat);
  const north = Math.max(first.lat, second.lat);
  return {
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  };
};

/** Drawer cũ chỉ còn dùng cho ứng viên từ truy vấn vùng không có trong dữ liệu GIS đã tải. */
interface SelectedGisEntity {
  readonly type: 'tower';
  readonly data: GisTower;
}

function inBounds(center: Lnglat, bounds: ViewBounds | null): boolean {
  if (!bounds) return true;
  const [west, south, east, north] = bounds;
  return center[0] >= west && center[0] <= east && center[1] >= south && center[1] <= north;
}

function formatMeters(value: number | null): string {
  if (value === null) return MISSING;
  return `${Math.round(value).toLocaleString('vi-VN')} m`;
}

function httpStatus(error: unknown): number {
  return error instanceof Object && 'status' in error ? Number(error.status) : 0;
}

@Component({
  selector: 'app-gis-monitoring',
  imports: [AsiaDatePipe, RouterLink, FormsModule],
  templateUrl: './gis-monitoring.html',
  styleUrl: './gis-monitoring.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class GisMonitoring implements AfterViewInit, OnDestroy {
  private readonly gisApi = inject(GisApi);
  private readonly towersApi = inject(TowersApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly toast = inject(ToastService);
  protected readonly targetSelection = inject(MissionTargetSelection);
  private readonly anomalyHistory = inject(AnomalyHistoryService);
  private readonly notificationsStore = inject(NotificationsStore, { optional: true });
  private readonly mapContainer = viewChild<ElementRef<HTMLDivElement>>('mapContainer');

  /** Area selection / target towers is a manager planning tool (it feeds `/pre-mission/new`). */
  protected readonly canCreateMission = computed(() => isManagerRole(this.auth.user()?.role));
  /** FE-REQ-207 Q6: nút "Chi tiết lỗi" chỉ cho role được vào `/ai-review` (guard hiện có). */
  protected readonly canReviewAnomalies = computed(() =>
    canAccess(this.auth.user()?.role, ROUTE_ROLES.aiReview),
  );

  private map: MapLibreMap | null = null;
  private selectionResultMarkers: Marker[] = [];
  private confirmedTargetMarkers: Marker[] = [];
  private tempVertexMarkers: Marker[] = [];
  private rafId: number | null = null;
  private layoutTimers: ReturnType<typeof setTimeout>[] = [];
  private currentGeometry: GeoJsonPolygon | null = null;

  // Custom Live Drawing State
  private tempRectGeometry: GeoJsonPolygon | null = null;
  private tempRubberbandEnd: GisLatLng | null = null;
  private rectStartLatLng: GisLatLng | null = null;
  private isRectDragging = false;
  protected readonly polygonVertices = signal<GisLatLng[]>([]);

  // Local-only map mode state (PMTiles / Schematic)
  protected readonly mapMode = signal<LocalMapMode>('pmtiles');

  // GIS remains empty until authorized API data arrives.
  protected readonly towers = signal<readonly GisTower[]>([]);
  protected readonly anomalies = signal<readonly GisAnomalyFeature[]>([]);
  protected readonly alerts = signal<readonly GisAlert[]>([]);
  protected readonly spans = signal<readonly GisSpan[]>([]);
  protected readonly lines = signal<readonly GisLine[]>([]);
  protected readonly regions = signal<readonly RegionLookup[]>([]);
  /** Vùng đang gửi lên BE (`administrativeAreaId`): phường nếu đã chọn, không thì tỉnh. */
  protected readonly regionFilter = signal('');
  protected readonly provinceFilter = signal('');
  protected readonly wardFilter = signal('');
  protected readonly regionsError = signal('');
  protected readonly selectedLineId = signal('');
  /** Cột của lần tải toàn phạm vi: giữ danh sách Tỉnh/Phường không co lại sau khi lọc 1 vùng. */
  private readonly fullScopeTowers = signal<readonly GisTower[]>([]);
  private readonly regionNames = computed(
    () => new Map(this.regions().map((region) => [region.id, region.name])),
  );
  private readonly linesById = computed(() => new Map(this.lines().map((line) => [line.id, line])));
  private readonly towersById = computed(
    () => new Map(this.towers().map((tower) => [tower.id, tower])),
  );
  private readonly spansById = computed(() => new Map(this.spans().map((span) => [span.id, span])));

  // FE-REQ-207: trạng thái tài sản + cấp Tỉnh → Phường → Tuyến tính ở FE từ dữ liệu BE.
  private readonly hierarchyInput = computed<GisHierarchyInput>(() => ({
    towers: this.towers(),
    lines: this.lines(),
    spans: this.spans(),
    anomalies: this.anomalies(),
    regions: this.regions(),
    isOpen: (anomaly) => !this.isAnomalyClosed(anomaly),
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
  protected readonly provinceOptions = computed(() => provinceOptions(this.optionsHierarchy()));
  protected readonly wardOptions = computed(() =>
    wardOptions(this.optionsHierarchy(), this.provinceFilter()),
  );
  protected readonly lineOptions = computed(() => {
    const regionId = this.regionFilter();
    const node = regionId ? this.regionNode(regionId) : undefined;
    const allowed = node ? new Set(node.lineIds) : null;
    const list = this.lines().filter((line) => this.lineAllowed(line, regionId, allowed));
    return list.sort((a, b) => a.lineCode.localeCompare(b.lineCode, 'vi'));
  });
  protected readonly lineColor = GIS_LINE_COLOR;
  protected readonly severityLevels = GIS_SEVERITY_LEVELS;
  protected readonly severityLevelsDesc: readonly GisSeverityLevel[] = [
    ...GIS_SEVERITY_LEVELS,
  ].reverse();
  protected readonly severityColors = GIS_SEVERITY_COLORS;
  protected readonly severityLabels = GIS_SEVERITY_LABELS;
  protected readonly towerNormalFill = GIS_TOWER_NORMAL_FILL;
  protected readonly towerNormalStroke = GIS_TOWER_NORMAL_STROKE;
  protected readonly neutralNodeColor = GIS_NEUTRAL_NODE_COLOR;

  // State signals
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly activePanel = signal<GisFloatingPanel>(null);
  protected readonly selectedEntity = signal<SelectedGisEntity | null>(null);
  protected readonly drawMode = signal<SelectionDrawMode>('none');
  protected readonly uxState = signal<SelectionUxState>('idle');
  protected readonly showSelectionPopup = signal(false);
  protected readonly hasBoundary = signal(false);
  protected readonly spatialLoading = signal(false);
  protected readonly spatialMessage = signal('');
  protected readonly spatialAssets = signal<readonly SelectableAsset[]>([]);
  protected readonly drawingInstruction = computed(() =>
    this.drawMode() === 'rectangle'
      ? 'Nhấn và kéo trên bản đồ để tạo vùng.'
      : this.drawMode() === 'polygon'
        ? 'Nhấp để đặt từng điểm.\nNhấp điểm đầu để hoàn tất.'
        : '',
  );
  protected readonly missionCtaLabel = computed(() =>
    this.targetSelection.count()
      ? `Lập đánh giá tiền bay (${this.targetSelection.count()})`
      : 'Lập đánh giá tiền bay',
  );

  // Popup title computed
  protected readonly popupTitle = computed(() => {
    const state = this.uxState();
    if (state === 'editing') return 'Chỉnh sửa vùng';
    if (state === 'querying') return 'Cột điện trong vùng';
    if (state === 'success') {
      const count = this.spatialAssets().length;
      return `Cột điện trong vùng (${count})`;
    }
    if (state === 'empty') return 'Cột điện trong vùng (0)';
    if (state === 'error') return 'Cột điện trong vùng';
    return 'Chọn cột điện theo vùng';
  });

  // Check if all spatial candidates are selected
  protected readonly isAllSpatialSelected = computed(() => {
    const list = this.spatialAssets();
    if (!list.length) return false;
    return list.every((a) => this.targetSelection.has(a.towerId));
  });

  // Toggle select all / deselect all spatial candidates
  protected toggleSelectAllSpatial(): void {
    if (this.isAllSpatialSelected()) {
      this.spatialAssets().forEach((a) => this.targetSelection.remove(a.towerId));
    } else {
      this.targetSelection.addMany(this.spatialAssets().map((a) => this.toTargetTower(a)));
    }
    this.renderSpatialAssets();
  }

  private toTargetTower(asset: SelectableAsset): MissionTargetTower {
    return {
      towerId: asset.towerId,
      towerCode: asset.code,
      latitude: asset.latitude,
      longitude: asset.longitude,
    };
  }

  // Layer Visibility
  protected readonly showTowersLayer = signal(true);
  protected readonly showSpansLayer = signal(true);
  /** FE-REQ-207 FR-016: ẩn tài sản / nút không có lỗi mở. */
  protected readonly onlyDefects = signal(false);

  // FE-REQ-207 FR-008 / FR-010: tầng zoom hiện tại + khung nhìn (bảng mã vùng chỉ cho nút đang thấy).
  protected readonly mapZoom = signal(INITIAL_ZOOM);
  private readonly viewBounds = signal<ViewBounds | null>(null);
  protected readonly zoomBand = computed(() => zoomBandFor(this.mapZoom()));
  protected readonly zoomHint = computed(() => ZOOM_HINTS[this.zoomBand()]);

  // FE-REQ-207 FR-011..FR-014: thẻ chi tiết trong drawer.
  protected readonly card = signal<GisCardTarget | null>(null);
  protected readonly cardTab = signal<GisCardTab>('open');
  protected readonly historyPage = signal(1);
  protected readonly towerHistory = signal<TowerHistoryState>(EMPTY_HISTORY);

  // FE-REQ-207 FR-017: tìm kiếm tài sản.
  protected readonly searchQuery = signal('');
  protected readonly searchResults = computed<readonly GisSearchResult[]>(() =>
    searchGisAssets(this.searchQuery(), this.hierarchyInput()),
  );

  // Assets panel state
  protected readonly assetSearchQuery = signal('');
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
    const regionId = this.regionFilter();
    const towerIds = new Set(this.visibleTowers().map((tower) => tower.id));
    return this.spans().filter((span) => {
      if (lineId && span.transmissionLineId !== lineId) return false;
      if (!regionId) return true;
      return towerIds.has(span.fromTowerId ?? '') || towerIds.has(span.toTowerId ?? '');
    });
  });
  /** Khung căn theo đúng các cột đang hiện (toàn phạm vi, vùng hoặc tuyến đã chọn). */
  protected readonly fitCoordinates = computed<readonly Lnglat[]>(() =>
    this.drawableTowers().map((tower) => [tower.longitude, tower.latitude] as const),
  );
  /** FE-REQ-206 FR-002: điểm ngoài vùng phủ PMTiles vẫn vẽ trên nền trống; chỉ báo số lượng. */
  protected readonly outsideCoverageCount = computed(() =>
    countOutsideCoverage(this.visibleTowers()),
  );

  /** FR-006: chấm cột trắng viền xám; có lỗi mở → nền màu mức cao nhất, to hơn 1px. */
  protected readonly towerFeatures = computed<FeatureCollection<Point>>(() => {
    const levels = this.hierarchy().towerLevels;
    const features: Feature<Point>[] = [];
    for (const tower of this.drawableTowers()) {
      const level = levels.get(tower.id) ?? null;
      if (this.onlyDefects() && !level) continue;
      features.push({
        type: 'Feature',
        properties: {
          id: tower.id,
          code: tower.towerCode,
          level: level ?? '',
          fill: severityFillColor(level, GIS_TOWER_NORMAL_FILL),
          stroke: level ? GIS_TOWER_NORMAL_FILL : GIS_TOWER_NORMAL_STROKE,
          radiusBump: level ? TOWER_DEFECT_RADIUS_BUMP_PX : 0,
        },
        geometry: { type: 'Point', coordinates: [tower.longitude, tower.latitude] },
      });
    }
    return { type: 'FeatureCollection', features };
  });

  /** FR-007: dây bình thường màu tuyến; có lỗi mở → màu mức, dày gấp đôi. */
  protected readonly spanFeatures = computed<FeatureCollection<LineString>>(() => {
    const levels = this.hierarchy().spanLevels;
    const features: Feature<LineString>[] = [];
    for (const span of this.visibleSpans()) {
      const level = levels.get(span.id) ?? null;
      if (this.onlyDefects() && !level) continue;
      features.push({
        type: 'Feature',
        properties: {
          id: span.id,
          lineId: span.transmissionLineId,
          level: level ?? '',
          color: severityFillColor(level, GIS_LINE_COLOR),
          widthFactor: level ? SPAN_DEFECT_WIDTH_FACTOR : 1,
        },
        geometry: {
          type: 'LineString',
          coordinates: span.coordinates.map(([lng, lat]) => [lng, lat]),
        },
      });
    }
    return { type: 'FeatureCollection', features };
  });

  /** FR-008: nút Tỉnh/Phường đang hiển thị (đã áp "Chỉ hiện tài sản có lỗi"). */
  private readonly regionNodes = computed<readonly GisRegionNode[]>(() => {
    const { provinces, wards } = this.hierarchy();
    const nodes = [...provinces, ...wards];
    return this.onlyDefects() ? nodes.filter((node) => node.severity) : nodes;
  });
  protected readonly regionNodeFeatures = computed<FeatureCollection<Point>>(() => ({
    type: 'FeatureCollection',
    features: this.regionNodes().map((node) => ({
      type: 'Feature',
      properties: {
        id: node.id,
        level: node.level,
        name: node.name,
        label: node.label,
        tooltip: node.name,
        color: severityFillColor(node.severity, GIS_NEUTRAL_NODE_COLOR),
        sortKey: MAX_SEVERITY_RANK - severityRank(node.severity),
      },
      geometry: { type: 'Point', coordinates: [node.center[0], node.center[1]] },
    })),
  }));

  /** G3: thẻ tuyến (zoom 11 – < 13) ở điểm giữa theo chiều dài span, chữ = số lộ. */
  protected readonly lineLabelFeatures = computed<FeatureCollection<Point>>(() => {
    const allowed = new Set(this.lineOptions().map((line) => line.id));
    const lineId = this.selectedLineId();
    const features: Feature<Point>[] = [];
    for (const line of this.hierarchy().lines) {
      if (!line.center || !allowed.has(line.id)) continue;
      if (lineId && line.id !== lineId) continue;
      if (this.onlyDefects() && !line.severity) continue;
      features.push({
        type: 'Feature',
        properties: {
          id: line.id,
          badge: lineBadgeLabel(line.lineCode),
          lineCode: line.lineCode,
          tooltip: this.lineTooltip(line),
          color: severityFillColor(line.severity, GIS_NEUTRAL_NODE_COLOR),
          sortKey: MAX_SEVERITY_RANK - severityRank(line.severity),
        },
        geometry: { type: 'Point', coordinates: [line.center[0], line.center[1]] },
      });
    }
    return { type: 'FeatureCollection', features };
  });

  /**
   * G2: bảng chú giải các nút đang trong khung nhìn (nút bị né chồng vẫn có ở đây),
   * sắp theo mức lỗi rồi theo tên; bấm dòng = bấm nút.
   */
  protected readonly legendNodes = computed(() => {
    const band = this.zoomBand();
    if (band !== 'province' && band !== 'ward') return [];
    const bounds = this.viewBounds();
    return this.regionNodes()
      .filter((node) => node.level === band && inBounds(node.center, bounds))
      .sort(
        (left, right) =>
          severityRank(right.severity) - severityRank(left.severity) ||
          left.name.localeCompare(right.name, 'vi'),
      )
      .map((node) => ({
        target: { kind: node.level, id: node.id } as GisCardTarget,
        color: severityFillColor(node.severity, GIS_NEUTRAL_NODE_COLOR),
        text: `${node.label} — ${node.name} · ${node.lineIds.length} tuyến · ${node.towerIds.length} cột`,
      }));
  });
  /** G3: bảng số lộ cho thẻ tuyến đang trong khung nhìn (tầng tuyến), sắp theo mức lỗi rồi mã. */
  protected readonly legendLineBadges = computed(() => {
    if (this.zoomBand() !== 'line') return [];
    const bounds = this.viewBounds();
    const byId = new Map(this.hierarchy().lines.map((line) => [line.id, line]));
    return this.lineLabelFeatures()
      .features.map((feature) => byId.get(String(feature.properties?.['id'])))
      .filter(
        (line): line is GisLineNode => !!line && !!line.center && inBounds(line.center, bounds),
      )
      .sort(
        (left, right) =>
          severityRank(right.severity) - severityRank(left.severity) ||
          left.lineCode.localeCompare(right.lineCode, 'vi'),
      )
      .map((line) => ({
        target: { kind: 'line', id: line.id } as GisCardTarget,
        color: severityFillColor(line.severity, GIS_NEUTRAL_NODE_COLOR),
        text: `${lineBadgeLabel(line.lineCode)} — ${line.lineCode} · ${line.name || MISSING}`,
      }));
  });
  protected readonly filteredAssets = computed(() => {
    const q = this.assetSearchQuery().trim().toLowerCase();
    const list = this.visibleTowers();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.towerCode.toLowerCase().includes(q) ||
        (t.towerType || '').toLowerCase().includes(q) ||
        (t.address || '').toLowerCase().includes(q) ||
        this.regionName(t.regionId).toLowerCase().includes(q),
    );
  });

  protected togglePanel(panel: 'towers' | 'legend'): void {
    if (this.activePanel() === panel) {
      this.activePanel.set(null);
      return;
    }
    if (this.showSelectionPopup()) {
      this.closeSelectionPopup();
    }
    this.activePanel.set(panel);
  }

  protected focusTowerAsset(tower: GisTower): void {
    this.openCard({ kind: 'tower', id: tower.id });
  }

  // Anomaly list filters (bảng lỗi theo trạng thái, giữ hành vi cũ)
  protected readonly searchCode = signal('');
  protected readonly severityFilter = signal<string>('');
  protected readonly statusFilter = signal<string>('');

  // Computed metrics (FR-019: chỉ số, không vẽ lên bản đồ)
  protected readonly totalTowersCount = computed(() => this.visibleTowers().length);
  /** Chỉ đếm các sự cố đang mở (loại trừ Resolved và Rejected / Báo động giả) */
  protected readonly activeDefectsCount = computed(
    () => this.anomalies().filter((a) => !this.isAnomalyClosed(a)).length,
  );
  /** GET /gis/infrastructure only returns alerts that are still Active. */
  protected readonly activeAlertsCount = computed(() => this.alerts().length);

  protected readonly filteredAnomalies = computed(() => {
    const list = this.anomalies();
    const query = this.searchCode().trim().toLowerCase();
    const minSeverity = Number(this.severityFilter() || 0);
    const status = (this.statusFilter() || '').trim().toLowerCase();

    return list.filter((item) => {
      const effectiveStatus = this.effectiveAnomalyStatus(item).toLowerCase();
      const isClosed = this.isAnomalyClosed(item);

      if (
        query &&
        !item.towerCode.toLowerCase().includes(query) &&
        !item.category.toLowerCase().includes(query)
      ) {
        return false;
      }
      if (minSeverity && item.severity < minSeverity - 0.5) {
        return false;
      }
      if (!status || status === 'open') {
        // Mặc định: Chỉ hiển thị các bất thường đang mở (Pending, InReview, Confirmed), loại bỏ Resolved & Rejected (báo động giả)
        if (isClosed) return false;
      } else if (status !== 'all') {
        if (status === 'pending') {
          if (effectiveStatus !== 'pending' && effectiveStatus !== 'inreview') return false;
        } else if (effectiveStatus !== status) {
          return false;
        }
      }
      return true;
    });
  });

  /** FR-011..FR-014: dữ liệu thẻ chi tiết theo đối tượng đang chọn. */
  protected readonly cardView = computed<GisCardView | null>(() => {
    const target = this.card();
    if (!target) return null;
    if (target.kind === 'province' || target.kind === 'ward') return this.regionCardView(target);
    if (target.kind === 'line') return this.lineCardView(target);
    if (target.kind === 'tower') return this.towerCardView(target);
    return this.spanCardView(target);
  });
  protected readonly historyView = computed(() =>
    pageItems(this.cardView()?.summary.history ?? [], this.historyPage()),
  );

  ngAfterViewInit(): void {
    this.initLocalGisMap();

    // 1. Initialize empty map layers
    this.renderAllLayers();
    this.fitMapBounds();

    // 2. Multi-stage layout synchronization across browser paint lifecycle
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (!this.map) return;
      this.map.resize();
      this.renderAllLayers();
      this.fitMapBounds();
    });

    this.layoutTimers.push(
      setTimeout(() => {
        if (!this.map) return;
        this.map.resize();
        this.renderAllLayers();
        this.fitMapBounds();
      }, 200),
      setTimeout(() => {
        if (!this.map) return;
        this.map.resize();
        this.renderAllLayers();
        this.fitMapBounds();
      }, 500),
    );

    // 3. Refresh live data from server asynchronously
    this.loadRegions();
    this.loadGisData();

    // 4. Responsive map resize synchronization
    const onResize = () => {
      this.map?.resize();
    };
    window.addEventListener('resize', onResize);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', onResize);
    });
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const timer of this.layoutTimers) {
      clearTimeout(timer);
    }
    this.layoutTimers = [];
    this.clearMarkers(this.selectionResultMarkers);
    this.clearMarkers(this.confirmedTargetMarkers);
    this.clearMarkers(this.tempVertexMarkers);
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private initLocalGisMap(): void {
    const container = this.mapContainer()?.nativeElement;
    if (!container) return;

    const map = createLocalGisMap(container, {
      mode: this.mapMode(),
      zoom: INITIAL_ZOOM,
      onFallbackToSchematic: () => {
        this.mapMode.set('schematic');
        this.syncSelectionOverlay();
      },
    });
    this.map = map;
    if (!map) return;

    map.on('load', () => {
      this.map?.resize();
      this.renderAllLayers();
      this.syncSelectionOverlay();
      this.fitMapBounds();
    });
    // setStyle (PMTiles lỗi → schematic) xóa mọi source/layer: vẽ lại toàn bộ lớp tài sản.
    map.on('style.load', () => this.renderAllLayers());

    // FE-REQ-207 FR-011: bấm nút / nhãn / dây / cột → zoom + mở thẻ; hover → con trỏ tay.
    map.on('click', PROVINCE_LAYER_ID, (e: MapLayerMouseEvent) =>
      this.onFeatureClick(e, 'province'),
    );
    map.on('click', WARD_LAYER_ID, (e: MapLayerMouseEvent) => this.onFeatureClick(e, 'ward'));
    map.on('click', LINE_BADGE_LAYER_ID, (e: MapLayerMouseEvent) => this.onFeatureClick(e, 'line'));
    map.on('click', SPAN_LAYER_ID, (e: MapLayerMouseEvent) => this.onSpanClick(e));
    map.on('click', TOWER_POINTS_LAYER_ID, (e: MapLayerMouseEvent) =>
      this.onFeatureClick(e, 'tower'),
    );
    for (const layerId of HOVER_LAYER_IDS) {
      map.on('mouseenter', layerId, () => this.setMapCursor('pointer'));
      map.on('mouseleave', layerId, () => this.setMapCursor(''));
    }
    for (const layerId of TOOLTIP_LAYER_IDS) {
      map.on('mousemove', layerId, (e: MapLayerMouseEvent) =>
        this.setMapTooltip(String(e.features?.[0]?.properties?.['tooltip'] ?? '')),
      );
      map.on('mouseleave', layerId, () => this.setMapTooltip(''));
    }
    map.on('zoomend', () => this.onZoomChanged(map.getZoom()));
    map.on('moveend', () => this.syncViewBounds());

    // Register Map Event Listeners for Live Custom Drawing
    map.on('mousedown', (e: MapMouseEvent) => this.onMapMouseDown(e));
    map.on('mousemove', (e: MapMouseEvent) => this.onMapMouseMove(e));
    map.on('mouseup', (e: MapMouseEvent) => this.onMapMouseUp(e));
    map.on('click', (e: MapMouseEvent) => this.onMapClick(e));
    map.on('dblclick', (e: MapMouseEvent) => this.onMapDblClick(e));
  }

  /** Toggle the selection tool: open/close the popup, closing any floating panel. */
  protected toggleSelectionTool(): void {
    if (this.showSelectionPopup()) {
      this.closeSelectionPopup();
    } else {
      this.activePanel.set(null);
      this.showSelectionPopup.set(true);
      if (!this.hasBoundary()) {
        this.uxState.set('choosing');
      }
    }
  }

  /** Close the selection popup. Handles different states per spec. */
  protected closeSelectionPopup(): void {
    const state = this.uxState();
    if (state === 'drawing-rectangle' || state === 'drawing-polygon' || state === 'editing') {
      this.cancelActiveTool();
    }
    this.showSelectionPopup.set(false);
  }

  /** Redraw: clear candidates + geometry, return to shape chooser, preserve confirmed targets. */
  protected redraw(): void {
    this.cancelActiveTool();
    this.currentGeometry = null;
    this.hasBoundary.set(false);
    this.spatialAssets.set([]);
    this.clearMarkers(this.selectionResultMarkers);
    this.syncSelectionOverlay();
    this.renderConfirmedTargetMarkers();
    this.spatialMessage.set('');
    this.uxState.set('choosing');
  }

  protected startDrawing(mode: Exclude<SelectionDrawMode, 'none'>): void {
    this.cancelActiveTool();
    this.drawMode.set(mode);
    this.uxState.set(mode === 'rectangle' ? 'drawing-rectangle' : 'drawing-polygon');

    if (this.map) {
      if (mode === 'rectangle') {
        this.map.dragPan.disable();
      } else if (mode === 'polygon') {
        this.map.doubleClickZoom.disable();
        this.polygonVertices.set([]);
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Custom Live Rectangle & Polygon Drawing Handlers
  // ─────────────────────────────────────────────────────────────

  private onMapMouseDown(e: MapMouseEvent): void {
    if (this.drawMode() !== 'rectangle' || !this.map) return;
    e.preventDefault();
    this.isRectDragging = true;
    this.rectStartLatLng = { lat: e.lngLat.lat, lng: e.lngLat.lng };
    this.tempRectGeometry = rectangleToPolygon(this.rectStartLatLng, this.rectStartLatLng);
    this.syncSelectionOverlay();
  }

  private onMapMouseMove(e: MapMouseEvent): void {
    if (!this.map) return;
    const current = { lat: e.lngLat.lat, lng: e.lngLat.lng };

    if (this.drawMode() === 'rectangle' && this.isRectDragging && this.rectStartLatLng) {
      e.preventDefault();
      this.tempRectGeometry = rectangleToPolygon(this.rectStartLatLng, current);
      this.syncSelectionOverlay();
      return;
    }

    if (this.drawMode() === 'polygon' && this.polygonVertices().length > 0) {
      this.tempRubberbandEnd = current;
      this.syncSelectionOverlay();
    }
  }

  private onMapMouseUp(e: MapMouseEvent): void {
    if (
      this.drawMode() !== 'rectangle' ||
      !this.isRectDragging ||
      !this.rectStartLatLng ||
      !this.map
    )
      return;
    e.preventDefault();
    this.isRectDragging = false;

    const startPoint = this.map.project([this.rectStartLatLng.lng, this.rectStartLatLng.lat]);
    const distance = Math.hypot(startPoint.x - e.point.x, startPoint.y - e.point.y);
    const start = this.rectStartLatLng;
    this.tempRectGeometry = null;
    this.rectStartLatLng = null;
    this.syncSelectionOverlay();

    if (distance >= 8) {
      this.resolveGeometry(rectangleToPolygon(start, { lat: e.lngLat.lat, lng: e.lngLat.lng }));
    }
  }

  private onMapClick(e: MapMouseEvent): void {
    if (this.drawMode() !== 'polygon' || !this.map) return;

    const currentPoints = this.polygonVertices();
    if (currentPoints.length >= 3) {
      const firstPx = this.map.project([currentPoints[0].lng, currentPoints[0].lat]);
      if (Math.hypot(firstPx.x - e.point.x, firstPx.y - e.point.y) <= 18) {
        this.completePolygon();
        return;
      }
    }

    const point: GisLatLng = { lat: e.lngLat.lat, lng: e.lngLat.lng };
    const newPoints = [...currentPoints, point];
    this.polygonVertices.set(newPoints);

    const isFirst = newPoints.length === 1;
    const vertexEl = document.createElement('div');
    vertexEl.className = isFirst
      ? 'leaflet-editing-icon first-vertex-marker'
      : 'leaflet-editing-icon';
    vertexEl.style.width = isFirst ? '14px' : '10px';
    vertexEl.style.height = isFirst ? '14px' : '10px';

    if (isFirst) {
      vertexEl.title = 'Nhấp vào đây để hoàn tất vùng';
      vertexEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (this.polygonVertices().length >= 3) this.completePolygon();
      });
    }

    this.tempVertexMarkers.push(
      new Marker({ element: vertexEl }).setLngLat([point.lng, point.lat]).addTo(this.map),
    );
    this.syncSelectionOverlay();
  }

  private onMapDblClick(e: MapMouseEvent): void {
    if (this.drawMode() === 'polygon' && this.polygonVertices().length >= 3) {
      e.preventDefault();
      this.completePolygon();
    }
  }

  /** Complete the custom polygon drawing and submit to spatial query. */
  protected completePolygon(): void {
    const points = this.polygonVertices();
    if (points.length < 3) return;

    const ringCoords = points.map((p) => [p.lng, p.lat] as [number, number]);
    ringCoords.push([points[0].lng, points[0].lat]); // Close the ring

    const geojson: GeoJsonPolygon = {
      type: 'Polygon',
      coordinates: [ringCoords],
    };

    this.resolveGeometry(geojson);
  }

  protected resolveGeometry(geometry: GeoJsonPolygon): void {
    if (!geometry.coordinates[0] || geometry.coordinates[0].length < 4) {
      this.spatialMessage.set('Hình học vùng chọn không hợp lệ.');
      return;
    }
    this.cancelActiveTool();
    this.drawMode.set('none');
    this.uxState.set('querying');
    this.currentGeometry = geometry;
    this.hasBoundary.set(true);
    this.drawSelectionBoundary(geometry);
    this.spatialLoading.set(true);
    this.spatialMessage.set('');
    const regionId = this.regionFilter();
    this.gisApi
      .spatialQuery(regionId ? { geometry, filters: { regionId } } : { geometry })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.spatialLoading.set(false)),
      )
      .subscribe({
        next: (assets) => {
          const uniqueAssets = assets.filter(
            (asset, index, list) =>
              list.findIndex((item) => item.towerId === asset.towerId) === index,
          );
          this.spatialAssets.set(uniqueAssets);
          this.uxState.set(uniqueAssets.length ? 'success' : 'empty');
          this.spatialMessage.set(uniqueAssets.length ? '' : 'Không có cột điện trong vùng này.');
          this.renderSpatialAssets();
        },
        error: (error: unknown) => {
          const status = error instanceof Object && 'status' in error ? Number(error.status) : 0;
          this.uxState.set('error');
          this.spatialMessage.set(
            status === 401 || status === 403
              ? 'Bạn không có quyền truy vấn cột điện trong vùng này.'
              : 'Không thể truy vấn cột điện trong vùng.',
          );
        },
      });
  }

  /** Open the tower drawer for a spatial-query candidate. */
  protected inspectAsset(asset: SelectableAsset): void {
    const tower = this.towers().find((t) => t.id === asset.towerId || t.towerCode === asset.code);
    if (tower) {
      this.openCard({ kind: 'tower', id: tower.id });
      return;
    }
    // Ứng viên không có trong dữ liệu GIS đã tải: chỉ hiện thông tin tối thiểu, không bịa tuyến/lỗi.
    this.closeCard();
    this.selectedEntity.set({
      type: 'tower',
      data: {
        id: asset.towerId,
        regionId: '',
        towerCode: asset.code,
        latitude: asset.latitude,
        longitude: asset.longitude,
      },
    });
  }

  private drawSelectionBoundary(geometry: GeoJsonPolygon): void {
    this.currentGeometry = geometry;
    this.hasBoundary.set(true);
    this.syncSelectionOverlay();
  }

  private syncSelectionOverlay(): void {
    if (!this.map) return;
    const features: Feature<Polygon | LineString>[] = [];
    const activePolygon = this.tempRectGeometry ?? this.currentGeometry;
    if (activePolygon) {
      features.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: activePolygon.coordinates.map((ring) =>
            ring.map(([lng, lat]) => [lng, lat]),
          ),
        },
      });
    }
    const vertices = this.polygonVertices();
    if (vertices.length > 0) {
      const lineCoords = vertices.map((p) => [p.lng, p.lat]);
      if (this.tempRubberbandEnd)
        lineCoords.push([this.tempRubberbandEnd.lng, this.tempRubberbandEnd.lat]);
      if (lineCoords.length > 1) {
        features.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: lineCoords },
        });
      }
    }

    const data: FeatureCollection<Polygon | LineString> = { type: 'FeatureCollection', features };
    const map = this.map;
    const apply = () => {
      const existing = map.getSource<GeoJSONSource>(SELECTION_SOURCE_ID);
      if (existing) {
        existing.setData(data);
        return;
      }
      map.addSource(SELECTION_SOURCE_ID, { type: 'geojson', data });
      map.addLayer({
        id: SELECTION_FILL_LAYER_ID,
        type: 'fill',
        source: SELECTION_SOURCE_ID,
        filter: ['==', '$type', 'Polygon'],
        paint: { 'fill-color': '#6366f1', 'fill-opacity': 0.14 },
      });
      map.addLayer({
        id: SELECTION_LINE_LAYER_ID,
        type: 'line',
        source: SELECTION_SOURCE_ID,
        paint: { 'line-color': '#4f46e5', 'line-width': 2.5, 'line-dasharray': [6, 4] },
      });
    };

    if (map.isStyleLoaded()) apply();
    else map.once('style.load', apply);
  }

  protected startEditing(): void {
    if (!this.hasBoundary()) return;
    this.cancelActiveTool();
    this.uxState.set('editing');
  }

  protected finishEditing(): void {
    if (this.currentGeometry) this.resolveGeometry(this.currentGeometry);
  }

  protected completeEditedGeometry(geometry: GeoJsonPolygon): void {
    this.resolveGeometry(geometry);
  }

  protected retrySpatialQuery(): void {
    if (this.currentGeometry) this.resolveGeometry(this.currentGeometry);
  }

  protected createMission(): void {
    // POST /missions is gone: towers go into a pre-mission assessment, which reads MissionTargetSelection.
    if (this.canCreateMission() && this.targetSelection.count())
      void this.router.navigate(['/pre-mission/new']);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && (this.drawMode() !== 'none' || this.uxState() === 'editing'))
      this.cancelActiveTool();
  }

  protected cancelActiveTool(): void {
    this.isRectDragging = false;
    this.rectStartLatLng = null;
    this.tempRectGeometry = null;
    this.tempRubberbandEnd = null;
    this.clearMarkers(this.tempVertexMarkers);
    this.polygonVertices.set([]);
    this.syncSelectionOverlay();

    if (this.map) {
      this.map.dragPan.enable();
      this.map.doubleClickZoom.enable();
    }

    this.drawMode.set('none');

    if (this.spatialAssets().length) {
      this.uxState.set('success');
    } else if (this.hasBoundary()) {
      this.uxState.set('empty');
    } else if (this.showSelectionPopup()) {
      this.uxState.set('choosing');
    } else {
      this.uxState.set('idle');
    }
  }

  protected clearBoundary(): void {
    this.cancelActiveTool();
    this.currentGeometry = null;
    this.hasBoundary.set(false);
    this.spatialAssets.set([]);
    this.clearMarkers(this.selectionResultMarkers);
    this.syncSelectionOverlay();
    this.renderConfirmedTargetMarkers();
    this.spatialMessage.set('');
    this.uxState.set(this.showSelectionPopup() ? 'choosing' : 'idle');
  }

  protected renderSpatialAssets(): void {
    this.clearMarkers(this.selectionResultMarkers);
    if (!this.map) {
      this.renderConfirmedTargetMarkers();
      return;
    }

    const validAssets = filterValidCoordinates(this.spatialAssets(), (asset) => ({
      latitude: asset.latitude,
      longitude: asset.longitude,
    }));
    validAssets.forEach((asset) => {
      const selected = this.targetSelection.has(asset.towerId);
      const dot = document.createElement('div');
      dot.style.cssText = `width:16px;height:16px;border-radius:50%;cursor:pointer;border:2px solid ${selected ? '#15803d' : '#7c3aed'};background:${selected ? '#22c55e' : '#a78bfa'};opacity:0.9;`;
      dot.title = `${asset.code} — ${asset.name}`;
      dot.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.toggleAsset(asset);
      });
      this.selectionResultMarkers.push(
        new Marker({ element: dot }).setLngLat([asset.longitude, asset.latitude]).addTo(this.map!),
      );
    });
    this.renderConfirmedTargetMarkers();
  }

  private renderConfirmedTargetMarkers(): void {
    this.clearMarkers(this.confirmedTargetMarkers);
    if (!this.map) return;

    const validSelected = filterValidCoordinates(this.targetSelection.selected(), (asset) => ({
      latitude: asset.latitude,
      longitude: asset.longitude,
    }));
    validSelected.forEach((asset) => {
      const el = document.createElement('div');
      el.className = 'confirmed-target-marker';
      el.style.zIndex = '900';
      el.title = `Đã chọn: ${asset.towerCode}`;
      const ring = document.createElement('span');
      ring.className = 'target-select-ring';
      el.append(ring);
      this.confirmedTargetMarkers.push(
        new Marker({ element: el }).setLngLat([asset.longitude, asset.latitude]).addTo(this.map!),
      );
    });
  }

  protected toggleAsset(asset: SelectableAsset): void {
    if (this.targetSelection.has(asset.towerId)) this.targetSelection.remove(asset.towerId);
    else this.targetSelection.add(this.toTargetTower(asset));
    this.renderSpatialAssets();
  }

  protected addAllSpatialAssets(): void {
    this.targetSelection.addMany(this.spatialAssets().map((a) => this.toTargetTower(a)));
    this.renderSpatialAssets();
  }

  protected setMapMode(mode: LocalMapMode): void {
    this.mapMode.set(mode);
    if (!this.map) return;
    this.map.setStyle(buildLocalGisStyle(mode));
    this.syncSelectionOverlay();
  }

  protected loadGisData(): void {
    this.loading.set(true);
    this.error.set('');

    this.towers.set([]);
    this.lines.set([]);
    this.spans.set([]);
    this.anomalies.set([]);
    this.alerts.set([]);
    this.selectedEntity.set(null);
    this.closeCard();
    this.targetSelection.clear();
    this.clearBoundary();
    this.renderAllLayers();
    const regionId = this.regionFilter();
    this.gisApi
      .getAllGisData(regionId ? { administrativeAreaId: regionId } : {})
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => {
          this.towers.set(data.towers);
          this.lines.set(data.lines);
          if (!regionId) this.fullScopeTowers.set(data.towers);
          this.spans.set(data.spans);
          this.anomalies.set(data.anomalies);
          this.alerts.set(data.alerts);
          // FE-REQ-206 FR-001: không đổi nền theo vùng phủ; điểm ngoài vùng chỉ hiện badge (outsideCoverageCount).
          this.renderAllLayers();
          this.fitMapBounds();
        },
        error: (error: unknown) => {
          const msg =
            httpStatus(error) === HTTP_FORBIDDEN
              ? '403 — Bạn không có quyền xem dữ liệu GIS.'
              : 'Không thể tải dữ liệu GIS. Vui lòng thử lại.';
          this.error.set(msg);
          this.toast.error(msg);
          this.towers.set([]);
          this.lines.set([]);
          this.spans.set([]);
          this.anomalies.set([]);
          this.alerts.set([]);
          this.renderAllLayers();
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
          this.renderAllLayers();
        },
        // FE-REQ-206 FR-011: không im lặng — thanh lọc hiện lỗi, bản đồ vẫn dùng được với dữ liệu GIS.
        error: () => {
          this.regions.set([]);
          this.regionsError.set(REGIONS_LOAD_ERROR);
        },
      });
  }

  private renderAllLayers(): void {
    // Thứ tự = thứ tự lớp: dây dưới cùng, rồi cột, nhãn tuyến, nút vùng trên cùng.
    this.renderSpans();
    this.renderTowers();
    this.renderLineLabels();
    this.renderRegionNodes();
  }

  private clearMarkers(list: Marker[]): void {
    list.forEach((marker) => marker.remove());
    list.length = 0;
  }

  /** Cập nhật source nếu đã có, chưa có thì tạo cùng các layer. */
  private upsertGeoJsonLayer(
    sourceId: string,
    data: FeatureCollection<Point | LineString>,
    layers: () => LayerSpecification[],
  ): void {
    const map = this.map;
    if (!map) return;
    try {
      const existing = map.getSource<GeoJSONSource>(sourceId);
      if (existing) {
        existing.setData(data);
        return;
      }
      map.addSource(sourceId, { type: 'geojson', data });
      for (const layer of layers()) map.addLayer(layer);
    } catch {
      // Stylesheet đang nạp (setStyle) nên chưa thêm được source/layer; handler `style.load` sẽ vẽ lại.
    }
  }

  /** Nền schematic không có glyph nên bỏ layer chữ. */
  private withText(): boolean {
    return this.mapMode() === 'pmtiles';
  }

  private renderTowers(): void {
    const data = this.showTowersLayer() ? this.towerFeatures() : EMPTY_POINTS;
    this.upsertGeoJsonLayer(TOWER_SOURCE_ID, data, () =>
      buildAssetTowerLayers(TOWER_SOURCE_ID, { withText: this.withText() }),
    );
  }

  /** Không log tọa độ (dữ liệu GIS nhạy cảm). */
  private renderSpans(): void {
    const data = this.showSpansLayer() ? this.spanFeatures() : EMPTY_LINES;
    this.upsertGeoJsonLayer(SPAN_SOURCE_ID, data, () => buildSpanLayers(SPAN_SOURCE_ID));
  }

  private renderLineLabels(): void {
    this.ensureLocalIcon(GIS_LINE_BADGE_ICON_ID, buildLineBadgeIcon);
    this.upsertGeoJsonLayer(LINE_LABEL_SOURCE_ID, this.lineLabelFeatures(), () =>
      buildLineLabelLayers(LINE_LABEL_SOURCE_ID, { withText: this.withText() }),
    );
  }

  private renderRegionNodes(): void {
    this.ensureLocalIcon(GIS_REGION_NODE_ICON_ID, buildRegionNodeIcon);
    this.upsertGeoJsonLayer(NODE_SOURCE_ID, this.regionNodeFeatures(), () =>
      buildRegionNodeLayers(NODE_SOURCE_ID, { withText: this.withText() }),
    );
  }

  /**
   * Ảnh nền nút vùng / thẻ tuyến sinh tại chỗ (không tải URL) — ngoại lệ FR-005 Human Owner duyệt.
   * setStyle xóa ảnh nên kiểm tra mỗi lần vẽ.
   */
  private ensureLocalIcon(
    id: string,
    build: () => { width: number; height: number; data: Uint8ClampedArray },
  ): void {
    const map = this.map;
    if (!map || map.hasImage(id)) return;
    map.addImage(id, build(), {
      pixelRatio: REGION_NODE_ICON_PIXEL_RATIO,
      sdf: true,
    });
  }

  /** G2: hover nút → tooltip tên đầy đủ (nhãn trên bản đồ chỉ là viết tắt). */
  private setMapTooltip(text: string): void {
    if (!this.map) return;
    this.map.getCanvas().title = text;
  }

  private setMapCursor(cursor: string): void {
    // Đang vẽ vùng chọn thì giữ con trỏ của công cụ vẽ.
    if (!this.map || this.drawMode() !== 'none') return;
    this.map.getCanvas().style.cursor = cursor;
  }

  private onFeatureClick(event: MapLayerMouseEvent, kind: GisCardKind): void {
    this.onMapFeatureClick(kind, String(event.features?.[0]?.properties?.['id'] ?? ''));
  }

  /** Bấm nút / thẻ tuyến / cột trên bản đồ = zoom + mở thẻ (không xử lý khi đang vẽ vùng chọn). */
  protected onMapFeatureClick(kind: GisCardKind, id: string): void {
    if (this.drawMode() !== 'none' || !id) return;
    this.openCard({ kind, id });
  }

  /** Dây: tầng tuyến → thẻ Tuyến; tầng cột → thẻ Khoảng cột. Bấm trúng cột thì để handler cột xử lý. */
  private onSpanClick(event: MapLayerMouseEvent): void {
    const map = this.map;
    if (!map || this.drawMode() !== 'none') return;
    const hitTower =
      map.getLayer(TOWER_POINTS_LAYER_ID) &&
      map.queryRenderedFeatures(event.point, { layers: [TOWER_POINTS_LAYER_ID] }).length > 0;
    if (hitTower) return;
    const properties = event.features?.[0]?.properties;
    const isTowerBand = this.zoomBand() === 'tower';
    const id = String((isTowerBand ? properties?.['id'] : properties?.['lineId']) ?? '');
    if (id) this.openCard({ kind: isTowerBand ? 'span' : 'line', id });
  }

  protected onZoomChanged(zoom: number): void {
    this.mapZoom.set(zoom);
    this.syncViewBounds();
  }

  private syncViewBounds(): void {
    const bounds = this.map?.getBounds();
    if (!bounds) return;
    this.viewBounds.set([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]);
  }

  // ─────────────────────────────────────────────────────────────
  // FE-REQ-207 FR-011..FR-014: thẻ chi tiết
  // ─────────────────────────────────────────────────────────────

  /** Bấm bất kỳ đối tượng = zoom tới nó + mở thẻ của nó (không popup, không màn mới). */
  protected openCard(target: GisCardTarget): void {
    this.selectedEntity.set(null);
    this.card.set(target);
    this.cardTab.set('open');
    this.historyPage.set(1);
    this.towerHistory.set(EMPTY_HISTORY);
    const coordinates = this.coordinatesFor(target);
    if (coordinates.length) this.fitToCoordinates(coordinates);
  }

  /** Đóng thẻ không đổi zoom (FR-011). */
  protected closeCard(): void {
    this.card.set(null);
    this.towerHistory.set(EMPTY_HISTORY);
  }

  protected fitToCoordinates(coordinates: readonly Lnglat[]): void {
    if (!this.map) return;
    const coords = coordinates.map(([lng, lat]): [number, number] => [lng, lat]);
    fitLocalGisBounds(this.map, coords, FIT_PADDING_PX, FIT_MAX_ZOOM);
  }

  protected selectCardTab(tab: GisCardTab): void {
    this.cardTab.set(tab);
    const target = this.card();
    if (tab === 'history' && target?.kind === 'tower') this.loadTowerHistory(target.id, 1);
  }

  protected changeHistoryPage(page: number): void {
    const target = this.card();
    if (target?.kind === 'tower') {
      this.loadTowerHistory(target.id, page);
      return;
    }
    this.historyPage.set(page);
  }

  /** FR-014: lịch sử cột qua `GET /towers/{id}/history` (route có sẵn); lỗi hiện thông báo, không thành rỗng. */
  private loadTowerHistory(towerId: string, page: number): void {
    this.towerHistory.set({ ...EMPTY_HISTORY, loading: true, page });
    this.towersApi
      .history(towerId, { page, pageSize: HISTORY_PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (history) => {
          this.towerHistory.set({
            loading: false,
            error: '',
            items: history.anomalies,
            page: history.anomaliesPagination?.page ?? page,
            totalPages: history.anomaliesPagination?.totalPages ?? 1,
          });
        },
        error: (error: unknown) => {
          const message =
            httpStatus(error) === HTTP_FORBIDDEN ? HISTORY_FORBIDDEN : HISTORY_LOAD_ERROR;
          this.towerHistory.set({ ...EMPTY_HISTORY, page, error: message });
        },
      });
  }

  protected setSearchQuery(query: string): void {
    this.searchQuery.set(query);
  }

  protected selectSearchResult(result: GisSearchResult): void {
    this.searchQuery.set('');
    this.openCard({ kind: result.kind, id: result.id });
  }

  protected searchKindLabel(kind: GisSearchKind): string {
    return SEARCH_KIND_LABELS[kind];
  }

  protected openAnomalyAsset(anomaly: GisAnomalyFeature): void {
    if (anomalyAssetType(anomaly) === 'Span') {
      if (anomaly.spanId) this.openCard({ kind: 'span', id: anomaly.spanId });
      return;
    }
    if (anomaly.towerId) this.openCard({ kind: 'tower', id: anomaly.towerId });
  }

  protected anomalyAssetLabel(anomaly: GisAnomalyFeature): string {
    if (anomalyAssetType(anomaly) === 'Span') return `Dây ${anomaly.spanCode || MISSING}`;
    const code = anomaly.towerCode || this.towersById().get(anomaly.towerId ?? '')?.towerCode;
    return `Cột ${code || MISSING}`;
  }

  protected levelOf(anomaly: GisAnomalyFeature): GisSeverityLevel | null {
    return openSeverityLevel(anomaly.severity);
  }

  protected levelText(level: GisSeverityLevel | null): string {
    return level ? GIS_SEVERITY_LABELS[level] : 'Không có lỗi mở';
  }

  protected levelColor(level: GisSeverityLevel | null): string {
    return severityFillColor(level, GIS_NEUTRAL_NODE_COLOR);
  }

  private lineTooltip(line: GisLineNode): string {
    return `${line.lineCode} · ${line.name || MISSING} · ${line.towerIds.length} cột`;
  }

  private regionNode(id: string): GisRegionNode | undefined {
    const { provinces, wards } = this.hierarchy();
    return provinces.find((node) => node.id === id) ?? wards.find((node) => node.id === id);
  }

  private lineAllowed(
    line: GisLine,
    regionId: string,
    allowed: ReadonlySet<string> | null,
  ): boolean {
    if (!regionId) return true;
    if (allowed) return allowed.has(line.id);
    // Chưa có cây khu vực (GET /regions lỗi/chưa về): lọc theo vùng của tuyến.
    return line.regionId === regionId;
  }

  private towerInRegion(tower: GisTower, regionId: string): boolean {
    if (tower.regionId === regionId) return true;
    const placement = this.hierarchy().towerPlacement.get(tower.id);
    return placement?.provinceId === regionId || placement?.wardId === regionId;
  }

  private towerCoordinates(towerIds: readonly string[]): Lnglat[] {
    const towers = this.towersById();
    const coordinates: Lnglat[] = [];
    for (const id of towerIds) {
      const tower = towers.get(id);
      if (tower) coordinates.push([tower.longitude, tower.latitude]);
    }
    return coordinates;
  }

  private coordinatesFor(target: GisCardTarget): readonly Lnglat[] {
    if (target.kind === 'tower') return this.towerCoordinates([target.id]);
    if (target.kind === 'span') return this.spansById().get(target.id)?.coordinates ?? [];
    if (target.kind === 'line') return this.lineCoordinates(target.id);
    return this.towerCoordinates(this.regionNode(target.id)?.towerIds ?? []);
  }

  private lineCoordinates(lineId: string): readonly Lnglat[] {
    const line = this.hierarchy().lines.find((item) => item.id === lineId);
    if (!line) return [];
    const coordinates = this.towerCoordinates(line.towerIds);
    if (coordinates.length) return coordinates;
    return line.spanIds.flatMap((id) => this.spansById().get(id)?.coordinates ?? []);
  }

  /** Breadcrumb Tỉnh › Phường (› Tuyến) theo vị trí của 1 cột. */
  private placementCrumbs(placement: GisTowerPlacement | undefined): CardCrumb[] {
    if (!placement) return [];
    const crumbs: CardCrumb[] = [];
    const province = this.regionNode(placement.provinceId);
    if (province)
      crumbs.push({ target: { kind: 'province', id: province.id }, label: province.name });
    const ward = placement.wardId ? this.regionNode(placement.wardId) : undefined;
    if (ward) crumbs.push({ target: { kind: 'ward', id: ward.id }, label: ward.name });
    return crumbs;
  }

  private lineCrumb(lineId: string | undefined): CardCrumb[] {
    const line = lineId ? this.linesById().get(lineId) : undefined;
    return line ? [{ target: { kind: 'line', id: line.id }, label: line.lineCode }] : [];
  }

  private lineLabel(lineId: string | undefined): string {
    const line = lineId ? this.linesById().get(lineId) : undefined;
    if (!line) return MISSING;
    return line.name ? `${line.lineCode} – ${line.name}` : line.lineCode;
  }

  private summarize(scope: GisAssetScope): GisScopeSummary {
    return summarizeScope(scope, this.hierarchyInput(), this.hierarchy());
  }

  private regionCardView(target: GisCardTarget): GisCardView | null {
    const node = this.regionNode(target.id);
    if (!node) return null;
    const summary = this.summarize(node);
    const parent = node.parentId ? this.regionNode(node.parentId) : undefined;
    const facts: CardFact[] = [{ label: 'Tên đầy đủ', value: node.name }];
    if (node.level === 'ward') facts.push({ label: 'Thuộc', value: parent?.name ?? MISSING });
    return {
      target,
      kindLabel: CARD_KIND_LABELS[node.level],
      title: node.name,
      crumbs: parent ? [{ target: { kind: 'province', id: parent.id }, label: parent.name }] : [],
      currentLabel: node.name,
      counts: `${summary.lineCount} tuyến · ${summary.towerCount} cột · ${summary.spanCount} khoảng cột`,
      facts,
      summary,
      showLines: true,
      towerLinkId: null,
    };
  }

  private lineCardView(target: GisCardTarget): GisCardView | null {
    const line: GisLineNode | undefined = this.hierarchy().lines.find(
      (item) => item.id === target.id,
    );
    if (!line) return null;
    const placement = line.towerIds.length
      ? this.hierarchy().towerPlacement.get(line.towerIds[0])
      : undefined;
    const wardNames = line.wardIds
      .map((id) => this.regionNode(id)?.name)
      .filter(Boolean)
      .join(', ');
    return {
      target,
      kindLabel: CARD_KIND_LABELS.line,
      title: line.name ? `${line.lineCode} – ${line.name}` : line.lineCode,
      crumbs: this.placementCrumbs(placement),
      currentLabel: line.lineCode,
      counts: null,
      facts: [
        { label: 'Mã tuyến', value: line.lineCode },
        { label: 'Tên tuyến', value: line.name || MISSING },
        { label: 'Cấp điện áp', value: line.voltageKv === null ? MISSING : `${line.voltageKv} kV` },
        { label: 'Phường/Xã', value: wardNames || MISSING },
        { label: 'Số cột', value: String(line.towerIds.length) },
        { label: 'Tổng chiều dài', value: formatMeters(line.totalLengthMeters) },
      ],
      summary: this.summarize(line),
      showLines: false,
      towerLinkId: null,
    };
  }

  private towerCardView(target: GisCardTarget): GisCardView | null {
    const tower = this.towersById().get(target.id);
    if (!tower) return null;
    const lineId = tower.transmissionLineId;
    const summary = this.summarize({
      towerIds: [tower.id],
      spanIds: [],
      lineIds: lineId ? [lineId] : [],
    });
    return {
      target,
      kindLabel: CARD_KIND_LABELS.tower,
      title: tower.towerCode || MISSING,
      crumbs: [
        ...this.placementCrumbs(this.hierarchy().towerPlacement.get(tower.id)),
        ...this.lineCrumb(lineId),
      ],
      currentLabel: tower.towerCode || MISSING,
      counts: null,
      facts: [
        { label: 'Mã cột', value: tower.towerCode || MISSING },
        { label: 'Tuyến', value: this.lineLabel(lineId) },
        { label: 'Loại cột', value: tower.towerType || MISSING },
        { label: 'Địa chỉ', value: tower.address || MISSING },
        { label: 'Lỗi đang mở', value: String(summary.open.length) },
      ],
      summary,
      showLines: false,
      towerLinkId: tower.id,
    };
  }

  private spanCardView(target: GisCardTarget): GisCardView | null {
    const span = this.spansById().get(target.id);
    if (!span) return null;
    const anchorTowerId = span.fromTowerId || span.toTowerId;
    const placement = anchorTowerId
      ? this.hierarchy().towerPlacement.get(anchorTowerId)
      : undefined;
    const summary = this.summarize({
      towerIds: [],
      spanIds: [span.id],
      lineIds: [span.transmissionLineId],
    });
    return {
      target,
      kindLabel: CARD_KIND_LABELS.span,
      title: span.spanCode || MISSING,
      crumbs: [...this.placementCrumbs(placement), ...this.lineCrumb(span.transmissionLineId)],
      currentLabel: span.spanCode || MISSING,
      counts: null,
      facts: [
        { label: 'Mã khoảng cột', value: span.spanCode || MISSING },
        { label: 'Tuyến', value: this.lineLabel(span.transmissionLineId) },
        { label: 'Chiều dài', value: formatMeters(span.lengthMeters) },
        { label: 'Lỗi đang mở', value: String(summary.open.length) },
      ],
      summary,
      showLines: false,
      towerLinkId: null,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // FE-REQ-207 FR-015 / FR-016: lọc 2 cấp + chỉ hiện tài sản có lỗi
  // ─────────────────────────────────────────────────────────────

  protected changeProvince(provinceId: string): void {
    this.provinceFilter.set(provinceId);
    this.wardFilter.set('');
    this.changeRegion(provinceId);
  }

  protected changeWard(wardId: string): void {
    this.wardFilter.set(wardId);
    this.changeRegion(wardId || this.provinceFilter());
  }

  /** Lọc vùng phía BE: `GET /gis/infrastructure?administrativeAreaId=` (BE gồm cả vùng con). */
  protected changeRegion(regionId: string): void {
    if (this.regionFilter() === regionId) return;
    this.regionFilter.set(regionId);
    this.selectedLineId.set('');
    this.loadGisData();
  }

  /** Lọc 1 tuyến trên dữ liệu đã tải và căn khung theo các cột của tuyến. */
  protected selectLine(lineId: string): void {
    this.selectedLineId.set(lineId);
    this.renderAllLayers();
    this.fitMapBounds();
  }

  protected toggleOnlyDefects(): void {
    this.onlyDefects.update((value) => !value);
    this.renderAllLayers();
  }

  /** "Toàn bộ": bỏ mọi lọc và căn theo toàn bộ dữ liệu trong phạm vi được phân quyền. */
  protected showFullExtent(): void {
    this.selectedLineId.set('');
    this.provinceFilter.set('');
    this.wardFilter.set('');
    if (this.regionFilter()) {
      this.changeRegion('');
      return;
    }
    this.renderAllLayers();
    this.fitMapBounds();
  }

  protected toggleLayer(type: 'towers' | 'spans'): void {
    if (type === 'spans') {
      this.showSpansLayer.update((v) => !v);
      this.renderSpans();
      return;
    }
    this.showTowersLayer.update((v) => !v);
    this.renderTowers();
  }

  protected fitMapBounds(): void {
    if (!this.map) return;
    const coords = this.fitCoordinates().map(([lng, lat]): [number, number] => [lng, lat]);
    fitLocalGisBounds(this.map, coords, FIT_PADDING_PX, FIT_MAX_ZOOM);
  }

  protected closeDrawer(): void {
    this.selectedEntity.set(null);
    this.closeCard();
  }

  protected effectiveAnomalyStatus(anomaly: GisAnomalyFeature): string {
    const fromHistory =
      this.anomalyHistory.getReview(anomaly.anomalyId) || this.anomalyHistory.getReview(anomaly.id);
    if (fromHistory) {
      return fromHistory.validationStatus;
    }
    return anomaly.status;
  }

  protected isAnomalyClosed(anomaly: GisAnomalyFeature): boolean {
    const status = this.effectiveAnomalyStatus(anomaly).toLowerCase();
    return status === 'resolved' || status === 'rejected' || status === 'dismissed';
  }

  protected toAnomalyItem(feature: GisAnomalyFeature): AnomalyItem {
    const effectiveStatus = this.effectiveAnomalyStatus(feature);
    return {
      id: feature.anomalyId || feature.id,
      mediaUrl: feature.imageUrl || '/images/defect-preview-frame.png',
      towerId: feature.towerId ?? null,
      towerCode: feature.towerCode || null,
      missionCode: null,
      missionName: feature.towerCode
        ? `Khảo sát vị trí ${feature.towerCode}`
        : 'Kiểm tra lưới điện',
      categoryName: feature.category,
      categoryCode: null,
      validationStatus: (effectiveStatus as AnomalyValidationStatus) || 'Pending',
      analystNotes: '',
      aiSource: 'Cloud (Server)',
      analysisRunId: null,
      executionLocation: 'Cloud',
      supersededById: null,
      createdAt: feature.detectedAt || new Date().toISOString(),
      severity: Math.round(feature.severity),
      isEmergency: feature.severity >= 4,
    };
  }

  protected navigateToReview(anomalyId: string, anomalyFeature?: GisAnomalyFeature): void {
    this.notificationsStore?.markReadByReference('detectedanomaly', anomalyId);
    const feature =
      anomalyFeature ??
      this.anomalies().find((a) => a.anomalyId === anomalyId || a.id === anomalyId);
    let anomalyItem: AnomalyItem | undefined;
    if (feature) {
      anomalyItem = this.toAnomalyItem(feature);
      const aliasIds = [anomalyId, feature.id, feature.anomalyId].filter((id): id is string =>
        Boolean(id),
      );
      this.anomalyHistory.cacheItem(anomalyItem, aliasIds);
    }
    void this.router.navigate(['/ai-review', anomalyId], {
      state: anomalyItem ? { anomaly: anomalyItem } : undefined,
    });
  }

  protected regionName(regionId: string | undefined): string {
    return regionId ? (this.regionNames().get(regionId) ?? '') : '';
  }

  protected openAnomaliesForTower(towerId: string, towerCode?: string): number {
    return this.anomalies().filter(
      (anomaly) =>
        (anomaly.towerId === towerId || Boolean(towerCode && anomaly.towerCode === towerCode)) &&
        !this.isAnomalyClosed(anomaly),
    ).length;
  }

  protected anomaliesForTower(towerId: string, towerCode?: string): readonly GisAnomalyFeature[] {
    return this.anomalies().filter(
      (anomaly) =>
        anomaly.towerId === towerId || Boolean(towerCode && anomaly.towerCode === towerCode),
    );
  }

  protected needsAiReview(anomaly: GisAnomalyFeature): boolean {
    const status = this.effectiveAnomalyStatus(anomaly).toLowerCase();
    return status === 'pending' || status === 'inreview';
  }

  /** GIS severity = category severity weight × 5 (0–5). */
  protected severityLabel(severity: number): string {
    return (Math.round(severity * 10) / 10).toString();
  }

  protected anomalyStatusLabel(status: string): string {
    return anomalyStatusLabel(status);
  }
}
