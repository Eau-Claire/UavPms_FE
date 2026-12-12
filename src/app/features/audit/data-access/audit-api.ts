import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { SKIP_BACKEND_FALLBACK_RETRY } from '../../../core/http/backend-fallback-interceptor';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { AuditFilters, AuditLogPage } from '../../../models/audit.models';
import { asRecord, readArray, readOptionalNumber, readOptionalString } from '../../../shared/utils';

import { normalizeAuditRecord } from '../../../shared/utils/audit-presentation';

const EMERGENCY_SLA_SETTING_KEY = 'Maintenance:EmergencySlaDays';

@Injectable({ providedIn: 'root' })
export class AuditApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/audit-logs`;

  getEmergencySlaSettingId(): Observable<string | null> {
    const context = new HttpContext().set(SKIP_BACKEND_FALLBACK_RETRY, true);
    const url = `${environment.apiBaseUrl}/system-settings/${encodeURIComponent(EMERGENCY_SLA_SETTING_KEY)}`;
    return this.http.get<unknown>(url, { context }).pipe(map((response) => {
      const setting = asRecord(unwrapApiData(response));
      if (readOptionalString(setting, 'key') !== EMERGENCY_SLA_SETTING_KEY) return null;
      return readOptionalString(setting, 'id');
    }));
  }

  list(filters: AuditFilters): Observable<AuditLogPage> {
    let params = new HttpParams()
      .set('page', filters.page)
      .set('pageSize', filters.pageSize);

    if (filters.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }
    if (filters.actionType) {
      params = params.set('actionType', filters.actionType);
    }
    if (filters.tableName) {
      params = params.set('tableName', filters.tableName);
    }

    return this.http
      .get<unknown>(this.url, { params })
      .pipe(map((response) => normalizeAuditLogPage(unwrapApiData(response), filters)));
  }
}

const readFirstOptionalNumber = (source: Record<string, unknown> | null, keys: readonly string[]): number | null => {
  for (const key of keys) {
    const value = readOptionalNumber(source, key);
    if (value !== null) return value;
  }
  return null;
};

const itemsValue = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  const source = asRecord(value);
  for (const key of ['items', 'records', 'results', 'data']) {
    if (Array.isArray(source?.[key])) return readArray(source[key]);
  }
  throw new Error('Danh sách nhật ký không đúng định dạng.');
};

const normalizeAuditLogPage = (value: unknown, filters: AuditFilters): AuditLogPage => {
  const source = asRecord(value);
  const pagination = asRecord(source?.['pagination']) ?? source;
  const items = itemsValue(value).map(normalizeAuditRecord);
  const totalItems = readFirstOptionalNumber(pagination, ['totalItems', 'totalCount', 'count']) ?? items.length;
  const page = readOptionalNumber(pagination, 'page') ?? filters.page;
  const pageSize = readOptionalNumber(pagination, 'pageSize') ?? filters.pageSize;
  const totalPages = readOptionalNumber(pagination, 'totalPages') ?? Math.ceil(totalItems / pageSize);
  return { items, pagination: { page, pageSize, totalItems, totalPages: Math.max(1, totalPages) } };
};
