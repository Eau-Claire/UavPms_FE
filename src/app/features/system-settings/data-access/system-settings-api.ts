import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import {
  SystemSettingCategory,
  SystemSettingDataType,
  SystemSettingItem,
} from '../../../models/system-settings.models';
import { asRecord, readArray, readFirstString } from '../../../shared/utils';

export type SystemSettingGroup = 'ALL' | 'CheckIn' | 'PreMission' | 'Hangfire' | 'UploadSession' | 'DroneAi';

export interface SystemSettingViewItem extends SystemSettingItem {
  readonly group: Exclude<SystemSettingGroup, 'ALL'>;
  readonly groupLabel: string;
  readonly unit: string;
}

export const SYSTEM_SETTING_GROUP_LABELS: Readonly<Record<Exclude<SystemSettingGroup, 'ALL'>, string>> = {
  CheckIn: 'Check-in GPS',
  PreMission: 'Ngưỡng kiểm tra tiền bay',
  Hangfire: 'Nhắc hạn tự động',
  UploadSession: 'Tải tệp & Phiên',
  DroneAi: 'UAV & Phân tích AI',
};

interface CanonicalSettingMeta {
  readonly group: Exclude<SystemSettingGroup, 'ALL'>;
  readonly unit: string;
  readonly dataType: SystemSettingDataType;
  readonly category: SystemSettingCategory;
  readonly description: string;
}

const CANONICAL_SETTING_META: Readonly<Record<string, CanonicalSettingMeta>> = {
  otpexpiryminutes: {
    group: 'UploadSession',
    unit: 'phút',
    dataType: 'Int',
    category: 'Otp',
    description: 'Thời gian hiệu lực mã OTP (1–60 phút)',
  },
  otpcooldownseconds: {
    group: 'UploadSession',
    unit: 'giây',
    dataType: 'Int',
    category: 'Otp',
    description: 'Thời gian chờ gửi lại mã OTP (1–3600 giây)',
  },
  otpmaxattempts: {
    group: 'UploadSession',
    unit: 'lần',
    dataType: 'Int',
    category: 'Otp',
    description: 'Số lần nhập sai OTP tối đa (1–20 lần)',
  },
  authaccesstokenexpiryminutes: {
    group: 'UploadSession',
    unit: 'phút',
    dataType: 'Int',
    category: 'Auth',
    description: 'Thời gian hiệu lực của Access Token (1–1440 phút)',
  },
  authrefreshtokenexpirydays: {
    group: 'UploadSession',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Auth',
    description: 'Thời gian hiệu lực của Refresh Token (1–90 ngày)',
  },
  authdevicetrustdays: {
    group: 'UploadSession',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Auth',
    description: 'Số ngày tin cậy thiết bị (1–365 ngày)',
  },
  authstepuptokenexpiryminutes: {
    group: 'UploadSession',
    unit: 'phút',
    dataType: 'Int',
    category: 'Auth',
    description: 'Thời gian hiệu lực Step-Up Token (1–60 phút)',
  },
  authverificationtokenexpiryminutes: {
    group: 'UploadSession',
    unit: 'phút',
    dataType: 'Int',
    category: 'Auth',
    description: 'Thời gian hiệu lực Verification Token (1–1440 phút)',
  },
  aicriticalscorethreshold: {
    group: 'DroneAi',
    unit: 'điểm',
    dataType: 'Int',
    category: 'AI',
    description: 'Ngưỡng điểm AI mức khẩn cấp (0–100 điểm)',
  },
  aihighscorethreshold: {
    group: 'DroneAi',
    unit: 'điểm',
    dataType: 'Int',
    category: 'AI',
    description: 'Ngưỡng điểm AI mức cao (0–100 điểm)',
  },
  aimediumscorethreshold: {
    group: 'DroneAi',
    unit: 'điểm',
    dataType: 'Int',
    category: 'AI',
    description: 'Ngưỡng điểm AI mức trung bình (0–100 điểm)',
  },
  aiemergencyweight: {
    group: 'DroneAi',
    unit: 'điểm',
    dataType: 'Int',
    category: 'AI',
    description: 'Trọng số lớp khẩn cấp khi chấm điểm AI (0–100 điểm)',
  },
  aimaxconfidenceweight: {
    group: 'DroneAi',
    unit: 'điểm',
    dataType: 'Int',
    category: 'AI',
    description: 'Trọng số độ tin cậy cực đại khi chấm điểm AI (0–100 điểm)',
  },
  aitimeoutseconds: {
    group: 'DroneAi',
    unit: 'giây',
    dataType: 'Int',
    category: 'AI',
    description: 'Thời gian chờ tối đa cho 1 yêu cầu AI (1–3600 giây)',
  },
  airuntimeoutminutes: {
    group: 'DroneAi',
    unit: 'phút',
    dataType: 'Int',
    category: 'AI',
    description: 'Thời gian chờ tối đa cho 1 phiên chạy AI (1–1440 phút)',
  },
  dronecriticalbatterythreshold: {
    group: 'DroneAi',
    unit: '%',
    dataType: 'Double',
    category: 'Drone',
    description: 'Ngưỡng pin UAV nguy kịch (0–100%)',
  },
  dronewarningbatterythreshold: {
    group: 'DroneAi',
    unit: '%',
    dataType: 'Double',
    category: 'Drone',
    description: 'Ngưỡng pin UAV cảnh báo (0–100%)',
  },
  droneminrflinkthreshold: {
    group: 'DroneAi',
    unit: '%',
    dataType: 'Double',
    category: 'Drone',
    description: 'Ngưỡng chất lượng liên kết RF tối thiểu (0–100%)',
  },
  droneinspectionvaliditydays: {
    group: 'DroneAi',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Drone',
    description: 'Hiệu lực kiểm tra kỹ thuật UAV (1–3650 ngày)',
  },
  assessmentvalidityhours: {
    group: 'PreMission',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Hiệu lực hồ sơ tiền bay (1–168 giờ)',
  },
  assessmentmaxwindmeterspersecond: {
    group: 'PreMission',
    unit: 'm/s',
    dataType: 'Double',
    category: 'Mission',
    description: 'Tốc độ gió tối đa cho phép khi đánh giá tiền bay (>0 đến 60 m/s)',
  },
  assessmentaveragespeedkmh: {
    group: 'PreMission',
    unit: 'km/h',
    dataType: 'Double',
    category: 'Mission',
    description: 'Tốc độ bay trung bình để ước lượng hành trình (>0 đến 200 km/h)',
  },
  assessmentreservebatterypercent: {
    group: 'PreMission',
    unit: '%',
    dataType: 'Double',
    category: 'Mission',
    description: 'Tỷ lệ pin dự phòng khi đánh giá tiền bay (>0% và <100%)',
  },
  assessmentinspectionminutespertower: {
    group: 'PreMission',
    unit: 'phút',
    dataType: 'Double',
    category: 'Mission',
    description: 'Thời gian kiểm tra trung bình mỗi vị trí cột (>0 đến 600 phút)',
  },
  assessmentmaxsplitflights: {
    group: 'PreMission',
    unit: 'chuyến',
    dataType: 'Int',
    category: 'Mission',
    description: 'Số chuyến bay tách tối đa trong hồ sơ tiền bay (1–20 chuyến)',
  },
  assessmentfallbacktowerspacingkm: {
    group: 'PreMission',
    unit: 'km',
    dataType: 'Double',
    category: 'Mission',
    description: 'Khoảng cách cột dự phòng khi thiếu tọa độ (>0 đến 10 km)',
  },
  scheduledefaultplanneddurationhours: {
    group: 'PreMission',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời lượng bay dự kiến mặc định của lịch bay (1–24 giờ)',
  },
  mediamaxuploadsizemb: {
    group: 'UploadSession',
    unit: 'MB',
    dataType: 'Int',
    category: 'AI',
    description: 'Dung lượng tối đa mỗi tệp media tải lên (1–50 MB)',
  },
  missionconfirmationdeadlinehours: {
    group: 'CheckIn',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời hạn xác nhận mặc định sau khi giao nhiệm vụ (1–720 giờ)',
  },
  missionstarttoleranceminutes: {
    group: 'CheckIn',
    unit: 'phút',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian cho phép bắt đầu nhiệm vụ trước giờ dự kiến (0–1440 phút)',
  },
  missioncheckingeofenceradiusmeters: {
    group: 'CheckIn',
    unit: 'm',
    dataType: 'Double',
    category: 'Mission',
    description: 'Bán kính GPS Check-in cho phép tại cột điện (>0 đến 10000 m)',
  },
  maintenanceemergencysladays: {
    group: 'Hangfire',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Mission',
    description: 'SLA xử lý phiếu bảo trì khẩn cấp (1–365 ngày)',
  },
  maintenancestandardsladays: {
    group: 'Hangfire',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Mission',
    description: 'SLA xử lý phiếu bảo trì thông thường (1–365 ngày)',
  },
  defectothernormalriskscore: {
    group: 'DroneAi',
    unit: '',
    dataType: 'Double',
    category: 'AI',
    description: 'Điểm rủi ro mặc định cho khiếm khuyết khác mức thường (0–1)',
  },
  defectotheremergencyriskscore: {
    group: 'DroneAi',
    unit: '',
    dataType: 'Double',
    category: 'AI',
    description: 'Điểm rủi ro mặc định cho khiếm khuyết khác mức khẩn cấp (0–1)',
  },
  remindercheckinupcomingminutes: {
    group: 'Hangfire',
    unit: 'phút',
    dataType: 'Int',
    category: 'Mission',
    description: 'Nhắc trước khi sắp đến hạn Check-in (1–1440 phút)',
  },
  remindercheckinoverdueminutes: {
    group: 'Hangfire',
    unit: 'phút',
    dataType: 'Int',
    category: 'Mission',
    description: 'Mốc cảnh báo quá hạn Check-in hiện trường (1–1440 phút)',
  },
  remindermissionoverdueminutes: {
    group: 'Hangfire',
    unit: 'phút',
    dataType: 'Int',
    category: 'Mission',
    description: 'Mốc cảnh báo nhiệm vụ quá hạn (1–1440 phút)',
  },
  reminderemergencyreviewminutes: {
    group: 'Hangfire',
    unit: 'phút',
    dataType: 'Int',
    category: 'AI',
    description: 'Mốc nhắc duyệt khiếm khuyết khẩn cấp quá hạn (1–1440 phút)',
  },
  remindermaintenanceduehours: {
    group: 'Hangfire',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian nhắc trước hạn phiếu bảo trì thông thường (1–720 giờ)',
  },
  remindermaintenanceemergencyduehours: {
    group: 'Hangfire',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian nhắc trước hạn phiếu bảo trì khẩn cấp (1–720 giờ)',
  },
  remindermaintenanceverificationdays: {
    group: 'Hangfire',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời hạn xác minh nghiệm thu phiếu bảo trì (1–30 ngày)',
  },
};

interface NumericDomainRule {
  readonly integer?: boolean;
  readonly min: number;
  readonly max: number;
  readonly minExclusive?: boolean;
  readonly maxExclusive?: boolean;
  readonly unit: string;
}

const NUMERIC_DOMAIN_RULES: Readonly<Record<string, NumericDomainRule>> = {
  otpexpiryminutes: { integer: true, min: 1, max: 60, unit: 'phút' },
  otpcooldownseconds: { integer: true, min: 1, max: 3600, unit: 'giây' },
  otpmaxattempts: { integer: true, min: 1, max: 20, unit: 'lần' },
  authaccesstokenexpiryminutes: { integer: true, min: 1, max: 1440, unit: 'phút' },
  authrefreshtokenexpirydays: { integer: true, min: 1, max: 90, unit: 'ngày' },
  authdevicetrustdays: { integer: true, min: 1, max: 365, unit: 'ngày' },
  authstepuptokenexpiryminutes: { integer: true, min: 1, max: 60, unit: 'phút' },
  authverificationtokenexpiryminutes: { integer: true, min: 1, max: 1440, unit: 'phút' },
  aicriticalscorethreshold: { integer: true, min: 0, max: 100, unit: 'điểm' },
  aihighscorethreshold: { integer: true, min: 0, max: 100, unit: 'điểm' },
  aimediumscorethreshold: { integer: true, min: 0, max: 100, unit: 'điểm' },
  aiemergencyweight: { integer: true, min: 0, max: 100, unit: 'điểm' },
  aimaxconfidenceweight: { integer: true, min: 0, max: 100, unit: 'điểm' },
  aitimeoutseconds: { integer: true, min: 1, max: 3600, unit: 'giây' },
  airuntimeoutminutes: { integer: true, min: 1, max: 1440, unit: 'phút' },
  dronecriticalbatterythreshold: { min: 0, max: 100, unit: '%' },
  dronewarningbatterythreshold: { min: 0, max: 100, unit: '%' },
  droneminrflinkthreshold: { min: 0, max: 100, unit: '%' },
  droneinspectionvaliditydays: { integer: true, min: 1, max: 3650, unit: 'ngày' },
  assessmentvalidityhours: { integer: true, min: 1, max: 168, unit: 'giờ' },
  assessmentmaxwindmeterspersecond: { min: 0, max: 60, minExclusive: true, unit: 'm/s' },
  assessmentaveragespeedkmh: { min: 0, max: 200, minExclusive: true, unit: 'km/h' },
  assessmentreservebatterypercent: { min: 0, max: 100, minExclusive: true, maxExclusive: true, unit: '%' },
  assessmentinspectionminutespertower: { min: 0, max: 600, minExclusive: true, unit: 'phút' },
  assessmentmaxsplitflights: { integer: true, min: 1, max: 20, unit: 'chuyến' },
  assessmentfallbacktowerspacingkm: { min: 0, max: 10, minExclusive: true, unit: 'km' },
  scheduledefaultplanneddurationhours: { integer: true, min: 1, max: 24, unit: 'giờ' },
  mediamaxuploadsizemb: { integer: true, min: 1, max: 50, unit: 'MB' },
  missionconfirmationdeadlinehours: { integer: true, min: 1, max: 720, unit: 'giờ' },
  missionstarttoleranceminutes: { integer: true, min: 0, max: 1440, unit: 'phút' },
  missioncheckingeofenceradiusmeters: { min: 0, max: 10000, minExclusive: true, unit: 'm' },
  maintenanceemergencysladays: { integer: true, min: 1, max: 365, unit: 'ngày' },
  maintenancestandardsladays: { integer: true, min: 1, max: 365, unit: 'ngày' },
  defectothernormalriskscore: { min: 0, max: 1, unit: '' },
  defectotheremergencyriskscore: { min: 0, max: 1, unit: '' },
  remindercheckinupcomingminutes: { integer: true, min: 1, max: 1440, unit: 'phút' },
  remindercheckinoverdueminutes: { integer: true, min: 1, max: 1440, unit: 'phút' },
  remindermissionoverdueminutes: { integer: true, min: 1, max: 1440, unit: 'phút' },
  reminderemergencyreviewminutes: { integer: true, min: 1, max: 1440, unit: 'phút' },
  remindermaintenanceduehours: { integer: true, min: 1, max: 720, unit: 'giờ' },
  remindermaintenanceemergencyduehours: { integer: true, min: 1, max: 720, unit: 'giờ' },
  remindermaintenanceverificationdays: { integer: true, min: 1, max: 30, unit: 'ngày' },
};

// Che kín hoàn toàn thông tin nhạy cảm nội bộ và mã bypass bị cấm theo C-03.
const INTERNAL_SECRET_KEY_PATTERN =
  /password|secret|privatekey|apikey|accesskey|connectionstring|signingkey|bypasscode|smtp.*(pass|key|user)|redis.*pass|rabbitmq.*pass/i;

const VALID_CATEGORIES = new Set<SystemSettingCategory>(['AI', 'Drone', 'Auth', 'Otp', 'Mission']);
const VALID_DATA_TYPES = new Set<SystemSettingDataType>(['String', 'Int', 'Double', 'Boolean']);

@Injectable({ providedIn: 'root' })
export class SystemSettingsApi {
  private readonly http = inject(HttpClient);
  private readonly primaryUrl = `${environment.apiBaseUrl}/system-settings`;
  private readonly legacyUrl = `${environment.apiBaseUrl}/system/settings`;

  /** Lấy danh sách cấu hình hệ thống từ Backend và lọc bỏ secret nội bộ. */
  getAll(): Observable<readonly SystemSettingViewItem[]> {
    return this.http.get<unknown>(this.primaryUrl).pipe(
      // Chỉ thử route cũ /system/settings khi BE trả 404; giữ nguyên mọi lỗi 401/403/5xx để UI báo thật.
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.get<unknown>(this.legacyUrl);
        }
        return throwError(() => err);
      }),
      map((response) => normalizeSettingsList(unwrapApiData<unknown>(response))),
    );
  }

  /** Cập nhật giá trị cấu hình hệ thống qua Backend API thật. */
  update(key: string, value: string): Observable<SystemSettingViewItem | null> {
    const encodedKey = encodeURIComponent(key);
    return this.http.put<unknown>(`${this.primaryUrl}/${encodedKey}`, { value }).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.put<unknown>(`${this.legacyUrl}/${encodedKey}`, { value });
        }
        return throwError(() => err);
      }),
      map((response) => normalizeSingleSetting(unwrapApiData<unknown>(response))),
    );
  }
}

export function isInternalSecretSettingKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  const compact = trimmed.replace(/[:_\-\s]/g, '');
  return INTERNAL_SECRET_KEY_PATTERN.test(trimmed) || INTERNAL_SECRET_KEY_PATTERN.test(compact);
}

export function mf01SettingBounds(key: string): string {
  if (key === 'Assessment:ValidityHours') return '1–168 giờ';
  if (key === 'Assessment:ReserveBatteryPercent') return 'Lớn hơn 0% và nhỏ hơn 100%';
  return '';
}

export function validateSystemSettingValue(
  item: Pick<SystemSettingItem, 'key' | 'dataType'>,
  rawValue: string,
): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed && item.dataType !== 'String') {
    return `Vui lòng nhập giá trị cho tham số ${item.key}.`;
  }
  if (item.dataType === 'Boolean') {
    const lower = trimmed.toLowerCase();
    if (lower !== 'true' && lower !== 'false') {
      return `Tham số ${item.key} chỉ chấp nhận true hoặc false.`;
    }
    return null;
  }

  const numericValue = Number(trimmed);
  if (item.key === 'Assessment:ValidityHours') {
    const validHours = /^[+-]?\d+$/.test(trimmed) && numericValue >= 1 && numericValue <= 168;
    return validHours ? null : 'Hiệu lực hồ sơ tiền bay phải là số nguyên từ 1 đến 168 giờ.';
  }
  if (item.key === 'Assessment:ReserveBatteryPercent') {
    const isDecimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed);
    const validPercent = isDecimal && numericValue > 0 && numericValue < 100;
    return validPercent ? null : 'Pin dự phòng tiền bay phải lớn hơn 0% và nhỏ hơn 100%.';
  }

  const fullKey = normalizeSettingKey(item.key);

  if (item.dataType === 'Int' || item.dataType === 'Double') {
    const num = Number(trimmed);
    if (!trimmed || !Number.isFinite(num)) {
      return `Tham số ${item.key} yêu cầu giá trị số hợp lệ.`;
    }
    if (item.dataType === 'Int' && !Number.isInteger(num)) {
      return `Tham số ${item.key} yêu cầu số nguyên.`;
    }
    return validateNumericDomainBounds(fullKey, item.key, num);
  }

  return null;
}

function validateNumericDomainBounds(
  fullKey: string,
  displayKey: string,
  num: number,
): string | null {
  const rule = NUMERIC_DOMAIN_RULES[fullKey];
  if (!rule) return null;
  if (rule.integer && !Number.isInteger(num)) {
    return `Tham số ${displayKey} yêu cầu số nguyên.`;
  }
  const lowOk = rule.minExclusive ? num > rule.min : num >= rule.min;
  const highOk = rule.maxExclusive ? num < rule.max : num <= rule.max;
  if (!lowOk || !highOk) {
    const unitSuffix = rule.unit ? ` ${rule.unit}` : '';
    const minOp = rule.minExclusive ? '>' : '≥';
    const maxOp = rule.maxExclusive ? '<' : '≤';
    return `Tham số ${displayKey} phải thỏa ${minOp} ${rule.min}${unitSuffix} và ${maxOp} ${rule.max}${unitSuffix}.`;
  }
  return null;
}

function normalizeSettingKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function normalizeSettingSuffix(key: string): string {
  const colonIdx = key.indexOf(':');
  const target = colonIdx >= 0 ? key.slice(colonIdx + 1) : key;
  return normalizeSettingKey(target);
}

function findCanonicalMeta(key: string): CanonicalSettingMeta | null {
  const fullKey = normalizeSettingKey(key);
  if (CANONICAL_SETTING_META[fullKey]) {
    return CANONICAL_SETTING_META[fullKey];
  }
  const suffixKey = normalizeSettingSuffix(key);
  return CANONICAL_SETTING_META[suffixKey] ?? null;
}

function resolveSettingGroup(
  key: string,
  category: SystemSettingCategory,
  meta: CanonicalSettingMeta | null,
): Exclude<SystemSettingGroup, 'ALL'> {
  if (meta) return meta.group;
  const norm = normalizeSettingKey(key);
  if (norm.includes('checkin')) return 'CheckIn';
  if (norm.includes('premission') || norm.includes('wind')) return 'PreMission';
  if (norm.includes('hangfire') || norm.includes('remind') || norm.includes('overdue') || norm.includes('retention')) {
    return 'Hangfire';
  }
  if (
    category === 'Auth' ||
    category === 'Otp' ||
    norm.includes('upload') ||
    norm.includes('maxsize') ||
    norm.includes('token') ||
    norm.includes('session')
  ) {
    return 'UploadSession';
  }
  return 'DroneAi';
}

function extractSettingsArray(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  const record = asRecord(data);
  if (!record) return [];
  const candidates = ['items', 'settings', 'results', 'records', 'data', 'Items', 'Settings', 'Results', 'Records', 'Data'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) return readArray(record[key]);
  }
  return [];
}

function normalizeSettingsList(data: unknown): readonly SystemSettingViewItem[] {
  const rawItems = extractSettingsArray(data);
  const result: SystemSettingViewItem[] = [];
  for (const rawItem of rawItems) {
    const normalized = normalizeSingleSetting(rawItem);
    if (normalized) {
      result.push(normalized);
    }
  }
  return result;
}

function normalizeSingleSetting(rawItem: unknown): SystemSettingViewItem | null {
  const source = asRecord(rawItem);
  if (!source) return null;

  const key = readFirstString(source, ['key', 'Key', 'settingKey', 'SettingKey']);
  if (!key || isInternalSecretSettingKey(key)) return null;

  const meta = findCanonicalMeta(key);
  const rawValue = source['value'] ?? source['Value'];
  const value = rawValue !== undefined && rawValue !== null ? String(rawValue) : '';
  const rawCategory = readFirstString(source, ['category', 'Category']) as SystemSettingCategory;
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : (meta?.category ?? 'Mission');
  const rawDataType = readFirstString(source, ['dataType', 'DataType', 'type', 'Type']) as SystemSettingDataType;
  const dataType = VALID_DATA_TYPES.has(rawDataType) ? rawDataType : (meta?.dataType ?? 'String');
  const group = resolveSettingGroup(key, category, meta);

  return {
    id: readFirstString(source, ['id', 'Id'], key),
    key,
    value,
    description: meta?.description || readFirstString(source, ['description', 'Description']) || '',
    category,
    dataType,
    group,
    groupLabel: SYSTEM_SETTING_GROUP_LABELS[group],
    unit: readFirstString(source, ['unit', 'Unit']) || meta?.unit || '',
  };
}
