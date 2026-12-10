import { HttpClient, HttpContext, HttpErrorResponse, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, from, map, mergeMap, Observable, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SKIP_BACKEND_FALLBACK_RETRY } from '../../../core/http/backend-fallback-interceptor';
import { unwrapApiData } from '../../../models/api.models';
import { isLevel1RegionType, REGION_TYPE_WARD } from '../../../models/assets.models';
import {
  RegionOption, REPORT_STATUS_LABELS, REPORT_TYPE_LABELS,
  ReportDetail, ReportFile, ReportFilterParams, ReportItem, ReportListResult,
} from '../../../models/reports.models';
import {
  asRecord, readArray, readOptionalBoolean, readOptionalNumber, readOptionalString, readString,
} from '../../../shared/utils';

const PDF_TYPE = 'application/pdf';
const PDF_SIGNATURE = '%PDF-';
const DEFAULT_PAGE_SIZE = 10;

@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/reports`;

  listReports(filters: ReportFilterParams = {}): Observable<ReportListResult> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('pageSize', filters.pageSize ?? DEFAULT_PAGE_SIZE);
    for (const key of ['sourceId', 'regionId', 'type', 'status', 'search', 'sortBy', 'sortOrder'] as const) {
      const value = filters[key]?.trim();
      if (value && value !== 'all') params = params.set(key, value);
    }
    return this.http.get<unknown>(this.baseUrl, { params }).pipe(
      map((response) => {
        const data = reportData(response);
        const rows = data?.['items'];
        if (!Array.isArray(rows)) throw new Error('Danh sách báo cáo từ máy chủ không hợp lệ.');
        return { items: rows.map(normalizeReportItem), pagination: normalizePagination(data?.['pagination']) };
      }),
    );
  }

  getReport(id: string): Observable<ReportDetail> {
    return this.http.get<unknown>(this.reportUrl(id)).pipe(map(normalizeDetail));
  }

  createMissionReport({ missionId }: { readonly missionId: string }): Observable<ReportDetail> {
    return this.http.post<unknown>(this.baseUrl, { type: 'MissionAudit', missionId }, {
      context: new HttpContext().set(SKIP_BACKEND_FALLBACK_RETRY, true),
    }).pipe(map(normalizeDetail));
  }

  generateReportFile(id: string): Observable<ReportFile> {
    return this.pdfRequest('POST', this.reportUrl(id) + '/generate', 'pdf');
  }

  downloadReportFile(id: string, format: 'pdf'): Observable<ReportFile> {
    return this.pdfRequest('GET', this.reportUrl(id) + '/download', format);
  }

  private pdfRequest(method: 'POST' | 'GET', url: string, format: 'pdf'): Observable<ReportFile> {
    return this.http.request(method, url, {
      params: new HttpParams().set('format', format), responseType: 'blob', observe: 'response',
    }).pipe(
      mergeMap((response) => from(parsePdf(response))),
      catchError((error: unknown) => from(decodePdfError(error)).pipe(
        mergeMap((decoded) => throwError(() => decoded)),
      )),
    );
  }

  private reportUrl(id: string): string {
    return `${this.baseUrl}/${encodeURIComponent(id)}`;
  }

  /** Fetch only operational regions; the backend applies its own scope. */
  getRegions(): Observable<readonly RegionOption[]> {
    const params = new HttpParams().set('page', 1).set('pageSize', 100).set('type', REGION_TYPE_WARD);
    return this.http.get<unknown>(`${environment.apiBaseUrl}/regions`, { params }).pipe(
      map((response) => {
        const items = reportData(response)?.['items'];
        if (!Array.isArray(items)) throw new Error('Danh sách khu vực từ máy chủ không hợp lệ.');
        return readArray(items)
          .filter((item) => !isLevel1RegionType(readString(asRecord(item), 'type')))
          .map((item) => {
            const row = asRecord(item);
            return { id: readString(row, 'id'), name: readString(row, 'name') || readString(row, 'regionName') };
          })
          .filter((region) => region.id && region.name);
      }),
    );
  }
}

function reportData(response: unknown): Record<string, unknown> | null {
  if (asRecord(response)?.['success'] === false) throw new Error('Máy chủ từ chối yêu cầu báo cáo.');
  return asRecord(unwrapApiData(response));
}

function normalizePagination(value: unknown): ReportListResult['pagination'] {
  const p = asRecord(value);
  const page = readOptionalNumber(p, 'page');
  const pageSize = readOptionalNumber(p, 'pageSize');
  const totalPages = readOptionalNumber(p, 'totalPages');
  const totalItems = readOptionalNumber(p, 'totalItems');
  if (page === null || pageSize === null || totalPages === null || totalItems === null ||
      ![page, pageSize, totalPages, totalItems].every(Number.isSafeInteger) ||
      page < 1 || pageSize < 1 || totalPages < 0 || totalItems < 0) {
    throw new Error('Thông tin phân trang báo cáo không hợp lệ.');
  }
  return { page, pageSize, totalPages, totalItems };
}

function normalizeReportItem(value: unknown): ReportItem {
  const r = asRecord(value);
  const id = readString(r, 'id');
  if (!id) throw new Error('Máy chủ chưa trả mã định danh báo cáo.');
  const type = readString(r, 'type').toLowerCase();
  const status = readOptionalString(r, 'status')?.toLowerCase() ?? null;
  const region = asRecord(r?.['region']);
  const creator = asRecord(r?.['creator']);
  const regionId = readOptionalString(region, 'id');
  const creatorId = readOptionalString(creator, 'id');
  return {
    id, type, status,
    typeName: REPORT_TYPE_LABELS[type] || type || '—',
    statusName: status ? REPORT_STATUS_LABELS[status] ?? null : null,
    code: readString(r, 'code'),
    title: readString(r, 'title'),
    createdAt: readOptionalString(r, 'createdAt'),
    region: regionId ? { id: regionId, name: readString(region, 'name') } : null,
    creator: creatorId ? { id: creatorId, fullName: readString(creator, 'fullName') } : null,
    defectCount: readOptionalNumber(r, 'defectCount'),
    hasSnapshot: readOptionalBoolean(r, 'hasSnapshot'),
    pdfReady: readOptionalBoolean(r, 'pdfReady'),
    sourceId: readOptionalString(r, 'sourceId'),
    version: readOptionalNumber(r, 'version'),
  };
}

function normalizeDetail(value: unknown): ReportDetail {
  const row = reportData(value);
  return {
    ...normalizeReportItem(row),
    description: readOptionalString(row, 'description'),
    updatedAt: readOptionalString(row, 'updatedAt'),
    dateFrom: readOptionalString(row, 'dateFrom'),
    dateTo: readOptionalString(row, 'dateTo'),
  };
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

async function parsePdf(response: HttpResponse<Blob>): Promise<ReportFile> {
  const blob = response.body;
  const contentType = response.headers.get('Content-Type') || blob?.type;
  if (!blob?.size || (contentType && contentType.split(';')[0].trim().toLowerCase() !== PDF_TYPE)) {
    throw new Error('Máy chủ không trả tệp PDF hợp lệ.');
  }
  if ((await readBlobText(blob.slice(0, PDF_SIGNATURE.length))) !== PDF_SIGNATURE) {
    throw new Error('Nội dung tệp PDF không hợp lệ.');
  }
  return { blob, fileName: fileNameFromDisposition(response.headers.get('Content-Disposition')) };
}

async function decodePdfError(error: unknown): Promise<unknown> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) return error;
  try {
    const body: unknown = JSON.parse(await readBlobText(error.error));
    if (!asRecord(body)) return error;
    return new HttpErrorResponse({
      error: body, headers: error.headers, status: error.status,
      statusText: error.statusText, url: error.url ?? undefined,
    });
  } catch {
    // A proxy may return HTML or an empty body; preserve the original HTTP status.
    return error;
  }
}

/** Reads `filename*=UTF-8''...` or `filename="..."` from a Content-Disposition header. */
export function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const encoded = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // fall through to the plain filename
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}
