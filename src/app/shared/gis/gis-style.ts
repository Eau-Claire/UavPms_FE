import type { FeatureCollection, Point } from 'geojson';
import type {
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  LayerSpecification,
} from 'maplibre-gl';

// FE-REQ-206 stub (bước TEST) — sẽ cài đặt ở bước CODE.
export type GisSeverityLevel = 'low' | 'medium' | 'high';
export interface TowerDefectSummary {
  level: GisSeverityLevel | null;
  emergency: boolean;
  openCount: number;
}
export interface GisIconImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export const GIS_LINE_PALETTE: readonly string[] = [];
export const GIS_LINE_NONE_COLOR = '';
export const GIS_SEVERITY_COLORS: Readonly<Record<GisSeverityLevel, string>> = {
  low: '',
  medium: '',
  high: '',
};
export const GIS_DEFECT_ICON_SIZE_PX = 0;

export function lineColorFor(_id: string | null | undefined): string {
  return '';
}
export function towerCircleRadiusExpression(): ExpressionSpecification {
  return ['zoom'];
}
export function spanLineWidthExpression(): ExpressionSpecification {
  return ['zoom'];
}
export function severityLevel(_severity: number): GisSeverityLevel {
  return 'low';
}
export function summarizeTowerDefects(
  _open: readonly number[],
  _alert: boolean,
): TowerDefectSummary {
  return { level: null, emergency: false, openCount: -1 };
}
export function buildTowerClusterSource(
  data: FeatureCollection<Point>,
): GeoJSONSourceSpecification {
  return { type: 'geojson', data };
}
export function buildTowerLayers(
  _sourceId: string,
  _options: { withText: boolean },
): LayerSpecification[] {
  return [];
}
export function buildDefectLayers(_sourceId: string): LayerSpecification[] {
  return [];
}
export function defectIconImageId(_level: GisSeverityLevel): string {
  return '';
}
export function buildDefectIconImage(_color: string): GisIconImage {
  return { width: 0, height: 0, data: new Uint8Array(0) };
}
