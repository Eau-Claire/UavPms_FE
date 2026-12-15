import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { normalizeSpan } from '../../../core/services/lines-api';
import { unwrapApiData } from '../../../models/api.models';
import { TowerHistoryFilters } from '../../../models/assets.models';
import { SpanHistory } from '../../../models/lines.models';
import { asRecord, readArray, readPaginationMeta } from '../../../shared/utils';
import {
  normalizeAssetAnomaly,
  normalizeAssetHistoryStats,
  normalizeAssetMaintenance,
  toHistoryIsoEnd,
  toHistoryIsoStart,
} from './towers-api';

/** Truy cập `GET /api/v1/spans/{id}/history` (OperationsService `SpanController`). */
@Injectable({ providedIn: 'root' })
export class SpansHistoryApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/spans`;

  history(id: string, filters: TowerHistoryFilters): Observable<SpanHistory> {
    let params = new HttpParams().set('page', filters.page).set('pageSize', filters.pageSize);
    if (filters.validationStatus) params = params.set('validationStatus', filters.validationStatus);
    if (filters.from) params = params.set('from', toHistoryIsoStart(filters.from));
    if (filters.to) params = params.set('to', toHistoryIsoEnd(filters.to));

    return this.http
      .get<unknown>(`${this.url}/${encodeURIComponent(id)}/history`, { params })
      .pipe(map((response) => normalizeSpanHistory(unwrapApiData(response), filters)));
  }
}

const normalizeSpanHistory = (value: unknown, filters: TowerHistoryFilters): SpanHistory => {
  const source = asRecord(value);
  const anomalies = readArray(source?.['anomalies']).map(normalizeAssetAnomaly);
  const maintenanceHistory = readArray(source?.['maintenanceHistory']).map(normalizeAssetMaintenance);
  return {
    span: normalizeSpan(source?.['span']),
    anomalies,
    maintenanceHistory,
    stats: normalizeAssetHistoryStats(source?.['stats']),
    anomaliesPagination: readPaginationMeta(
      source?.['anomaliesPagination'],
      filters.page,
      filters.pageSize,
      anomalies.length,
    ),
    maintenancePagination: readPaginationMeta(
      source?.['maintenancePagination'],
      filters.page,
      filters.pageSize,
      maintenanceHistory.length,
    ),
  };
};
