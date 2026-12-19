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
import { FormBuilder } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, map, of, Subject, switchMap, tap } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import {
  AnomalyValidationStatus,
  PaginationMeta,
  RegionLookup,
  TowerAnomaly,
  TowerHistory,
  TowerHistoryFilters,
  TowerUpsertRequest,
} from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { EntityLink } from '../../../../shared/components/entity-link/entity-link';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DEFAULT_PAGE_SIZE, formatVietnamDateTime } from '../../../../shared/utils';
import { parseVietnameseDateToIso } from '../../../../shared/utils/date-utils';
import { AnomalyHistoryService } from '../../../analyst-review/data-access/anomaly-history.service';
import {
  AssetHistoryTab,
  AssetHistoryTabs,
} from '../../components/asset-history-tabs/asset-history-tabs';
import { TowerFormDialog } from '../../components/tower-form-dialog/tower-form-dialog';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import {
  canManageInfrastructure,
  canOpenMaintenance,
  canReviewAnomalies,
} from '../../data-access/tower-labels';
import {
  apiErrorMessage,
  apiErrorStatus,
  TowerAnomalyWithSeverity,
  towerApiErrorMessage,
  TowersApi,
} from '../../data-access/towers-api';

export type TowerHistoryTab = AssetHistoryTab;

interface HistoryRequest {
  readonly id: string;
  readonly filters: TowerHistoryFilters;
}

@Component({
  selector: 'app-tower-detail',
  imports: [
    FeedbackToast,
    DecimalPipe,
    RouterLink,
    DataState,
    EntityLink,
    AssetHistoryTabs,
    TowerFormDialog,
    ConfirmDialog,
  ],
  templateUrl: './tower-detail.html',
  styleUrl: './tower-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TowerDetail {
  private readonly api = inject(TowersApi);
  private readonly regionsApi = inject(RegionsApi, { optional: true });
  private readonly linesApi = inject(LinesApi);
  private readonly auth = inject(Auth);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly anomalyHistory = inject(AnomalyHistoryService);
  private readonly request$ = new Subject<HistoryRequest>();

  /** Route parameter (bound through withComponentInputBinding). */
  readonly id = input.required<string>();

  /** Optional query parameter (bound through withComponentInputBinding) indicating originating page (e.g. 'gis'). */
  readonly from = input<string>();

  protected readonly formatDateTime = formatVietnamDateTime;
  protected readonly canManage = computed(() => canManageInfrastructure(this.auth.user()?.role));
  protected readonly canReview = computed(() => canReviewAnomalies(this.auth.user()?.role));
  protected readonly canOpenTicket = computed(() => canOpenMaintenance(this.auth.user()?.role));

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lines = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly linesError = signal('');
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  protected readonly statusConfirmOpen = signal(false);
  protected readonly statusBusy = signal(false);
  protected readonly statusError = signal('');
  protected readonly isTowerActive = computed(() => this.tower()?.isActive !== false);

  protected readonly towerStatusLabel = computed(() =>
    this.isTowerActive() ? 'Hoạt động' : 'Ngừng hoạt động',
  );

  protected readonly towerStatusClass = computed(() =>
    this.isTowerActive() ? 'text-[#15803d] font-semibold' : 'text-[#475569] font-semibold',
  );

  protected readonly history = signal<TowerHistory | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notFound = signal(false);
  protected readonly activeTab = signal<TowerHistoryTab>('anomalies');
  protected readonly anomalyPage = signal(1);
  protected readonly maintenancePage = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);

  protected readonly filters = this.fb.nonNullable.group({
    validationStatus: '' as AnomalyValidationStatus | '',
    from: '',
    to: '',
  });
  private lastValidationStatus: AnomalyValidationStatus | '' = '';

  protected readonly validationStatus = signal<AnomalyValidationStatus | ''>('');
  protected readonly fromDateInput = signal('');
  protected readonly toDateInput = signal('');
  protected readonly dateRangeInvalid = signal(false);

  protected readonly tower = computed(() => this.history()?.tower ?? null);
  protected readonly maintenance = computed(() => this.history()?.maintenanceHistory ?? []);

  protected readonly anomalies = computed<readonly TowerAnomaly[]>(() => {
    const serverAnomalies = this.history()?.anomalies ?? [];
    const tower = this.tower();
    const towerId = this.id();
    const towerCode = tower?.towerCode;

    const norm = (s?: string | null) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const targetNormCode = norm(towerCode);
    const targetNormId = norm(towerId);

    const reviewedItems = this.anomalyHistory.getReviewedItems();
    const matchingReviewed = reviewedItems.filter((item) => {
      if (item.towerId && (item.towerId === towerId || norm(item.towerId) === targetNormId)) return true;
      if (item.towerCode && targetNormCode && norm(item.towerCode) === targetNormCode) return true;
      return false;
    });

    const merged = new Map<string, TowerAnomaly>();
    for (const anom of serverAnomalies) {
      merged.set(anom.id, anom);
    }

    for (const it of matchingReviewed) {
      if (!merged.has(it.id)) {
        const reviewedAnomaly: TowerAnomalyWithSeverity = {
          id: it.id,
          mediaId: '',
          missionId: it.missionCode ?? '',
          categoryCode: it.categoryCode ?? undefined,
          categoryName: it.categoryName,
          validationStatus: it.validationStatus,
          aiSource: it.aiSource,
          imageUrl: it.mediaUrl,
          detectedAt: it.createdAt,
          validatedAt:
            it.validationStatus !== 'Pending' && it.validationStatus !== 'InReview'
              ? it.createdAt
              : undefined,
          ...(it.severity !== null && it.severity !== undefined ? { severity: it.severity } : {}),
          ...(it.isEmergency ? { isEmergency: true } : {}),
        };
        merged.set(it.id, reviewedAnomaly);
      }
    }

    const statusVal = this.validationStatus();
    const dateFrom = this.filters.controls.from.value;
    const dateTo = this.filters.controls.to.value;

    let result = Array.from(merged.values());
    if (statusVal) {
      result = result.filter((a) => a.validationStatus.toLowerCase() === statusVal.toLowerCase());
    }
    if (dateFrom) {
      result = result.filter((a) => a.detectedAt >= dateFrom);
    }
    if (dateTo) {
      const toEnd = dateTo + 'T23:59:59.999Z';
      result = result.filter((a) => a.detectedAt <= toEnd);
    }

    return result.sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime());
  });

  protected readonly anomaliesPagination = computed<PaginationMeta>(() => {
    const base = this.history()?.anomaliesPagination;
    const total = Math.max(base?.totalItems ?? 0, this.anomalies().length);
    const size = base?.pageSize ?? this.pageSize();
    return {
      page: base?.page ?? this.anomalyPage(),
      pageSize: size,
      totalItems: total,
      totalPages: Math.max(base?.totalPages ?? 1, Math.ceil(total / Math.max(1, size))),
    };
  });

  constructor() {
    this.request$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set('');
          this.notFound.set(false);
        }),
        switchMap(({ id, filters }) =>
          this.api.history(id, filters).pipe(
            map((history) => ({ history, status: 0, error: '' })),
            catchError((error: unknown) =>
              of({
                history: null,
                status: apiErrorStatus(error),
                error: apiErrorMessage(error, 'Không thể tải lịch sử vị trí cột.'),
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
          return;
        }
        this.history.set(null);
        // V3 (BE-REQ-201 Q3): đọc cột ngoài vùng trả 404 như không tồn tại, không còn nhánh 403 "ngoài khu vực".
        const notFound = status === 404;
        this.notFound.set(notFound);
        this.error.set(notFound ? '' : error);
      });

    this.filters.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        const nextStatus = val.validationStatus ?? '';
        this.validationStatus.set(nextStatus);
        if (nextStatus === this.lastValidationStatus) return;
        this.lastValidationStatus = nextStatus;
        this.applyFilters();
      });

    effect(() => {
      const id = this.id();
      untracked(() => {
        this.anomalyPage.set(1);
        this.maintenancePage.set(1);
        this.load(id);
      });
    });
  }

  protected onValidationStatusChange(status: AnomalyValidationStatus | ''): void {
    this.validationStatus.set(status);
    this.lastValidationStatus = status;
    this.filters.controls.validationStatus.setValue(status, { emitEvent: false });
    this.applyFilters();
  }

  protected onFromDateChange(value: string): void {
    this.fromDateInput.set(value);
    const iso = parseVietnameseDateToIso(value);
    if (!value || iso) {
      this.filters.controls.from.setValue(iso, { emitEvent: false });
      this.applyFilters();
    }
  }

  protected onToDateChange(value: string): void {
    this.toDateInput.set(value);
    const iso = parseVietnameseDateToIso(value);
    if (!value || iso) {
      this.filters.controls.to.setValue(iso, { emitEvent: false });
      this.applyFilters();
    }
  }

  protected load(id = this.id()): void {
    const value = this.filters.getRawValue();
    const invalidRange = Boolean(value.from && value.to && value.from > value.to);
    this.dateRangeInvalid.set(invalidRange);
    if (invalidRange) return;
    const page = this.activeTab() === 'anomalies' ? this.anomalyPage() : this.maintenancePage();
    this.request$.next({
      id,
      filters: {
        page,
        pageSize: this.pageSize(),
        validationStatus: value.validationStatus || undefined,
        from: value.from || undefined,
        to: value.to || undefined,
      },
    });
  }

  protected applyFilters(): void {
    this.anomalyPage.set(1);
    this.maintenancePage.set(1);
    this.load();
  }

  protected resetFilters(): void {
    this.validationStatus.set('');
    this.fromDateInput.set('');
    this.toDateInput.set('');
    this.lastValidationStatus = '';
    this.dateRangeInvalid.set(false);
    this.filters.reset({ validationStatus: '', from: '', to: '' }, { emitEvent: false });
    this.applyFilters();
  }

  protected selectTab(tab: TowerHistoryTab): void {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    const loadedPage =
      tab === 'anomalies'
        ? this.history()?.anomaliesPagination.page
        : this.history()?.maintenancePagination.page;
    const wantedPage = tab === 'anomalies' ? this.anomalyPage() : this.maintenancePage();
    if (loadedPage !== wantedPage) this.load();
  }

  protected goToAnomalyPage(page: number): void {
    this.anomalyPage.set(page);
    this.load();
  }

  protected goToMaintenancePage(page: number): void {
    this.maintenancePage.set(page);
    this.load();
  }

  protected openEdit(): void {
    const current = this.tower();
    if (!current || !this.canManage()) return;
    if (!this.regions().length) {
      if (current.regionId) {
        this.regions.set([{ id: current.regionId, name: current.regionName || current.regionId }]);
      }
      this.regionsApi?.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (list) => {
          if (list.length) this.regions.set(list);
        },
        error: () => undefined,
      });
    }
    this.loadLines();
    this.formError.set('');
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  /** Danh sách tuyến cho ô chọn tuyến bắt buộc; lỗi hiện trong form, không coi là "không có tuyến". */
  private loadLines(): void {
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

  protected save(request: TowerUpsertRequest): void {
    const current = this.tower();
    if (!current || !this.canManage()) return;
    this.saving.set(true);
    this.formError.set('');
    this.api
      .update(current.id, request)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => {
          this.formOpen.set(false);
          this.toast.success('Đã cập nhật vị trí cột thành công.');
          this.load();
        },
        error: (error: unknown) =>
          this.formError.set(towerApiErrorMessage(error, 'Không thể cập nhật vị trí cột.')),
      });
  }

  protected askToggleStatus(): void {
    if (!this.tower() || !this.canManage()) return;
    this.statusError.set('');
    this.statusConfirmOpen.set(true);
  }

  protected confirmToggleStatus(): void {
    const current = this.tower();
    if (!current || !this.canManage()) return;
    const nextActive = current.isActive === false;
    this.statusBusy.set(true);
    this.statusError.set('');
    this.api
      .setStatus(current.id, nextActive)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.statusBusy.set(false)),
      )
      .subscribe({
        next: () => {
          this.statusConfirmOpen.set(false);
          this.toast.success(
            nextActive
              ? 'Đã kích hoạt lại vị trí cột thành công.'
              : 'Đã ngừng hoạt động vị trí cột thành công.',
          );
          this.load();
        },
        error: (error: unknown) =>
          this.statusError.set(
            towerApiErrorMessage(
              error,
              nextActive
                ? 'Không thể kích hoạt lại vị trí cột.'
                : 'Không thể ngừng hoạt động vị trí cột.',
            ),
          ),
      });
  }
}
