import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLinePage, TransmissionLineSummary, TransmissionLineUpdateRequest } from '../../../../models/lines.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DEFAULT_PAGE_SIZE } from '../../../../shared/utils';
import { LineFormDialog } from '../../components/line-form-dialog/line-form-dialog';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';

const PAGE_SIZE = DEFAULT_PAGE_SIZE;
const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_PAGE: TransmissionLinePage = { items: [], pagination: { page: 1, pageSize: PAGE_SIZE, totalItems: 0, totalPages: 1 } };

/** `/lines`: danh sách tuyến 110kV (SystemAdmin/Manager), tạo/sửa theo `/api/v1/lines*`. */
@Component({
  selector: 'app-line-list',
  imports: [DecimalPipe, RouterLink, Pagination, FeedbackToast, LineFormDialog],
  templateUrl: './line-list.html',
  styleUrl: './line-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineList implements OnDestroy {
  private readonly api = inject(LinesApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private activeLoad: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly skeletonRows = [1, 2, 3, 4, 5];
  protected readonly pageSize = PAGE_SIZE;
  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly regionsError = signal('');
  protected readonly result = signal<TransmissionLinePage>(EMPTY_PAGE);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loadError = signal('');

  protected readonly search = signal('');
  protected readonly regionId = signal('');
  protected readonly includeInactive = signal(false);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<TransmissionLineSummary | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  constructor() {
    this.loadRegions();
    this.load(1);
  }

  ngOnDestroy(): void {
    this.activeLoad?.unsubscribe();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  protected loadRegions(): void {
    this.regionsError.set('');
    this.regionsApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (regions) => this.regions.set(regions),
        error: (error: unknown) => this.regionsError.set(describeHttpError(error, 'Không thể tải danh sách khu vực.')),
      });
  }

  protected load(targetPage = this.result().pagination.page): void {
    this.activeLoad?.unsubscribe();
    this.fetching.set(true);
    this.loadError.set('');
    this.activeLoad = this.api
      .list({
        page: targetPage,
        pageSize: PAGE_SIZE,
        regionId: this.regionId() || undefined,
        search: this.search().trim() || undefined,
        // Ô "Chỉ hiện đã ngừng hoạt động": BE lọc isActive=false (kèm includeInactive để không bị loại sẵn).
        includeInactive: this.includeInactive(),
        isActive: this.includeInactive() ? false : undefined,
      })
      .subscribe({
        next: (page) => {
          this.result.set(page);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (error: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          this.loadError.set(describeHttpError(error, 'Không thể tải danh sách đường dây.'));
        },
      });
  }

  protected statusLabel(line: TransmissionLineSummary): string {
    if (line.isActive === null) return '—';
    return line.isActive ? 'Hoạt động' : 'Ngừng hoạt động';
  }

  protected statusClass(line: TransmissionLineSummary): string {
    if (line.isActive === null) return '';
    return line.isActive ? 'text-emerald-600 font-medium' : 'text-slate-600 font-semibold';
  }

  protected onSearchEvent(event: Event): void {
    this.search.set((event.target as HTMLInputElement | null)?.value ?? '');
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  protected onRegionEvent(event: Event): void {
    this.regionId.set((event.target as HTMLSelectElement | null)?.value ?? '');
    this.load(1);
  }

  protected onStatusEvent(event: Event): void {
    this.includeInactive.set((event.target as HTMLInputElement | null)?.checked ?? false);
    this.load(1);
  }

  protected resetFilters(): void {
    this.search.set('');
    this.regionId.set('');
    this.includeInactive.set(false);
    this.load(1);
  }

  protected hasActiveFilters(): boolean {
    return Boolean(this.search().trim() || this.regionId() || this.includeInactive());
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.formError.set('');
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
  }

  protected save(request: TransmissionLineUpdateRequest): void {
    const current = this.editing();
    this.saving.set(true);
    this.formError.set('');
    // Danh sách chỉ tạo mới; sửa và đổi trạng thái nằm ở trang chi tiết (Quiet Chrome: bảng chỉ có "Chi tiết").
    const request$ = current ? this.api.update(current.id, request) : this.api.create(request);
    request$.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.closeForm();
        this.toast.success(current ? 'Đã cập nhật đường dây.' : 'Đã thêm đường dây.');
        this.load();
      },
      error: (error: unknown) =>
        this.formError.set(describeHttpError(error, current ? 'Không thể cập nhật đường dây.' : 'Không thể tạo đường dây.')),
    });
  }
}
