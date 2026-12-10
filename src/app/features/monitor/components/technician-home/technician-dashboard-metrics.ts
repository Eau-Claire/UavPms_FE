import { MaintenanceTicket } from '../../../../models/maintenance.models';

const HOUR = 3_600_000;
const SLA = new Set(['Assigned', 'InProgress']);
const ACTIVE = new Set(['Open', 'Assigned', 'InProgress', 'PendingVerification']);
const STATUS = new Set([...ACTIVE, 'Closed', 'Cancelled', 'Resolved']);
const time = (value: string | undefined) => value ? Date.parse(value) : NaN;
const dueDelta = (ticket: MaintenanceTicket, now: number) => time(ticket.dueDate) - now;
const dueRank = (ticket: MaintenanceTicket) => time(ticket.dueDate) || Number.POSITIVE_INFINITY;

export const emergency = (ticket: MaintenanceTicket) => ticket.priority.trim().toLowerCase() === 'emergency';
export const overdue = (ticket: MaintenanceTicket, now: number) => SLA.has(ticket.status) && dueDelta(ticket, now) < 0;
export const dueSoon = (ticket: MaintenanceTicket, now: number) =>
  SLA.has(ticket.status) && dueDelta(ticket, now) >= 0 && dueDelta(ticket, now) < 24 * HOUR;

export const assignedTickets = (rows: readonly MaintenanceTicket[], userId: string | undefined) => {
  if (!userId) throw new Error('Missing technician identity');
  const relevant = rows.filter((row) => row.technicianId?.toLowerCase() === userId.toLowerCase());
  if (relevant.some((row) => !row.id || !STATUS.has(row.status) || !row.priority.trim())) throw new Error('Incomplete maintenance ticket');
  return [...new Map(relevant.map((row) => [row.id, row])).values()];
};

export function ticketMetrics(rows: readonly MaintenanceTicket[], now: number) {
  const active = rows.filter((row) => ACTIVE.has(row.status));
  const completeDeadlines = active.every((row) => !SLA.has(row.status) || Number.isFinite(time(row.dueDate)));
  const aging = [
    { key: 'le24', label: '0–24 giờ', count: 0 },
    { key: 'le72', label: 'Trên 24–72 giờ', count: 0 },
    { key: 'le168', label: 'Trên 72–168 giờ', count: 0 },
    { key: 'gt168', label: 'Trên 168 giờ', count: 0 },
    { key: 'unknown', label: 'Không rõ ngày tạo', count: 0 },
  ];
  for (const row of active) {
    const hours = (now - time(row.createdAt)) / HOUR;
    const bucket = !Number.isFinite(hours) || hours < 0 ? 4 : hours <= 24 ? 0 : hours <= 72 ? 1 : hours <= 168 ? 2 : 3;
    aging[bucket].count++;
  }
  let closeSample = 0;
  let totalCloseHours = 0;
  for (const row of rows) {
    if (row.status !== 'Closed') continue;
    const hours = (time(row.resolvedAt) - time(row.createdAt)) / HOUR;
    if (!Number.isFinite(hours) || hours < 0) continue;
    closeSample++;
    totalCloseHours += hours;
  }
  const queue = [...active].sort((a, b) =>
    Number(emergency(b)) - Number(emergency(a)) ||
    Number(overdue(b, now)) - Number(overdue(a, now)) ||
    Number(dueSoon(b, now)) - Number(dueSoon(a, now)) ||
    (dueRank(a) - dueRank(b) || 0) || a.id.localeCompare(b.id));
  return {
    active: active.length,
    emergency: active.filter(emergency).length,
    overdue: completeDeadlines ? active.filter((row) => overdue(row, now)).length : null,
    dueSoon: completeDeadlines ? active.filter((row) => dueSoon(row, now)).length : null,
    working: active.filter((row) => row.status === 'InProgress').length,
    inReview: active.filter((row) => row.status === 'PendingVerification').length,
    waiting: active.filter((row) => row.status === 'Open' || row.status === 'Assigned').length,
    meanCloseHours: closeSample ? totalCloseHours / closeSample : null,
    closeSample, queue, aging,
  };
}
