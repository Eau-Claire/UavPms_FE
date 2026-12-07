import type { RegionLookup } from '../../../models/assets.models';
import {
  GisSeverityLevel,
  maxSeverityLevel,
  openSeverityLevel,
  severityRank,
  assignRegionAbbreviations,
} from '../../../shared/gis/gis-style';
import type { GisAnomalyFeature, GisAssetType, GisLine, GisSpan, GisTower } from './gis-api';

/**
 * FE-REQ-207-gis-anchor — hàm thuần gộp dữ liệu `/gis/infrastructure` theo cấp nghiệp vụ Tỉnh → Phường → Tuyến,
 * lan mức lỗi mở lên cấp trên và tóm tắt thẻ chi tiết. Không gọi HTTP, không log tọa độ (HC-02).
 */

export const HISTORY_PAGE_SIZE = 10;
const SEARCH_RESULT_LIMIT = 8;
/** Lỗi đã đóng: không tô màu, chỉ hiện ở tab Lịch sử (FR-001). */
const CLOSED_STATUSES: ReadonlySet<string> = new Set(['resolved', 'rejected', 'dismissed']);

export interface GisHierarchyInput {
  readonly towers: readonly GisTower[];
  readonly lines: readonly GisLine[];
  readonly spans: readonly GisSpan[];
  readonly anomalies: readonly GisAnomalyFeature[];
  readonly regions: readonly RegionLookup[];
  readonly isOpen: (anomaly: GisAnomalyFeature) => boolean;
}
export interface GisAssetScope {
  readonly towerIds: readonly string[];
  readonly spanIds: readonly string[];
  readonly lineIds: readonly string[];
}
export interface GisRegionNode extends GisAssetScope {
  readonly id: string;
  readonly level: 'province' | 'ward';
  readonly name: string;
  readonly code: string;
  /** G2: chữ viết tắt hiện trên nút (tên đầy đủ ở `name`). */
  readonly label: string;
  readonly parentId: string | null;
  readonly center: readonly [number, number];
  readonly severity: GisSeverityLevel | null;
}
export interface GisLineNode extends GisAssetScope {
  readonly id: string;
  readonly lineCode: string;
  readonly name: string;
  readonly voltageKv: number | null;
  readonly wardIds: readonly string[];
  readonly center: readonly [number, number] | null;
  readonly severity: GisSeverityLevel | null;
  readonly totalLengthMeters: number | null;
}
export interface GisTowerPlacement {
  readonly provinceId: string;
  readonly wardId: string | null;
}
export interface GisHierarchy {
  readonly provinces: readonly GisRegionNode[];
  readonly wards: readonly GisRegionNode[];
  readonly lines: readonly GisLineNode[];
  readonly towerLevels: ReadonlyMap<string, GisSeverityLevel>;
  readonly spanLevels: ReadonlyMap<string, GisSeverityLevel>;
  /** Cột → Tỉnh/Phường chứa nó (dựng breadcrumb). */
  readonly towerPlacement: ReadonlyMap<string, GisTowerPlacement>;
}
export interface GisLineSummary {
  readonly id: string;
  readonly lineCode: string;
  readonly name: string;
  readonly openCount: number;
  readonly severity: GisSeverityLevel | null;
}
export interface GisScopeSummary {
  readonly lineCount: number;
  readonly towerCount: number;
  readonly spanCount: number;
  readonly openBySeverity: Readonly<Record<GisSeverityLevel, number>>;
  readonly lines: readonly GisLineSummary[];
  readonly open: readonly GisAnomalyFeature[];
  readonly history: readonly GisAnomalyFeature[];
}
export interface GisOption {
  readonly id: string;
  readonly name: string;
}
export type GisSearchKind = 'tower' | 'span' | 'line';
export interface GisSearchResult {
  readonly kind: GisSearchKind;
  readonly id: string;
  readonly label: string;
  readonly detail: string;
}
export interface GisPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly totalPages: number;
}

interface NodeAccumulator {
  readonly region: RegionLookup;
  readonly level: 'province' | 'ward';
  readonly parentId: string | null;
  readonly towerIds: string[];
  readonly lineIds: Set<string>;
  readonly spanIds: Set<string>;
  lngSum: number;
  latSum: number;
}

export const isOpenAnomalyStatus = (status: string): boolean =>
  !CLOSED_STATUSES.has(status.trim().toLowerCase());

/** Dữ liệu trước BE-REQ-207 không có `targetAssetType` → coi là lỗi gắn cột (FR-020). */
export const anomalyAssetType = (anomaly: GisAnomalyFeature): GisAssetType =>
  anomaly.targetAssetType ?? 'Tower';

export const computeTowerLevels = (
  _towers: readonly GisTower[],
  anomalies: readonly GisAnomalyFeature[],
  isOpen: (anomaly: GisAnomalyFeature) => boolean,
): ReadonlyMap<string, GisSeverityLevel> => {
  const levels = new Map<string, GisSeverityLevel>();
  for (const anomaly of anomalies) {
    if (anomalyAssetType(anomaly) !== 'Tower' || !anomaly.towerId || !isOpen(anomaly)) continue;
    const current = levels.get(anomaly.towerId) ?? null;
    const highest = maxSeverityLevel([current, openSeverityLevel(anomaly.severity)]);
    if (highest) levels.set(anomaly.towerId, highest);
  }
  return levels;
};

/** FR-003: dùng thống kê lỗi mở BE tính sẵn trên span. */
export const computeSpanLevels = (
  spans: readonly GisSpan[],
): ReadonlyMap<string, GisSeverityLevel> => {
  const levels = new Map<string, GisSeverityLevel>();
  for (const span of spans) {
    const hasOpen = (span.openAnomalyCount ?? 0) > 0;
    const level = hasOpen ? openSeverityLevel(span.maxSeverity) : null;
    if (level) levels.set(span.id, level);
  }
  return levels;
};

/** Q2: vùng có cha thấy được → Phường; không có cha hoặc cha ngoài phạm vi user → vùng cấp 1. */
function placeRegion(
  regionId: string,
  regionsById: ReadonlyMap<string, RegionLookup>,
): GisTowerPlacement | null {
  const region = regionsById.get(regionId);
  if (!region) return null;
  const parent = region.parentId ? regionsById.get(region.parentId) : undefined;
  if (!parent) return { provinceId: region.id, wardId: null };
  return { provinceId: parent.id, wardId: region.id };
}

/** Khoảng cột thuộc vùng của cột đầu (thiếu thì cột cuối) để mỗi khoảng chỉ được đếm 1 lần. */
function spansByAnchorTower(spans: readonly GisSpan[]): ReadonlyMap<string, string[]> {
  const result = new Map<string, string[]>();
  for (const span of spans) {
    const towerId = span.fromTowerId || span.toTowerId;
    if (!towerId) continue;
    const list = result.get(towerId) ?? [];
    list.push(span.id);
    result.set(towerId, list);
  }
  return result;
}

function accumulator(
  nodes: Map<string, NodeAccumulator>,
  region: RegionLookup,
  level: 'province' | 'ward',
  parentId: string | null,
): NodeAccumulator {
  const existing = nodes.get(region.id);
  if (existing) return existing;
  const created: NodeAccumulator = {
    region,
    level,
    parentId,
    towerIds: [],
    lineIds: new Set<string>(),
    spanIds: new Set<string>(),
    lngSum: 0,
    latSum: 0,
  };
  nodes.set(region.id, created);
  return created;
}

function addTower(node: NodeAccumulator, tower: GisTower, spanIds: readonly string[]): void {
  node.towerIds.push(tower.id);
  if (tower.transmissionLineId) node.lineIds.add(tower.transmissionLineId);
  for (const spanId of spanIds) node.spanIds.add(spanId);
  node.lngSum += tower.longitude;
  node.latSum += tower.latitude;
}

function scopeSeverity(
  towerIds: readonly string[],
  spanIds: readonly string[],
  towerLevels: ReadonlyMap<string, GisSeverityLevel>,
  spanLevels: ReadonlyMap<string, GisSeverityLevel>,
): GisSeverityLevel | null {
  const levels = [
    ...towerIds.map((id) => towerLevels.get(id) ?? null),
    ...spanIds.map((id) => spanLevels.get(id) ?? null),
  ];
  return maxSeverityLevel(levels);
}

function toRegionNode(
  node: NodeAccumulator,
  towerLevels: ReadonlyMap<string, GisSeverityLevel>,
  spanLevels: ReadonlyMap<string, GisSeverityLevel>,
  abbreviations: ReadonlyMap<string, string>,
): GisRegionNode {
  const count = node.towerIds.length;
  const spanIds = [...node.spanIds];
  return {
    id: node.region.id,
    level: node.level,
    name: node.region.name,
    code: node.region.code ?? '',
    label: abbreviations.get(node.region.id) ?? '',
    parentId: node.parentId,
    towerIds: node.towerIds,
    lineIds: [...node.lineIds],
    spanIds,
    center: [node.lngSum / count, node.latSum / count],
    severity: scopeSeverity(node.towerIds, spanIds, towerLevels, spanLevels),
  };
}

const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, 'vi');

function compareSequence(
  a: { readonly sequenceOrder?: number | null },
  b: { readonly sequenceOrder?: number | null },
): number {
  const left = a.sequenceOrder ?? Number.MAX_SAFE_INTEGER;
  const right = b.sequenceOrder ?? Number.MAX_SAFE_INTEGER;
  return left - right;
}

function totalLength(spans: readonly GisSpan[]): number | null {
  const lengths = spans
    .map((span) => span.lengthMeters)
    .filter((value): value is number => value !== null);
  if (lengths.length === 0) return null;
  return lengths.reduce((sum, value) => sum + value, 0);
}

export interface GisMidpointSpan {
  readonly coordinates: readonly (readonly [number, number])[];
  readonly lengthMeters?: number | null;
}

const planarLength = (points: readonly (readonly [number, number])[]): number => {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
};

/** Điểm cách đầu polyline một tỉ lệ `fraction` (0–1) chiều dài hình học. */
function pointAlong(
  points: readonly (readonly [number, number])[],
  fraction: number,
): [number, number] {
  let remaining = planarLength(points) * fraction;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const segment = Math.hypot(x1 - x0, y1 - y0);
    if (remaining <= segment && segment > 0) {
      const t = remaining / segment;
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    }
    remaining -= segment;
  }
  const last = points[points.length - 1];
  return [last[0], last[1]];
}

/**
 * G3: điểm giữa tuyến theo chiều dài các span (đã sắp theo thứ tự trên tuyến).
 * Dùng `lengthMeters` khi mọi span có; thiếu 1 span → dùng độ dài hình học cho tất cả (không trộn đơn vị).
 */
export function lineMidpoint(spans: readonly GisMidpointSpan[]): [number, number] | null {
  const drawable = spans.filter((span) => span.coordinates.length >= 2);
  if (drawable.length === 0) return null;
  const useMeters = drawable.every(
    (span) => typeof span.lengthMeters === 'number' && span.lengthMeters > 0,
  );
  const lengths = drawable.map((span) =>
    useMeters ? (span.lengthMeters as number) : planarLength(span.coordinates),
  );
  let remaining = lengths.reduce((sum, value) => sum + value, 0) / 2;
  for (let i = 0; i < drawable.length; i += 1) {
    if (remaining <= lengths[i] || i === drawable.length - 1) {
      const fraction = lengths[i] > 0 ? Math.min(1, remaining / lengths[i]) : 0;
      return pointAlong(drawable[i].coordinates, fraction);
    }
    remaining -= lengths[i];
  }
  return null;
}

function buildLineNodes(
  input: GisHierarchyInput,
  towerPlacement: ReadonlyMap<string, GisTowerPlacement>,
  towerLevels: ReadonlyMap<string, GisSeverityLevel>,
  spanLevels: ReadonlyMap<string, GisSeverityLevel>,
): GisLineNode[] {
  return input.lines.map((line) => {
    const towers = input.towers
      .filter((tower) => tower.transmissionLineId === line.id)
      .sort(compareSequence);
    const spans = input.spans
      .filter((span) => span.transmissionLineId === line.id)
      .sort(compareSequence);
    const towerIds = towers.map((tower) => tower.id);
    const spanIds = spans.map((span) => span.id);
    const wardIds = new Set<string>();
    for (const towerId of towerIds) {
      const wardId = towerPlacement.get(towerId)?.wardId;
      if (wardId) wardIds.add(wardId);
    }
    // G3: thẻ tuyến ở điểm giữa theo chiều dài span; tuyến chưa có span → cột giữa theo thứ tự.
    const middle = towers[Math.floor(towers.length / 2)];
    const midpoint = lineMidpoint(spans);
    return {
      id: line.id,
      lineCode: line.lineCode,
      name: line.name,
      voltageKv: line.voltageKv ?? null,
      towerIds,
      spanIds,
      lineIds: [line.id],
      wardIds: [...wardIds],
      center: midpoint ?? (middle ? [middle.longitude, middle.latitude] : null),
      severity: scopeSeverity(towerIds, spanIds, towerLevels, spanLevels),
      totalLengthMeters: totalLength(spans),
    };
  });
}

export const buildGisHierarchy = (input: GisHierarchyInput): GisHierarchy => {
  const towerLevels = computeTowerLevels(input.towers, input.anomalies, input.isOpen);
  const spanLevels = computeSpanLevels(input.spans);
  const regionsById = new Map(input.regions.map((region) => [region.id, region]));
  const spansByTower = spansByAnchorTower(input.spans);
  const provinces = new Map<string, NodeAccumulator>();
  const wards = new Map<string, NodeAccumulator>();
  const towerPlacement = new Map<string, GisTowerPlacement>();

  for (const tower of input.towers) {
    const placement = placeRegion(tower.regionId, regionsById);
    if (!placement) continue;
    towerPlacement.set(tower.id, placement);
    const spanIds = spansByTower.get(tower.id) ?? [];
    const province = regionsById.get(placement.provinceId)!;
    addTower(accumulator(provinces, province, 'province', null), tower, spanIds);
    if (!placement.wardId) continue;
    const ward = regionsById.get(placement.wardId)!;
    addTower(accumulator(wards, ward, 'ward', placement.provinceId), tower, spanIds);
  }

  // Né trùng viết tắt trong cùng cấp cha (tỉnh: cùng nhóm gốc).
  const abbreviations = assignRegionAbbreviations(
    [...provinces.values(), ...wards.values()].map((node) => ({
      id: node.region.id,
      name: node.region.name,
      groupKey: `${node.level}|${node.parentId ?? ''}`,
    })),
  );
  const toNode = (node: NodeAccumulator) =>
    toRegionNode(node, towerLevels, spanLevels, abbreviations);
  return {
    provinces: [...provinces.values()].map(toNode).sort(byName),
    wards: [...wards.values()].map(toNode).sort(byName),
    lines: buildLineNodes(input, towerPlacement, towerLevels, spanLevels),
    towerLevels,
    spanLevels,
    towerPlacement,
  };
};

function belongsTo(
  anomaly: GisAnomalyFeature,
  towerIds: ReadonlySet<string>,
  spanIds: ReadonlySet<string>,
): boolean {
  if (anomalyAssetType(anomaly) === 'Span')
    return Boolean(anomaly.spanId && spanIds.has(anomaly.spanId));
  return Boolean(anomaly.towerId && towerIds.has(anomaly.towerId));
}

/** Mới nhất trước; thiếu ngày xếp cuối (ISO 8601 so sánh được theo chuỗi). */
const newestFirst = (a: GisAnomalyFeature, b: GisAnomalyFeature): number =>
  (b.detectedAt ?? '').localeCompare(a.detectedAt ?? '');

export function anomaliesInScope(
  scope: GisAssetScope,
  anomalies: readonly GisAnomalyFeature[],
): GisAnomalyFeature[] {
  const towerIds = new Set(scope.towerIds);
  const spanIds = new Set(scope.spanIds);
  return anomalies.filter((anomaly) => belongsTo(anomaly, towerIds, spanIds));
}

function summarizeLine(line: GisLineNode, input: GisHierarchyInput): GisLineSummary {
  const openCount = anomaliesInScope(line, input.anomalies).filter(input.isOpen).length;
  return {
    id: line.id,
    lineCode: line.lineCode,
    name: line.name,
    openCount,
    severity: line.severity,
  };
}

/** Tuyến có lỗi nặng hơn lên trước; cùng mức thì theo mã tuyến. */
function compareLineSummary(a: GisLineSummary, b: GisLineSummary): number {
  const bySeverity = severityRank(b.severity) - severityRank(a.severity);
  if (bySeverity !== 0) return bySeverity;
  return a.lineCode.localeCompare(b.lineCode, 'vi');
}

export const summarizeScope = (
  scope: GisAssetScope,
  input: GisHierarchyInput,
  hierarchy: GisHierarchy,
): GisScopeSummary => {
  const scoped = anomaliesInScope(scope, input.anomalies);
  const open = scoped.filter(input.isOpen).sort(newestFirst);
  const history = scoped.filter((anomaly) => !input.isOpen(anomaly)).sort(newestFirst);
  const openBySeverity: Record<GisSeverityLevel, number> = { watch: 0, emergency: 0 };
  for (const anomaly of open) {
    const level = openSeverityLevel(anomaly.severity);
    if (level) openBySeverity[level] += 1;
  }

  const lineIds = new Set(scope.lineIds);
  const lines = hierarchy.lines
    .filter((line) => lineIds.has(line.id))
    .map((line) => summarizeLine(line, input))
    .sort(compareLineSummary);
  return {
    lineCount: scope.lineIds.length,
    towerCount: scope.towerIds.length,
    spanCount: scope.spanIds.length,
    openBySeverity,
    lines,
    open,
    history,
  };
};

export const pageItems = <T>(
  items: readonly T[],
  page: number,
  size: number = HISTORY_PAGE_SIZE,
): GisPage<T> => {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * size;
  return { items: items.slice(start, start + size), page: current, totalPages };
};

export const provinceOptions = (hierarchy: GisHierarchy): readonly GisOption[] =>
  hierarchy.provinces.map((node) => ({ id: node.id, name: node.name }));

export const wardOptions = (hierarchy: GisHierarchy, provinceId: string): readonly GisOption[] =>
  hierarchy.wards
    .filter((node) => node.parentId === provinceId)
    .map((node) => ({ id: node.id, name: node.name }));

const matches = (value: string | undefined, query: string): boolean =>
  Boolean(value?.toLowerCase().includes(query));

/** FR-017: tìm mã/tên tuyến, mã khoảng cột, mã cột. */
export const searchGisAssets = (
  query: string,
  input: GisHierarchyInput,
  limit: number = SEARCH_RESULT_LIMIT,
): readonly GisSearchResult[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const lineCodes = new Map(input.lines.map((line) => [line.id, line.lineCode]));
  const results: GisSearchResult[] = [];
  for (const line of input.lines) {
    if (!matches(line.lineCode, q) && !matches(line.name, q)) continue;
    results.push({ kind: 'line', id: line.id, label: line.lineCode, detail: line.name });
  }
  for (const span of input.spans) {
    if (!matches(span.spanCode, q)) continue;
    results.push({ kind: 'span', id: span.id, label: span.spanCode, detail: 'Khoảng cột' });
  }
  for (const tower of input.towers) {
    if (!matches(tower.towerCode, q)) continue;
    const lineCode = tower.transmissionLineId ? lineCodes.get(tower.transmissionLineId) : undefined;
    results.push({
      kind: 'tower',
      id: tower.id,
      label: tower.towerCode,
      detail: lineCode ?? 'Cột điện',
    });
  }
  return results.slice(0, limit);
};
