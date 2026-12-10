import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, reduce } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { asRecord } from '../../../shared/utils';
import { dashboardId } from '../../../shared/utils/dashboard-collection.util';

export type DashboardRow = Record<string, unknown>;

const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const STATUS_BY_SOURCE: Readonly<Record<string, string>> = {
  '/projects': 'status', '/pre-mission-assessments': 'status', '/missions': 'status',
  '/maintenance/tickets': 'status', '/anomalies': 'validationStatus', '/anomalies/pending': 'validationStatus',
};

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
        return { items, total: items.length, pages: 1, current, pageSize: null };
      }
      const root = asRecord(data);
      const nested = asRecord(root?.['pagination']);
      if (root && Object.hasOwn(root, 'pagination') && !nested) throw new IncompleteDashboardData();
      const meta = nested ?? root;
      const items = records(root?.['items']);
      const total = meta?.['totalCount'] ?? meta?.['totalItems'];
      const page = meta?.[index] ?? meta?.['page'];
      const pageSize = meta?.['pageSize'];
      const reportedPages = meta?.['totalPages'];
      if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < items.length ||
          (page !== undefined && page !== current) ||
          (pageSize !== undefined && (typeof pageSize !== 'number' || !Number.isSafeInteger(pageSize) || pageSize < 1))) {
        throw new IncompleteDashboardData();
      }
      const expectedPages = typeof pageSize === 'number' ? Math.ceil(total / pageSize) : null;
      const pages = reportedPages ?? expectedPages;
      if (typeof pages !== 'number' || !Number.isSafeInteger(pages) ||
          (pages < current && !(pages === 0 && current === 1 && total === 0)) ||
          (total === 0 && pages > 1) || (total > 0 && (pages < 1 || pages > total)) ||
          (expectedPages !== null && pages !== expectedPages && !(pages === 1 && total === 0)) ||
          (total > 0 && !items.length) ||
          (typeof pageSize === 'number' && items.length !== Math.min(pageSize, Math.max(0, total - (current - 1) * pageSize)))) {
        throw new IncompleteDashboardData();
      }
      return { items, total, pages, current, pageSize: typeof pageSize === 'number' ? pageSize : null };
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
        if (state.first && (next.total !== state.first.total || next.pages !== state.first.pages ||
            next.pageSize !== state.first.pageSize)) throw new IncompleteDashboardData();
        for (const row of next.items) {
          const id = row['id'];
          const statusField = STATUS_BY_SOURCE[path];
          if (!dashboardId(id) || state.rows.has(id) || (statusField && !dashboardId(row[statusField]))) {
            throw new IncompleteDashboardData();
          }
          state.rows.set(id, row);
        }
        return { rows: state.rows, first: state.first ?? next };
      }, { rows: new Map<string, DashboardRow>(), first: null as {
        total: number; pages: number; pageSize: number | null;
      } | null }),
      map(({ rows, first }) => {
        if (!first || first.total !== rows.size) throw new IncompleteDashboardData();
        return [...rows.values()];
      }),
    );
  }

  scopes(userId: string) {
    return this.read('/users/' + encodeURIComponent(userId) + '/geographic-scopes').pipe(
      map((data) => records(asRecord(data)?.['regions'])),
    );
  }

  mission(id: string) {
    return this.object('/missions/' + encodeURIComponent(id));
  }

  assignments(id: string) {
    return this.object('/missions/' + encodeURIComponent(id) + '/assignments');
  }

  assetRegion(kind: 'towers' | 'spans', id: string) {
    return this.object('/' + kind + '/' + encodeURIComponent(id)).pipe(map((row) => {
      const region = row['regionId'];
      if (typeof region !== 'string' || !region.trim() || /^0{8}-(0{4}-){3}0{12}$/.test(region)) {
        throw new IncompleteDashboardData();
      }
      return region;
    }));
  }

  private object(path: string) {
    return this.read(path).pipe(map((value) => {
      const row = asRecord(value);
      if (!row) throw new IncompleteDashboardData();
      return row;
    }));
  }

  audit(page: number) {
    return this.page('/audit-logs', page, 6, {}, 'page');
  }
}
