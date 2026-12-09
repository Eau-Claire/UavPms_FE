import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, reduce, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { unwrapApiData } from '../../models/api.models';
import {
  isLevel1RegionType,
  REGION_TYPE_CITY,
  REGION_TYPE_PROVINCE,
  REGION_TYPE_WARD,
  RegionLookup,
  RegionType,
  RegionUpsertRequest,
} from '../../models/assets.models';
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
  readonly includeLevel1?: boolean;
  readonly refresh?: boolean;
  readonly type?: RegionType;
}

/** Truy cập CRUD và tra cứu `GET/POST/PUT/PATCH /api/v1/regions` (OperationsService). */
@Injectable({ providedIn: 'root' })
export class RegionsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/regions`;
  private cache$: Observable<readonly RegionLookup[]> | null = null;

  /** Lấy tất cả Phường đang hoạt động (cache theo phiên; truyền `refresh = true` để tải lại). */
  getAll(refresh = false): Observable<readonly RegionLookup[]> {
    if (!this.cache$ || refresh) {
      const request$ = this.fetchAllPages({ includeInactive: false, type: REGION_TYPE_WARD }).pipe(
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

  /** Lấy danh sách khu vực phục vụ màn quản trị hoặc tra cứu theo `type` / `includeInactive`. */
  listAll(options: RegionListOptions = {}): Observable<readonly RegionLookup[]> {
    const requestedType = options.type;
    if (
      !options.includeInactive &&
      !options.includeLevel1 &&
      (!requestedType || requestedType === REGION_TYPE_WARD)
    ) {
      return this.getAll(Boolean(options.refresh));
    }
    return this.fetchAllPages({
      includeInactive: Boolean(options.includeInactive),
      includeLevel1: Boolean(options.includeLevel1),
      type: requestedType,
    });
  }

  get(id: string): Observable<RegionLookup> {
    return this.http.get<unknown>(`${this.url}/${encodeURIComponent(id)}`).pipe(
      map((response) => {
        const region = normalizeRegion(unwrapApiData(response));
        if (!region.id) throw new Error('Invalid region detail');
        return region;
      }),
    );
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

  private fetchAllPages(options: {
    readonly includeInactive: boolean;
    readonly includeLevel1?: boolean;
    readonly type?: RegionType;
  }): Observable<readonly RegionLookup[]> {
    const excludeLevel1 =
      !options.includeLevel1 &&
      options.type !== REGION_TYPE_CITY &&
      options.type !== REGION_TYPE_PROVINCE;
    const page = (number: number) => {
      let params = new HttpParams().set('page', number).set('pageSize', MAX_PAGE_SIZE);
      if (options.includeInactive) {
        params = params.set('includeInactive', 'true');
      }
      if (options.type) {
        params = params.set('type', options.type);
      }
      return this.http.get<unknown>(this.url, { params }).pipe(
        map((response) => {
          const unwrapped = unwrapApiData(response);
          const data = asRecord(unwrapped);
          const pagination = asRecord(data?.['pagination']);
          const items = Array.isArray(unwrapped) ? unwrapped : readArray(data?.['items']);
          const normalized = items
            .map(normalizeRegion)
            .filter((region) => region.id && (!excludeLevel1 || !isLevel1RegionType(region.type)));
          return {
            page: number,
            totalPages: readNumber(pagination, 'totalPages', 1) || 1,
            items: normalized,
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

const buildRegionBody = (request: RegionUpsertRequest): Record<string, unknown> => ({
  code: request.code.trim(),
  name: request.name.trim(),
  type: request.type ?? REGION_TYPE_WARD,
  parentId: request.parentId ?? null,
  description: request.description?.trim() || null,
});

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
