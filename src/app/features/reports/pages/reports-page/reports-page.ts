import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { DateInput } from '../../../../shared/components/date-input/date-input';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { statusColorClass } from '../../../../shared/status/status';
import { parseDateInputToIso } from '../../../../shared/utils';
import {
  RegionOption,
  ReportCreateRequest,
  ReportFileFormat,
  ReportItem,
  ReportStatistics,
} from '../../../../models/reports.models';
import { ReportsApi } from '../../data-access/reports-api';

const FORMAT_LABELS: Record<ReportFileFormat, string> = { pdf: 'PDF', excel: 'Excel' };
const FORMAT_EXTENSIONS: Record<ReportFileFormat, string> = { pdf: 'pdf', excel: 'xlsx' };

@Component({
  selector: 'app-reports-page',
  imports: [FeedbackToast, ReactiveFormsModule, RouterLink, DatePipe, Pagination, DateInput],
  templateUrl: './reports-page.html',
  styleUrl: './reports-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsPage implements OnInit {
  private readonly reportsApi = inject(ReportsApi);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  // State signals
  private activeLoadSub: Subscription | null = null;
  private readonly pageCache = new Map<string, { items: readonly ReportItem[]; totalItems: number; totalPages: number; page: number; cachedAt: number }>();

  protected readonly skeletonRows = Array.from({ length: 10 }, (_, i) => i + 1);
  protected readonly reports = signal<readonly ReportItem[]>([]);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly isLoading = computed(() => this.initialLoading() || this.fetching());
  protected readonly isDownloading = signal<string | null>(null);
  protected readonly activeDownloadMenuId = signal<string | null>(null);
  protected readonly selectedReportId = signal<string | null>(null);
  protected readonly loadError = signal('');

  protected selectReport(item: ReportItem): void {
    this.selectedReportId.update((curr) => (curr === item.id ? null : item.id));
  }

  protected downloadSelected(format: ReportFileFormat): void {
    const id = this.selectedReportId();
    if (!id) return;
    const report = this.reports().find((r) => r.id === id);
    if (report) {
      this.downloadReport(report, format);
    }
  }
  protected readonly isSubmitting = signal(false);
  protected readonly isDeleting = signal(false);
  protected readonly isDeleteConfirmOpen = signal(false);
  protected readonly selectedReportTitle = computed(
    () => this.reports().find((r) => r.id === this.selectedReportId())?.title ?? '',
  );
  protected readonly toastMessage = signal<string | null>(null);
  protected readonly toastType = signal<'success' | 'error' | 'info'>('success');

  // Filter signals
  protected readonly searchQuery = signal('');
  protected readonly selectedStatus = signal('all');
  protected readonly selectedRegionId = signal('');
  protected readonly currentPage = signal(1);
  protected readonly pageSize = signal(10);
  protected readonly totalItems = signal(0);
  protected readonly totalPages = signal(1);

  protected readonly stats = signal<ReportStatistics>({
    total: 0,
    byType: { defect: 0, periodic: 0, thermal: 0, corridor: 0 },
    byStatus: { approved: 0, pending: 0, draft: 0 },
  });

  protected readonly regions = signal<readonly RegionOption[]>([]);

  // Create modal
  protected readonly isCreateModalOpen = signal(false);

  protected readonly createForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(255)]],
    regionId: [''],
    dateFrom: [''],
    dateTo: [''],
    description: [''],
  });

  private searchDebounceTimer?: ReturnType<typeof setTimeout>;

  protected readonly hasActiveFilters = computed(() =>
    Boolean(
      this.searchQuery().trim() ||
        this.selectedRegionId() ||
        this.selectedStatus() !== 'all',
    ),
  );

  ngOnInit(): void {
    this.loadReports(1);
    this.reportsApi
      .getRegions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (regions) => this.regions.set(regions),
        error: () => this.showToast('Không thể tải danh sách khu vực.', 'error'),
      });
  }

  private getCacheKey(targetPage: number): string {
    return [
      this.searchQuery().trim().toLowerCase(),
      this.selectedStatus(),
      this.selectedRegionId(),
      targetPage,
      this.pageSize(),
    ].join('|');
  }

  protected loadReports(targetPage = this.currentPage(), options: { forceRefresh?: boolean } = {}): void {
    const cacheKey = this.getCacheKey(targetPage);
    if (!options.forceRefresh) {
      const cached = this.pageCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < 60_000) {
        this.activeLoadSub?.unsubscribe();
        this.fetching.set(false);
        this.loadError.set('');
        this.reports.set(cached.items);
        this.totalItems.set(cached.totalItems);
        this.totalPages.set(cached.totalPages);
        this.currentPage.set(cached.page);
        return;
      }
    }

    this.activeLoadSub?.unsubscribe();
    this.fetching.set(true);
    this.loadError.set('');
    this.activeLoadSub = this.reportsApi
      .listReports({
        search: this.searchQuery().trim(),
        status: this.selectedStatus(),
        regionId: this.selectedRegionId() || undefined,
        page: targetPage,
        pageSize: this.pageSize(),
        sortBy: 'createdAt',
        sortOrder: 'desc',
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.pageCache.set(cacheKey, {
            items: result.items,
            totalItems: result.pagination.totalItems,
            totalPages: result.pagination.totalPages,
            page: result.pagination.page,
            cachedAt: Date.now(),
          });
          this.reports.set(result.items);
          this.totalItems.set(result.pagination.totalItems);
          this.totalPages.set(result.pagination.totalPages);
          this.currentPage.set(result.pagination.page);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (err: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          if (err instanceof HttpErrorResponse && err.status === 403) {
            this.pageCache.clear();
            this.reports.set([]);
            this.selectedReportId.set(null);
            this.totalItems.set(0);
            this.totalPages.set(1);
            const message = 'Bạn không có quyền xem danh sách báo cáo.';
            this.loadError.set(message);
            this.showToast(message, 'error');
            return;
          }
          this.loadError.set('Không thể tải danh sách báo cáo. Vui lòng thử lại.');
          this.showToast('Không thể tải danh sách báo cáo. Vui lòng thử lại.', 'error');
        },
      });
  }

  protected loadStatistics(): void {
    this.reportsApi
      .getStatistics()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (data) => this.stats.set(data) });
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.onSearchInput(target?.value ?? '');
  }

  protected onRegionEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.onRegionChange(target?.value ?? '');
  }

  protected onStatusEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.onStatusChange(target?.value ?? 'all');
  }

  protected resetFilters(): void {
    clearTimeout(this.searchDebounceTimer);
    this.searchQuery.set('');
    this.selectedRegionId.set('');
    this.selectedStatus.set('all');
    this.loadReports(1);
  }

  protected reportStatusColorClass(status: string): string {
    const s = (status || '').toLowerCase();
    if (s === 'approved') return 'text-emerald-600 font-medium';
    if (s === 'pending') return 'text-amber-700 font-medium';
    if (s === 'draft') return 'text-slate-600 font-medium';
    return statusColorClass(status);
  }

  protected onSearchInput(val: string): void {
    this.searchQuery.set(val);
    clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = setTimeout(() => {
      this.loadReports(1);
    }, 300);
  }

  protected onStatusChange(status: string): void {
    this.selectedStatus.set(status);
    this.loadReports(1);
  }

  protected onRegionChange(regionId: string): void {
    this.selectedRegionId.set(regionId);
    this.loadReports(1);
  }

  protected goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) return;
    this.loadReports(page);
  }

  protected refreshReports(): void {
    this.pageCache.clear();
    this.loadReports(this.currentPage(), { forceRefresh: true });
  }

  protected toggleDownloadMenu(id: string, event?: Event): void {
    if (event) event.stopPropagation();
    this.activeDownloadMenuId.update((current) => (current === id ? null : id));
  }

  protected downloadReport(report: ReportItem, format: ReportFileFormat): void {
    const downloadKey = `${report.id}-${format}`;
    if (this.isDownloading()) return;

    this.isDownloading.set(downloadKey);
    this.reportsApi
      .downloadReportFile(report.id, format)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isDownloading.set(null)),
      )
      .subscribe({
        next: ({ blob, fileName }) => {
          const name = fileName || `${report.code || report.id}.${FORMAT_EXTENSIONS[format]}`;
          const blobUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = name;
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          URL.revokeObjectURL(blobUrl);
          this.showToast(`Đã tải tệp ${FORMAT_LABELS[format]} thành công.`, 'success');
        },
        error: (err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 403) {
            this.showToast('Bạn không có quyền tải báo cáo này.', 'error');
            return;
          }
          this.showToast(`Không thể tải tệp ${FORMAT_LABELS[format]}. Vui lòng thử lại.`, 'error');
        },
      });
  }

  protected openCreateModal(): void {
    this.createForm.reset({
      regionId: this.selectedRegionId(),
      title: '',
      dateFrom: '',
      dateTo: '',
      description: '',
    });
    this.isCreateModalOpen.set(true);
  }

  protected closeCreateModal(): void {
    if (!this.isSubmitting()) this.isCreateModalOpen.set(false);
  }

  protected createReport(): void {
    const rawTitle = this.createForm.controls.title.value.trim();
    if (this.createForm.invalid || !rawTitle) {
      if (!rawTitle) {
        this.createForm.controls.title.setValue('');
      }
      this.createForm.markAllAsTouched();
      this.showToast('Vui lòng nhập tiêu đề báo cáo.', 'error');
      return;
    }
    const value = this.createForm.getRawValue();
    const fromIso = parseDateInputToIso(value.dateFrom, 'start');
    const toIso = parseDateInputToIso(value.dateTo, 'end');
    if ((value.dateFrom.trim() && !fromIso) || (value.dateTo.trim() && !toIso)) {
      this.showToast('Định dạng ngày không hợp lệ. Vui lòng chọn lại ngày.', 'error');
      return;
    }
    if (fromIso && toIso && fromIso > toIso) {
      this.showToast('Ngày bắt đầu phải trước ngày kết thúc.', 'error');
      return;
    }

    const request: ReportCreateRequest = {
      title: value.title.trim(),
      // BE chỉ nhận type chữ thường 'defect' (api_spec mục 11.4), không nhận 'DefectReport'.
      type: 'defect',
      regionId: value.regionId || undefined,
      dateFrom: fromIso ?? undefined,
      dateTo: toIso ?? undefined,
      description: value.description.trim() || undefined,
    };

    this.isSubmitting.set(true);
    this.reportsApi
      .createReport(request)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: () => {
          this.isCreateModalOpen.set(false);
          this.showToast('Đã tạo báo cáo thành công.', 'success');
          this.pageCache.clear();
          this.loadReports(1, { forceRefresh: true });
        },
        error: (err: unknown) => {
          this.showToast(this.describeBackendError(err, 'Có lỗi xảy ra khi tạo báo cáo. Vui lòng thử lại.'), 'error');
        },
      });
  }

  protected openDeleteConfirm(): void {
    if (this.selectedReportId()) this.isDeleteConfirmOpen.set(true);
  }

  // Không đóng khi bấm backdrop: chỉ nút Hủy / Esc mới đóng, tránh mất ngữ cảnh khi đang xóa.
  protected closeDeleteConfirm(): void {
    if (!this.isDeleting()) this.isDeleteConfirmOpen.set(false);
  }

  protected confirmDelete(): void {
    const id = this.selectedReportId();
    if (!id) return;

    this.isDeleting.set(true);
    this.reportsApi
      .deleteReport(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isDeleting.set(false)),
      )
      .subscribe({
        next: () => {
          this.isDeleteConfirmOpen.set(false);
          this.selectedReportId.set(null);
          this.showToast('Đã xóa báo cáo.', 'success');
          this.pageCache.clear();
          this.loadReports(this.currentPage(), { forceRefresh: true });
        },
        error: (err: unknown) => {
          this.isDeleteConfirmOpen.set(false);
          this.showToast(this.describeBackendError(err, 'Không thể xóa báo cáo. Vui lòng thử lại.'), 'error');
        },
      });
  }

  /**
   * Đọc lỗi thật từ BE: ASP.NET ValidationProblemDetails (`errors` dạng object hoặc mảng), `message`, `detail`.
   * Chỉ dùng `fallback` khi BE không trả nội dung nào đọc được.
   */
  private describeBackendError(err: unknown, fallback: string): string {
    if (!(err instanceof HttpErrorResponse) || !err.error || typeof err.error !== 'object') return fallback;
    const body = err.error as Record<string, unknown>;
    const parts: string[] = [];

    const errors = body['errors'];
    if (Array.isArray(errors)) {
      for (const entry of errors) {
        if (typeof entry === 'string') parts.push(entry);
      }
    } else if (errors && typeof errors === 'object') {
      for (const [field, messages] of Object.entries(errors as Record<string, unknown>)) {
        const list = Array.isArray(messages) ? messages.filter((m): m is string => typeof m === 'string') : [];
        if (list.length) parts.push(`${field}: ${list.join(', ')}`);
      }
    }

    if (typeof body['message'] === 'string' && body['message']) parts.push(body['message']);
    if (typeof body['detail'] === 'string' && body['detail']) parts.push(body['detail']);

    return parts.length ? parts.join(' | ') : fallback;
  }

  protected statusTone(status: string): string {
    switch (status) {
      case 'approved':
        return 'success';
      case 'pending':
        return 'warning';
      case 'draft':
        return 'neutral';
      default:
        return 'neutral';
    }
  }

  protected showToast(msg: string, type: 'success' | 'error' | 'info' = 'success'): void {
    if (type === 'error') {
      this.toast.error(msg);
    } else if (type === 'info') {
      this.toast.info(msg);
    } else {
      this.toast.success(msg);
    }
  }
}
