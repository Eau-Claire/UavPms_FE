import { DatePipe } from '@angular/common';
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
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapMouseEvent,
  Marker,
  Popup,
} from 'maplibre-gl';
import { finalize } from 'rxjs';
import {
  LocalMapMode,
  buildLocalGisStyle,
  countOutsideCoverage,
  createLocalGisMap,
  filterValidCoordinates,
  fitLocalGisBounds,
  isValidCoordinate,
  setLocalGisLines,
} from '../../../../shared/gis/local-gis';
import {
  buildDefectIconImage,
  buildDefectLayers,
  buildTowerClusterSource,
  buildTowerLayers,
  defectIconImageId,
  GIS_SEVERITY_COLORS,
  GIS_SEVERITY_LABELS,
  GIS_SEVERITY_LEVELS,
  lineColorFor,
  spanLineWidthExpression,
  summarizeTowerDefects,
  TowerDefectSummary,
} from '../../../../shared/gis/gis-style';
import { ToastService } from '../../../../core/toast/toast.service';
import { GeoJsonPolygon, RegionLookup, SelectableAsset } from '../../../../models/assets.models';
import { Auth } from '../../../../core/auth/auth';
import { isManagerRole } from '../../../../core/auth/roles';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import { MissionTargetSelection, MissionTargetTower } from '../../../missions/data-access/mission-target-selection';
import { NotificationsStore } from '../../../notifications/data-access/notifications-store';
import { anomalyStatusLabel } from '../../../towers/data-access/tower-labels';
import { AnomalyItem, AnomalyValidationStatus } from '../../../analyst-review/data-access/anomaly-api';
import { AnomalyHistoryService } from '../../../analyst-review/data-access/anomaly-history.service';
import {
  GisAlert,
  GisAnomalyFeature,
  GisApi,
  GisLine,
  GisSpan,
  GisTower,
} from '../../data-access/gis-api';
import { buildTowerPopupContent, towerDetailUrl } from './gis-tower-popup';

export type MapType = LocalMapMode;
export type GisFloatingPanel = 'towers' | 'legend' | null;
export type SelectionDrawMode = 'none' | 'rectangle' | 'polygon';
export type SelectionUxState = 'idle' | 'choosing' | 'drawing-rectangle' | 'drawing-polygon' | 'editing' | 'querying' | 'success' | 'empty' | 'error';

interface GisLatLng {
  lat: number;
  lng: number;
}

const SELECTION_SOURCE_ID = 'gis-selection-overlay';
const SELECTION_FILL_LAYER_ID = 'gis-selection-fill';
const SELECTION_LINE_LAYER_ID = 'gis-selection-line';
/** Lớp khoảng cột (BE-REQ-201 FR-009): GeoJSON local, màu theo tuyến (FE-REQ-206 FR-006). */
const SPAN_SOURCE_ID = 'gis-span-lines';
/** FE-REQ-206: cột vẽ bằng GeoJSON cluster thay DOM Marker; lỗi là source riêng không gom cụm. */
const TOWER_SOURCE_ID = 'gis-towers';
const DEFECT_SOURCE_ID = 'gis-defects';
const TOWER_CLUSTERS_LAYER_ID = `${TOWER_SOURCE_ID}-clusters`;
const TOWER_POINTS_LAYER_ID = `${TOWER_SOURCE_ID}-points`;
const DEFECT_ICONS_LAYER_ID = `${DEFECT_SOURCE_ID}-icons`;
const EMERGENCY_RING_LAYER_ID = `${DEFECT_SOURCE_ID}-emergency-ring`;
const HOVER_LAYER_IDS = [TOWER_CLUSTERS_LAYER_ID, TOWER_POINTS_LAYER_ID, DEFECT_ICONS_LAYER_ID, SPAN_SOURCE_ID];
const EMPTY_POINTS: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] };
const FIT_PADDING_PX = 48;
const FIT_MAX_ZOOM = 15;
const CLUSTER_FALLBACK_ZOOM_STEP = 2;
/** Nhấp nháy nhẹ: 1 chu kỳ 1.6 s, cập nhật ~10 lần/giây để không vẽ lại liên tục 60 fps. */
const EMERGENCY_PULSE_PERIOD_MS = 1600;
const EMERGENCY_PULSE_STEP_MS = 100;
const EMERGENCY_PULSE_MIN_OPACITY = 0.3;
const EMERGENCY_PULSE_RANGE = 0.6;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const REGIONS_LOAD_ERROR = 'Không tải được khu vực';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export const rectangleToPolygon = (first: { lat: number; lng: number }, second: { lat: number; lng: number }): GeoJsonPolygon => {
  const west = Math.min(first.lng, second.lng); const east = Math.max(first.lng, second.lng);
  const south = Math.min(first.lat, second.lat); const north = Math.max(first.lat, second.lat);
  return { type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] };
};

type SelectedGisEntity =
  | { type: 'tower'; data: GisTower }
  | { type: 'anomaly'; data: GisAnomalyFeature }
  | { type: 'alert'; data: GisAlert };

@Component({
  selector: 'app-gis-monitoring',
  imports: [DatePipe, RouterLink, FormsModule],
  templateUrl: './gis-monitoring.html',
  styleUrl: './gis-monitoring.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class GisMonitoring implements AfterViewInit, OnDestroy {
  private readonly gisApi = inject(GisApi);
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
  /** The anomaly drawer links to `/ai-review/:id` only for roles that route allows. */
  protected readonly canReviewAnomalies = computed(() => canAccess(this.auth.user()?.role, ROUTE_ROLES.aiReview));

  private map: MapLibreMap | null = null;
  private selectionResultMarkers: Marker[] = [];
  private confirmedTargetMarkers: Marker[] = [];
  private tempVertexMarkers: Marker[] = [];
  private towerPopup: Popup | null = null;
  private pulseFrameId: number | null = null;
  private lastPulseAt = 0;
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
  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly regionFilter = signal('');
  private readonly regionNames = computed(() => new Map(this.regions().map((region) => [region.id, region.name])));

  // FE-REQ-206 FR-008: lọc Khu vực → Tuyến. Tuyến lấy từ lines[] của /gis/infrastructure (đã theo phạm vi user).
  protected readonly lines = signal<readonly GisLine[]>([]);
  /** Khu vực có tuyến, nhớ từ lần tải toàn phạm vi để danh sách không co lại sau khi lọc 1 khu vực. */
  private readonly lineRegionIds = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly regionsError = signal('');
  protected readonly selectedLineId = signal('');
  private readonly linesById = computed(() => new Map(this.lines().map((line) => [line.id, line])));
  protected readonly regionOptions = computed(() => {
    const withLines = this.lineRegionIds();
    const current = this.regionFilter();
    return this.regions()
      .filter((region) => withLines.has(region.id) || region.id === current)
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  });
  protected readonly lineOptions = computed(() => {
    const regionId = this.regionFilter();
    const list = regionId ? this.lines().filter((line) => line.regionId === regionId) : [...this.lines()];
    return list.sort((a, b) => a.lineCode.localeCompare(b.lineCode, 'vi'));
  });
  protected readonly lineColor = lineColorFor;
  protected readonly severityLevels = GIS_SEVERITY_LEVELS;
  protected readonly severityColors = GIS_SEVERITY_COLORS;
  protected readonly severityLabels = GIS_SEVERITY_LABELS;

  // State signals
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly activePanel = signal<GisFloatingPanel>(null);
  protected readonly selectedEntity = signal<SelectedGisEntity | null>(null);
  protected readonly selectedMarkerId = signal<string>('');
  protected readonly drawMode = signal<SelectionDrawMode>('none');
  protected readonly uxState = signal<SelectionUxState>('idle');
  protected readonly showSelectionPopup = signal(false);
  protected readonly hasBoundary = signal(false);
  protected readonly spatialLoading = signal(false);
  protected readonly spatialMessage = signal('');
  protected readonly spatialAssets = signal<readonly SelectableAsset[]>([]);
  protected readonly drawingInstruction = computed(() => this.drawMode() === 'rectangle'
    ? 'Nhấn và kéo trên bản đồ để tạo vùng.'
    : this.drawMode() === 'polygon' ? 'Nhấp để đặt từng điểm.\nNhấp điểm đầu để hoàn tất.' : '');
  protected readonly missionCtaLabel = computed(() => this.targetSelection.count() ? `Lập đánh giá tiền bay (${this.targetSelection.count()})` : 'Lập đánh giá tiền bay');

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
  protected readonly showDefectsLayer = signal(true);
  protected readonly showAlertsLayer = signal(true);
  protected readonly showSpansLayer = signal(true);

  // Assets panel state & synchronized region filtering
  protected readonly assetSearchQuery = signal('');
  protected readonly visibleTowers = computed(() => {
    const regionId = this.regionFilter();
    const lineId = this.selectedLineId();
    let list = this.towers();
    if (regionId) list = list.filter((tower) => tower.regionId === regionId);
    if (lineId) list = list.filter((tower) => tower.transmissionLineId === lineId);
    return list;
  });
  private readonly drawableTowers = computed(() =>
    filterValidCoordinates(this.visibleTowers(), (tower) => ({ latitude: tower.latitude, longitude: tower.longitude })),
  );
  private readonly visibleSpans = computed(() => {
    const lineId = this.selectedLineId();
    return lineId ? this.spans().filter((span) => span.transmissionLineId === lineId) : this.spans();
  });
  /** FR-008: khung căn theo đúng các cột đang hiện (toàn phạm vi, khu vực hoặc tuyến đã chọn). */
  protected readonly fitCoordinates = computed<readonly (readonly [number, number])[]>(() =>
    this.drawableTowers().map((tower) => [tower.longitude, tower.latitude] as const),
  );
  /** FR-002: điểm ngoài vùng phủ PMTiles vẫn vẽ trên nền trống; chỉ báo số lượng. */
  protected readonly outsideCoverageCount = computed(() => countOutsideCoverage(this.visibleTowers()));
  /** FR-003/FR-005: 1 Point/cột cho source cluster, màu theo tuyến. */
  protected readonly towerFeatures = computed<FeatureCollection<Point>>(() => ({
    type: 'FeatureCollection',
    features: this.drawableTowers().map((tower) => ({
      type: 'Feature',
      properties: {
        id: tower.id,
        code: tower.towerCode,
        color: lineColorFor(tower.transmissionLineId),
        lineId: tower.transmissionLineId ?? '',
      },
      geometry: { type: 'Point', coordinates: [tower.longitude, tower.latitude] },
    })),
  }));
  /** FR-007: 1 icon/cột theo mức cao nhất của lỗi đang mở; cảnh báo mở = Emergency. */
  protected readonly defectFeatures = computed<FeatureCollection<Point>>(() => {
    const features: Feature<Point>[] = [];
    for (const tower of this.drawableTowers()) {
      const summary = this.towerDefectSummary(tower);
      if (!summary.level) continue;
      features.push({
        type: 'Feature',
        properties: { towerId: tower.id, defectLevel: summary.level, emergency: summary.emergency, openCount: summary.openCount },
        geometry: { type: 'Point', coordinates: [tower.longitude, tower.latitude] },
      });
    }
    return { type: 'FeatureCollection', features };
  });
  private readonly hasEmergency = computed(() =>
    this.defectFeatures().features.some((feature) => feature.properties?.['emergency'] === true),
  );
  /** FR-009: chú giải chỉ liệt kê tuyến có cột đang hiện. */
  protected readonly legendLines = computed(() => {
    const shownLineIds = new Set(this.visibleTowers().map((tower) => tower.transmissionLineId));
    return this.lineOptions().filter((line) => shownLineIds.has(line.id));
  });
  protected readonly hasTowerWithoutLine = computed(() => this.visibleTowers().some((tower) => !tower.transmissionLineId));
  protected readonly filteredAssets = computed(() => {
    const q = this.assetSearchQuery().trim().toLowerCase();
    const list = this.visibleTowers();
    if (!q) return list;
    return list.filter((t) =>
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
    if (this.map && isValidCoordinate(tower.latitude, tower.longitude)) {
      this.map.flyTo({ center: [tower.longitude, tower.latitude], zoom: 17, duration: 800 });
      this.selectedEntity.set({ type: 'tower', data: tower });
    }
  }

  // Filters
  protected readonly searchCode = signal('');
  protected readonly severityFilter = signal<string>('');
  protected readonly statusFilter = signal<string>('');

  // Computed metrics
  protected readonly totalTowersCount = computed(() => this.visibleTowers().length);
  /** Chỉ đếm các sự cố đang mở (loại trừ Resolved và Rejected / Báo động giả) */
  protected readonly activeDefectsCount = computed(() =>
    this.anomalies().filter((a) => !this.isAnomalyClosed(a)).length,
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

      if (query && !item.towerCode.toLowerCase().includes(query) && !item.category.toLowerCase().includes(query)) {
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
    this.stopEmergencyPulse();
    this.closeTowerPopup();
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
      zoom: 12,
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
    // setStyle (PMTiles lỗi → schematic) xóa mọi source/layer: vẽ lại cột, lỗi, khoảng cột.
    map.on('style.load', () => this.renderAllLayers());

    // FE-REQ-206 FR-004: click cụm → zoom vào; click cột/icon lỗi → popup; hover → con trỏ tay.
    map.on('click', TOWER_CLUSTERS_LAYER_ID, (e: MapLayerMouseEvent) => this.zoomIntoCluster(e));
    map.on('click', TOWER_POINTS_LAYER_ID, (e: MapLayerMouseEvent) => this.onTowerFeatureClick(e));
    map.on('click', DEFECT_ICONS_LAYER_ID, (e: MapLayerMouseEvent) => this.onTowerFeatureClick(e));
    for (const layerId of HOVER_LAYER_IDS) {
      map.on('mouseenter', layerId, () => this.setMapCursor('pointer'));
      map.on('mouseleave', layerId, () => this.setMapCursor(''));
    }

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
    if (this.drawMode() !== 'rectangle' || !this.isRectDragging || !this.rectStartLatLng || !this.map) return;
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
    vertexEl.className = isFirst ? 'leaflet-editing-icon first-vertex-marker' : 'leaflet-editing-icon';
    vertexEl.style.width = isFirst ? '14px' : '10px';
    vertexEl.style.height = isFirst ? '14px' : '10px';

    if (isFirst) {
      vertexEl.title = 'Nhấp vào đây để hoàn tất vùng';
      vertexEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (this.polygonVertices().length >= 3) this.completePolygon();
      });
    }

    this.tempVertexMarkers.push(new Marker({ element: vertexEl }).setLngLat([point.lng, point.lat]).addTo(this.map));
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
    this.gisApi.spatialQuery(regionId ? { geometry, filters: { regionId } } : { geometry }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.spatialLoading.set(false)),
    ).subscribe({
      next: (assets) => {
        const uniqueAssets = assets.filter((asset, index, list) => list.findIndex((item) => item.towerId === asset.towerId) === index);
        this.spatialAssets.set(uniqueAssets);
        this.uxState.set(uniqueAssets.length ? 'success' : 'empty');
        this.spatialMessage.set(uniqueAssets.length ? '' : 'Không có cột điện trong vùng này.');
        this.renderSpatialAssets();
      },
      error: (error: unknown) => {
        const status = error instanceof Object && 'status' in error ? Number(error.status) : 0;
        this.uxState.set('error');
        this.spatialMessage.set(status === 401 || status === 403 ? 'Bạn không có quyền truy vấn cột điện trong vùng này.' : 'Không thể truy vấn cột điện trong vùng.');
      },
    });
  }

  /** Open the tower drawer for a spatial-query candidate. */
  protected inspectAsset(asset: SelectableAsset): void {
    const tower = this.towers().find((t) => t.id === asset.towerId || t.towerCode === asset.code) ?? {
      id: asset.towerId,
      regionId: '',
      towerCode: asset.code,
      latitude: asset.latitude,
      longitude: asset.longitude,

    };
    this.selectedEntity.set({ type: 'tower', data: tower });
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
          coordinates: activePolygon.coordinates.map((ring) => ring.map(([lng, lat]) => [lng, lat])),
        },
      });
    }
    const vertices = this.polygonVertices();
    if (vertices.length > 0) {
      const lineCoords = vertices.map((p) => [p.lng, p.lat]);
      if (this.tempRubberbandEnd) lineCoords.push([this.tempRubberbandEnd.lng, this.tempRubberbandEnd.lat]);
      if (lineCoords.length > 1) {
        features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: lineCoords } });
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
    if (this.canCreateMission() && this.targetSelection.count()) void this.router.navigate(['/pre-mission/new']);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && (this.drawMode() !== 'none' || this.uxState() === 'editing')) this.cancelActiveTool();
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
      this.selectionResultMarkers.push(new Marker({ element: dot }).setLngLat([asset.longitude, asset.latitude]).addTo(this.map!));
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
      this.confirmedTargetMarkers.push(new Marker({ element: el }).setLngLat([asset.longitude, asset.latitude]).addTo(this.map!));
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
    this.closeTowerPopup();
    this.targetSelection.clear();
    this.clearBoundary();
    this.renderAllLayers();
    const regionId = this.regionFilter();
    this.gisApi.getAllGisData(regionId ? { administrativeAreaId: regionId } : {})
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => {
          this.towers.set(data.towers);
          this.lines.set(data.lines);
          this.rememberLineRegions(data.lines, regionId);
          this.spans.set(data.spans);
          this.anomalies.set(data.anomalies);
          this.alerts.set(data.alerts);
          // FR-001: không đổi nền theo vùng phủ; điểm ngoài vùng chỉ hiện badge (outsideCoverageCount).
          this.renderAllLayers();
          this.fitMapBounds();
        },
        error: (error: unknown) => {
          const status = error instanceof Object && 'status' in error ? Number(error.status) : 0;
          const msg = status === 403 ? '403 — Bạn không có quyền xem dữ liệu GIS.' : 'Không thể tải dữ liệu GIS. Vui lòng thử lại.';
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

  /** Toàn phạm vi → thay danh sách; đang lọc 1 khu vực → chỉ bổ sung, để các khu vực khác vẫn chọn được. */
  private rememberLineRegions(lines: readonly GisLine[], regionId: string): void {
    const loaded = lines.map((line) => line.regionId).filter((id) => Boolean(id));
    if (!regionId) {
      this.lineRegionIds.set(new Set(loaded));
      return;
    }
    this.lineRegionIds.update((previous) => new Set([...previous, ...loaded]));
  }

  private loadRegions(): void {
    this.gisApi.getRegions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (regions) => {
        this.regions.set(regions);
        this.regionsError.set('');
      },
      // FR-011: không im lặng — thanh lọc hiện lỗi, bản đồ vẫn dùng được với dữ liệu GIS.
      error: () => {
        this.regions.set([]);
        this.regionsError.set(REGIONS_LOAD_ERROR);
      },
    });
  }

  private renderAllLayers(): void {
    // Thứ tự = thứ tự lớp: khoảng cột nằm dưới cột, icon lỗi trên cùng.
    this.renderSpans();
    this.renderTowers();
    this.renderDefects();
  }

  private clearMarkers(list: Marker[]): void {
    list.forEach((marker) => marker.remove());
    list.length = 0;
  }

  /** Cập nhật source nếu đã có, chưa có thì tạo cùng các layer. */
  private upsertGeoJsonSource(map: MapLibreMap, sourceId: string, data: FeatureCollection<Point>, create: () => void): void {
    try {
      const existing = map.getSource<GeoJSONSource>(sourceId);
      if (existing) {
        existing.setData(data);
        return;
      }
      create();
    } catch {
      // Stylesheet đang nạp (setStyle) nên chưa thêm được source/layer; handler `style.load` sẽ vẽ lại.
    }
  }

  /** FR-003: cột gom cụm; nền schematic không có glyph nên bỏ layer chữ (số cụm, mã cột). */
  private renderTowers(): void {
    const map = this.map;
    if (!map) return;
    const data = this.showTowersLayer() ? this.towerFeatures() : EMPTY_POINTS;
    this.upsertGeoJsonSource(map, TOWER_SOURCE_ID, data, () => {
      map.addSource(TOWER_SOURCE_ID, buildTowerClusterSource(data));
      for (const layer of buildTowerLayers(TOWER_SOURCE_ID, { withText: this.mapMode() === 'pmtiles' })) {
        map.addLayer(layer);
      }
    });
  }

  /** Vẽ khoảng cột active do BE trả, màu theo tuyến; tắt lớp = nạp tập rỗng. Không log tọa độ (dữ liệu GIS nhạy cảm). */
  private renderSpans(): void {
    if (!this.map) return;
    const spans = this.showSpansLayer() ? this.visibleSpans() : [];
    setLocalGisLines(this.map, spans.map((span) => span.coordinates), {
      sourceId: SPAN_SOURCE_ID,
      color: lineColorFor(null),
      featureColors: spans.map((span) => lineColorFor(span.transmissionLineId)),
      width: spanLineWidthExpression(),
    });
  }

  /** FR-007: icon lỗi ≤ 18px trên cột (source không gom cụm để Emergency luôn thấy) + vòng nhấp nháy. */
  private renderDefects(): void {
    const map = this.map;
    if (!map) return;
    const data = this.defectFeatures();
    this.upsertGeoJsonSource(map, DEFECT_SOURCE_ID, data, () => {
      this.ensureDefectIcons(map);
      map.addSource(DEFECT_SOURCE_ID, { type: 'geojson', data });
      for (const layer of buildDefectLayers(DEFECT_SOURCE_ID)) {
        map.addLayer(layer);
      }
    });
    this.syncEmergencyPulse();
  }

  /** Icon tạo cục bộ bằng RGBA (không sprite ngoài, C-01); setStyle xóa ảnh nên kiểm tra mỗi lần tạo layer. */
  private ensureDefectIcons(map: MapLibreMap): void {
    for (const level of GIS_SEVERITY_LEVELS) {
      const imageId = defectIconImageId(level);
      if (map.hasImage(imageId)) continue;
      map.addImage(imageId, buildDefectIconImage(GIS_SEVERITY_COLORS[level]), { pixelRatio: 1 });
    }
  }

  private syncEmergencyPulse(): void {
    const shouldPulse = Boolean(this.map) && this.hasEmergency() && !prefersReducedMotion();
    if (!shouldPulse) {
      this.stopEmergencyPulse();
      return;
    }
    if (this.pulseFrameId !== null) return;
    const step = (time: number) => {
      this.pulseFrameId = requestAnimationFrame(step);
      this.applyEmergencyPulse(time);
    };
    this.pulseFrameId = requestAnimationFrame(step);
  }

  private applyEmergencyPulse(time: number): void {
    if (time - this.lastPulseAt < EMERGENCY_PULSE_STEP_MS) return;
    this.lastPulseAt = time;
    const map = this.map;
    if (!map?.getLayer(EMERGENCY_RING_LAYER_ID)) return;
    const phase = (time % EMERGENCY_PULSE_PERIOD_MS) / EMERGENCY_PULSE_PERIOD_MS;
    const opacity = EMERGENCY_PULSE_MIN_OPACITY + EMERGENCY_PULSE_RANGE * Math.abs(Math.sin(phase * Math.PI));
    map.setPaintProperty(EMERGENCY_RING_LAYER_ID, 'circle-stroke-opacity', opacity);
  }

  private stopEmergencyPulse(): void {
    if (this.pulseFrameId === null) return;
    cancelAnimationFrame(this.pulseFrameId);
    this.pulseFrameId = null;
  }

  private setMapCursor(cursor: string): void {
    // Đang vẽ vùng chọn thì giữ con trỏ của công cụ vẽ.
    if (!this.map || this.drawMode() !== 'none') return;
    this.map.getCanvas().style.cursor = cursor;
  }

  private zoomIntoCluster(event: MapLayerMouseEvent): void {
    const map = this.map;
    const feature = event.features?.[0];
    if (!map || this.drawMode() !== 'none' || feature?.geometry.type !== 'Point') return;
    const clusterId = feature.properties?.['cluster_id'];
    const source = map.getSource<GeoJSONSource>(TOWER_SOURCE_ID);
    if (typeof clusterId !== 'number' || !source) return;
    const [lng, lat] = feature.geometry.coordinates;
    source.getClusterExpansionZoom(clusterId)
      .then((zoom) => map.easeTo({ center: [lng, lat], zoom }))
      // Cụm đã đổi do dữ liệu nạp lại giữa chừng: vẫn zoom gần thêm thay vì đứng yên.
      .catch(() => map.easeTo({ center: [lng, lat], zoom: map.getZoom() + CLUSTER_FALLBACK_ZOOM_STEP }));
  }

  private onTowerFeatureClick(event: MapLayerMouseEvent): void {
    if (!this.map || this.drawMode() !== 'none') return;
    const properties = event.features?.[0]?.properties;
    const towerId = String(properties?.['id'] ?? properties?.['towerId'] ?? '');
    const tower = this.towers().find((item) => item.id === towerId);
    if (!tower) return;
    this.selectedMarkerId.set(tower.id);
    this.selectedEntity.set({ type: 'tower', data: tower });
    this.showTowerPopup(tower);
  }

  private showTowerPopup(tower: GisTower): void {
    if (!this.map) return;
    const line = tower.transmissionLineId ? this.linesById().get(tower.transmissionLineId) : undefined;
    const content = buildTowerPopupContent({
      towerId: tower.id,
      towerCode: tower.towerCode,
      lineCode: line?.lineCode || null,
      lineName: line?.name || null,
      towerType: tower.towerType,
      address: tower.address,
      openDefects: this.openAnomaliesForTower(tower.id, tower.towerCode),
    });
    // Điều hướng trong SPA thay vì tải lại trang từ link thô trong popup MapLibre.
    content.querySelector('a')?.addEventListener('click', (event) => {
      event.preventDefault();
      void this.router.navigateByUrl(towerDetailUrl(tower.id));
    });
    this.closeTowerPopup();
    this.towerPopup = new Popup({ offset: 10, maxWidth: '280px' })
      .setLngLat([tower.longitude, tower.latitude])
      .setDOMContent(content)
      .addTo(this.map);
  }

  private closeTowerPopup(): void {
    this.towerPopup?.remove();
    this.towerPopup = null;
  }

  private towerDefectSummary(tower: GisTower): TowerDefectSummary {
    const severities = this.showDefectsLayer()
      ? this.anomaliesForTower(tower.id, tower.towerCode).filter((a) => !this.isAnomalyClosed(a)).map((a) => a.severity)
      : [];
    const hasOpenAlert = this.showAlertsLayer() && this.alertsForTower(tower.id, tower.towerCode).length > 0;
    return summarizeTowerDefects(severities, hasOpenAlert);
  }

  protected applyFilters(): void {
    this.renderTowers();
  }

  protected resetFilters(): void {
    this.searchCode.set('');
    this.severityFilter.set('');
    this.statusFilter.set('');
    this.renderTowers();
  }

  /** Region filter is applied server-side by GET /gis/infrastructure?administrativeAreaId=. */
  protected changeRegion(regionId: string): void {
    if (this.regionFilter() === regionId) return;
    this.regionFilter.set(regionId);
    this.selectedLineId.set('');
    this.loadGisData();
  }

  /** FR-008: lọc 1 tuyến trên dữ liệu đã tải và căn khung theo các cột của tuyến. */
  protected selectLine(lineId: string): void {
    this.selectedLineId.set(lineId);
    this.closeTowerPopup();
    this.renderAllLayers();
    this.fitMapBounds();
  }

  /** FR-008 "Toàn bộ": bỏ mọi lọc và căn theo toàn bộ dữ liệu trong phạm vi được phân quyền. */
  protected showFullExtent(): void {
    this.selectedLineId.set('');
    if (this.regionFilter()) {
      this.changeRegion('');
      return;
    }
    this.renderAllLayers();
    this.fitMapBounds();
  }

  protected toggleLayer(type: 'towers' | 'defects' | 'alerts' | 'spans'): void {
    if (type === 'spans') {
      this.showSpansLayer.update((v) => !v);
      this.renderSpans();
    } else if (type === 'towers') {
      this.showTowersLayer.update((v) => !v);
      this.renderTowers();
    } else if (type === 'defects') {
      this.showDefectsLayer.update((v) => !v);
      this.renderDefects();
    } else if (type === 'alerts') {
      this.showAlertsLayer.update((v) => !v);
      this.renderDefects();
    }
  }

  protected fitMapBounds(): void {
    if (!this.map) return;
    const coords = this.fitCoordinates().map(([lng, lat]): [number, number] => [lng, lat]);
    fitLocalGisBounds(this.map, coords, FIT_PADDING_PX, FIT_MAX_ZOOM);
  }

  protected closeDrawer(): void {
    this.selectedEntity.set(null);
    this.selectedMarkerId.set('');
    this.closeTowerPopup();
  }

  protected effectiveAnomalyStatus(anomaly: GisAnomalyFeature): string {
    const fromHistory =
      this.anomalyHistory.getReview(anomaly.anomalyId) ||
      this.anomalyHistory.getReview(anomaly.id);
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
      missionName: feature.towerCode ? `Khảo sát vị trí ${feature.towerCode}` : 'Kiểm tra lưới điện',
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
    const feature = anomalyFeature ?? this.anomalies().find((a) => a.anomalyId === anomalyId || a.id === anomalyId);
    let anomalyItem: AnomalyItem | undefined;
    if (feature) {
      anomalyItem = this.toAnomalyItem(feature);
      const aliasIds = [anomalyId, feature.id, feature.anomalyId].filter((id): id is string => Boolean(id));
      this.anomalyHistory.cacheItem(anomalyItem, aliasIds);
    }
    void this.router.navigate(['/ai-review', anomalyId], {
      state: anomalyItem ? { anomaly: anomalyItem } : undefined,
    });
  }

  protected regionName(regionId: string | undefined): string {
    return regionId ? this.regionNames().get(regionId) ?? '' : '';
  }

  protected openAnomaliesForTower(towerId: string, towerCode?: string): number {
    return this.anomalies().filter(
      (anomaly) =>
        (anomaly.towerId === towerId || Boolean(towerCode && anomaly.towerCode === towerCode)) &&
        !this.isAnomalyClosed(anomaly),
    ).length;
  }

  protected alertsForTower(towerId: string, towerCode?: string): readonly GisAlert[] {
    return this.alerts().filter((alert) => alert.towerId === towerId || Boolean(towerCode && alert.towerCode === towerCode));
  }

  protected anomaliesForTower(towerId: string, towerCode?: string): readonly GisAnomalyFeature[] {
    return this.anomalies().filter(
      (anomaly) => anomaly.towerId === towerId || Boolean(towerCode && anomaly.towerCode === towerCode),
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
