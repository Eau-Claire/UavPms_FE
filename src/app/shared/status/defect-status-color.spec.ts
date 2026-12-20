import { defectStatusColorClass, statusColorClass } from './status';

describe('defectStatusColorClass', () => {
  it('shows a confirmed defect as pending work (navy), not as done (green)', () => {
    expect(defectStatusColorClass('Confirmed')).toBe('text-[#1d4f91] font-semibold');
    expect(defectStatusColorClass('approved')).toBe('text-[#1d4f91] font-semibold');
  });

  it('keeps resolved/closed green and other statuses on the shared palette', () => {
    expect(defectStatusColorClass('Resolved')).toBe(statusColorClass('Resolved'));
    expect(defectStatusColorClass('Resolved')).toContain('#15803d');
    expect(defectStatusColorClass('Rejected')).toBe(statusColorClass('Rejected'));
  });
});
