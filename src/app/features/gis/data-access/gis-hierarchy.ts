import type { RegionLookup } from '../../../models/assets.models';
import type { GisSeverityLevel } from '../../../shared/gis/gis-style';
import type { GisAnomalyFeature, GisLine, GisSpan, GisTower } from './gis-api';

// FE-REQ-207 stub (bước TEST): sẽ triển khai ở bước CODE.
export const HISTORY_PAGE_SIZE = 0;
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
  readonly label: string;
  readonly abbreviated: boolean;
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
export interface GisHierarchy {
  readonly provinces: readonly GisRegionNode[];
  readonly wards: readonly GisRegionNode[];
  readonly lines: readonly GisLineNode[];
  readonly towerLevels: ReadonlyMap<string, GisSeverityLevel>;
  readonly spanLevels: ReadonlyMap<string, GisSeverityLevel>;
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

const notImplemented = (): never => {
  throw new Error('FE-REQ-207: chưa triển khai');
};
export const isOpenAnomalyStatus = (_status: string): boolean => notImplemented();
export const computeTowerLevels = (
  _towers: readonly GisTower[],
  _anomalies: readonly GisAnomalyFeature[],
  _isOpen: (anomaly: GisAnomalyFeature) => boolean,
): ReadonlyMap<string, GisSeverityLevel> => notImplemented();
export const computeSpanLevels = (_spans: readonly GisSpan[]): ReadonlyMap<string, GisSeverityLevel> => notImplemented();
export const buildGisHierarchy = (_input: GisHierarchyInput): GisHierarchy => notImplemented();
export const summarizeScope = (_scope: GisAssetScope, _input: GisHierarchyInput, _hierarchy: GisHierarchy): GisScopeSummary =>
  notImplemented();
export const pageItems = <T>(_items: readonly T[], _page: number, _size?: number): GisPage<T> => notImplemented();
export const provinceOptions = (_hierarchy: GisHierarchy): readonly GisOption[] => notImplemented();
export const wardOptions = (_hierarchy: GisHierarchy, _provinceId: string): readonly GisOption[] => notImplemented();
export const searchGisAssets = (_query: string, _input: GisHierarchyInput, _limit?: number): readonly GisSearchResult[] =>
  notImplemented();
