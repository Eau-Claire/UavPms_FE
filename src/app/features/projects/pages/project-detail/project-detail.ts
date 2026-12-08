import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize, Observable } from 'rxjs';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectDetail, InspectionProjectSummary, ProjectCreateRequest, ProjectMakeupPage } from '../../../../models/projects.models';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError, readBackendError } from '../../../../shared/errors/business-error-messages';
import { statusColorClass, statusLabel } from '../../../../shared/status/status';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { formatVietnamDate, formatVietnamDateTime } from '../../../../shared/utils';
import { ProjectFormDialog } from '../../components/project-form-dialog/project-form-dialog';
import { ProjectReasonDialog } from '../../components/project-reason-dialog/project-reason-dialog';
import {
  canActivateProject,
  canCancelProject,
  canCompleteProject,
  canEditProject,
  projectStatusLabel,
  projectStatusToneClass,
} from '../../data-access/project-labels';
import { ProjectsApi } from '../../data-access/projects-api';

const MAKEUP_PAGE_SIZE = 20;
const HTTP_NOT_FOUND = 404;
const FULL_PROGRESS_PERCENT = 100;
const EMPTY_MAKEUP: ProjectMakeupPage = { items: [], pagination: { page: 1, pageSize: MAKEUP_PAGE_SIZE, totalItems: 0, totalPages: 1 } };

type PendingAction = 'activate' | 'complete' | 'cancel' | null;

/** `/projects/:id`: thông tin, tiến độ, phạm vi cột, nhiệm vụ và danh sách bay bù của dự án (BE-REQ-202). */
@Component({
  selector: 'app-project-detail',
  imports: [DecimalPipe, RouterLink, DataState, Pagination, FeedbackToast, ProjectFormDialog, ProjectReasonDialog, ConfirmDialog],
  templateUrl: './project-detail.html',
  styleUrl: './project-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetail {
  private readonly api = inject(ProjectsApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly linesApi = inject(LinesApi);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Route parameter (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly statusLabel = projectStatusLabel;
  protected readonly statusClass = projectStatusToneClass;
  protected readonly missionStatusLabel = statusLabel;
  protected readonly missionStatusClass = statusColorClass;
  protected readonly formatDate = (value: string | null): string => formatVietnamDate(value, '—');
  protected readonly formatDateTime = (value: string | null): string => formatVietnamDateTime(value, '—');
  protected readonly makeupPageSize = MAKEUP_PAGE_SIZE;

  protected readonly detail = signal<InspectionProjectDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal('');

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lines = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly linesError = signal('');
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly pendingAction = signal<PendingAction>(null);
  protected readonly actionBusy = signal(false);
  protected readonly actionError = signal('');

  protected readonly scopeLineIds = signal<ReadonlySet<string>>(new Set());
  protected readonly scopeSaving = signal(false);
  protected readonly scopeError = signal('');

  protected readonly makeup = signal<ProjectMakeupPage>(EMPTY_MAKEUP);
  protected readonly makeupError = signal('');

  protected readonly status = computed(() => this.detail()?.project.status ?? '');
  protected readonly canEdit = computed(() => canEditProject(this.status()));
  protected readonly canActivate = computed(() => canActivateProject(this.status()));
  protected readonly canComplete = computed(() => canCompleteProject(this.status()));
  protected readonly canCancel = computed(() => canCancelProject(this.status()));
  /** Chưa đủ 100% (hoặc BE chưa trả tiến độ) → bắt buộc lý do đóng sớm. */
  protected readonly needsEarlyCloseReason = computed(() => (this.detail()?.project.progressPercent ?? 0) < FULL_PROGRESS_PERCENT);
  /** Chỉ tuyến cùng khu vực dự án mới thêm được vào phạm vi. */
  protected readonly regionLines = computed(() => this.lines().filter((line) => line.regionId === this.detail()?.project.regionId));

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.load(id);
        this.loadMakeup(1);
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
          this.loading.set(false);
          if (canEditProject(detail.project.status) && !this.lines().length) this.loadLines();
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.detail.set(null);
          // Ngoài vùng hoặc đã xóa: BE trả 404.
          if (readBackendError(error).status === HTTP_NOT_FOUND) {
            this.notFound.set(true);
            return;
          }
          this.error.set(describeHttpError(error, 'Không thể tải chi tiết đợt kiểm tra.'));
        },
      });
  }

  protected loadMakeup(page = this.makeup().pagination.page): void {
    this.makeupError.set('');
    this.api
      .makeupTowers(this.id(), page, MAKEUP_PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => this.makeup.set(result),
        error: (error: unknown) => this.makeupError.set(describeHttpError(error, 'Không thể tải danh sách cột chờ bay bù.')),
      });
  }

  protected loadLines(): void {
    this.linesError.set('');
    this.linesApi
      .listAll(this.detail()?.project.regionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lines) => this.lines.set(lines),
        error: (error: unknown) => this.linesError.set(describeHttpError(error, 'Không thể tải danh sách đường dây.')),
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

  protected save(request: ProjectCreateRequest): void {
    this.saving.set(true);
    this.formError.set('');
    this.api
      .update(this.id(), request)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.formOpen.set(false);
          this.toast.success('Đã cập nhật đợt kiểm tra.');
          this.load();
        },
        // PROJECT_DATE_RANGE_CONFLICT / PROJECT_REGION_LOCKED (409) hiện đúng lý do.
        error: (error: unknown) => this.formError.set(describeHttpError(error, 'Không thể cập nhật đợt kiểm tra.')),
      });
  }

  protected toggleScopeLine(lineId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ?? false;
    const next = new Set(this.scopeLineIds());
    if (checked) next.add(lineId);
    else next.delete(lineId);
    this.scopeLineIds.set(next);
  }

  /** Thêm tuyến vào phạm vi, giữ nguyên các cột đã có (gửi lại toàn bộ `towerIds` hiện tại). */
  protected saveScope(): void {
    const current = this.detail();
    if (!current || !this.scopeLineIds().size) return;
    this.scopeSaving.set(true);
    this.scopeError.set('');
    this.api
      .updateTowers(this.id(), {
        transmissionLineIds: [...this.scopeLineIds()],
        towerIds: current.towers.map((tower) => tower.towerId),
      })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.scopeSaving.set(false)))
      .subscribe({
        next: () => {
          this.scopeLineIds.set(new Set());
          this.toast.success('Đã cập nhật phạm vi cột của đợt kiểm tra.');
          this.load();
          this.loadMakeup(1);
        },
        error: (error: unknown) => this.scopeError.set(describeHttpError(error, 'Không thể cập nhật phạm vi đợt kiểm tra.')),
      });
  }

  protected askAction(action: PendingAction): void {
    this.actionError.set('');
    this.pendingAction.set(action);
  }

  protected closeAction(): void {
    this.pendingAction.set(null);
  }

  protected confirmActivate(): void {
    this.runAction(this.api.activate(this.id()), 'Đã kích hoạt đợt kiểm tra.', 'Không thể kích hoạt đợt kiểm tra.');
  }

  protected confirmComplete(reason: string): void {
    const earlyCloseReason = this.needsEarlyCloseReason() ? reason : undefined;
    this.runAction(this.api.complete(this.id(), earlyCloseReason), 'Đã đóng đợt kiểm tra.', 'Không thể đóng đợt kiểm tra.');
  }

  protected confirmCancel(reason: string): void {
    this.runAction(this.api.cancel(this.id(), reason), 'Đã hủy đợt kiểm tra.', 'Không thể hủy đợt kiểm tra.');
  }

  protected inspectedLabel(isInspected: boolean | null): string {
    if (isInspected === null) return '—';
    return isInspected ? 'Đã kiểm tra' : 'Chưa kiểm tra';
  }

  protected inspectedClass(isInspected: boolean | null): string {
    if (isInspected === null) return 'app-badge tone-neutral';
    return isInspected ? 'app-badge tone-success' : 'app-badge tone-neutral';
  }

  private runAction(request$: Observable<InspectionProjectSummary>, success: string, fallback: string): void {
    this.actionBusy.set(true);
    this.actionError.set('');
    request$.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.actionBusy.set(false))).subscribe({
      next: () => {
        this.pendingAction.set(null);
        this.toast.success(success);
        this.load();
      },
      // PROJECT_HAS_ACTIVE_MISSIONS / PROJECT_SCOPE_REQUIRED / EARLY_CLOSE_REASON_REQUIRED… hiện trong hộp thoại.
      error: (error: unknown) => this.actionError.set(describeHttpError(error, fallback)),
    });
  }
}
