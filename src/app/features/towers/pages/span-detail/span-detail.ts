import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, Subject, switchMap, tap } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyValidationStatus, TowerHistoryFilters } from '../../../../models/assets.models';
import { SpanHistory } from '../../../../models/lines.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { EntityLink } from '../../../../shared/components/entity-link/entity-link';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DEFAULT_PAGE_SIZE, formatVietnamDateTime } from '../../../../shared/utils';
import { parseVietnameseDateToIso } from '../../../../shared/utils/date-utils';
import { AssetHistoryTab, AssetHistoryTabs } from '../../components/asset-history-tabs/asset-history-tabs';
import { RegionsApi } from '../../data-access/regions-api';
import { SpansHistoryApi } from '../../data-access/spans-history-api';
import {
  canManageInfrastructure,
  canOpenMaintenance,
  canReviewAnomalies,
} from '../../data-access/tower-labels';
import { apiErrorMessage, apiErrorStatus } from '../../data-access/towers-api';

interface SpanHistoryRequest {
  readonly id: string;
  readonly filters: TowerHistoryFilters;
}

const EMPTY_GUID_RE = /^0{8}-(0{4}-){3}0{12}$/i;

function normalizeRegionId(regionId: string | null | undefined): string {
  const clean = (regionId ?? '').trim();
  if (!clean || EMPTY_GUID_RE.test(clean)) {
    return '';
  }
  return clean;
}

/**
 * `/spans/:id`: chi tiết khoảng cột chỉ đọc, thống kê và lịch sử khiếm khuyết / bảo trì.
 */
@Component({
  selector: 'app-span-detail',
  imports: [DecimalPipe, RouterLink, DataState, EntityLink, FeedbackToast, AssetHistoryTabs],
  templateUrl: './span-detail.html',
  styleUrl: './span-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpanDetail {
  private readonly api = inject(SpansHistoryApi);
  private readonly regionsApi = inject(RegionsApi, { optional: true });
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly request$ = new Subject<SpanHistoryRequest>();
  private readonly regionLookup$ = new Subject<string>();

  readonly id = input.required<string>();
  readonly from = input<string>();

  protected readonly pageSize = DEFAULT_PAGE_SIZE;
  protected readonly formatDateTime = formatVietnamDateTime;

  protected readonly canOpenLine = computed(() => canManageInfrastructure(this.auth.user()?.role));
  protected readonly canReview = computed(() => canReviewAnomalies(this.auth.user()?.role));
  protected readonly canOpenTicket = computed(() => canOpenMaintenance(this.auth.user()?.role));

  protected readonly history = signal<SpanHistory | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly filterError = signal('');
  protected readonly notFound = signal(false);
  protected readonly forbidden = signal(false);

  protected readonly regionName = signal('');
  protected readonly regionError = signal(false);
  private lastRequestedRegionId = '';

  protected readonly activeTab = signal<AssetHistoryTab>('anomalies');
  protected readonly anomalyPage = signal(1);
  protected readonly maintenancePage = signal(1);
  protected readonly validationStatus = signal<AnomalyValidationStatus | ''>('');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly dateRangeInvalid = signal(false);

  protected readonly span = computed(() => this.history()?.span ?? null);
  protected readonly effectiveRegionId = computed(() => normalizeRegionId(this.span()?.regionId));
  protected readonly gisQueryParams = computed(() => ({ sel: `span:${this.id()}` }));

  protected readonly spanStatusLabel = computed(() => {
    const active = this.span()?.isActive;
    if (active === true) return 'Hoạt động';
    if (active === false) return 'Ngừng hoạt động';
    return '—';
  });

  protected readonly spanStatusClass = computed(() => {
    const active = this.span()?.isActive;
    if (active === true) return 'text-[#15803d] font-semibold';
    if (active === false) return 'text-[#475569] font-semibold';
    return 'text-[#59677a] font-medium';
  });

  constructor() {
    this.regionLookup$
      .pipe(
        switchMap((regionId) => {
          if (!this.regionsApi) {
            return of({ ok: false as const });
          }
          return this.regionsApi.get(regionId).pipe(
            map((region) => ({ ok: true as const, region })),
            catchError(() => of({ ok: false as const })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result.ok) {
          this.regionError.set(true);
          this.regionName.set('');
          return;
        }
        this.regionError.set(false);
        this.regionName.set(result.region.name || '');
      });

    this.request$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set('');
          this.filterError.set('');
          this.notFound.set(false);
          this.forbidden.set(false);
        }),
        switchMap(({ id, filters }) =>
          this.api.history(id, filters).pipe(
            map((history) => ({ history, status: 0, error: '' })),
            catchError((err: unknown) =>
              of({
                history: null,
                status: apiErrorStatus(err),
                error: apiErrorMessage(err, 'Không thể tải lịch sử khoảng cột.'),
              }),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ history, status, error }) => {
        this.loading.set(false);
        if (history) {
          this.history.set(history);
          this.lookupRegionIfNeeded(history.span.regionId);
          return;
        }

        const existing = this.history();
        if (status === 400 && existing) {
          this.filterError.set(error);
          return;
        }
        if (existing) {
          this.error.set(error);
          return;
        }

        this.history.set(null);
        if (status === 404) {
          this.notFound.set(true);
          return;
        }
        if (status === 403) {
          this.forbidden.set(true);
          this.error.set(error || 'Bạn không có quyền xem thông tin khoảng cột này.');
          return;
        }
        this.error.set(error);
      });

    effect(() => {
      const id = this.id();
      untracked(() => {
        this.history.set(null);
        this.lastRequestedRegionId = '';
        this.regionName.set('');
        this.regionError.set(false);
        this.anomalyPage.set(1);
        this.maintenancePage.set(1);
        this.load(id);
      });
    });
  }

  private lookupRegionIfNeeded(regionId: string | null): void {
    const cleanId = normalizeRegionId(regionId);
    if (!cleanId) {
      this.lastRequestedRegionId = '';
      this.regionName.set('');
      this.regionError.set(false);
      return;
    }
    if (cleanId === this.lastRequestedRegionId && (this.regionName() || this.regionError())) {
      return;
    }
    this.lastRequestedRegionId = cleanId;
    this.regionError.set(false);
    this.regionName.set('');
    this.regionLookup$.next(cleanId);
  }

  protected load(id = this.id()): void {
    const fromIso = parseVietnameseDateToIso(this.fromDate());
    const toIso = parseVietnameseDateToIso(this.toDate());
    const invalidRange = Boolean(fromIso && toIso && fromIso > toIso);
    this.dateRangeInvalid.set(invalidRange);
    if (invalidRange) {
      this.filterError.set('');
      return;
    }

    const page = this.activeTab() === 'anomalies' ? this.anomalyPage() : this.maintenancePage();
    this.request$.next({
      id,
      filters: {
        page,
        pageSize: this.pageSize,
        validationStatus: this.validationStatus() || undefined,
        from: fromIso || undefined,
        to: toIso || undefined,
      },
    });
  }

  protected onTabChange(tab: AssetHistoryTab): void {
    this.activeTab.set(tab);
    const current = this.history();
    const loadedPage =
      tab === 'anomalies' ? current?.anomaliesPagination.page : current?.maintenancePagination.page;
    const wantedPage = tab === 'anomalies' ? this.anomalyPage() : this.maintenancePage();
    if (loadedPage !== wantedPage) {
      this.load();
    }
  }

  protected onValidationStatusChange(status: AnomalyValidationStatus | ''): void {
    this.validationStatus.set(status);
    this.anomalyPage.set(1);
    this.maintenancePage.set(1);
    this.load();
  }

  protected onFromDateChange(value: string): void {
    this.fromDate.set(value);
    const iso = parseVietnameseDateToIso(value);
    if (!value || iso) {
      this.anomalyPage.set(1);
      this.maintenancePage.set(1);
      this.load();
    }
  }

  protected onToDateChange(value: string): void {
    this.toDate.set(value);
    const iso = parseVietnameseDateToIso(value);
    if (!value || iso) {
      this.anomalyPage.set(1);
      this.maintenancePage.set(1);
      this.load();
    }
  }

  protected onResetFilters(): void {
    this.validationStatus.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.dateRangeInvalid.set(false);
    this.filterError.set('');
    this.anomalyPage.set(1);
    this.maintenancePage.set(1);
    this.load();
  }

  protected onAnomalyPageChange(page: number): void {
    this.anomalyPage.set(page);
    this.load();
  }

  protected onMaintenancePageChange(page: number): void {
    this.maintenancePage.set(page);
    this.load();
  }
}
