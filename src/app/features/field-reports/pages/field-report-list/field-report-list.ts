import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import { RegionsApi } from '../../../../core/services/regions-api';
import { RegionLookup } from '../../../../models/assets.models';
import {
  FieldReportAssetType,
  FieldReportItem,
  FieldReportPage,
} from '../../../../models/field-reports.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { defectCategoryLabel, defectStatusColorClass, statusLabel } from '../../../../shared/status/status';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DEFAULT_PAGE_SIZE, formatVietnamDateTime } from '../../../../shared/utils';
import { FieldReportsApi } from '../../data-access/field-reports-api';

const PAGE_SIZE = DEFAULT_PAGE_SIZE;
const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_PAGE: FieldReportPage = {
  items: [],
  pagination: { page: 1, pageSize: PAGE_SIZE, totalItems: 0, totalPages: 1 },
};

/** `/field-reports`: danh sách báo lỗi hiện trường (5 vai trò xem trong vùng, tạo chỉ Inspector/Technician/SystemAdmin). */
@Component({
  selector: 'app-field-report-list',
  imports: [RouterLink, Pagination, FeedbackToast],
  templateUrl: './field-report-list.html',
  styleUrl: './field-report-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldReportList implements OnDestroy {
  private readonly api = inject(FieldReportsApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly route = inject(ActivatedRoute, { optional: true });

  private activeLoad: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly pageSize = PAGE_SIZE;
  protected readonly skeletonRows = [1, 2, 3, 4, 5];

  protected readonly canCreate = computed(() =>
    canAccess(this.auth.user()?.role, ROUTE_ROLES.fieldReportCreate),
  );

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lookupError = signal('');
  protected readonly result = signal<FieldReportPage>(EMPTY_PAGE);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loadError = signal('');

  protected readonly search = signal('');
  protected readonly statusFilter = signal('');
  protected readonly severityFilter = signal('');
  protected readonly assetTypeFilter = signal<FieldReportAssetType | ''>('');
  protected readonly regionIdFilter = signal('');

  constructor() {
    const status = this.route?.snapshot?.queryParamMap?.get('status');
    if (status && ['Pending', 'InReview', 'Confirmed', 'Rejected'].includes(status)) this.statusFilter.set(status);
    this.loadLookups();
    this.load(1);
  }

  ngOnDestroy(): void {
    this.activeLoad?.unsubscribe();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  protected loadLookups(): void {
    this.lookupError.set('');
    this.regionsApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.regions.set(list),
        error: (err: unknown) =>
          this.lookupError.set(describeHttpError(err, 'Không thể tải danh sách khu vực.')),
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
        status: this.statusFilter() || undefined,
        severity: this.severityFilter() || undefined,
        targetAssetType: this.assetTypeFilter(),
        regionId: this.regionIdFilter() || undefined,
        search: this.search().trim() || undefined,
      })
      .subscribe({
        next: (page) => {
          this.result.set(page);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (err: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          this.loadError.set(
            describeHttpError(err, 'Không thể tải danh sách báo lỗi hiện trường.'),
          );
        },
      });
  }

  protected openCreate(): void {
    if (!this.canCreate()) return;
    void this.router.navigate(['/field-reports/new']);
  }

  protected categoryDisplayLabel(item: FieldReportItem): string {
    return defectCategoryLabel(item.categoryName, item.categoryCode);
  }

  protected onSearchEvent(event: Event): void {
    this.search.set((event.target as HTMLInputElement | null)?.value ?? '');
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  protected onStatusEvent(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement | null)?.value ?? '');
    this.load(1);
  }

  protected onSeverityEvent(event: Event): void {
    this.severityFilter.set((event.target as HTMLSelectElement | null)?.value ?? '');
    this.load(1);
  }

  protected onAssetTypeEvent(event: Event): void {
    const val = ((event.target as HTMLSelectElement | null)?.value ?? '') as FieldReportAssetType | '';
    this.assetTypeFilter.set(val);
    this.load(1);
  }

  protected onRegionEvent(event: Event): void {
    this.regionIdFilter.set((event.target as HTMLSelectElement | null)?.value ?? '');
    this.load(1);
  }

  protected hasActiveFilters(): boolean {
    return Boolean(
      this.search().trim() ||
        this.statusFilter() ||
        this.severityFilter() ||
        this.assetTypeFilter() ||
        this.regionIdFilter(),
    );
  }

  protected resetFilters(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.search.set('');
    this.statusFilter.set('');
    this.severityFilter.set('');
    this.assetTypeFilter.set('');
    this.regionIdFilter.set('');
    this.load(1);
  }

  protected assetTypeText(type: FieldReportAssetType | null): string {
    if (type === 'Tower') return 'Cột điện';
    if (type === 'Span') return 'Khoảng cột';
    return '—';
  }

  protected assetCodeText(item: FieldReportItem): string {
    if (item.targetAssetType === 'Span') return item.spanCode || '—';
    return item.towerCode || item.spanCode || '—';
  }

  protected severityText(severity: string | null): string {
    const key = (severity ?? '').trim().toLowerCase();
    if (key === 'emergency' || key === 'critical') return 'Khẩn cấp';
    if (key === 'normal') return 'Bình thường';
    return severity || '—';
  }

  protected severityClass(severity: string | null): string {
    const key = (severity ?? '').trim().toLowerCase();
    if (key === 'emergency' || key === 'critical') return 'fr-text-danger';
    if (key === 'normal') return 'fr-text-neutral';
    return 'fr-text-muted';
  }

  protected statusText(status: string): string {
    if (!status) return '—';
    return statusLabel(status);
  }

  protected statusClass(status: string): string {
    return defectStatusColorClass(status);
  }

  /** BE chỉ trả regionId cho báo lỗi; tên khu vực tra từ danh sách khu vực đã tải cho bộ lọc. */
  protected regionText(item: FieldReportItem): string {
    if (item.regionName) return item.regionName;
    return this.regions().find((region) => region.id === item.regionId)?.name ?? '—';
  }

  protected formatDateTime(value: string | null): string {
    if (!value) return '—';
    return formatVietnamDateTime(value, '—');
  }
}
