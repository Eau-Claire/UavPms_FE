import { InspectionProjectStatus } from '../../../models/projects.models';

type Tone = 'success' | 'info' | 'neutral' | 'warning';

interface StatusView {
  readonly label: string;
  readonly tone: Tone;
}

/** Nhãn tiếng Việt + màu ngữ nghĩa (UI_DESIGN_TOKENS §7: chữ màu, không pill). */
const PROJECT_STATUS_VIEW: Readonly<Record<InspectionProjectStatus, StatusView>> = {
  Draft: { label: 'Bản nháp', tone: 'neutral' },
  Active: { label: 'Đang triển khai', tone: 'info' },
  Completed: { label: 'Hoàn thành', tone: 'success' },
  Cancelled: { label: 'Đã hủy', tone: 'neutral' },
};

export const PROJECT_STATUSES: readonly InspectionProjectStatus[] = ['Draft', 'Active', 'Completed', 'Cancelled'];

const isKnownStatus = (status: string): status is InspectionProjectStatus => status in PROJECT_STATUS_VIEW;

/** Trạng thái lạ/thiếu hiển thị nguyên văn hoặc `—`, không đoán. */
export const projectStatusLabel = (status: string): string => {
  if (isKnownStatus(status)) return PROJECT_STATUS_VIEW[status].label;
  return status || '—';
};

export const projectStatusToneClass = (status: string): string => {
  if (!isKnownStatus(status)) return 'app-badge tone-neutral';
  return `app-badge tone-${PROJECT_STATUS_VIEW[status].tone}`;
};

/** Sửa thông tin/phạm vi chỉ khi chưa đóng (BE trả `409 INVALID_PROJECT_STATE` nếu sai vòng đời). */
export const canEditProject = (status: string): boolean => status === 'Draft' || status === 'Active';
export const canActivateProject = (status: string): boolean => status === 'Draft';
export const canCompleteProject = (status: string): boolean => status === 'Active';
export const canCancelProject = (status: string): boolean => status === 'Draft' || status === 'Active';
