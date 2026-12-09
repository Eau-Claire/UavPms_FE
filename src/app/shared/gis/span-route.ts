import { LocalGisLinePath } from './local-gis';

export interface RouteSpan {
  readonly fromTowerId?: string | null;
  readonly toTowerId?: string | null;
  readonly geometry?: { readonly type: string; readonly coordinates: LocalGisLinePath } | null;
}

export function spanPath(
  _span: RouteSpan,
  _positions: ReadonlyMap<string, readonly [number, number]>,
): LocalGisLinePath {
  return [];
}
