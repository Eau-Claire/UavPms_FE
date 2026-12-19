/** Các thao tác chuyển trạng thái nhiệm vụ cần hỏi lại người dùng trước khi gọi API (tránh bấm nhầm). */
export type MissionConfirmKey =
  | 'accept'
  | 'checkIn'
  | 'start'
  | 'complete'
  | 'confirmDraft'
  | 'resume'
  | 'approveDetection'
  | 'rejectDetection';

export interface MissionConfirmCopy {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly tone: 'primary' | 'danger';
}

export const MISSION_CONFIRMATIONS: Record<MissionConfirmKey, MissionConfirmCopy> = {
  accept: {
    title: 'Xác nhận nhận nhiệm vụ',
    message: 'Bạn xác nhận nhận nhiệm vụ này và sẽ có mặt đúng kế hoạch?',
    confirmLabel: 'Xác nhận nhận nhiệm vụ',
    tone: 'primary',
  },
  checkIn: {
    title: 'Check-in tại điểm bay',
    message:
      'Hệ thống sẽ đối chiếu vị trí GPS của bạn với cột điện số 1. Xác nhận bạn đang ở điểm bay để check-in?',
    confirmLabel: 'Check-in',
    tone: 'primary',
  },
  start: {
    title: 'Bắt đầu nhiệm vụ',
    message: 'Chuyển nhiệm vụ sang trạng thái "Đang thực hiện"?',
    confirmLabel: 'Bắt đầu nhiệm vụ',
    tone: 'primary',
  },
  complete: {
    title: 'Hoàn thành nhiệm vụ',
    message:
      'Hoàn thành nhiệm vụ? Sau khi hoàn thành, bạn sẽ không thể tải thêm ảnh/video của nhiệm vụ này.',
    confirmLabel: 'Hoàn thành nhiệm vụ',
    tone: 'primary',
  },
  confirmDraft: {
    title: 'Xác nhận & gửi tiếp nhận',
    message: 'Xác nhận nhiệm vụ và gửi thông báo tiếp nhận tới các thành viên được phân công?',
    confirmLabel: 'Xác nhận & Gửi tiếp nhận',
    tone: 'primary',
  },
  resume: {
    title: 'Khôi phục bay',
    message: 'Khôi phục nhiệm vụ đang tạm dừng và cho phép tiếp tục thực hiện?',
    confirmLabel: 'Khôi phục bay',
    tone: 'primary',
  },
  approveDetection: {
    title: 'Xác nhận khiếm khuyết',
    message:
      'Xác nhận phát hiện này là khiếm khuyết thật? Quyết định sẽ được ghi nhận vào kết quả thẩm định.',
    confirmLabel: 'Xác nhận',
    tone: 'primary',
  },
  rejectDetection: {
    title: 'Từ chối phát hiện',
    message: 'Từ chối phát hiện này của AI? Quyết định sẽ được ghi nhận vào kết quả thẩm định.',
    confirmLabel: 'Từ chối',
    tone: 'danger',
  },
};
