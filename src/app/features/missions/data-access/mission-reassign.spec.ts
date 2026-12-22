import { canReassignInMission } from './mission-reschedule';

describe('Mission reassign permission (BE RequireRosterEditable)', () => {
  const mission = { status: 'Postponed', regionId: 'r1', actualStart: null } as const;

  it('allows SystemAdmin and the directly scoped Manager while the team is not locked', () => {
    for (const status of ['PendingAcceptance', 'Postponed']) {
      expect(canReassignInMission({ ...mission, status }, ['SystemAdmin'], [])).toBe(true);
      expect(canReassignInMission({ ...mission, status }, ['Manager'], ['r1'])).toBe(true);
    }
    expect(canReassignInMission(mission, ['Manager'], ['r2'])).toBe(false);
    expect(canReassignInMission(mission, ['Inspector', 'Analyst', 'Technician'], ['r1'])).toBe(false);
  });

  it('hides reassign once the team is locked or the mission has started', () => {
    for (const status of ['Draft', 'Confirmed', 'Ready', 'InProgress', 'Suspended', 'Completed', 'Cancelled']) {
      expect(canReassignInMission({ ...mission, status }, ['SystemAdmin'], [])).toBe(false);
    }
    expect(canReassignInMission({ ...mission, actualStart: '2099-08-10T01:00:00Z' }, ['SystemAdmin'], [])).toBe(false);
    expect(canReassignInMission(null, ['SystemAdmin'], [])).toBe(false);
  });
});
