import type { Map as MapLibreMap } from 'maplibre-gl';
import { isValidCoordinate, LocalGisLinePath, setLocalGisLines } from './local-gis';

type Position = readonly [number, number];
type Positions = ReadonlyMap<string, Position>;

export interface RouteSpan {
  readonly fromTowerId?: string | null;
  readonly toTowerId?: string | null;
  readonly geometry?: { readonly type: string; readonly coordinates: LocalGisLinePath } | null;
}

export function spanPath(span: RouteSpan, positions: Positions): LocalGisLinePath {
  const geometry = span.geometry;
  if (geometry?.type === 'LineString' && geometry.coordinates.length >= 2 &&
      geometry.coordinates.every(([lng, lat]) => isValidCoordinate(lat, lng))) {
    return geometry.coordinates;
  }
  if (!span.fromTowerId || !span.toTowerId) return [];
  const from = positions.get(span.fromTowerId);
  const to = positions.get(span.toTowerId);
  if (!from || !to || !isValidCoordinate(from[1], from[0]) || !isValidCoordinate(to[1], to[0])) return [];
  return [from, to];
}

export function renderSpanRoute(
  map: MapLibreMap,
  background: readonly RouteSpan[],
  selected: readonly RouteSpan[],
  positions: Positions,
): void {
  setLocalGisLines(map, background.map((span) => spanPath(span, positions)), {
    sourceId: 'flight-span-context', color: '#94a3b8', width: 2,
  });
  setLocalGisLines(map, selected.map((span) => spanPath(span, positions)), {
    sourceId: 'flight-span-selection', color: '#164397', width: 4,
  });
}

export function selectedSpans<T extends RouteSpan>(spans: readonly T[], towerIds: readonly string[]): T[] {
  const ids = new Set(towerIds);
  return spans.filter((span) => ids.has(span.fromTowerId ?? '') && ids.has(span.toTowerId ?? ''));
}

export interface MissionRouteSpan extends RouteSpan {
  readonly spanId: string;
}

export interface SpanContext extends RouteSpan {
  readonly id: string;
  readonly isActive?: boolean | null;
}

export function renderMissionSpanRoute(
  map: MapLibreMap,
  snapshots: readonly MissionRouteSpan[],
  context: readonly SpanContext[],
  positions: Positions,
): void {
  const byId = new Map(context.map((span) => [span.id, span]));
  const selected = snapshots.map((snapshot) => {
    const source = byId.get(snapshot.spanId);
    if (!source) return snapshot;
    return { ...source, geometry: snapshot.geometry };
  });
  renderSpanRoute(map, context.filter((span) => span.isActive !== false), selected, positions);
}
