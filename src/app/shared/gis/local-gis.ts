import type { Feature, FeatureCollection, LineString } from 'geojson';
import {
  addProtocol,
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type PaddingOptions,
  type RequestParameters,
  type StyleSpecification,
} from 'maplibre-gl';
import { Protocol } from 'pmtiles';

export type LocalMapMode = 'pmtiles' | 'schematic';
export interface LocalGisCoordinate {
  latitude: number;
  longitude: number;
}
export interface LocalGisMapOptions {
  mode?: LocalMapMode;
  center?: readonly [number, number];
  zoom?: number;
  scrollZoom?: boolean;
  showZoomControl?: boolean;
  onFallbackToSchematic?: () => void;
  /** FE-REQ-207 FR-010: giới hạn kéo bản đồ (ví dụ vùng phủ PMTiles). */
  maxBounds?: LocalGisBounds;
  /** FE-REQ-207 FR-010: biến thể nền; mặc định giữ style cũ cho mission/assessment. */
  basemapVariant?: LocalBasemapVariant;
}

/** `[[minLng, minLat], [maxLng, maxLat]]`. */
export type LocalGisBounds = [[number, number], [number, number]];
export type LocalBasemapVariant = 'default' | 'light';
export interface LocalBasemapOptions {
  readonly variant?: LocalBasemapVariant;
}

export const LOCAL_PMTILES_PATH = '/maps/evnspc-south-z12.pmtiles';
export const LOCAL_PMTILES_URL = `pmtiles://${LOCAL_PMTILES_PATH}`;
export const LOCAL_GLYPHS_URL = '/maps/fonts/{fontstack}/{range}.pbf';
/** Vùng phủ thực tế của public/maps/evnspc-south-z12.pmtiles (Nam Bộ). */
export const EVNSPC_COVERAGE_BOUNDS = {
  minLat: 8.0,
  maxLat: 16.2,
  minLng: 102.0,
  maxLng: 109.6,
} as const;
export const DEFAULT_LOCAL_MAP_CENTER: readonly [number, number] = [106.7009, 10.7769];
export const DEFAULT_LOCAL_MAP_ZOOM = 12;

const MIN_LAT = -90;
const MAX_LAT = 90;
const MIN_LNG = -180;
const MAX_LNG = 180;
const PMTILES_SCHEME = 'pmtiles://';
const DEFAULT_ROUTE_ID = 'uav-local-route';
const DEFAULT_LINE_COLOR = '#1d4f91';
const DEFAULT_LINE_WIDTH = 3;
const BASEMAP_SOURCE_ID = 'basemap';
/** Đường tuyến bay (mission/assessment) co theo zoom, đủ dày để nhìn rõ nét đứt: z10 2px → z15 4px. */
const ROUTE_LINE_WIDTH_EXPRESSION: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  10,
  2,
  15,
  4,
];
const SCHEMATIC_GRID_BOUNDS = {
  minLat: 6,
  maxLat: 24,
  minLng: 100,
  maxLng: 112,
  stepDeg: 1,
} as const;
const DEFAULT_FIT_PADDING_PX = 36;
const DEFAULT_FIT_MAX_ZOOM = 16;
const SINGLE_POINT_MAX_ZOOM = 15;

interface RouteLineState {
  readonly data: FeatureCollection<LineString>;
  readonly color: string | ExpressionSpecification;
  readonly width: number | ExpressionSpecification;
  readonly dashed: boolean;
  readonly hitWidthPx: number;
}

/** Tuple `[lng, lat]` cho một đỉnh của đường LineString. */
export type LocalGisLinePath = readonly (readonly [number, number])[];
export interface LocalGisLinesOptions {
  sourceId: string;
  color?: string;
  width?: number | ExpressionSpecification;
  dashed?: boolean;
  featureColors?: readonly (string | undefined)[];
  featureProperties?: readonly (Record<string, unknown> | undefined)[];
  hitWidthPx?: number;
}

const routeLineStates = new WeakMap<MapLibreMap, Map<string, RouteLineState>>();
const routeStyleListeners = new WeakSet<MapLibreMap>();

let pmtilesProtocolRegistered = false;
const registeredCustomProtocols = new WeakSet<typeof addProtocol>();

/** Kiểm tra tọa độ WGS84 hợp lệ trước khi vẽ marker/tuyến. */
export function isValidCoordinate(latitude: unknown, longitude: unknown): boolean {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  return latitude >= MIN_LAT && latitude <= MAX_LAT && longitude >= MIN_LNG && longitude <= MAX_LNG;
}

/** Lọc bỏ an toàn bản ghi tọa độ hỏng để không làm mất dữ liệu hợp lệ. */
export function filterValidCoordinates<T>(
  items: readonly T[],
  readCoords: (item: T) => { latitude: unknown; longitude: unknown },
): T[] {
  const valid: T[] = [];
  for (const item of items) {
    const { latitude, longitude } = readCoords(item);
    if (isValidCoordinate(latitude, longitude)) valid.push(item);
  }
  return valid;
}

export function isWithinEvnspcCoverage(latitude: number, longitude: number): boolean {
  if (!isValidCoordinate(latitude, longitude)) return false;
  const { minLat, maxLat, minLng, maxLng } = EVNSPC_COVERAGE_BOUNDS;
  return latitude >= minLat && latitude <= maxLat && longitude >= minLng && longitude <= maxLng;
}

/** Số điểm hợp lệ nằm ngoài vùng phủ PMTiles nội bộ (FE-REQ-206 FR-002: hiện badge thay vì đổi nền). */
export function countOutsideCoverage(points: readonly LocalGisCoordinate[]): number {
  let count = 0;
  for (const point of points) {
    if (!isValidCoordinate(point.latitude, point.longitude)) continue;
    if (!isWithinEvnspcCoverage(point.latitude, point.longitude)) count += 1;
  }
  return count;
}

/**
 * FE-REQ-206 FR-001: luôn giữ nền PMTiles; điểm ngoài vùng phủ vẫn vẽ trên nền trống.
 * Schematic chỉ khi được yêu cầu (PMTiles lỗi tải → `attachLocalPmtilesFallback`, không WebGL → `createLocalGisMap`).
 * Tham số điểm giữ để không đổi chữ ký các màn đang gọi.
 */
export function resolveLocalMapMode(
  _points: readonly LocalGisCoordinate[],
  preferredMode: LocalMapMode = 'pmtiles',
): LocalMapMode {
  return preferredMode;
}

/** Đăng ký protocol `pmtiles` đúng một lần để mở/đóng nhiều bản đồ liên tiếp không lỗi. */
export function ensurePmtilesProtocolRegistered(
  registerFn: typeof addProtocol = addProtocol,
): boolean {
  if (registerFn === addProtocol) {
    if (pmtilesProtocolRegistered) return false;
    registerFn('pmtiles', new Protocol().tile);
    pmtilesProtocolRegistered = true;
    return true;
  }

  // Test truyền mock riêng không khóa cờ module toàn cục của addProtocol mặc định.
  if (registeredCustomProtocols.has(registerFn)) return false;
  registerFn('pmtiles', new Protocol().tile);
  registeredCustomProtocols.add(registerFn);
  return true;
}

/** Chỉ cho phép nguồn nội bộ; chặn tuyệt đối URL bản đồ/tile/glyph bên thứ ba ở runtime. */
export function isLocalOnlyMapUrl(url: string, currentOrigin?: string): boolean {
  const trimmed = url.trim();
  // Chặn chuỗi rỗng và dấu '\' để tránh bypass kiểu '/\evil.com' hoặc 'pmtiles:///\evil.com'.
  if (!trimmed || trimmed.includes('\\')) return false;

  // Chỉ cho phép data: trực tiếp, không cho lồng sau pmtiles://.
  if (trimmed.startsWith('data:')) return true;

  const target = trimmed.startsWith(PMTILES_SCHEME)
    ? trimmed.slice(PMTILES_SCHEME.length)
    : trimmed;
  if (!target || target.includes('\\')) return false;

  if (target.startsWith('blob:')) {
    if (!currentOrigin) return false;
    try {
      return new URL(target).origin === currentOrigin;
    } catch {
      return false;
    }
  }

  if (!currentOrigin) {
    return target.startsWith('/') && !target.startsWith('//') && !target.startsWith('/\\');
  }

  try {
    return new URL(target, currentOrigin).origin === currentOrigin;
  } catch {
    return false;
  }
}

export function transformLocalMapRequest(url: string, currentOrigin?: string): RequestParameters {
  const trimmed = url.trim();
  if (!isLocalOnlyMapUrl(trimmed, currentOrigin)) {
    throw new Error('Blocked external GIS request under local-only policy.');
  }
  // Web Worker của MapLibre cần URL cùng origin để tải font glyph nội bộ từ /maps/fonts.
  if (trimmed.startsWith('/') && currentOrigin) {
    return { url: new URL(trimmed, currentOrigin).href };
  }
  return { url: trimmed };
}

function buildSchematicGridGeoJson(): FeatureCollection<LineString> {
  const { minLat, maxLat, minLng, maxLng, stepDeg } = SCHEMATIC_GRID_BOUNDS;
  const features: Feature<LineString>[] = [];
  for (let lng = minLng; lng <= maxLng; lng += stepDeg) {
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, minLat],
          [lng, maxLat],
        ],
      },
    });
  }
  for (let lat = minLat; lat <= maxLat; lat += stepDeg) {
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [minLng, lat],
          [maxLng, lat],
        ],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Nền sơ đồ lưới nội bộ 100% offline khi ngoài vùng phủ PMTiles hoặc tải PMTiles lỗi. */
export function buildLocalSchematicStyle(): StyleSpecification {
  return {
    version: 8,
    sources: { 'schematic-grid': { type: 'geojson', data: buildSchematicGridGeoJson() } },
    layers: [
      { id: 'schematic-background', type: 'background', paint: { 'background-color': '#f1f5f9' } },
      {
        id: 'schematic-grid-lines',
        type: 'line',
        source: 'schematic-grid',
        paint: { 'line-color': '#cbd5e1', 'line-width': 1, 'line-dasharray': [4, 4] },
      },
    ],
  };
}

/** Style bản đồ vector nội bộ đọc từ public/maps/evnspc-south-z12.pmtiles. */
/** FE-REQ-207 FR-010: maxBounds của /gis = vùng phủ PMTiles nội bộ. */
export function localCoverageMaxBounds(): LocalGisBounds {
  const { minLat, maxLat, minLng, maxLng } = EVNSPC_COVERAGE_BOUNDS;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/** Đường chính giữ lại trên nền nhạt (schema `roads.kind` của PMTiles local). */
const LIGHT_MAIN_ROAD_KINDS = ['highway', 'major_road', 'medium_road'];
const LIGHT_BASEMAP_PAINT: Readonly<Record<string, Record<string, unknown>>> = {
  background: { 'background-color': '#f1f2f4' },
  earth: { 'fill-color': '#f6f6f5' },
  landuse: { 'fill-color': '#ececec', 'fill-opacity': 0.5 },
  water: { 'fill-color': '#d3e0e8' },
};

/**
 * Nền nhạt cho /gis: tông xám, giữ sông + tên địa danh + đường chính; ẩn ranh giới hành chính và đường/nhãn đường nhỏ
 * để ký hiệu lưới điện nổi bật. Chỉ đổi paint/filter/visibility — không thêm nguồn hay URL.
 */
function toLightBasemap(style: StyleSpecification): StyleSpecification {
  const mainRoads = ['in', ['get', 'kind'], ['literal', LIGHT_MAIN_ROAD_KINDS]];
  const layers = style.layers.map((layer) => {
    const paint = LIGHT_BASEMAP_PAINT[layer.id];
    if (paint) return { ...layer, paint: { ...(layer.paint ?? {}), ...paint } };
    if (layer.id === 'boundaries') {
      return { ...layer, layout: { ...(layer.layout ?? {}), visibility: 'none' } };
    }
    if (layer.id === 'roads' || layer.id === 'road-labels') return { ...layer, filter: mainRoads };
    return layer;
  });
  return { ...style, layers } as StyleSpecification;
}

export function buildLocalBasemapStyle(options: LocalBasemapOptions = {}): StyleSpecification {
  const style = buildDefaultBasemapStyle();
  return options.variant === 'light' ? toLightBasemap(style) : style;
}

function buildDefaultBasemapStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: LOCAL_GLYPHS_URL,
    sources: {
      basemap: {
        type: 'vector',
        url: LOCAL_PMTILES_URL,
        attribution: 'EVNSPC Local Vector Basemap (PMTiles) | UAV-PMS GIS',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#edf2f7' } },
      {
        id: 'earth',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'earth',
        paint: { 'fill-color': '#f7f5ef' },
      },
      {
        id: 'landuse',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'landuse',
        paint: { 'fill-color': '#e8f2e4', 'fill-opacity': 0.72 },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'water',
        paint: { 'fill-color': '#b8dff2' },
      },
      {
        id: 'boundaries',
        type: 'line',
        source: 'basemap',
        'source-layer': 'boundaries',
        paint: { 'line-color': '#9aa9bb', 'line-width': 1 },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'basemap',
        'source-layer': 'roads',
        paint: {
          'line-color': '#ffffff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 2.2],
        },
      },
      {
        id: 'place-labels',
        type: 'symbol',
        source: 'basemap',
        'source-layer': 'places',
        minzoom: 4,
        layout: {
          'text-field': ['coalesce', ['get', 'name:vi'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 10, 15],
          'text-allow-overlap': false,
        },
        paint: { 'text-color': '#334155', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
      },
      {
        id: 'road-labels',
        type: 'symbol',
        source: 'basemap',
        'source-layer': 'roads',
        minzoom: 10,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['coalesce', ['get', 'name:vi'], ['get', 'name'], ['get', 'ref']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
        },
        paint: { 'text-color': '#64748b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.25 },
      },
    ],
  };
}

export function buildLocalGisStyle(
  mode: LocalMapMode,
  variant: LocalBasemapVariant = 'default',
): StyleSpecification {
  return mode === 'schematic' ? buildLocalSchematicStyle() : buildLocalBasemapStyle({ variant });
}

/** Tự động hạ cấp sang schematic local đúng một lần khi PMTiles gặp lỗi tải. */
export function attachLocalPmtilesFallback(
  map: Pick<MapLibreMap, 'on' | 'setStyle'>,
  initialMode: LocalMapMode,
  onFallback?: () => void,
): void {
  if (initialMode !== 'pmtiles') return;
  let hasFallenBack = false;
  map.on('error', (event?: { error?: { name?: string }; sourceId?: string }) => {
    // Bỏ qua AbortError khi người dùng pan/zoom nhanh để tránh tụt nhầm sang schematic.
    if (event?.error?.name === 'AbortError') return;
    // FE-REQ-206 FR-001: lỗi của lớp dữ liệu (cột, khoảng cột...) không phải lỗi PMTiles, không đổi nền.
    if (event?.sourceId && event.sourceId !== BASEMAP_SOURCE_ID) return;
    if (hasFallenBack) return;
    hasFallenBack = true;
    map.setStyle(buildLocalSchematicStyle());
    onFallback?.();
  });
}

export function createLocalGisMap(
  container: HTMLElement,
  options: LocalGisMapOptions = {},
): MapLibreMap | null {
  ensurePmtilesProtocolRegistered();
  const mode = options.mode ?? 'pmtiles';
  const currentOrigin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : undefined;

  try {
    const map = new MapLibreMap({
      container,
      style: buildLocalGisStyle(mode, options.basemapVariant),
      ...(options.maxBounds ? { maxBounds: options.maxBounds } : {}),
      center: [...(options.center ?? DEFAULT_LOCAL_MAP_CENTER)],
      zoom: options.zoom ?? DEFAULT_LOCAL_MAP_ZOOM,
      scrollZoom: options.scrollZoom ?? true,
      dragRotate: false,
      pitchWithRotate: false,
      renderWorldCopies: false,
      attributionControl: false,
      transformRequest: (url) => transformLocalMapRequest(url, currentOrigin),
    });
    if (options.showZoomControl !== false)
      map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    attachLocalPmtilesFallback(map, mode, options.onFallbackToSchematic);
    return map;
  } catch {
    // Môi trường không có WebGL (ví dụ jsdom test): hạ cấp an toàn sang schematic cục bộ.
    container.dataset['gisFallback'] = 'schematic';
    options.onFallbackToSchematic?.();
    return null;
  }
}

function applyRouteLine(map: MapLibreMap, id: string, state: RouteLineState): boolean {
  try {
    const existing = map.getSource<GeoJSONSource>(id);
    if (existing) {
      existing.setData(state.data);
    } else {
      map.addSource(id, { type: 'geojson', data: state.data });
    }

    const hasLayer =
      typeof map.getLayer === 'function' ? Boolean(map.getLayer(id)) : Boolean(existing);
    if (!hasLayer) {
      map.addLayer({
        id,
        type: 'line',
        source: id,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: state.dashed
          ? {
              'line-color': state.color,
              'line-width': state.width,
              'line-opacity': 0.9,
              'line-dasharray': [2, 2],
            }
          : { 'line-color': state.color, 'line-width': state.width, 'line-opacity': 0.9 },
      });
    } else if (typeof map.setPaintProperty === 'function') {
      map.setPaintProperty(id, 'line-color', state.color);
      map.setPaintProperty(id, 'line-width', state.width);
    }
    if (state.hitWidthPx > 0) {
      const hitLayerId = `${id}-hit`;
      const hasHitLayer = typeof map.getLayer === 'function' ? Boolean(map.getLayer(hitLayerId)) : false;
      if (!hasHitLayer) {
        map.addLayer({
          id: hitLayerId,
          type: 'line',
          source: id,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#000000',
            'line-width': state.hitWidthPx,
            'line-opacity': 0,
          },
        });
      }
    }
    return true;
  } catch {
    // MapLibre chưa nạp xong stylesheet (style._loaded = false); sẽ tự vẽ lại khi style.load phát ra.
    return false;
  }
}

export function setLocalGisRouteLine(
  map: MapLibreMap,
  coordinates: readonly [number, number][],
  options: { sourceId?: string; color?: string; width?: number | ExpressionSpecification } = {},
): void {
  setLocalGisLines(map, [coordinates], {
    sourceId: options.sourceId ?? DEFAULT_ROUTE_ID,
    color: options.color,
    width: options.width ?? ROUTE_LINE_WIDTH_EXPRESSION,
    dashed: true,
  });
}

/**
 * Vẽ nhiều đường LineString (ví dụ khoảng cột) vào một GeoJSON source local; đường < 2 đỉnh bị bỏ qua.
 * Truyền mảng rỗng để ẩn lớp. Lớp được gắn lại sau mỗi lần `setStyle` (PMTiles ↔ schematic).
 */
export function setLocalGisLines(
  map: MapLibreMap,
  paths: readonly LocalGisLinePath[],
  options: LocalGisLinesOptions,
): void {
  const id = options.sourceId;
  const featureColors = options.featureColors;
  const featureProperties = options.featureProperties;
  const features: Feature<LineString>[] = [];
  paths.forEach((path, index) => {
    // Lọc sau khi đã gắn chỉ số để màu và metadata từng feature không bị lệch khi bỏ đường < 2 đỉnh.
    if (path.length < 2) return;
    const color = featureColors?.[index];
    const extra = featureProperties?.[index];
    const props: Record<string, unknown> = { ...(extra ?? {}), ...(color ? { color } : {}) };
    features.push({
      type: 'Feature',
      properties: props,
      geometry: { type: 'LineString', coordinates: path.map(([lng, lat]) => [lng, lat]) },
    });
  });
  const baseColor = options.color ?? DEFAULT_LINE_COLOR;
  const state: RouteLineState = {
    data: { type: 'FeatureCollection', features },
    color: featureColors ? ['coalesce', ['get', 'color'], baseColor] : baseColor,
    width: options.width ?? DEFAULT_LINE_WIDTH,
    dashed: options.dashed ?? false,
    hitWidthPx: options.hitWidthPx ?? 0,
  };

  let statesById = routeLineStates.get(map);
  if (!statesById) {
    statesById = new Map<string, RouteLineState>();
    routeLineStates.set(map, statesById);
  }
  statesById.set(id, state);

  if (!routeStyleListeners.has(map) && typeof map.on === 'function') {
    routeStyleListeners.add(map);
    map.on('style.load', () => {
      const saved = routeLineStates.get(map);
      if (!saved) return;
      for (const [routeId, routeState] of saved) {
        applyRouteLine(map, routeId, routeState);
      }
    });
  }

  // Không dùng map.isStyleLoaded() vì trả false suốt lúc tải vector tile dù stylesheet đã sẵn sàng.
  applyRouteLine(map, id, state);
}

export function fitLocalGisBounds(
  map: MapLibreMap,
  coordinates: readonly [number, number][],
  padding: number | PaddingOptions = DEFAULT_FIT_PADDING_PX,
  maxZoom = DEFAULT_FIT_MAX_ZOOM,
  animation?: { duration: number; essential: boolean },
): void {
  if (coordinates.length === 0) {
    const center: [number, number] = [...DEFAULT_LOCAL_MAP_CENTER];
    const zoom = DEFAULT_LOCAL_MAP_ZOOM;
    if (animation) map.easeTo({ center, zoom, ...animation });
    else map.jumpTo({ center, zoom });
    return;
  }
  if (coordinates.length === 1) {
    const center = coordinates[0];
    const zoom = Math.min(maxZoom, SINGLE_POINT_MAX_ZOOM);
    if (animation) map.easeTo({ center, zoom, ...animation });
    else map.jumpTo({ center, zoom });
    return;
  }
  const bounds = new LngLatBounds(coordinates[0], coordinates[0]);
  for (const point of coordinates) bounds.extend(point);
  map.fitBounds(bounds, { padding, maxZoom, duration: 0, ...animation });
}
