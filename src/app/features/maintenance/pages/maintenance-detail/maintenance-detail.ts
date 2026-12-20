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
import { catchError, finalize, map, of, Subject, switchMap, tap } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import {
  MaintenanceExecutionMethod,
  MaintenanceProof,
  MaintenanceTicket,
  SubmitVerificationRequest,
} from '../../../../models/maintenance.models';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { defectCategoryLabel, statusColorClass } from '../../../../shared/status/status';
import { SignedMediaRefreshGuard, isAuthDeniedStatus } from '../../../../shared/utils/signed-media-refresh';
import {
  formatVietnamDate,
  formatVietnamDateTime,
  formatVietnamDateTimeLocalInput,
  parseVietnamDateTimeToIso,
} from '../../../../shared/utils';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { NotificationsStore } from '../../../notifications/data-access/notifications-store';
import { AssignTechnician } from '../../components/assign-technician/assign-technician';
import { DefectImage } from '../../components/defect-image/defect-image';
import { ProofUpload } from '../../components/proof-upload/proof-upload';
import { TicketTimeline } from '../../components/ticket-timeline/ticket-timeline';
import {
  MaintenanceApi,
  maintenanceErrorMessage,
  maintenanceErrorStatus,
} from '../../data-access/maintenance-api';
import {
  cleanPersonName,
  isClosedStatus,
  isMaintenanceManager,
  isMaintenanceTechnician,
  maintenanceExecutionMethodLabel,
  maintenancePriorityColorClass,
  maintenancePriorityLabel,
  maintenancePriorityTone,
  maintenanceProofTypeLabel,
  maintenanceStatusLabel,
  maintenanceStatusTone,
} from '../../data-access/maintenance-labels';

const MIN_REPORT_TEXT_LENGTH = 10;
const MAX_REPORT_TEXT_LENGTH = 2000;
const MAX_NOTE_LENGTH = 2000;
/** BE chỉ cho gia hạn khi phiếu chưa gửi nghiệm thu (TICKET_DUE_DATE_LOCKED ở trạng thái khác). */
const DUE_DATE_EXTENDABLE_STATUSES = new Set(['Open', 'Assigned', 'InProgress']);
const DUE_DATE_EXTEND_ERROR = 'Hạn mới phải ở tương lai và sau hạn xử lý hiện tại.';
const MAX_CANCEL_REASON_LENGTH = 500;

const MINUTE_MS = 60_000;
const COMPLETED_RANGE_ERROR =
  'Thời điểm hoàn thành phải từ lúc bắt đầu sửa chữa đến hiện tại, không ở tương lai.';

/** Mốc sớm nhất BE chấp nhận là lúc bắt đầu sửa chữa (luôn sau lúc tạo phiếu); thiếu thì dùng lúc tạo phiếu. */
function earliestCompletionMs(startedRaw: string | null | undefined, createdRaw: string | null | undefined): number | null {
  const startedMs = startedRaw ? Date.parse(startedRaw) : Number.NaN;
  if (Number.isFinite(startedMs)) return startedMs;
  const createdMs = createdRaw ? Date.parse(createdRaw) : Number.NaN;
  return Number.isFinite(createdMs) ? createdMs : null;
}

const SECOND_MS = 1_000;

/**
 * Ô chọn giờ chỉ chính xác tới phút: chọn đúng phút bắt đầu thì gửi mốc bắt đầu làm tròn lên giây kế tiếp,
 * vì DB lưu tới micro giây còn trình duyệt chỉ giữ mili giây (gửi đúng mốc sẽ bị BE coi là trước lúc bắt đầu).
 * Mốc bắt đầu là giờ server nên không so với đồng hồ máy, tránh báo nhầm "tương lai" khi máy chạy chậm.
 */
function completionIso(pickedMs: number, earliestMs: number | null, nowMs: number): string | null {
  if (pickedMs > nowMs) return null;
  if (earliestMs === null) return new Date(pickedMs).toISOString();
  if (pickedMs < Math.floor(earliestMs / MINUTE_MS) * MINUTE_MS) return null;
  const earliestSecondMs = Math.ceil(earliestMs / SECOND_MS) * SECOND_MS;
  return new Date(Math.max(pickedMs, earliestSecondMs)).toISOString();
}

/** `/maintenance/:id`: chi tiết phiếu bảo trì V3 (Technician sửa chữa + Manager/Admin nghiệm thu/rework/hủy). */
@Component({
  selector: 'app-maintenance-detail',
  imports: [RouterLink, DataState, ConfirmDialog, AssignTechnician, DefectImage, ProofUpload, TicketTimeline],
  templateUrl: './maintenance-detail.html',
  styleUrl: './maintenance-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceDetail {
  private readonly api = inject(MaintenanceApi);
  private readonly auth = inject(Auth);
  private readonly notificationsStore = inject(NotificationsStore, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly realtime = inject(NotificationsRealtime);
  private joinedTicketId = '';
  private joinedMissionId = '';
  private readonly request$ = new Subject<string>();
  private readonly mediaRefreshGuard = new SignedMediaRefreshGuard();

  /** Route parameter (bound through withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly statusLabel = maintenanceStatusLabel;
  protected readonly statusTone = maintenanceStatusTone;
  protected readonly statusColorClass = statusColorClass;
  protected readonly priorityLabel = maintenancePriorityLabel;
  protected readonly priorityTone = maintenancePriorityTone;
  protected readonly priorityColorClass = maintenancePriorityColorClass;
  protected readonly proofTypeLabel = maintenanceProofTypeLabel;
  protected readonly executionMethodLabel = maintenanceExecutionMethodLabel;
  protected readonly formatDate = formatVietnamDate;
  protected readonly formatDateTime = formatVietnamDateTime;

  protected readonly ticket = signal<MaintenanceTicket | null>(null);
  protected readonly activeDetailTab = signal<'evidence' | 'report'>('evidence');

  protected onDetailTabKeydown(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tab = event.key === 'Home' || event.key === 'End'
      ? (event.key === 'Home' ? 'evidence' : 'report')
      : (this.activeDetailTab() === 'evidence' ? 'report' : 'evidence');
    this.activeDetailTab.set(tab);
    const tablist = (event.currentTarget as HTMLElement | null)?.closest('[role="tablist"]');
    tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[tab === 'evidence' ? 0 : 1]?.focus();
  }
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notFound = signal(false);
  protected readonly accessDenied = signal(false);
  protected readonly notice = signal<{ readonly tone: 'success' | 'error'; readonly text: string } | null>(null);
  protected readonly startConfirmOpen = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly actionError = signal('');

  // Form gửi nghiệm thu V3 (`InProgress -> PendingVerification`)
  protected readonly submitDialogOpen = signal(false);
  protected readonly submitRootCause = signal('');
  protected readonly submitCorrectiveAction = signal('');
  protected readonly submitExecutionMethod = signal<MaintenanceExecutionMethod | ''>('');
  // Ô datetime-local giữ yyyy-MM-ddTHH:mm theo giờ Việt Nam UTC+7. Không đặt max cố định lúc mở hộp
  // (để lâu sẽ không chọn được phút hiện tại); mốc tương lai bị chặn khi bấm gửi.
  protected readonly submitActualCompletedAt = signal('');
  protected readonly submitCompletedMin = signal('');
  protected readonly submitFormError = signal('');
  protected readonly submitBusy = signal(false);

  // Dialog nghiệm thu & đóng phiếu (`PendingVerification -> Closed`)
  protected readonly closeDialogOpen = signal(false);
  protected readonly closeNotes = signal('');
  protected readonly closeNotesError = signal('');
  protected readonly closeBusy = signal(false);

  // Dialog trả làm lại (`PendingVerification -> InProgress`)
  protected readonly dueDateDialogOpen = signal(false);
  protected readonly newDueDate = signal('');
  protected readonly dueDateError = signal('');
  protected readonly dueDateBusy = signal(false);
  protected readonly reworkDialogOpen = signal(false);
  protected readonly reworkReason = signal('');
  protected readonly reworkReasonError = signal('');
  protected readonly reworkBusy = signal(false);

  // Dialog hủy phiếu (`Open | Assigned -> Cancelled`)
  protected readonly cancelDialogOpen = signal(false);
  protected readonly cancelReason = signal('');
  protected readonly cancelReasonError = signal('');
  protected readonly cancelBusy = signal(false);

  /** Bộ đếm phiên làm mới dropdown giao kỹ thuật viên sau khi đổi người phụ trách. */
  protected readonly assignRefreshKey = signal(0);
  /** Bảng đếm số phiếu đang mở theo từng kỹ thuật viên, cập nhật tức thời (-1 / +1) khi chuyển giao. */
  protected readonly technicianTicketCounts = signal<ReadonlyMap<string, number>>(new Map());
  /** Captured on load: templates must not read the clock. */
  protected readonly loadedAt = signal(Date.now());

  private readonly role = computed(() => this.auth.user()?.role);
  protected readonly isManager = computed(() => isMaintenanceManager(this.role()));
  protected readonly isTechnician = computed(() => isMaintenanceTechnician(this.role()));
  protected readonly isAssignedTechnician = computed(() => {
    const ticket = this.ticket();
    const user = this.auth.user();
    if (!ticket || !user || !this.isTechnician()) return false;
    // Khi phiếu đã có technicianId, chỉ so khớp theo ID để kỹ thuật viên cũ bị vô hiệu hóa ngay khi chuyển giao.
    if (ticket.technicianId) {
      return Boolean(user.id) && String(ticket.technicianId).toLowerCase() === String(user.id).toLowerCase();
    }
    return (
      Boolean(ticket.technician?.email && user.email) &&
      ticket.technician!.email.toLowerCase() === user.email.toLowerCase()
    );
  });

  /** Chặn kỹ thuật viên không (hoặc không còn) được giao phiếu xem nội dung chi tiết. */
  protected readonly isUnauthorizedTechnician = computed(() => {
    if (this.accessDenied()) return true;
    const current = this.ticket();
    if (!current || !this.isTechnician()) return false;
    return !this.isAssignedTechnician();
  });

  protected readonly missionTechnicianIds = computed<readonly string[]>(() => {
    const current = this.ticket();
    if (!current) return [];
    const combined = [
      ...(current.missionTechnicianIds ?? []),
      ...(current.anomaly?.missionTechnicianIds ?? []),
    ];
    return Array.from(new Set(combined.filter((id) => Boolean(id))));
  });

  private readonly status = computed(() => this.ticket()?.status ?? '');
  protected readonly isClosed = computed(() => isClosedStatus(this.status()));
  protected readonly isCancelled = computed(() => this.status() === 'Cancelled');
  protected readonly hasAfterProof = computed(() =>
    (this.ticket()?.proofs ?? []).some((proof) => proof.proofType.trim().toUpperCase() === 'AFTER'),
  );
  protected readonly hasRequiredProofs = computed(() => this.hasAfterProof());
  /** Chỉ duy nhất Technician được giao phiếu mới có quyền bắt đầu sửa chữa, tải minh chứng và gửi nghiệm thu (D-07). */
  protected readonly canWork = computed(() => this.isAssignedTechnician());
  protected readonly canAssign = computed(() => this.isManager() && (this.status() === 'Open' || this.status() === 'Assigned'));
  protected readonly canCancel = computed(() => this.isManager() && (this.status() === 'Open' || this.status() === 'Assigned'));
  protected readonly canStart = computed(() =>
    Boolean(this.ticket()?.technicianId) && this.canWork() && (this.status() === 'Open' || this.status() === 'Assigned'));
  protected readonly canSubmit = computed(() => this.hasRequiredProofs() && this.canWork() && this.status() === 'InProgress');
  protected readonly canClose = computed(() => this.isManager() && this.status() === 'PendingVerification');
  protected readonly canRework = computed(() => this.isManager() && this.status() === 'PendingVerification');
  protected readonly canExtendDueDate = computed(() => this.isManager() && DUE_DATE_EXTENDABLE_STATUSES.has(this.status()));
  /** Mốc sớm nhất được chọn: sau hạn hiện tại nếu hạn còn ở tương lai, ngược lại là bây giờ. */
  protected readonly minNewDueDate = computed(() => {
    const currentDueMs = Date.parse(this.ticket()?.dueDate ?? '');
    const floorMs = Number.isFinite(currentDueMs) ? Math.max(currentDueMs, this.loadedAt()) : this.loadedAt();
    return formatVietnamDateTimeLocalInput(new Date(floorMs));
  });
  protected readonly canAddEvidence = computed(() => this.canWork() && this.status() === 'InProgress');
  protected readonly hasActions = computed(
    () =>
      this.canAssign() ||
      this.canCancel() ||
      this.canStart() ||
      this.canSubmit() ||
      this.canClose() ||
      this.canRework() ||
      this.canExtendDueDate(),
  );

  protected readonly sortedReworks = computed(() =>
    [...(this.ticket()?.reworks ?? [])].sort((a, b) => b.reworkNumber - a.reworkNumber),
  );

  protected readonly hasTechnicalReport = computed(() => {
    const current = this.ticket();
    if (!current) return false;
    return Boolean(
      current.rootCause ||
        current.correctiveAction ||
        current.executionMethod ||
        current.actualCompletedAt ||
        current.verificationNotes ||
        current.status === 'PendingVerification' ||
        this.isClosed(),
    );
  });

  protected defectCategoryDisplay(name?: string | null, code?: string | null): string {
    return defectCategoryLabel(name, code);
  }

  protected ticketDescription(ticket: MaintenanceTicket): string {
    const description = this.cleanNote(ticket.description);
    const category = this.cleanNote(ticket.anomaly?.categoryName || ticket.anomaly?.categoryCode);
    return description.toLocaleLowerCase('vi') === category.toLocaleLowerCase('vi') ? '' : description;
  }

  protected cleanNote(text: string | null | undefined): string {
    if (!text) return '';
    return text
      .replace(/AI evaluation:[\s\S]*?(confidence\s*[\d.,]+\s*%\.?|$)/gi, '')
      .replace(/\[AI Review\]\s*/gi, '')
      .replace(/:\s*$/, '')
      .trim();
  }

  protected readonly missionId = computed(() => this.ticket()?.anomaly?.missionId);
  protected readonly towerId = computed(() => this.ticket()?.tower?.id ?? this.ticket()?.towerId);
  protected readonly isOverdue = computed(() => {
    const ticket = this.ticket();
    return Boolean(ticket?.dueDate) && !this.isClosed() && new Date(ticket?.dueDate as string).getTime() < this.loadedAt();
  });

  constructor() {
    this.request$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set('');
          this.notFound.set(false);
          this.accessDenied.set(false);
          this.loadedAt.set(Date.now());
        }),
        switchMap((id) =>
          this.api.get(id).pipe(
            map((ticket) => ({ ticket, status: 0, error: '' })),
            catchError((error: unknown) =>
              of({
                ticket: null,
                status: maintenanceErrorStatus(error),
                error: maintenanceErrorMessage(error, 'Không thể tải phiếu bảo trì.'),
              }),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ ticket, status, error }) => {
        this.loading.set(false);
        if (ticket) {
          this.ticket.set(ticket);
          this.joinMissionRealtimeGroup(ticket.anomaly?.missionId ?? '');
          this.notificationsStore?.markReadByReference('maintenanceticket', ticket.id);
          return;
        }
        if (status === 403 && this.isTechnician()) {
          this.accessDenied.set(true);
          this.error.set('Từ chối quyền truy cập: Phiếu bảo trì này đã được phân công cho kỹ thuật viên khác');
          return;
        }
        this.notFound.set(status === 404);
        this.error.set(error);
      });

    effect(() => {
      const id = this.id();
      untracked(() => {
        this.ticket.set(null);
        this.notice.set(null);
        this.actionError.set('');
        this.accessDenied.set(false);
        this.mediaRefreshGuard.reset();
        this.technicianTicketCounts.set(new Map());
        this.joinMissionRealtimeGroup('');
        this.load(id);
        this.joinRealtimeGroup(id);
      });
    });

    this.realtime.connect();
    this.realtime.maintenanceEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (!this.isThisTicket(event.ticketId) && !this.isThisMission(event.missionId ?? '')) return;

      if (event.type === 'ASSIGNED' && event.technicianId) {
        this.handleRealtimeReassignment(event.technicianId);
      }

      const isAcceptanceReportSubmitted =
        event.type === 'REPORT_SUBMITTED' ||
        event.type === 'PROOF_UPLOADED' ||
        (event.type === 'STATUS_CHANGED' && (event.status ?? '').toLowerCase() === 'pendingverification');
      if (isAcceptanceReportSubmitted && this.isManager()) {
        this.toast.info('Kỹ thuật viên đã tải lên báo cáo nghiệm thu. Vui lòng kiểm tra và đóng phiếu.');
      }

      this.load();
    });
    this.realtime.missionEvents$?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (this.isThisMission(event.missionId) || (event.taskId && this.isThisTicket(event.taskId))) {
        this.load();
      }
    });
    this.realtime.notifications$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((notification) => {
      const referenceType = (notification.referenceType ?? '').toLowerCase();
      const isMaintenanceReference = referenceType.includes('maintenance') || referenceType.includes('ticket');
      if (isMaintenanceReference && this.isThisTicket(notification.referenceId ?? '')) this.load();
    });
    this.destroyRef.onDestroy(() => {
      if (this.joinedTicketId) this.realtime.leaveMaintenance(this.joinedTicketId);
      if (this.joinedMissionId) this.realtime.leaveMission(this.joinedMissionId);
    });
  }

  private joinRealtimeGroup(id: string): void {
    if (this.joinedTicketId && this.joinedTicketId !== id) this.realtime.leaveMaintenance(this.joinedTicketId);
    this.joinedTicketId = id;
    this.realtime.joinMaintenance(id);
  }

  private joinMissionRealtimeGroup(missionId: string): void {
    const cleanId = missionId.trim();
    if (cleanId === this.joinedMissionId) return;
    if (this.joinedMissionId) this.realtime.leaveMission(this.joinedMissionId);
    this.joinedMissionId = cleanId;
    if (cleanId) this.realtime.joinMission(cleanId);
  }

  private isThisTicket(ticketId: string): boolean {
    return Boolean(ticketId) && ticketId.toLowerCase() === this.id().toLowerCase();
  }

  private isThisMission(missionId: string): boolean {
    const current = this.missionId()?.trim();
    return Boolean(missionId && current) && missionId.trim().toLowerCase() === current!.toLowerCase();
  }

  protected load(id = this.id()): void {
    this.mediaRefreshGuard.reset();
    this.request$.next(id);
  }

  protected onProofImageError(key: string, fileUrl: string | undefined): void {
    const ticketId = this.ticket()?.id ?? this.id();
    if (!ticketId || !this.mediaRefreshGuard.beginRefresh(key, fileUrl)) return;
    this.api
      .get(ticketId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.mediaRefreshGuard.completeRefresh(key)),
      )
      .subscribe({
        next: (fresh) => {
          if (this.id() === ticketId) {
            this.actionError.set('');
            this.ticket.set(fresh);
          }
        },
        error: (err: unknown) => {
          const status = maintenanceErrorStatus(err);
          if (isAuthDeniedStatus(err) || status === 401 || status === 403) {
            this.mediaRefreshGuard.markDenied();
            const message = maintenanceErrorMessage(err, 'Không có quyền xem ảnh minh chứng.');
            this.actionError.set(message);
            this.error.set(message);
            this.toast.error(message);
            if (status === 403 && this.isTechnician()) {
              this.accessDenied.set(true);
            }
          }
        },
      });
  }

  protected openStartConfirm(): void {
    this.actionError.set('');
    this.startConfirmOpen.set(true);
  }

  protected closeStartConfirm(): void {
    if (!this.actionBusy()) this.startConfirmOpen.set(false);
  }

  protected confirmStartRepair(): void {
    const ticket = this.ticket();
    if (!ticket || this.actionBusy()) return;
    this.actionBusy.set(true);
    this.actionError.set('');
    this.api
      .updateStatus(ticket.id, 'InProgress')
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.actionBusy.set(false)))
      .subscribe({
        next: () => {
          this.startConfirmOpen.set(false);
          this.notificationsStore?.markReadByReference('maintenanceticket', ticket.id);
          const msg = 'Đã chuyển phiếu sang "Đang sửa chữa".';
          this.notice.set({ tone: 'success', text: msg });
          this.toast.success(msg);
          this.load();
        },
        error: (error: unknown) => {
          const msg = maintenanceErrorMessage(error, 'Không thể bắt đầu sửa chữa.');
          this.startConfirmOpen.set(false);
          this.actionError.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected openSubmitDialog(): void {
    const current = this.ticket();
    const method = current?.executionMethod;
    this.submitRootCause.set(current?.rootCause ?? '');
    this.submitCorrectiveAction.set(current?.correctiveAction ?? '');
    this.submitExecutionMethod.set(method === 'PowerCut' || method === 'Hotline' ? method : '');
    const now = new Date();
    const earliestMs = earliestCompletionMs(current?.actualStartedAt ?? current?.startedAt, current?.createdAt);
    this.submitCompletedMin.set(earliestMs === null ? '' : formatVietnamDateTimeLocalInput(new Date(earliestMs)));
    this.submitActualCompletedAt.set(
      formatVietnamDateTimeLocalInput(current?.actualCompletedAt ?? now),
    );
    this.submitFormError.set('');
    this.actionError.set('');
    this.submitDialogOpen.set(true);
  }

  protected onSubmitActualCompletedAtInput(event: Event): void {
    this.submitActualCompletedAt.set((event.target as HTMLInputElement | null)?.value ?? '');
    if (this.submitFormError()) this.submitFormError.set('');
  }

  protected closeSubmitDialog(): void {
    if (this.submitBusy()) return;
    this.submitDialogOpen.set(false);
    this.submitFormError.set('');
  }

  protected onSubmitRootCauseInput(event: Event): void {
    this.submitRootCause.set((event.target as HTMLTextAreaElement | null)?.value ?? '');
    if (this.submitFormError()) this.submitFormError.set('');
  }

  protected onSubmitCorrectiveActionInput(event: Event): void {
    this.submitCorrectiveAction.set((event.target as HTMLTextAreaElement | null)?.value ?? '');
    if (this.submitFormError()) this.submitFormError.set('');
  }

  protected onSubmitExecutionMethodChange(event: Event): void {
    const val = (event.target as HTMLSelectElement | null)?.value ?? '';
    this.submitExecutionMethod.set(val === 'PowerCut' || val === 'Hotline' ? val : '');
    if (this.submitFormError()) this.submitFormError.set('');
  }

  private buildValidatedSubmitPayload(
    current: MaintenanceTicket,
  ): { readonly payload?: SubmitVerificationRequest; readonly error?: string } {
    const rootCause = this.submitRootCause().trim();
    if (rootCause.length < MIN_REPORT_TEXT_LENGTH || rootCause.length > MAX_REPORT_TEXT_LENGTH) {
      return { error: 'Nguyên nhân sự cố phải từ 10 đến 2000 ký tự.' };
    }

    const correctiveAction = this.submitCorrectiveAction().trim();
    if (correctiveAction.length < MIN_REPORT_TEXT_LENGTH || correctiveAction.length > MAX_REPORT_TEXT_LENGTH) {
      return { error: 'Biện pháp khắc phục phải từ 10 đến 2000 ký tự.' };
    }

    const executionMethod = this.submitExecutionMethod();
    if (executionMethod !== 'PowerCut' && executionMethod !== 'Hotline') {
      return { error: 'Vui lòng chọn hình thức thi công (Cắt điện để thi công hoặc Thi công hotline (không cắt điện)).' };
    }

    const pickedIso = parseVietnamDateTimeToIso(this.submitActualCompletedAt());
    if (!pickedIso) {
      return { error: 'Vui lòng chọn thời điểm hoàn thành.' };
    }
    const earliestMs = earliestCompletionMs(current.actualStartedAt ?? current.startedAt, current.createdAt);
    const actualCompletedAt = completionIso(Date.parse(pickedIso), earliestMs, Date.now());
    if (!actualCompletedAt) {
      return { error: COMPLETED_RANGE_ERROR };
    }

    return {
      payload: {
        rootCause,
        correctiveAction,
        executionMethod,
        actualCompletedAt,
      },
    };
  }

  protected confirmSubmitVerification(): void {
    const current = this.ticket();
    if (!current || this.submitBusy()) return;

    const validated = this.buildValidatedSubmitPayload(current);
    if (!validated.payload) {
      this.submitFormError.set(validated.error ?? 'Dữ liệu báo cáo kỹ thuật không hợp lệ.');
      return;
    }

    this.submitBusy.set(true);
    this.submitFormError.set('');
    this.actionError.set('');
    this.api
      .submitForVerification(current.id, validated.payload)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitBusy.set(false)))
      .subscribe({
        next: () => {
          this.submitDialogOpen.set(false);
          this.notificationsStore?.markReadByReference('maintenanceticket', current.id);
          const msg = 'Đã gửi báo cáo kỹ thuật chờ nghiệm thu.';
          this.notice.set({ tone: 'success', text: msg });
          this.toast.success(msg);
          this.load();
        },
        error: (error: unknown) => {
          const msg = maintenanceErrorMessage(error, 'Không thể gửi phiếu nghiệm thu.');
          this.submitFormError.set(msg);
          this.actionError.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected openCloseDialog(): void {
    this.closeNotes.set('');
    this.closeNotesError.set('');
    this.actionError.set('');
    this.closeDialogOpen.set(true);
  }

  protected closeCloseDialog(): void {
    if (this.closeBusy()) return;
    this.closeDialogOpen.set(false);
    this.closeNotes.set('');
    this.closeNotesError.set('');
  }

  protected onCloseNotesInput(event: Event): void {
    this.closeNotes.set((event.target as HTMLTextAreaElement | null)?.value ?? '');
    if (this.closeNotesError()) this.closeNotesError.set('');
  }

  protected confirmCloseTicket(): void {
    const current = this.ticket();
    if (!current || this.closeBusy()) return;

    const notes = this.closeNotes().trim();
    if (!notes) {
      this.closeNotesError.set('Vui lòng nhập ghi chú nghiệm thu.');
      return;
    }
    if (notes.length > MAX_NOTE_LENGTH) {
      this.closeNotesError.set('Ghi chú nghiệm thu tối đa 2000 ký tự.');
      return;
    }

    this.closeBusy.set(true);
    this.closeNotesError.set('');
    this.actionError.set('');
    this.api
      .close(current.id, notes)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.closeBusy.set(false)))
      .subscribe({
        next: () => {
          this.closeDialogOpen.set(false);
          this.closeNotes.set('');
          this.notificationsStore?.markReadByReference('maintenanceticket', current.id);
          const msg = 'Đã nghiệm thu và đóng phiếu. Khiếm khuyết được đánh dấu đã khắc phục.';
          this.notice.set({ tone: 'success', text: msg });
          this.toast.success(msg);
          this.load();
        },
        error: (error: unknown) => {
          const msg = maintenanceErrorMessage(error, 'Không thể nghiệm thu và đóng phiếu.');
          this.closeNotesError.set(msg);
          this.actionError.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected openDueDateDialog(): void {
    this.newDueDate.set('');
    this.dueDateError.set('');
    this.actionError.set('');
    this.dueDateDialogOpen.set(true);
  }

  protected closeDueDateDialog(): void {
    if (this.dueDateBusy()) return;
    this.dueDateDialogOpen.set(false);
    this.dueDateError.set('');
  }

  protected onNewDueDateInput(event: Event): void {
    this.newDueDate.set((event.target as HTMLInputElement | null)?.value ?? '');
    if (this.dueDateError()) this.dueDateError.set('');
  }

  protected confirmExtendDueDate(): void {
    const current = this.ticket();
    if (!current || this.dueDateBusy()) return;

    const dueDateIso = parseVietnamDateTimeToIso(this.newDueDate());
    if (!dueDateIso) {
      this.dueDateError.set('Vui lòng chọn hạn xử lý mới.');
      return;
    }
    const pickedMs = Date.parse(dueDateIso);
    const currentDueMs = Date.parse(current.dueDate ?? '');
    const afterCurrentDue = !Number.isFinite(currentDueMs) || pickedMs > currentDueMs;
    if (pickedMs <= Date.now() || !afterCurrentDue) {
      this.dueDateError.set(DUE_DATE_EXTEND_ERROR);
      return;
    }

    this.dueDateBusy.set(true);
    this.dueDateError.set('');
    this.api
      .extendDueDate(current.id, dueDateIso)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.dueDateBusy.set(false)))
      .subscribe({
        next: () => {
          this.dueDateDialogOpen.set(false);
          this.toast.success('Đã gia hạn phiếu bảo trì.');
          this.load();
        },
        error: (error: unknown) => {
          const msg = maintenanceErrorMessage(error, 'Không thể gia hạn phiếu bảo trì.');
          this.dueDateError.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected openReworkDialog(): void {
    this.reworkReason.set('');
    this.reworkReasonError.set('');
    this.actionError.set('');
    this.reworkDialogOpen.set(true);
  }

  protected closeReworkDialog(): void {
    if (this.reworkBusy()) return;
    this.reworkDialogOpen.set(false);
    this.reworkReason.set('');
    this.reworkReasonError.set('');
  }

  protected onReworkReasonInput(event: Event): void {
    this.reworkReason.set((event.target as HTMLTextAreaElement | null)?.value ?? '');
    if (this.reworkReasonError()) this.reworkReasonError.set('');
  }

  protected confirmReworkTicket(): void {
    const current = this.ticket();
    if (!current || this.reworkBusy()) return;

    const reason = this.reworkReason().trim();
    if (!reason) {
      this.reworkReasonError.set('Vui lòng nhập lý do trả làm lại.');
      return;
    }
    if (reason.length > MAX_NOTE_LENGTH) {
      this.reworkReasonError.set('Lý do trả làm lại tối đa 2000 ký tự.');
      return;
    }

    this.reworkBusy.set(true);
    this.reworkReasonError.set('');
    this.actionError.set('');
    this.api
      .rework(current.id, reason)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.reworkBusy.set(false)))
      .subscribe({
        next: () => {
          this.reworkDialogOpen.set(false);
          this.reworkReason.set('');
          this.notificationsStore?.markReadByReference('maintenanceticket', current.id);
          const msg = 'Đã trả phiếu bảo trì về trạng thái đang sửa chữa để làm lại.';
          this.notice.set({ tone: 'success', text: msg });
          this.toast.success(msg);
          this.load();
        },
        error: (error: unknown) => {
          const msg = maintenanceErrorMessage(error, 'Không thể trả phiếu bảo trì làm lại.');
          this.reworkReasonError.set(msg);
          this.actionError.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected openCancelDialog(): void {
    this.cancelReason.set('');
    this.cancelReasonError.set('');
    this.actionError.set('');
    this.cancelDialogOpen.set(true);
  }

  protected closeCancelDialog(): void {
    if (this.cancelBusy()) return;
    this.cancelDialogOpen.set(false);
    this.cancelReason.set('');
    this.cancelReasonError.set('');
  }

  protected onCancelReasonInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement | null;
    this.cancelReason.set(target?.value ?? '');
    if (this.cancelReasonError()) {
      this.cancelReasonError.set('');
    }
  }

  protected confirmCancelTicket(): void {
    const ticket = this.ticket();
    if (!ticket || this.cancelBusy()) return;
    const reason = this.cancelReason().trim();
    if (!reason) {
      this.cancelReasonError.set('Vui lòng nhập lý do hủy phiếu.');
      return;
    }
    if (reason.length > MAX_CANCEL_REASON_LENGTH) {
      this.cancelReasonError.set('Lý do hủy phiếu tối đa 500 ký tự.');
      return;
    }

    this.cancelBusy.set(true);
    this.cancelReasonError.set('');
    this.actionError.set('');
    this.api
      .cancelTicket(ticket.id, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cancelBusy.set(false)),
      )
      .subscribe({
        next: (updated) => {
          const cancelledTicket: MaintenanceTicket = {
            ...ticket,
            ...updated,
            status: 'Cancelled',
          };
          this.ticket.set(cancelledTicket);
          this.cancelDialogOpen.set(false);
          this.cancelReason.set('');
          this.notificationsStore?.markReadByReference('maintenanceticket', ticket.id);
          const msg = 'Đã hủy phiếu bảo trì.';
          this.notice.set({ tone: 'success', text: msg });
          this.toast.success(msg);
        },
        error: (error: unknown) => {
          const msg = maintenanceErrorMessage(error, 'Không thể hủy phiếu bảo trì.');
          this.cancelReasonError.set(msg);
          this.actionError.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected onAssigned(updatedTicket?: MaintenanceTicket): void {
    const previousTechnicianId = this.ticket()?.technicianId;
    const nextTechnicianId = updatedTicket?.technicianId;
    if (updatedTicket) {
      this.ticket.set(updatedTicket);
    }
    this.updateTechnicianCountsOnReassign(previousTechnicianId, nextTechnicianId);
    if (!this.isAssignedTechnician() && this.startConfirmOpen()) {
      this.startConfirmOpen.set(false);
    }
    this.assignRefreshKey.update((version) => version + 1);

    const msg = 'Đã giao kỹ thuật viên cho phiếu. Kỹ thuật viên sẽ nhận được thông báo.';
    this.notice.set({ tone: 'success', text: msg });
    this.toast.success(msg);
    this.load();
  }

  private handleRealtimeReassignment(nextTechnicianId: string): void {
    const current = this.ticket();
    const previousTechnicianId = current?.technicianId;
    const wasCurrentUserAssigned = this.isAssignedTechnician();
    const changed = Boolean(nextTechnicianId) && previousTechnicianId?.toLowerCase() !== nextTechnicianId.toLowerCase();

    if (changed) {
      this.updateTechnicianCountsOnReassign(previousTechnicianId, nextTechnicianId);
      if (current) {
        this.ticket.set({
          ...current,
          technicianId: nextTechnicianId,
          technician: undefined,
        });
      }
      if (this.isManager()) {
        this.assignRefreshKey.update((version) => version + 1);
      }
    }

    if (wasCurrentUserAssigned && !this.isAssignedTechnician()) {
      this.startConfirmOpen.set(false);
      this.toast.info('Phiếu bảo trì đã được chuyển giao cho kỹ thuật viên khác.');
    }
  }

  private updateTechnicianCountsOnReassign(
    previousTechnicianId: string | undefined,
    nextTechnicianId: string | undefined,
  ): void {
    const prevKey = previousTechnicianId?.trim().toLowerCase();
    const nextKey = nextTechnicianId?.trim().toLowerCase();
    if (!prevKey && !nextKey) return;
    if (prevKey && nextKey && prevKey === nextKey) return;

    this.technicianTicketCounts.update((current) => {
      const updated = new Map(current);
      if (prevKey) {
        updated.set(prevKey, (updated.get(prevKey) ?? 0) - 1);
      }
      if (nextKey) {
        updated.set(nextKey, (updated.get(nextKey) ?? 0) + 1);
      }
      return updated;
    });
  }

  protected onProofUploaded(proof: MaintenanceProof): void {
    // Chỉ thêm minh chứng mới; trạng thái phiếu lấy lại từ máy chủ, không tự gán ở local.
    this.ticket.update((ticket) => (ticket ? { ...ticket, proofs: [...ticket.proofs, proof] } : ticket));
    this.load();
  }

  protected personName(person: { readonly fullName: string; readonly email: string } | undefined): string {
    if (!person) return '';
    const fullName = cleanPersonName(person.fullName);
    if (fullName && !fullName.includes('@')) return fullName;
    return fullName || person.email;
  }
}
