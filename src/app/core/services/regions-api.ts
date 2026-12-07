import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, reduce, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { unwrapApiData } from '../../models/api.models';
import { RegionLookup, RegionType, RegionUpsertRequest } from '../../models/assets.models';
import {
  asRecord,
  readArray,
  readFirstString,
  readNumber,
  readOptionalString,
  readString,
} from '../../shared/utils';

const MAX_PAGE_SIZE = 100;

export interface RegionListOptions {
  readonly includeInactive?: boolean;
  readonly refresh?: boolean;
  readonly type?: RegionType;
}

/** Truy cập CRUD và tra cứu `GET/POST/PUT/PATCH /api/v1/regions` (OperationsService). */
@Injectable({ providedIn: 'root' })
export class RegionsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/regions`;
  private cache$: Observable<readonly RegionLookup[]> | null = null;

  /** Lấy tất cả khu vực đang hoạt động (cache theo phiên; truyền `refresh = true` để tải lại). */
  getAll(refresh = false): Observable<readonly RegionLookup[]> {
    if (!this.cache$ || refresh) {
      const request$ = this.fetchAllPages(false).pipe(
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.cache$ = request$;
      // Xóa cache nếu request lỗi để lần gọi sau thử lại.
      request$.subscribe({
        error: () => {
          if (this.cache$ === request$) this.cache$ = null;
        },
      });
    }
    return this.cache$;
  }

  /** Lấy danh sách khu vực phục vụ màn quản trị (gồm cả bản ghi Ngừng hoạt động khi `includeInactive = true`). */
  listAll(options: RegionListOptions = {}): Observable<readonly RegionLookup[]> {
    if (options.includeInactive) {
      return this.fetchAllPages(true);
    }
    return this.getAll(Boolean(options.refresh));
  }

  create(request: RegionUpsertRequest): Observable<RegionLookup> {
    const body = buildRegionBody(request);
    return this.http.post<unknown>(this.url, body).pipe(
      map((response) => normalizeRegion(unwrapApiData(response))),
      tap(() => this.invalidateCache()),
    );
  }

  update(id: string, request: RegionUpsertRequest): Observable<RegionLookup> {
    const body = buildRegionBody(request);
    return this.http.put<unknown>(`${this.url}/${id}`, body).pipe(
      map((response) => normalizeRegion(unwrapApiData(response))),
      tap(() => this.invalidateCache()),
    );
  }

  setStatus(id: string, isActive: boolean): Observable<RegionLookup> {
    return this.http.patch<unknown>(`${this.url}/${id}/status`, { isActive }).pipe(
      map((response) => {
        const parsed = normalizeRegion(unwrapApiData(response));
        return parsed.id ? { ...parsed, isActive } : { id, name: '', isActive };
      }),
      tap(() => this.invalidateCache()),
    );
  }

  invalidateCache(): void {
    this.cache$ = null;
  }

  private fetchAllPages(includeInactive: boolean): Observable<readonly RegionLookup[]> {
    const page = (number: number) => {
      let params = new HttpParams().set('page', number).set('pageSize', MAX_PAGE_SIZE);
      if (includeInactive) {
        params = params.set('includeInactive', 'true');
      }
      return this.http.get<unknown>(this.url, { params }).pipe(
        map((response) => {
          const unwrapped = unwrapApiData(response);
          const data = asRecord(unwrapped);
          const pagination = asRecord(data?.['pagination']);
          const items = Array.isArray(unwrapped) ? unwrapped : readArray(data?.['items']);
          return {
            page: number,
            totalPages: readNumber(pagination, 'totalPages', 1) || 1,
            items: items.map(normalizeRegion).filter((region) => region.id),
          };
        }),
      );
    };

    return page(1).pipe(
      expand((result) => (result.page < result.totalPages ? page(result.page + 1) : EMPTY)),
      reduce((all, result) => [...all, ...result.items], [] as RegionLookup[]),
    );
  }
}

const buildRegionBody = (request: RegionUpsertRequest): Record<string, unknown> => {
  const code = request.code.trim();
  const name = request.name.trim();
  const description = request.description?.trim() || undefined;
  return {
    code,
    regionCode: code,
    name,
    regionName: name,
    ...(description ? { description } : {}),
  };
};

export const normalizeRegion = (value: unknown): RegionLookup => {
  const source = asRecord(value);
  const code = readFirstString(source, ['code', 'regionCode']);
  const description = readOptionalString(source, 'description') ?? undefined;
  const hasActiveFlag =
    source && ('isActive' in source || 'isDeleted' in source || 'status' in source);
  let isActive: boolean | undefined;
  if (hasActiveFlag) {
    const rawStatus = readOptionalString(source, 'status')?.toLowerCase();
    if (source['isActive'] === false || source['isDeleted'] === true || rawStatus === 'inactive') {
      isActive = false;
    } else if (
      source['isActive'] === true ||
      source['isDeleted'] === false ||
      rawStatus === 'active'
    ) {
      isActive = true;
    }
  }

  return {
    id: readString(source, 'id'),
    name: readFirstString(source, ['regionName', 'name']),
    code: code || undefined,
    ...(description ? { description } : {}),
    ...(isActive !== undefined ? { isActive } : {}),
    createdAt: readOptionalString(source, 'createdAt') ?? undefined,
    updatedAt: readOptionalString(source, 'updatedAt') ?? undefined,
    // BE-REQ-207 (D-20): dựng cây Tỉnh/Thành → Phường/Xã; thiếu thì không bịa cấp cha.
    parentId: readOptionalString(source, 'parentId'),
    type: readString(source, 'type'),
  };
};
