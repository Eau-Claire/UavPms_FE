import { Mission, normalizeMissionStatus } from '../../../../models/missions.models';

const DAY_MS = 86_400_000;
const UTC7_MS = 25_200_000;

export function inspectorWeek(missions: readonly Mission[], now: number) {
  const start = Math.floor((now + UTC7_MS) / DAY_MS) * DAY_MS - UTC7_MS;
  const unique = [...new Map(missions.filter(mission => mission.id).map(mission => [mission.id, mission])).values()];
  const scheduled = unique.filter(mission => !['Draft', 'Cancelled'].includes(normalizeMissionStatus(mission.status)));
  return Array.from({ length: 7 }, (_, offset) => {
    const from = start + offset * DAY_MS;
    const to = from + DAY_MS;
    const date = new Date(from + UTC7_MS).toISOString().slice(0, 10);
    const items = scheduled.filter(mission => {
      const begin = Date.parse(mission.plannedStart ?? mission.scheduledStartAt ?? '');
      const end = Date.parse(mission.plannedEnd ?? '');
      return begin < to && (Number.isFinite(end) && end > begin ? end > from : begin >= from);
    }).sort((a, b) => (a.plannedStart ?? a.scheduledStartAt ?? '')
      .localeCompare(b.plannedStart ?? b.scheduledStartAt ?? '') || a.id.localeCompare(b.id));
    return { date, label: date.slice(8) + '/' + date.slice(5, 7), items };
  });
}

interface TowerCounts { readonly inspected: number; readonly skipped: number; readonly remaining: number }

export function inspectorTowerCounts(details: readonly Mission[]): TowerCounts | null {
  const counts = { inspected: 0, skipped: 0, remaining: 0 };
  for (const detail of details) {
    const unique = new Set<string>();
    if (!Array.isArray(detail.targets)) return null;
    for (const target of detail.targets) {
      if (!target.towerId || unique.has(target.towerId)) return null;
      unique.add(target.towerId);
      switch (target.inspectionStatus.toLowerCase()) {
        case 'inspected': counts.inspected++; break;
        case 'skipped': counts.skipped++; break;
        case 'pending':
        case 'inprogress': counts.remaining++; break;
        default: return null;
      }
    }
  }
  return counts;
}

