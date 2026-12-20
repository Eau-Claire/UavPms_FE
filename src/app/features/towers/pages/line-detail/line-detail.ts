import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, expand, finalize, reduce } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { TowerSummary } from '../../../../models/assets.models';
import { RegionLookup } from '../../../../models/assets.models';
import { SpanSummary, TransmissionLineDetail, TransmissionLineUpdateRequest } from '../../../../models/lines.models';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError, readBackendError } from '../../../../shared/errors/business-error-messages';
import { DEFAULT_PAGE_SIZE } from '../../../../shared/utils';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { LineFormDialog } from '../../components/line-form-dialog/line-form-dialog';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';

const TOWER_PAGE_SIZE = DEFAULT_PAGE_SIZE;
const SPAN_PAGE_SIZE = DEFAULT_PAGE_SIZE;
const SPAN_SCAN_SIZE = 100;
const HTTP_NOT_FOUND = 404;

type LineDetailTab = 'towers' | 'spans';

interface IndexedTower {
  readonly tower: TowerSummary;
  readonly index: number;
}

/**
 * `/lines/:id`: thông tin tuyến, thứ tự cột (reorder) và khoảng cột (`GET /spans`).
 * Reorder phải gửi đủ mọi cột đang hoạt động của tuyến (BE-REQ-201 FR-004); cột ngừng hoạt động không nối lại tự động.
 */
@Component({
  selector: 'app-line-detail',
  imports: [DecimalPipe, RouterLink, DataState, Pagination, FeedbackToast, LineFormDialog, ConfirmDialog],
  templateUrl: './line-detail.html',
  styleUrl: './line-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineDetail {
  private readonly api = inject(LinesApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Route parameter (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly towerPageSize = TOWER_PAGE_SIZE;
  protected readonly spanPageSize = SPAN_PAGE_SIZE;
  protected readonly activeTab = signal<LineDetailTab>('towers');
  protected readonly towerSearch = signal('');
  protected readonly towerPage = signal(1);
  protected readonly detail = signal<TransmissionLineDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal('');

  /** Thứ tự đang chỉnh (chỉ cột đang hoạt động), chưa gửi BE. */
  protected readonly orderedTowers = signal<readonly TowerSummary[]>([]);
  protected readonly reordering = signal(false);
  protected readonly reorderError = signal('');

  // Khoảng cột của một tuyến ít (vài chục): tải hết rồi lọc/tìm/phân trang ở FE, đồng bộ với tab Cột.
  protected readonly allSpans = signal<readonly SpanSummary[]>([]);
  protected readonly spanSearch = signal('');
  protected readonly spanPage = signal(1);
  protected readonly spansLoading = signal(false);
  protected readonly spansError = signal('');
  protected readonly includeInactiveSpans = signal(false);
  protected readonly includeInactiveTowers = signal(false);

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  protected readonly statusOpen = signal(false);
  protected readonly statusBusy = signal(false);
  protected readonly statusError = signal('');
  protected readonly statusAction = computed(() => this.detail()?.line.isActive === false ? 'Kích hoạt lại' : 'Ngừng hoạt động');

  protected readonly inactiveTowers = computed(() => (this.detail()?.towers ?? []).filter((tower) => tower.isActive === false));

  protected readonly filteredTowers = computed<readonly IndexedTower[]>(() => {
    const query = this.towerSearch().trim().toLowerCase();
    // Bật "Chỉ hiện đã ngưng hoạt động" thì chỉ còn cột đã ngưng (không trộn với cột đang hoạt động).
    const list = this.includeInactiveTowers()
      ? this.inactiveTowers().map((tower): IndexedTower => ({ tower, index: -1 }))
      : this.orderedTowers().map((tower, index): IndexedTower => ({ tower, index }));
    if (!query) return list;
    return list.filter(({ tower }) =>
      [tower.towerCode, tower.towerType, tower.address].some((field) => (field ?? '').toLowerCase().includes(query)),
    );
  });

  protected readonly towerTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredTowers().length / TOWER_PAGE_SIZE)),
  );

  protected readonly pagedTowers = computed<readonly IndexedTower[]>(() => {
    const currentPage = Math.min(Math.max(1, this.towerPage()), this.towerTotalPages());
    const start = (currentPage - 1) * TOWER_PAGE_SIZE;
    return this.filteredTowers().slice(start, start + TOWER_PAGE_SIZE);
  });

  protected readonly filteredSpans = computed<readonly SpanSummary[]>(() => {
    const inactiveOnly = this.includeInactiveSpans();
    const query = this.spanSearch().trim().toLowerCase();
    return this.allSpans()
      .filter((span) => (inactiveOnly ? span.isActive === false : span.isActive !== false))
      .filter((span) => !query || [span.spanCode, span.fromTowerCode, span.toTowerCode]
        .some((field) => (field ?? '').toLowerCase().includes(query)))
      .slice()
      .sort((a, b) => (a.sequenceOrder ?? Number.MAX_SAFE_INTEGER) - (b.sequenceOrder ?? Number.MAX_SAFE_INTEGER));
  });

  protected readonly activeSpanCount = computed(() => this.allSpans().filter((span) => span.isActive !== false).length);

  protected readonly spanTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredSpans().length / SPAN_PAGE_SIZE)),
  );

  protected readonly pagedSpans = computed<readonly SpanSummary[]>(() => {
    const currentPage = Math.min(Math.max(1, this.spanPage()), this.spanTotalPages());
    const start = (currentPage - 1) * SPAN_PAGE_SIZE;
    return this.filteredSpans().slice(start, start + SPAN_PAGE_SIZE);
  });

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
        this.loadSpans();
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
          this.error.set(describeHttpError(error, 'Không thể tải chi tiết đường dây.'));
        },
      });
  }

  protected loadSpans(): void {
    this.spansLoading.set(true);
    this.spansError.set('');
    // Đọc mọi trang (kèm đã ngừng) rồi lọc ở FE; mỗi tuyến chỉ vài chục khoảng cột.
    const fetch = (page: number) =>
      this.api.listSpans({ page, pageSize: SPAN_SCAN_SIZE, transmissionLineId: this.id(), includeInactive: true });
    fetch(1)
      .pipe(
        expand(({ pagination }) => (pagination.page < pagination.totalPages ? fetch(pagination.page + 1) : EMPTY)),
        reduce((rows, response) => [...rows, ...response.items], [] as SpanSummary[]),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.spansLoading.set(false)),
      )
      .subscribe({
        next: (result) => this.allSpans.set(result),
        error: (error: unknown) => this.spansError.set(describeHttpError(error, 'Không thể tải danh sách khoảng cột.')),
      });
  }

  protected selectTab(tab: LineDetailTab): void {
    this.activeTab.set(tab);
  }

  protected onTabKeydown(event: KeyboardEvent, towersBtn: HTMLButtonElement, spansBtn: HTMLButtonElement): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const next: LineDetailTab =
      event.key === 'Home' ? 'towers'
      : event.key === 'End' ? 'spans'
      : this.activeTab() === 'towers' ? 'spans' : 'towers';
    this.activeTab.set(next);
    (next === 'towers' ? towersBtn : spansBtn).focus();
  }

  protected onTowerSearch(event: Event): void {
    this.towerSearch.set((event.target as HTMLInputElement | null)?.value ?? '');
    this.towerPage.set(1);
  }

  protected goToTowerPage(page: number): void {
    this.towerPage.set(Math.min(Math.max(1, page), this.towerTotalPages()));
  }

  protected toggleInactiveTowers(event: Event): void {
    this.includeInactiveTowers.set((event.target as HTMLInputElement | null)?.checked ?? false);
    this.towerPage.set(1);
  }

  protected toggleInactiveSpans(event: Event): void {
    this.includeInactiveSpans.set((event.target as HTMLInputElement | null)?.checked ?? false);
    this.spanPage.set(1);
  }

  protected onSpanSearch(event: Event): void {
    this.spanSearch.set((event.target as HTMLInputElement | null)?.value ?? '');
    this.spanPage.set(1);
  }

  protected goToSpanPage(page: number): void {
    this.spanPage.set(Math.min(Math.max(1, page), this.spanTotalPages()));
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
          this.loadSpans();
        },
        // RESOURCE_IN_ACTIVE_MISSION / INVALID_TOWER_REORDER_LIST hiện đúng lý do, giữ thứ tự đang chỉnh để người dùng xem lại.
        error: (error: unknown) => this.reorderError.set(describeHttpError(error, 'Không thể lưu thứ tự cột.')),
      });
  }

  protected openEdit(): void {
    this.formError.set('');
    this.formOpen.set(true);
    if (this.regions().length) return;
    this.regionsApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (regions) => this.regions.set(regions),
        error: (error: unknown) => this.formError.set(describeHttpError(error, 'Không thể tải danh sách khu vực.')),
      });
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  protected save(request: TransmissionLineUpdateRequest): void {
    this.saving.set(true);
    this.formError.set('');
    this.api
      .update(this.id(), request)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.formOpen.set(false);
          this.toast.success('Đã cập nhật đường dây.');
          this.load();
        },
        // LINE_HAS_TOWERS (đổi vùng), RESOURCE_IN_ACTIVE_MISSION (tắt tuyến), DUPLICATE_LINE_CODE…
        error: (error: unknown) => this.formError.set(describeHttpError(error, 'Không thể cập nhật đường dây.')),
      });
  }

  protected askStatusChange(): void {
    this.statusError.set('');
    this.statusOpen.set(true);
  }

  protected closeStatusChange(): void {
    this.statusOpen.set(false);
  }

  protected confirmStatusChange(): void {
    const line = this.detail()?.line;
    if (!line || this.statusBusy()) return;
    if (!line.regionId || !line.lineCode || !line.name || line.voltageKv === null || line.isActive === null) {
      this.statusError.set('Thiếu thông tin đường dây. Hãy tải lại trang trước khi đổi trạng thái.');
      return;
    }

    const isActive = !line.isActive;
    this.statusBusy.set(true);
    this.statusError.set('');
    this.api
      .update(line.id, {
        regionId: line.regionId, lineCode: line.lineCode, name: line.name,
        voltageKv: line.voltageKv, description: line.description, isActive,
      })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.statusBusy.set(false)))
      .subscribe({
        next: () => {
          this.statusOpen.set(false);
          this.toast.success(isActive ? 'Đã kích hoạt lại đường dây.' : 'Đã ngừng hoạt động đường dây.');
          this.load();
          this.loadSpans();
        },
        error: (error: unknown) => this.statusError.set(describeHttpError(error, 'Không thể đổi trạng thái đường dây.')),
      });
  }

  protected statusLabel(isActive: boolean | null | undefined): string {
    if (isActive === null || isActive === undefined) return '—';
    return isActive ? 'Hoạt động' : 'Ngừng hoạt động';
  }

  protected statusClass(isActive: boolean | null | undefined): string {
    if (isActive === null || isActive === undefined) return '';
    return isActive ? 'text-emerald-600 font-medium' : 'text-slate-600 font-semibold';
  }

  /** BE trả `towers[]` theo `SequenceOrder ASC`; chỉ cột đang hoạt động tham gia reorder. */
  private activeTowers(towers: readonly TowerSummary[]): readonly TowerSummary[] {
    return towers.filter((tower) => tower.isActive !== false);
  }
}
