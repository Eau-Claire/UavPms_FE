import { describe, expect, it } from 'vitest';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { ticketMetrics } from './technician-dashboard-metrics';

describe('FE-REQ-218 Technician incomplete deadlines', () => {
  const now = Date.parse('2026-12-10T00:00:00Z');
  const row = (id: string, status: string, dueDate?: string): MaintenanceTicket => ({
    id, status, dueDate, ticketCode: id, anomalyId: id, managerId: 'manager', technicianId: 'tech',
    priority: 'High', createdAt: '2026-12-09T00:00:00Z', description: '', proofs: [],
  });

  it.each([undefined, 'not a date'])('marks both deadline aggregates unknown for a missing/invalid SLA deadline (%s)', (deadline) => {
    const result = ticketMetrics([row('unspecified', 'Assigned', deadline), row('known', 'InProgress', '2026-12-09T12:00:00Z')], now);
    expect(result.overdue).toBeNull();
    expect(result.dueSoon).toBeNull();
    expect(result.working).toBe(1);
  });

  it('uses genuine zero for an empty deadline cohort even when pending verification has no deadline', () => {
    const result = ticketMetrics([row('verify', 'PendingVerification')], now);
    expect(result.overdue).toBe(0);
    expect(result.dueSoon).toBe(0);
  });
});
