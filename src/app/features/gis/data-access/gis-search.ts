import { normalizeSearchText, wardShortName } from '../../../shared/gis/gis-style';
import type { GisLine, GisTower } from './gis-api';
import type { GisHierarchy, GisHierarchyInput, GisRegionNode } from './gis-hierarchy';
import { spanTowerCodes, towerPlaceName } from './gis-hotspots';

/**
 * FE-REQ-207-gis-anchor FR-021 — tìm kiếm trên dữ liệu bản đồ đã tải: nhãn ghép để không nhầm
 * ("VT04 · LN-110-HCM-171 · P. Thạnh Mỹ Tây"), nhiều từ = AND trên chuỗi không dấu.
 * Thứ tự: vùng → tuyến → cột → khoảng cột (rộng → hẹp).
 */

const SEARCH_RESULT_LIMIT = 8;
const TOKEN_SEPARATOR = /\s+/;

export type GisSearchKind = 'region' | 'line' | 'tower' | 'span';

export interface GisSearchResult {
  readonly kind: GisSearchKind;
  readonly id: string;
  readonly label: string;
}

interface Candidate extends GisSearchResult {
  /** Chuỗi so khớp đã chuẩn hóa (nhãn + mã gốc). */
  readonly haystack: string;
}

function candidate(
  kind: GisSearchKind,
  id: string,
  label: string,
  extra: readonly string[] = [],
): Candidate {
  return { kind, id, label, haystack: normalizeSearchText([label, ...extra].join(' ')) };
}

function regionCandidates(regions: readonly GisRegionNode[]): Candidate[] {
  return regions.map((node) =>
    candidate('region', node.id, wardShortName(node.name), [node.name, node.code]),
  );
}

function lineLabel(line: GisLine): string {
  return line.name ? `${line.lineCode} · ${line.name}` : line.lineCode;
}

function towerLabel(tower: GisTower, lineCode: string | undefined, place: string): string {
  const parts = [tower.towerCode, lineCode, place].filter((part): part is string => Boolean(part));
  return parts.join(' · ');
}

function allCandidates(input: GisHierarchyInput, hierarchy: GisHierarchy): Candidate[] {
  const lines = new Map(input.lines.map((line) => [line.id, line]));
  const towers = new Map(input.towers.map((tower) => [tower.id, tower]));
  const regions = new Map(input.regions.map((region) => [region.id, region]));
  const placeLookup = { hierarchy, regions };
  const lineCode = (lineId: string | undefined) =>
    lineId ? lines.get(lineId)?.lineCode : undefined;
  return [
    ...regionCandidates(hierarchy.provinces),
    ...regionCandidates(hierarchy.wards),
    ...input.lines.map((line) => candidate('line', line.id, lineLabel(line))),
    ...input.towers.map((tower) =>
      candidate(
        'tower',
        tower.id,
        towerLabel(
          tower,
          lineCode(tower.transmissionLineId),
          towerPlaceName(tower.id, placeLookup),
        ),
      ),
    ),
    ...input.spans.map((span) => {
      const code = lineCode(span.transmissionLineId);
      const codes = spanTowerCodes(span, towers);
      return candidate('span', span.id, code ? `${codes} · ${code}` : codes, [span.spanCode]);
    }),
  ];
}

export function searchGisAssets(
  query: string,
  input: GisHierarchyInput,
  hierarchy: GisHierarchy,
  limit: number = SEARCH_RESULT_LIMIT,
): readonly GisSearchResult[] {
  const tokens = normalizeSearchText(query.trim())
    .split(TOKEN_SEPARATOR)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return [];
  return allCandidates(input, hierarchy)
    .filter((item) => tokens.every((token) => item.haystack.includes(token)))
    .slice(0, limit)
    .map(({ kind, id, label }) => ({ kind, id, label }));
}
