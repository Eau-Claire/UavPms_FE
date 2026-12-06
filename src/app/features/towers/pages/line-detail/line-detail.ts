import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { TowerSummary } from '../../../../models/assets.models';
import { SpanPage, TransmissionLineDetail } from '../../../../models/lines.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError, readBackendError } from '../../../../shared/errors/business-error-messages';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { LinesApi } from '../../data-access/lines-api';

const SPAN_PAGE_SIZE = 20;
const HTTP_NOT_FOUND = 404;
const EMPTY_SPANS: SpanPage = { items: [], pagination: { page: 1, pageSize: SPAN_PAGE_SIZE, totalItems: 0, totalPages: 1 } };

/**
 * `/lines/:id`: thông tin tuyến, thứ tự cột (reorder) và khoảng cột (`GET /spans`).
 * Reorder phải gửi đủ mọi cột đang hoạt động của tuyến (BE-REQ-201 FR-004); cột ngừng hoạt động không nối lại tự động.
 */
@Component({
  selector: 'app-line-detail',
  imports: [DecimalPipe, RouterLink, DataState, Pagination, FeedbackToast],
  templateUrl: './line-detail.html',
  styleUrl: './line-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineDetail {
  private readonly api = inject(LinesApi);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Route parameter (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly spanPageSize = SPAN_PAGE_SIZE;
  protected readonly detail = signal<TransmissionLineDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal('');

  /** Thứ tự đang chỉnh (chỉ cột đang hoạt động), chưa gửi BE. */
  protected readonly orderedTowers = signal<readonly TowerSummary[]>([]);
  protected readonly reordering = signal(false);
  protected readonly reorderError = signal('');

  protected readonly spans = signal<SpanPage>(EMPTY_SPANS);
  protected readonly spansLoading = signal(false);
  protected readonly spansError = signal('');
  protected readonly includeInactiveSpans = signal(false);

  protected readonly inactiveTowers = computed(() => (this.detail()?.towers ?? []).filter((tower) => tower.isActive === false));

  protected readonly orderChanged = computed(() => {
    const original = this.activeTowers(this.detail()?.towers ?? []).map((tower) => tower.id);
    const current = this.orderedTowers().map((tower) => tower.id);
    return current.some((id, index) => id !== original[index]);
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.load(id);
        this.loadSpans(1);
      });
    });
  }

  protected load(id = this.id()): void {
    this.loading.set(true);
    this.error.set('');
    this.notFound.set(false);
    this.api
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          this.orderedTowers.set(this.activeTowers(detail.towers));
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.detail.set(null);
          // Ngoài vùng hoặc đã xóa: BE trả 404 (BE-REQ-201 Q3).
          if (readBackendError(error).status === HTTP_NOT_FOUND) {
            this.notFound.set(true);
            return;
          }
          this.error.set(describeHttpError(error, 'Không thể tải chi tiết tuyến dây.'));
        },
      });
  }

  protected loadSpans(page = this.spans().pagination.page): void {
    this.spansLoading.set(true);
    this.spansError.set('');
    this.api
      .listSpans({ page, pageSize: SPAN_PAGE_SIZE, transmissionLineId: this.id(), includeInactive: this.includeInactiveSpans() })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.spansLoading.set(false)))
      .subscribe({
        next: (result) => this.spans.set(result),
        error: (error: unknown) => this.spansError.set(describeHttpError(error, 'Không thể tải danh sách khoảng cột.')),
      });
  }

  protected toggleInactiveSpans(event: Event): void {
    this.includeInactiveSpans.set((event.target as HTMLInputElement | null)?.checked ?? false);
    this.loadSpans(1);
  }

  protected moveTower(index: number, offset: -1 | 1): void {
    const target = index + offset;
    const list = [...this.orderedTowers()];
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.orderedTowers.set(list);
  }

  protected resetOrder(): void {
    this.orderedTowers.set(this.activeTowers(this.detail()?.towers ?? []));
    this.reorderError.set('');
  }

  protected saveOrder(): void {
    const ids = this.orderedTowers().map((tower) => tower.id);
    if (!ids.length || this.reordering()) return;
    this.reordering.set(true);
    this.reorderError.set('');
    this.api
      .reorder(this.id(), ids)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.reordering.set(false)))
      .subscribe({
        next: () => {
          this.toast.success('Đã lưu thứ tự cột trên tuyến.');
          this.load();
          this.loadSpans(1);
        },
        // RESOURCE_IN_ACTIVE_MISSION / INVALID_TOWER_REORDER_LIST hiện đúng lý do, giữ thứ tự đang chỉnh để người dùng xem lại.
        error: (error: unknown) => this.reorderError.set(describeHttpError(error, 'Không thể lưu thứ tự cột.')),
      });
  }

  protected statusLabel(isActive: boolean | null | undefined): string {
    if (isActive === null || isActive === undefined) return '—';
    return isActive ? 'Hoạt động' : 'Ngừng hoạt động';
  }

  protected statusClass(isActive: boolean | null | undefined): string {
    if (isActive === null || isActive === undefined) return '';
    return isActive ? 'text-emerald-600 font-medium' : 'text-amber-700 font-medium';
  }

  /** BE trả `towers[]` theo `SequenceOrder ASC`; chỉ cột đang hoạt động tham gia reorder. */
  private activeTowers(towers: readonly TowerSummary[]): readonly TowerSummary[] {
    return towers.filter((tower) => tower.isActive !== false);
  }
}
