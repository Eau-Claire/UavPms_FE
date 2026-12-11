import { AuditRecord } from '../../../../models/audit.models';
import { parseAuditValues } from '../../../../shared/utils/audit-presentation';

const GENERIC_CHANGE = 'Cấu hình hệ thống: Cập nhật';

export function isSettingUpdate(row: AuditRecord): boolean {
  return row.tableName.trim().toLowerCase() === 'systemsettings'
    && row.actionType.trim().toLowerCase() === 'modified';
}

function loggedDays(raw: string | null): number | null {
  const fields = parseAuditValues(raw);
  const value = fields['Value'] ?? fields['value'];
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value !== 'string' || !/^-?\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function daysText(value: number | null): string {
  return value === null ? '—' : `${value} ngày`;
}

export function settingUpdateSummary(row: AuditRecord, settingId: string | null): string {
  if (!settingId || row.recordId.toLowerCase() !== settingId.toLowerCase()) return GENERIC_CHANGE;
  const before = loggedDays(row.oldValues);
  const after = loggedDays(row.newValues);
  if (before === null && after === null) return GENERIC_CHANGE;
  return `SLA phiếu bảo trì khẩn cấp: ${daysText(before)} → ${daysText(after)}`;
}
