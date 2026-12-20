export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const statusTone = (status: string): StatusTone => {
  const value = (status || '').toUpperCase().replace(/[\s_-]/g, '');
  if (
    [
      'READY',
      'HEALTHY',
      'AVAILABLE',
      'ACCEPTED',
      'COMPLETED',
      'FINISHED',
      'CONSUMED',
      'FEASIBLE',
      'PASS',
      'PASSED',
      'ELIGIBLE',
      'ASSIGNED',
      'RESOLVED',
      'CLOSED',
      'CONFIRMED',
      'APPROVED',
      'ACTIVE',
    ].includes(value)
  ) {
    return 'success';
  }
  if (
    [
      'WARNING',
      'POSTPONED',
      'RESERVED',
      'PENDINGACCEPTANCE',
      'INREVIEW',
      'UNDERREVIEW',
      'PENDINGVERIFICATION',
      'ACKNOWLEDGED',
    ].includes(value)
  ) {
    return 'warning';
  }
  if (
    [
      'CRITICAL',
      'NOTREADY',
      'INCOMPLETE',
      'FAIL',
      'FAILED',
      'UNAVAILABLE',
      'EMERGENCY',
      'EXPIRED',
      'NOTELIGIBLE',
      'INELIGIBLE',
      'SUSPENDED',
      'REJECTED',
      'DISMISSED',
      'LOCKED',
      'LOST',
    ].includes(value)
  ) {
    return 'danger';
  }
  if (
    [
      'INPROGRESS',
      'PREPARING',
      'EVALUATING',
      'PENDING',
      'DRAFT',
      'OPEN',
      'QUEUED',
      'PROCESSING',
    ].includes(value)
  ) {
    return 'info';
  }
  return 'neutral';
};

/**
 * Từ điển chuẩn hóa trạng thái tiếng Việt thống nhất toàn hệ thống (Single Source of Truth).
 */
const VIETNAMESE_STATUS_MAP: Readonly<Record<string, string>> = {
  // PreMissionAssessment State Machine
  EVALUATING: 'Đang đánh giá',
  READY: 'Sẵn sàng',
  NOTREADY: 'Chưa sẵn sàng',
  NOT_READY: 'Chưa sẵn sàng',
  INCOMPLETE: 'Chưa sẵn sàng',
  COMPLETED: 'Hoàn thành',
  FINISHED: 'Hoàn thành',
  CONSUMED: 'Đã tạo nhiệm vụ',
  CANCELLED: 'Đã hủy',
  CANCELED: 'Đã hủy',
  EXPIRED: 'Hết hạn',

  // Mission State Machine
  DRAFT: 'Bản nháp',
  PENDINGACCEPTANCE: 'Chờ tiếp nhận',
  PENDING_ACCEPTANCE: 'Chờ tiếp nhận',
  PREPARING: 'Đang chuẩn bị',
  POSTPONED: 'Tạm hoãn',
  CONFIRMED: 'Đã xác nhận',
  INPROGRESS: 'Đang thực hiện',
  IN_PROGRESS: 'Đang thực hiện',
  SUSPENDED: 'Tạm dừng',

  // Drone Operational & Health Statuses
  INUSE: 'Đang bay',
  IN_USE: 'Đang bay',
  RESERVED: 'Đã giữ chỗ',
  MAINTENANCE: 'Bảo trì',
  LOST: 'Mất tín hiệu',
  WARNING: 'Cảnh báo',
  CRITICAL: 'Lỗi nghiêm trọng',
  UNKNOWN: 'Chưa kiểm định',

  // User Statuses
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Tạm ngưng',
  LOCKED: 'Đã khóa',

  // MaintenanceTicket State Machine
  OPEN: 'Đang mở',
  ASSIGNED: 'Đã phân công',
  PENDINGVERIFICATION: 'Chờ xác minh',
  PENDING_VERIFICATION: 'Chờ xác minh',
  CLOSED: 'Đã đóng',
  RESOLVED: 'Đã xử lý',

  // DetectedAnomaly State Machine
  PENDING: 'Chờ duyệt',
  INREVIEW: 'Đang thẩm định',
  IN_REVIEW: 'Đang thẩm định',
  UNDERREVIEW: 'Đang thẩm định',
  UNDER_REVIEW: 'Đang thẩm định',
  APPROVED: 'Đã xác nhận',
  REJECTED: 'Đã từ chối',
  DISMISSED: 'Đã từ chối',
  SUPERSEDED: 'Đã thay thế',

  // InspectionMedia & Review State Machine (BE InspectionMediaStates)
  QUEUED: 'Chờ xử lý',
  PROCESSING: 'Đang xử lý',
  FAILED: 'Không đạt',
  SKIPPED: 'Không phân tích AI',
  CLEAN: 'Không có bất thường',
  HASANOMALIES: 'Phát hiện bất thường',
  HAS_ANOMALIES: 'Phát hiện bất thường',
  PENDINGREVIEW: 'Chờ thẩm định',
  PENDING_REVIEW: 'Chờ thẩm định',

  // EmergencyAlert State Machine
  ACKNOWLEDGED: 'Đã tiếp nhận',

  // Binary readiness & technical checks
  PASS: 'Đạt',
  PASSED: 'Đạt',
  FEASIBLE: 'Đạt',
  HEALTHY: 'Đạt chuẩn',
  ELIGIBLE: 'Đạt',
  AVAILABLE: 'Sẵn sàng',
  FAIL: 'Không đạt',
  NOTELIGIBLE: 'Không đạt',
  NOT_ELIGIBLE: 'Không đạt',
  INELIGIBLE: 'Không đạt',
  REQUIRESINSPECTION: 'Cần kiểm định',
  REQUIRES_INSPECTION: 'Cần kiểm định',
  DEGRADED: 'Suy giảm',
  UNAVAILABLE: 'Không sẵn sàng',
};

export const statusLabel = (status: string): string => {
  if (!status) return '';
  const key = status.trim().toUpperCase().replace(/[\s-]/g, '_');
  const compactKey = key.replace(/_/g, '');
  if (VIETNAMESE_STATUS_MAP[key]) return VIETNAMESE_STATUS_MAP[key];
  if (VIETNAMESE_STATUS_MAP[compactKey]) return VIETNAMESE_STATUS_MAP[compactKey];
  return status;
};

/**
 * Class Tailwind chỉ đổi màu chữ trạng thái (không viền màu, đạt độ tương phản WCAG AA).
 */
/**
 * Màu trạng thái khiếm khuyết: "Đã xác nhận" là lỗi thật đang chờ xử lý (navy), chưa phải xong việc;
 * chỉ đã khắc phục / đã đóng mới xanh lá. Trạng thái khác dùng bảng màu chung.
 */
export const defectStatusColorClass = (status: string): string => {
  const compact = (status || '').trim().toUpperCase().replace(/[\s_-]/g, '');
  if (['CONFIRMED', 'APPROVED', 'ACCEPTED'].includes(compact)) return 'text-[#1d4f91] font-semibold';
  return statusColorClass(status);
};

export const statusColorClass = (status: string): string => {
  const compact = (status || '').trim().toUpperCase().replace(/[\s_-]/g, '');

  if (
    [
      'READY',
      'PASS',
      'PASSED',
      'FEASIBLE',
      'HEALTHY',
      'AVAILABLE',
      'ELIGIBLE',
      'CONFIRMED',
      'APPROVED',
      'ACCEPTED',
      'RESOLVED',
      'CLOSED',
      'ACTIVE',
    ].includes(compact)
  ) {
    return 'text-[#15803d] font-semibold';
  }

  if (
    [
      'NOTREADY',
      'INCOMPLETE',
      'FAIL',
      'FAILED',
      'NOTELIGIBLE',
      'INELIGIBLE',
      'UNAVAILABLE',
      'REJECTED',
      'DISMISSED',
      'CRITICAL',
      'EMERGENCY',
      'SUSPENDED',
      'LOCKED',
      'LOST',
    ].includes(compact)
  ) {
    return 'text-rose-600 font-medium';
  }

  if (['CANCELLED', 'CANCELED'].includes(compact)) {
    return 'text-red-500 font-medium';
  }

  if (
    [
      'EXPIRED',
      'WARNING',
      'MAINTENANCE',
      'POSTPONED',
      'RESERVED',
      'PENDINGACCEPTANCE',
      'INREVIEW',
      'UNDERREVIEW',
      'PENDINGVERIFICATION',
      'ACKNOWLEDGED',
      'INACTIVE',
      'REQUIRESINSPECTION',
      'DEGRADED',
    ].includes(compact)
  ) {
    return 'text-amber-700 font-medium';
  }

  if (
    [
      'EVALUATING',
      'INPROGRESS',
      'INUSE',
      'PREPARING',
      'PENDING',
      'DRAFT',
      'OPEN',
      'QUEUED',
      'PROCESSING',
      'ASSIGNED',
    ].includes(compact)
  ) {
    return 'text-sky-600 font-medium';
  }

  if (['COMPLETED', 'FINISHED'].includes(compact)) {
    return 'text-[#15803d] font-semibold';
  }

  if (['CONSUMED', 'UNKNOWN'].includes(compact)) {
    return 'text-slate-600 font-medium';
  }

  return 'text-slate-600 font-medium';
};

const DEFECT_CATEGORY_LABELS: Readonly<Record<string, string>> = {
  BIRD_NEST: 'Tổ chim',
  BROKEN_INSULATOR: 'Vỡ bát cách điện',
  BROKEN_STRAND: 'Đứt sợi dây dẫn',
  CORROSION: 'Ăn mòn kim loại',
  CRACKED_INSULATOR: 'Nứt cách điện',
  INSULATOR_CRACK: 'Nứt bát cách điện',
  FLASHOVER: 'Phóng điện bề mặt',
  FOREIGN_OBJECT: 'Vật thể lạ',
  HOTSPOT: 'Điểm phát nhiệt',
  VEGETATION: 'Cây cối vi phạm hành lang',
  DAMAGED_CONDUCTOR: 'Hư hỏng dây dẫn',
  LEANING_TOWER: 'Nghiêng cột',
  LOOSE_FITTING: 'Lỏng phụ kiện',
  INSULATOR_CONTAMINATION: 'Bẩn cách điện',
  OTHER: 'Khiếm khuyết khác',
};

const MEDIA_SERVER_STATUS_LABELS: Readonly<Record<string, string>> = {
  PENDING: 'Chưa có kết quả AI',
  PENDINGREVIEW: 'Chờ thẩm định',
  QUEUED: 'Đang chờ xử lý',
  PROCESSING: 'Đang phân tích AI',
  RUNNING: 'Đang phân tích AI',
  COMPLETED: 'Đã phân tích xong',
  FAILED: 'Phân tích lỗi',
  SKIPPED: 'Không phân tích AI',
  CLEAN: 'Không có bất thường',
  HASANOMALIES: 'Phát hiện bất thường',
  CONFIRMED: 'Đã thẩm định',
  APPROVED: 'Đã thẩm định',
  REJECTED: 'Đã thẩm định',
};

/** Chuẩn hóa tên loại khiếm khuyết tiếng Việt từ BE `categoryName` hoặc `categoryCode`; tuyệt đối không in thô mã ASCII. */
export const defectCategoryLabel = (
  categoryName?: string | null,
  categoryCode?: string | null,
): string => {
  const cleanName = (categoryName ?? '').trim();
  const normalizedCode = (categoryCode ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const normalizedNameKey = cleanName.toUpperCase().replace(/[\s-]+/g, '_');
  if (cleanName && !DEFECT_CATEGORY_LABELS[normalizedNameKey]) {
    return cleanName;
  }
  if (normalizedCode && DEFECT_CATEGORY_LABELS[normalizedCode]) {
    return DEFECT_CATEGORY_LABELS[normalizedCode];
  }
  if (cleanName && DEFECT_CATEGORY_LABELS[normalizedNameKey]) {
    return DEFECT_CATEGORY_LABELS[normalizedNameKey];
  }
  if (normalizedCode) return 'Khiếm khuyết khác';
  return '—';
};

/** Dịch trạng thái xử lý/thẩm định tệp của máy chủ sang tiếng Việt, không bao giờ in thô mã BE. */
export const mediaServerStatusLabel = (status?: string | null): string => {
  const raw = (status ?? '').trim();
  if (!raw) return '—';
  const compact = raw.toUpperCase().replace(/[\s_-]+/g, '');
  return MEDIA_SERVER_STATUS_LABELS[compact] ?? 'Trạng thái khác';
};

/** Chuẩn hóa nhãn mức độ ưu tiên tiếng Việt thống nhất toàn hệ thống. */
export const priorityLabel = (priority?: string | null): string => {
  const trimmed = (priority ?? '').trim();
  if (!trimmed) return '—';
  const key = trimmed.toUpperCase();
  if (key === 'EMERGENCY' || key === 'CRITICAL') return 'Khẩn cấp';
  if (key === 'HIGH') return 'Cao';
  if (key === 'MEDIUM') return 'Trung bình';
  if (key === 'LOW') return 'Thấp';
  return 'Bình thường';
};

/** Class Tailwind chỉ đổi màu chữ cho mức độ ưu tiên (không viền màu, chuẩn WCAG AA). */
export const priorityColorClass = (priority?: string | null): string => {
  const trimmed = (priority ?? '').trim();
  if (!trimmed) return 'text-slate-500 font-medium';
  const key = trimmed.toUpperCase();
  if (key === 'EMERGENCY' || key === 'CRITICAL') return 'text-rose-600 font-medium';
  if (key === 'HIGH') return 'text-amber-700 font-medium';
  if (key === 'MEDIUM') return 'text-sky-600 font-medium';
  if (key === 'LOW') return 'text-slate-500 font-medium';
  return 'text-slate-600 font-medium';
};

/**
 * Nhãn trạng thái thẩm định phát hiện / khiếm khuyết dùng chung (Single Source of Truth).
 * Khớp `audit-presentation.ts`: Pending / InReview / UnderReview / PendingReview → "Chờ thẩm định".
 * Không ảnh hưởng `statusLabel('PENDING')` ("Chờ duyệt") của báo cáo hiện trường hay luồng khác.
 */
export const detectionStatusLabel = (
  status?: string | null,
  superseded = false,
): string => {
  if (superseded) return 'Đã thay thế';
  const raw = (status ?? '').trim();
  const key = raw.toLowerCase().replace(/[\s_-]/g, '');
  if (!key || key === 'unknown') return '—';
  if (key === 'superseded') return 'Đã thay thế';
  if (key === 'confirmed' || key === 'approved' || key === 'accepted') return 'Đã xác nhận';
  if (key === 'rejected' || key === 'dismissed') return 'Đã từ chối';
  if (key === 'resolved' || key === 'closed') return 'Đã khắc phục';
  if (key === 'pending' || key === 'inreview' || key === 'underreview' || key === 'pendingreview') {
    return 'Chờ thẩm định';
  }
  return statusLabel(raw);
};

/** Bảng nhãn vai trò tiếng Việt dùng chung toàn hệ thống (FE-REQ-256 / D1). */
export const ROLE_LABELS_VI: Readonly<
  Record<'SystemAdmin' | 'Manager' | 'Inspector' | 'Analyst' | 'Technician', string>
> = {
  SystemAdmin: 'Quản trị hệ thống',
  Manager: 'Quản lý vận hành',
  Inspector: 'Kiểm tra viên',
  Analyst: 'Chuyên viên phân tích',
  Technician: 'Kỹ thuật viên',
};

/** Chuẩn hóa nhãn vai trò người dùng / nhân sự sang tiếng Việt thống nhất (Single Source of Truth). */
export const roleLabelVietnamese = (role?: string | null): string => {
  const key = (role ?? '').toString().trim().toUpperCase().replace(/[\s_-]/g, '');
  if (key === 'ADMIN' || key === 'SYSTEMADMIN' || key === 'ADMINISTRATOR') return ROLE_LABELS_VI.SystemAdmin;
  if (key === 'MANAGER' || key === 'SUPERVISOR') return ROLE_LABELS_VI.Manager;
  if (key === 'INSPECTOR' || key === 'PILOT' || key === 'COPILOT' || key === 'OBSERVER') return ROLE_LABELS_VI.Inspector;
  if (key === 'ANALYST') return ROLE_LABELS_VI.Analyst;
  if (key === 'TECHNICIAN' || key === 'MAINTENANCETECHNICIAN') return ROLE_LABELS_VI.Technician;
  if (key === 'SYSTEM') return 'Hệ thống';
  if (key === 'UNKNOWN' || !key) return 'Thiếu dữ liệu';
  return 'Người dùng';
};
