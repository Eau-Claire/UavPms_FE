import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, reduce } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { TowerSummary } from '../../../models/assets.models';
import {
  CreateFieldReportRequest,
  DefectCategoryItem,
  FieldReportAssetType,
  FieldReportFilters,
  FieldReportItem,
  FieldReportMediaItem,
  FieldReportPage,
} from '../../../models/field-reports.models';
import { SpanSummary, TransmissionLineSummary } from '../../../models/lines.models';
import { LinesApi } from '../../../core/services/lines-api';
import {
  asRecord,
  readArray,
  readBoolean,
  readFirstString,
  readNumber,
  readOptionalNumber,
  readOptionalString,
  readPaginationMeta,
  readString,
} from '../../../shared/utils';

const MAX_LOOKUP_PAGE_SIZE = 100;
const VIDEO_EXT_RE = /\.(mp4|mov|avi|webm|mkv)(\?|$)/i;

/**
 * API Báo lỗi hiện trường & danh mục lỗi (`BE-REQ-203`).
 * Mọi lỗi HTTP (401/403/404/5xx) được truyền nguyên về caller; không nuốt lỗi, không bịa default.
 */
@Injectable({ providedIn: 'root' })
export class FieldReportsApi {
  private readonly http = inject(HttpClient);
  private readonly linesApi = inject(LinesApi);
  private readonly baseUrl = environment.apiBaseUrl;

  getDefectCategories(): Observable<readonly DefectCategoryItem[]> {
    return this.http.get<unknown>(`${this.baseUrl}/defect-categories`).pipe(
      map((response) => {
        const data = unwrapApiData<unknown>(response);
        const rows = Array.isArray(data) ? data : readArray(asRecord(data)?.['items']);
        return rows.map(normalizeDefectCategory).filter((item) => Boolean(item.code || item.name));
      }),
    );
  }

  list(filters: FieldReportFilters): Observable<FieldReportPage> {
    let params = new HttpParams().set('page', filters.page).set('pageSize', filters.pageSize);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.severity) params = params.set('severity', filters.severity);
    if (filters.targetAssetType) params = params.set('targetAssetType', filters.targetAssetType);
    if (filters.regionId) params = params.set('regionId', filters.regionId);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());

    return this.http.get<unknown>(`${this.baseUrl}/field-reports`, { params }).pipe(
      map((response) => {
        const data = asRecord(unwrapApiData(response));
        const items = readArray(data?.['items'] ?? (Array.isArray(response) ? response : null)).map(
          normalizeFieldReport,
        );
        return {
          items,
          pagination: readPaginationMeta(data?.['pagination'], filters.page, filters.pageSize, items.length),
        };
      }),
    );
  }

  create(request: CreateFieldReportRequest): Observable<FieldReportItem> {
    const form = new FormData();
    form.append('targetAssetType', request.targetAssetType);
    if (request.targetAssetType === 'Tower' && request.towerId) {
      form.append('towerId', request.towerId);
    }
    if (request.targetAssetType === 'Span' && request.spanId) {
      form.append('spanId', request.spanId);
    }
    form.append('categoryCode', request.categoryCode);
    form.append('severity', request.severity);
    form.append('description', request.description.trim());
    if (request.sourceTicketId?.trim()) {
      form.append('sourceTicketId', request.sourceTicketId.trim());
    }
    for (const file of request.files) {
      form.append('files', file, file.name);
    }

    return this.http
      .post<unknown>(`${this.baseUrl}/field-reports`, form)
      .pipe(map((response) => normalizeFieldReport(unwrapApiData(response))));
  }

  listLines(regionId?: string): Observable<readonly TransmissionLineSummary[]> {
    return this.linesApi.listAll(regionId);
  }

  listTowers(transmissionLineId: string): Observable<readonly TowerSummary[]> {
    const fetchPage = (page: number) => {
      const params = new HttpParams()
        .set('page', page)
        .set('pageSize', MAX_LOOKUP_PAGE_SIZE)
        .set('transmissionLineId', transmissionLineId)
        .set('isActive', 'true');
      return this.http.get<unknown>(`${this.baseUrl}/towers`, { params }).pipe(
        map((response) => {
          const data = asRecord(unwrapApiData(response));
          const items = readArray(data?.['items']).map(normalizeTowerLookup).filter((item) => Boolean(item.id));
          return {
            items,
            pagination: readPaginationMeta(data?.['pagination'], page, MAX_LOOKUP_PAGE_SIZE, items.length),
          };
        }),
      );
    };

    return fetchPage(1).pipe(
      expand((result) =>
        result.pagination.page < result.pagination.totalPages
          ? fetchPage(result.pagination.page + 1)
          : EMPTY,
      ),
      reduce((all, result) => [...all, ...result.items], [] as TowerSummary[]),
    );
  }

  listSpans(transmissionLineId: string): Observable<readonly SpanSummary[]> {
    return this.linesApi.listAllSpans(transmissionLineId, false);
  }
}

const normalizeDefectCategory = (value: unknown): DefectCategoryItem => {
  const source = asRecord(value);
  const code = readFirstString(source, ['code', 'categoryCode']);
  const name = readFirstString(source, ['name', 'categoryName'], code);
  return {
    id: readOptionalString(source, 'id'),
    code,
    name,
    isEmergencyClass:
      readBoolean(source, 'isEmergencyClass') || readBoolean(source, 'isEmergency'),
    isManualOnly: readBoolean(source, 'isManualOnly'),
    description: readOptionalString(source, 'description'),
  };
};

const normalizeAssetType = (value: unknown): FieldReportAssetType | null => {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (raw === 'tower') return 'Tower';
  if (raw === 'span') return 'Span';
  return null;
};

const normalizeMediaUrl = (raw: string): string =>
  !raw || /^(https?:|blob:|data:|\/)/.test(raw) ? raw : `/${raw}`;

const normalizeMediaItem = (value: unknown): FieldReportMediaItem | null => {
  if (typeof value === 'string') {
    const url = normalizeMediaUrl(value.trim());
    if (!url) return null;
    return {
      id: null,
      url,
      mediaType: VIDEO_EXT_RE.test(url) ? 'video' : 'image',
      thumbnailUrl: null,
    };
  }
  const source = asRecord(value);
  const rawUrl = readFirstString(source, ['url', 'fileUrl', 'mediaUrl', 'imageUrl']);
  const url = normalizeMediaUrl(rawUrl);
  if (!url) return null;
  const rawType = readFirstString(source, ['mediaType', 'type']).toLowerCase();
  const mediaType =
    rawType === 'video' || rawType === 'image'
      ? rawType
      : VIDEO_EXT_RE.test(url)
        ? 'video'
        : 'image';
  const rawThumb = readFirstString(source, ['thumbnailUrl', 'frameImageUrl']);
  return {
    id: readOptionalString(source, 'id'),
    url,
    mediaType,
    thumbnailUrl: rawThumb ? normalizeMediaUrl(rawThumb) : null,
  };
};

const normalizeFieldReport = (value: unknown): FieldReportItem => {
  const source = asRecord(value);
  const towerId = readOptionalString(source, 'towerId');
  const rawTowerCode = readOptionalString(source, 'towerCode');
  const towerCode = rawTowerCode && rawTowerCode !== towerId ? rawTowerCode : null;
  const spanId = readOptionalString(source, 'spanId');
  const rawSpanCode = readOptionalString(source, 'spanCode');
  const spanCode = rawSpanCode && rawSpanCode !== spanId ? rawSpanCode : null;
  const mediaUrls = readArray(source?.['mediaUrls'] ?? source?.['media'])
    .map(normalizeMediaItem)
    .filter((item): item is FieldReportMediaItem => item !== null);
  const rawSeverity = source?.['severity'];
  const severity =
    typeof rawSeverity === 'string' && rawSeverity.trim()
      ? rawSeverity.trim()
      : typeof rawSeverity === 'number' && Number.isFinite(rawSeverity)
        ? String(rawSeverity)
        : null;

  return {
    id: readFirstString(source, ['id', 'anomalyId']),
    reportCode: readOptionalString(source, 'reportCode') ?? readOptionalString(source, 'code'),
    targetAssetType: normalizeAssetType(source?.['targetAssetType']),
    towerId,
    towerCode,
    spanId,
    spanCode,
    transmissionLineId: readOptionalString(source, 'transmissionLineId'),
    transmissionLineCode: readOptionalString(source, 'transmissionLineCode'),
    regionId: readOptionalString(source, 'regionId'),
    regionName: readOptionalString(source, 'regionName'),
    categoryCode: readOptionalString(source, 'categoryCode'),
    categoryName: readOptionalString(source, 'categoryName'),
    severity,
    description: readOptionalString(source, 'description'),
    validationStatus: readFirstString(source, ['validationStatus', 'status']),
    reporterId: readOptionalString(source, 'reporterId') ?? readOptionalString(source, 'createdBy'),
    reporterName:
      readOptionalString(source, 'reporterName') ?? readOptionalString(source, 'createdByName'),
    sourceTicketId: readOptionalString(source, 'sourceTicketId'),
    mediaUrls,
    createdAt: readOptionalString(source, 'createdAt'),
  };
};

const normalizeTowerLookup = (value: unknown): TowerSummary => {
  const source = asRecord(value);
  return {
    id: readString(source, 'id'),
    regionId: readString(source, 'regionId'),
    regionName: readOptionalString(source, 'regionName') ?? undefined,
    towerCode: readString(source, 'towerCode'),
    towerType: readOptionalString(source, 'towerType') ?? undefined,
    transmissionLineId: readOptionalString(source, 'transmissionLineId'),
    transmissionLineCode: readOptionalString(source, 'transmissionLineCode'),
    sequenceOrder: readOptionalNumber(source, 'sequenceOrder'),
    address: readOptionalString(source, 'address') ?? undefined,
    latitude: readNumber(source, 'latitude'),
    longitude: readNumber(source, 'longitude'),
  };
};
