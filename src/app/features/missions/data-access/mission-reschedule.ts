import { isAdminRole, isManagerRole } from '../../../core/auth/roles';
import { Mission, normalizeMissionStatus } from '../../../models/missions.models';
import { parseVietnamDateTimeToIso } from '../../../shared/utils/date-format.util';

export function canRescheduleMission(
  mission: Pick<Mission, 'sourceAssessmentId' | 'status' | 'actualStart' | 'regionId'> | null,
  roles: readonly string[],
  directRegionIds: readonly string[],
): boolean {
  if (!mission?.sourceAssessmentId || mission.actualStart || normalizeMissionStatus(mission.status) !== 'Postponed') return false;
  if (roles.some(isAdminRole)) return true;
  return roles.some(isManagerRole) && !!mission.regionId && directRegionIds.includes(mission.regionId);
}

/** BE chỉ cho đổi người khi nhiệm vụ chưa chốt đội (PendingAcceptance / Postponed, chưa Start), bởi Admin hoặc Manager đúng vùng. */
const ROSTER_EDITABLE_STATUSES = new Set(['PendingAcceptance', 'Postponed']);

export function canReassignInMission(
  mission: Pick<Mission, 'status' | 'actualStart' | 'regionId'> | null,
  roles: readonly string[],
  directRegionIds: readonly string[],
): boolean {
  if (!mission || mission.actualStart) return false;
  if (!ROSTER_EDITABLE_STATUSES.has(normalizeMissionStatus(mission.status))) return false;
  if (roles.some(isAdminRole)) return true;
  return roles.some(isManagerRole) && !!mission.regionId && directRegionIds.includes(mission.regionId);
}

type AcceptanceMission = Pick<Mission, 'id' | 'status' | 'plannedStart' | 'plannedEnd'>;

/** A reopened acceptance supersedes local check-ins even if the chosen hours stay the same. */
export function missionAcceptanceReopened(previous: AcceptanceMission | null, next: AcceptanceMission): boolean {
  if (!previous || previous.id !== next.id) return false;
  const nextStatus = normalizeMissionStatus(next.status);
  if (normalizeMissionStatus(previous.status) === 'Postponed') {
    return nextStatus === 'PendingAcceptance' || nextStatus === 'Confirmed';
  }
  const start = Date.parse(next.plannedStart ?? '');
  const end = Date.parse(next.plannedEnd ?? '');
  return Number.isFinite(start) && Number.isFinite(end) &&
    (start !== Date.parse(previous.plannedStart ?? '') || end !== Date.parse(previous.plannedEnd ?? ''));
}

export interface MissionSchedule {
  readonly plannedStart: string;
  readonly plannedEnd: string;
}

export interface MissionScheduleWindow {
  readonly plannedStart?: string | null;
  readonly plannedEnd?: string | null;
  readonly validUntil?: string | null;
  readonly status: string;
}

type ScheduleValidation = { schedule: MissionSchedule } | { error: string };

const READY_ASSESSMENT_STATUSES = ['ready', 'completed'];

/**
 * Mốc cuối còn dời lịch được: sớm hơn giữa giờ kết thúc khung MF01 và hạn hiệu lực hồ sơ (BE RequireRescheduleAssessmentAsync).
 * Trả null khi hồ sơ chưa sẵn sàng hoặc thiếu mốc giờ.
 */
export function rescheduleWindowEndMs(assessment: MissionScheduleWindow | null): number | null {
  if (!assessment || !READY_ASSESSMENT_STATUSES.includes(assessment.status.toLowerCase())) return null;
  const closes = Date.parse(assessment.plannedEnd ?? '');
  const validUntil = Date.parse(assessment.validUntil ?? '');
  if (!Number.isFinite(closes) || !Number.isFinite(validUntil)) return null;
  return Math.min(closes, validUntil);
}

/** Còn chọn được lịch mới trong tương lai bên trong khung MF01 hay không. */
export function isRescheduleWindowOpen(assessment: MissionScheduleWindow | null, now: number): boolean {
  const endMs = rescheduleWindowEndMs(assessment);
  return endMs !== null && endMs > now;
}

export function validateMissionSchedule(
  startInput: string,
  endInput: string,
  assessment: MissionScheduleWindow,
  now: number,
): ScheduleValidation {
  const plannedStart = parseVietnamDateTimeToIso(startInput);
  const plannedEnd = parseVietnamDateTimeToIso(endInput);
  if (!plannedStart || !plannedEnd) return { error: 'Vui lòng nhập đủ ngày giờ hợp lệ.' };
  const start = Date.parse(plannedStart);
  const end = Date.parse(plannedEnd);
  if (start <= now || end <= start) {
    return { error: 'Lịch mới phải bắt đầu trong tương lai và kết thúc sau giờ bắt đầu.' };
  }
  const opens = Date.parse(assessment.plannedStart ?? '');
  const closes = Date.parse(assessment.plannedEnd ?? '');
  const validUntil = Date.parse(assessment.validUntil ?? '');
  if (!['ready', 'completed'].includes(assessment.status.toLowerCase()) || !(validUntil > start)) {
    return { error: 'Hồ sơ tiền bay chưa sẵn sàng hoặc không còn hiệu lực vào giờ bắt đầu mới.' };
  }
  if (!(start >= opens && end <= closes)) {
    return { error: 'Lịch mới phải nằm trong khung giờ của hồ sơ tiền bay.' };
  }
  return { schedule: { plannedStart, plannedEnd } };
}
