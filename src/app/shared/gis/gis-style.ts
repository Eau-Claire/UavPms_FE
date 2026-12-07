import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

/**
 * FE-REQ-206 / FE-REQ-207 (bản chốt mockup Human Owner 2026-12-07) — style dùng chung cho bản đồ local:
 * màu ký hiệu, 2 mức lỗi, 4 tầng zoom, ảnh nút/thẻ sinh trong code, layer MapLibre.
 * Hàm thuần (không chạm MapLibre runtime) để test được trong jsdom không có WebGL.
 * Giá trị màu lặp token `--color-gis-*` trong `src/styles.scss` vì MapLibre không đọc biến CSS — đổi màu phải sửa cả hai.
 */

/** 2 mức theo dữ liệu thật; không có lỗi mở = `null` ở cấp tổng hợp, `'none'` khi phân loại 1 giá trị. */
export type GisSeverityLevel = 'watch' | 'emergency';
export type GisSeverityGrade = GisSeverityLevel | 'none';
export type GisZoomBand = 'province' | 'ward' | 'line' | 'tower';
export type GisSymbolKind = 'province' | 'ward' | 'badge';

/** Ngưỡng khẩn cấp = `DetectedAnomaly.IsEmergencySeverity()` phía BE (SeverityWeight ≥ 4). */
export const GIS_EMERGENCY_SEVERITY = 4;

/** Token `--color-gis-line`: mọi tuyến 1 màu tím; đỏ/cam dành cho lỗi mở. */
export const GIS_LINE_COLOR = '#7c3aed';
/** Token `--color-gis-watch` / `--color-gis-emergency`: màu ký hiệu trên bản đồ. */
export const GIS_SEVERITY_COLORS: Readonly<Record<GisSeverityLevel, string>> = {
  watch: '#ea580c',
  emergency: '#b91c1c',
};
/** Chữ mức lỗi ngoài bản đồ (UI_DESIGN_TOKENS §7): cảnh báo `#b45309`, nguy hiểm `#b91c1c`. */
export const GIS_SEVERITY_TEXT_COLORS: Readonly<Record<GisSeverityLevel, string>> = {
  watch: '#b45309',
  emergency: '#b91c1c',
};
/** Token `--color-gis-symbol-outline`: viền tối cho ký hiệu lỗi. */
export const GIS_SYMBOL_OUTLINE_COLOR = '#1e293b';
/** Token `--color-brand-primary` / `--color-brand-primary-strong`. */
export const GIS_BRAND_COLOR = '#1d4f91';
export const GIS_BRAND_STRONG_COLOR = '#123b73';

export const GIS_SEVERITY_LABELS: Readonly<Record<GisSeverityLevel, string>> = {
  watch: 'Cần theo dõi',
  emergency: 'Khẩn cấp',
};
/** Thứ tự nhẹ → nặng. */
export const GIS_SEVERITY_LEVELS: readonly GisSeverityLevel[] = ['watch', 'emergency'];

/** Cột bình thường: nền trắng, viền tím (cùng màu dây). */
export const GIS_TOWER_NORMAL_FILL = '#ffffff';
export const GIS_TOWER_NORMAL_STROKE = GIS_LINE_COLOR;
/** Cột lỗi to hơn cột thường; Khẩn cấp to nhất (FR-012). */
export const GIS_TOWER_RADIUS_BUMP_PX: Readonly<Record<GisSeverityGrade, number>> = {
  none: 0,
  watch: 1.5,
  emergency: 3,
};
/** Viền chấm cột theo mức: thường 1.5 tím, Cần theo dõi 1.5 tối, Khẩn cấp 2 trắng (vòng trong của hình bia). */
export const GIS_TOWER_STROKE_WIDTH_PX: Readonly<Record<GisSeverityGrade, number>> = {
  none: 1.5,
  watch: 1.5,
  emergency: 2,
};
/** Hệ số rộng dây theo mức (FR-012). */
export const GIS_LINE_WIDTH_FACTORS: Readonly<Record<GisSeverityGrade, number>> = {
  none: 1,
  watch: 1.6,
  emergency: 2,
};

/** FR-009: ranh giới tầng zoom nửa mở `[min, max)`. */
export const GIS_ZOOM_BANDS = { provinceMax: 9, wardMax: 12, lineMax: 14 } as const;
/** Tầng Phường: dây mảnh mờ chỉ để định hướng. */
export const GIS_WARD_LINE_WIDTH_PX = 1.5;
export const GIS_WARD_LINE_OPACITY = 0.35;
/** Quầng sáng hover/chọn (màu brand, không vàng), vẽ dưới dây và cột. */
export const GIS_HALO_OPACITY = 0.35;
/** Zoom khi bấm đúp cột/khoảng cột, chọn điểm nóng, deep link (tầng Cột). */
export const GIS_FOCUS_ZOOM = 15;
/** Lớp dây trong suốt làm vùng bấm (nét hiển thị không đổi). */
export const SPAN_HIT_WIDTH_PX = 12;

/** Source id cố định của trang /gis — thứ tự layer do `buildGisMapLayers` quyết định. */
export const GIS_SOURCE_IDS = {
  halo: 'gis-halo',
  spans: 'gis-spans',
  towers: 'gis-towers',
  badges: 'gis-badges',
  nodes: 'gis-nodes',
} as const;

const SYMBOL_KINDS: readonly GisSymbolKind[] = ['province', 'ward', 'badge'];
const SYMBOL_GRADES: readonly GisSeverityGrade[] = ['none', 'watch', 'emergency'];

/** Id ảnh nút/thẻ theo loại + mức — feature mang thuộc tính `icon` bằng id này. */
export function gisSymbolImageId(kind: GisSymbolKind, grade: GisSeverityGrade): string {
  return `gis-${kind}-${grade}`;
}

/** 9 ảnh duy nhất được phép `addImage` trên /gis (HC-01 ngoại lệ đã duyệt). */
export const GIS_SYMBOL_IMAGE_IDS: readonly string[] = SYMBOL_KINDS.flatMap((kind) =>
  SYMBOL_GRADES.map((grade) => gisSymbolImageId(kind, grade)),
);

const SEVERITY_RANK: Readonly<Record<GisSeverityLevel, number>> = { watch: 1, emergency: 2 };
/** Số lộ = nhóm chữ số cuối mã tuyến ("LN-110-HCM-182" → "182"). */
const LINE_NUMBER_SUFFIX = /(\d+)$/;
/** "LN-110-HCM-171" → "HCM-171" (dòng Điểm nóng). */
const LINE_CODE_PREFIX = /^LN-\d+-(.+)$/;
const LINE_BADGE_FALLBACK_CHARS = 4;
/** Tiền tố hành chính bỏ khỏi viết tắt; "TP." phải đứng trước "TP". */
const REGION_NAME_PREFIX = /^(Thành phố|TP\.|Tp\.|TP|Tỉnh|Phường|Xã)\s+/;
/** Tên rút gọn hiển thị ("Phường X" → "P. X"). */
const REGION_SHORT_PREFIXES: readonly (readonly [string, string])[] = [
  ['Phường ', 'P. '],
  ['Xã ', 'X. '],
  ['Thành phố ', 'TP. '],
];
/** Bỏ phần trong ngoặc, ví dụ "(khu Bình Thạnh cũ)". */
const PARENTHESIZED_PART = /\s*\([^)]*\)/g;
/** Dấu thanh/dấu phụ Unicode U+0300–U+036F sau khi tách NFD. */
const COMBINING_MARKS = /[̀-ͯ]/g;
const DIGITS_ONLY = /^\d+$/;
const WHITESPACE = /\s+/;
const SINGLE_WORD_ABBREVIATION_CHARS = 3;
const FIRST_DUPLICATE_SUFFIX = 2;

const WHITE = '#ffffff';
const LABEL_TEXT_COLOR = '#1e293b';
/** Glyph local chỉ có Regular: chữ "đậm" giả bằng halo cùng màu. */
const LOCAL_FONT_STACK = ['Noto Sans Regular'];
const FAUX_BOLD_HALO_PX = 0.4;
const LABEL_TEXT_SIZE_PX = 11;
const PROVINCE_TEXT_SIZE_PX = 12;
const WARD_TEXT_SIZE_PX = 11;
const BADGE_TEXT_SIZE_PX = 11;
const SPAN_LINE_OPACITY = 0.95;
const HALO_LINE_WIDTH_PX = 14;
const HALO_CIRCLE_RADIUS_PX = 16;
/** Vòng tối ngoài cùng của cột Khẩn cấp = viền trắng 2px + 1.5px tối. */
const EMERGENCY_RING_EXTRA_PX = 3.5;

/** Kích thước ảnh nút/thẻ (px, pixelRatio 1). */
const PROVINCE_NODE_SIZE_PX = 42;
const PROVINCE_WHITE_BORDER_PX = 2;
const PROVINCE_DEFECT_RING_PX = 4;
const WARD_NODE_SIZE_PX = 34;
const WARD_BORDER_PX = 2;
const WARD_DEFECT_BORDER_PX = 3;
const BADGE_WIDTH_PX = 40;
const BADGE_HEIGHT_PX = 20;
const BADGE_CORNER_RADIUS_PX = 5;
const BADGE_BORDER_PX = 2;
const OPAQUE_ALPHA = 255;

type ZoomRange = Pick<LayerSpecification, 'minzoom' | 'maxzoom'>;

/** Cột lẻ nhỏ ở zoom xa, to dần khi zoom gần: z9 3px → z12 5px → z15 8px (FE-REQ-206). */
export function towerCircleRadiusExpression(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 9, 3, 12, 5, 15, 8];
}

/** Dây khoảng cột mảnh ở zoom xa: z10 1px → z15 3px (FE-REQ-206, bản đồ nhỏ mission/assessment). */
export function spanLineWidthExpression(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 3];
}

/** Bán kính cột /gis: như FE-REQ-206 cộng `radiusBump` theo mức và `extra` (vòng ngoài). */
export function towerLayerRadiusExpression(extra = 0): ExpressionSpecification {
  const bump: ExpressionSpecification = ['get', 'radiusBump'];
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    9,
    ['+', 3 + extra, bump],
    12,
    ['+', 5 + extra, bump],
    15,
    ['+', 8 + extra, bump],
  ];
}

/** Dây /gis tầng Tuyến/Cột: z12 2px → z15 3.5px nhân `widthFactor` theo mức. */
export function spanLayerWidthExpression(): ExpressionSpecification {
  const factor: ExpressionSpecification = ['get', 'widthFactor'];
  return ['interpolate', ['linear'], ['zoom'], 12, ['*', 2, factor], 15, ['*', 3.5, factor]];
}

/** Phân loại 1 giá trị severity (0–5); thiếu hoặc 0 → 'none' (không bịa mức). */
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

/** `null` (không lỗi mở) → 'none' để tra bảng màu/kích thước. */
export function gradeOf(level: GisSeverityLevel | null): GisSeverityGrade {
  return level ?? 'none';
}

export function zoomBandFor(zoom: number): GisZoomBand {
  if (zoom < GIS_ZOOM_BANDS.provinceMax) return 'province';
  if (zoom < GIS_ZOOM_BANDS.wardMax) return 'ward';
  if (zoom < GIS_ZOOM_BANDS.lineMax) return 'line';
  return 'tower';
}

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(COMBINING_MARKS, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Chuỗi so khớp tìm kiếm: không dấu, chữ thường, gạch ngang dài → gạch nối. */
export function normalizeSearchText(value: string): string {
  return stripDiacritics(value).toLowerCase().replace(/[–—]/g, '-');
}

/**
 * FR-022: viết tắt = chữ cái đầu mỗi từ (bỏ tiền tố hành chính, phần trong ngoặc, dấu), viết hoa.
 * Tên 1 từ → 3 chữ cái đầu; từ là số giữ nguyên ("Phường 12" → "12").
 */
export function regionAbbreviation(name: string): string {
  const withoutNote = name.replace(PARENTHESIZED_PART, '').trim();
  const base = stripDiacritics(withoutNote.replace(REGION_NAME_PREFIX, ''));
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

/** Trùng viết tắt trong cùng nhóm → thêm số theo thứ tự tên (TH, TH2, TH3). */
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

/** Tên vùng rút gọn cho dòng Điểm nóng / tìm kiếm ("Phường X" → "P. X"). */
export function wardShortName(name: string): string {
  const trimmed = name.trim();
  for (const [prefix, short] of REGION_SHORT_PREFIXES) {
    if (trimmed.startsWith(prefix)) return `${short}${trimmed.slice(prefix.length).trim()}`;
  }
  return trimmed;
}

/** FR-023: chữ trên thẻ tuyến = số lộ; mã sai mẫu → 4 ký tự cuối. */
export function lineBadgeLabel(lineCode: string): string {
  const code = lineCode.trim();
  const match = LINE_NUMBER_SUFFIX.exec(code);
  if (match) return match[1];
  return code.slice(-LINE_BADGE_FALLBACK_CHARS);
}

/** Mã tuyến bỏ tiền tố `LN-<kV>-`; sai mẫu giữ nguyên. */
export function shortLineCode(lineCode: string): string {
  const code = lineCode.trim();
  const match = LINE_CODE_PREFIX.exec(code);
  return match ? match[1] : code;
}

export interface GisSymbolImage {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

interface ColorBand {
  /** Bề rộng dải tính từ mép ngoài vào trong (px); dải cuối lấp phần còn lại. */
  readonly width: number;
  readonly color: string;
}

function hexChannels(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

/** Màu theo độ sâu tính từ mép ngoài (px); không pha màu giữa các dải để giữ đúng giá trị token. */
function bandColor(bands: readonly ColorBand[], depth: number): string {
  let edge = 0;
  for (const band of bands) {
    edge += band.width;
    if (depth < edge) return band.color;
  }
  return bands[bands.length - 1].color;
}

/**
 * Ảnh RGBA theo hàm khoảng cách có dấu tới mép hình (âm = bên trong).
 * Chỉ mép ngoài được khử răng cưa (alpha), màu chọn theo dải.
 */
function paintShape(
  id: string,
  width: number,
  height: number,
  bands: readonly ColorBand[],
  distance: (x: number, y: number) => number,
): GisSymbolImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const signed = distance(x + 0.5, y + 0.5);
      const coverage = Math.min(1, Math.max(0, 0.5 - signed));
      if (coverage === 0) continue;
      const [r, g, b] = hexChannels(bandColor(bands, -signed));
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = Math.round(coverage * OPAQUE_ALPHA);
    }
  }
  return { id, width, height, data };
}

function circleImage(id: string, size: number, bands: readonly ColorBand[]): GisSymbolImage {
  const center = size / 2;
  const radius = size / 2;
  return paintShape(id, size, size, bands, (x, y) => Math.hypot(x - center, y - center) - radius);
}

function roundedRectImage(id: string, bands: readonly ColorBand[]): GisSymbolImage {
  const halfWidth = BADGE_WIDTH_PX / 2 - BADGE_CORNER_RADIUS_PX;
  const halfHeight = BADGE_HEIGHT_PX / 2 - BADGE_CORNER_RADIUS_PX;
  return paintShape(id, BADGE_WIDTH_PX, BADGE_HEIGHT_PX, bands, (x, y) => {
    const dx = Math.max(Math.abs(x - BADGE_WIDTH_PX / 2) - halfWidth, 0);
    const dy = Math.max(Math.abs(y - BADGE_HEIGHT_PX / 2) - halfHeight, 0);
    return Math.hypot(dx, dy) - BADGE_CORNER_RADIUS_PX;
  });
}

/** Nút Tỉnh: nền brand, viền trắng 2px; có lỗi → vòng ngoài 4px màu mức (ảnh to hơn). */
function provinceImage(grade: GisSeverityGrade): GisSymbolImage {
  const id = gisSymbolImageId('province', grade);
  const inner: ColorBand[] = [
    { width: PROVINCE_WHITE_BORDER_PX, color: WHITE },
    { width: 0, color: GIS_BRAND_COLOR },
  ];
  if (grade === 'none') return circleImage(id, PROVINCE_NODE_SIZE_PX, inner);
  const ring: ColorBand = { width: PROVINCE_DEFECT_RING_PX, color: GIS_SEVERITY_COLORS[grade] };
  return circleImage(id, PROVINCE_NODE_SIZE_PX + PROVINCE_DEFECT_RING_PX * 2, [ring, ...inner]);
}

/** Nút Phường: nền trắng, viền brand 2px; có lỗi → viền màu mức. */
function wardImage(grade: GisSeverityGrade): GisSymbolImage {
  const border: ColorBand =
    grade === 'none'
      ? { width: WARD_BORDER_PX, color: GIS_BRAND_COLOR }
      : { width: WARD_DEFECT_BORDER_PX, color: GIS_SEVERITY_COLORS[grade] };
  return circleImage(gisSymbolImageId('ward', grade), WARD_NODE_SIZE_PX, [
    border,
    { width: 0, color: WHITE },
  ]);
}

/** Thẻ số lộ: chữ nhật bo 5px, nền trắng, viền tím; có lỗi → viền màu mức. */
function badgeImage(grade: GisSeverityGrade): GisSymbolImage {
  const color = grade === 'none' ? GIS_LINE_COLOR : GIS_SEVERITY_COLORS[grade];
  return roundedRectImage(gisSymbolImageId('badge', grade), [
    { width: BADGE_BORDER_PX, color },
    { width: 0, color: WHITE },
  ]);
}

/** FR-012: 9 ảnh nút Tỉnh/Phường + thẻ số lộ (3 loại × 3 mức), sinh bằng code — không URL. */
export function buildGisSymbolImages(): GisSymbolImage[] {
  return SYMBOL_GRADES.flatMap((grade) => [
    provinceImage(grade),
    wardImage(grade),
    badgeImage(grade),
  ]);
}

function textLayout(field: string, size: number): Record<string, unknown> {
  return {
    'text-field': ['get', field],
    'text-font': LOCAL_FONT_STACK,
    'text-size': size,
    'text-allow-overlap': false,
  };
}

function boldTextPaint(color: string): Record<string, unknown> {
  return { 'text-color': color, 'text-halo-color': color, 'text-halo-width': FAUX_BOLD_HALO_PX };
}

function regionNodeLayer(
  id: string,
  sourceId: string,
  zoom: ZoomRange,
  level: 'province' | 'ward',
  withText: boolean,
): LayerSpecification {
  // Symbol để MapLibre tự ẩn nút chồng nhau; nút lỗi nặng đặt trước (sortKey nhỏ).
  const isProvince = level === 'province';
  const textColor = isProvince ? WHITE : GIS_BRAND_COLOR;
  const textSize = isProvince ? PROVINCE_TEXT_SIZE_PX : WARD_TEXT_SIZE_PX;
  return {
    id,
    type: 'symbol',
    source: sourceId,
    ...zoom,
    filter: ['==', ['get', 'level'], level],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-allow-overlap': false,
      'symbol-sort-key': ['get', 'sortKey'],
      ...(withText ? textLayout('label', textSize) : {}),
    },
    paint: withText ? boldTextPaint(textColor) : {},
  } as LayerSpecification;
}

/** Nút Tỉnh (zoom < 9) và Phường (9 – < 12): ảnh theo loại + mức, chữ viết tắt. */
export function buildRegionNodeLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  return [
    regionNodeLayer(
      `${sourceId}-province`,
      sourceId,
      { maxzoom: GIS_ZOOM_BANDS.provinceMax },
      'province',
      options.withText,
    ),
    regionNodeLayer(
      `${sourceId}-ward`,
      sourceId,
      { minzoom: GIS_ZOOM_BANDS.provinceMax, maxzoom: GIS_ZOOM_BANDS.wardMax },
      'ward',
      options.withText,
    ),
  ];
}

/** Thẻ số lộ (12 – < 14): không xoay theo dây, né chồng, tuyến lỗi nặng đặt trước. */
export function buildLineLabelLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  const badge = {
    id: `${sourceId}-badges`,
    type: 'symbol',
    source: sourceId,
    minzoom: GIS_ZOOM_BANDS.wardMax,
    maxzoom: GIS_ZOOM_BANDS.lineMax,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-rotation-alignment': 'viewport',
      'icon-allow-overlap': false,
      'symbol-sort-key': ['get', 'sortKey'],
      ...(options.withText ? textLayout('badge', BADGE_TEXT_SIZE_PX) : {}),
    },
    paint: options.withText ? boldTextPaint(GIS_BRAND_STRONG_COLOR) : {},
  };
  return [badge as LayerSpecification];
}

/**
 * Dây khoảng cột: tầng Phường mảnh mờ (định hướng), tầng Tuyến/Cột rõ theo mức + lớp trong suốt làm vùng bấm.
 */
export function buildSpanLayers(sourceId: string): LayerSpecification[] {
  return [
    {
      id: `${sourceId}-ward`,
      type: 'line',
      source: sourceId,
      minzoom: GIS_ZOOM_BANDS.provinceMax,
      maxzoom: GIS_ZOOM_BANDS.wardMax,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': GIS_WARD_LINE_WIDTH_PX,
        'line-opacity': GIS_WARD_LINE_OPACITY,
      },
    },
    {
      id: `${sourceId}-lines`,
      type: 'line',
      source: sourceId,
      minzoom: GIS_ZOOM_BANDS.wardMax,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': spanLayerWidthExpression(),
        'line-opacity': SPAN_LINE_OPACITY,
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

/**
 * Cột từ zoom 12: vòng tối ngoài (chỉ Khẩn cấp, hình bia) + chấm (nền/viền theo feature); nhãn VT từ zoom 14,
 * né chồng, cột lỗi giữ nhãn trước (sortKey nhỏ).
 */
export function buildAssetTowerLayers(
  sourceId: string,
  options: { withText: boolean },
): LayerSpecification[] {
  const ring: LayerSpecification = {
    id: `${sourceId}-ring`,
    type: 'circle',
    source: sourceId,
    minzoom: GIS_ZOOM_BANDS.wardMax,
    filter: ['==', ['get', 'grade'], 'emergency'],
    paint: {
      'circle-color': GIS_SYMBOL_OUTLINE_COLOR,
      'circle-radius': towerLayerRadiusExpression(EMERGENCY_RING_EXTRA_PX),
    },
  };
  const points: LayerSpecification = {
    id: `${sourceId}-points`,
    type: 'circle',
    source: sourceId,
    minzoom: GIS_ZOOM_BANDS.wardMax,
    paint: {
      'circle-color': ['get', 'fill'],
      'circle-radius': towerLayerRadiusExpression(),
      'circle-stroke-color': ['get', 'stroke'],
      'circle-stroke-width': ['get', 'strokeWidth'],
    },
  };
  if (!options.withText) return [ring, points];
  const labels: LayerSpecification = {
    id: `${sourceId}-labels`,
    type: 'symbol',
    source: sourceId,
    minzoom: GIS_ZOOM_BANDS.lineMax,
    layout: {
      'text-field': ['get', 'code'],
      'text-font': LOCAL_FONT_STACK,
      'text-size': LABEL_TEXT_SIZE_PX,
      'text-anchor': 'top',
      'text-offset': [0, 0.9],
      'text-allow-overlap': false,
      'symbol-sort-key': ['get', 'sortKey'],
    },
    paint: { 'text-color': LABEL_TEXT_COLOR, 'text-halo-color': WHITE, 'text-halo-width': 1.25 },
  };
  return [ring, points, labels];
}

/** Quầng sáng hover/chọn: nét rộng màu brand mờ, đặt dưới dây/cột. */
export function buildHighlightLayers(sourceId: string): LayerSpecification[] {
  return [
    {
      id: `${sourceId}-line`,
      type: 'line',
      source: sourceId,
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': GIS_BRAND_COLOR,
        'line-opacity': GIS_HALO_OPACITY,
        'line-width': HALO_LINE_WIDTH_PX,
      },
    },
    {
      id: `${sourceId}-point`,
      type: 'circle',
      source: sourceId,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-color': GIS_BRAND_COLOR,
        'circle-opacity': GIS_HALO_OPACITY,
        'circle-radius': HALO_CIRCLE_RADIUS_PX,
      },
    },
  ];
}

/** Toàn bộ layer trang /gis theo thứ tự vẽ: quầng → dây → cột → thẻ số lộ → nút vùng. */
export function buildGisMapLayers(options: { withText: boolean }): LayerSpecification[] {
  return [
    ...buildHighlightLayers(GIS_SOURCE_IDS.halo),
    ...buildSpanLayers(GIS_SOURCE_IDS.spans),
    ...buildAssetTowerLayers(GIS_SOURCE_IDS.towers, options),
    ...buildLineLabelLayers(GIS_SOURCE_IDS.badges, options),
    ...buildRegionNodeLayers(GIS_SOURCE_IDS.nodes, options),
  ];
}
