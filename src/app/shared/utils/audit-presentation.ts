import type { AuditRecord } from '../../models/audit.models';
import { asRecord, readFirstString, readOptionalString, readString } from './payload-parse.util';

const WINDOW_MS = 2_000;
const EF_CHANGES = new Set(['added', 'modified']);
const normalize = (key: string): string => key.toLowerCase().replace(/[^a-z0-9]/g, '');
const tableKey = (value: string): string => normalize(value.replace(/^(?:dbo|public)\./i, ''));

const ACTIONS = new Map(Object.entries({
  add: 'Tạo mới', added: 'Tạo mới', create: 'Tạo mới', created: 'Tạo mới',
  modify: 'Cập nhật', modified: 'Cập nhật', update: 'Cập nhật', updated: 'Cập nhật',
  delete: 'Xóa', deleted: 'Xóa', remove: 'Xóa', removed: 'Xóa', evaluating: 'Đang đánh giá',
  projectcreated: 'Tạo đợt kiểm tra', projectupdated: 'Cập nhật đợt kiểm tra',
  projecttowersupdated: 'Cập nhật vị trí cột trong đợt', projectactivated: 'Kích hoạt đợt kiểm tra',
  projectcompleted: 'Hoàn thành đợt kiểm tra', projectcancelled: 'Hủy đợt kiểm tra',
  missioncreated: 'Tạo nhiệm vụ', missioncreatedfromassessment: 'Tạo nhiệm vụ từ hồ sơ tiền bay',
  missiondraftsaved: 'Lưu nháp nhiệm vụ', missiondraftupdated: 'Cập nhật nhiệm vụ nháp',
  missiondispatched: 'Điều phối nhiệm vụ', missiondispatchedfromdraft: 'Điều phối nhiệm vụ nháp',
  missionscopechanged: 'Đổi phạm vi nhiệm vụ', missionassetschanged: 'Cập nhật tài sản kiểm tra',
  missionassignmentadded: 'Thêm thành viên', missionassignmentremoved: 'Gỡ thành viên',
  assignmentaccepted: 'Xác nhận tiếp nhận', assignmentpostponed: 'Hoãn tiếp nhận',
  assignmentreassigned: 'Đổi người được giao', droneassigned: 'Giao thiết bị UAV',
  missionconfirmed: 'Xác nhận nhiệm vụ', missionready: 'Đủ điều kiện bắt đầu',
  missionstarted: 'Bắt đầu nhiệm vụ', missioncompleted: 'Hoàn thành nhiệm vụ',
  missionsuspended: 'Tạm dừng nhiệm vụ', missionresumed: 'Tiếp tục nhiệm vụ',
  missionpostponed: 'Hoãn nhiệm vụ', missioncancelled: 'Hủy nhiệm vụ',
  missionreminder: 'Gửi nhắc nhở tiếp nhận', missionpriorityupdated: 'Đổi ưu tiên nhiệm vụ',
  checkin: 'Điểm danh', targetinspected: 'Ghi nhận đã kiểm tra', targetskipped: 'Ghi nhận bỏ qua',
  flightloguploaded: 'Tải nhật ký chuyến bay', detectionapproved: 'Xác nhận khiếm khuyết',
  detectionrejected: 'Từ chối khiếm khuyết', incidentreported: 'Báo cáo sự cố',
  assessmentcreated: 'Tạo hồ sơ tiền bay', assessmentevaluated: 'Đánh giá hồ sơ tiền bay',
  assessmentexpired: 'Hết hạn hồ sơ tiền bay', assessmentrescheduled: 'Đổi lịch dự kiến',
  assessmentmarkedcompleted: 'Hoàn tất hồ sơ tiền bay', assessmentcancelled: 'Hủy hồ sơ tiền bay',
  mediamarkedclean: 'Đánh dấu đạt', markclean: 'Đánh dấu đạt', markedclean: 'Đánh dấu đạt',
  ticketcreated: 'Tạo phiếu', ticketassigned: 'Giao phiếu', ticketclosed: 'Đóng phiếu',
  ticketcancelled: 'Hủy phiếu', ticketduedateextended: 'Gia hạn phiếu',
  ticketreturnedforrework: 'Trả phiếu để sửa lại',
  flightcontrollerpaired: 'Ghép bộ điều khiển bay', flightcontrollerunpaired: 'Hủy ghép bộ điều khiển bay',
  inspectionsubmitted: 'Gửi kết quả kiểm tra kỹ thuật',
}));

const TABLES = new Map(Object.entries({
  missions: 'Nhiệm vụ bay', mission: 'Nhiệm vụ bay', missionassignments: 'Phân công nhiệm vụ',
  missionassets: 'Vị trí kiểm tra', missioncheckins: 'Điểm danh nhiệm vụ', missionspans: 'Khoảng cột trong nhiệm vụ',
  missionflightlogs: 'Nhật ký chuyến bay', inspectionmedia: 'Tư liệu kiểm tra', inspectionmedias: 'Tư liệu kiểm tra',
  usergeographicscopes: 'Phân quyền khu vực', geographicscopes: 'Phân quyền khu vực',
  maintenancetickets: 'Phiếu bảo trì', maintenanceticket: 'Phiếu bảo trì',
  maintenanceticketreworks: 'Lần trả sửa lại', maintenanceevidences: 'Minh chứng bảo trì',
  users: 'Người dùng', user: 'Người dùng', roles: 'Vai trò', userroles: 'Vai trò người dùng',
  inspectionprojects: 'Đợt kiểm tra', inspectionprojecttowers: 'Vị trí cột thuộc đợt kiểm tra',
  premissionassessments: 'Hồ sơ tiền bay', premissionassessmentassets: 'Vị trí cột trong hồ sơ tiền bay',
  detectedanomalies: 'Khiếm khuyết', anomalies: 'Khiếm khuyết', defectcategories: 'Loại khiếm khuyết',
  towers: 'Vị trí cột', spans: 'Khoảng cột', transmissionlines: 'Đường dây',
  regions: 'Khu vực', drones: 'Thiết bị UAV', uavs: 'Thiết bị UAV',
  droneflightcontrollers: 'Bộ điều khiển bay', dronetechnicalinspections: 'Kiểm tra kỹ thuật UAV',
  systemsettings: 'Cấu hình hệ thống', refreshtokens: 'Phiên đăng nhập', trusteddevices: 'Thiết bị tin cậy',
  notifications: 'Thông báo', reports: 'Báo cáo', reportsnapshots: 'Bản chốt báo cáo',
  incidentreports: 'Báo cáo sự cố', resourcebookings: 'Đặt trước nguồn lực',
}));

interface StateNames {
  readonly fields: readonly string[];
  readonly labels: Readonly<Record<string, string>>;
  readonly numeric?: readonly string[];
}

const missionStates: StateNames = {
  fields: ['status'], numeric: ['draft', 'pendingacceptance', 'confirmed', 'ready', 'inprogress', 'suspended', 'postponed', 'completed', 'cancelled'],
  labels: { draft: 'Bản nháp', pendingacceptance: 'Chờ tiếp nhận', confirmed: 'Đã xác nhận', ready: 'Sẵn sàng', inprogress: 'Đang thực hiện', suspended: 'Tạm dừng', postponed: 'Đã hoãn', completed: 'Hoàn thành', cancelled: 'Đã hủy' },
};
const anomalyStates: StateNames = {
  fields: ['validationstatus', 'status'], numeric: ['pending', 'confirmed', 'rejected', 'resolved', 'inreview'],
  labels: { pending: 'Chờ thẩm định', inreview: 'Đang thẩm định', confirmed: 'Đã xác nhận', rejected: 'Đã từ chối', resolved: 'Đã xử lý' },
};
const ticketStates: StateNames = {
  fields: ['status'], numeric: ['open', 'assigned', 'inprogress', 'pendingverification', 'closed', 'cancelled'],
  labels: { open: 'Mở', assigned: 'Đã giao', inprogress: 'Đang xử lý', pendingverification: 'Chờ nghiệm thu', closed: 'Đã đóng', cancelled: 'Đã hủy' },
};
const uavStates: StateNames = {
  fields: ['operationalstatus', 'status'], numeric: ['available', 'reserved', 'inuse', 'maintenance', 'unavailable', 'lost'],
  labels: { available: 'Sẵn sàng', reserved: 'Đã đặt trước', inuse: 'Đang sử dụng', maintenance: 'Đang bảo trì', unavailable: 'Ngừng hoạt động', lost: 'Thất lạc' },
};
const activeStates: StateNames = {
  fields: ['isactive'], labels: { true: 'Hoạt động', false: 'Ngừng hoạt động' },
};
const STATES = new Map(Object.entries<StateNames>({
  missions: missionStates, mission: missionStates,
  detectedanomalies: anomalyStates, anomalies: anomalyStates,
  maintenancetickets: ticketStates, maintenanceticket: ticketStates,
  drones: uavStates, uavs: uavStates,
  transmissionlines: activeStates, towers: activeStates, spans: activeStates, regions: activeStates,
  inspectionprojects: {
    fields: ['status'], numeric: ['draft', 'active', 'completed', 'cancelled'],
    labels: { draft: 'Bản nháp', active: 'Đang triển khai', completed: 'Hoàn thành', cancelled: 'Đã hủy' },
  },
  premissionassessments: {
    fields: ['status'], numeric: ['evaluating', 'ready', 'notready', 'expired', 'completed', 'cancelled'],
    labels: { evaluating: 'Đang đánh giá', ready: 'Đạt', notready: 'Không đạt', expired: 'Hết hạn', completed: 'Hoàn thành', cancelled: 'Đã hủy' },
  },
}));

const CODE_FIELDS = new Map(Object.entries({
  inspectionprojects: ['projectcode', 'code'], missions: ['missioncode', 'code'], mission: ['missioncode', 'code'],
  maintenancetickets: ['ticketcode', 'code'], maintenanceticket: ['ticketcode', 'code'],
  premissionassessments: ['assessmentcode', 'premissionassessmentcode', 'code'],
  towers: ['towercode', 'code'], transmissionlines: ['linecode', 'code'], spans: ['spancode', 'code'],
  drones: ['dronecode', 'code'], uavs: ['dronecode', 'code'],
  regions: ['regioncode', 'code'], users: ['email'], user: ['email'],
}));
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i;
const UUID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const REASON_FIELDS = ['earlyclosereason', 'cancellationreason', 'cancelreason', 'reworkreason', 'rejectionreason', 'reason'];
const SENSITIVE_REASON = /@|https?:|\b(?:password|secret|token|bearer|otp|api[_ -]?key|stack\s*trace)\b|\b(?:\d{1,3}\.){3}\d{1,3}\b|\d{7}|[\r\n<>]/i;

type AuditChange = Pick<AuditRecord, 'userId' | 'tableName' | 'recordId' | 'createdAt' | 'actionType' | 'oldValues' | 'newValues'>;

export function auditActionLabel(value: string): string {
  return ACTIONS.get(normalize(value)) ?? 'Thao tác khác';
}

export function auditTableLabel(value: string): string {
  return TABLES.get(tableKey(value)) ?? 'Đối tượng khác';
}

export function hideDashboardAuditTable(value: string): boolean {
  return /^(?:dbo|public)?refreshtokens?$/.test(normalize(value));
}

/** The payload is data, never UI copy. Null/invalid/array values have nothing safe to interpret. */
export function parseAuditValues(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return {};
    return asRecord(parsed) ?? {};
  } catch {
    return {};
  }
}

const fieldsOf = (raw: string | null): Map<string, unknown> =>
  new Map(Object.entries(parseAuditValues(raw)).map(([key, value]) => [normalize(key), value]));

function stateLabel(config: StateNames | undefined, fields: ReadonlyMap<string, unknown>): string {
  if (!config) return '';
  for (const key of config.fields) {
    const raw = fields.get(key);
    const value = typeof raw === 'number' ? config.numeric?.[raw] : String(raw ?? '').trim();
    const status = value ? normalize(value) : '';
    if (status && Object.hasOwn(config.labels, status)) return config.labels[status];
  }
  return '';
}

function safeCode(key: string, candidates: readonly ReadonlyMap<string, unknown>[]): string {
  for (const candidate of candidates) {
    for (const field of CODE_FIELDS.get(key) ?? []) {
      const raw = candidate.get(field);
      if (typeof raw !== 'string') continue;
      const value = raw.trim();
      if (field === 'email' && EMAIL.test(value)) return value;
      if (field !== 'email' && /^[A-Z0-9][A-Z0-9_:-]{1,95}$/i.test(value) && !UUID.test(value)) return value;
    }
  }
  return '';
}

function safeReason(fields: ReadonlyMap<string, unknown>): string {
  for (const key of REASON_FIELDS) {
    const raw = fields.get(key);
    if (typeof raw !== 'string' || SENSITIVE_REASON.test(raw)) continue;
    const reason = raw.trim();
    if (reason && reason.length <= 200) return reason;
  }
  return '';
}

export function auditChangeSummary(row: AuditChange, forExport = false): string {
  const key = tableKey(row.tableName);
  const previous = fieldsOf(row.oldValues);
  const current = fieldsOf(row.newValues);
  const object = auditTableLabel(row.tableName);
  const userRow = key === 'users' || key === 'user';
  const code = forExport && userRow ? '' : safeCode(key, [current, previous]);
  const subject = code ? `${object} ${code}` : object;
  const before = stateLabel(STATES.get(key), previous);
  const after = stateLabel(STATES.get(key), current);
  const change = before && after && before !== after ? `${before} → ${after}` : after || before;
  const detail = change || auditActionLabel(row.actionType);
  // Free-text reasons are useful on screen, but never export arbitrary user input.
  const reason = forExport ? '' : safeReason(current) || safeReason(previous);
  return reason ? `${subject}: ${detail}. Lý do: ${reason}` : `${subject}: ${detail}`;
}

function matchesEf(change: AuditChange, ef: AuditChange): boolean {
  return EF_CHANGES.has(normalize(ef.actionType))
    && change.recordId === ef.recordId
    && tableKey(change.tableName) === tableKey(ef.tableName)
    && !(change.userId && ef.userId && change.userId !== ef.userId);
}

function isBusiness(row: AuditChange): boolean {
  const action = normalize(row.actionType);
  return !!row.recordId.trim() && !!tableKey(row.tableName)
    && !EF_CHANGES.has(action) && action !== 'deleted' && ACTIONS.has(action);
}

function nearestEf<T extends AuditChange>(change: T, page: readonly T[], used: ReadonlySet<number>): number {
  const timestamp = Date.parse(change.createdAt);
  if (!Number.isFinite(timestamp)) return -1;
  const candidates = page.flatMap((ef, index) => {
    if (used.has(index) || !matchesEf(change, ef)) return [];
    const distance = Math.abs(Date.parse(ef.createdAt) - timestamp);
    return distance <= WINDOW_MS ? [{ index, distance }] : [];
  }).sort((a, b) => a.distance - b.distance);
  if (!candidates.length || candidates[0].distance === candidates[1]?.distance) return -1;
  return candidates[0].index;
}

function mergeFields(business: string | null, ef: string | null): string {
  return JSON.stringify(Object.fromEntries([...fieldsOf(ef), ...fieldsOf(business)]));
}

export function mergeAuditPage<T extends AuditChange>(rows: readonly T[]): readonly T[] {
  const used = new Set<number>();
  const updates = new Map<number, T>();
  rows.forEach((row, index) => {
    if (!isBusiness(row)) return;
    const match = nearestEf(row, rows, used);
    if (match < 0) return;
    const ef = rows[match];
    const distance = Math.abs(Date.parse(row.createdAt) - Date.parse(ef.createdAt));
    const ambiguous = rows.some((other) => other !== row && isBusiness(other) && matchesEf(other, ef)
      && Math.abs(Date.parse(other.createdAt) - Date.parse(ef.createdAt)) <= distance);
    if (ambiguous) return;
    used.add(match);
    updates.set(index, {
      ...row,
      oldValues: mergeFields(row.oldValues, rows[match].oldValues),
      newValues: mergeFields(row.newValues, rows[match].newValues),
    });
  });
  return rows.flatMap((row, index) => used.has(index) ? [] : [updates.get(index) ?? row]);
}

export function normalizeAuditRecord(value: unknown): AuditRecord {
  const source = asRecord(value);
  return {
    id: readString(source, 'id'),
    userId: readOptionalString(source, 'userId'),
    operatorEmail: readFirstString(source, ['operatorEmail', 'userEmail', 'email']),
    tableName: readFirstString(source, ['tableName', 'table', 'entity', 'resource']),
    recordId: readFirstString(source, ['recordId', 'entityId']),
    actionType: readFirstString(source, ['actionType', 'action']),
    oldValues: readOptionalString(source, 'oldValues'),
    newValues: readOptionalString(source, 'newValues'),
    ipAddress: readString(source, 'ipAddress'),
    userAgent: readString(source, 'userAgent'),
    createdAt: readString(source, 'createdAt'),
  };
}
