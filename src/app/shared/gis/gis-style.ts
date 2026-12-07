import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

/**
 * FE-REQ-206 / FE-REQ-207 — style dùng chung cho bản đồ local: màu dây, mức lỗi, tầng zoom theo cấp nghiệp vụ.
 * Mọi hàm thuần (không chạm MapLibre runtime) để test được trong jsdom không có WebGL.
 * FE-REQ-207: không còn cluster/icon lỗi/vòng Emergency — trạng thái thể hiện bằng màu tài sản.
 */

/**
 * G4 (góp ý UI Human Owner 2026-12-07): 2 mức theo dữ liệu thật (severity 3.0 / 4.5).
 * Không có lỗi mở = `null` ở cấp tổng hợp, `'none'` khi phân loại 1 giá trị severity.
 */
export type GisSeverityLevel = 'watch' | 'emergency';
export type GisSeverityGrade = GisSeverityLevel | 'none';
export type GisZoomBand = 'province' | 'ward' | 'line' | 'tower';

/** Ngưỡng khẩn cấp = `DetectedAnomaly.IsEmergencySeverity()` phía BE (SeverityWeight ≥ 4). */
export const GIS_EMERGENCY_SEVERITY = 4;
/** G5: mọi tuyến cùng 1 màu tím trung tính (token `--color-gis-line`); đỏ/cam dành cho lỗi. */
export const GIS_LINE_COLOR = '#7c3aed';
/** Màu = token `--color-status-warning` / `--color-status-danger` (MapLibre không đọc biến CSS). */
export const GIS_SEVERITY_COLORS: Readonly<Record<GisSeverityLevel, string>> = {
  watch: '#92400e',
  emergency: '#991b1b',
};
export const GIS_SEVERITY_LABELS: Readonly<Record<GisSeverityLevel, string>> = {
  watch: 'Cần theo dõi',
  emergency: 'Khẩn cấp',
};
/** Thứ tự nhẹ → nặng. */
export const GIS_SEVERITY_LEVELS: readonly GisSeverityLevel[] = ['watch', 'emergency'];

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
/** G2 (góp ý UI Human Owner 2026-12-07): nút Tỉnh/Phường nhỏ gọn, chỉ chữ viết tắt. */
export const GIS_REGION_NODE_RADIUS_PX = 15;
/** Ảnh đĩa tròn SDF sinh tại chỗ (không URL) — cho phép né chồng bằng symbol layer. */
export const GIS_REGION_NODE_ICON_ID = 'gis-region-node-disc';
/** G3: thẻ tuyến chữ nhật nằm ngang ~28×14px, ảnh SDF sinh tại chỗ. */
export const GIS_LINE_BADGE_ICON_ID = 'gis-line-badge';
export const GIS_LINE_BADGE_WIDTH_PX = 28;
export const GIS_LINE_BADGE_HEIGHT_PX = 14;
/** G3: lớp dây trong suốt làm vùng bấm (nét vẽ hiển thị không đổi). */
export const SPAN_HIT_WIDTH_PX = 12;
/** Tiền tố hành chính bỏ khỏi nhãn nút (Human Owner 2026-12-07). */
const REGION_NAME_PREFIXES: readonly string[] = ['Thành phố', 'Tỉnh', 'Phường', 'Xã'];

const SEVERITY_RANK: Readonly<Record<GisSeverityLevel, number>> = { watch: 1, emergency: 2 };
/** Số lộ = nhóm chữ số cuối mã tuyến ("LN-110-HCM-182" → "182"). */
const LINE_NUMBER_SUFFIX = /(\d+)$/;
const LINE_BADGE_FALLBACK_CHARS = 4;
const LINE_BADGE_CORNER_RADIUS_PX = 4;
const LINE_BADGE_TEXT_SIZE_PX = 10;

const WHITE = '#ffffff';
const LABEL_TEXT_COLOR = '#1e293b';
const LOCAL_FONT_STACK = ['Noto Sans Regular'];
const TOWER_STROKE_WIDTH_PX = 1.5;
const LABEL_TEXT_SIZE_PX = 11;
const NODE_TEXT_SIZE_PX = 12;
const NODE_ICON_PIXEL_RATIO = 2;
const NODE_ICON_EDGE_SOFTNESS_PX = 1;
const OPAQUE_ALPHA = 255;
const SINGLE_WORD_ABBREVIATION_CHARS = 3;
const FIRST_DUPLICATE_SUFFIX = 2;
const NODE_STROKE_WIDTH_PX = 3;
type ZoomRange = Pick<LayerSpecification, 'minzoom' | 'maxzoom'>;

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

/** G4: phân loại 1 giá trị severity (0–5); thiếu hoặc 0 → 'none' (không bịa mức). */
export function severityLevel(severity: number | null | undefined): GisSeverityGrade {
  if (typeof severity !== 'number' || !(severity > 0)) return 'none';
  if (severity >= GIS_EMERGENCY_SEVERITY) return 'emergency';
  return 'watch';
}

/** Như `severityLevel` nhưng 'none' → `null` cho phép gộp mức cao nhất. */
export function openSeverityLevel(severity: number | null | undefined): GisSeverityLevel | null {
  const grade = severityLevel(severity);
  return grade === 'none' ? null : grade;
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

/** Bỏ phần trong ngoặc, ví dụ "(khu Bình Thạnh cũ)". */
const PARENTHESIZED_PART = /\s*\([^)]*\)/g;
/** Dấu thanh/dấu phụ Unicode U+0300–U+036F sau khi tách NFD. */
const COMBINING_MARKS = /[̀-ͯ]/g;
const DIGITS_ONLY = /^\d+$/;
const WHITESPACE = /\s+/;

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(COMBINING_MARKS, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/**
 * G2: viết tắt = chữ cái đầu mỗi từ (bỏ tiền tố, phần trong ngoặc, dấu), viết hoa.
 * Tên 1 từ → 3 chữ cái đầu (1 chữ cái không phân biệt được); từ là số giữ nguyên ("Phường 12" → "12").
 */
export function regionAbbreviation(name: string): string {
  const base = stripDiacritics(stripRegionPrefix(name.replace(PARENTHESIZED_PART, '')));
  const words = base.split(WHITESPACE).filter((word) => word.length > 0);
  if (words.length === 0) return '';
  if (words.length === 1) {
    const [word] = words;
    const short = DIGITS_ONLY.test(word) ? word : word.slice(0, SINGLE_WORD_ABBREVIATION_CHARS);
    return short.toUpperCase();
  }
  return words
    .map((word) => (DIGITS_ONLY.test(word) ? word : word.charAt(0)))
    .join('')
    .toUpperCase();
}

export interface RegionAbbreviationInput {
  readonly id: string;
  readonly name: string;
  /** Nhóm né trùng: id cấp cha (cùng cấp cha → thêm số). */
  readonly groupKey: string;
}

/** G2: trùng viết tắt trong cùng nhóm → thêm số theo thứ tự tên (TH, TH2, TH3). */
export function assignRegionAbbreviations(
  items: readonly RegionAbbreviationInput[],
): ReadonlyMap<string, string> {
  const sorted = [...items].sort(
    (left, right) => left.name.localeCompare(right.name, 'vi') || left.id.localeCompare(right.id),
  );
  const seen = new Map<string, number>();
  const result = new Map<string, string>();
  for (const item of sorted) {
    const base = regionAbbreviation(item.name);
    const key = `${item.groupKey}|${base}`;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    result.set(item.id, count === 0 ? base : `${base}${count + FIRST_DUPLICATE_SUFFIX - 1}`);
  }
  return result;
}

/** G3: chữ trên thẻ tuyến = số lộ; mã sai mẫu → 4 ký tự cuối. */
export function lineBadgeLabel(lineCode: string): string {
  const code = lineCode.trim();
  const match = LINE_NUMBER_SUFFIX.exec(code);
  if (match) return match[1];
  return code.slice(-LINE_BADGE_FALLBACK_CHARS);
}

interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Ảnh trắng có alpha theo hàm khoảng cách (âm = trong hình), khử răng cưa 1px. */
function maskImage(
  width: number,
  height: number,
  distance: (x: number, y: number) => number,
): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const coverage = Math.min(1, Math.max(0, 0.5 - distance(x + 0.5, y + 0.5)));
      const offset = (y * width + x) * 4;
      data[offset] = OPAQUE_ALPHA;
      data[offset + 1] = OPAQUE_ALPHA;
      data[offset + 2] = OPAQUE_ALPHA;
      data[offset + 3] = Math.round(coverage * OPAQUE_ALPHA);
    }
  }
  return { width, height, data };
}

/** G3: ảnh chữ nhật bo góc (SDF) cho thẻ tuyến — tô bằng icon-color theo mức lỗi. */
export function buildLineBadgeIcon(): RgbaImage {
  const width = GIS_LINE_BADGE_WIDTH_PX * NODE_ICON_PIXEL_RATIO;
  const height = GIS_LINE_BADGE_HEIGHT_PX * NODE_ICON_PIXEL_RATIO;
  const radius = LINE_BADGE_CORNER_RADIUS_PX * NODE_ICON_PIXEL_RATIO;
  const halfWidth = width / 2 - radius;
  const halfHeight = height / 2 - radius;
  // Khoảng cách có dấu tới hình chữ nhật bo góc (tâm ảnh).
  return maskImage(width, height, (x, y) => {
    const dx = Math.max(Math.abs(x - width / 2) - halfWidth, 0);
    const dy = Math.max(Math.abs(y - height / 2) - halfHeight, 0);
    return Math.hypot(dx, dy) - radius;
  });
}

/** Ảnh đĩa tròn SDF (RGBA) cho nút vùng: tô bằng icon-color, viền bằng icon-halo. */
export function buildRegionNodeIcon(): { width: number; height: number; data: Uint8ClampedArray } {
  const size = GIS_REGION_NODE_RADIUS_PX * 2 * NODE_ICON_PIXEL_RATIO;
  const radius = size / 2 - NODE_ICON_EDGE_SOFTNESS_PX * NODE_ICON_PIXEL_RATIO;
  const center = (size - 1) / 2;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.hypot(x - center, y - center);
      const coverage = Math.min(1, Math.max(0, radius - distance + 0.5));
      const offset = (y * size + x) * 4;
      data[offset] = OPAQUE_ALPHA;
      data[offset + 1] = OPAQUE_ALPHA;
      data[offset + 2] = OPAQUE_ALPHA;
      data[offset + 3] = Math.round(coverage * OPAQUE_ALPHA);
    }
  }
  return { width: size, height: size, data };
}

function regionNodeLayer(
  id: string,
  sourceId: string,
  zoom: ZoomRange,
  filter: ExpressionSpecification,
  withText: boolean,
): LayerSpecification {
  // Symbol (không phải circle) để MapLibre tự ẩn nút chồng nhau; nút lỗi nặng đặt trước (sortKey nhỏ).
  const text = withText
    ? {
        'text-field': ['get', 'label'],
        'text-font': LOCAL_FONT_STACK,
        'text-size': NODE_TEXT_SIZE_PX,
        'text-allow-overlap': false,
      }
    : {};
  return {
    id,
    type: 'symbol',
    source: sourceId,
    ...zoom,
    filter,
    layout: {
      'icon-image': GIS_REGION_NODE_ICON_ID,
      'icon-size': 1,
      'icon-allow-overlap': false,
      'symbol-sort-key': ['get', 'sortKey'],
      ...text,
    },
    paint: {
      'icon-color': WHITE,
      'icon-halo-color': ['get', 'color'],
      'icon-halo-width': NODE_STROKE_WIDTH_PX,
      'text-color': LABEL_TEXT_COLOR,
    },
  } as LayerSpecification;
}

/** Nút Tỉnh (zoom < 9) và Phường (9 – < 11): đĩa nhỏ viền màu mức lỗi + chữ viết tắt (G2). */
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
  return [
    regionNodeLayer(
      `${sourceId}-province`,
      sourceId,
      provinceZoom,
      provinceFilter,
      options.withText,
    ),
    regionNodeLayer(`${sourceId}-ward`, sourceId, wardZoom, wardFilter, options.withText),
  ];
}

/**
 * G3: thẻ tuyến (11 – < 13) — chữ nhật nằm ngang không xoay theo dây, chữ = số lộ, nền màu mức lỗi.
 * Ẩn từ zoom 13 để cột được ưu tiên hiện; né chồng + tuyến lỗi nặng đặt trước (sortKey nhỏ).
 */
export function buildLineLabelLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  const text = options.withText
    ? {
        'text-field': ['get', 'badge'],
        'text-font': LOCAL_FONT_STACK,
        'text-size': LINE_BADGE_TEXT_SIZE_PX,
        'text-allow-overlap': false,
      }
    : {};
  const badge = {
    id: `${sourceId}-badges`,
    type: 'symbol',
    source: sourceId,
    minzoom: GIS_ZOOM_BANDS.wardMax,
    maxzoom: GIS_ZOOM_BANDS.lineMax,
    layout: {
      'icon-image': GIS_LINE_BADGE_ICON_ID,
      'icon-rotation-alignment': 'viewport',
      'icon-allow-overlap': false,
      'symbol-sort-key': ['get', 'sortKey'],
      ...text,
    },
    paint: { 'icon-color': ['get', 'color'], 'text-color': WHITE },
  };
  return [badge as LayerSpecification];
}

/**
 * Dây khoảng cột từ zoom 11: màu tím chung hoặc màu mức lỗi (`color`), rộng × `widthFactor`.
 * G3: thêm lớp trong suốt rộng `SPAN_HIT_WIDTH_PX` làm vùng bấm, không đổi nét hiển thị.
 */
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
    {
      id: `${sourceId}-hit`,
      type: 'line',
      source: sourceId,
      minzoom: GIS_ZOOM_BANDS.wardMax,
      paint: { 'line-color': WHITE, 'line-width': SPAN_HIT_WIDTH_PX, 'line-opacity': 0 },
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
