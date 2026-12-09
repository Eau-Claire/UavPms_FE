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
  gisSymbolImageId,
  gradeOf,
  lineBadgeLabel,
} from '../../../shared/gis/gis-style';
import type { GisAnomalyFeature, GisSpan, GisTower } from './gis-api';
import {
  anomalyAssetType,
  anomalyLevel,
  GisHierarchy,
  GisHierarchyInput,
  GisLineNode,
  GisOpenCounts,
  GisRegionNode,
  lineMidpoint,
} from './gis-hierarchy';
import { spanTowerCodes, towerPlaceName } from './gis-asset-labels';

/**
 * FE-REQ-207-gis-anchor FR-012/013/014/017/018 — hàm thuần dựng GeoJSON ký hiệu, tooltip, popover và bảng
 * "Khu vực & tuyến" từ dữ liệu `/gis/infrastructure` đã tải. Không gọi HTTP, không log tọa độ (HC-02).
 */

const MISSING = '—';
const NO_OPEN_TOOLTIP = 'Không có lỗi mở';
/** Cột Nghiêm trọng = hình bia: viền trắng là vòng trong, vòng tối ở layer `-ring`. */
const EMERGENCY_TOWER_STROKE = '#ffffff';
/** `symbol-sort-key`: nhỏ hơn = đặt trước khi né chồng → lỗi nặng, rồi nhiều cột hơn. */
const GRADE_ORDER: Readonly<Record<GisSeverityGrade, number>> = { emergency: 0, watch: 1, none: 2 };
const SORT_BAND = 100_000;

export type GisMapKind = 'ward' | 'line' | 'span' | 'tower';
export interface GisMapTarget {
  readonly kind: GisMapKind;
  readonly id: string;
}
export type GisCoordinate = readonly [number, number];

/** Tài sản có lỗi mở khớp chip; `null` = chip `Tất cả` (không lọc). */
export type GisChip = 'all' | GisSeverityLevel;

export interface GisChipAssets {
  readonly chip: GisSeverityLevel;
  readonly towers: ReadonlySet<string>;
  readonly spans: ReadonlySet<string>;
}

export function chipAssets(hierarchy: GisHierarchy, chip: GisChip): GisChipAssets | null {
  if (chip === 'all') return null;
  const matches = (levels: ReadonlyMap<string, GisSeverityLevel>) =>
    new Set([...levels].filter(([, level]) => level === chip).map(([id]) => id));
  return { chip, towers: matches(hierarchy.towerLevels), spans: matches(hierarchy.spanLevels) };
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

/** FR-012: cột thường trắng viền tím; Thông thường cam viền tối; Nghiêm trọng đỏ viền trắng (+ vòng tối). */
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
  return `${counts.emergency} nghiêm trọng · ${counts.watch} thông thường`;
}

export function regionTooltip(node: GisRegionNode): string {
  return node.name;
}

export function lineTitle(line: { readonly lineCode: string; readonly name: string }): string {
  return line.name ? `${line.lineCode} · ${line.name}` : line.lineCode;
}

export function lineTooltip(line: GisLineNode): string {
  return `${lineTitle(line)} · ${line.towerIds.length} cột`;
}

/** FR-012: nút Phường — ảnh theo loại + mức, chữ viết tắt, tooltip tên đầy đủ + đếm lỗi mở. */
export function buildRegionNodeFeatures(
  hierarchy: GisHierarchy,
  assets: GisChipAssets | null,
): FeatureCollection<Point> {
  const nodes = hierarchy.wards.filter((node) => !assets || node.severity === assets.chip);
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
    if (!line.center || (assets && line.severity !== assets.chip)) continue;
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
    .sort(
      (a, b) =>
        Number(anomalyLevel(input, b) === 'emergency') -
          Number(anomalyLevel(input, a) === 'emergency') ||
        (b.detectedAt ?? '').localeCompare(a.detectedAt ?? ''),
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
    case 'ward': {
      const nodes = hierarchy.wards;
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

export interface GisPanelNavItem {
  readonly id: string;
  readonly label: string;
  readonly secondary?: string;
  readonly level?: GisSeverityLevel | null;
}

interface AssetPopoverBase {
  readonly id: string;
  readonly level: GisSeverityLevel | null;
}
export interface GisTowerPopover extends AssetPopoverBase {
  readonly kind: 'tower';
  readonly code: string;
  readonly lineId: string | null;
  readonly lineCode: string | null;
  readonly placeId: string | null;
  readonly placeLabel: string;
  readonly coordinatesLabel: string;
  readonly towerType: string;
}
export interface GisSpanPopover extends AssetPopoverBase {
  readonly kind: 'span';
  readonly codes: string;
  readonly lineId: string | null;
  readonly lineCode: string | null;
  readonly regionId?: string | null;
  readonly fromTowerId: string | null;
  readonly fromTowerCode: string | null;
  readonly toTowerId: string | null;
  readonly toTowerCode: string | null;
  readonly length: string;
}
export interface GisLinePopover {
  readonly kind: 'line';
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly voltageLabel: string;
  readonly towerCount: number;
  readonly length: string;
  readonly level: GisSeverityLevel | null;
  readonly towers: readonly GisPanelNavItem[];
  readonly spans: readonly GisPanelNavItem[];
}
export interface GisWardDetail {
  readonly kind: 'ward';
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly lineCount: number;
  readonly towerCount: number;
  readonly level: GisSeverityLevel | null;
  readonly lines: readonly GisPanelNavItem[];
  readonly towers: readonly GisPanelNavItem[];
}
export type GisPopoverView = GisTowerPopover | GisSpanPopover | GisLinePopover;
export type GisDetailPanelView = GisPopoverView | GisWardDetail;

/** FR-014 / FE-REQ-210: dữ liệu Right Panel; `null` khi đối tượng không còn trong dữ liệu đã tải. */
export function buildDetailPanelView(
  target: GisMapTarget,
  lookup: GisTooltipLookup,
): GisDetailPanelView | null {
  if (target.kind === 'tower') return towerPopover(target.id, lookup);
  if (target.kind === 'span') return spanPopover(target.id, lookup);
  if (target.kind === 'line') return linePopover(target.id, lookup);
  if (target.kind === 'ward') return wardDetail(target.id, lookup);
  return null;
}

/** @deprecated Giữ alias cho tương thích ngược với caller cũ. */
export function buildPopoverView(
  target: GisMapTarget,
  lookup: GisTooltipLookup,
): GisPopoverView | null {
  const view = buildDetailPanelView(target, lookup);
  return view && view.kind !== 'ward' ? view : null;
}

function towerPopover(towerId: string, lookup: GisTooltipLookup): GisTowerPopover | null {
  const tower = lookup.towers.get(towerId);
  if (!tower) return null;
  const level = lookup.hierarchy.towerLevels.get(tower.id) ?? null;
  const placement = lookup.hierarchy.towerPlacement.get(tower.id);
  const lineId = tower.transmissionLineId ?? null;
  return {
    id: tower.id,
    level,
    kind: 'tower',
    code: tower.towerCode || MISSING,
    lineId,
    lineCode: (lineId && lookup.lineCodes.get(lineId)) || null,
    placeId: placement?.wardId ?? null,
    placeLabel: towerPlaceName(tower.id, {
      hierarchy: lookup.hierarchy,
      regions: new Map(lookup.input.regions.map((region) => [region.id, region])),
    }),
    coordinatesLabel: `${tower.latitude.toFixed(5)}, ${tower.longitude.toFixed(5)}`,
    towerType: tower.towerType || MISSING,
  };
}

function compareSequence(a: number | null | undefined, b: number | null | undefined): number {
  const orderA = typeof a === 'number' && Number.isFinite(a) ? a : Number.MAX_SAFE_INTEGER;
  const orderB = typeof b === 'number' && Number.isFinite(b) ? b : Number.MAX_SAFE_INTEGER;
  return orderA - orderB;
}

function compareTextNumeric(a: string, b: string): number {
  return a.localeCompare(b, 'vi', { numeric: true });
}

function buildLineNavItems(
  lineIds: readonly string[],
  lookup: GisTooltipLookup,
): GisPanelNavItem[] {
  const byId = new Map(lookup.hierarchy.lines.map((line) => [line.id, line]));
  return lineIds
    .map((id) => byId.get(id))
    .filter((line): line is GisLineNode => Boolean(line))
    .sort((a, b) => compareTextNumeric(a.lineCode, b.lineCode))
    .map((line) => ({
      id: line.id,
      label: lineTitle(line),
      secondary: `${line.towerIds.length} cột`,
      level: line.severity,
    }));
}

function compareTowerOrder(a: GisTower, b: GisTower, sortBySequence: boolean): number {
  if (sortBySequence) {
    const seqDiff = compareSequence(a.sequenceOrder, b.sequenceOrder);
    if (seqDiff !== 0) return seqDiff;
  }
  return compareTextNumeric(a.towerCode || '', b.towerCode || '');
}

function formatTowerSecondary(
  tower: GisTower,
  sortBySequence: boolean,
  lineCodes: ReadonlyMap<string, string>,
): string | undefined {
  if (sortBySequence) {
    return tower.sequenceOrder != null ? `Thứ tự ${tower.sequenceOrder}` : undefined;
  }
  return tower.transmissionLineId ? lineCodes.get(tower.transmissionLineId) : undefined;
}

function buildTowerNavItems(
  towerIds: readonly string[],
  lookup: GisTooltipLookup,
  sortBySequence: boolean,
): GisPanelNavItem[] {
  return towerIds
    .map((id) => lookup.towers.get(id))
    .filter((tower): tower is GisTower => Boolean(tower))
    .sort((a, b) => compareTowerOrder(a, b, sortBySequence))
    .map((tower) => {
      const secondary = formatTowerSecondary(tower, sortBySequence, lookup.lineCodes);
      return {
        id: tower.id,
        label: tower.towerCode || MISSING,
        ...(secondary ? { secondary } : {}),
        level: lookup.hierarchy.towerLevels.get(tower.id) ?? null,
      };
    });
}

function buildSpanNavItems(
  spanIds: readonly string[],
  lookup: GisTooltipLookup,
): GisPanelNavItem[] {
  return spanIds
    .map((id) => lookup.spans.get(id))
    .filter((span): span is GisSpan => Boolean(span))
    .sort((a, b) => {
      const seqDiff = compareSequence(a.sequenceOrder, b.sequenceOrder);
      if (seqDiff !== 0) return seqDiff;
      return compareTextNumeric(a.spanCode || '', b.spanCode || '');
    })
    .map((span) => ({
      id: span.id,
      label: spanTowerCodes(span, lookup.towers),
      secondary: formatMeters(span.lengthMeters),
      level: lookup.hierarchy.spanLevels.get(span.id) ?? null,
    }));
}

function spanPopover(spanId: string, lookup: GisTooltipLookup): GisSpanPopover | null {
  const span = lookup.spans.get(spanId);
  if (!span) return null;
  const level = lookup.hierarchy.spanLevels.get(span.id) ?? null;
  const lineId = span.transmissionLineId || null;
  const fromTower = span.fromTowerId ? lookup.towers.get(span.fromTowerId) : undefined;
  const toTower = span.toTowerId ? lookup.towers.get(span.toTowerId) : undefined;
  const inputLine = lineId ? lookup.input.lines.find((item) => item.id === lineId) : undefined;
  const regionId = fromTower?.regionId || toTower?.regionId || inputLine?.regionId || null;
  return {
    id: span.id,
    level,
    kind: 'span',
    codes: spanTowerCodes(span, lookup.towers),
    lineId,
    lineCode: (lineId && lookup.lineCodes.get(lineId)) || null,
    regionId,
    fromTowerId: fromTower?.id ?? null,
    fromTowerCode: fromTower?.towerCode || null,
    toTowerId: toTower?.id ?? null,
    toTowerCode: toTower?.towerCode || null,
    length: formatMeters(span.lengthMeters),
  };
}

function linePopover(lineId: string, lookup: GisTooltipLookup): GisLinePopover | null {
  const line = lookup.hierarchy.lines.find((item) => item.id === lineId);
  if (!line) return null;
  return {
    kind: 'line',
    id: line.id,
    code: line.lineCode,
    name: line.name,
    voltageLabel: line.voltageKv !== null ? `${line.voltageKv} kV` : MISSING,
    towerCount: line.towerIds.length,
    length: formatMeters(line.totalLengthMeters),
    level: line.severity,
    towers: buildTowerNavItems(line.towerIds, lookup, true),
    spans: buildSpanNavItems(line.spanIds, lookup),
  };
}

function wardDetail(wardId: string, lookup: GisTooltipLookup): GisWardDetail | null {
  const node = lookup.hierarchy.wards.find((item) => item.id === wardId);
  if (node) {
    return {
      kind: 'ward',
      id: node.id,
      name: node.name,
      code: node.code || MISSING,
      lineCount: node.lineIds.length,
      towerCount: node.towerIds.length,
      level: node.severity,
      lines: buildLineNavItems(node.lineIds, lookup),
      towers: buildTowerNavItems(node.towerIds, lookup, false),
    };
  }
  const region = lookup.input.regions.find((item) => item.id === wardId);
  if (!region) return null;
  return {
    kind: 'ward',
    id: region.id,
    name: region.name || MISSING,
    code: region.code || MISSING,
    lineCount: 0,
    towerCount: 0,
    level: null,
    lines: [],
    towers: [],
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
  const nodes = target.kind === 'line' ? lookup.hierarchy.lines : lookup.hierarchy.wards;
  return nodes.find((node) => node.id === target.id)?.center ?? null;
}
