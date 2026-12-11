import { canRescheduleMission, missionAcceptanceReopened, validateMissionSchedule } from './mission-reschedule';

describe('Mission reschedule permission', () => {
  const mission = { status: 'Postponed', sourceAssessmentId: 'a1', regionId: 'r1', actualStart: null } as const;

  it('accepts admin and directly scoped Manager only', () => {
    expect(canRescheduleMission(mission, ['SystemAdmin'], [])).toBe(true);
    expect(canRescheduleMission(mission, ['Inspector', 'Manager'], ['r1'])).toBe(true);
    expect(canRescheduleMission(mission, ['Manager'], ['r2'])).toBe(false);
    expect(canRescheduleMission(mission, ['Manager'], [])).toBe(false);
    expect(canRescheduleMission(mission, ['Inspector'], ['r1'])).toBe(false);
  });

  it('rejects a missing MF01, a started mission, Confirmed and Ready', () => {
    for (const invalid of [
      { ...mission, sourceAssessmentId: null },
      { ...mission, actualStart: '2099-08-10T01:00:00Z' },
      { ...mission, status: 'Confirmed' },
      { ...mission, status: 'Ready' },
    ]) {
      expect(canRescheduleMission(invalid, ['SystemAdmin'], [])).toBe(false);
    }
  });
});

describe('Mission schedule window (D-28)', () => {
  const assessment = {
    status: 'Completed',
    plannedStart: '2099-08-10T01:00:00Z',
    plannedEnd: '2099-08-10T03:00:00Z',
    validUntil: '2099-08-10T02:30:00Z',
  };
  const now = Date.parse('2099-08-09T20:00:00Z');

  it('accepts exact MF01 bounds and expiry between start and end in UTC+7', () => {
    expect(validateMissionSchedule('2099-08-10T08:00', '2099-08-10T10:00', assessment, now)).toEqual({
      schedule: {
        plannedStart: '2099-08-10T01:00:00.000Z',
        plannedEnd: '2099-08-10T03:00:00.000Z',
      },
    });
  });

  it.each([
    ['outside MF01', '2099-08-10T07:59', '2099-08-10T10:00', assessment],
    ['expiry equals start', '2099-08-10T08:00', '2099-08-10T10:00', { ...assessment, validUntil: assessment.plannedStart }],
    ['invalid MF01 state', '2099-08-10T08:00', '2099-08-10T10:00', { ...assessment, status: 'Expired' }],
    ['missing window', '2099-08-10T08:00', '2099-08-10T10:00', { ...assessment, plannedEnd: null }],
    ['missing input', '', '2099-08-10T10:00', assessment],
    ['negative interval', '2099-08-10T09:00', '2099-08-10T08:00', assessment],
  ] as const)('rejects %s before sending PUT', (_, start, end, window) => {
    expect(validateMissionSchedule(start, end, window, now)).toHaveProperty('error');
  });
});

describe('Reopened acceptance (D-28)', () => {
  const dates = { plannedStart: '2099-08-10T01:00:00Z', plannedEnd: '2099-08-10T03:00:00Z' };
  const postponed = { id: 'm1', status: 'Postponed', ...dates };

  it.each(['PendingAcceptance', 'Confirmed'] as const)('invalidates old check-in for %s even without a date change', status => {
    expect(missionAcceptanceReopened(postponed, { ...postponed, status })).toBe(true);
  });

  it('does not invalidate on an ordinary Confirmed refresh or for a different mission', () => {
    const confirmed = { ...postponed, status: 'Confirmed' };
    expect(missionAcceptanceReopened(confirmed, { ...confirmed })).toBe(false);
    expect(missionAcceptanceReopened(postponed, { ...confirmed, id: 'm2' })).toBe(false);
  });
});
