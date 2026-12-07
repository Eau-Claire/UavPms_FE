import type { RegionLookup } from '../../../models/assets.models';
import {
  GisSeverityLevel,
  openSeverityLevel,
  severityRank,
  shortLineCode,
  wardShortName,
} from '../../../shared/gis/gis-style';
import { statusLabel } from '../../../shared/status/status';
import type { GisAnomalyFeature, GisLine, GisSpan, GisTower } from './gis-api';
import type { GisHierarchy, GisHierarchyInput } from './gis-hierarchy';

/**
 * FE-REQ-207-gis-anchor FR-015/016/018 — bảng "Điểm nóng": lỗi mở có anchor trong khung nhìn, lọc theo chip,
 * sắp Khẩn cấp → chưa thẩm định → mới nhất. Hàm thuần; không log tọa độ (HC-02).
 */

/** FR-016: cập nhật bảng sau khi người dùng dừng kéo/zoom. */
export const GIS_VIEWPORT_DEBOUNCE_MS = 200;
/** FR-018: `Chưa xử lý` tạm = lỗi mở chưa thẩm định, tới khi BE-REQ-210 trả trạng thái phiếu. */
const UNPROCESSED_STATUSES: ReadonlySet<string> = new Set(['pending', 'inreview']);
const MISSING = '—';

export type GisChip = 'all' | 'emergency' | 'watch' | 'unprocessed';

export interface GisBBox {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

export interface GisHotspot {
  readonly anomalyId: string;
  readonly assetKind: 'tower' | 'span';
  readonly assetId: string;
  readonly grade: GisSeverityLevel;
  /** "VT04 · HCM-171" hoặc "VT02–VT03 · HCM-171". */
  readonly title: string;
  readonly defect: string;
  /** "P. Bình Thạnh"; thiếu vùng → "—". */
  readonly place: string;
  readonly status: string;
  readonly statusLabel: string;
  readonly detectedAt: string | null;
  /** Anchor của lỗi; thiếu → tọa độ cột (khoảng cột: cột đầu). Không có → `null`. */
  readonly coordinate: readonly [number, number] | null;
}

interface Lookup {
  readonly towers: ReadonlyMap<string, GisTower>;
  readonly spans: ReadonlyMap<string, GisSpan>;
  readonly lines: ReadonlyMap<string, GisLine>;
  readonly regions: ReadonlyMap<string, RegionLookup>;
  readonly hierarchy: GisHierarchy;
}

export const isUnprocessedStatus = (status: string): boolean =>
  UNPROCESSED_STATUSES.has(status.trim().toLowerCase());

/** Chip áp cho 1 lỗi mở đã có mức. */
export function matchesChip(grade: GisSeverityLevel, status: string, chip: GisChip): boolean {
  if (chip === 'all') return true;
  if (chip === 'unprocessed') return isUnprocessedStatus(status);
  return grade === chip;
}

export function isInBBox(coordinate: readonly [number, number], bbox: GisBBox): boolean {
  const [lng, lat] = coordinate;
  return lng >= bbox.west && lng <= bbox.east && lat >= bbox.south && lat <= bbox.north;
}

function finite(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Tên vùng rút gọn của cột: phường nếu có, không thì tỉnh. */
export function towerPlaceName(
  towerId: string | undefined,
  lookup: Pick<Lookup, 'hierarchy' | 'regions'>,
): string {
  if (!towerId) return MISSING;
  const placement = lookup.hierarchy.towerPlacement.get(towerId);
  const regionId = placement?.wardId ?? placement?.provinceId;
  const name = regionId ? lookup.regions.get(regionId)?.name : undefined;
  return name ? wardShortName(name) : MISSING;
}

/** "VT02–VT03" từ mã 2 cột đầu/cuối; thiếu → mã khoảng cột. */
export function spanTowerCodes(span: GisSpan, towers: ReadonlyMap<string, GisTower>): string {
  const from = span.fromTowerId ? towers.get(span.fromTowerId)?.towerCode : undefined;
  const to = span.toTowerId ? towers.get(span.toTowerId)?.towerCode : undefined;
  if (from && to) return `${from}–${to}`;
  return span.spanCode || MISSING;
}

function withLine(
  title: string,
  lineId: string | undefined,
  lines: ReadonlyMap<string, GisLine>,
): string {
  const lineCode = lineId ? lines.get(lineId)?.lineCode : undefined;
  return lineCode ? `${title} · ${shortLineCode(lineCode)}` : title;
}

function towerCoordinate(tower: GisTower | undefined): readonly [number, number] | null {
  return tower ? [tower.longitude, tower.latitude] : null;
}

function anchorOf(
  anomaly: GisAnomalyFeature,
  fallback: GisTower | undefined,
): readonly [number, number] | null {
  if (finite(anomaly.anchorLongitude) && finite(anomaly.anchorLatitude)) {
    return [anomaly.anchorLongitude, anomaly.anchorLatitude];
  }
  return towerCoordinate(fallback);
}

function toHotspot(
  anomaly: GisAnomalyFeature,
  grade: GisSeverityLevel,
  lookup: Lookup,
): GisHotspot | null {
  const base = {
    anomalyId: anomaly.anomalyId || anomaly.id,
    grade,
    defect: anomaly.category || MISSING,
    status: anomaly.status,
    statusLabel: anomaly.status ? statusLabel(anomaly.status) : MISSING,
    detectedAt: anomaly.detectedAt ?? null,
  };
  if ((anomaly.targetAssetType ?? 'Tower') === 'Span') {
    const span = anomaly.spanId ? lookup.spans.get(anomaly.spanId) : undefined;
    if (!span) return null;
    const fromTower = span.fromTowerId ? lookup.towers.get(span.fromTowerId) : undefined;
    return {
      ...base,
      assetKind: 'span',
      assetId: span.id,
      title: withLine(spanTowerCodes(span, lookup.towers), span.transmissionLineId, lookup.lines),
      place: towerPlaceName(span.fromTowerId, lookup),
      coordinate: anchorOf(anomaly, fromTower),
    };
  }
  const tower = anomaly.towerId ? lookup.towers.get(anomaly.towerId) : undefined;
  if (!tower) return null;
  return {
    ...base,
    assetKind: 'tower',
    assetId: tower.id,
    title: withLine(tower.towerCode || MISSING, tower.transmissionLineId, lookup.lines),
    place: towerPlaceName(tower.id, lookup),
    coordinate: anchorOf(anomaly, tower),
  };
}

/** Khẩn cấp trước → chưa thẩm định trước → mới nhất (ISO 8601 so sánh theo chuỗi). */
function compareHotspots(a: GisHotspot, b: GisHotspot): number {
  const bySeverity = severityRank(b.grade) - severityRank(a.grade);
  if (bySeverity !== 0) return bySeverity;
  const byProcessing =
    Number(isUnprocessedStatus(b.status)) - Number(isUnprocessedStatus(a.status));
  if (byProcessing !== 0) return byProcessing;
  return (b.detectedAt ?? '').localeCompare(a.detectedAt ?? '');
}

/** FR-016: `bbox = null` (chưa có khung nhìn) → toàn bộ phạm vi đã tải. */
export function buildHotspots(
  input: GisHierarchyInput,
  hierarchy: GisHierarchy,
  bbox: GisBBox | null,
  chip: GisChip,
): GisHotspot[] {
  const lookup: Lookup = {
    towers: new Map(input.towers.map((tower) => [tower.id, tower])),
    spans: new Map(input.spans.map((span) => [span.id, span])),
    lines: new Map(input.lines.map((line) => [line.id, line])),
    regions: new Map(input.regions.map((region) => [region.id, region])),
    hierarchy,
  };
  const rows: GisHotspot[] = [];
  for (const anomaly of input.anomalies) {
    const grade = openSeverityLevel(anomaly.severity);
    if (!grade || !input.isOpen(anomaly)) continue;
    if (!matchesChip(grade, anomaly.status, chip)) continue;
    const row = toHotspot(anomaly, grade, lookup);
    if (!row) continue;
    if (bbox && !(row.coordinate && isInBBox(row.coordinate, bbox))) continue;
    rows.push(row);
  }
  return rows.sort(compareHotspots);
}

/** FR-015: đầu bảng "N khẩn cấp · M cần theo dõi". */
export function countHotspots(
  rows: readonly GisHotspot[],
): Readonly<Record<GisSeverityLevel, number>> {
  let watch = 0;
  let emergency = 0;
  for (const row of rows) {
    if (row.grade === 'emergency') emergency += 1;
    else watch += 1;
  }
  return { watch, emergency };
}
