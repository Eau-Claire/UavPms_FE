import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { REPORT_TYPE_LABELS, RegionOption, ReportItem } from '../../../../models/reports.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { DEFAULT_PAGE_SIZE } from '../../../../shared/utils';
import { AsiaDatePipe } from '../../../../shared/pipes/asia-date.pipe';
import { pdfStatusLabel } from '../../data-access/report-pdf-state';
import { ReportsApi } from '../../data-access/reports-api';

const REPORT_PAGE_SIZE = DEFAULT_PAGE_SIZE;

@Component({
  selector: 'app-reports-page',
  imports: [RouterLink, AsiaDatePipe, Pagination],
  templateUrl: './reports-page.html',
  styleUrl: './reports-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsPage implements OnInit {
  private readonly api = inject(ReportsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private activeLoad?: Subscription;

  protected readonly pageSize = REPORT_PAGE_SIZE;
  protected readonly types = Object.entries(REPORT_TYPE_LABELS);
  protected readonly pdfStatusLabel = pdfStatusLabel;
  protected readonly search = signal('');
  protected readonly regionId = signal('');
  protected readonly type = signal('');
  protected readonly sourceId = signal('');
  protected readonly hasFilters = computed(() => Boolean(
    this.search() || this.regionId() || this.type() || this.sourceId(),
  ));

  protected readonly rows = signal<readonly ReportItem[]>([]);
  protected readonly regions = signal<readonly RegionOption[]>([]);
  protected readonly page = signal(1);
  protected readonly totalPages = signal(0);
  protected readonly totalItems = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.sourceId.set(params.get('sourceId')?.trim() ?? '');
      this.load(1);
    });
    this.api.getRegions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (regions) => this.regions.set(regions),
      error: (err: unknown) => this.toast.error(describeHttpError(err, 'Không thể tải danh sách khu vực.')),
    });
  }

  protected load(page = this.page()): void {
    this.activeLoad?.unsubscribe();
    this.page.set(page);
    this.loading.set(true);
    this.error.set('');
    this.clearList();

    // Fetch with current server scope every time; forbidden rows cannot reappear from a page cache.
    this.activeLoad = this.api.listReports({
      page, pageSize: this.pageSize, sourceId: this.sourceId() || undefined,
      regionId: this.regionId() || undefined, type: this.type() || undefined,
      search: this.search() || undefined, sortBy: 'createdAt', sortOrder: 'desc',
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: ({ items, pagination }) => {
        this.rows.set(items);
        this.page.set(pagination.page);
        this.totalItems.set(pagination.totalItems);
        this.totalPages.set(pagination.totalPages);
      },
      error: (err: unknown) => {
        const message = err instanceof HttpErrorResponse && err.status === 403
          ? 'Bạn không có quyền xem danh sách báo cáo.'
          : describeHttpError(err, 'Không thể tải danh sách báo cáo. Vui lòng thử lại.');
        this.error.set(message);
      },
    });
  }

  protected applySearch(event: Event, value: string): void {
    event.preventDefault();
    this.search.set(value.trim());
    this.load(1);
  }

  protected setRegion(value: string): void {
    this.regionId.set(value);
    this.load(1);
  }

  protected setType(value: string): void {
    this.type.set(value);
    this.load(1);
  }

  protected resetFilters(input: HTMLInputElement): void {
    input.value = '';
    this.search.set('');
    this.regionId.set('');
    this.type.set('');
    if (!this.sourceId()) {
      this.load(1);
      return;
    }
    void this.router.navigate([], { relativeTo: this.route, queryParams: { sourceId: null }, queryParamsHandling: 'merge' });
  }

  private clearList(): void {
    this.rows.set([]);
    this.totalItems.set(0);
    this.totalPages.set(0);
  }
}
