import { HttpErrorResponse } from '@angular/common/http';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, EMPTY, expand, finalize, map, Observable, reduce, Subject, Subscription } from 'rxjs';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { defectStatusColorClass, detectionStatusLabel, statusColorClass } from '../../../../shared/status/status';
import { ToastService } from '../../../../core/toast/toast.service';
import { DEFAULT_PAGE_SIZE, isGuid, resolveDetectionAsset, ResolvedDetectionAsset } from '../../../../shared/utils';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import {
  LabelStatus,
  LearningAcceptanceStatus,
  SaveImageLabelsResult,
} from '../../active-learning/active-learning.models';
import { LabelEditorModal } from '../../active-learning/label-editor-modal/label-editor-modal';
import {
  AnomalyApi,
  anomalyErrorMessage,
  AnomalyItem,
  AnomalyPage,
  EXECUTION_LOCATION_LABELS,
  groupSuperseded,
} from '../../data-access/anomaly-api';

type ReviewStatusFilter = 'Pending' | 'Confirmed' | 'Rejected' | 'Labeling';

const GUID_NOT_FOUND_MESSAGE = 'Không tìm thấy khiếm khuyết';
const GUID_LOOKUP_ERROR_FALLBACK = 'Không thể tra cứu khiếm khuyết theo mã.';

const PRIORITY_SCAN_SIZE = 100;

@Component({
  selector: 'app-detection-list',
  imports: [FeedbackToast, DatePipe, RouterLink, Pagination, LabelEditorModal],
  templateUrl: './detection-list.html',
  styleUrl: './detection-list.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetectionList {
  private readonly api = inject(AnomalyApi);
  private readonly activeLearning = inject(ActiveLearningGateway);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchSubject = new Subject<string>();
  private activeSub: Subscription | null = null;

  protected readonly activeLearningEnabled = this.activeLearning.enabled;
  protected readonly activeLearningLocalMode = this.activeLearning.isLocalMode;
  protected readonly editingLabelItem = signal<AnomalyItem | null>(null);
  protected readonly submittingLearningId = signal<string | null>(null);

  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loading = computed(() => this.initialLoading() || this.fetching());
  protected readonly error = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  protected readonly search = signal('');
  protected readonly priorityFilter = signal<'' | 'emergency' | 'normal'>('');
  protected readonly viewMode = signal<'grid' | 'table'>('grid');
  protected readonly showSuperseded = signal(false);
  protected readonly statusFilter = signal<ReviewStatusFilter>('Pending');
  protected readonly pendingCount = signal<number | null>(null);
  // Tổng của tab Xác nhận / Từ chối (null = chưa đọc được, hiện "—" thay vì 0 giả).
  protected readonly confirmedCount = signal<number | null>(null);
  protected readonly rejectedCount = signal<number | null>(null);
  // Lưu kích thước ảnh gốc theo từng item để quy đổi tọa độ pixel sang %.
  private readonly imageDimensions = signal<ReadonlyMap<string, { readonly w: number; readonly h: number }>>(new Map());
  protected readonly executionLabels = EXECUTION_LOCATION_LABELS;
  protected readonly skeletonRows = Array.from({ length: 10 }, (_, i) => i + 1);
  protected readonly skeletonCards = Array.from({ length: 6 }, (_, i) => i + 1);

  protected readonly response = signal<AnomalyPage>({
    items: [],
    totalCount: 0,
    pageIndex: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    totalPages: 1,
  });

  private readonly grouping = computed(() => groupSuperseded(this.response().items));

  protected readonly hiddenSupersededCount = computed(() => this.grouping().hiddenCount);

  protected readonly displayedItems = computed<readonly AnomalyItem[]>(() => {
    const base = this.grouping().visible;
    const priority = this.priorityFilter();
    const filtered =
      priority === 'emergency'
        ? base.filter((item) => this.isEmergencyItem(item))
        : priority === 'normal'
          ? base.filter((item) => !this.isEmergencyItem(item))
          : [...base];

    // Default sort: Khẩn cấp > Bình thường, then newest (createdAt desc)
    return filtered.sort((a, b) => {
      const aEm = this.isEmergencyItem(a) ? 1 : 0;
      const bEm = this.isEmergencyItem(b) ? 1 : 0;
      if (aEm !== bEm) return bEm - aEm;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  });

  protected readonly hasActiveFilters = computed(() =>
    Boolean(this.search().trim() || this.priorityFilter()),
  );

  protected readonly emptyStateTitle = computed(() => {
    switch (this.statusFilter()) {
      case 'Confirmed':
        return 'Chưa có phát hiện nào được chấp nhận';
      case 'Rejected':
        return 'Không có phát hiện nào bị từ chối';
      case 'Labeling':
        return 'Chưa có ảnh bị từ chối nào để sửa nhãn';
      case 'Pending':
      default:
        return 'Không có phát hiện nào cần thẩm định';
    }
  });

  protected readonly emptyStateDescription = computed(() => {
    switch (this.statusFilter()) {
      case 'Confirmed':
        return 'Các kết quả phát hiện khiếm khuyết sau khi được chấp nhận sẽ hiển thị tại đây.';
      case 'Rejected':
        return 'Các kết quả phát hiện bị từ chối hoặc báo động giả sẽ hiển thị tại đây.';
      case 'Labeling':
        return 'Các ảnh đã bị từ chối sẽ xuất hiện tại đây để chuyên viên sửa nhãn và gửi thử cho AI học.';
      case 'Pending':
      default:
        return 'Tất cả các kết quả phát hiện khiếm khuyết đã được xử lý hoàn tất hoặc không có dữ liệu phù hợp.';
    }
  });

  protected onCardImageLoad(itemId: string, event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

    const current = this.imageDimensions().get(itemId);
    if (current && current.w === img.naturalWidth && current.h === img.naturalHeight) return;

    this.imageDimensions.update((prev) => {
      const next = new Map(prev);
      next.set(itemId, { w: img.naturalWidth, h: img.naturalHeight });
      return next;
    });
  }

  protected cardBoxStyle(item: AnomalyItem): { left: string; top: string; width: string; height: string } | null {
    const box = item.boundingBox;
    if (!box || box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0) return null;

    // Tọa độ chuẩn hóa dạng 0..1
    const isUnitNormalized =
      box.x <= 1 &&
      box.y <= 1 &&
      box.width <= 1 &&
      box.height <= 1 &&
      box.x + box.width <= 1.005 &&
      box.y + box.height <= 1.005;
    if (isUnitNormalized) {
      return {
        left: `${box.x * 100}%`,
        top: `${box.y * 100}%`,
        width: `${box.width * 100}%`,
        height: `${box.height * 100}%`,
      };
    }

    const dims = this.imageDimensions().get(item.id);
    const naturalW = dims?.w ?? 0;
    const naturalH = dims?.h ?? 0;

    // Tọa độ dạng phần trăm 0..100 (bỏ qua nếu thực chất là pixel trên ảnh nhỏ <= 320px)
    const fitsPercent =
      (box.isNormalized || (box.x <= 100 && box.y <= 100 && box.width <= 100 && box.height <= 100)) &&
      box.x + box.width <= 100.5 &&
      box.y + box.height <= 100.5;
    if (fitsPercent && !(naturalW > 0 && naturalW <= 320 && box.x + box.width > naturalW * 0.95)) {
      return { left: `${box.x}%`, top: `${box.y}%`, width: `${box.width}%`, height: `${box.height}%` };
    }

    // Tọa độ pixel: bắt buộc chờ ảnh load xong để có naturalWidth/naturalHeight chính xác
    if (naturalW <= 0 || naturalH <= 0) return null;
    if (box.x + box.width > naturalW * 1.02 || box.y + box.height > naturalH * 1.02) return null;

    return {
      left: `${Math.max(0, Math.min(95, (box.x / naturalW) * 100))}%`,
      top: `${Math.max(0, Math.min(95, (box.y / naturalH) * 100))}%`,
      width: `${Math.min(100, (box.width / naturalW) * 100)}%`,
      height: `${Math.min(100, (box.height / naturalH) * 100)}%`,
    };
  }

  constructor() {
    let initialLoadStarted = false;
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const p = (params.get('priority') ?? '').trim().toLowerCase();
        this.priorityFilter.set(p === 'emergency' || p === 'normal' ? p : '');
        const status = params.get('status');
        if (status !== 'Pending' && status !== 'Confirmed' && status !== 'Rejected') return;
        if (initialLoadStarted) this.setStatusFilter(status);
        else this.statusFilter.set(status);
      });

    this.searchSubject
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((query) => {
        this.search.set(query);
        const trimmed = query.trim();
        if (isGuid(trimmed)) {
          this.lookupByGuid(trimmed);
          return;
        }
        this.page.set(1);
        this.load();
      });

    this.destroyRef.onDestroy(() => {
      this.activeSub?.unsubscribe();
    });

    initialLoadStarted = true;
    this.load();
  }

  protected setStatusFilter(nextFilter: ReviewStatusFilter): void {
    // Chặn mở tab Sửa nhãn khi Active Learning đang tắt trong vận hành (MASTER_SYSTEM_SPEC.md Mục 2).
    if (nextFilter === 'Labeling' && !this.activeLearningEnabled) return;
    if (this.statusFilter() === nextFilter) return;
    this.statusFilter.set(nextFilter);
    this.page.set(1);
    this.load();
  }

  protected load(): void {
    const trimmedSearch = this.search().trim();
    if (isGuid(trimmedSearch)) {
      this.lookupByGuid(trimmedSearch);
      return;
    }

    this.activeSub?.unsubscribe();
    this.fetching.set(true);
    this.error.set('');

    const filter = this.statusFilter();
    this.fetchList(filter);
  }

  // Tra cứu trực tiếp theo GUID in trên biên bản PDF mà không xóa rỗng danh sách hiện tại khi lỗi.
  private lookupByGuid(guid: string): void {
    this.activeSub?.unsubscribe();
    this.fetching.set(true);
    this.error.set('');

    this.activeSub = this.api
      .getAnomalyById(guid)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.initialLoading.set(false);
          this.fetching.set(false);
        }),
      )
      .subscribe({
        next: (item) => {
          if (!item) {
            this.error.set(GUID_NOT_FOUND_MESSAGE);
            return;
          }
          this.openDetail(item);
        },
        error: (err: unknown) => {
          this.error.set(this.guidLookupErrorMessage(err));
        },
      });
  }

  private guidLookupErrorMessage(err: unknown): string {
    if (err instanceof HttpErrorResponse && err.status === 404) {
      return GUID_NOT_FOUND_MESSAGE;
    }
    return anomalyErrorMessage(err, GUID_LOOKUP_ERROR_FALLBACK);
  }

  /**
   * Đọc tổng cả 3 tab bằng trang 1 dòng (kể cả khi mở thẳng tab khác từ dashboard, Chưa duyệt không về 0);
   * lỗi giữ null để hiện "—".
   */
  private fetchReviewedCounts(search: string): void {
    const countParams = { pageIndex: 1, pageSize: 1, search };
    // Đang ở tab Chưa duyệt thì tổng đã có từ chính lần tải danh sách.
    if (this.statusFilter() !== 'Pending') {
      this.api.listPending(countParams).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (res) => this.pendingCount.set(res.totalCount),
        error: () => this.pendingCount.set(null),
      });
    }
    this.api.listReviewed('Confirmed', countParams).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => this.confirmedCount.set(res.totalCount),
      error: () => this.confirmedCount.set(null),
    });
    this.api.listReviewed('Rejected', countParams).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => this.rejectedCount.set(res.totalCount),
      error: () => this.rejectedCount.set(null),
    });
  }

  private fetchList(filter: ReviewStatusFilter): void {
    const params = {
      pageIndex: this.page(),
      pageSize: this.pageSize(),
      search: this.search(),
    };
    if (typeof this.api.listReviewed === 'function') this.fetchReviewedCounts(params.search);

    const request = (p: typeof params): Observable<AnomalyPage> =>
      filter === 'Pending'
        ? this.api.listPending(p)
        : filter === 'Confirmed'
          ? this.api.listReviewed('Confirmed', p)
          : this.api.listReviewed('Rejected', p);
    const priority = this.priorityFilter();
    const req$ = priority ? this.filteredByPriority(request, params, priority) : request(params);

    this.activeSub = req$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.initialLoading.set(false);
          this.fetching.set(false);
        }),
      )
      .subscribe({
        next: (res) => {
          this.response.set(res);
          if (filter === 'Pending' && !priority) {
            this.pendingCount.set(res.totalCount);
          }
        },
        error: (err: unknown) =>
          this.error.set(anomalyErrorMessage(err, 'Không thể tải danh sách kết quả thẩm định.')),
      });
  }

  protected onSearchInput(event: Event): void {
    this.searchSubject.next((event.target as HTMLInputElement).value);
  }

  protected onShowSupersededChange(event: Event): void {
    this.showSuperseded.set((event.target as HTMLInputElement).checked);
  }

  protected onPriorityChange(event: Event): void {
    const val = ((event.target as HTMLSelectElement | null)?.value ?? '') as '' | 'emergency' | 'normal';
    this.priorityFilter.set(val);
    this.page.set(1);
    this.load();
  }

  /**
   * BE không lọc theo mức độ: đọc hết các trang của tab, lọc khẩn cấp/bình thường như trên thẻ,
   * rồi tự phân trang để tổng số và số trang khớp với bộ lọc (không còn "298 bản ghi" khi chỉ lọc 20 dòng).
   */
  private filteredByPriority(
    request: (p: { pageIndex: number; pageSize: number; search: string }) => Observable<AnomalyPage>,
    params: { pageIndex: number; pageSize: number; search: string },
    priority: 'emergency' | 'normal',
  ): Observable<AnomalyPage> {
    const fetch = (pageIndex: number) => request({ pageIndex, pageSize: PRIORITY_SCAN_SIZE, search: params.search });
    return fetch(1).pipe(
      expand((res) => (res.pageIndex < res.totalPages ? fetch(res.pageIndex + 1) : EMPTY)),
      reduce((rows, res) => [...rows, ...res.items], [] as AnomalyItem[]),
      map((rows) => {
        const matched = rows.filter((item) => (priority === 'emergency') === this.isEmergencyItem(item));
        const totalPages = Math.max(1, Math.ceil(matched.length / params.pageSize));
        const pageIndex = Math.min(Math.max(1, params.pageIndex), totalPages);
        const start = (pageIndex - 1) * params.pageSize;
        return {
          items: matched.slice(start, start + params.pageSize),
          totalCount: matched.length,
          pageIndex,
          pageSize: params.pageSize,
          totalPages,
        };
      }),
    );
  }

  protected resetFilters(): void {
    this.search.set('');
    this.priorityFilter.set('');
    this.showSuperseded.set(false);
    this.page.set(1);
    this.load();
  }

  protected supersededCountFor(item: AnomalyItem): number {
    return this.grouping().supersededByReplacement.get(item.id)?.length ?? 0;
  }

  protected openDetail(item: AnomalyItem): void {
    void this.router.navigate(['/ai-review', item.id], {
      state: { anomaly: item, superseded: this.grouping().supersededByReplacement.get(item.id) ?? [] },
    });
  }

  protected setPage(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.response().totalPages || nextPage === this.page()) return;
    this.page.set(nextPage);
    this.load();
  }

  protected statusText(item: AnomalyItem): string {
    if (item.supersededById) return 'Đã thay thế';
    if (!item.validationStatus || item.validationStatus === 'Unknown') return 'Thiếu dữ liệu';
    return detectionStatusLabel(item.validationStatus);
  }

  protected itemStatusColorClass(item: AnomalyItem): string {
    if (item.supersededById) return statusColorClass('CANCELLED');
    return defectStatusColorClass(item.validationStatus);
  }

  protected assetFor(item: AnomalyItem): ResolvedDetectionAsset {
    return resolveDetectionAsset(item);
  }

  protected isEmergencyItem(item: AnomalyItem): boolean {
    if (item.isEmergency) return true;
    const sev = item.severity;
    if (sev === null || sev === undefined) return false;
    return sev >= 4;
  }

  protected isItemFinalized(item: AnomalyItem): boolean {
    return (
      item.validationStatus === 'Confirmed' ||
      item.validationStatus === 'Rejected' ||
      item.validationStatus === 'Resolved'
    );
  }

  protected labelStatusFor(item: AnomalyItem): LabelStatus | null {
    return this.activeLearning.statusFor(item);
  }

  protected learningStatusFor(item: AnomalyItem): LearningAcceptanceStatus | null {
    return this.activeLearning.learningStatusFor(item);
  }

  protected openLabelEditorFor(item: AnomalyItem): void {
    if (!this.activeLearningEnabled) return;
    this.editingLabelItem.set(item);
  }

  protected closeLabelEditor(): void {
    this.editingLabelItem.set(null);
  }

  protected onListLabelsSaved(result: SaveImageLabelsResult): void {
    this.editingLabelItem.set(null);
    const msg =
      result.labelStatus === 'FullyReviewed'
        ? 'Đã lưu nhãn toàn ảnh (Đã gắn nhãn). Bạn có thể bấm "Gửi AI học" để kiểm tra.'
        : 'Đã lưu nhãn ở trạng thái Nháp.';
    this.toast.success(msg);
  }

  protected submitForAiLearning(item: AnomalyItem): void {
    if (!this.activeLearningEnabled || this.submittingLearningId()) return;
    this.submittingLearningId.set(item.id);
    this.activeLearning
      .submitForLearning(item)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.submittingLearningId.set(null)),
      )
      .subscribe({
        next: (res) => {
          if (res.status === 'Accepted') {
            this.toast.success(res.message);
          } else {
            this.toast.warning(res.message);
          }
        },
        error: () => {
          this.toast.error('Không thể gửi ảnh kiểm tra học AI.');
        },
      });
  }

  protected handleImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.style.display = 'none';
  }
}
