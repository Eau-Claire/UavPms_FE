import {
  hideDashboardAuditTable,
  mergeAuditPage,
  normalizeAuditRecord,
} from '../../../shared/utils/audit-presentation';
import type { DashboardRow } from './operations-dashboard-api';

export function presentDashboardAudit(items: readonly DashboardRow[]) {
  const visible = items.map(normalizeAuditRecord).filter((row) => !hideDashboardAuditTable(row.tableName));
  return mergeAuditPage(visible);
}
