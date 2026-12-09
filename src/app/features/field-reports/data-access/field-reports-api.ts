import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { TowerSummary } from '../../../models/assets.models';
import {
  CreateFieldReportRequest,
  DefectCategoryItem,
  FieldReportFilters,
  FieldReportItem,
  FieldReportPage,
} from '../../../models/field-reports.models';
import { SpanSummary, TransmissionLineSummary } from '../../../models/lines.models';

@Injectable({ providedIn: 'root' })
export class FieldReportsApi {
  getDefectCategories(): Observable<readonly DefectCategoryItem[]> {
    return throwError(() => new Error('FieldReportsApi.getDefectCategories not implemented'));
  }

  list(_filters: FieldReportFilters): Observable<FieldReportPage> {
    return throwError(() => new Error('FieldReportsApi.list not implemented'));
  }

  create(_request: CreateFieldReportRequest): Observable<FieldReportItem> {
    return throwError(() => new Error('FieldReportsApi.create not implemented'));
  }

  listLines(_regionId?: string): Observable<readonly TransmissionLineSummary[]> {
    return throwError(() => new Error('FieldReportsApi.listLines not implemented'));
  }

  listTowers(_lineId: string): Observable<readonly TowerSummary[]> {
    return throwError(() => new Error('FieldReportsApi.listTowers not implemented'));
  }

  listSpans(_lineId: string): Observable<readonly SpanSummary[]> {
    return throwError(() => new Error('FieldReportsApi.listSpans not implemented'));
  }
}
