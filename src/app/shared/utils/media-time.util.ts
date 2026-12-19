/**
 * Định dạng mốc thời gian (giây) trong video/khung hình sang chuỗi `mm:ss` (làm tròn xuống).
 * Giá trị rỗng, không hữu hạn hoặc âm trả về `'—'` để không bịa dữ liệu (C-03).
 */
export function formatMediaTimestamp(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}
