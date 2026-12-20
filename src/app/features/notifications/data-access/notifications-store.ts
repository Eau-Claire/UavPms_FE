import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, finalize } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { ToastAction, ToastService, toastActionKey } from '../../../core/toast/toast.service';
import { AppNotification, NotificationFilters, NotificationReadFilter, NotificationSort } from '../../../models/notification.models';
import { describeHttpError } from '../../../shared/errors/business-error-messages';
import { NotificationsApi } from './notifications-api';
import { NotificationsRealtime } from './notifications-realtime';

import { markAlertIdAsReadLocally, markAllAlertIdsAsReadLocally } from '../../monitor/data-access/monitor-api';

const STORE_DEDUPE_WINDOW_MS = 5_000;

@Injectable({
  providedIn: 'root',
})
export class NotificationsStore {
  private readonly api = inject(NotificationsApi);
  private readonly realtime = inject(NotificationsRealtime);
  private readonly auth = inject(Auth);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly notificationsState = signal<readonly AppNotification[]>([]);
  private readonly selectedState = signal<AppNotification | null>(null);
  private readonly recentKeys = new Map<string, number>();
  private realtimeStarted = false;
  private lastConnectedUserId: string | null = null;
  private lastConnectedAt = 0;
  private loadingInFlight = false;

  readonly loading = signal(false);
  readonly detailLoading = signal(false);
  readonly deletingId = signal('');
  readonly error = signal('');
  readonly realtimeStatus = signal<'connected' | 'disconnected' | 'reconnecting'>('disconnected');
  readonly filters = signal<NotificationFilters>({ read: 'all', type: '', sort: 'newest' });
  readonly notifications = this.notificationsState.asReadonly();
  readonly selected = this.selectedState.asReadonly();
  readonly types = computed(() => Array.from(new Set(this.notificationsState().map((item) => item.type).filter(Boolean))).sort() as string[]);

  readonly userNotifications = computed(() => {
    const list = this.notificationsState();
    const seenIds = new Set<string>();
    const seenFingerprints = new Set<string>();
    const deduped: AppNotification[] = [];

    for (const item of list) {
      if (item.id && seenIds.has(item.id)) continue;
      const minuteBucket = item.createdAt ? item.createdAt.slice(0, 16) : '';
      const typeKey = (item.type ?? '').trim().toLowerCase();
      const refKey = (item.referenceId ?? '').trim().toLowerCase();
      const titleKey = (item.title ?? '').trim().toLowerCase();
      const bodyKey = (item.body ?? '').trim().toLowerCase();
      const fingerprint = `${typeKey}|${refKey}|${titleKey}|${bodyKey}|${minuteBucket}`;

      if (!item.id && seenFingerprints.has(fingerprint)) continue;
      if (item.id) {
        seenIds.add(item.id);
      } else {
        seenFingerprints.add(fingerprint);
      }
      deduped.push(item);
    }
    return deduped;
  });

  readonly unreadCount = computed(() => this.userNotifications().filter((item) => !item.isRead).length);

  readonly filteredNotifications = computed(() => {
    const filters = this.filters();
    const items = this.userNotifications().filter((item) => {
      const readMatch =
        filters.read === 'all' ||
        (filters.read === 'read' && item.isRead) ||
        (filters.read === 'unread' && !item.isRead);
      const typeMatch = !filters.type || item.type === filters.type;
      return readMatch && typeMatch;
    });
    return sortNotifications(items, filters.sort);
  });
  readonly unreadNotifications = computed(() => this.userNotifications().filter((item) => !item.isRead));
  readonly readNotifications = computed(() => this.userNotifications().filter((item) => item.isRead));

  constructor() {
    this.realtime.notifications$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((notification) => {
        this.receiveRealtime(notification);
      });
    this.realtime.status$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => this.realtimeStatus.set(status));

    if (this.router && this.router.events) {
      this.router.events
        .pipe(
          filter((event): event is NavigationEnd => event instanceof NavigationEnd),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((event) => {
          this.handleAutoReadOnNavigation(event.urlAfterRedirects || event.url);
        });
    }
  }

  connect(userId?: string): void {
    const now = Date.now();
    if (this.realtimeStarted && this.lastConnectedUserId === (userId ?? null) && now - this.lastConnectedAt < 2000) {
      return;
    }
    this.realtimeStarted = true;
    this.lastConnectedUserId = userId ?? null;
    this.lastConnectedAt = now;
    this.load(userId, false);
    this.realtime.connect();
  }

  disconnect(): void {
    this.realtimeStarted = false;
    this.lastConnectedUserId = null;
    this.lastConnectedAt = 0;
    this.recentKeys.clear();
    this.realtime.disconnect();
    this.realtimeStatus.set('disconnected');
  }

  /**
   * Tiếp nhận thông báo realtime, khử trùng lặp trước khi thêm vào danh sách và bật tối đa 1 popup toast.
   */
  receiveRealtime(notification: AppNotification, now = Date.now()): boolean {
    for (const [key, ts] of this.recentKeys) {
      if (now - ts >= STORE_DEDUPE_WINDOW_MS) {
        this.recentKeys.delete(key);
      }
    }

    const typeKey = (notification.type ?? '').trim().toLowerCase();
    const refKey = (notification.referenceId ?? '').trim().toLowerCase();
    const actorOrContent = notification.actorId || notification.title || notification.body;
    const fallbackKey = `fb:${typeKey}|${refKey}|${actorOrContent.trim().toLowerCase()}`;

    if (notification.id) {
      const alreadyInList = this.notificationsState().some((item) => item.id === notification.id);
      if (alreadyInList || this.recentKeys.has(`id:${notification.id}`)) {
        return false;
      }
      this.recentKeys.set(`id:${notification.id}`, now);
      this.recentKeys.set(fallbackKey, now);
    } else {
      const lastTs = this.recentKeys.get(fallbackKey);
      if (lastTs !== undefined && now - lastTs < STORE_DEDUPE_WINDOW_MS) {
        return false;
      }
      this.recentKeys.set(fallbackKey, now);
    }

    this.upsert(notification);
    if (!notification.isRead && !this.isViewingReferencedMission(notification)) {
      this.showRealtimeToast(notification);
    }
    if (this.router && typeof this.router.url === 'string') {
      this.handleAutoReadOnNavigation(this.router.url);
    }
    return true;
  }

  /** Trang chi tiết nhiệm vụ đang mở đã tự báo thay đổi của chính nhiệm vụ đó; thông báo chỉ vào chuông, không bật popup trùng. */
  private isViewingReferencedMission(notification: AppNotification): boolean {
    const referenceId = (notification.referenceId ?? '').trim().toLowerCase();
    const url = this.router && typeof this.router.url === 'string' ? this.router.url : '';
    if (!referenceId || !url) return false;
    const parts = url.split('?')[0].split('/').filter(Boolean);
    return parts[0] === 'missions' && (parts[1] ?? '').toLowerCase() === referenceId;
  }

  private showRealtimeToast(notification: AppNotification): void {
    const normalizedType = (notification.type ?? '').toLowerCase();
    const action = notificationToastAction(notification);
    if (action) {
      const scopedTag = notification.referenceId && toastActionKey(action, notification.referenceId);
      const ownAction = notification.actorId && notification.actorId === this.auth.user()?.id;
      if ((scopedTag && this.toast.isTagSuppressed(scopedTag)) ||
          (ownAction && this.toast.isTagSuppressed(toastActionKey(action)))) return;
      this.toast.action(action, notification.referenceId);
      return;
    }

    const title = stripTechnicalNoise(notification.title);
    const message = stripTechnicalNoise(notification.body) || title || 'Có thông báo vận hành mới.';
    const toastTitle = title && title !== message ? title : undefined;
    if (
      normalizedType.includes('emergency') ||
      normalizedType.includes('overdue') ||
      normalizedType.includes('failed')
    ) {
      this.toast.warning(message, toastTitle);
      return;
    }
    this.toast.info(message, toastTitle);
  }

  load(userId?: string, showLoading = true): void {
    if (this.loadingInFlight) return;
    this.loadingInFlight = true;
    if (showLoading) this.loading.set(true);
    this.error.set('');
    this.api
      .getHistory(userId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loadingInFlight = false;
          if (showLoading) this.loading.set(false);
        }),
      )
      .subscribe({
        next: (items) => {
          const merged = sortNotifications(items, this.filters().sort);
          this.notificationsState.set(merged);
          const readIds = merged.filter((item) => item.isRead).map((item) => item.id);
          if (readIds.length > 0) {
            markAllAlertIdsAsReadLocally(readIds);
          }
          if (this.router && typeof this.router.url === 'string') {
            this.handleAutoReadOnNavigation(this.router.url);
          }
        },
        error: (err: unknown) => {
          const msg = describeHttpError(err, 'Không thể tải danh sách thông báo từ máy chủ.');
          this.notificationsState.set([]);
          this.error.set(msg);
          this.toast.error(msg);
        },
      });
  }

  select(notification: AppNotification): void {
    this.detailLoading.set(true);
    this.error.set('');
    this.api
      .getById(notification.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.detailLoading.set(false)),
      )
      .subscribe({
        next: (detail) => {
          this.selectedState.set(detail);
          this.patch(detail.id, detail);
          if (!detail.isRead) {
            this.markRead(detail.id);
          }
        },
        error: (err: unknown) => {
          const msg = describeHttpError(err, 'Không thể tải chi tiết thông báo.');
          this.error.set(msg);
          this.toast.error(msg);
          this.selectedState.set(notification);
          if (!notification.isRead) {
            this.markRead(notification.id);
          }
        },
      });
  }

  closeDetail(): void {
    this.selectedState.set(null);
  }

  clearSelection(): void {
    this.closeDetail();
  }

  setReadFilter(read: NotificationReadFilter): void {
    this.filters.update((f) => ({ ...f, read }));
  }

  setTypeFilter(type: string): void {
    this.filters.update((f) => ({ ...f, type }));
  }

  setSort(sort: NotificationSort): void {
    this.filters.update((f) => ({ ...f, sort }));
    this.notificationsState.update((items) => sortNotifications(items, sort));
  }

  setSortFilter(sort: NotificationSort): void {
    this.setSort(sort);
  }

  markRead(id: string): void {
    if (!id) return;
    const existing = this.notificationsState().find((item) => item.id === id);
    const wasRead = existing?.isRead ?? false;
    markAlertIdAsReadLocally(id);
    this.patch(id, { isRead: true });
    this.api
      .markRead(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: (err: unknown) => {
          if (!wasRead) {
            this.patch(id, { isRead: false });
          }
          const msg = describeHttpError(err, 'Không thể cập nhật trạng thái đã đọc.');
          this.error.set(msg);
          this.toast.error(msg);
        },
      });
  }

  markAllRead(): void {
    const unread = this.notificationsState().filter((item) => !item.isRead && item.id);
    const ids = unread.map((item) => item.id);
    if (ids.length > 0) {
      markAllAlertIdsAsReadLocally(ids);
      ids.forEach((id) => this.markRead(id));
    }
  }

  markAllAsRead(): void {
    this.markAllRead();
  }

  markReadByReference(referenceType: string, referenceId?: string): void {
    const normType = referenceType.toLowerCase().trim();
    const unreadMatches = this.notificationsState().filter((item) => {
      if (item.isRead) return false;
      const itemRefType = (item.referenceType ?? '').toLowerCase().trim();
      const itemType = (item.type ?? '').toLowerCase().trim();

      const typeMatches =
        !normType ||
        itemRefType === normType ||
        itemType === normType ||
        (normType === 'emergencyalert' &&
          (itemRefType.includes('alert') ||
            itemType.includes('alert') ||
            itemRefType.includes('emergency') ||
            itemType.includes('emergency'))) ||
        (normType === 'detectedanomaly' &&
          (itemRefType.includes('anomal') ||
            itemType.includes('anomal') ||
            itemRefType.includes('defect') ||
            itemType.includes('defect'))) ||
        (normType === 'mission' && (itemRefType.includes('mission') || itemType.includes('mission'))) ||
        (normType === 'maintenanceticket' &&
          (itemRefType.includes('maint') || itemType.includes('maint') || itemRefType.includes('ticket')));

      if (!typeMatches) return false;
      if (referenceId) {
        const targetId = referenceId.trim();
        const notifRefId = (item.referenceId ?? '').trim();
        return (
          notifRefId === targetId ||
          (item.body && item.body.includes(targetId)) ||
          (item.title && item.title.includes(targetId))
        );
      }
      return true;
    });

    unreadMatches.forEach((n) => this.markRead(n.id));
  }

  private handleAutoReadOnNavigation(url: string): void {
    if (!url) return;
    const cleanUrl = url.split('?')[0];

    if (cleanUrl.startsWith('/missions/')) {
      const parts = cleanUrl.split('/').filter(Boolean);
      if (parts.length >= 2 && parts[1] !== 'new') {
        this.markReadByReference('mission', parts[1]);
      }
    } else if (cleanUrl.startsWith('/maintenance/')) {
      const parts = cleanUrl.split('/').filter(Boolean);
      if (parts.length >= 2 && parts[1] !== 'new') {
        this.markReadByReference('maintenanceticket', parts[1]);
      }
    } else if (cleanUrl.startsWith('/ai-review/')) {
      const parts = cleanUrl.split('/').filter(Boolean);
      if (parts.length >= 2) {
        this.markReadByReference('detectedanomaly', parts[1]);
      }
    }
  }

  delete(id: string): void {
    this.deletingId.set(id);
    this.api
      .delete(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.deletingId.set('')),
      )
      .subscribe({
        next: () => {
          this.notificationsState.update((items) => items.filter((item) => item.id !== id));
          if (this.selectedState()?.id === id) this.selectedState.set(null);
        },
        error: (err: unknown) => {
          const msg = describeHttpError(err, 'Không thể xóa thông báo.');
          this.error.set(msg);
          this.toast.error(msg);
        },
      });
  }

  private patch(id: string, patch: Partial<AppNotification>): void {
    if (!id) return;
    this.notificationsState.update((items) => {
      return items.map((item) => (item.id === id ? { ...item, ...patch } : item));
    });
    if (this.selectedState()?.id === id) this.selectedState.update((item) => (item ? { ...item, ...patch } : item));
  }

  upsert(notification: AppNotification): void {
    this.notificationsState.update((items) => {
      const existingIndex = notification.id
        ? items.findIndex((item) => item.id === notification.id)
        : -1;
      let nextList: AppNotification[];
      if (existingIndex >= 0) {
        nextList = [...items];
        nextList[existingIndex] = { ...items[existingIndex], ...notification };
      } else {
        nextList = [notification, ...items];
      }
      return sortNotifications(nextList, this.filters().sort);
    });
    if (notification.id && this.selectedState()?.id === notification.id) {
      this.selectedState.set(notification);
    }
  }
}

const stripTechnicalNoise = (text: string): string =>
  text
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    // Strip any bracket tag: [HỦY BỔ], [PMA-...], [MS-...], etc.
    .replace(/\[[^\]]{1,40}\]/g, '')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '')
    .replace(/\b(?:PMA|MS|PBT|BC)-\d[\w-]*\b/gi, '')
    .replace(/(?:\s*:\s*|\b)(?:Ready|NotReady|Evaluated|Evaluating|PendingAcceptance|Confirmed|Assigned|Preparing|InProgress|Completed|Cancel(?:led|ed)|Approved|Rejected|Draft)\b/gi, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,])/g, '$1')
    .trim();

const notificationToastAction = (notification: AppNotification): ToastAction | undefined => {
  const type = (notification.type ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (/emergency|overdue|failed/.test(type)) return undefined;
  if (type.startsWith('missioncreated')) return 'mission-create';
  if (type.startsWith('missioncancel')) return 'mission-cancel';
  if (type.includes('reevaluat')) return 'assessment-reeval';
  const text = `${notification.title} ${notification.body}`.toLowerCase();
  if (/assessment|premission/.test(type)) {
    if (type.includes('cancel')) return 'assessment-cancel';
    if (type.includes('created')) return 'assessment-create';
  }
  if (/nhiệm vụ mới đã tạo|đã tạo nhiệm vụ|được tạo từ thẩm định/.test(text)) return 'mission-create';
  if (/đã đánh giá lại|được đánh giá lại|đánh giá lại thành công/.test(text)) return 'assessment-reeval';
  if (/đã tạo đánh giá|đã tạo hồ sơ tiền nhiệm vụ/.test(text)) return 'assessment-create';
  if (/đã hủy|bị hủy|hủy thành công/.test(text)) {
    if (/đánh giá|thẩm định|\bpma-/.test(text)) return 'assessment-cancel';
    if (type.startsWith('mission') || text.includes('nhiệm vụ')) return 'mission-cancel';
  }
  return undefined;
};

const parseCreatedAtMs = (value: string): number => {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const sortNotifications = (items: readonly AppNotification[], sort: NotificationSort) =>
  [...items].sort((a, b) => {
    const delta = parseCreatedAtMs(b.createdAt) - parseCreatedAtMs(a.createdAt);
    return sort === 'newest' ? delta : -delta;
  });
