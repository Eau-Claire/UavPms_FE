export type DateBoundary = 'start' | 'end';

interface CalendarDateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const VIETNAMESE_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
// `<input type="date">` luôn trả về yyyy-MM-dd.
const NATIVE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const VIETNAMESE_DATETIME_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/;
const ISO_LOCAL_DATETIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const MAX_DATE_DIGITS = 8;
const DAY_DIGITS_END = 2;
const MONTH_DIGITS_END = 4;
const MIN_MONTH = 1;
const MAX_MONTH = 12;
const MIN_DAY = 1;
const MAX_HOUR = 23;
const MAX_MINUTE = 59;
const MAX_SECOND = 59;
const END_OF_DAY_HOUR = 23;
const END_OF_DAY_MINUTE = 59;
const END_OF_DAY_SECOND = 59;
const END_OF_DAY_MS = 999;

// Việt Nam dùng cố định UTC+7 (Asia/Ho_Chi_Minh), không có giờ mùa hè (DST).
const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Tách và kiểm tra ngày lịch thật `dd/MM/yyyy`.
 * Đối chiếu ngược năm/tháng/ngày UTC để chặn JS tự cuộn ngày (vd: 31/02 -> 03/03).
 */
function parseVietnameseDateParts(input: string): CalendarDateParts | null {
  const trimmed = input.trim();
  const vietnameseMatch = VIETNAMESE_DATE_PATTERN.exec(trimmed);
  const nativeMatch = NATIVE_DATE_PATTERN.exec(trimmed);

  let day: number;
  let month: number;
  let year: number;
  if (vietnameseMatch) {
    day = Number(vietnameseMatch[1]);
    month = Number(vietnameseMatch[2]);
    year = Number(vietnameseMatch[3]);
  } else if (nativeMatch) {
    year = Number(nativeMatch[1]);
    month = Number(nativeMatch[2]);
    day = Number(nativeMatch[3]);
  } else {
    return null;
  }
  if (month < MIN_MONTH || month > MAX_MONTH || day < MIN_DAY) return null;

  const probe = new Date(Date.UTC(year, month - 1, day));
  const isRealCalendarDate =
    probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;

  return isRealCalendarDate ? { year, month, day } : null;
}

function parseTimestampMs(value: string | Date | null | undefined): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

/** Tự động chèn dấu `/` khi người dùng nhập chuỗi số thành dạng `dd/MM/yyyy`. */
export function formatVietnameseDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, MAX_DATE_DIGITS);
  if (digits.length <= DAY_DIGITS_END) return digits;
  if (digits.length <= MONTH_DIGITS_END) return `${digits.slice(0, DAY_DIGITS_END)}/${digits.slice(DAY_DIGITS_END)}`;
  return `${digits.slice(0, DAY_DIGITS_END)}/${digits.slice(DAY_DIGITS_END, MONTH_DIGITS_END)}/${digits.slice(MONTH_DIGITS_END)}`;
}

/**
 * Chuyển chuỗi ngày `dd/MM/yyyy` hoặc `yyyy-MM-dd` (từ `<input type="date">`) thành ISO-8601 UTC kết thúc bằng `Z`.
 * Dùng `'start'` cho `dateFrom` (00:00:00.000Z) và `'end'` cho `dateTo` (23:59:59.999Z).
 */
export function parseDateInputToIso(input: string | null | undefined, boundary: DateBoundary = 'start'): string | null {
  if (typeof input !== 'string') return null;
  const parts = parseVietnameseDateParts(input);
  if (!parts) return null;

  const timestamp =
    boundary === 'end'
      ? Date.UTC(parts.year, parts.month - 1, parts.day, END_OF_DAY_HOUR, END_OF_DAY_MINUTE, END_OF_DAY_SECOND, END_OF_DAY_MS)
      : Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0);

  return new Date(timestamp).toISOString();
}

/**
 * Định dạng mốc UTC sang `dd/MM/yyyy` theo `UTC+7`, độc lập múi giờ OS và không trả `"Invalid Date"`.
 */
export function formatVietnamDate(value: string | Date | null | undefined, fallback = ''): string {
  const timestampMs = parseTimestampMs(value);
  if (timestampMs === null) return fallback;

  const shifted = new Date(timestampMs + VIETNAM_UTC_OFFSET_MS);
  const day = padTwoDigits(shifted.getUTCDate());
  const month = padTwoDigits(shifted.getUTCMonth() + 1);
  return `${day}/${month}/${shifted.getUTCFullYear()}`;
}

/**
 * Định dạng mốc UTC sang `dd/MM/yyyy HH:mm` theo `UTC+7` (`Asia/Ho_Chi_Minh`).
 */
export function formatVietnamDateTime(value: string | Date | null | undefined, fallback = ''): string {
  const timestampMs = parseTimestampMs(value);
  if (timestampMs === null) return fallback;

  const shifted = new Date(timestampMs + VIETNAM_UTC_OFFSET_MS);
  const day = padTwoDigits(shifted.getUTCDate());
  const month = padTwoDigits(shifted.getUTCMonth() + 1);
  const hours = padTwoDigits(shifted.getUTCHours());
  const minutes = padTwoDigits(shifted.getUTCMinutes());
  return `${day}/${month}/${shifted.getUTCFullYear()} ${hours}:${minutes}`;
}

/**
 * Định dạng mốc UTC sang `dd/MM/yyyy HH:mm:ss` theo `UTC+7` (`Asia/Ho_Chi_Minh`).
 */
export function formatVietnamDateTimeWithSeconds(value: string | Date | null | undefined, fallback = ''): string {
  const timestampMs = parseTimestampMs(value);
  if (timestampMs === null) return fallback;

  const shifted = new Date(timestampMs + VIETNAM_UTC_OFFSET_MS);
  const day = padTwoDigits(shifted.getUTCDate());
  const month = padTwoDigits(shifted.getUTCMonth() + 1);
  const hours = padTwoDigits(shifted.getUTCHours());
  const minutes = padTwoDigits(shifted.getUTCMinutes());
  const seconds = padTwoDigits(shifted.getUTCSeconds());
  return `${day}/${month}/${shifted.getUTCFullYear()} ${hours}:${minutes}:${seconds}`;
}

interface CalendarDateTimeParts extends CalendarDateParts {
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

function parseVietnamDateTimeParts(input: string): CalendarDateTimeParts | null {
  const trimmed = input.trim();
  const vnMatch = VIETNAMESE_DATETIME_PATTERN.exec(trimmed);
  const isoMatch = ISO_LOCAL_DATETIME_PATTERN.exec(trimmed);

  let year: number;
  let month: number;
  let day: number;
  let hour: number;
  let minute: number;
  let second = 0;

  if (vnMatch) {
    day = Number(vnMatch[1]);
    month = Number(vnMatch[2]);
    year = Number(vnMatch[3]);
    hour = Number(vnMatch[4]);
    minute = Number(vnMatch[5]);
  } else if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
    hour = Number(isoMatch[4]);
    minute = Number(isoMatch[5]);
    second = isoMatch[6] ? Number(isoMatch[6]) : 0;
  } else {
    return null;
  }

  if (month < MIN_MONTH || month > MAX_MONTH || day < MIN_DAY) return null;
  if (hour < 0 || hour > MAX_HOUR || minute < 0 || minute > MAX_MINUTE || second < 0 || second > MAX_SECOND) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  const isRealCalendarDate =
    probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
  if (!isRealCalendarDate) return null;

  return { year, month, day, hour, minute, second };
}

/**
 * Chuyển chuỗi ngày giờ UTC+7 (`dd/MM/yyyy HH:mm` hoặc `yyyy-MM-ddTHH:mm`) thành UTC ISO-8601 kết thúc bằng `Z`.
 */
export function parseVietnamDateTimeToIso(input: string | null | undefined): string | null {
  if (typeof input !== 'string') return null;
  const parts = parseVietnamDateTimeParts(input);
  if (!parts) return null;

  const vnAsUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, 0);
  return new Date(vnAsUtcMs - VIETNAM_UTC_OFFSET_MS).toISOString();
}

/**
 * Định dạng mốc UTC sang `yyyy-MM-ddTHH:mm` theo `UTC+7` cho input ngày giờ nội bộ.
 */
export function formatVietnamDateTimeLocalInput(value: string | Date | null | undefined): string {
  const timestampMs = parseTimestampMs(value);
  if (timestampMs === null) return '';

  const shifted = new Date(timestampMs + VIETNAM_UTC_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = padTwoDigits(shifted.getUTCMonth() + 1);
  const day = padTwoDigits(shifted.getUTCDate());
  const hours = padTwoDigits(shifted.getUTCHours());
  const minutes = padTwoDigits(shifted.getUTCMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}
