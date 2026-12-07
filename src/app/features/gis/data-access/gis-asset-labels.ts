import type { RegionLookup } from '../../../models/assets.models';
import { wardShortName } from '../../../shared/gis/gis-style';
import type { GisSpan, GisTower } from './gis-api';
import type { GisHierarchy } from './gis-hierarchy';

const MISSING = '—';

export function towerPlaceName(
  towerId: string | undefined,
  lookup: { hierarchy: GisHierarchy; regions: ReadonlyMap<string, RegionLookup> },
): string {
  if (!towerId) return MISSING;
  const regionId = lookup.hierarchy.towerPlacement.get(towerId)?.wardId;
  const name = regionId ? lookup.regions.get(regionId)?.name : undefined;
  return name ? wardShortName(name) : MISSING;
}

export function spanTowerCodes(span: GisSpan, towers: ReadonlyMap<string, GisTower>): string {
  const from = span.fromTowerId ? towers.get(span.fromTowerId)?.towerCode : undefined;
  const to = span.toTowerId ? towers.get(span.toTowerId)?.towerCode : undefined;
  if (from && to) return `${from}–${to}`;
  return span.spanCode || MISSING;
}
