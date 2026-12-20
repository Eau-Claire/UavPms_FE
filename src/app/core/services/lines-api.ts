import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, of, reduce, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { unwrapApiData } from '../../models/api.models';
import { TowerSummary } from '../../models/assets.models';
import {
  ReorderLineTowersResult,
  SpanFilters,
  SpanGeometry,
  SpanPage,
  SpanSummary,
  TransmissionLineCreateRequest,
  TransmissionLineDetail,
  TransmissionLineFilters,
  TransmissionLinePage,
  TransmissionLineSummary,
  TransmissionLineUpdateRequest,
} from '../../models/lines.models';
import {
  asRecord,
  readArray,
  readNumber,
  readOptionalBoolean,
  readOptionalNumber,
  readOptionalString,
  readPaginationMeta,
  readString,
} from '../../shared/utils';

/** BE giới hạn `1 <= pageSize <= 100` (BE-REQ-201 HC-04). */
const MAX_PAGE_SIZE = 100;
/** Lưới V3 chỉ chấp nhận tuyến 110kV (`INVALID_VOLTAGE_LEVEL` nếu khác). */
export const LINE_VOLTAGE_KV = 110;

/**
 * Tuyến dây 110kV & khoảng cột (OperationsService `TransmissionLineController`, `SpanController`).
 * Đặt ở `core/services` vì màn Cột điện, Dự án và MF01 đều cần tra cứu tuyến (features không cross-import).
 */
@Injectable({ providedIn: 'root' })
export class LinesApi {
  private readonly http = inject(HttpClient);
  private readonly linesUrl = `${environment.apiBaseUrl}/lines`;
  private readonly spansUrl = `${environment.apiBaseUrl}/spans`;

  list(filters: TransmissionLineFilters): Observable<TransmissionLinePage> {
    let params = new HttpParams().set('page', filters.page).set('pageSize', filters.pageSize);
    if (filters.regionId) params = params.set('regionId', filters.regionId);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.includeInactive) params = params.set('includeInactive', 'true');
    if (typeof filters.isActive === 'boolean')
      params = params.set('isActive', String(filters.isActive));
    return this.http.get<unknown>(this.linesUrl, { params }).pipe(
      map((response) => {
        const data = asRecord(unwrapApiData(response));
        const items = readArray(data?.['items']).map(normalizeLine);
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

  /** Mọi tuyến trong phạm vi người dùng (đi qua đủ các trang) cho ô chọn tuyến. Lỗi được trả nguyên cho caller. */
  listAll(regionId?: string): Observable<readonly TransmissionLineSummary[]> {
    const fetchPage = (page: number) => this.list({ page, pageSize: MAX_PAGE_SIZE, regionId });
    return fetchPage(1).pipe(
      expand((result) =>
        result.pagination.page < result.pagination.totalPages
          ? fetchPage(result.pagination.page + 1)
          : EMPTY,
      ),
      reduce((all, result) => [...all, ...result.items], [] as TransmissionLineSummary[]),
    );
  }

  get(id: string, includeInactive = false): Observable<TransmissionLineDetail> {
    let params = new HttpParams();
    if (includeInactive) params = params.set('includeInactive', 'true');
    return this.http
      .get<unknown>(`${this.linesUrl}/${id}`, { params })
      .pipe(map((response) => normalizeLineDetail(unwrapApiData(response))));
  }

  create(request: TransmissionLineCreateRequest): Observable<TransmissionLineSummary> {
    return this.http
      .post<unknown>(this.linesUrl, buildLineBody(request))
      .pipe(map((response) => normalizeLine(unwrapApiData(response))));
  }

  update(id: string, request: TransmissionLineUpdateRequest): Observable<TransmissionLineSummary> {
    const body = { ...buildLineBody(request), isActive: request.isActive };
    return this.http
      .put<unknown>(`${this.linesUrl}/${id}`, body)
      .pipe(map((response) => normalizeLine(unwrapApiData(response))));
  }

  /** `PUT /lines/{id}/towers/reorder`: phải gửi đủ mọi cột active của tuyến, không trùng (`INVALID_TOWER_REORDER_LIST`). */
  reorder(id: string, orderedTowerIds: readonly string[]): Observable<ReorderLineTowersResult> {
    return this.http
      .put<unknown>(`${this.linesUrl}/${id}/towers/reorder`, { orderedTowerIds })
      .pipe(map((response) => normalizeReorderResult(unwrapApiData(response), id)));
  }

  listAllSpans(transmissionLineId: string, includeInactive = false): Observable<readonly SpanSummary[]> {
    const fetch = (page: number) => this.listSpans({ page, pageSize: 100, transmissionLineId, includeInactive });
    return fetch(1).pipe(
      expand(({ pagination }) => pagination.page < pagination.totalPages ? fetch(pagination.page + 1) : EMPTY),
      reduce((rows, response) => [...rows, ...response.items], [] as SpanSummary[]),
    );
  }

  /** V3 plans one line; use an actual snapshot span to discover its line without guessing from coordinates. */
  getMissionSpanContext(spanId: string): Observable<readonly SpanSummary[]> {
    return this.getSpan(spanId).pipe(switchMap((span) => {
      if (!span.transmissionLineId) return of([span]);
      return this.listAllSpans(span.transmissionLineId, true);
    }));
  }

  /** Tra tuyến của cột mục tiêu qua `GET /towers/{towerId}` rồi đọc khoảng cột hoạt động của tuyến. */
  getSpansForTowerLine(towerId: string): Observable<readonly SpanSummary[]> {
    const cleanId = towerId.trim();
    if (!cleanId) return of([]);
    return this.http
      .get<unknown>(`${environment.apiBaseUrl}/towers/${encodeURIComponent(cleanId)}`)
      .pipe(
        switchMap((response) => {
          const tower = asRecord(unwrapApiData(response));
          const lineId = readOptionalString(tower, 'transmissionLineId');
          if (!lineId) return of([]);
          return this.listAllSpans(lineId, false);
        }),
      );
  }

  getSpan(id: string): Observable<SpanSummary> {
    return this.http.get<unknown>(this.spansUrl + '/' + encodeURIComponent(id)).pipe(
      map((response) => normalizeSpan(unwrapApiData(response))),
    );
  }

  /**
   * Chỉ khoảng cột đã ngừng hoạt động: BE /spans không có tham số isActive nên đọc hết các trang
   * (kèm đã ngừng), giữ lại isActive=false rồi phân trang ở FE để tổng số vẫn đúng.
   */
  listInactiveSpans(filters: SpanFilters): Observable<SpanPage> {
    const fetch = (page: number) => this.listSpans({ ...filters, page, pageSize: 100, includeInactive: true });
    return fetch(1).pipe(
      expand(({ pagination }) => (pagination.page < pagination.totalPages ? fetch(pagination.page + 1) : EMPTY)),
      reduce((rows, response) => [...rows, ...response.items.filter((span) => span.isActive === false)], [] as SpanSummary[]),
      map((rows) => {
        const totalPages = Math.max(1, Math.ceil(rows.length / filters.pageSize));
        const page = Math.min(Math.max(1, filters.page), totalPages);
        const start = (page - 1) * filters.pageSize;
        return {
          items: rows.slice(start, start + filters.pageSize),
          pagination: { page, pageSize: filters.pageSize, totalItems: rows.length, totalPages },
        };
      }),
    );
  }

  listSpans(filters: SpanFilters): Observable<SpanPage> {
    let params = new HttpParams().set('page', filters.page).set('pageSize', filters.pageSize);
    if (filters.transmissionLineId)
      params = params.set('transmissionLineId', filters.transmissionLineId);
    if (filters.regionId) params = params.set('regionId', filters.regionId);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.includeInactive) params = params.set('includeInactive', 'true');
    return this.http.get<unknown>(this.spansUrl, { params }).pipe(
      map((response) => {
        const data = asRecord(unwrapApiData(response));
        const items = readArray(data?.['items']).map(normalizeSpan);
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
}

const buildLineBody = (request: TransmissionLineCreateRequest): TransmissionLineCreateRequest => ({
  regionId: request.regionId,
  lineCode: request.lineCode.trim(),
  name: request.name.trim(),
  voltageKv: request.voltageKv,
  description: request.description?.trim() || undefined,
});

export const normalizeLine = (value: unknown): TransmissionLineSummary => {
  const source = asRecord(value);
  return {
    id: readString(source, 'id'),
    regionId: readString(source, 'regionId'),
    regionName: readOptionalString(source, 'regionName'),
    lineCode: readString(source, 'lineCode'),
    name: readString(source, 'name'),
    voltageKv: readOptionalNumber(source, 'voltageKv'),
    description: readOptionalString(source, 'description'),
    isActive: readOptionalBoolean(source, 'isActive'),
    towerCount: readOptionalNumber(source, 'towerCount'),
    activeSpanCount: readOptionalNumber(source, 'activeSpanCount'),
    createdAt: readOptionalString(source, 'createdAt'),
    updatedAt: readOptionalString(source, 'updatedAt'),
  };
};

/** Tháp trong `GET /lines/{id}` dùng `TowerDto` — chỉ lấy các trường hiển thị danh sách theo tuyến. */
const normalizeLineTower = (value: unknown): TowerSummary => {
  const source = asRecord(value);
  const isActive = readOptionalBoolean(source, 'isActive');
  return {
    id: readString(source, 'id'),
    regionId: readString(source, 'regionId'),
    towerCode: readString(source, 'towerCode'),
    towerType: readOptionalString(source, 'towerType') ?? undefined,
    transmissionLineId: readOptionalString(source, 'transmissionLineId'),
    transmissionLineCode: readOptionalString(source, 'transmissionLineCode'),
    sequenceOrder: readOptionalNumber(source, 'sequenceOrder'),
    address: readOptionalString(source, 'address') ?? undefined,
    latitude: readNumber(source, 'latitude'),
    longitude: readNumber(source, 'longitude'),
    ...(isActive !== null ? { isActive } : {}),
  };
};

const normalizeLineDetail = (value: unknown): TransmissionLineDetail => {
  const source = asRecord(value);
  return {
    line: normalizeLine(value),
    towers: readArray(source?.['towers']).map(normalizeLineTower),
    spans: readArray(source?.['spans']).map(normalizeSpan),
  };
};

/** GeoJSON LineString `{ type, coordinates: [[lng, lat], ...] }`; cặp tọa độ lỗi bị loại, không tự bù. */
export const normalizeSpanGeometry = (value: unknown): SpanGeometry | null => {
  const source = asRecord(value);
  if (!source) return null;
  const coordinates = readArray(source['coordinates']).flatMap((pair) => {
    const lng = Array.isArray(pair) ? Number(pair[0]) : Number.NaN;
    const lat = Array.isArray(pair) ? Number(pair[1]) : Number.NaN;
    return Number.isFinite(lng) && Number.isFinite(lat) ? [[lng, lat] as const] : [];
  });
  return { type: readString(source, 'type'), coordinates };
};

export const normalizeSpan = (value: unknown): SpanSummary => {
  const source = asRecord(value);
  return {
    id: readString(source, 'id'),
    transmissionLineId: readString(source, 'transmissionLineId'),
    transmissionLineCode: readOptionalString(source, 'transmissionLineCode'),
    regionId: readOptionalString(source, 'regionId'),
    fromTowerId: readString(source, 'fromTowerId'),
    fromTowerCode: readOptionalString(source, 'fromTowerCode'),
    toTowerId: readString(source, 'toTowerId'),
    toTowerCode: readOptionalString(source, 'toTowerCode'),
    spanCode: readString(source, 'spanCode'),
    sequenceOrder: readOptionalNumber(source, 'sequenceOrder'),
    geometry: normalizeSpanGeometry(source?.['geometry']),
    lengthMeters: readOptionalNumber(source, 'lengthMeters'),
    isActive: readOptionalBoolean(source, 'isActive'),
    createdAt: readOptionalString(source, 'createdAt'),
  };
};

const normalizeReorderResult = (value: unknown, lineId: string): ReorderLineTowersResult => {
  const source = asRecord(value);
  return {
    lineId: readOptionalString(source, 'lineId') ?? lineId,
    updatedTowerCount: readOptionalNumber(source, 'updatedTowerCount'),
    deactivatedSpanCount: readOptionalNumber(source, 'deactivatedSpanCount'),
    createdSpanCount: readOptionalNumber(source, 'createdSpanCount'),
    unchangedSpanCount: readOptionalNumber(source, 'unchangedSpanCount'),
  };
};
