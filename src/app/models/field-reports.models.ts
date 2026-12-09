import { PaginationMeta } from './assets.models';

/** Tài sản gắn với báo lỗi hiện trường (BE-REQ-203). */
export type FieldReportAssetType = 'Tower' | 'Span';

/** Mức độ báo lỗi hiện trường (`POST /api/v1/field-reports`). */
export type FieldReportSeverity = 'Normal' | 'Emergency';

/** Danh mục lỗi từ `GET /api/v1/defect-categories`. */
export interface DefectCategoryItem {
  readonly id: string | null;
  readonly code: string;
  readonly name: string;
  readonly isEmergencyClass: boolean;
  readonly isManualOnly: boolean;
  readonly description?: string | null;
}

/** Tệp ảnh/video đính kèm trong báo lỗi hiện trường hoặc thẩm định (`AnomalyMedia`). */
export interface FieldReportMediaItem {
  readonly id: string | null;
  readonly url: string;
  readonly mediaType: 'image' | 'video' | string | null;
  readonly thumbnailUrl?: string | null;
}

/** Một bản ghi trong danh sách `GET /api/v1/field-reports`. */
export interface FieldReportItem {
  readonly id: string;
  readonly reportCode: string | null;
  readonly targetAssetType: FieldReportAssetType | null;
  readonly towerId: string | null;
  readonly towerCode: string | null;
  readonly spanId: string | null;
  readonly spanCode: string | null;
  readonly transmissionLineId: string | null;
  readonly transmissionLineCode: string | null;
  readonly regionId: string | null;
  readonly regionName: string | null;
  readonly categoryCode: string | null;
  readonly categoryName: string | null;
  readonly severity: FieldReportSeverity | string | null;
  readonly description: string | null;
  readonly validationStatus: string;
  readonly reporterId: string | null;
  readonly reporterName: string | null;
  readonly sourceTicketId: string | null;
  readonly mediaUrls: readonly FieldReportMediaItem[];
  readonly createdAt: string | null;
}

export interface FieldReportFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: string;
  readonly severity?: string;
  readonly targetAssetType?: FieldReportAssetType | '';
  readonly regionId?: string;
  readonly search?: string;
}

export interface FieldReportPage {
  readonly items: readonly FieldReportItem[];
  readonly pagination: PaginationMeta;
}

export interface CreateFieldReportRequest {
  readonly targetAssetType: FieldReportAssetType;
  readonly towerId?: string | null;
  readonly spanId?: string | null;
  readonly categoryCode: string;
  readonly severity: FieldReportSeverity;
  readonly description: string;
  readonly sourceTicketId?: string | null;
  readonly files: readonly File[];
}
