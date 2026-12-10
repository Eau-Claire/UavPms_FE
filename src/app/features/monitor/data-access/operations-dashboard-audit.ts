import { DashboardRow } from './operations-dashboard-api';
import { textOf } from './operations-dashboard-metrics';

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const actions = new Map<string, string>([
  ['add', 'Tạo mới'], ['added', 'Tạo mới'], ['create', 'Tạo mới'], ['created', 'Tạo mới'],
  ['update', 'Cập nhật'], ['updated', 'Cập nhật'], ['modified', 'Cập nhật'], ['modify', 'Cập nhật'],
  ['delete', 'Xóa'], ['deleted', 'Xóa'], ['remove', 'Xóa'], ['removed', 'Xóa'],
  ['mediamarkedclean', 'Đánh dấu đạt'], ['markclean', 'Đánh dấu đạt'], ['markedclean', 'Đánh dấu đạt'],
  ['ticketcreated', 'Tạo phiếu'], ['ticketassigned', 'Giao phiếu'], ['ticketclosed', 'Đóng phiếu'],
  ['ticketcancelled', 'Hủy phiếu'], ['ticketduedateextended', 'Gia hạn phiếu'],
  ['ticketreturnedforrework', 'Trả phiếu để sửa lại'], ['assessmentexpired', 'Hết hạn kiểm tra tiền bay'],
  ['flightcontrollerpaired', 'Ghép bộ điều khiển bay'], ['flightcontrollerunpaired', 'Hủy ghép bộ điều khiển bay'],
  ['inspectionsubmitted', 'Gửi kết quả kiểm tra kỹ thuật'],
]);
const objects = new Map<string, string>([
  ['missions', 'Nhiệm vụ bay'], ['mission', 'Nhiệm vụ bay'],
  ['inspectionmedia', 'Tư liệu kiểm tra'], ['inspectionmedias', 'Tư liệu kiểm tra'],
  ['usergeographicscopes', 'Phân quyền khu vực'], ['geographicscopes', 'Phân quyền khu vực'],
  ['maintenancetickets', 'Phiếu bảo trì'], ['maintenanceticket', 'Phiếu bảo trì'],
  ['users', 'Người dùng'], ['user', 'Người dùng'], ['roles', 'Vai trò'], ['userroles', 'Vai trò người dùng'],
  ['inspectionprojects', 'Đợt kiểm tra'], ['premissionassessments', 'Hồ sơ tiền bay'],
  ['detectedanomalies', 'Khiếm khuyết'], ['anomalies', 'Khiếm khuyết'], ['defectcategories', 'Loại khiếm khuyết'],
  ['towers', 'Vị trí cột'], ['spans', 'Khoảng cột'], ['transmissionlines', 'Đường dây'],
  ['regions', 'Khu vực'], ['drones', 'Thiết bị UAV'], ['uavs', 'Thiết bị UAV'],
  ['droneflightcontrollers', 'Bộ điều khiển bay'], ['dronetechnicalinspections', 'Kiểm tra kỹ thuật UAV'],
  ['systemsettings', 'Cấu hình hệ thống'],
]);

export const showAuditRow = (row: DashboardRow): boolean =>
  !/^(?:dbo|public)?refreshtokens?$/.test(normalize(textOf(row, 'tableName')));

export function auditLabel(row: DashboardRow, field: 'actionType' | 'tableName'): string {
  const raw = textOf(row, field);
  if (!raw) return '—';
  const labels = field === 'actionType' ? actions : objects;
  return labels.get(normalize(raw)) ?? raw;
}
