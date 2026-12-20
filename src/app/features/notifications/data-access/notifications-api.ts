import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { AppNotification } from '../../../models/notification.models';
import { asRecord, readArray, readFirstString } from '../../../shared/utils';

const DEFAULT_HISTORY_LIMIT = 50;
const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';
const NOTIFICATION_ID_KEYS = ['id', 'notificationId', 'eventId', 'Id', 'NotificationId', 'EventId'] as const;
const DIRECT_FIELD_KEYS = [
  ...NOTIFICATION_ID_KEYS,
  'title',
  'subject',
  'Title',
  'Subject',
  'body',
  'message',
  'Body',
  'Message',
] as const;

@Injectable({
  providedIn: 'root',
})
export class NotificationsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/notifications`;

  getHistory(userId?: string) {
    let params = new HttpParams().set('limit', String(DEFAULT_HISTORY_LIMIT));
    if (userId) {
      params = params.set('userId', userId);
    }
    // Route chuẩn duy nhất (HANDOFF D-06/D-39): BE đã gỡ /history; mọi lỗi đi thẳng lên UI, không fallback.
    return this.http.get<unknown>(this.baseUrl, { params }).pipe(
      map((response) => normalizeArray(unwrapApiData(response)).map((item) => normalizeNotification(item))),
    );
  }

  getById(id: string) {
    return this.http
      .get<unknown>(`${this.baseUrl}/${id}`)
      .pipe(map((response) => normalizeNotification(unwrapApiData(response))));
  }

  markRead(id: string) {
    return this.http
      .put<unknown>(`${this.baseUrl}/${id}/read`, null)
      .pipe(map((response) => normalizeNotification(unwrapApiData(response), id)));
  }

  delete(id: string) {
    return this.http.delete<unknown>(`${this.baseUrl}/${id}`);
  }
}

const readFirstValue = (source: Record<string, unknown> | null, keys: readonly string[]): unknown => {
  if (!source) return undefined;
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
};

const normalizeArray = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  const source = asRecord(value);
  const list = readFirstValue(source, [
    'items',
    'results',
    'records',
    'notifications',
    'data',
    'Items',
    'Results',
    'Records',
    'Notifications',
    'Data',
  ]);
  return readArray(list);
};

const unwrapNotificationSource = (value: unknown): Record<string, unknown> | null => {
  const raw = asRecord(value);
  if (!raw) return null;
  if (readFirstString(raw, DIRECT_FIELD_KEYS)) return raw;
  return asRecord(raw['notification']) ?? asRecord(raw['data']) ?? raw;
};

/** Đọc actorId/senderId từ payload SignalR thô để dựng khóa khử trùng lặp khi thiếu ID thông báo. */
export const extractNotificationActorId = (value: unknown): string => {
  const source = unwrapNotificationSource(value);
  const rawActorId = readFirstString(source, ['actorId', 'senderId', 'ActorId', 'SenderId']);
  if (!rawActorId || rawActorId === EMPTY_GUID) return '';
  return rawActorId;
};

// BE (đã đóng băng) còn ghi câu cũ "minh chứng trước/sau"; quy trình hiện chỉ gửi ảnh minh chứng sau sửa chữa.
const LEGACY_BODY_PHRASES: readonly (readonly [string, string])[] = [
  ['đã có minh chứng trước/sau và báo cáo kỹ thuật', 'đã có ảnh minh chứng và báo cáo kỹ thuật'],
];

export function notificationBodyCopy(body: string): string {
  return LEGACY_BODY_PHRASES.reduce((text, [legacy, current]) => text.replace(legacy, current), body);
}

export const normalizeNotification = (value: unknown, fallbackId = ''): AppNotification => {
  const source = unwrapNotificationSource(value);
  const rawId = readFirstString(source, NOTIFICATION_ID_KEYS);
  // Bỏ qua Guid.Empty của .NET để không nhận nhầm làm ID duy nhất hợp lệ.
  const id = !rawId || rawId === EMPTY_GUID ? fallbackId : rawId;
  const createdAt = readFirstString(source, [
    'createdAt',
    'createdTime',
    'createdDate',
    'timestamp',
    'sentAt',
    'CreatedAt',
    'Timestamp',
  ]);
  const readAt = readFirstValue(source, ['readAt', 'readTime', 'ReadAt', 'ReadTime']);
  const rawRead = readFirstValue(source, ['isRead', 'read', 'seen', 'IsRead', 'Read', 'Seen']);
  const isRead = rawRead === true || rawRead === 'true' || rawRead === 1 || Boolean(readAt);
  const rawRefId = readFirstString(source, ['referenceId', 'entityId', 'ReferenceId', 'EntityId']);
  const referenceId = !rawRefId || rawRefId === EMPTY_GUID ? undefined : rawRefId;

  return {
    id,
    userId: readFirstString(source, ['userId', 'recipientId', 'UserId', 'RecipientId']) || undefined,
    actorId: extractNotificationActorId(value) || undefined,
    type: readFirstString(source, ['type', 'notificationType', 'Type', 'NotificationType']) || undefined,
    referenceType: readFirstString(source, ['referenceType', 'entityType', 'ReferenceType', 'EntityType']) || undefined,
    referenceId,
    title: readFirstString(source, ['title', 'subject', 'Title', 'Subject']),
    body: notificationBodyCopy(
      readFirstString(source, ['body', 'message', 'content', 'description', 'Body', 'Message', 'Content', 'Description']),
    ),
    createdAt,
    isRead,
  };
};
