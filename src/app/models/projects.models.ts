import { PaginationMeta } from './assets.models';
import { SpanGeometry } from './lines.models';

/** Vòng đời dự án kiểm tra (BE-REQ-202 `InspectionProjectStatus`). */
export type InspectionProjectStatus = 'Draft' | 'Active' | 'Completed' | 'Cancelled';

/** Tuyến dây gắn với đợt kiểm tra (`ProjectLineDto`, D-40 / BE-REQ-230). */
export interface ProjectLineSummary {
  readonly id: string;
  readonly lineCode: string;
  readonly name: string;
}

/** Mirrors BE `InspectionProjectDto`. Trường thiếu giữ `null`, không tự điền. */
export interface InspectionProjectSummary {
  readonly id: string;
  readonly projectCode: string;
  readonly name: string;
  readonly description: string | null;
  readonly regionId: string;
  readonly regionName: string | null;
  readonly transmissionLines?: readonly ProjectLineSummary[];
  readonly managerId: string | null;
  readonly managerName: string | null;
  /** Chuỗi trạng thái thật từ BE (không đoán `Draft` khi thiếu). */
  readonly status: string;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly earlyCloseReason: string | null;
  readonly closedAt: string | null;
  readonly towerCount: number | null;
  readonly completedMissionCount: number | null;
  readonly eligibleMissionCount: number | null;
  readonly draftMissionCount: number | null;
  readonly cancelledMissionCount: number | null;
  readonly missionProgressPercent: number | null;
  readonly canComplete: boolean;
  readonly requiresScopeReductionReason: boolean;
  /** @deprecated Gỡ ở D-34; giữ tạm trong pha TEST, xóa hoàn toàn ở CODE. */
  readonly totalScopeTowerCount?: number | null;
  /** @deprecated Gỡ ở D-34; giữ tạm trong pha TEST, xóa hoàn toàn ở CODE. */
  readonly inspectedTowerCount?: number | null;
  /** @deprecated Gỡ ở D-34; giữ tạm trong pha TEST, xóa hoàn toàn ở CODE. */
  readonly progressPercent?: number | null;
  readonly activeMissionCount: number | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

/** Mirrors BE `ProjectTowerDto`. */
export interface ProjectTower {
  readonly towerId: string;
  readonly towerCode: string;
  readonly transmissionLineId: string | null;
  readonly transmissionLineCode: string | null;
  readonly sequenceOrder: number | null;
  readonly towerType: string | null;
  /** @deprecated Gỡ ở D-34; giữ tạm trong pha TEST, xóa hoàn toàn ở CODE. */
  readonly isInspected?: boolean | null;
  /** @deprecated Gỡ ở D-34; giữ tạm trong pha TEST, xóa hoàn toàn ở CODE. */
  readonly lastConfirmedAt?: string | null;
}

/** Mirrors BE `ProjectMissionSummaryDto`. */
export interface ProjectMissionSummary {
  readonly id: string;
  readonly missionCode: string;
  readonly title: string;
  readonly status: string;
  readonly plannedStart: string | null;
  readonly plannedEnd: string | null;
  readonly createdAt: string | null;
}

/** Mirrors BE `InspectionProjectDetailDto`. */
export interface InspectionProjectDetail {
  readonly project: InspectionProjectSummary;
  readonly towers: readonly ProjectTower[];
  readonly missions: readonly ProjectMissionSummary[];
}

export interface ProjectFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly regionId?: string;
  readonly status?: InspectionProjectStatus | '';
  readonly search?: string;
}

export interface ProjectPage {
  readonly items: readonly InspectionProjectSummary[];
  readonly pagination: PaginationMeta;
}

/** @deprecated Gỡ ở D-33/D-40; giữ type cho test khóa hiện hành. */
export interface ProjectMakeupTower {
  readonly towerId: string;
  readonly towerCode: string;
  readonly transmissionLineCode: string | null;
  readonly sequenceOrder: number | null;
  readonly towerType: string | null;
  readonly lastStatus: string;
  readonly lastSkippedReason: string | null;
  readonly lastSkippedMissionCode: string | null;
  readonly lastSkippedAt: string | null;
}

/** @deprecated Gỡ ở D-33/D-40; giữ type cho test khóa hiện hành. */
export interface ProjectMakeupPage {
  readonly items: readonly ProjectMakeupTower[];
  readonly pagination: PaginationMeta;
}

/** Body of `PUT /projects/{id}` (`UpdateInspectionProjectRequest`). Ngày là UTC ISO. */
export interface ProjectUpsertRequest {
  readonly projectCode: string;
  readonly name: string;
  readonly description?: string;
  readonly regionId: string;
  readonly transmissionLineIds?: readonly string[] | null;
  readonly startDate: string;
  readonly endDate: string;
}

/** Body of `POST /projects` (`CreateInspectionProjectRequest`). */
export interface ProjectCreateRequest extends ProjectUpsertRequest {
  readonly transmissionLineIds?: readonly string[];
}

/** Khoảng cột snapshot lúc Dispatch (`MissionSpanDto`, `GET /missions/{id}` → `spans[]`). */
export interface MissionSpan {
  readonly id: string;
  readonly spanId: string;
  readonly spanCode: string;
  readonly sequenceOrder: number | null;
  readonly geometry: SpanGeometry | null;
}

/** Thông tin dự án chỉ đọc trên DTO MF01 / Mission (BE-REQ-202 FR-009). */
export interface ProjectReference {
  readonly projectId?: string | null;
  readonly projectCode?: string | null;
  readonly projectName?: string | null;
}
