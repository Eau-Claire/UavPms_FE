import { BaseAuditableEntity } from './api.models';

/**
 * Infrastructure models (V3, BE-REQ-201): Region → TransmissionLine → Tower & Span.
 * Line/Span DTOs live in `lines.models.ts`.
 */

/** Mirrors the backend TowerDto. */
export interface TowerSummary extends BaseAuditableEntity {
  readonly id: string;
  readonly regionId: string;
  readonly regionName?: string;
  readonly towerCode: string;
  readonly towerType?: string;
  /** `null` cho cột cũ chưa gán tuyến (DB nullable đợt V3, BE-REQ-201 Q1 = C). */
  readonly transmissionLineId?: string | null;
  readonly transmissionLineCode?: string | null;
  readonly sequenceOrder?: number | null;
  readonly address?: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly isActive?: boolean;
  readonly createdBy?: string | null;
  readonly updatedBy?: string | null;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
}

export interface TowerFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly regionId?: string;
  readonly transmissionLineId?: string;
  readonly search?: string;
  readonly isActive?: boolean | null;
  readonly includeInactive?: boolean;
  /** `sequenceOrder` + `asc` để xem cột theo thứ tự trên tuyến (mặc định BE: `CreatedAt DESC`). */
  readonly sortBy?: 'sequenceOrder';
  readonly sortOrder?: 'asc' | 'desc';
}

export interface PaginationMeta {
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface TowerPage {
  readonly items: readonly TowerSummary[];
  readonly pagination: PaginationMeta;
}

/** Body of POST /towers and PUT /towers/{id} (`CreateTowerRequest` / `UpdateTowerRequest`). */
export interface TowerUpsertRequest {
  readonly regionId: string;
  /** Bắt buộc ở API V3 (thiếu → `400 VALIDATION_ERROR`). */
  readonly transmissionLineId: string;
  readonly towerCode: string;
  readonly towerType?: string;
  readonly address?: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly sequenceOrder: number;
  readonly isActive: boolean;
}

export interface TowerImportResult {
  readonly importedCount: number;
  readonly skippedCount: number;
}

/** detected_anomalies.validation_status values according to DetectedAnomaly State Machine doc. */
export type AnomalyValidationStatus = 'Pending' | 'InReview' | 'Confirmed' | 'Rejected' | 'Resolved';

export interface TowerHistoryFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly validationStatus?: AnomalyValidationStatus | '';
  /** ISO date (yyyy-MM-dd) or date-time. */
  readonly from?: string;
  readonly to?: string;
}

export interface TowerAnomaly extends BaseAuditableEntity {
  readonly id: string;
  readonly mediaId: string;
  readonly missionId: string;
  readonly categoryCode?: string;
  readonly categoryName?: string;
  readonly validationStatus: string;
  readonly aiSource: string;
  readonly imageUrl?: string;
  readonly cropUrl?: string;
  readonly detectedAt: string;
  readonly validatedAt?: string;
  readonly validatedByName?: string;
  readonly createdBy?: string | null;
  readonly updatedBy?: string | null;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
}

export interface TowerMaintenanceProof {
  readonly id: string;
  readonly proofType: string;
  readonly fileUrl: string;
  readonly technicianNotes: string;
  readonly uploadedAt: string;
}

export interface TowerMaintenanceRecord {
  readonly id: string;
  readonly ticketCode: string;
  readonly anomalyId: string;
  readonly status: string;
  readonly priority: string;
  readonly description: string;
  readonly managerId: string;
  readonly technicianId?: string;
  readonly createdAt: string;
  readonly dueDate?: string;
  readonly startedAt?: string;
  readonly resolvedAt?: string;
  readonly proofs: readonly TowerMaintenanceProof[];
}

/** Live counts for the whole tower (not affected by the history filters). */
export interface TowerHistoryStats {
  readonly totalAnomalies: number;
  readonly pendingAnomalies: number;
  readonly confirmedAnomalies: number;
  readonly openAnomalies: number;
  readonly totalTickets: number;
  readonly openTickets: number;
  readonly inProgressTickets: number;
  readonly activeTickets: number;
  readonly lastInspectedAt?: string;
}

export interface TowerHistory {
  readonly tower: TowerSummary;
  readonly anomalies: readonly TowerAnomaly[];
  readonly maintenanceHistory: readonly TowerMaintenanceRecord[];
  readonly stats: TowerHistoryStats;
  readonly anomaliesPagination: PaginationMeta;
  readonly maintenancePagination: PaginationMeta;
}

export const REGION_TYPE_CITY = 'City';
export const REGION_TYPE_PROVINCE = 'Province';
export const REGION_TYPE_WARD = 'Ward';
export const REGION_TYPE_COMMUNE = 'Commune';

export type RegionType =
  | typeof REGION_TYPE_CITY
  | typeof REGION_TYPE_PROVINCE
  | typeof REGION_TYPE_WARD
  | typeof REGION_TYPE_COMMUNE;

/** Phân biệt vùng cấp 1 (City/Province) chỉ dùng để gom nhóm kỹ thuật, không dùng để vận hành. */
export function isLevel1RegionType(type: string | null | undefined): boolean {
  const normalized = (type ?? '').trim().toLowerCase();
  return (
    normalized === REGION_TYPE_CITY.toLowerCase() ||
    normalized === REGION_TYPE_PROVINCE.toLowerCase()
  );
}

export interface RegionLookup {
  readonly id: string;
  readonly name: string;
  readonly code?: string;
  readonly description?: string;
  readonly isActive?: boolean;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
  /** BE-REQ-207 (D-20): vùng cha; null = vùng cấp 1 (Tỉnh/Thành). */
  readonly parentId?: string | null;
  /** BE-REQ-207 (D-20): City / Province / Ward / Commune. */
  readonly type?: string;
}

export interface RegionUpsertRequest {
  readonly code: string;
  readonly name: string;
  readonly description?: string | null;
  readonly type?: RegionType;
  readonly parentId?: string | null;
}

export interface GeoJsonPolygon {
  readonly type: 'Polygon';
  readonly coordinates: readonly (readonly (readonly [number, number])[])[];
}

/** Body of POST /towers/spatial-query. */
export interface SpatialTowerQueryRequest {
  readonly geometry: GeoJsonPolygon;
  readonly filters?: { readonly regionId?: string };
}

/**
 * A tower candidate found by drawing a region on the GIS map.
 * Result row of POST /towers/spatial-query on the GIS page. `towerId` is the tower id.
 */
export interface SelectableAsset {
  readonly towerId: string;
  readonly code: string;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly status?: string;
}
