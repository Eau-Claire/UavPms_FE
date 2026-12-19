export const MISSION_AUDIT_TYPE = 'missionaudit';
export const CLOSED_TICKET_TYPE = 'closedticket';

export const REPORT_TYPE_LABELS: Readonly<Record<string, string>> = {
  [MISSION_AUDIT_TYPE]: 'Biên bản kiểm tra nhiệm vụ bay',
  [CLOSED_TICKET_TYPE]: 'Biên bản nghiệm thu phiếu bảo trì',
  defect: 'Báo cáo tổng hợp khiếm khuyết',
  periodic: 'Báo cáo kiểm tra định kỳ',
  corridor: 'Báo cáo giám sát hành lang',
  thermal: 'Báo cáo kiểm tra nhiệt hồng ngoại',
};

export const REPORT_STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: 'Bản nháp',
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
};

export interface RegionOption {
  readonly id: string;
  readonly name: string;
}

export interface ReportCreator {
  readonly id: string;
  readonly fullName: string;
}

export interface ReportItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly type: string;
  readonly typeName: string;
  readonly status: string | null;
  readonly statusName: string | null;
  readonly createdAt: string | null;
  readonly region: RegionOption | null;
  readonly creator: ReportCreator | null;
  readonly defectCount: number | null;
  readonly hasSnapshot: boolean | null;
  readonly sourceId: string | null;
  readonly version: number | null;
  readonly pdfReady: boolean | null;
}

export interface ReportDetail extends ReportItem {
  readonly description: string | null;
  readonly updatedAt: string | null;
  readonly dateFrom: string | null;
  readonly dateTo: string | null;
}

export interface ReportFilterParams {
  readonly search?: string;
  readonly type?: string;
  readonly status?: string;
  readonly regionId?: string;
  readonly sourceId?: string;
  readonly page?: number;
  readonly pageSize?: number;
  readonly sortBy?: 'createdAt';
  readonly sortOrder?: 'desc';
}

export interface ReportListResult {
  readonly items: readonly ReportItem[];
  readonly pagination: {
    readonly page: number;
    readonly pageSize: number;
    readonly totalItems: number;
    readonly totalPages: number;
  };
}

export interface ReportFile {
  readonly blob: Blob;
  readonly fileName: string | null;
}
