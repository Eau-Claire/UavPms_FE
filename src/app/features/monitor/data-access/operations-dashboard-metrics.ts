import { asRecord, readOptionalNumber, readOptionalString } from '../../../shared/utils';
import { DashboardRow, IncompleteDashboardData } from './operations-dashboard-api';

export const DAY = 86_400_000;
export const OPEN_DEFECT = new Set(['Pending', 'InReview', 'Confirmed']);
export const VI_NUMBER = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
export const textOf = (row: DashboardRow, field: string) => readOptionalString(row, field)?.trim() || '';
export const dateOf = (row: DashboardRow, field: string) => Date.parse(textOf(row, field));
export const isEmergency = (row: DashboardRow) => row['isEmergency'] === true || row['priority'] === 'Emergency';
export const hasSeverity = (row: DashboardRow) => typeof row['isEmergency'] === 'boolean'
  || ['Emergency', 'High', 'Normal'].includes(textOf(row, 'priority'));

export function progressTotals(rows: readonly DashboardRow[]) {
  let completed = 0;
  let eligible = 0;
  for (const row of rows) {
    const done = readOptionalNumber(row, 'completedMissionCount');
    const total = readOptionalNumber(row, 'eligibleMissionCount');
    if (done === null || total === null || !Number.isSafeInteger(done) || !Number.isSafeInteger(total)
      || done < 0 || total < done) return null;
    completed += done;
    eligible += total;
  }
  return { completed, eligible, value: eligible ? (100 * completed) / eligible : null };
}

export function progress(rows: readonly DashboardRow[]): number | null {
  return progressTotals(rows)?.value ?? null;
}

export function stillReady(rows: readonly DashboardRow[], now: number) {
  const ready = rows.filter((row) => row['status'] === 'Ready');
  if (ready.some((row) => !Number.isFinite(dateOf(row, 'validUntil')) || !Number.isFinite(dateOf(row, 'plannedEnd')))) {
    return null;
  }
  return ready.filter((row) => dateOf(row, 'validUntil') > now && dateOf(row, 'plannedEnd') > now
    && !textOf(row, 'consumedByMissionId') && !textOf(row, 'completedByMissionId') && !textOf(row, 'completedMissionId'));
}

export function closingRatio(rows: readonly DashboardRow[], now: number): number | null {
  const eligible = rows.filter((row) => row['status'] !== 'Cancelled');
  if (eligible.some((row) => !Number.isFinite(dateOf(row, 'createdAt')) || !['Open', 'Assigned', 'InProgress', 'PendingVerification', 'Closed'].includes(textOf(row, 'status')))) {
    return null;
  }
  const cohort = eligible.filter((row) => dateOf(row, 'createdAt') >= now - 30 * DAY && dateOf(row, 'createdAt') <= now);
  return cohort.length ? 100 * cohort.filter((row) => row['status'] === 'Closed').length / cohort.length : null;
}

export function rowRegion(row: DashboardRow, missions: ReadonlyMap<string, string>, ticketsUseAssetRegion: boolean): string {
  const tower = asRecord(row['tower']);
  const span = asRecord(row['span']);
  const towerRegion = textOf(tower ?? {}, 'regionId');
  const spanRegion = textOf(span ?? {}, 'regionId') || textOf(asRecord(span?.['transmissionLine']) ?? {}, 'regionId');
  const direct = textOf(row, 'regionId');
  const missionRegion = missions.get(textOf(row, 'missionId')) ?? '';
  // Phiếu có neo lấy vùng của chính tài sản, kể cả khi nhiệm vụ thuộc vùng khác.
  if (ticketsUseAssetRegion && (textOf(row, 'towerId') || tower)) return towerRegion || direct;
  if (ticketsUseAssetRegion && (textOf(row, 'spanId') || span)) return spanRegion || direct;
  if (ticketsUseAssetRegion) return missionRegion;
  return direct || missionRegion || towerRegion || spanRegion;
}

export function bySeverityAndAge(a: DashboardRow, b: DashboardRow) {
  return Number(isEmergency(b)) - Number(isEmergency(a))
    || (dateOf(a, 'createdAt') || Number.MAX_SAFE_INTEGER) - (dateOf(b, 'createdAt') || Number.MAX_SAFE_INTEGER)
    || textOf(a, 'id').localeCompare(textOf(b, 'id'));
}

export function percent(value: number | null | undefined) {
  return value == null ? '—' : VI_NUMBER.format(value) + '%';
}

export function numberLabel(value: number | null | undefined) {
  return value == null ? '—' : VI_NUMBER.format(value);
}


// Ops sees no team on GET /missions. Read only the bounded, scoped action cohort.
const MISSION_OPERATIONAL = new Set(['PendingAcceptance', 'Confirmed', 'Ready', 'InProgress', 'Suspended', 'Postponed']);
const VN_SHIFT = 7 * 3_600_000;
const REQUIRED_ROLES = ['INSPECTOR', 'ANALYST', 'TECHNICIAN'];
const DUE_TICKET = new Set(['Assigned', 'InProgress']);
const TICKET_STATUS = new Set(['Open', 'Assigned', 'InProgress', 'PendingVerification', 'Closed', 'Cancelled']);

const missionStart = (row: DashboardRow) => dateOf(row, 'plannedStart') || dateOf(row, 'scheduledStartAt');

export function todayMissions(rows: readonly DashboardRow[], now: number) {
  if (rows.some((row) => !textOf(row, 'status'))) return null;
  const eligible = rows.filter((row) => MISSION_OPERATIONAL.has(textOf(row, 'status')));
  if (eligible.some((row) => !Number.isFinite(missionStart(row)))) return null;
  const dayStart = Math.floor((now + VN_SHIFT) / DAY) * DAY - VN_SHIFT;
  return eligible.filter((row) => {
    const start = missionStart(row);
    const end = dateOf(row, 'plannedEnd');
    return start < dayStart + DAY && (start >= dayStart || end > dayStart);
  });
}

export function pendingDispatch(row: DashboardRow): boolean {
  return textOf(row, 'status') === 'PendingAcceptance';
}

export function checkInLateCandidate(row: DashboardRow, now: number): boolean {
  return textOf(row, 'status') === 'Confirmed' && missionStart(row) < now;
}

function strictRows(value: unknown): DashboardRow[] {
  if (!Array.isArray(value)) throw new IncompleteDashboardData();
  const rows = value.map(asRecord);
  if (rows.some((row) => row === null)) throw new IncompleteDashboardData();
  return rows as DashboardRow[];
}

export function lacksAcceptance(overview: DashboardRow): boolean {
  if (typeof overview['allConfirmed'] !== 'boolean') throw new IncompleteDashboardData();
  const assignments = strictRows(overview['assignments']);
  const roles = new Set(assignments.map((row) => textOf(row, 'assignmentRole').toUpperCase()));
  if (roles.has('')) throw new IncompleteDashboardData();
  return !overview['allConfirmed'] || REQUIRED_ROLES.some((role) => !roles.has(role));
}

export function lacksCheckIn(detail: DashboardRow): boolean {
  const status = textOf(detail, 'status');
  if (!status) throw new IncompleteDashboardData();
  if (status !== 'Confirmed') return false;
  const people = strictRows(detail['team']);
  const eligible = people.filter((row) => textOf(row, 'assignmentRole').toUpperCase() === 'INSPECTOR'
    && textOf(row, 'status').toUpperCase() === 'ACTIVE' && textOf(row, 'responseStatus').toUpperCase() === 'ACCEPTED');
  if (!eligible.length || eligible.some((row) => !Object.hasOwn(row, 'checkedInAt')
    || (row['checkedInAt'] !== null && !Number.isFinite(dateOf(row, 'checkedInAt'))))) {
    throw new IncompleteDashboardData();
  }
  return eligible.some((row) => row['checkedInAt'] === null);
}

export function ticketCohorts(rows: readonly DashboardRow[], now: number) {
  if (rows.some((row) => !TICKET_STATUS.has(textOf(row, 'status')))) return null;
  const open = rows.filter((row) => !['Closed', 'Cancelled'].includes(textOf(row, 'status')));
  const due = open.filter((row) => DUE_TICKET.has(textOf(row, 'status')));
  const complete = due.every((row) => Number.isFinite(dateOf(row, 'dueDate')));
  return {
    open,
    overdue: complete ? due.filter((row) => dateOf(row, 'dueDate') < now) : null,
    verification: open.filter((row) => textOf(row, 'status') === 'PendingVerification'),
  };
}

export function unticketedEmergencies(defects: readonly DashboardRow[], tickets: readonly DashboardRow[]) {
  const open = defects.filter((row) => OPEN_DEFECT.has(textOf(row, 'validationStatus')) && !textOf(row, 'supersededById'));
  if (!open.every(hasSeverity) || defects.some((row) => !textOf(row, 'validationStatus'))) return null;
  const emergency = open.filter(isEmergency);
  if (!emergency.length) return [];
  if (tickets.some((row) => !textOf(row, 'anomalyId'))) return null;
  const ticketed = new Set(tickets.map((row) => textOf(row, 'anomalyId')));
  return emergency.filter((row) => !ticketed.has(textOf(row, 'id'))).sort(bySeverityAndAge);
}
