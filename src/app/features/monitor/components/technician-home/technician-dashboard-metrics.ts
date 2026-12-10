import { MaintenanceTicket } from '../../../../models/maintenance.models';

const HOUR = 3_600_000;
const SOON_HOURS = 48;
const WEEK_HOURS = 168;
const SLA = new Set(['Assigned', 'InProgress']);
const ACTIVE = new Set(['Open', 'Assigned', 'InProgress', 'PendingVerification']);
const STATUS = new Set([...ACTIVE, 'Closed', 'Cancelled', 'Resolved']);
const time = (value: string | undefined) => value ? Date.parse(value) : NaN;
const dueDelta = (ticket: MaintenanceTicket, now: number) => time(ticket.dueDate) - now;
const dueRank = (ticket: MaintenanceTicket): number => {
  const due = time(ticket.dueDate);
  return Number.isFinite(due) ? due : Number.POSITIVE_INFINITY;
};

export const emergency = (ticket: MaintenanceTicket) => ticket.priority.trim().toLowerCase() === 'emergency';
export const overdue = (ticket: MaintenanceTicket, now: number) => SLA.has(ticket.status) && dueDelta(ticket, now) < 0;
export const dueSoon = (ticket: MaintenanceTicket, now: number) =>
  SLA.has(ticket.status) && dueDelta(ticket, now) >= 0 && dueDelta(ticket, now) <= SOON_HOURS * HOUR;

export const assignedTickets = (rows: readonly MaintenanceTicket[], userId: string | undefined) => {
  if (!userId) throw new Error('Missing technician identity');
  const relevant = rows.filter((row) => row.technicianId?.toLowerCase() === userId.toLowerCase());
  if (relevant.some((row) => !row.id || !STATUS.has(row.status) || !row.priority.trim())) throw new Error('Incomplete maintenance ticket');
  return [...new Map(relevant.map((row) => [row.id, row])).values()];
};

export function ticketMetrics(rows: readonly MaintenanceTicket[], now: number) {
  const active = rows.filter((row) => ACTIVE.has(row.status));
  const completeDeadlines = active.every((row) => !SLA.has(row.status) || Number.isFinite(time(row.dueDate)));
  const deadlineRows = active.filter((row) => SLA.has(row.status));
  const deadlineBuckets = completeDeadlines ? [
    { id: 'overdue', label: 'Quá hạn', tone: 'danger' as const, count: deadlineRows.filter(row => overdue(row, now)).length },
    { id: 'le48', label: 'Trong 48 giờ', tone: 'warning' as const, count: deadlineRows.filter(row => dueSoon(row, now)).length },
    { id: 'le168', label: 'Trên 48 giờ đến 7 ngày', tone: 'navy' as const, count: deadlineRows.filter(row => {
      const delta = dueDelta(row, now);
      return delta > SOON_HOURS * HOUR && delta <= WEEK_HOURS * HOUR;
    }).length },
    { id: 'gt168', label: 'Trên 7 ngày', tone: 'neutral' as const, count: deadlineRows.filter(row => dueDelta(row, now) > WEEK_HOURS * HOUR).length },
  ] : null;
  // Trạng thái làm lại chỉ lấy từ yêu cầu nghiệm thu đã lưu, không đoán từ ghi chú.
  const openRework = active.filter(row => row.status === 'InProgress' && row.reworks?.some(rework =>
    Number.isFinite(Date.parse(rework.requestedAt)) && rework.resubmittedAt === null)).length;
  const queue = [...active].sort((a, b) =>
    Number(emergency(b)) - Number(emergency(a)) ||
    Number(overdue(b, now)) - Number(overdue(a, now)) ||
    Number(dueSoon(b, now)) - Number(dueSoon(a, now)) ||
    (dueRank(a) - dueRank(b) || 0) || a.id.localeCompare(b.id));
  return {
    overdue: completeDeadlines ? active.filter((row) => overdue(row, now)).length : null,
    dueSoon: completeDeadlines ? active.filter((row) => dueSoon(row, now)).length : null,
    working: active.filter((row) => row.status === 'InProgress').length,
    inReview: active.filter((row) => row.status === 'PendingVerification').length,
    open: active.filter((row) => row.status === 'Open').length,
    assigned: active.filter((row) => row.status === 'Assigned').length,
    queue, deadlineBuckets, openRework,
  };
}
