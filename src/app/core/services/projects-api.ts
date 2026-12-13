import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, reduce } from 'rxjs';
import { environment } from '../../../environments/environment';
import { unwrapApiData } from '../../models/api.models';
import {
  InspectionProjectDetail,
  InspectionProjectStatus,
  InspectionProjectSummary,
  ProjectCreateRequest,
  ProjectFilters,
  ProjectLineSummary,
  ProjectMissionSummary,
  ProjectPage,
  ProjectTower,
  ProjectUpsertRequest,
} from '../../models/projects.models';
import {
  asRecord,
  readArray,
  readOptionalBoolean,
  readOptionalNumber,
  readOptionalString,
  readPaginationMeta,
  readString,
} from '../../shared/utils';

/** BE giới hạn `1 <= pageSize <= 100` (BE-REQ-202 HC-04). */
const MAX_PAGE_SIZE = 100;
export const PROJECT_STATUS_ACTIVE: InspectionProjectStatus = 'Active';

/**
 * Dự án kiểm tra `/api/v1/projects*` (OperationsService `InspectionProjectController`).
 * Chỉ SystemAdmin/Manager; 3 role thực thi nhận 403. Đặt ở `core/services` vì MF01 (pre-mission) cần picker dự án.
 */
@Injectable({ providedIn: 'root' })
export class ProjectsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/projects`;

  list(filters: ProjectFilters): Observable<ProjectPage> {
    let params = new HttpParams().set('page', filters.page).set('pageSize', filters.pageSize);
    if (filters.regionId) params = params.set('regionId', filters.regionId);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get<unknown>(this.url, { params }).pipe(
      map((response) => {
        const data = asRecord(unwrapApiData(response));
        const items = readArray(data?.['items']).map(normalizeProject);
        return {
          items,
          pagination: readPaginationMeta(
            data?.['pagination'],
            filters.page,
            filters.pageSize,
            items.length,
          ),
        };
      }),
    );
  }

  /** Mọi dự án `Active` trong phạm vi (đi qua đủ trang) cho picker MF01. Lỗi được trả nguyên cho caller. */
  listActive(regionId?: string): Observable<readonly InspectionProjectSummary[]> {
    const fetchPage = (page: number) =>
      this.list({ page, pageSize: MAX_PAGE_SIZE, regionId, status: PROJECT_STATUS_ACTIVE });
    return fetchPage(1).pipe(
      expand((result) =>
        result.pagination.page < result.pagination.totalPages
          ? fetchPage(result.pagination.page + 1)
          : EMPTY,
      ),
      reduce((all, result) => [...all, ...result.items], [] as InspectionProjectSummary[]),
      // Lọc lại phía FE phòng khi BE bỏ qua tham số `status` (không bao giờ hiện dự án chưa kích hoạt trong picker).
      map((items) => items.filter((project) => project.status === PROJECT_STATUS_ACTIVE)),
    );
  }

  get(id: string): Observable<InspectionProjectDetail> {
    return this.http
      .get<unknown>(`${this.url}/${id}`)
      .pipe(map((response) => normalizeProjectDetail(unwrapApiData(response))));
  }

  create(request: ProjectCreateRequest): Observable<InspectionProjectSummary> {
    const body = {
      ...buildProjectBody(request),
      ...(request.transmissionLineIds?.length
        ? { transmissionLineIds: [...request.transmissionLineIds] }
        : {}),
    };
    return this.http
      .post<unknown>(this.url, body)
      .pipe(map((response) => normalizeProject(unwrapApiData(response))));
  }

  update(id: string, request: ProjectUpsertRequest): Observable<InspectionProjectSummary> {
    const body = {
      ...buildProjectBody(request),
      ...(request.transmissionLineIds !== undefined
        ? {
            transmissionLineIds: request.transmissionLineIds
              ? [...request.transmissionLineIds]
              : null,
          }
        : {}),
    };
    return this.http
      .put<unknown>(`${this.url}/${id}`, body)
      .pipe(map((response) => normalizeProject(unwrapApiData(response))));
  }

  activate(id: string): Observable<InspectionProjectSummary> {
    return this.http
      .post<unknown>(`${this.url}/${id}/activate`, {})
      .pipe(map((response) => normalizeProject(unwrapApiData(response))));
  }

  /** Đóng dự án; chưa đủ 100% thì BE bắt buộc `earlyCloseReason` 10..500 ký tự. */
  complete(id: string, earlyCloseReason?: string): Observable<InspectionProjectSummary> {
    const reason = earlyCloseReason?.trim();
    return this.http
      .post<unknown>(`${this.url}/${id}/complete`, reason ? { earlyCloseReason: reason } : {})
      .pipe(map((response) => normalizeProject(unwrapApiData(response))));
  }

  cancel(id: string, reason?: string): Observable<InspectionProjectSummary> {
    const trimmed = reason?.trim();
    return this.http
      .post<unknown>(`${this.url}/${id}/cancel`, trimmed ? { reason: trimmed } : {})
      .pipe(map((response) => normalizeProject(unwrapApiData(response))));
  }
}

const buildProjectBody = (
  request: ProjectUpsertRequest,
): Omit<ProjectUpsertRequest, 'transmissionLineIds'> => ({
  projectCode: request.projectCode.trim(),
  name: request.name.trim(),
  description: request.description?.trim() || undefined,
  regionId: request.regionId,
  startDate: request.startDate,
  endDate: request.endDate,
});

const normalizeProjectLine = (value: unknown): ProjectLineSummary => {
  const source = asRecord(value);
  return {
    id: readString(source, 'id'),
    lineCode: readString(source, 'lineCode'),
    name: readString(source, 'name'),
  };
};

export const normalizeProject = (value: unknown): InspectionProjectSummary => {
  const source = asRecord(value);
  const transmissionLines = readArray(source?.['transmissionLines'])
    .map(normalizeProjectLine)
    .filter((line) => Boolean(line.id));
  return {
    id: readString(source, 'id'),
    projectCode: readString(source, 'projectCode'),
    name: readString(source, 'name'),
    description: readOptionalString(source, 'description'),
    regionId: readString(source, 'regionId'),
    regionName: readOptionalString(source, 'regionName'),
    transmissionLines,
    managerId: readOptionalString(source, 'managerId'),
    managerName: readOptionalString(source, 'managerName'),
    status: readString(source, 'status'),
    startDate: readOptionalString(source, 'startDate'),
    endDate: readOptionalString(source, 'endDate'),
    earlyCloseReason: readOptionalString(source, 'earlyCloseReason'),
    closedAt: readOptionalString(source, 'closedAt'),
    towerCount: null,
    completedMissionCount: null,
    eligibleMissionCount: null,
    draftMissionCount: null,
    cancelledMissionCount: null,
    missionProgressPercent: null,
    canComplete: false,
    requiresScopeReductionReason: false,
    totalScopeTowerCount:
      readOptionalNumber(source, 'towerCount') ?? readOptionalNumber(source, 'totalScopeTowerCount'),
    inspectedTowerCount: readOptionalNumber(source, 'inspectedTowerCount'),
    progressPercent: readOptionalNumber(source, 'progressPercent'),
    activeMissionCount: readOptionalNumber(source, 'activeMissionCount'),
    createdAt: readOptionalString(source, 'createdAt'),
    updatedAt: readOptionalString(source, 'updatedAt'),
  };
};

const normalizeProjectTower = (value: unknown): ProjectTower => {
  const source = asRecord(value);
  return {
    towerId: readString(source, 'towerId'),
    towerCode: readString(source, 'towerCode'),
    transmissionLineId: readOptionalString(source, 'transmissionLineId'),
    transmissionLineCode: readOptionalString(source, 'transmissionLineCode'),
    sequenceOrder: readOptionalNumber(source, 'sequenceOrder'),
    towerType: readOptionalString(source, 'towerType'),
    isInspected: readOptionalBoolean(source, 'isInspected'),
    lastConfirmedAt: readOptionalString(source, 'lastConfirmedAt'),
  };
};

const normalizeProjectMission = (value: unknown): ProjectMissionSummary => {
  const source = asRecord(value);
  return {
    id: readString(source, 'id'),
    missionCode: readString(source, 'missionCode'),
    title: readString(source, 'title'),
    status: readString(source, 'status'),
    plannedStart: readOptionalString(source, 'plannedStart'),
    plannedEnd: readOptionalString(source, 'plannedEnd'),
    createdAt: readOptionalString(source, 'createdAt'),
  };
};

const normalizeProjectDetail = (value: unknown): InspectionProjectDetail => {
  const source = asRecord(value);
  return {
    project: normalizeProject(value),
    towers: readArray(source?.['towers']).map(normalizeProjectTower),
    missions: readArray(source?.['missions']).map(normalizeProjectMission),
  };
};
