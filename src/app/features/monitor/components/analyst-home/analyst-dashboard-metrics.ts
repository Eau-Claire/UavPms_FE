import { Observable, defer, of, switchMap } from 'rxjs';

interface ReviewRow {
  readonly id: string;
  readonly createdAt: string;
  readonly validationStatus: string;
  readonly categoryCode: string | null;
  readonly categoryName: string;
  readonly isEmergency: boolean;
  readonly dashboardUrgency?: 'unknown';
}

interface ReviewPage<T extends Pick<ReviewRow, 'id'>> {
  readonly items: readonly T[];
  readonly pageIndex: number;
  readonly pageSize: number;
  readonly totalCount: number;
  readonly totalPages: number;
}
export const DASHBOARD_PAGE_SIZE = 100;
const PAGE_BUDGET = 10;

export function scanAnomalies<T extends Pick<ReviewRow, 'id'>>(
  load: (page: number) => Observable<ReviewPage<T>>,
): Observable<readonly T[]> {
  return defer(() => {
    const items = new Map<string, T>();
    function read(index: number, expected?: ReviewPage<T>): Observable<readonly T[]> {
      return load(index).pipe(switchMap((page) => {
        const count = Number.isSafeInteger(page.totalCount) && page.totalCount >= 0;
        const size = Number.isSafeInteger(page.pageSize) && page.pageSize > 0;
        const pages = Math.max(1, page.totalPages);
        if (!count || !size || page.pageIndex !== index || page.totalPages < 0 || !Number.isSafeInteger(pages) ||
            pages > PAGE_BUDGET || pages !== Math.max(1, Math.ceil(page.totalCount / page.pageSize)) ||
            (expected && (page.totalCount !== expected.totalCount ||
              page.totalPages !== expected.totalPages || page.pageSize !== expected.pageSize))) {
          throw new Error('Incomplete dashboard pagination');
        }
        for (const row of page.items) {
          if (!row.id) throw new Error('Missing dashboard anomaly ID');
          items.set(row.id, row);
        }
        if (index < pages) return read(index + 1, expected ?? page);
        if (items.size !== page.totalCount) throw new Error('Incomplete dashboard cohort');
        return of([...items.values()]);
      }));
    }
    return read(1);
  });
}

export function pendingQueue<T extends ReviewRow>(rows: readonly T[]) {
  if (rows.some((row) => !Number.isFinite(Date.parse(row.createdAt)))) throw new Error('Missing detection time');
  return [...rows].sort((a, b) => Number(b.isEmergency) - Number(a.isEmergency) ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
}

export interface ReviewCategory {
  readonly key: string;
  readonly label: string;
  readonly confirmed: number;
  readonly rejected: number;
  readonly pendingUrgency: number;
  readonly emergency: number;
  readonly normal: number;
  readonly count: number;
  readonly cumulative: number;
}

export function reviewMetrics(rows: readonly ReviewRow[]) {
  const unique = new Map<string, ReviewRow>();
  for (const row of rows) {
    if (row.validationStatus === 'Confirmed' || row.validationStatus === 'Resolved' || row.validationStatus === 'Rejected') {
      unique.set(row.id, row);
    }
  }
  type Counts = Omit<ReviewCategory, 'cumulative'>;
  const grouped = new Map<string, Counts>();
  let confirmed = 0;
  for (const row of unique.values()) {
    const key = row.categoryCode?.trim() || row.categoryName.trim() || 'unknown';
    const label = row.categoryName.trim() || row.categoryCode?.trim() || 'Không xác định';
    const current = grouped.get(key) ?? { key, label, confirmed: 0, rejected: 0, pendingUrgency: 0, emergency: 0, normal: 0, count: 0 };
    const rejected = row.validationStatus === 'Rejected';
    if (!rejected) confirmed++;
    grouped.set(key, {
      ...current,
      confirmed: current.confirmed + Number(!rejected),
      rejected: current.rejected + Number(rejected),
      pendingUrgency: current.pendingUrgency + Number(row.dashboardUrgency === 'unknown'),
      emergency: current.emergency + Number(row.dashboardUrgency !== 'unknown' && row.isEmergency),
      normal: current.normal + Number(row.dashboardUrgency !== 'unknown' && !row.isEmergency),
      count: current.count + 1,
    });
  }
  let cumulativeCount = 0;
  const categories: readonly ReviewCategory[] = [...grouped.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi') || a.key.localeCompare(b.key))
    .map((group) => ({ ...group, cumulative: 100 * (cumulativeCount += group.count) / unique.size }));
  return { count: unique.size, confirmed, rejected: unique.size - confirmed, categories, maxCount: categories[0]?.count ?? 0 };
}

export const confirmedRatio = (count: number, total: number): number | null => total > 0 ? count * 100 / total : null;
