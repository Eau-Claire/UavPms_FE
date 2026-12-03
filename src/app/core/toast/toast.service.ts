import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export const ACTION_TOAST_COPY = {
  'assessment-create': 'Đã tạo đánh giá tiền nhiệm vụ.',
  'assessment-reeval': 'Đã đánh giá lại tiền nhiệm vụ.',
  'assessment-cancel': 'Đã hủy đánh giá tiền nhiệm vụ.',
  'mission-create': 'Tạo nhiệm vụ thành công.',
  'mission-cancel': 'Đã hủy nhiệm vụ.',
} as const;

export type ToastAction = keyof typeof ACTION_TOAST_COPY;

export function toastActionKey(action: ToastAction, referenceId?: string | null): string {
  const reference = referenceId?.trim().toLowerCase();
  return reference ? `${action}:${reference}` : action;
}

export interface ToastItem {
  readonly id: string;
  readonly type: ToastType;
  readonly message: string;
  readonly title?: string;
  readonly duration: number;
  readonly actionKey?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  readonly toasts = signal<readonly ToastItem[]>([]);
  private readonly suppressedTags = new Map<string, number>();

  /** Chặn tạm thời toast trùng từ realtime ngay sau khi người dùng vừa thao tác cục bộ. */
  suppressTag(tag: string, durationMs = 5000): void {
    const now = Date.now();
    for (const [key, until] of this.suppressedTags) {
      if (now >= until) this.suppressedTags.delete(key);
    }
    this.suppressedTags.set(tag, now + durationMs);
  }

  isTagSuppressed(tag: string): boolean {
    const until = this.suppressedTags.get(tag);
    if (!until) return false;
    if (Date.now() >= until) {
      this.suppressedTags.delete(tag);
      return false;
    }
    return true;
  }

  action(action: ToastAction, referenceId?: string | null, type: ToastType = 'success'): void {
    const key = toastActionKey(action, referenceId);
    const displayedTag = `displayed:${key}`;
    if (this.isTagSuppressed(displayedTag)) return;
    this.suppressTag(displayedTag);
    this.show(ACTION_TOAST_COPY[action], type, undefined, type === 'warning' ? 4000 : 3500, key);
  }

  show(message: string, type: ToastType = 'info', title?: string, duration = 3500, actionKey?: string): string {
    const existing = this.toasts().find((item) => actionKey
      ? item.actionKey === actionKey
      : !item.actionKey && item.message === message && item.type === type && item.title === title);
    if (existing) return existing.id;
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newToast: ToastItem = { id, type, message, title, duration, actionKey };

    this.toasts.update((current) => [...current, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        this.dismiss(id);
      }, duration);
    }

    return id;
  }

  success(message: string, title?: string, duration = 3500): string {
    return this.show(message, 'success', title, duration);
  }

  error(message: string, title?: string, duration = 5000): string {
    return this.show(message, 'error', title, duration);
  }

  info(message: string, title?: string, duration = 3500): string {
    return this.show(message, 'info', title, duration);
  }

  warning(message: string, title?: string, duration = 4000): string {
    return this.show(message, 'warning', title, duration);
  }

  dismiss(id: string): void {
    this.toasts.update((current) => current.filter((t) => t.id !== id));
  }

  clear(): void {
    this.toasts.set([]);
    this.suppressedTags.clear();
  }
}

