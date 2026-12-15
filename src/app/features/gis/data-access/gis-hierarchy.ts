import type { RegionLookup } from '../../../models/assets.models';
import { DEFAULT_PAGE_SIZE } from '../../../shared/utils';
import {
  GisSeverityLevel,
  maxSeverityLevel,
  severityRank,
  assignRegionAbbreviations,
} from '../../../shared/gis/gis-style';
import type { GisAnomalyFeature, GisAssetType, GisLine, GisSpan, GisTower } from './gis-api';

/**
 * FE-REQ-207-gis-anchor — hàm thuần gộp dữ liệu `/gis/infrastructure` theo cấp nghiệp vụ Tỉnh → Phường → Tuyến,
 * lan mức lỗi mở lên cấp trên, đếm lỗi mở theo 2 mức, chọn view ban đầu. Không gọi HTTP, không log tọa độ (HC-02).
 * Điểm nóng (`gis-hotspots.ts`) và tìm kiếm (`gis-search.ts`) tách file, re-export ở cuối file này.
 */

/** Helper thẻ chi tiết cũ (drawer đã bỏ) — giữ cho test khóa, dọn theo BACKLOG. */
export const HISTORY_PAGE_SIZE = DEFAULT_PAGE_SIZE;
/** Lỗi đã đóng: không tô màu, chỉ hiện ở tab Lịch sử (FR-001). */
const CLOSED_STATUSES: ReadonlySet<string> = new Set(['resolved', 'rejected', 'dismissed']);

export interface GisHierarchyInput {
  readonly towers: readonly GisTower[];
  readonly lines: readonly GisLine[];
  readonly spans: readonly GisSpan[];
  readonly anomalies: readonly GisAnomalyFeature[];
  readonly regions: readonly RegionLookup[];
  readonly emergencyCategories?: ReadonlySet<string>;
  readonly isOpen: (anomaly: GisAnomalyFeature) => boolean;
}
export interface GisAssetScope {
  readonly towerIds: readonly string[];
  readonly spanIds: readonly string[];
  readonly lineIds: readonly string[];
}
/** Số lỗi mở theo 2 mức (tooltip, popover, view ban đầu). */
export type GisOpenCounts = Readonly<Record<GisSeverityLevel, number>>;

export interface GisRegionNode extends GisAssetScope {
  readonly id: string;
  readonly level: 'ward';
  readonly name: string;
  readonly code: string;
  /** G2: chữ viết tắt hiện trên nút (tên đầy đủ ở `name`). */
  readonly label: string;
  readonly parentId: string | null;
  readonly center: readonly [number, number];
  readonly severity: GisSeverityLevel | null;
  readonly openCounts: GisOpenCounts;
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
  readonly openCounts: GisOpenCounts;
}
export interface GisTowerPlacement {
  readonly wardId: string | null;
}
export interface GisHierarchy {
  readonly wards: readonly GisRegionNode[];
  readonly lines: readonly GisLineNode[];
  readonly towerLevels: ReadonlyMap<string, GisSeverityLevel>;
  readonly spanLevels: ReadonlyMap<string, GisSeverityLevel>;
  /** Cột → Tỉnh/Phường chứa nó (phường của dòng Điểm nóng, popover, tìm kiếm). */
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
export interface GisPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly totalPages: number;
}

interface NodeAccumulator {
  readonly region: RegionLookup;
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

export function normalizeCategoryName(name: string): string {
  return name.trim().toLocaleLowerCase('vi');
}

export function anomalyLevel(
  input: GisHierarchyInput,
  anomaly: GisAnomalyFeature,
): GisSeverityLevel {
  const key = normalizeCategoryName(anomaly.category);
  return key && input.emergencyCategories?.has(key) ? 'emergency' : 'watch';
}

function assetLevels(
  counts: ReadonlyMap<string, GisOpenCounts>,
): ReadonlyMap<string, GisSeverityLevel> {
  return new Map(
    [...counts].map(([id, value]) => [id, value.emergency > 0 ? 'emergency' : 'watch']),
  );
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
  region: NodeAccumulator['region'],
): NodeAccumulator {
  const existing = nodes.get(region.id);
  if (existing) return existing;
  const created: NodeAccumulator = {
    region,
    parentId: region.parentId ?? null,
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

interface OpenCountIndex {
  readonly towers: ReadonlyMap<string, GisOpenCounts>;
  readonly spans: ReadonlyMap<string, GisOpenCounts>;
}

const EMPTY_COUNTS: GisOpenCounts = { watch: 0, emergency: 0 };

function bump(map: Map<string, GisOpenCounts>, id: string, level: GisSeverityLevel): void {
  const current = map.get(id) ?? EMPTY_COUNTS;
  map.set(id, { ...current, [level]: current[level] + 1 });
}

/** Đếm lỗi mở theo mức trên từng cột / khoảng cột (lỗi Span không tính vào cột). */
function indexOpenCounts(input: GisHierarchyInput): OpenCountIndex {
  const towers = new Map<string, GisOpenCounts>();
  const spans = new Map<string, GisOpenCounts>();
  for (const anomaly of input.anomalies) {
    if (!input.isOpen(anomaly)) continue;
    const level = anomalyLevel(input, anomaly);
    if (anomalyAssetType(anomaly) === 'Span') {
      if (anomaly.spanId) bump(spans, anomaly.spanId, level);
      continue;
    }
    if (anomaly.towerId) bump(towers, anomaly.towerId, level);
  }
  return { towers, spans };
}

function sumCounts(
  towerIds: readonly string[],
  spanIds: readonly string[],
  index: OpenCountIndex,
): GisOpenCounts {
  const parts = [
    ...towerIds.map((id) => index.towers.get(id)),
    ...spanIds.map((id) => index.spans.get(id)),
  ];
  let watch = 0;
  let emergency = 0;
  for (const part of parts) {
    watch += part?.watch ?? 0;
    emergency += part?.emergency ?? 0;
  }
  return { watch, emergency };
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
  counts: OpenCountIndex,
): GisRegionNode {
  const count = node.towerIds.length;
  const spanIds = [...node.spanIds];
  return {
    id: node.region.id,
    level: 'ward',
    name: node.region.name,
    code: node.region.code ?? '',
    label: abbreviations.get(node.region.id) || '—',
    parentId: node.parentId,
    towerIds: node.towerIds,
    lineIds: [...node.lineIds],
    spanIds,
    center: [node.lngSum / count, node.latSum / count],
    severity: scopeSeverity(node.towerIds, spanIds, towerLevels, spanLevels),
    openCounts: sumCounts(node.towerIds, spanIds, counts),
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
  counts: OpenCountIndex,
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
      openCounts: sumCounts(towerIds, spanIds, counts),
    };
  });
}

export const buildGisHierarchy = (input: GisHierarchyInput): GisHierarchy => {
  const counts = indexOpenCounts(input);
  const towerLevels = assetLevels(counts.towers);
  const spanLevels = assetLevels(counts.spans);
  const regionsById = new Map(input.regions.map((region) => [region.id, region]));
  const spansByTower = spansByAnchorTower(input.spans);
  const wards = new Map<string, NodeAccumulator>();
  const towerPlacement = new Map<string, GisTowerPlacement>();

  for (const tower of input.towers) {
    if (!tower.regionId) continue;
    const ward = regionsById.get(tower.regionId) ?? {
      id: tower.regionId,
      name: '—',
      code: '',
      parentId: null,
    };
    towerPlacement.set(tower.id, { wardId: ward.id });
    addTower(accumulator(wards, ward), tower, spansByTower.get(tower.id) ?? []);
  }
  for (const line of input.lines) {
    const ward = wards.get(line.regionId);
    if (ward) ward.lineIds.add(line.id);
  }

  const abbreviations = assignRegionAbbreviations(
    [...wards.values()]
      .filter((node) => node.region.name !== '—')
      .map((node) => ({
        id: node.region.id,
        name: node.region.name,
        groupKey: '',
      })),
  );
  const toNode = (node: NodeAccumulator) =>
    toRegionNode(node, towerLevels, spanLevels, abbreviations, counts);
  return {
    wards: [...wards.values()].map(toNode).sort(byName),
    lines: buildLineNodes(input, towerPlacement, towerLevels, spanLevels, counts),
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
    const level = anomalyLevel(input, anomaly);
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

export const wardOptions = (hierarchy: GisHierarchy): readonly GisOption[] =>
  hierarchy.wards.map((node) => ({ id: node.id, name: node.name }));

export { searchGisAssets, type GisSearchKind, type GisSearchResult } from './gis-search';
