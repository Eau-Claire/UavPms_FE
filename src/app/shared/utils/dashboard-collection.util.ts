import { unwrapApiData } from '../../models/api.models';
import { asRecord } from './payload-parse.util';

export type DashboardRecord = Record<string, unknown>;

export function dashboardId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function dashboardItems(response: unknown, message: string): unknown[] {
  if (asRecord(response)?.['success'] === false) throw new Error(message);
  const data = unwrapApiData(response);
  const root = asRecord(data);
  const items = Array.isArray(data) ? data : root?.['items'];
  if (!Array.isArray(items)) throw new Error(message);
  if (root) {
    const nested = asRecord(root['pagination']);
    if (Object.hasOwn(root, 'pagination') && !nested) throw new Error(message);
    const meta = nested ?? root;
    const total = meta['totalCount'] ?? meta['totalItems'];
    const page = meta['page'] ?? meta['pageIndex'];
    const size = meta['pageSize'];
    const pages = meta['totalPages'];
    if (total !== items.length || (page !== undefined && page !== 1) ||
        (size !== undefined && (typeof size !== 'number' || !Number.isSafeInteger(size) || size < Math.max(1, items.length))) ||
        (pages !== undefined && pages !== 1 && !(pages === 0 && items.length === 0))) {
      throw new Error(message);
    }
  }
  return items;
}

export function dashboardCollection(response: unknown, message: string): DashboardRecord[] {
  const ids = new Set<string>();
  return dashboardItems(response, message).map((item) => {
    const row = asRecord(item);
    const id = row?.['id'];
    if (!row || !dashboardId(id) || ids.has(id)) throw new Error(message);
    ids.add(id);
    return row;
  });
}
