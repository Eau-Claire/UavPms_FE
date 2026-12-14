import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { TowerHistoryFilters } from '../../../models/assets.models';
import { SpanHistory } from '../../../models/lines.models';

/** Truy cập `GET /api/v1/spans/{id}/history` (OperationsService `SpanController`). */
@Injectable({ providedIn: 'root' })
export class SpansHistoryApi {
  history(id: string, filters: TowerHistoryFilters): Observable<SpanHistory> {
    return throwError(() => new Error(`Not implemented: ${id} (page ${filters.page})`));
  }
}
