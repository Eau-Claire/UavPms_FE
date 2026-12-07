import type { FeatureCollection, Point } from 'geojson';
import type {
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  LayerSpecification,
} from 'maplibre-gl';

/**
 * FE-REQ-206 — style dùng chung cho bản đồ local: màu tuyến, gom cụm cột, icon lỗi theo severity.
 * Mọi hàm thuần (không chạm MapLibre runtime) để test được trong jsdom không có WebGL.
 */

export type GisSeverityLevel = 'low' | 'medium' | 'high';
export interface TowerDefectSummary {
  level: GisSeverityLevel | null;
  emergency: boolean;
  openCount: number;
}
export interface GisIconImage {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Bảng categorical cho tuyến (Human Owner duyệt Q3) — không có đỏ/cam/vàng vì các màu đó dành cho lỗi. */
export const GIS_LINE_PALETTE: readonly string[] = [
  '#1d4f91',
  '#0891b2',
  '#7c3aed',
  '#0f766e',
  '#4d7c0f',
  '#475569',
  '#a21caf',
  '#0369a1',
];
/** Cột/khoảng cột chưa gắn tuyến: xám nhạt, tránh trùng `#475569` trong bảng. */
export const GIS_LINE_NONE_COLOR = '#94a3b8';
export const GIS_SEVERITY_COLORS: Readonly<Record<GisSeverityLevel, string>> = {
  low: '#ca8a04',
  medium: '#ea580c',
  high: '#b91c1c',
};
export const GIS_SEVERITY_LABELS: Readonly<Record<GisSeverityLevel, string>> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
};
export const GIS_SEVERITY_LEVELS: readonly GisSeverityLevel[] = ['low', 'medium', 'high'];
export const GIS_CLUSTER_COLOR = '#1d4f91';
export const GIS_DEFECT_ICON_SIZE_PX = 18;

export const TOWER_CLUSTER_RADIUS = 40;
export const TOWER_CLUSTER_MAX_ZOOM = 13;
export const TOWER_LABEL_MIN_ZOOM = 14;

/** Thang severity BE = SeverityWeight × 5 (0–5). */
const SEVERITY_MEDIUM_MIN = 2.5;
const SEVERITY_HIGH_MIN = 4;
const SEVERITY_RANK: Readonly<Record<GisSeverityLevel, number>> = { low: 1, medium: 2, high: 3 };

const WHITE = '#ffffff';
const LOCAL_FONT_STACK = ['Noto Sans Regular'];
const TOWER_STROKE_WIDTH_PX = 1.5;
const LABEL_TEXT_SIZE_PX = 11;
const DEFECT_ICON_OFFSET_Y_PX = -12;
const EMERGENCY_RING_RADIUS_PX = 12;
const EMERGENCY_RING_WIDTH_PX = 2.5;
const DEFECT_ICON_PREFIX = 'gis-defect-';
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

/** Hash FNV-1a: cùng id luôn ra cùng màu ở mọi lần tải, không phụ thuộc thứ tự BE trả. */
function stableHash(value: string): number {
  let hash = FNV_OFFSET;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

export function lineColorFor(id: string | null | undefined): string {
  if (!id) return GIS_LINE_NONE_COLOR;
  return GIS_LINE_PALETTE[stableHash(id) % GIS_LINE_PALETTE.length];
}

/** Cột lẻ nhỏ ở zoom xa, to dần khi zoom gần: z9 3px → z12 5px → z15 8px. */
export function towerCircleRadiusExpression(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 9, 3, 12, 5, 15, 8];
}

/** Dây khoảng cột mảnh ở zoom xa: z10 1px → z15 3px. */
export function spanLineWidthExpression(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 3];
}

export function severityLevel(severity: number): GisSeverityLevel {
  if (severity >= SEVERITY_HIGH_MIN) return 'high';
  if (severity >= SEVERITY_MEDIUM_MIN) return 'medium';
  return 'low';
}

/** Mức cao nhất của cột; có cảnh báo mở thì luôn là Emergency (mức cao) dù chưa có bất thường mở. */
export function summarizeTowerDefects(
  openSeverities: readonly number[],
  hasOpenAlert: boolean,
): TowerDefectSummary {
  const openCount = openSeverities.length;
  if (hasOpenAlert) return { level: 'high', emergency: true, openCount };
  if (openCount === 0) return { level: null, emergency: false, openCount };

  let level: GisSeverityLevel = 'low';
  for (const severity of openSeverities) {
    const current = severityLevel(severity);
    if (SEVERITY_RANK[current] > SEVERITY_RANK[level]) level = current;
  }
  return { level, emergency: false, openCount };
}

export function buildTowerClusterSource(
  data: FeatureCollection<Point>,
): GeoJSONSourceSpecification {
  return {
    type: 'geojson',
    data,
    cluster: true,
    clusterRadius: TOWER_CLUSTER_RADIUS,
    clusterMaxZoom: TOWER_CLUSTER_MAX_ZOOM,
  };
}

/**
 * Layer cột: cụm (vòng tròn + số), cột lẻ (chấm màu tuyến), nhãn mã cột.
 * `withText = false` cho nền schematic (style không có glyph) để tránh lỗi tải font.
 */
export function buildTowerLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  const isCluster: ExpressionSpecification = ['has', 'point_count'];
  const isSingle: ExpressionSpecification = ['!', ['has', 'point_count']];

  const clusters: LayerSpecification = {
    id: `${sourceId}-clusters`,
    type: 'circle',
    source: sourceId,
    filter: isCluster,
    paint: {
      'circle-color': GIS_CLUSTER_COLOR,
      'circle-opacity': 0.85,
      'circle-radius': ['step', ['get', 'point_count'], 12, 10, 15, 50, 19],
      'circle-stroke-color': WHITE,
      'circle-stroke-width': TOWER_STROKE_WIDTH_PX,
    },
  };
  const clusterCount: LayerSpecification = {
    id: `${sourceId}-cluster-count`,
    type: 'symbol',
    source: sourceId,
    filter: isCluster,
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': LOCAL_FONT_STACK,
      'text-size': LABEL_TEXT_SIZE_PX,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': WHITE },
  };
  const points: LayerSpecification = {
    id: `${sourceId}-points`,
    type: 'circle',
    source: sourceId,
    filter: isSingle,
    paint: {
      'circle-color': ['get', 'color'],
      'circle-radius': towerCircleRadiusExpression(),
      'circle-stroke-color': WHITE,
      'circle-stroke-width': TOWER_STROKE_WIDTH_PX,
    },
  };
  const labels: LayerSpecification = {
    id: `${sourceId}-labels`,
    type: 'symbol',
    source: sourceId,
    filter: isSingle,
    minzoom: TOWER_LABEL_MIN_ZOOM,
    layout: {
      'text-field': ['get', 'code'],
      'text-font': LOCAL_FONT_STACK,
      'text-size': LABEL_TEXT_SIZE_PX,
      'text-anchor': 'top',
      'text-offset': [0, 0.9],
    },
    paint: { 'text-color': '#1e293b', 'text-halo-color': WHITE, 'text-halo-width': 1.25 },
  };

  if (!options.withText) return [clusters, points];
  return [clusters, clusterCount, points, labels];
}

export function defectIconImageId(level: GisSeverityLevel): string {
  return `${DEFECT_ICON_PREFIX}${level}`;
}

/** Lớp lỗi không gom cụm để cột có Emergency vẫn thấy ở zoom xa. */
export function buildDefectLayers(sourceId: string): LayerSpecification[] {
  const ring: LayerSpecification = {
    id: `${sourceId}-emergency-ring`,
    type: 'circle',
    source: sourceId,
    filter: ['==', ['get', 'emergency'], true],
    paint: {
      'circle-radius': EMERGENCY_RING_RADIUS_PX,
      'circle-color': GIS_SEVERITY_COLORS.high,
      'circle-opacity': 0,
      'circle-stroke-color': GIS_SEVERITY_COLORS.high,
      'circle-stroke-width': EMERGENCY_RING_WIDTH_PX,
      'circle-stroke-opacity': 0.9,
    },
  };
  const icons: LayerSpecification = {
    id: `${sourceId}-icons`,
    type: 'symbol',
    source: sourceId,
    layout: {
      'icon-image': ['concat', DEFECT_ICON_PREFIX, ['get', 'defectLevel']],
      'icon-offset': [0, DEFECT_ICON_OFFSET_Y_PX],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  };
  return [ring, icons];
}

function hexToRgb(hex: string): readonly [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

/** Dấu "!" trắng ở giữa icon (cột giữa, thân + chấm). */
function isExclamationPixel(x: number, y: number, size: number): boolean {
  const centerLeft = size / 2 - 1;
  const onColumn = x >= centerLeft && x <= centerLeft + 1;
  if (!onColumn) return false;
  const stem = y >= Math.round(size * 0.22) && y <= Math.round(size * 0.58);
  const dot = y >= Math.round(size * 0.68) && y <= Math.round(size * 0.78);
  return stem || dot;
}

/**
 * Icon tròn màu severity, viền trắng, dấu "!" — vẽ bằng mảng RGBA thuần để không tải sprite ngoài (C-01)
 * và chạy được cả khi không có canvas.
 */
export function buildDefectIconImage(color: string, size = GIS_DEFECT_ICON_SIZE_PX): GisIconImage {
  const data = new Uint8Array(size * size * 4);
  const [r, g, b] = hexToRgb(color);
  const center = size / 2;
  const outerRadius = size / 2;
  const fillRadius = outerRadius - TOWER_STROKE_WIDTH_PX;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.hypot(x + 0.5 - center, y + 0.5 - center);
      if (distance > outerRadius) continue;
      const offset = (y * size + x) * 4;
      const isBorder = distance > fillRadius;
      const isWhite = isBorder || isExclamationPixel(x, y, size);
      data[offset] = isWhite ? 255 : r;
      data[offset + 1] = isWhite ? 255 : g;
      data[offset + 2] = isWhite ? 255 : b;
      data[offset + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}

// ── FE-REQ-207 stub (bước TEST): sẽ triển khai ở bước CODE ──
export type GisZoomBand = 'province' | 'ward' | 'line' | 'tower';
export const GIS_ZOOM_BANDS = { provinceMax: 0, wardMax: 0, lineMax: 0 } as const;
export const MAX_LABEL_CHARS = 0;
export const TOWER_DEFECT_RADIUS_BUMP_PX = 0;
export const GIS_TOWER_NORMAL_FILL = '';
export const GIS_TOWER_NORMAL_STROKE = '';
export const GIS_NEUTRAL_NODE_COLOR = '';
const notImplemented = (): never => {
  throw new Error('FE-REQ-207: chưa triển khai');
};
export function zoomBandFor(_zoom: number): GisZoomBand {
  return notImplemented();
}
export function maxSeverityLevel(_levels: readonly (GisSeverityLevel | null)[]): GisSeverityLevel | null {
  return notImplemented();
}
export function severityFillColor(_level: GisSeverityLevel | null, _neutral: string): string {
  return notImplemented();
}
export function shortRegionLabel(_name: string, _code: string | undefined): { label: string; abbreviated: boolean } {
  return notImplemented();
}
export function towerLayerRadiusExpression(): ExpressionSpecification {
  return notImplemented();
}
export function spanLayerWidthExpression(): ExpressionSpecification {
  return notImplemented();
}
export function buildRegionNodeLayers(_sourceId: string, _options: { withText: boolean }): LayerSpecification[] {
  return notImplemented();
}
export function buildLineLabelLayers(_sourceId: string, _options: { withText: boolean }): LayerSpecification[] {
  return notImplemented();
}
export function buildSpanLayers(_sourceId: string): LayerSpecification[] {
  return notImplemented();
}
export function buildAssetTowerLayers(_sourceId: string, _options: { withText: boolean }): LayerSpecification[] {
  return notImplemented();
}
