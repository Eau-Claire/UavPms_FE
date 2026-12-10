import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { readOptionalString } from '../../../shared/utils';
import { dashboardCollection } from '../../../shared/utils/dashboard-collection.util';

const VALID_REVIEW_STATES = ['pending', 'clean', 'hasanomalies'];

export interface AnalystMedia {
  readonly id: string;
  readonly mediaType: string | null;
  readonly reviewStatus: string;
  readonly time: string | null;
}

@Injectable({ providedIn: 'root' })
export class AnalystMediaApi {
  private readonly http = inject(HttpClient);

  list(missionId: string): Observable<readonly AnalystMedia[]> {
    return this.http.get<unknown>(environment.apiBaseUrl + '/inspections/mission/' + encodeURIComponent(missionId))
      .pipe(map((response) => {
        const rows = dashboardCollection(response, 'Không thể xác minh danh sách tư liệu.');
        return rows.map((row): AnalystMedia => {
          const id = readOptionalString(row, 'id');
          const reviewStatus = readOptionalString(row, 'reviewStatus')?.trim().toLowerCase();
          if (!id?.trim() || !reviewStatus || !VALID_REVIEW_STATES.includes(reviewStatus)) {
            throw new Error('Tư liệu thiếu mã hoặc trạng thái thẩm định.');
          }
          return {
            id,
            reviewStatus,
            mediaType: readOptionalString(row, 'mediaType')?.toLowerCase() ?? null,
            time: readOptionalString(row, 'capturedAt') ?? readOptionalString(row, 'createdAt'),
          };
        });
      }));
  }
}
