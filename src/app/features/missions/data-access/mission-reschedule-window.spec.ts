import { isRescheduleWindowOpen, rescheduleWindowEndMs } from './mission-reschedule';

describe('Reschedule window (BE RequireRescheduleAssessmentAsync)', () => {
  const window = {
    status: 'Completed',
    plannedStart: '2099-08-10T01:00:00Z',
    plannedEnd: '2099-08-10T03:00:00Z',
    validUntil: '2099-08-10T02:30:00Z',
  };

  it('ends at the earlier of the MF01 end and its validity', () => {
    expect(rescheduleWindowEndMs(window)).toBe(Date.parse('2099-08-10T02:30:00Z'));
    expect(rescheduleWindowEndMs({ ...window, validUntil: '2099-08-11T00:00:00Z' })).toBe(
      Date.parse('2099-08-10T03:00:00Z'),
    );
  });

  it('is open only while that end is still in the future and the assessment is Ready/Completed', () => {
    expect(isRescheduleWindowOpen(window, Date.parse('2099-08-10T02:00:00Z'))).toBe(true);
    expect(isRescheduleWindowOpen(window, Date.parse('2099-08-10T02:30:00Z'))).toBe(false);
    expect(isRescheduleWindowOpen({ ...window, status: 'Draft' }, Date.parse('2099-08-10T00:00:00Z'))).toBe(false);
    expect(isRescheduleWindowOpen({ ...window, validUntil: null }, Date.parse('2099-08-10T00:00:00Z'))).toBe(false);
    expect(isRescheduleWindowOpen(null, 0)).toBe(false);
  });
});
