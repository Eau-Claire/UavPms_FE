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
  PreMission: 'Ngưỡng Pre-Mission',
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
  assessmentvalidityhours: {
    group: 'PreMission',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Hiệu lực hồ sơ tiền bay từ 1 đến 168 giờ',
  },
  assessmentreservebatterypercent: {
    group: 'PreMission',
    unit: '%',
    dataType: 'Double',
    category: 'Mission',
    description: 'Tỷ lệ pin dự phòng khi đánh giá tiền bay',
  },
  checkinradiusmeters: {
    group: 'CheckIn',
    unit: 'm',
    dataType: 'Int',
    category: 'Mission',
    description: 'Bán kính GPS Check-in cho phép tại cột điện số 1',
  },
  missionstarttoleranceminutes: {
    group: 'CheckIn',
    unit: 'phút',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian cho phép bắt đầu nhiệm vụ trước giờ dự kiến',
  },
  missionconfirmationdeadlinehours: {
    group: 'CheckIn',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời hạn xác nhận mặc định sau khi giao nhiệm vụ',
  },
  premissionmaxvaliditydays: {
    group: 'PreMission',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời hạn hiệu lực tối đa của hồ sơ đánh giá tiền nhiệm vụ',
  },
  premissionvaliditydays: {
    group: 'PreMission',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời hạn hiệu lực tối đa của hồ sơ đánh giá tiền nhiệm vụ',
  },
  premissionmaxwindspeedms: {
    group: 'PreMission',
    unit: 'm/s',
    dataType: 'Double',
    category: 'Mission',
    description: 'Tốc độ gió tối đa cho phép khi đánh giá tiền nhiệm vụ',
  },
  premissionminbatterypct: {
    group: 'PreMission',
    unit: '%',
    dataType: 'Double',
    category: 'Drone',
    description: 'Mức pin UAV tối thiểu cho phép thực hiện nhiệm vụ',
  },
  remindbeforeflightminutes: {
    group: 'Hangfire',
    unit: 'phút',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian nhắc trước giờ bay dự kiến',
  },
  checkinoverdueminutes: {
    group: 'Hangfire',
    unit: 'phút',
    dataType: 'Int',
    category: 'Mission',
    description: 'Mốc cảnh báo quá hạn Check-in hiện trường sau giờ bay dự kiến',
  },
  emergencyaireviewoverdueminutes: {
    group: 'Hangfire',
    unit: 'phút',
    dataType: 'Int',
    category: 'AI',
    description: 'Mốc nhắc duyệt khuyết tật khẩn cấp quá hạn',
  },
  inprogressoverduehours: {
    group: 'Hangfire',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian quá giờ kết thúc dự kiến (InProgress) để gửi cảnh báo Mức 1 nhắc đóng hoặc hủy nhiệm vụ',
  },
  maintenanceremindnormalhours: {
    group: 'Hangfire',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian nhắc trước hạn phiếu bảo trì thông thường',
  },
  maintenanceremindemergencyhours: {
    group: 'Hangfire',
    unit: 'giờ',
    dataType: 'Int',
    category: 'Mission',
    description: 'Thời gian nhắc trước hạn phiếu bảo trì khẩn cấp',
  },
  standalonemediaretentiondays: {
    group: 'Hangfire',
    unit: 'ngày',
    dataType: 'Int',
    category: 'AI',
    description: 'Thời gian lưu giữ tệp kiểm thử trước khi dọn tự động',
  },
  maximagesizemb: {
    group: 'UploadSession',
    unit: 'MB',
    dataType: 'Int',
    category: 'AI',
    description: 'Dung lượng tối đa cho phép mỗi tệp ảnh tải lên',
  },
  maxvideosizemb: {
    group: 'UploadSession',
    unit: 'MB',
    dataType: 'Int',
    category: 'AI',
    description: 'Dung lượng tối đa cho phép mỗi tệp video tải lên',
  },
  accesstokenexpiryminutes: {
    group: 'UploadSession',
    unit: 'phút',
    dataType: 'Int',
    category: 'Auth',
    description: 'Thời gian hiệu lực của Access Token',
  },
  refreshtokenexpirydays: {
    group: 'UploadSession',
    unit: 'ngày',
    dataType: 'Int',
    category: 'Auth',
    description: 'Thời gian hiệu lực của Refresh Token',
  },
};

const POSITIVE_DURATION_KEYS = new Set([
  'remindbeforeflightminutes',
  'checkinoverdueminutes',
  'emergencyaireviewoverdueminutes',
  'inprogressoverduehours',
  'maintenanceremindnormalhours',
  'maintenanceremindemergencyhours',
  'standalonemediaretentiondays',
  'accesstokenexpiryminutes',
  'refreshtokenexpirydays',
  'stepuptokenexpiryminutes',
  'verificationtokenexpiryminutes',
  'devicetrustdays',
  'expiryminutes',
  'cooldownseconds',
]);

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

  const suffixKey = normalizeSettingSuffix(item.key);
  const fullKey = normalizeSettingKey(item.key);
  const isPreMissionValidity =
    suffixKey === 'premissionmaxvaliditydays' ||
    suffixKey === 'premissionvaliditydays' ||
    (fullKey.includes('premission') && fullKey.includes('validity'));

  if (item.dataType === 'Int' || item.dataType === 'Double' || isPreMissionValidity) {
    const num = Number(trimmed);
    if (!trimmed || !Number.isFinite(num)) {
      return `Tham số ${item.key} yêu cầu giá trị số hợp lệ.`;
    }
    if (item.dataType === 'Int' && !Number.isInteger(num)) {
      return `Tham số ${item.key} yêu cầu số nguyên.`;
    }
    return validateNumericDomainBounds(suffixKey, isPreMissionValidity, num);
  }

  return null;
}

function validateNumericDomainBounds(
  suffixKey: string,
  isPreMissionValidity: boolean,
  num: number,
): string | null {
  if (isPreMissionValidity) {
    if (!Number.isInteger(num) || num < 1 || num > 7) {
      return 'Hiệu lực đánh giá tiền nhiệm vụ phải là số nguyên từ 1 đến tối đa 7 ngày.';
    }
    return null;
  }
  if (suffixKey === 'checkinradiusmeters' && num <= 0) {
    return 'Bán kính Check-in GPS phải lớn hơn 0 mét.';
  }
  if (suffixKey === 'premissionmaxwindspeedms' && num <= 0) {
    return 'Tốc độ gió tối đa phải lớn hơn 0 m/s.';
  }
  if (suffixKey === 'premissionminbatterypct' && (num <= 0 || num > 100)) {
    return 'Mức pin tối thiểu phải nằm trong khoảng từ 1 đến 100%.';
  }
  if (suffixKey === 'maximagesizemb' && (num <= 0 || num > 20)) {
    return 'Giới hạn tệp ảnh phải lớn hơn 0 và không vượt quá 20 MB.';
  }
  if (suffixKey === 'maxvideosizemb' && (num <= 0 || num > 200)) {
    return 'Giới hạn tệp video phải lớn hơn 0 và không vượt quá 200 MB.';
  }
  if (POSITIVE_DURATION_KEYS.has(suffixKey) && num <= 0) {
    return 'Thời gian cấu hình phải lớn hơn 0.';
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
    description: readFirstString(source, ['description', 'Description']) || meta?.description || '',
    category,
    dataType,
    group,
    groupLabel: SYSTEM_SETTING_GROUP_LABELS[group],
    unit: readFirstString(source, ['unit', 'Unit']) || meta?.unit || '',
  };
}
