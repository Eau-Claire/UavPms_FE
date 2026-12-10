import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, reduce } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { asRecord, readOptionalNumber } from '../../../shared/utils';

export type DashboardRow = Record<string, unknown>;

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

export class IncompleteDashboardData extends Error {}

function records(items: unknown): DashboardRow[] {
  if (!Array.isArray(items)) throw new IncompleteDashboardData();
  return items.map((item) => {
    const row = asRecord(item);
    if (!row) throw new IncompleteDashboardData();
    return row;
  });
}

@Injectable({ providedIn: 'root' })
export class OperationsDashboardApi {
  private readonly http = inject(HttpClient);

  private read(path: string, params: HttpParams = new HttpParams()) {
    return this.http.get<unknown>(environment.apiBaseUrl + path, { params }).pipe(
      map((envelope) => {
        if (asRecord(envelope)?.['success'] === false) throw new IncompleteDashboardData();
        return unwrapApiData(envelope);
      }),
    );
  }

  private page(path: string, current: number, size: number, filters: Record<string, string>, index: string) {
    const query = new HttpParams({ fromObject: { ...filters, [index]: current, pageSize: size } });
    return this.read(path, query).pipe(map((data) => {
      if (path === '/pre-mission-assessments' && Array.isArray(data)) {
        const items = records(data);
        return { items, total: null, pages: items.length === size ? current + 1 : current, current };
      }
      const root = asRecord(data);
      const meta = asRecord(root?.['pagination']) ?? root;
      const items = records(root?.['items']);
      const total = readOptionalNumber(meta, 'totalCount') ?? readOptionalNumber(meta, 'totalItems');
      const pageSize = readOptionalNumber(meta, 'pageSize') ?? size;
      const reported = readOptionalNumber(meta, 'totalPages');
      const pages = reported ?? (total === null ? null : Math.ceil(total / pageSize));
      if (pages === null || !Number.isInteger(pages) || pages < 0 || pageSize <= 0) {
        throw new IncompleteDashboardData();
      }
      return { items, total, pages, current };
    }));
  }

  all(path: string, filters: Record<string, string> = {}, index = 'page') {
    const fetch = (current: number) => this.page(path, current, PAGE_SIZE, filters, index).pipe(
      map((result) => {
        if (result.pages > MAX_PAGES) throw new IncompleteDashboardData();
        return result;
      }),
    );
    return fetch(1).pipe(
      expand(({ pages, current }) => current < pages ? fetch(current + 1) : EMPTY, 1),
      reduce((state, next) => {
        for (const row of next.items) {
          const id = row['id'];
          if (typeof id !== 'string' || !id) throw new IncompleteDashboardData();
          state.rows.set(id, row);
        }
        const total = state.total ?? next.total;
        if (state.total !== null && next.total !== null && next.total !== state.total) {
          throw new IncompleteDashboardData();
        }
        return { rows: state.rows, total };
      }, { rows: new Map<string, DashboardRow>(), total: null as number | null }),
      map(({ rows, total }) => {
        if (total !== null && total !== rows.size) throw new IncompleteDashboardData();
        return [...rows.values()];
      }),
    );
  }

  scopes(userId: string) {
    return this.read('/users/' + encodeURIComponent(userId) + '/geographic-scopes').pipe(
      map((data) => records(asRecord(data)?.['regions'])),
    );
  }

  projectTowers(id: string) {
    return this.read('/projects/' + encodeURIComponent(id)).pipe(
      map((data) => records(asRecord(data)?.['towers'])),
    );
  }

  audit(page: number) {
    return this.page('/audit-logs', page, 6, {}, 'page');
  }
}
