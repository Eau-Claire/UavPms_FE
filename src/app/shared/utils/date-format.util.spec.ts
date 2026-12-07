import { describe, expect, it } from 'vitest';
import {
  formatVietnamDate,
  formatVietnameseDateInput,
  formatVietnamDateTime,
  formatVietnamDateTimeLocalInput,
  formatVietnamDateTimeWithSeconds,
  parseDateInputToIso,
  parseVietnamDateTimeToIso,
} from './date-format.util';
import { formatAsiaDate } from './date-utils';

describe('date-format.util', () => {
  describe('parseDateInputToIso', () => {
    it('rejects non-existent calendar dates without rolling over to the next month', () => {
      expect(parseDateInputToIso('31/02/2026')).toBeNull();
      expect(parseDateInputToIso('30/02/2026')).toBeNull();
      expect(parseDateInputToIso('31/04/2026')).toBeNull();
      expect(parseDateInputToIso('29/02/2025')).toBeNull();
      expect(parseDateInputToIso('00/11/2026')).toBeNull();
      expect(parseDateInputToIso('15/13/2026')).toBeNull();
      expect(parseDateInputToIso('abc')).toBeNull();
      expect(parseDateInputToIso('')).toBeNull();
      expect(parseDateInputToIso(null)).toBeNull();
      expect(parseDateInputToIso(undefined)).toBeNull();
    });

    it('accepts valid leap-year dates and returns ISO-8601 UTC strings ending with Z', () => {
      expect(parseDateInputToIso('29/02/2024')).toBe('2024-02-29T00:00:00.000Z');
      expect(parseDateInputToIso('29/02/2028')).toBe('2028-02-29T00:00:00.000Z');
      expect(parseDateInputToIso('29/02/2024')?.endsWith('Z')).toBe(true);
    });

    it('produces ordered start and end UTC ISO boundaries for date ranges', () => {
      const dateFrom = parseDateInputToIso('26/11/2026', 'start');
      const dateTo = parseDateInputToIso('26/11/2026', 'end');

      expect(dateFrom).toBe('2026-11-26T00:00:00.000Z');
      expect(dateTo).toBe('2026-11-26T23:59:59.999Z');
      expect(dateFrom && dateTo ? dateFrom <= dateTo : false).toBe(true);
    });
  });

  describe('formatVietnamDate & formatVietnamDateTime (UTC -> UTC+7)', () => {
    it('formats UTC timestamps to Vietnam UTC+7 across midnight and start of day', () => {
      expect(formatVietnamDateTime('2026-11-26T17:30:00Z')).toBe('27/11/2026 00:30');
      expect(formatVietnamDateTimeWithSeconds('2026-11-26T17:30:09Z')).toBe('27/11/2026 00:30:09');
      expect(formatAsiaDate('2026-11-26T17:30:09Z', { includeSeconds: true })).toBe('27/11/2026 00:30:09');
      expect(formatVietnamDate('2026-11-26T17:30:00Z')).toBe('27/11/2026');

      expect(formatVietnamDateTime('2026-11-26T00:05:00Z')).toBe('26/11/2026 07:05');
      expect(formatVietnamDate('2026-11-26T00:05:00Z')).toBe('26/11/2026');
    });

    it('formats Date instances and returns safe fallback for invalid Date', () => {
      expect(formatVietnamDateTime(new Date('2026-11-26T17:30:00Z'))).toBe('27/11/2026 00:30');
      expect(formatVietnamDate(new Date('2026-11-26T17:30:00Z'))).toBe('27/11/2026');
      expect(formatVietnamDateTime(new Date('invalid'), '—')).toBe('—');
      expect(formatVietnamDateTimeWithSeconds(new Date('invalid'), '—')).toBe('—');
      expect(formatVietnamDate(new Date('invalid'))).toBe('');
      expect(formatVietnameseDateInput('26112026')).toBe('26/11/2026');
    });

    it('returns safe fallback and never Invalid Date for empty or malformed inputs', () => {
      const invalidInputs: (string | null | undefined)[] = [null, undefined, '', '   ', 'not-a-date'];

      for (const input of invalidInputs) {
        expect(formatVietnamDate(input)).toBe('');
        expect(formatVietnamDate(input, '—')).toBe('—');
        expect(formatVietnamDateTime(input)).toBe('');
        expect(formatVietnamDateTime(input, '—')).toBe('—');
        expect(formatVietnamDateTimeWithSeconds(input, '—')).toBe('—');
        expect(formatVietnamDateTime(input)).not.toContain('Invalid Date');
        expect(formatVietnamDateTimeWithSeconds(input)).not.toContain('Invalid Date');
      }
    });
  });

  describe('parseVietnamDateTimeToIso & formatVietnamDateTimeLocalInput (UTC+7 <-> UTC ISO)', () => {
    it('converts UTC+7 dd/MM/yyyy HH:mm and yyyy-MM-ddTHH:mm inputs to UTC ISO strings ending in Z', () => {
      expect(parseVietnamDateTimeToIso('07/12/2026 14:30')).toBe('2026-12-07T07:30:00.000Z');
      expect(parseVietnamDateTimeToIso('2026-12-07T14:30')).toBe('2026-12-07T07:30:00.000Z');
      expect(parseVietnamDateTimeToIso('08/12/2026 00:15')).toBe('2026-12-07T17:15:00.000Z');
      expect(parseVietnamDateTimeToIso('29/02/2024 07:00')?.endsWith('Z')).toBe(true);
      expect(parseVietnamDateTimeToIso('29/02/2024 07:00')).toBe('2024-02-29T00:00:00.000Z');
    });

    it('rejects invalid calendar dates, out-of-range times, and empty inputs', () => {
      expect(parseVietnamDateTimeToIso('31/02/2026 10:00')).toBeNull();
      expect(parseVietnamDateTimeToIso('07/12/2026 24:00')).toBeNull();
      expect(parseVietnamDateTimeToIso('07/12/2026 12:60')).toBeNull();
      expect(parseVietnamDateTimeToIso('2026-12-07T25:00')).toBeNull();
      expect(parseVietnamDateTimeToIso('')).toBeNull();
      expect(parseVietnamDateTimeToIso('   ')).toBeNull();
      expect(parseVietnamDateTimeToIso(null)).toBeNull();
      expect(parseVietnamDateTimeToIso(undefined)).toBeNull();
    });

    it('formats UTC instants to Vietnam UTC+7 yyyy-MM-ddTHH:mm for local datetime controls', () => {
      expect(formatVietnamDateTimeLocalInput('2026-12-07T07:30:00Z')).toBe('2026-12-07T14:30');
      expect(formatVietnamDateTimeLocalInput('2026-12-07T17:15:00Z')).toBe('2026-12-08T00:15');
      expect(formatVietnamDateTimeLocalInput('')).toBe('');
      expect(formatVietnamDateTimeLocalInput('invalid')).toBe('');
      expect(formatVietnamDateTimeLocalInput(null)).toBe('');
    });
  });
});
