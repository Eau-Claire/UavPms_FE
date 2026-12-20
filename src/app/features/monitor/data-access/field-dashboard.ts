import { InjectionToken, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { MaintenanceTicket } from '../../../models/maintenance.models';
import { Mission, normalizeMissionStatus } from '../../../models/missions.models';
import { UavRecord } from '../../../models/drone-management.models';
import { pollResource } from './polled-resource';

export const FIELD_MISSIONS_API = new InjectionToken<{ my(): Observable<readonly Mission[]> }>('Field mission list');

export function pollFieldMissions() {
  const api = inject(FIELD_MISSIONS_API);
  return pollResource(() => api.my(), { errorMessage: 'Không thể tải danh sách nhiệm vụ của bạn.' });
}

export const confirmationClock = () => signal(Date.now()).asReadonly();

// ---------------------------------------------------------------------------
// Inspector: GET /missions/my
// ---------------------------------------------------------------------------

export type InspectorGroupKey = 'awaiting' | 'check-in' | 'upcoming' | 'flying' | 'paused' | 'completed';

export interface InspectorMissionGroups {
  readonly awaiting: readonly Mission[];
  readonly checkIn: readonly Mission[];
  /** Assigned / Preparing / Ready (and PendingAcceptance once I have accepted), earliest planned start first. */
  readonly upcoming: readonly Mission[];
  readonly flying: readonly Mission[];
  /** Suspended / Postponed missions, or ones I asked to postpone. */
  readonly paused: readonly Mission[];
  /** Most recently completed first, at most `RECENT_COMPLETED_LIMIT`. */
  readonly completed: readonly Mission[];
  readonly completedTotal: number;
}

export const RECENT_COMPLETED_LIMIT = 5;

const UPCOMING_STATUSES = new Set(['Confirmed', 'Assigned', 'Preparing', 'Ready', 'PendingAcceptance']);
const PAUSED_STATUSES = new Set(['Suspended', 'Postponed']);

const time = (value: string | null | undefined): number => {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isNaN(parsed) ? NaN : parsed;
};

/** Ascending by date, missing dates last. */
const byDateAsc = <T>(pick: (item: T) => string | null | undefined) => (a: T, b: T): number => {
  const ta = time(pick(a));
  const tb = time(pick(b));
  if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
  if (Number.isNaN(ta)) return 1;
  if (Number.isNaN(tb)) return -1;
  return ta - tb;
};

const MISSION_PRIORITY_WEIGHT: Record<string, number> = { emergency: 3, urgent: 3, high: 2, normal: 1, medium: 1, low: 0 };

/** Ưu tiên cao nhất trước (Emergency > High > Normal/Medium > Low); cùng mức thì tạo gần nhất trước. */
const byPriorityThenNewest = (a: Mission, b: Mission): number => {
  const weightA = MISSION_PRIORITY_WEIGHT[(a.priority ?? 'normal').toLowerCase()] ?? 1;
  const weightB = MISSION_PRIORITY_WEIGHT[(b.priority ?? 'normal').toLowerCase()] ?? 1;
  if (weightA !== weightB) return weightB - weightA;
  return (time(b.createdAt) || 0) - (time(a.createdAt) || 0);
};

const plannedStartOf = (m: Mission): string | null => m.plannedStart ?? m.scheduledStartAt ?? null;
const completedAtOf = (m: Mission): string | null => m.actualCompleted ?? m.plannedEnd ?? m.updatedAt ?? m.createdAt ?? null;

const myAssignments = (mission: Mission, userId: string | null | undefined) => {
  if (!userId) return [];
  return (mission.team ?? []).filter((member) => member.userId.toLowerCase() === userId.toLowerCase() &&
    member.status !== 'Revoked' && member.responseStatus !== 'REPLACED' && member.responseStatus !== 'CANCELLED');
};

export const myResponseStatus = (mission: Mission, userId: string | null | undefined): string | null => {
  return myAssignments(mission, userId)[0]?.responseStatus ?? null;
};

export const missionsAwaitingMyConfirmation = (
  missions: readonly Mission[], userId: string | null | undefined, now = Date.now(),
): readonly Mission[] =>
  missions.filter((mission) => normalizeMissionStatus(mission.status) === 'PendingAcceptance' &&
    !(time(mission.confirmationDeadline) <= now) &&
    myAssignments(mission, userId).some((member) => member.responseStatus === 'PENDING'))
    .sort(byPriorityThenNewest);

export const groupInspectorMissions = (
  missions: readonly Mission[], userId: string | null | undefined, now = Date.now(),
): InspectorMissionGroups => {
  const awaiting = missionsAwaitingMyConfirmation(missions, userId, now);
  const awaitingIds = new Set(awaiting.map((mission) => mission.id));
  const checkIn: Mission[] = [];
  const upcoming: Mission[] = [];
  const flying: Mission[] = [];
  const paused: Mission[] = [];
  const completed: Mission[] = [];

  for (const mission of missions) {
    const status = normalizeMissionStatus(mission.status);
    if (status === 'Cancelled' || status === 'Draft') continue;
    if (status === 'Completed') {
      completed.push(mission);
      continue;
    }
    if (status === 'InProgress') {
      flying.push(mission);
      continue;
    }
    const response = myResponseStatus(mission, userId);
    if (awaitingIds.has(mission.id)) continue;
    if (status === 'PendingAcceptance' && response !== 'ACCEPTED' && response !== 'POSTPONED') continue;
    if (status === 'Confirmed' && myAssignments(mission, userId).some((member) =>
      member.assignmentRole.toUpperCase() === 'INSPECTOR' && member.responseStatus === 'ACCEPTED' && !member.checkedInAt)) {
      checkIn.push(mission);
    } else if (response === 'POSTPONED' || PAUSED_STATUSES.has(status)) {
      paused.push(mission);
    } else if (UPCOMING_STATUSES.has(status)) {
      upcoming.push(mission);
    }
  }

  const sortedCompleted = completed.sort(byDateAsc(completedAtOf)).reverse();
  return {
    awaiting,
    checkIn: checkIn.sort(byPriorityThenNewest),
    upcoming: upcoming.sort(byDateAsc(plannedStartOf)),
    flying: flying.sort(byDateAsc((m) => m.actualStart ?? plannedStartOf(m))),
    paused: paused.sort(byDateAsc(plannedStartOf)),
    completed: sortedCompleted.slice(0, RECENT_COMPLETED_LIMIT),
    completedTotal: sortedCompleted.length,
  };
};

export const fieldMissionLink = (mission: Mission): readonly string[] => ['/missions', mission.id];

/** Nút góc phải dashboard (thay tab danh sách): một nhiệm vụ thì mở thẳng nhiệm vụ đó, nhiều thì mở danh sách đã lọc. */
export interface FieldActionLink {
  readonly label: string;
  readonly route: string | readonly string[];
  readonly query?: Readonly<Record<string, string>>;
}

export function missionActionLink(
  label: string,
  missionIds: readonly string[],
  listQuery: Readonly<Record<string, string>>,
): FieldActionLink | undefined {
  if (!missionIds.length) return undefined;
  if (missionIds.length === 1) return { label, route: ['/missions', missionIds[0]] };
  return { label: `${label} (${missionIds.length})`, route: '/missions', query: listQuery };
}

// ---------------------------------------------------------------------------
// Technician: GET /maintenance/tickets/my, GET /drones?detailed=true
// ---------------------------------------------------------------------------

export type TechnicianTicketGroupKey = 'Open' | 'InProgress' | 'PendingVerification';

export interface TechnicianTicketGroups {
  readonly Open: readonly MaintenanceTicket[];
  readonly InProgress: readonly MaintenanceTicket[];
  readonly PendingVerification: readonly MaintenanceTicket[];
  readonly overdueCount: number;
}

const PRIORITY_RANK: Record<string, number> = { emergency: 0, high: 1, medium: 2, low: 3 };

/** A ticket still waiting on the technician (Open / InProgress) whose due date has passed. */
export const isTicketOverdue = (ticket: MaintenanceTicket, now: number): boolean => {
  if (ticket.status !== 'Open' && ticket.status !== 'InProgress') return false;
  const due = time(ticket.dueDate);
  return !Number.isNaN(due) && due < now;
};

export const groupTechnicianTickets = (tickets: readonly MaintenanceTicket[], now: number): TechnicianTicketGroups => {
  const sortTickets = (list: MaintenanceTicket[]): MaintenanceTicket[] =>
    list.sort((a, b) => {
      // Ưu tiên cao nhất trước, cùng mức thì phiếu tạo gần nhất trước (không phân biệt hoa/thường).
      const priority = (PRIORITY_RANK[(a.priority ?? '').toLowerCase()] ?? 9) - (PRIORITY_RANK[(b.priority ?? '').toLowerCase()] ?? 9);
      if (priority) return priority;
      return (time(b.createdAt) || 0) - (time(a.createdAt) || 0);
    });

  return {
    Open: sortTickets(tickets.filter((t) => t.status === 'Open')),
    InProgress: sortTickets(tickets.filter((t) => t.status === 'InProgress')),
    PendingVerification: sortTickets(tickets.filter((t) => t.status === 'PendingVerification')),
    overdueCount: tickets.filter((t) => isTicketOverdue(t, now)).length,
  };
};

export type DroneAttentionReason = 'Critical' | 'Warning' | 'NeverInspected';

export interface DroneAttentionItem {
  readonly drone: UavRecord;
  readonly reason: DroneAttentionReason;
}

const ATTENTION_RANK: Record<DroneAttentionReason, number> = { Critical: 0, Warning: 1, NeverInspected: 2 };

/** Drones whose technical health is Warning / Critical, or that have never had a technical check. Lost drones are skipped. */
export const dronesNeedingAttention = (drones: readonly UavRecord[]): readonly DroneAttentionItem[] =>
  drones
    .filter((drone) => drone.operationalStatus !== 'Lost')
    .map((drone): DroneAttentionItem | null => {
      if (drone.technicalHealth === 'Critical') return { drone, reason: 'Critical' };
      if (drone.technicalHealth === 'Warning') return { drone, reason: 'Warning' };
      if (!drone.lastTechnicalInspection || !drone.technicalHealth || drone.technicalHealth === 'Unknown') return { drone, reason: 'NeverInspected' };
      return null;
    })
    .filter((item): item is DroneAttentionItem => item !== null)
    .sort((a, b) => ATTENTION_RANK[a.reason] - ATTENTION_RANK[b.reason] || a.drone.code.localeCompare(b.drone.code));

export const DRONE_ATTENTION_LABELS: Record<DroneAttentionReason, string> = {
  Critical: 'Lỗi - không bay',
  Warning: 'Cảnh báo kỹ thuật',
  NeverInspected: 'Chưa kiểm tra kỹ thuật',
};
