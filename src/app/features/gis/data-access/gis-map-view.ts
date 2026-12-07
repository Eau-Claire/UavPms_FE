import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import {
  GIS_LINE_COLOR,
  GIS_LINE_WIDTH_FACTORS,
  GIS_SEVERITY_COLORS,
  GIS_SEVERITY_LABELS,
  GIS_SYMBOL_OUTLINE_COLOR,
  GIS_TOWER_NORMAL_FILL,
  GIS_TOWER_NORMAL_STROKE,
  GIS_TOWER_RADIUS_BUMP_PX,
  GIS_TOWER_STROKE_WIDTH_PX,
  GisSeverityGrade,
  GisSeverityLevel,
  GisZoomBand,
  gisSymbolImageId,
  gradeOf,
  lineBadgeLabel,
  openSeverityLevel,
  wardShortName,
} from '../../../shared/gis/gis-style';
import { statusLabel } from '../../../shared/status/status';
import type { GisAnomalyFeature, GisSpan, GisTower } from './gis-api';
import {
  anomalyAssetType,
  GisAssetScope,
  GisHierarchy,
  GisHierarchyInput,
  GisLineNode,
  GisOpenCounts,
  GisRegionNode,
  lineMidpoint,
} from './gis-hierarchy';
import {
  GisBBox,
  GisChip,
  isInBBox,
  matchesChip,
  spanTowerCodes,
  towerPlaceName,
} from './gis-hotspots';

/**
 * FE-REQ-207-gis-anchor FR-012/013/014/017/018 — hàm thuần dựng GeoJSON ký hiệu, tooltip, popover và bảng
 * "Khu vực & tuyến" từ dữ liệu `/gis/infrastructure` đã tải. Không gọi HTTP, không log tọa độ (HC-02).
 */

const MISSING = '—';
const NO_OPEN_TOOLTIP = 'Không có lỗi mở';
/** Cột Khẩn cấp = hình bia: viền trắng là vòng trong, vòng tối ở layer `-ring`. */
const EMERGENCY_TOWER_STROKE = '#ffffff';
/** FR-014: popover liệt kê tối đa 3 lỗi mở; còn lại gộp "và N lỗi khác". */
export const GIS_POPOVER_DEFECT_LIMIT = 3;
/** `symbol-sort-key`: nhỏ hơn = đặt trước khi né chồng → lỗi nặng, rồi nhiều cột hơn. */
const GRADE_ORDER: Readonly<Record<GisSeverityGrade, number>> = { emergency: 0, watch: 1, none: 2 };
const SORT_BAND = 100_000;

export type GisMapKind = 'province' | 'ward' | 'line' | 'span' | 'tower';
export interface GisMapTarget {
  readonly kind: GisMapKind;
  readonly id: string;
}
export type GisCoordinate = readonly [number, number];

/** Tài sản có lỗi mở khớp chip; `null` = chip `Tất cả` (không lọc). */
export interface GisChipAssets {
  readonly towers: ReadonlySet<string>;
  readonly spans: ReadonlySet<string>;
}

export function chipAssets(input: GisHierarchyInput, chip: GisChip): GisChipAssets | null {
  if (chip === 'all') return null;
  const towers = new Set<string>();
  const spans = new Set<string>();
  for (const anomaly of input.anomalies) {
    const grade = gradeOf(openSeverityLevel(anomaly.severity));
    if (grade === 'none' || !input.isOpen(anomaly)) continue;
    if (!matchesChip(grade, anomaly.status, chip)) continue;
    if (anomalyAssetType(anomaly) === 'Span') {
      if (anomaly.spanId) spans.add(anomaly.spanId);
      continue;
    }
    if (anomaly.towerId) towers.add(anomaly.towerId);
  }
  return { towers, spans };
}

export function scopeInChip(assets: GisChipAssets | null, scope: GisAssetScope): boolean {
  if (!assets) return true;
  return (
    scope.towerIds.some((id) => assets.towers.has(id)) ||
    scope.spanIds.some((id) => assets.spans.has(id))
  );
}

function sortKey(grade: GisSeverityGrade, size: number): number {
  return GRADE_ORDER[grade] * SORT_BAND - Math.min(size, SORT_BAND - 1);
}

function point(
  coordinate: GisCoordinate,
  properties: Record<string, string | number>,
): Feature<Point> {
  return {
    type: 'Feature',
    properties,
    geometry: { type: 'Point', coordinates: [coordinate[0], coordinate[1]] },
  };
}

const TOWER_STROKES: Readonly<Record<GisSeverityGrade, string>> = {
  none: GIS_TOWER_NORMAL_STROKE,
  watch: GIS_SYMBOL_OUTLINE_COLOR,
  emergency: EMERGENCY_TOWER_STROKE,
};

const severityColor = (grade: GisSeverityGrade, normal: string): string =>
  grade === 'none' ? normal : GIS_SEVERITY_COLORS[grade];

/** FR-012: cột thường trắng viền tím; Cần theo dõi cam viền tối; Khẩn cấp đỏ viền trắng (+ vòng tối). */
export function buildTowerFeatures(
  towers: readonly GisTower[],
  levels: ReadonlyMap<string, GisSeverityLevel>,
  assets: GisChipAssets | null,
): FeatureCollection<Point> {
  const features: Feature<Point>[] = [];
  for (const tower of towers) {
    if (assets && !assets.towers.has(tower.id)) continue;
    const grade = gradeOf(levels.get(tower.id) ?? null);
    features.push(
      point([tower.longitude, tower.latitude], {
        id: tower.id,
        code: tower.towerCode,
        fill: severityColor(grade, GIS_TOWER_NORMAL_FILL),
        stroke: TOWER_STROKES[grade],
        strokeWidth: GIS_TOWER_STROKE_WIDTH_PX[grade],
        grade,
        radiusBump: GIS_TOWER_RADIUS_BUMP_PX[grade],
        sortKey: sortKey(grade, 0),
      }),
    );
  }
  return { type: 'FeatureCollection', features };
}

/** FR-012: dây thường tím ×1; có lỗi màu mức × hệ số rộng. */
export function buildSpanFeatures(
  spans: readonly GisSpan[],
  levels: ReadonlyMap<string, GisSeverityLevel>,
  assets: GisChipAssets | null,
): FeatureCollection<LineString> {
  const features: Feature<LineString>[] = [];
  for (const span of spans) {
    if (span.coordinates.length < 2) continue;
    if (assets && !assets.spans.has(span.id)) continue;
    const grade = gradeOf(levels.get(span.id) ?? null);
    features.push({
      type: 'Feature',
      properties: {
        id: span.id,
        lineId: span.transmissionLineId,
        grade,
        color: severityColor(grade, GIS_LINE_COLOR),
        widthFactor: GIS_LINE_WIDTH_FACTORS[grade],
      },
      geometry: {
        type: 'LineString',
        coordinates: span.coordinates.map(([lng, lat]) => [lng, lat]),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function countsText(counts: GisOpenCounts): string {
  return `${counts.emergency} khẩn cấp · ${counts.watch} cần theo dõi`;
}

const hasOpen = (counts: GisOpenCounts): boolean => counts.emergency + counts.watch > 0;

export function regionTooltip(node: GisRegionNode): string {
  if (!hasOpen(node.openCounts)) return `${node.name} · ${NO_OPEN_TOOLTIP}`;
  return `${node.name} · ${countsText(node.openCounts)}`;
}

export function lineTitle(line: { readonly lineCode: string; readonly name: string }): string {
  return line.name ? `${line.lineCode} · ${line.name}` : line.lineCode;
}

export function lineTooltip(line: GisLineNode): string {
  return `${lineTitle(line)} · ${line.towerIds.length} cột`;
}

/** FR-012: nút Tỉnh/Phường — ảnh theo loại + mức, chữ viết tắt, tooltip tên đầy đủ + đếm lỗi mở. */
export function buildRegionNodeFeatures(
  hierarchy: GisHierarchy,
  assets: GisChipAssets | null,
): FeatureCollection<Point> {
  const nodes = [...hierarchy.provinces, ...hierarchy.wards].filter((node) =>
    scopeInChip(assets, node),
  );
  return {
    type: 'FeatureCollection',
    features: nodes.map((node) => {
      const grade = gradeOf(node.severity);
      return point(node.center, {
        id: node.id,
        level: node.level,
        icon: gisSymbolImageId(node.level, grade),
        label: node.label,
        tooltip: regionTooltip(node),
        sortKey: sortKey(grade, node.towerIds.length),
      });
    }),
  };
}

/** FR-023: thẻ số lộ tại điểm giữa tuyến, ưu tiên tuyến lỗi nặng khi né chồng. */
export function buildLineLabelFeatures(
  lines: readonly GisLineNode[],
  assets: GisChipAssets | null,
): FeatureCollection<Point> {
  const features: Feature<Point>[] = [];
  for (const line of lines) {
    if (!line.center || !scopeInChip(assets, line)) continue;
    const grade = gradeOf(line.severity);
    features.push(
      point(line.center, {
        id: line.id,
        icon: gisSymbolImageId('badge', grade),
        badge: lineBadgeLabel(line.lineCode),
        tooltip: lineTooltip(line),
        sortKey: sortKey(grade, line.towerIds.length),
      }),
    );
  }
  return { type: 'FeatureCollection', features };
}

/** Lỗi mở của 1 cột / khoảng cột: nặng trước, cùng mức thì mới nhất trước. */
export function openAnomaliesOf(
  input: GisHierarchyInput,
  kind: 'tower' | 'span',
  assetId: string,
): GisAnomalyFeature[] {
  const wanted = kind === 'span' ? 'Span' : 'Tower';
  return input.anomalies
    .filter((anomaly) => anomalyAssetType(anomaly) === wanted && input.isOpen(anomaly))
    .filter((anomaly) => (kind === 'span' ? anomaly.spanId : anomaly.towerId) === assetId)
    .filter((anomaly) => openSeverityLevel(anomaly.severity) !== null)
    .sort(
      (a, b) => b.severity - a.severity || (b.detectedAt ?? '').localeCompare(a.detectedAt ?? ''),
    );
}

function levelText(level: GisSeverityLevel | null): string {
  return level ? GIS_SEVERITY_LABELS[level] : NO_OPEN_TOOLTIP;
}

export interface GisTooltipLookup {
  readonly input: GisHierarchyInput;
  readonly hierarchy: GisHierarchy;
  readonly towers: ReadonlyMap<string, GisTower>;
  readonly spans: ReadonlyMap<string, GisSpan>;
  readonly lineCodes: ReadonlyMap<string, string>;
}

/** FR-013: tooltip 1 dòng, chỉ chữ. `null` khi không tìm thấy đối tượng. */
export function mapTooltip(target: GisMapTarget, lookup: GisTooltipLookup): string | null {
  const { hierarchy } = lookup;
  switch (target.kind) {
    case 'province':
    case 'ward': {
      const nodes = target.kind === 'province' ? hierarchy.provinces : hierarchy.wards;
      const node = nodes.find((item) => item.id === target.id);
      return node ? regionTooltip(node) : null;
    }
    case 'line': {
      const line = hierarchy.lines.find((item) => item.id === target.id);
      return line ? lineTooltip(line) : null;
    }
    case 'span':
      return spanTooltip(target.id, lookup);
    case 'tower':
      return towerTooltip(target.id, lookup);
  }
}

function spanTooltip(spanId: string, lookup: GisTooltipLookup): string | null {
  const span = lookup.spans.get(spanId);
  if (!span) return null;
  const level = lookup.hierarchy.spanLevels.get(span.id) ?? null;
  const [top] = openAnomaliesOf(lookup.input, 'span', span.id);
  const parts = [spanTowerCodes(span, lookup.towers), levelText(level)];
  if (level && top) parts.push(top.category || MISSING);
  return parts.join(' · ');
}

function towerTooltip(towerId: string, lookup: GisTooltipLookup): string | null {
  const tower = lookup.towers.get(towerId);
  if (!tower) return null;
  const lineCode = tower.transmissionLineId
    ? lookup.lineCodes.get(tower.transmissionLineId)
    : undefined;
  const level = lookup.hierarchy.towerLevels.get(tower.id) ?? null;
  const parts = [tower.towerCode || MISSING, lineCode, levelText(level)];
  return parts.filter((part): part is string => Boolean(part)).join(' · ');
}

export function formatMeters(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return MISSING;
  return `${Math.round(value).toLocaleString('vi-VN')} m`;
}

export interface GisDefectRef {
  readonly id: string;
  readonly label: string;
}

interface AssetPopoverBase {
  readonly id: string;
  readonly level: GisSeverityLevel | null;
  readonly levelLabel: string | null;
  readonly topDefect: string | null;
  /** Trạng thái thẩm định của lỗi nặng nhất (tạm tới BE-REQ-210). */
  readonly status: string | null;
  readonly statusLabel: string | null;
  readonly defects: readonly GisDefectRef[];
  readonly moreCount: number;
}
export interface GisTowerPopover extends AssetPopoverBase {
  readonly kind: 'tower';
  readonly code: string;
  readonly lineCode: string | null;
  readonly placeId: string | null;
  readonly placeLabel: string;
  readonly towerType: string;
}
export interface GisSpanPopover extends AssetPopoverBase {
  readonly kind: 'span';
  readonly codes: string;
  readonly lineId: string | null;
  readonly lineCode: string | null;
  readonly length: string;
}
export interface GisLinePopover {
  readonly kind: 'line';
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly towerCount: number;
  readonly length: string;
  readonly counts: GisOpenCounts;
  readonly hasOpen: boolean;
  readonly wards: readonly GisDefectRef[];
}
export type GisPopoverView = GisTowerPopover | GisSpanPopover | GisLinePopover;

function assetBase(
  id: string,
  level: GisSeverityLevel | null,
  open: readonly GisAnomalyFeature[],
): AssetPopoverBase {
  const [top] = open;
  return {
    id,
    level,
    levelLabel: level ? GIS_SEVERITY_LABELS[level] : null,
    topDefect: top ? top.category || MISSING : null,
    status: top?.status || null,
    statusLabel: top ? (top.status ? statusLabel(top.status) : MISSING) : null,
    defects: open.slice(0, GIS_POPOVER_DEFECT_LIMIT).map((anomaly) => ({
      id: anomaly.anomalyId || anomaly.id,
      label: anomaly.category || MISSING,
    })),
    moreCount: Math.max(0, open.length - GIS_POPOVER_DEFECT_LIMIT),
  };
}

/** FR-014: dữ liệu popover; `null` khi đối tượng không còn trong dữ liệu đã tải. */
export function buildPopoverView(
  target: GisMapTarget,
  lookup: GisTooltipLookup,
): GisPopoverView | null {
  if (target.kind === 'tower') return towerPopover(target.id, lookup);
  if (target.kind === 'span') return spanPopover(target.id, lookup);
  if (target.kind === 'line') return linePopover(target.id, lookup);
  return null;
}

function towerPopover(towerId: string, lookup: GisTooltipLookup): GisTowerPopover | null {
  const tower = lookup.towers.get(towerId);
  if (!tower) return null;
  const level = lookup.hierarchy.towerLevels.get(tower.id) ?? null;
  const placement = lookup.hierarchy.towerPlacement.get(tower.id);
  const lineId = tower.transmissionLineId;
  return {
    ...assetBase(tower.id, level, openAnomaliesOf(lookup.input, 'tower', tower.id)),
    kind: 'tower',
    code: tower.towerCode || MISSING,
    lineCode: (lineId && lookup.lineCodes.get(lineId)) || null,
    placeId: placement?.wardId ?? placement?.provinceId ?? null,
    placeLabel: towerPlaceName(tower.id, {
      hierarchy: lookup.hierarchy,
      regions: new Map(lookup.input.regions.map((region) => [region.id, region])),
    }),
    towerType: tower.towerType || MISSING,
  };
}

function spanPopover(spanId: string, lookup: GisTooltipLookup): GisSpanPopover | null {
  const span = lookup.spans.get(spanId);
  if (!span) return null;
  const level = lookup.hierarchy.spanLevels.get(span.id) ?? null;
  const lineId = span.transmissionLineId || null;
  return {
    ...assetBase(span.id, level, openAnomaliesOf(lookup.input, 'span', span.id)),
    kind: 'span',
    codes: spanTowerCodes(span, lookup.towers),
    lineId,
    lineCode: (lineId && lookup.lineCodes.get(lineId)) || null,
    length: formatMeters(span.lengthMeters),
  };
}

function linePopover(lineId: string, lookup: GisTooltipLookup): GisLinePopover | null {
  const line = lookup.hierarchy.lines.find((item) => item.id === lineId);
  if (!line) return null;
  const wardsById = new Map(lookup.hierarchy.wards.map((ward) => [ward.id, ward]));
  const wards = line.wardIds
    .map((id) => wardsById.get(id))
    .filter((ward): ward is GisRegionNode => Boolean(ward))
    .map((ward) => ({ id: ward.id, label: wardShortName(ward.name) }));
  return {
    kind: 'line',
    id: line.id,
    code: line.lineCode,
    name: line.name,
    towerCount: line.towerIds.length,
    length: formatMeters(line.totalLengthMeters),
    counts: line.openCounts,
    hasOpen: hasOpen(line.openCounts),
    wards,
  };
}

/** Tọa độ neo popover / flyTo: cột → vị trí cột; khoảng cột → điểm giữa; tuyến → tâm tuyến. */
export function targetCoordinate(
  target: GisMapTarget,
  lookup: GisTooltipLookup,
): GisCoordinate | null {
  if (target.kind === 'tower') {
    const tower = lookup.towers.get(target.id);
    return tower ? [tower.longitude, tower.latitude] : null;
  }
  if (target.kind === 'span') {
    const span = lookup.spans.get(target.id);
    return span ? lineMidpoint([span]) : null;
  }
  const nodes =
    target.kind === 'line'
      ? lookup.hierarchy.lines
      : [...lookup.hierarchy.provinces, ...lookup.hierarchy.wards];
  return nodes.find((node) => node.id === target.id)?.center ?? null;
}

export interface GisAreaRow {
  readonly kind: 'province' | 'ward' | 'line';
  readonly id: string;
  readonly abbr: string;
  readonly name: string;
  readonly grade: GisSeverityGrade;
}

const inView = (center: GisCoordinate | null, bbox: GisBBox | null): boolean =>
  !bbox || (center !== null && isInBBox(center, bbox));

function compareAreaRows(a: GisAreaRow, b: GisAreaRow): number {
  return GRADE_ORDER[a.grade] - GRADE_ORDER[b.grade] || a.name.localeCompare(b.name, 'vi');
}

/** FR-017: bảng viết tắt ↔ tên theo tầng đang xem (Tỉnh / Phường / Tuyến), sắp theo mức rồi tên. */
export function buildAreaRows(
  band: GisZoomBand,
  hierarchy: GisHierarchy,
  assets: GisChipAssets | null,
  bbox: GisBBox | null,
): GisAreaRow[] {
  if (band === 'line' || band === 'tower') {
    return hierarchy.lines
      .filter((line) => scopeInChip(assets, line) && inView(line.center, bbox))
      .map((line) => ({
        kind: 'line' as const,
        id: line.id,
        abbr: lineBadgeLabel(line.lineCode),
        name: lineTitle(line),
        grade: gradeOf(line.severity),
      }))
      .sort(compareAreaRows);
  }
  const nodes = band === 'province' ? hierarchy.provinces : hierarchy.wards;
  return nodes
    .filter((node) => scopeInChip(assets, node) && inView(node.center, bbox))
    .map((node) => ({
      kind: node.level,
      id: node.id,
      abbr: node.label,
      name: node.name,
      grade: gradeOf(node.severity),
    }))
    .sort(compareAreaRows);
}
