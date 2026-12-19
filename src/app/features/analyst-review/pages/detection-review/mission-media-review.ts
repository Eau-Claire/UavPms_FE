import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, forkJoin, Observable } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { MissionReviewChanges } from '../../../../core/services/mission-review-changes';
import { ToastService } from '../../../../core/toast/toast.service';
import { roleFamily } from '../../../../core/auth/roles';
import { describeHttpError, readBackendError } from '../../../../shared/errors/business-error-messages';
import { defectCategoryLabel } from '../../../../shared/status/status';
import { unwrapApiData } from '../../../../models/api.models';
import { asRecord, formatMediaTimestamp, readFirstString } from '../../../../shared/utils';
import { NormalizedBox } from '../../active-learning/active-learning.models';
import { clientPointToNormalized, rectFromDrag } from '../../active-learning/box-geometry';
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

const CATALOG_STATUS_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ thẩm định' },
  { id: 'hasAnomalies', label: 'Có khiếm khuyết' },
  { id: 'clean', label: 'Đạt' },
] as const;
type CatalogStatusTab = (typeof CATALOG_STATUS_TABS)[number]['id'];

const CATALOG_KINDS = ['all', 'video', 'image', 'frame'] as const;
type CatalogKindFilter = (typeof CATALOG_KINDS)[number];

const MIN_DESCRIPTION_LENGTH = 10;
const MAX_DESCRIPTION_LENGTH = 500;
const JPEG_QUALITY = 0.92;

@Component({
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './mission-media-review.html',
  styleUrl: './mission-media-review.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MissionMediaReview {
  private readonly api = inject(MissionMediaReviewApi);
  private readonly reviewChanges = inject(MissionReviewChanges);
  private readonly lookup = inject(AnomalyApi);
  private readonly auth = inject(Auth);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mediaRefreshGuard = new SignedMediaRefreshGuard();
  private readonly pendingVideoResume = new Map<string, VideoResumeState>();
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly embedded = this.route.snapshot.data?.['embeddedMediaReview'] === true;
  protected readonly reviewFile = this.route.snapshot.data?.['mediaReviewFile'] === true;
  protected readonly missionId =
    this.route.snapshot.paramMap.get('missionId') ??
    this.route.snapshot.paramMap.get('id') ??
    this.route.parent?.snapshot.paramMap.get('id') ??
    '';
  protected readonly manualBox = signal<NormalizedBox | null>(null);
  private drawStart: { readonly x: number; readonly y: number; readonly pointerId: number } | null = null;
  protected readonly canReview = computed(() => ['analyst', 'admin'].includes(roleFamily(this.auth.user()?.role)));
  protected readonly rows = signal<readonly ReviewMedia[] | null>(null);
  protected readonly filters = MEDIA_FILTERS;
  protected readonly activeFilter = signal<MediaFilter>('all');
  protected readonly statusTabs = CATALOG_STATUS_TABS;
  protected readonly activeStatusTab = signal<CatalogStatusTab>('all');
  protected readonly kindFilter = signal<CatalogKindFilter>('all');
  protected readonly searchQuery = signal('');
  protected readonly failedPreviewIds = signal<ReadonlySet<string>>(new Set());
  protected readonly catalogVideoDurations = signal<ReadonlyMap<string, string>>(new Map());
  private readonly selectedId = signal<string | null>(
    this.reviewFile
      ? this.route.snapshot.paramMap.get('mediaId')
      : this.route.snapshot.queryParamMap?.get('mediaId') ?? null,
  );
  protected readonly catalogMode = computed(
    () => this.route.snapshot.data?.['mediaCatalog'] === true && !this.selectedId(),
  );
  protected readonly catalogView = signal<'grid' | 'table'>('grid');
  protected readonly statusTabCounts = computed<Record<CatalogStatusTab, number>>(() => {
    const files = this.rows() ?? [];
    let pending = 0;
    let hasAnomalies = 0;
    let clean = 0;
    for (const file of files) {
      if (file.reviewStatus === 'Pending') pending++;
      else if (file.reviewStatus === 'HasAnomalies') hasAnomalies++;
      else if (file.reviewStatus === 'Clean') clean++;
    }
    return { all: files.length, pending, hasAnomalies, clean };
  });
  protected readonly hasActiveCatalogFilters = computed(() =>
    Boolean(this.searchQuery().trim() || this.kindFilter() !== 'all' || this.activeStatusTab() !== 'all'),
  );
  protected readonly visibleFiles = computed(() => {
    const indexed = (this.rows() ?? []).map((file, index) => ({ file, number: index + 1 }));
    if (!this.catalogMode()) {
      const filter = this.activeFilter();
      return indexed.filter(({ file }) => this.matchesFilter(file, filter));
    }
    const statusTab = this.activeStatusTab();
    const kind = this.kindFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return indexed.filter(({ file, number }) =>
      this.matchesStatusTab(file, statusTab) &&
      this.matchesKindFilter(file, kind) &&
      this.matchesSearchQuery(file, number, query),
    );
  });
  protected readonly selectedMedia = computed<ReviewMedia | null>(() => {
    if (this.catalogMode()) return null;
    const files = this.visibleFiles();
    const id = this.selectedId();
    return (id ? files.find(({ file }) => file.id === id) : files.at(0))?.file ?? null;
  });
  protected readonly selectedFileMissing = computed(() =>
    Boolean(
      this.selectedId() &&
      this.rows() &&
      !this.loading() &&
      !this.listError() &&
      !this.rows()?.some((file) => file.id === this.selectedId()),
    ),
  );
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
  protected readonly spansLoading = signal(false);
  protected readonly spansError = signal('');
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
    this.form.controls.assetType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.assetId.reset('');
      this.syncAssetSelectState();
    });
    const mediaParams = this.reviewFile ? this.route.paramMap : this.route.queryParamMap;
    mediaParams?.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = params.get('mediaId');
      if (id === this.selectedId()) return;
      this.resetSelectionFeedback();
      this.activeFilter.set('all');
      this.selectedId.set(id);
    });
    this.load();
  }

  protected fileRoute(id: string): readonly string[] {
    return ['/missions', this.missionId, 'media-review', id];
  }

  protected mediaReturnUrl(id: string): string {
    if (this.reviewFile) return this.router.serializeUrl(this.router.createUrlTree(this.fileRoute(id)));
    const commands = this.embedded
      ? ['/missions', this.missionId, 'media-review']
      : ['/ai-review', 'mission', this.missionId];
    return this.router.serializeUrl(this.router.createUrlTree(commands, { queryParams: { mediaId: id } }));
  }

  canLeaveMediaReview(): boolean {
    if (this.busy()) {
      this.actionError.set('Đang xử lý. Vui lòng chờ.');
      return false;
    }
    const hasUnsavedManual = Boolean(this.manualBox()) || (Boolean(this.manualMediaId()) && this.form.dirty);
    if (hasUnsavedManual) {
      this.actionError.set('Lưu hoặc hủy biểu mẫu khiếm khuyết trước khi rời trang.');
      return false;
    }
    return true;
  }

  protected load(selectTargetId?: string | null): void {
    if (!this.missionId || this.loading()) return;
    this.mediaRefreshGuard.reset();
    this.pendingVideoResume.clear();
    this.failedPreviewIds.set(new Set());
    this.catalogVideoDurations.set(new Map());
    this.loading.set(true);
    this.listError.set('');
    this.api.list(this.missionId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (rows) => this.applyLoadedRows(rows, selectTargetId),
      error: (err: unknown) => {
        if (isAuthDeniedStatus(err)) this.mediaRefreshGuard.markDenied();
        this.listError.set(this.httpMessage(err, 'Không tải được tệp khảo sát.'));
      },
    });
  }

  private applyLoadedRows(rows: readonly ReviewMedia[], selectTargetId?: string | null): void {
    // Refresh the metadata without moving a new frame in front of the active video.
    const current = this.selectedMedia();
    const previousOrder = new Map((this.rows() ?? []).map((file, index) => [file.id, index]));
    const tail = previousOrder.size;
    this.rows.set([...rows].sort((a, b) => (previousOrder.get(a.id) ?? tail) - (previousOrder.get(b.id) ?? tail)));
    const targetId = selectTargetId ?? current?.id;
    const updated = targetId ? rows.find((file) => file.id === targetId) : undefined;
    if (!updated) return;
    if (!this.matchesFilter(updated, this.activeFilter())) this.activeFilter.set('all');
    if (selectTargetId) {
      this.setSelection(updated.id);
    } else {
      this.selectedId.set(updated.id);
    }
  }

  protected setStatusTab(tab: CatalogStatusTab): void {
    if (this.busy() || this.lookupLoading()) return;
    this.resetSelectionFeedback();
    this.activeStatusTab.set(tab);
  }

  protected onStatusTabKeydown(event: KeyboardEvent, index: number): void {
    const nextIndex = resolveTabKeyIndex(event.key, index, this.statusTabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    this.setStatusTab(this.statusTabs[nextIndex].id);
    const tablist = (event.currentTarget as HTMLElement | null)?.closest('[role="tablist"]');
    tablist?.querySelectorAll<HTMLButtonElement>('button[role="tab"]').item(nextIndex)?.focus();
  }

  protected onSearchInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.searchQuery.set(event.target.value);
    }
  }

  protected onKindChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) return;
    const value = event.target.value;
    if (CATALOG_KINDS.some((kind) => kind === value)) {
      this.kindFilter.set(value as CatalogKindFilter);
    }
  }

  protected resetCatalogFilters(): void {
    this.activeStatusTab.set('all');
    this.kindFilter.set('all');
    this.searchQuery.set('');
  }

  protected catalogTitle(file: ReviewMedia): string {
    return file.fileName || this.mediaLabel(file);
  }

  protected setFilter(filter: MediaFilter): void {
    if (this.busy()) return;
    this.resetSelectionFeedback();
    this.activeFilter.set(filter);
    if (this.catalogMode()) return;
    const id = this.selectedMedia()?.id ?? this.visibleFiles().at(0)?.file.id ?? null;
    this.setSelection(id);
  }

  protected selectMedia(id: string): void {
    if (this.busy()) return;
    const file = this.rows()?.find((item) => item.id === id);
    if (!file || this.selectedMedia()?.id === id) return;
    this.resetSelectionFeedback();
    if (!this.matchesFilter(file, this.activeFilter())) this.activeFilter.set('all');
    this.setSelection(id);
  }

  private setSelection(id: string | null): void {
    if (id === this.selectedId()) return;
    this.selectedId.set(id);
    const handleNavigationFailure = (): void => {
      this.toast.error('Không thể cập nhật địa chỉ trang.');
    };
    if (this.reviewFile && id) {
      try {
        void this.router
          .navigate(this.fileRoute(id), { replaceUrl: true })
          .catch(handleNavigationFailure);
      } catch {
        handleNavigationFailure();
      }
      return;
    }
    if (this.embedded) {
      try {
        void this.router
          .navigate([], {
            relativeTo: this.route,
            queryParams: { mediaId: id },
            replaceUrl: true,
          })
          .catch(handleNavigationFailure);
      } catch {
        handleNavigationFailure();
      }
    }
  }

  protected mediaLabel(file: ReviewMedia): string {
    if (file.parentMediaId) return 'Khung hình đã chụp';
    if (file.kind === 'video') return 'Video khảo sát';
    if (file.kind === 'image') return 'Ảnh khảo sát';
    return 'Tệp khảo sát';
  }

  protected frameTimeLabel(file: ReviewMedia): string {
    return formatMediaTimestamp(file.timestampSeconds);
  }

  protected catalogMetaLine(file: ReviewMedia): string {
    const parts: string[] = [];
    if (file.parentMediaId) {
      const timeText = formatMediaTimestamp(file.timestampSeconds);
      if (timeText !== '—') parts.push(timeText);
    }
    if (file.towerCode) {
      parts.push(`Cột ${file.towerCode}`);
    }
    const count = file.detectedCount;
    if (count !== null && count !== undefined && count > 0) {
      parts.push(`${count} khiếm khuyết`);
    } else {
      parts.push('Chưa có khiếm khuyết');
    }
    return parts.join(' · ');
  }

  protected aiStatusLabel(file: ReviewMedia): string {
    if (file.parentMediaId && (!file.aiProcessingStatus || file.aiProcessingStatus === 'Skipped')) {
      return 'Chụp thủ công';
    }
    return AI_LABELS[file.aiProcessingStatus ?? ''] ?? '—';
  }

  protected reviewTone(status: string | null): string {
    if (status === 'Clean') return 'media-success';
    if (status === 'HasAnomalies') return 'media-error';
    if (status === 'Pending') return 'media-warning';
    return 'media-neutral';
  }

  private matchesStatusTab(file: ReviewMedia, tab: CatalogStatusTab): boolean {
    if (tab === 'all') return true;
    if (tab === 'pending') return file.reviewStatus === 'Pending';
    if (tab === 'hasAnomalies') return file.reviewStatus === 'HasAnomalies';
    return file.reviewStatus === 'Clean';
  }

  private matchesKindFilter(file: ReviewMedia, kind: CatalogKindFilter): boolean {
    if (kind === 'all') return true;
    if (kind === 'frame') return Boolean(file.parentMediaId);
    if (kind === 'image') return file.kind === 'image' && !file.parentMediaId;
    return file.kind === 'video';
  }

  private matchesSearchQuery(file: ReviewMedia, number: number, query: string): boolean {
    if (!query) return true;
    const fields: (string | null | undefined)[] = [
      file.id,
      '#' + number,
      file.fileName,
      this.mediaLabel(file),
      file.towerCode,
      file.spanCode,
    ];
    for (const detection of file.detections ?? []) {
      fields.push(detection.code, detection.name, detection.towerCode, detection.spanCode);
    }
    return fields.some((value) => Boolean(value && value.toLowerCase().includes(query)));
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
      if (isVideo && target instanceof HTMLVideoElement && !this.catalogMode()) {
        const resume = captureVideoResumeState(target);
        if (resume) this.pendingVideoResume.set(mediaId, resume);
      }
      this.refreshExpiredMedia(mediaId, isVideo);
      return;
    }
    if (this.catalogMode()) {
      // Catalog cards fall back to static label when preview fails without blocking the remaining list.
      this.markFailedPreview(mediaId);
      return;
    }
    if (isVideo && !this.mediaRefreshGuard.denied) {
      this.videoLoadFailed();
    }
  }

  protected onCatalogVideoMetadata(event: Event, mediaId: string): void {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    const formatted = formatMediaTimestamp(video.duration);
    this.catalogVideoDurations.update((prev) => {
      if (prev.get(mediaId) === formatted) return prev;
      const next = new Map(prev);
      next.set(mediaId, formatted);
      return next;
    });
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
        if (this.catalogMode()) {
          this.markFailedPreview(mediaId);
          return;
        }
        this.actionError.set(this.httpMessage(err, 'Không tải lại được liên kết tư liệu.'));
      },
    });
  }

  private markFailedPreview(mediaId: string): void {
    this.failedPreviewIds.update((prev) => {
      if (prev.has(mediaId)) return prev;
      const next = new Set(prev);
      next.add(mediaId);
      return next;
    });
    this.catalogVideoDurations.update((prev) => {
      if (!prev.has(mediaId)) return prev;
      const next = new Map(prev);
      next.delete(mediaId);
      return next;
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
      if (!this.destroyRef.destroyed) {
        this.write(this.api.capture(this.missionId, mediaId, jpeg, timestamp), 'Đã lưu khung hình.', false, true);
      }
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

  protected detectionDisplayLabel(detection: { readonly code: string | null; readonly name: string | null }): string {
    return defectCategoryLabel(detection.name, detection.code);
  }

  protected detectionTooltip(detection: { readonly id: string; readonly code: string | null; readonly name: string | null }): string {
    const shortId = '#' + detection.id.slice(0, 8);
    return detection.code ? `${detection.code} ${shortId}` : shortId;
  }

  protected retryLoadSpans(): void {
    this.loadMissionSpans();
  }

  protected isManualSpanBlocked(): boolean {
    return (
      this.form.controls.assetType.value === 'Span' &&
      (this.spansLoading() || Boolean(this.spansError()) || this.spans().length === 0)
    );
  }

  private syncAssetSelectState(): void {
    if (this.isManualSpanBlocked()) {
      this.form.controls.assetId.disable({ emitEvent: false });
      return;
    }
    this.form.controls.assetId.enable({ emitEvent: false });
  }

  private loadMissionSpans(): void {
    this.spansLoading.set(true);
    this.spansError.set('');
    this.syncAssetSelectState();
    this.lookup
      .getMissionSpans(this.missionId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.spansLoading.set(false);
          this.syncAssetSelectState();
        }),
      )
      .subscribe({
        next: (spans) => {
          this.spansLoading.set(false);
          this.spans.set(
            spans.flatMap((item) => (item.spanId ? [{ id: item.spanId, label: item.spanCode || item.spanId }] : [])),
          );
          this.syncAssetSelectState();
        },
        error: (err: unknown) => {
          this.spansLoading.set(false);
          this.spans.set([]);
          this.spansError.set(this.httpMessage(err, 'Không tải được khoảng cột của nhiệm vụ.'));
          this.syncAssetSelectState();
        },
      });
  }

  protected openManual(mediaId: string): void {
    if (!this.canReview() || this.busy() || this.lookupLoading()) return;
    if (this.selectedMedia()?.kind === 'video') return;
    this.actionError.set('');
    this.feedback.set('');
    this.spansError.set('');
    this.form.reset();
    this.clearManualBox();
    this.manualMediaId.set(mediaId);
    this.lookupLoading.set(true);
    this.loadMissionSpans();
    forkJoin({
      categories: this.api.categories(),
      towers: this.lookup.getMissionTargets(this.missionId),
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.lookupLoading.set(false))).subscribe({
      next: ({ categories, towers }) => {
        this.categories.set(categories);
        this.towers.set(towers.flatMap((item) => item.towerId ? [{ id: item.towerId, label: item.towerCode || item.towerId }] : []));
        this.syncAssetSelectState();
      },
      error: (err: unknown) => {
        this.manualMediaId.set('');
        this.actionError.set(this.httpMessage(err, 'Không tải được danh mục hoặc phạm vi nhiệm vụ.'));
      },
    });
  }

  protected closeManual(): void {
    this.manualMediaId.set('');
    this.clearManualBox();
    this.form.reset();
  }

  protected clearManualBox(): void {
    this.drawStart = null;
    this.manualBox.set(null);
  }

  protected startBox(event: PointerEvent, canvas: HTMLElement, picture: HTMLImageElement): void {
    if (
      !this.canReview() ||
      !this.manualMediaId() ||
      this.busy() ||
      event.button !== 0 ||
      this.drawStart ||
      !picture.naturalWidth
    ) {
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    this.drawStart = {
      ...clientPointToNormalized(event.clientX, event.clientY, bounds),
      pointerId: event.pointerId,
    };
    this.manualBox.set(null);
    canvas.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  protected moveBox(event: PointerEvent, canvas: HTMLElement): void {
    const start = this.drawStart;
    if (!start || event.pointerId !== start.pointerId) return;
    const end = clientPointToNormalized(event.clientX, event.clientY, canvas.getBoundingClientRect());
    this.manualBox.set(rectFromDrag(start.x, start.y, end.x, end.y));
  }

  protected finishBox(event: PointerEvent, canvas: HTMLElement): void {
    this.moveBox(event, canvas);
    if (event.pointerId === this.drawStart?.pointerId) this.drawStart = null;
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
    const box = this.manualBox();
    const fields = {
      categoryCode,
      severity,
      description: notes,
      ...(box ? { boundingBox: JSON.stringify(box) } : {}),
    };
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

  private write(
    result: Observable<unknown>,
    success: string,
    closeForm = false,
    selectCapturedFrame = false,
  ): void {
    this.busy.set(true);
    this.actionError.set('');
    this.feedback.set('');
    result.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: (response) => {
        if (asRecord(response)?.['success'] === false) {
          this.actionError.set('Máy chủ không lưu được kết quả thẩm định.');
          return;
        }
        const capturedId = selectCapturedFrame
          ? readFirstString(asRecord(unwrapApiData(response)), ['id']) || null
          : null;
        if (closeForm) {
          this.closeManual();
          this.reviewChanges.publish(this.missionId);
        }
        this.feedback.set(success);
        this.load(capturedId);
      },
      error: (err: unknown) => this.actionError.set(this.httpMessage(err, 'Không lưu được kết quả thẩm định.')),
    });
  }
}

function resolveTabKeyIndex(key: string, currentIndex: number, total: number): number | null {
  if (total <= 0) return null;
  if (key === 'ArrowRight') return (currentIndex + 1) % total;
  if (key === 'ArrowLeft') return (currentIndex - 1 + total) % total;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return null;
}
