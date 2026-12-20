import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnDestroy,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { RegionLookup } from '../../../../models/assets.models';
import { SpanPage, SpanSummary, TransmissionLineSummary } from '../../../../models/lines.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DEFAULT_PAGE_SIZE } from '../../../../shared/utils';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { canManageInfrastructure } from '../../data-access/tower-labels';
import { apiErrorMessage, apiErrorStatus } from '../../data-access/towers-api';

const EMPTY_PAGE: SpanPage = {
  items: [],
  pagination: { page: 1, pageSize: DEFAULT_PAGE_SIZE, totalItems: 0, totalPages: 1 },
};
const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-span-list',
  imports: [FeedbackToast, DecimalPipe, RouterLink, Pagination],
  templateUrl: './span-list.html',
  styleUrl: './span-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpanList implements OnDestroy {
  private readonly linesApi = inject(LinesApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  private activeLoadSub: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly canManage = computed(() => canManageInfrastructure(this.auth.user()?.role));
  protected readonly skeletonRows = Array.from({ length: 10 }, (_, index) => index);

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lines = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly linesError = signal('');
  protected readonly result = signal<SpanPage>(EMPTY_PAGE);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loadError = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = DEFAULT_PAGE_SIZE;

  protected readonly search = signal('');
  protected readonly regionId = signal('');
  protected readonly lineId = signal('');
  protected readonly includeInactive = signal(false);

  protected readonly hasActiveFilters = computed(() =>
    Boolean(this.search().trim() || this.regionId() || this.lineId() || this.includeInactive()),
  );

  constructor() {
    this.regionsApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (regions) => this.regions.set(regions),
        error: () => this.regions.set([]),
      });

    const initialRegionId = this.route.snapshot.queryParamMap.get('regionId');
    if (initialRegionId) this.regionId.set(initialRegionId);
    const initialLineId = this.route.snapshot.queryParamMap.get('transmissionLineId');
    if (initialLineId) this.lineId.set(initialLineId);

    this.loadLines();
    this.load(1);
  }

  ngOnDestroy(): void {
    this.activeLoadSub?.unsubscribe();
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  protected loadLines(): void {
    this.linesError.set('');
    this.linesApi
      .listAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lines) => this.lines.set(lines),
        error: (error: unknown) =>
          this.linesError.set(describeHttpError(error, 'Không thể tải danh sách đường dây.')),
      });
  }

  protected load(targetPage = this.page()): void {
    this.activeLoadSub?.unsubscribe();
    this.fetching.set(true);
    this.loadError.set('');

    const filters = {
      page: targetPage,
      pageSize: this.pageSize,
      regionId: this.regionId() || undefined,
      transmissionLineId: this.lineId() || undefined,
      search: this.search().trim() || undefined,
    };
    // Ô "Chỉ hiện đã ngừng hoạt động": chỉ khoảng cột đã ngừng, không trộn với đang hoạt động.
    this.activeLoadSub = (this.includeInactive() ? this.linesApi.listInactiveSpans(filters) : this.linesApi.listSpans(filters))
      .subscribe({
        next: (data) => {
          this.page.set(data.pagination.page);
          this.result.set(data);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (error: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          this.loadError.set(
            apiErrorStatus(error) === 403
              ? 'Bạn không có quyền xem danh sách khoảng cột.'
              : apiErrorMessage(error, 'Không thể tải danh sách khoảng cột.'),
          );
        },
      });
  }

  protected spanStatusLabel(span: SpanSummary): string {
    if (span.isActive === true) return 'Hoạt động';
    if (span.isActive === false) return 'Ngừng hoạt động';
    return '—';
  }

  protected spanStatusClass(span: SpanSummary): string {
    if (span.isActive === true) return 'text-[#15803d] font-semibold';
    if (span.isActive === false) return 'text-[#475569] font-semibold';
    return 'text-[#59677a] font-medium';
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.search.set(target?.value ?? '');
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      this.load(1);
    }, SEARCH_DEBOUNCE_MS);
  }

  protected onRegionEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.regionId.set(target?.value ?? '');
    this.load(1);
  }

  protected onLineEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.lineId.set(target?.value ?? '');
    this.load(1);
  }

  protected onStatusEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.includeInactive.set(Boolean(target?.checked));
    this.load(1);
  }

  protected resetFilters(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.search.set('');
    this.regionId.set('');
    this.lineId.set('');
    this.includeInactive.set(false);
    this.load(1);
  }

  protected goToPage(targetPage: number): void {
    this.load(targetPage);
  }
}
