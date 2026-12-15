import { describe, expect, it } from 'vitest';
import { closingRatio, DAY, progress, stillReady } from './operations-dashboard-metrics';

const now = Date.parse('2026-12-10T02:00:00Z');
const iso = (offset: number) => new Date(now + offset).toISOString();

describe('Operations dashboard aggregation', () => {
  it('uses the same 30-day, non-cancelled cohort for both sides of the closed ratio', () => {
    expect(closingRatio([
      { status: 'Closed', createdAt: iso(-30 * DAY) },
      { status: 'Assigned', createdAt: iso(-DAY) },
      { status: 'Closed', createdAt: iso(-30 * DAY - 1) },
      { status: 'Cancelled', createdAt: iso(-DAY) },
      { status: 'Closed', createdAt: iso(1) },
    ], now)).toBe(50);
    expect(closingRatio([{ status: 'Closed' }], now)).toBeNull();
    expect(closingRatio([{ status: 'Cancelled' }], now)).toBeNull();
  });

  it('requires both readiness clocks to remain valid; missing timestamps are unknown', () => {
    expect(stillReady([
      { id: 'ready', status: 'Ready', validUntil: iso(DAY), plannedEnd: iso(DAY) },
      { id: 'expired-valid', status: 'Ready', validUntil: iso(0), plannedEnd: iso(DAY) },
      { id: 'expired-plan', status: 'Ready', validUntil: iso(DAY), plannedEnd: iso(0) },
      { id: 'waiting', status: 'Evaluating' },
    ], now)?.map((x) => x['id'])).toEqual(['ready']);
    expect(stillReady([{ status: 'Ready', plannedEnd: iso(DAY) }], now)).toBeNull();
  });

  it('does not manufacture a fraction with unavailable project counts', () => {
    expect(progress([{ completedMissionCount: 0, eligibleMissionCount: 0 }])).toBeNull();
    expect(progress([{ eligibleMissionCount: 2 }])).toBeNull();
    expect(progress([{ completedMissionCount: 1, eligibleMissionCount: 5 }])).toBe(20);
  });
});
