import { asRecord, readOptionalNumber, readOptionalString } from '../../../shared/utils';
import { DashboardRow } from './operations-dashboard-api';

export const DAY = 86_400_000;
export const OPEN_DEFECT = new Set(['Pending', 'InReview', 'Confirmed']);
export const VI_NUMBER = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
export const textOf = (row: DashboardRow, field: string) => readOptionalString(row, field)?.trim() || '';
export const dateOf = (row: DashboardRow, field: string) => Date.parse(textOf(row, field));
export const isEmergency = (row: DashboardRow) => row['isEmergency'] === true || row['priority'] === 'Emergency';
export const hasSeverity = (row: DashboardRow) => typeof row['isEmergency'] === 'boolean'
  || ['Emergency', 'High', 'Normal'].includes(textOf(row, 'priority'));

export function progressTotals(rows: readonly DashboardRow[]) {
  let inspected = 0;
  let scope = 0;
  for (const row of rows) {
    const done = readOptionalNumber(row, 'inspectedTowerCount');
    const total = readOptionalNumber(row, 'totalScopeTowerCount');
    if (done === null || total === null || !Number.isSafeInteger(done) || !Number.isSafeInteger(total)
      || done < 0 || total < done) return null;
    inspected += done;
    scope += total;
  }
  return { inspected, scope, value: scope ? (100 * inspected) / scope : null };
}

export function progress(rows: readonly DashboardRow[]): number | null {
  return progressTotals(rows)?.value ?? null;
}

export function stillReady(rows: readonly DashboardRow[], now: number) {
  const ready = rows.filter((row) => row['status'] === 'Ready');
  if (ready.some((row) => !Number.isFinite(dateOf(row, 'validUntil')) || !Number.isFinite(dateOf(row, 'plannedEnd')))) {
    return null;
  }
  return ready.filter((row) => dateOf(row, 'validUntil') > now && dateOf(row, 'plannedEnd') > now);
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
  // Ticket scope follows its anchored asset; a mission or project alone cannot resolve that asset's region.
  if (ticketsUseAssetRegion && (textOf(row, 'towerId') || tower)) return towerRegion || direct;
  if (ticketsUseAssetRegion && (textOf(row, 'spanId') || span)) return spanRegion || direct;
  return direct || missions.get(textOf(row, 'missionId')) || towerRegion || spanRegion;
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
