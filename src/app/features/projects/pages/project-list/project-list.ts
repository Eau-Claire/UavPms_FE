import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { RegionsApi } from '../../../../core/services/regions-api';
import { LinesApi } from '../../../../core/services/lines-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectStatus, ProjectCreateRequest, ProjectPage } from '../../../../models/projects.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { formatVietnamDate } from '../../../../shared/utils';
import { ProjectFormDialog } from '../../components/project-form-dialog/project-form-dialog';
import { PROJECT_STATUSES, projectStatusLabel, projectStatusToneClass } from '../../data-access/project-labels';
import { ProjectsApi } from '../../data-access/projects-api';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_PAGE: ProjectPage = { items: [], pagination: { page: 1, pageSize: PAGE_SIZE, totalItems: 0, totalPages: 1 } };

/** `/projects`: danh sách dự án kiểm tra (SystemAdmin/Manager), mới nhất trước (BE `CreatedAt DESC`). */
@Component({
  selector: 'app-project-list',
  imports: [DecimalPipe, RouterLink, Pagination, FeedbackToast, ProjectFormDialog],
  templateUrl: './project-list.html',
  styleUrl: '../../../towers/pages/tower-list/tower-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectList implements OnDestroy {
  private readonly api = inject(ProjectsApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly linesApi = inject(LinesApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private activeLoad: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly statuses = PROJECT_STATUSES;
  protected readonly statusLabel = projectStatusLabel;
  protected readonly statusClass = projectStatusToneClass;
  protected readonly formatDate = (value: string | null): string => formatVietnamDate(value, '—');
  protected readonly skeletonRows = [1, 2, 3, 4, 5];
  protected readonly pageSize = PAGE_SIZE;

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lines = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly lookupError = signal('');
  protected readonly result = signal<ProjectPage>(EMPTY_PAGE);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loadError = signal('');

  protected readonly search = signal('');
  protected readonly regionId = signal('');
  protected readonly status = signal<InspectionProjectStatus | ''>('');

  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  constructor() {
    this.loadLookups();
    this.load(1);
  }

  ngOnDestroy(): void {
    this.activeLoad?.unsubscribe();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  /** Khu vực + tuyến cho bộ lọc và form; lỗi được báo thật. */
  protected loadLookups(): void {
    this.lookupError.set('');
    const onError = (error: unknown) => this.lookupError.set(describeHttpError(error, 'Không thể tải khu vực hoặc tuyến dây.'));
    this.regionsApi.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (r) => this.regions.set(r), error: onError });
    this.linesApi.listAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (l) => this.lines.set(l), error: onError });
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
        status: this.status(),
        search: this.search().trim() || undefined,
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
          this.loadError.set(describeHttpError(error, 'Không thể tải danh sách dự án kiểm tra.'));
        },
      });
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
    this.status.set(((event.target as HTMLSelectElement | null)?.value ?? '') as InspectionProjectStatus | '');
    this.load(1);
  }

  protected hasActiveFilters(): boolean {
    return Boolean(this.search().trim() || this.regionId() || this.status());
  }

  protected resetFilters(): void {
    this.search.set('');
    this.regionId.set('');
    this.status.set('');
    this.load(1);
  }

  protected openCreate(): void {
    this.formError.set('');
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  protected create(request: ProjectCreateRequest): void {
    this.saving.set(true);
    this.formError.set('');
    this.api
      .create(request)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: (project) => {
          this.formOpen.set(false);
          this.toast.success(`Đã tạo dự án ${project.projectCode || request.projectCode} (Bản nháp).`);
          if (project.id) void this.router.navigate(['/projects', project.id]);
          else this.load(1);
        },
        error: (error: unknown) => this.formError.set(describeHttpError(error, 'Không thể tạo dự án kiểm tra.')),
      });
  }
}
