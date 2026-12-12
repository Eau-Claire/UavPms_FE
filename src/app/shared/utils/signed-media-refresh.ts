import { HttpErrorResponse } from '@angular/common/http';

export interface VideoResumeState {
  readonly currentTime: number;
  readonly wasPlaying: boolean;
}

const SIGNED_QUERY_RE = /(?:^|[?&])X-Amz-(?:Algorithm|Signature)=/i;

/** URL ký tạm của MinIO/S3 giữ nguyên query; helper này chỉ nhận diện để quyết định làm mới khi hỏng tải. */
export function isPresignedMediaUrl(url: string | null | undefined): boolean {
  const trimmed = (url ?? '').trim();
  if (!trimmed || !trimmed.includes('?')) return false;
  return SIGNED_QUERY_RE.test(trimmed.slice(trimmed.indexOf('?')));
}

/** HTTP 401 hoặc 403 khi gọi lại endpoint cấp URL: phải dừng thử lại để tránh vòng lặp vô hạn. */
export function isAuthDeniedStatus(error: unknown): boolean {
  if (error instanceof HttpErrorResponse) {
    return error.status === 401 || error.status === 403;
  }
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { readonly status?: unknown }).status;
    return status === 401 || status === 403;
  }
  return false;
}

/** Ghi lại vị trí và trạng thái phát của `<video>` trước khi thay nguồn mới sau khi URL hết hạn. */
export function captureVideoResumeState(video: HTMLVideoElement | null | undefined): VideoResumeState | null {
  if (!video || !Number.isFinite(video.currentTime) || video.currentTime < 0) {
    return null;
  }
  return {
    currentTime: video.currentTime,
    wasPlaying: !video.paused && !video.ended,
  };
}

/** Khôi phục vị trí xem (kẹp trong `[0, duration]`) và tiếp tục phát nếu trước đó người dùng đang phát. */
export function restoreVideoResumeState(
  video: HTMLVideoElement | null | undefined,
  state: VideoResumeState | null | undefined,
): void {
  if (!video || !state) return;
  const maxDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
  const targetTime = maxDuration !== null
    ? Math.min(Math.max(0, state.currentTime), maxDuration)
    : Math.max(0, state.currentTime);
  video.currentTime = targetTime;
  if (state.wasPlaying && typeof video.play === 'function') {
    const maybePromise = video.play();
    if (maybePromise && typeof maybePromise.catch === 'function') {
      void maybePromise.catch(() => undefined);
    }
  }
}

/**
 * Bảo vệ làm mới URL ký theo từng key: chỉ cho phép tối đa 1 lần gọi lại GET cho mỗi URL bị lỗi,
 * ngăn gọi song song (single-flight) và khóa vĩnh viễn khi gặp HTTP 401/403.
 */
export class SignedMediaRefreshGuard {
  private _denied = false;
  private readonly inFlight = new Set<string>();
  private readonly attemptedUrls = new Map<string, Set<string>>();

  get denied(): boolean {
    return this._denied;
  }

  beginRefresh(key: string, failedUrl: string | null | undefined): boolean {
    if (this._denied || !isPresignedMediaUrl(failedUrl)) return false;
    const normalizedUrl = failedUrl!.trim();
    if (this.inFlight.has(key)) return false;
    let seen = this.attemptedUrls.get(key);
    if (seen?.has(normalizedUrl)) return false;
    if (!seen) {
      seen = new Set<string>();
      this.attemptedUrls.set(key, seen);
    }
    seen.add(normalizedUrl);
    this.inFlight.add(key);
    return true;
  }

  completeRefresh(key: string): void {
    this.inFlight.delete(key);
  }

  markDenied(): void {
    this._denied = true;
    this.inFlight.clear();
  }

  reset(): void {
    this._denied = false;
    this.inFlight.clear();
    this.attemptedUrls.clear();
  }
}
