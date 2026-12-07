import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

/**
 * FE-REQ-206 / FE-REQ-207 — style dùng chung cho bản đồ local: màu tuyến, mức lỗi, tầng zoom theo cấp nghiệp vụ.
 * Mọi hàm thuần (không chạm MapLibre runtime) để test được trong jsdom không có WebGL.
 * FE-REQ-207: không còn cluster/icon lỗi/vòng Emergency — trạng thái thể hiện bằng màu tài sản.
 */

export type GisSeverityLevel = 'low' | 'medium' | 'high';
export type GisZoomBand = 'province' | 'ward' | 'line' | 'tower';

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

/** FE-REQ-207 FR-006: cột bình thường = chấm trắng viền xám đậm; cột có lỗi = nền màu mức, viền trắng. */
export const GIS_TOWER_NORMAL_FILL = '#ffffff';
export const GIS_TOWER_NORMAL_STROKE = '#475569';
/** Nút Tỉnh/Phường, nhãn tuyến khi không có lỗi mở: trung tính (HC-04). */
export const GIS_NEUTRAL_NODE_COLOR = '#475569';
export const TOWER_DEFECT_RADIUS_BUMP_PX = 1;
export const SPAN_DEFECT_WIDTH_FACTOR = 2;
export const TOWER_LABEL_MIN_ZOOM = 14;

/** FE-REQ-207 Q1: ranh giới tầng zoom nửa mở `[min, max)`. */
export const GIS_ZOOM_BANDS = { provinceMax: 9, wardMax: 11, lineMax: 13 } as const;
/** Nhãn nút dài hơn ngưỡng này → hiện mã vùng (FR-009). */
export const MAX_LABEL_CHARS = 14;
/** Tiền tố hành chính bỏ khỏi nhãn nút (Human Owner 2026-12-07). */
const REGION_NAME_PREFIXES: readonly string[] = ['Thành phố', 'Tỉnh', 'Phường', 'Xã'];

/** Thang severity BE = SeverityWeight × 5 (0–5). */
const SEVERITY_MEDIUM_MIN = 2.5;
const SEVERITY_HIGH_MIN = 4;
const SEVERITY_RANK: Readonly<Record<GisSeverityLevel, number>> = { low: 1, medium: 2, high: 3 };

const WHITE = '#ffffff';
const LABEL_TEXT_COLOR = '#1e293b';
const LOCAL_FONT_STACK = ['Noto Sans Regular'];
const TOWER_STROKE_WIDTH_PX = 1.5;
const LABEL_TEXT_SIZE_PX = 11;
const NODE_TEXT_SIZE_PX = 12;
const PROVINCE_NODE_RADIUS_PX = 24;
const WARD_NODE_RADIUS_PX = 20;
const LINE_LABEL_DOT_RADIUS_PX = 6;
const NODE_STROKE_WIDTH_PX = 3;
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

type ZoomRange = Pick<LayerSpecification, 'minzoom' | 'maxzoom'>;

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

/** Cột lẻ nhỏ ở zoom xa, to dần khi zoom gần: z9 3px → z12 5px → z15 8px (FE-REQ-206). */
export function towerCircleRadiusExpression(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 9, 3, 12, 5, 15, 8];
}

/** Dây khoảng cột mảnh ở zoom xa: z10 1px → z15 3px (FE-REQ-206). */
export function spanLineWidthExpression(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 3];
}

/** FE-REQ-207 FR-006: như FE-REQ-206 nhưng cộng `radiusBump` (cột có lỗi to hơn 1px). */
export function towerLayerRadiusExpression(): ExpressionSpecification {
  const bump: ExpressionSpecification = ['get', 'radiusBump'];
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    9,
    ['+', 3, bump],
    12,
    ['+', 5, bump],
    15,
    ['+', 8, bump],
  ];
}

/** FE-REQ-207 FR-007: như FE-REQ-206 nhưng nhân `widthFactor` (dây có lỗi ×2). */
export function spanLayerWidthExpression(): ExpressionSpecification {
  const factor: ExpressionSpecification = ['get', 'widthFactor'];
  return ['interpolate', ['linear'], ['zoom'], 10, ['*', 1, factor], 15, ['*', 3, factor]];
}

export function severityLevel(severity: number): GisSeverityLevel {
  if (severity >= SEVERITY_HIGH_MIN) return 'high';
  if (severity >= SEVERITY_MEDIUM_MIN) return 'medium';
  return 'low';
}

/** Thứ hạng để sắp xếp; không có lỗi = 0. */
export function severityRank(level: GisSeverityLevel | null): number {
  return level ? SEVERITY_RANK[level] : 0;
}

export function maxSeverityLevel(
  levels: readonly (GisSeverityLevel | null)[],
): GisSeverityLevel | null {
  let highest: GisSeverityLevel | null = null;
  for (const level of levels) {
    if (severityRank(level) > severityRank(highest)) highest = level;
  }
  return highest;
}

/** Màu theo mức lỗi mở; không có lỗi → màu trung tính của loại tài sản (HC-04). */
export function severityFillColor(level: GisSeverityLevel | null, neutral: string): string {
  return level ? GIS_SEVERITY_COLORS[level] : neutral;
}

export function zoomBandFor(zoom: number): GisZoomBand {
  if (zoom < GIS_ZOOM_BANDS.provinceMax) return 'province';
  if (zoom < GIS_ZOOM_BANDS.wardMax) return 'ward';
  if (zoom < GIS_ZOOM_BANDS.lineMax) return 'line';
  return 'tower';
}

function stripRegionPrefix(name: string): string {
  const trimmed = name.trim();
  for (const prefix of REGION_NAME_PREFIXES) {
    if (trimmed.startsWith(`${prefix} `)) return trimmed.slice(prefix.length + 1).trim();
  }
  return trimmed;
}

/** FR-009: bỏ tiền tố hành chính; còn dài hơn `MAX_LABEL_CHARS` và có mã vùng → hiện mã (có chú giải). */
export function shortRegionLabel(
  name: string,
  code: string | undefined,
): { label: string; abbreviated: boolean } {
  const label = stripRegionPrefix(name);
  if (label.length <= MAX_LABEL_CHARS || !code) return { label, abbreviated: false };
  return { label: code, abbreviated: true };
}

function labelLayer(
  id: string,
  sourceId: string,
  zoom: ZoomRange,
  filter: ExpressionSpecification | null,
  layout: Record<string, unknown>,
): LayerSpecification {
  const base = {
    id,
    type: 'symbol',
    source: sourceId,
    ...zoom,
    layout: {
      'text-field': ['get', 'label'],
      'text-font': LOCAL_FONT_STACK,
      'text-allow-overlap': true,
      ...layout,
    },
    paint: { 'text-color': LABEL_TEXT_COLOR, 'text-halo-color': WHITE, 'text-halo-width': 1.5 },
  };
  return (filter ? { ...base, filter } : base) as LayerSpecification;
}

function nodeCircle(
  id: string,
  sourceId: string,
  zoom: ZoomRange,
  filter: ExpressionSpecification,
  radius: number,
): LayerSpecification {
  return {
    id,
    type: 'circle',
    source: sourceId,
    ...zoom,
    filter,
    paint: {
      'circle-color': WHITE,
      'circle-opacity': 0.92,
      'circle-radius': radius,
      'circle-stroke-color': ['get', 'color'],
      'circle-stroke-width': NODE_STROKE_WIDTH_PX,
    },
  };
}

/** Nút Tỉnh (zoom < 9) và Phường (9 – < 11): vòng tròn viền màu mức lỗi + nhãn nhiều dòng. */
export function buildRegionNodeLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  const provinceFilter: ExpressionSpecification = ['==', ['get', 'level'], 'province'];
  const wardFilter: ExpressionSpecification = ['==', ['get', 'level'], 'ward'];
  const provinceZoom: ZoomRange = { maxzoom: GIS_ZOOM_BANDS.provinceMax };
  const wardZoom: ZoomRange = {
    minzoom: GIS_ZOOM_BANDS.provinceMax,
    maxzoom: GIS_ZOOM_BANDS.wardMax,
  };
  const circles = [
    nodeCircle(
      `${sourceId}-province`,
      sourceId,
      provinceZoom,
      provinceFilter,
      PROVINCE_NODE_RADIUS_PX,
    ),
    nodeCircle(`${sourceId}-ward`, sourceId, wardZoom, wardFilter, WARD_NODE_RADIUS_PX),
  ];
  if (!options.withText) return circles;
  const textLayout = { 'text-size': NODE_TEXT_SIZE_PX };
  return [
    ...circles,
    labelLayer(`${sourceId}-province-label`, sourceId, provinceZoom, provinceFilter, textLayout),
    labelLayer(`${sourceId}-ward-label`, sourceId, wardZoom, wardFilter, textLayout),
  ];
}

/** Nhãn mã tuyến ở cột giữa (11 – < 13): chấm màu mức lỗi + mã tuyến. */
export function buildLineLabelLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  const zoom: ZoomRange = { minzoom: GIS_ZOOM_BANDS.wardMax, maxzoom: GIS_ZOOM_BANDS.lineMax };
  const dot: LayerSpecification = {
    id: `${sourceId}-dots`,
    type: 'circle',
    source: sourceId,
    ...zoom,
    paint: {
      'circle-color': ['get', 'color'],
      'circle-radius': LINE_LABEL_DOT_RADIUS_PX,
      'circle-stroke-color': WHITE,
      'circle-stroke-width': TOWER_STROKE_WIDTH_PX,
    },
  };
  if (!options.withText) return [dot];
  const layout = {
    'text-size': LABEL_TEXT_SIZE_PX,
    'text-anchor': 'left',
    'text-offset': [0.8, 0],
  };
  return [dot, labelLayer(`${sourceId}-labels`, sourceId, zoom, null, layout)];
}

/** Dây khoảng cột từ zoom 11: màu tuyến hoặc màu mức lỗi (thuộc tính `color`), rộng × `widthFactor`. */
export function buildSpanLayers(sourceId: string): LayerSpecification[] {
  return [
    {
      id: `${sourceId}-lines`,
      type: 'line',
      source: sourceId,
      minzoom: GIS_ZOOM_BANDS.wardMax,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': spanLayerWidthExpression(),
        'line-opacity': 0.9,
      },
    },
  ];
}

/** Chấm cột từ zoom 13 (nền/viền đọc từ feature), nhãn mã cột từ zoom 14. */
export function buildAssetTowerLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  const points: LayerSpecification = {
    id: `${sourceId}-points`,
    type: 'circle',
    source: sourceId,
    minzoom: GIS_ZOOM_BANDS.lineMax,
    paint: {
      'circle-color': ['get', 'fill'],
      'circle-radius': towerLayerRadiusExpression(),
      'circle-stroke-color': ['get', 'stroke'],
      'circle-stroke-width': TOWER_STROKE_WIDTH_PX,
    },
  };
  if (!options.withText) return [points];
  const labels: LayerSpecification = {
    id: `${sourceId}-labels`,
    type: 'symbol',
    source: sourceId,
    minzoom: TOWER_LABEL_MIN_ZOOM,
    layout: {
      'text-field': ['get', 'code'],
      'text-font': LOCAL_FONT_STACK,
      'text-size': LABEL_TEXT_SIZE_PX,
      'text-anchor': 'top',
      'text-offset': [0, 0.9],
    },
    paint: { 'text-color': LABEL_TEXT_COLOR, 'text-halo-color': WHITE, 'text-halo-width': 1.25 },
  };
  return [points, labels];
}
