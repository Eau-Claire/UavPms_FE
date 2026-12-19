import { UserRole } from '../../../models/auth.models';
import { statusLabel, statusTone } from '../../../shared/status/status';

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const NORMAL_PRIORITY_KEYS = new Set(['HIGH', 'MEDIUM', 'LOW', 'NORMAL']);

export const maintenanceStatusLabel = (status: string): string => (status ? statusLabel(status) : '—');
export const maintenanceStatusTone = (status: string): Tone => (status ? statusTone(status) : 'neutral');

export const isEmergencyPriority = (priority?: string | null): boolean =>
  (priority ?? '').trim().toUpperCase() === 'EMERGENCY';

/** Nhãn mức độ V3 (FR-008): Emergency → Nghiêm trọng; High/Medium/Low/Normal → Thông thường; rỗng/lạ → —. */
export const maintenancePriorityLabel = (priority?: string | null): string => {
  const key = (priority ?? '').trim().toUpperCase();
  if (!key) return '—';
  if (key === 'EMERGENCY') return 'Nghiêm trọng';
  if (NORMAL_PRIORITY_KEYS.has(key)) return 'Thông thường';
  return '—';
};

export const maintenancePriorityColorClass = (priority?: string | null): string => {
  const key = (priority ?? '').trim().toUpperCase();
  if (key === 'EMERGENCY') return 'text-rose-600 font-medium';
  if (NORMAL_PRIORITY_KEYS.has(key)) return 'text-slate-700 font-medium';
  return 'text-slate-500';
};

export const maintenancePriorityTone = (priority: string): Tone => {
  const key = (priority || '').trim().toUpperCase();
  if (key === 'EMERGENCY') return 'danger';
  return 'neutral';
};

export const maintenanceProofTypeLabel = (proofType?: string | null): string => {
  const key = (proofType ?? '').trim().toUpperCase();
  if (key === 'BEFORE') return 'Trước sửa';
  if (key === 'AFTER') return 'Sau sửa';
  return '—';
};

export const maintenanceExecutionMethodLabel = (method?: string | null): string => {
  const key = (method ?? '').trim().toUpperCase();
  if (key === 'POWERCUT') return 'Cắt điện để thi công';
  if (key === 'HOTLINE') return 'Thi công hotline (không cắt điện)';
  return '—';
};

/** Bỏ hậu tố vai trò như "(Technician)" khỏi tên hiển thị, giữ nguyên tên thật. */
export const cleanPersonName = (name: string | null | undefined): string =>
  (name ?? '').replace(/\s*\((?:Technician|MaintenanceTechnician|Kỹ thuật viên)\)/gi, '').trim();

export const isClosedStatus = (status: string): boolean => status === 'Closed' || status === 'Resolved';

const roleOf = (role: UserRole | string | null | undefined): string => (role ?? '').toLowerCase();

/** Backend UserRoles.AdminAndManager: assign, close, list all tickets, list technicians. */
export const isMaintenanceManager = (role: UserRole | string | null | undefined): boolean =>
  ['admin', 'systemadmin', 'administrator', 'manager', 'supervisor'].includes(roleOf(role));

/** Technician / MaintenanceTechnician: GET /maintenance/tickets/my; may work only on their own tickets. */
export const isMaintenanceTechnician = (role: UserRole | string | null | undefined): boolean =>
  ['technician', 'maintenancetechnician'].includes(roleOf(role));
