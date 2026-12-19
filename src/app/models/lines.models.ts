import {
  PaginationMeta,
  TowerAnomaly,
  TowerHistoryStats,
  TowerMaintenanceRecord,
  TowerSummary,
} from './assets.models';

/** GeoJSON LineString của khoảng cột (WGS84, `[lng, lat]`). */
export interface SpanGeometry {
  readonly type: string;
  readonly coordinates: readonly (readonly [number, number])[];
}

/** Mirrors BE `TransmissionLineDto` (BE-REQ-201 §4.3). */
export interface TransmissionLineSummary {
  readonly id: string;
  readonly regionId: string;
  readonly regionName: string | null;
  readonly lineCode: string;
  readonly name: string;
  readonly voltageKv: number | null;
  readonly description: string | null;
  readonly isActive: boolean | null;
  readonly towerCount: number | null;
  readonly activeSpanCount: number | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

/** Mirrors BE `SpanDto`. */
export interface SpanSummary {
  readonly id: string;
  readonly transmissionLineId: string;
  readonly transmissionLineCode: string | null;
  readonly regionId: string | null;
  readonly fromTowerId: string;
  readonly fromTowerCode: string | null;
  readonly toTowerId: string;
  readonly toTowerCode: string | null;
  readonly spanCode: string;
  readonly sequenceOrder: number | null;
  readonly geometry: SpanGeometry | null;
  readonly lengthMeters: number | null;
  readonly isActive: boolean | null;
  readonly createdAt: string | null;
}

/** Mirrors BE `TransmissionLineDetailDto`: `towers[]`/`spans[]` luôn `SequenceOrder ASC`. */
export interface TransmissionLineDetail {
  readonly line: TransmissionLineSummary;
  readonly towers: readonly TowerSummary[];
  readonly spans: readonly SpanSummary[];
}

export interface TransmissionLineFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly regionId?: string;
  readonly search?: string;
  readonly isActive?: boolean;
  readonly includeInactive?: boolean;
}

export interface TransmissionLinePage {
  readonly items: readonly TransmissionLineSummary[];
  readonly pagination: PaginationMeta;
}

export interface SpanFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly transmissionLineId?: string;
  readonly regionId?: string;
  readonly search?: string;
  readonly includeInactive?: boolean;
}

export interface SpanPage {
  readonly items: readonly SpanSummary[];
  readonly pagination: PaginationMeta;
}

/** Body of `POST /lines` (`CreateTransmissionLineRequest`). */
export interface TransmissionLineCreateRequest {
  readonly regionId: string;
  readonly lineCode: string;
  readonly name: string;
  readonly voltageKv: number;
  readonly description?: string | null;
}

/** Body of `PUT /lines/{id}` (`UpdateTransmissionLineRequest`). */
export interface TransmissionLineUpdateRequest extends TransmissionLineCreateRequest {
  readonly isActive: boolean;
}

/** Mirrors BE `SpanHistoryDto` (FE-REQ-246). */
export interface SpanHistory {
  readonly span: SpanSummary;
  readonly anomalies: readonly TowerAnomaly[];
  readonly maintenanceHistory: readonly TowerMaintenanceRecord[];
  readonly stats: TowerHistoryStats;
  readonly anomaliesPagination: PaginationMeta;
  readonly maintenancePagination: PaginationMeta;
}

/** Mirrors BE `ReorderLineTowersResponse`. */
export interface ReorderLineTowersResult {
  readonly lineId: string;
  readonly updatedTowerCount: number | null;
  readonly deactivatedSpanCount: number | null;
  readonly createdSpanCount: number | null;
  readonly unchangedSpanCount: number | null;
}
