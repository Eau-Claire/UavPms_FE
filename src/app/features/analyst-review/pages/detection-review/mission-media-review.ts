import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, forkJoin, Observable } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { roleFamily } from '../../../../core/auth/roles';
import { describeHttpError, readBackendError } from '../../../../shared/errors/business-error-messages';
import {
  SignedMediaRefreshGuard,
  VideoResumeState,
  captureVideoResumeState,
  isAuthDeniedStatus,
  restoreVideoResumeState,
} from '../../../../shared/utils/signed-media-refresh';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi, ReviewMedia } from '../../data-access/mission-media-review-api';

const AI_LABELS: Readonly<Partial<Record<string, string>>> = {
  Queued: 'Chờ phân tích AI',
  Processing: 'AI đang phân tích',
  Completed: 'AI đã phân tích',
  Failed: 'AI thất bại',
  Skipped: 'Không phân tích AI',
};
const REVIEW_LABELS: Readonly<Partial<Record<string, string>>> = {
  Pending: 'Chờ thẩm định',
  Clean: 'Đạt',
  HasAnomalies: 'Có khiếm khuyết',
};
const MEDIA_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ thẩm định' },
  { id: 'video', label: 'Video' },
  { id: 'image', label: 'Ảnh' },
  { id: 'frame', label: 'Khung hình' },
] as const;
type MediaFilter = (typeof MEDIA_FILTERS)[number]['id'];

const MIN_DESCRIPTION_LENGTH = 10;
const MAX_DESCRIPTION_LENGTH = 500;
const JPEG_QUALITY = 0.92;
const MAX_FRAME_BYTES = 20 * 1024 * 1024;

@Component({
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './mission-media-review.html',
  styleUrl: './mission-media-review.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MissionMediaReview {
  private readonly api = inject(MissionMediaReviewApi);
  private readonly lookup = inject(AnomalyApi);
  private readonly auth = inject(Auth);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mediaRefreshGuard = new SignedMediaRefreshGuard();
  private readonly pendingVideoResume = new Map<string, VideoResumeState>();
  protected readonly missionId = inject(ActivatedRoute).snapshot.paramMap.get('missionId') ?? '';
  protected readonly canReview = computed(() => ['analyst', 'admin'].includes(roleFamily(this.auth.user()?.role)));
  protected readonly rows = signal<readonly ReviewMedia[] | null>(null);
  protected readonly filters = MEDIA_FILTERS;
  protected readonly activeFilter = signal<MediaFilter>('all');
  private readonly selectedId = signal<string | null>(null);
  protected readonly visibleFiles = computed(() =>
    (this.rows() ?? []).map((file, index) => ({ file, number: index + 1 }))
      .filter(({ file }) => this.matchesFilter(file, this.activeFilter())),
  );
  protected readonly selectedMedia = computed<ReviewMedia | null>(() => {
    const files = this.visibleFiles();
    return (files.find(({ file }) => file.id === this.selectedId()) ?? files.at(0))?.file ?? null;
  });
  protected readonly relatedFrames = computed(() => {
    const media = this.selectedMedia();
    if (!media) return [];
    const parentId = media.parentMediaId ?? (media.kind === 'video' ? media.id : null);
    if (!parentId) return [];
    return (this.rows() ?? []).filter((file) => file.parentMediaId === parentId);
  });
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly listError = signal('');
  protected readonly actionError = signal('');
  protected readonly feedback = signal('');
  protected readonly manualMediaId = signal('');
  protected readonly lookupLoading = signal(false);
  protected readonly categories = signal<readonly {code: string; name: string}[]>([]);
  protected readonly towers = signal<readonly {id: string; label: string}[]>([]);
  protected readonly spans = signal<readonly {id: string; label: string}[]>([]);
  protected readonly form = new FormGroup({
    assetType: new FormControl<'Tower' | 'Span'>('Tower', { nonNullable: true }),
    assetId: new FormControl('', { nonNullable: true }),
    categoryCode: new FormControl('', { nonNullable: true }),
    severity: new FormControl<'' | 'Normal' | 'Emergency'>('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });
  protected readonly aiLabels = AI_LABELS;
  protected readonly reviewLabels = REVIEW_LABELS;

  constructor() {
    this.form.controls.assetType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.form.controls.assetId.reset());
    this.load();
  }

  protected load(): void {
    if (!this.missionId || this.loading()) return;
    this.mediaRefreshGuard.reset();
    this.pendingVideoResume.clear();
    this.loading.set(true);
    this.listError.set('');
    this.api.list(this.missionId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (rows) => this.applyLoadedRows(rows),
      error: (err: unknown) => {
        if (isAuthDeniedStatus(err)) this.mediaRefreshGuard.markDenied();
        this.listError.set(this.httpMessage(err, 'Không tải được tệp khảo sát.'));
      },
    });
  }

  private applyLoadedRows(rows: readonly ReviewMedia[]): void {
    // Refresh the metadata without moving a new frame in front of the active video.
    const current = this.selectedMedia();
    const previousOrder = new Map((this.rows() ?? []).map((file, index) => [file.id, index]));
    const tail = previousOrder.size;
    this.rows.set([...rows].sort((a, b) => (previousOrder.get(a.id) ?? tail) - (previousOrder.get(b.id) ?? tail)));
    const updated = rows.find((file) => file.id === current?.id);
    if (!updated) return;
    this.selectedId.set(updated.id);
    if (!this.matchesFilter(updated, this.activeFilter())) this.activeFilter.set('all');
  }

  protected setFilter(filter: MediaFilter): void {
    this.resetSelectionFeedback();
    this.activeFilter.set(filter);
    this.selectedId.set(this.selectedMedia()?.id ?? null);
  }

  protected selectMedia(id: string): void {
    const file = this.rows()?.find((item) => item.id === id);
    if (!file || this.selectedMedia()?.id === id) return;
    this.resetSelectionFeedback();
    if (!this.matchesFilter(file, this.activeFilter())) this.activeFilter.set('all');
    this.selectedId.set(id);
  }

  protected mediaLabel(file: ReviewMedia): string {
    if (file.parentMediaId) return 'Khung hình đã chụp';
    if (file.kind === 'video') return 'Video khảo sát';
    if (file.kind === 'image') return 'Ảnh khảo sát';
    return 'Tệp khảo sát';
  }

  protected frameTimeLabel(file: ReviewMedia): string {
    return file.timestampSeconds == null ? '—' : file.timestampSeconds + ' giây';
  }

  protected reviewTone(status: string | null): string {
    if (status === 'Clean') return 'media-success';
    if (status === 'HasAnomalies') return 'media-error';
    if (status === 'Pending') return 'media-warning';
    return 'media-neutral';
  }

  private matchesFilter(file: ReviewMedia, filter: MediaFilter): boolean {
    switch (filter) {
      case 'all': return true;
      case 'pending': return file.reviewStatus === 'Pending';
      case 'frame': return !!file.parentMediaId;
      case 'image': return file.kind === 'image' && !file.parentMediaId;
      case 'video': return file.kind === 'video';
    }
  }

  private resetSelectionFeedback(): void {
    this.closeManual();
    this.actionError.set('');
    this.feedback.set('');
  }

  protected markClean(mediaId: string): void {
    if (!this.canReview() || this.busy()) return;
    this.write(this.api.markClean(this.missionId, mediaId), 'Đã đánh dấu đạt.');
  }

  protected onMediaError(event: Event, mediaId: string, url: string | null): void {
    const target = event.target;
    const isVideo = target instanceof HTMLVideoElement || (target instanceof HTMLElement && target.tagName === 'VIDEO');
    if (this.missionId && this.mediaRefreshGuard.beginRefresh(mediaId, url)) {
      if (isVideo && target instanceof HTMLVideoElement) {
        const resume = captureVideoResumeState(target);
        if (resume) this.pendingVideoResume.set(mediaId, resume);
      }
      this.refreshExpiredMedia(mediaId, isVideo);
      return;
    }
    if (isVideo && !this.mediaRefreshGuard.denied) {
      this.videoLoadFailed();
    }
  }

  protected onVideoMetadata(event: Event, mediaId: string): void {
    const resume = this.pendingVideoResume.get(mediaId);
    if (!resume || !(event.target instanceof HTMLVideoElement)) return;
    this.pendingVideoResume.delete(mediaId);
    restoreVideoResumeState(event.target, resume);
  }

  private refreshExpiredMedia(mediaId: string, isVideo: boolean): void {
    this.api.list(this.missionId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.mediaRefreshGuard.completeRefresh(mediaId)),
    ).subscribe({
      next: (rows) => this.applyLoadedRows(rows),
      error: (err: unknown) => {
        if (isVideo) this.pendingVideoResume.delete(mediaId);
        if (isAuthDeniedStatus(err)) this.mediaRefreshGuard.markDenied();
        this.actionError.set(this.httpMessage(err, 'Không tải lại được liên kết tư liệu.'));
      },
    });
  }

  protected videoLoadFailed(): void {
    this.actionError.set('Không tải được video. Kiểm tra quyền truy cập, định dạng tệp hoặc cấu hình CORS của kho lưu trữ.');
  }

  protected async capture(mediaId: string, video: HTMLVideoElement): Promise<void> {
    if (!this.canReview() || this.busy()) return;
    this.actionError.set('');
    this.feedback.set('');
    const timestamp = video.currentTime;
    if (video.readyState < video.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight ||
        !Number.isFinite(timestamp) || timestamp < 0) {
      this.actionError.set('Video chưa sẵn sàng. Chờ tải khung hình rồi thử lại.');
      return;
    }
    this.busy.set(true);
    try {
      const jpeg = await this.toJpeg(video);
      if (jpeg.size > MAX_FRAME_BYTES) {
        this.busy.set(false);
        this.actionError.set('Khung hình vượt giới hạn 20 MiB, không thể tải lên.');
        return;
      }
      if (!this.destroyRef.destroyed) this.write(this.api.capture(this.missionId, mediaId, jpeg, timestamp), 'Đã lưu khung hình.');
    } catch (err: unknown) {
      this.busy.set(false);
      if (err instanceof DOMException && err.name === 'SecurityError') {
        this.actionError.set('Không thể chụp vì kho video chưa cho phép đọc khung hình (CORS).');
        return;
      }
      this.actionError.set('Không tạo được ảnh JPEG từ khung hình. Thử chọn vị trí khác trong video.');
    }
  }

  private toJpeg(video: HTMLVideoElement): Promise<Blob> {
    const canvas = this.document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return Promise.reject(new Error('Canvas 2D unavailable.'));
    context.drawImage(video, 0, 0);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob && blob.type === 'image/jpeg') resolve(blob);
        else reject(new Error('JPEG unavailable.'));
      }, 'image/jpeg', JPEG_QUALITY);
    });
  }

  protected openManual(mediaId: string): void {
    if (!this.canReview() || this.busy() || this.lookupLoading()) return;
    this.actionError.set('');
    this.feedback.set('');
    this.form.reset();
    this.manualMediaId.set(mediaId);
    this.lookupLoading.set(true);
    forkJoin({
      categories: this.api.categories(),
      towers: this.lookup.getMissionTargets(this.missionId),
      spans: this.lookup.getMissionSpans(this.missionId),
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.lookupLoading.set(false))).subscribe({
      next: ({ categories, towers, spans }) => {
        this.categories.set(categories);
        this.towers.set(towers.flatMap((item) => item.towerId ? [{ id: item.towerId, label: item.towerCode || item.towerId }] : []));
        this.spans.set(spans.flatMap((item) => item.spanId ? [{ id: item.spanId, label: item.spanCode || item.spanId }] : []));
      },
      error: (err: unknown) => {
        this.manualMediaId.set('');
        this.actionError.set(this.httpMessage(err, 'Không tải được danh mục hoặc phạm vi nhiệm vụ.'));
      },
    });
  }

  protected closeManual(): void {
    this.manualMediaId.set('');
  }

  protected submitManual(): void {
    const id = this.manualMediaId();
    if (!id || !this.canReview() || this.busy() || this.lookupLoading()) return;
    const { assetType, assetId, categoryCode, severity, description } = this.form.getRawValue();
    const assets = assetType === 'Tower' ? this.towers() : this.spans();
    const notes = description.trim();
    if (!assets.some((item) => item.id === assetId) || !this.categories().some((item) => item.code === categoryCode) ||
        !severity || notes.length < MIN_DESCRIPTION_LENGTH || notes.length > MAX_DESCRIPTION_LENGTH) {
      this.actionError.set('Chọn vị trí, loại và mức độ khiếm khuyết; nhập mô tả từ 10 đến 500 ký tự.');
      return;
    }
    const fields = { categoryCode, severity, description: notes };
    const request = assetType === 'Tower'
      ? { ...fields, targetAssetType: 'Tower' as const, towerId: assetId }
      : { ...fields, targetAssetType: 'Span' as const, spanId: assetId };
    this.write(this.api.createManual(this.missionId, id, request), 'Đã ghi nhận khiếm khuyết.', true);
  }

  private httpMessage(err: unknown, fallback: string): string {
    const { status } = readBackendError(err);
    const message = describeHttpError(err, fallback);
    if (status >= 400) return message + ' (HTTP ' + status + ').';
    return message;
  }

  private write(result: Observable<unknown>, success: string, closeForm = false): void {
    this.busy.set(true);
    this.actionError.set('');
    this.feedback.set('');
    result.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        if (closeForm) this.closeManual();
        this.feedback.set(success);
        this.load();
      },
      error: (err: unknown) => this.actionError.set(this.httpMessage(err, 'Không lưu được kết quả thẩm định.')),
    });
  }
}
