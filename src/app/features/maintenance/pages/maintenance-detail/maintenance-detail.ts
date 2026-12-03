import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, map, Observable, of, Subject, switchMap, tap } from 'rxjs';
import { priorityColorClass, statusColorClass } from '../../../../shared/status/status';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceProof, MaintenanceTicket } from '../../../../models/maintenance.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { AssignTechnician } from '../../components/assign-technician/assign-technician';
import { DefectImage } from '../../components/defect-image/defect-image';
import { ProofUpload } from '../../components/proof-upload/proof-upload';
import { TicketTimeline } from '../../components/ticket-timeline/ticket-timeline';
import { ToastService } from '../../../../core/toast/toast.service';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { NotificationsStore } from '../../../notifications/data-access/notifications-store';
import { MaintenanceApi, maintenanceErrorMessage, maintenanceErrorStatus } from '../../data-access/maintenance-api';
import {
  cleanPersonName,
  isClosedStatus,
  isMaintenanceManager,
  isMaintenanceTechnician,
  maintenancePriorityLabel,
  maintenancePriorityTone,
  maintenanceStatusLabel,
  maintenanceStatusTone,
} from '../../data-access/maintenance-labels';

export type TicketAction = 'start' | 'submit' | 'close';

interface ActionConfig {
  readonly title: string;
  readonly message: string;
  readonly label: string;
  readonly success: string;
}

const ACTIONS: Record<TicketAction, ActionConfig> = {
  start: {
    title: 'Bắt đầu sửa chữa',
    message: 'Chuyển phiếu sang trạng thái "Đang sửa chữa"? Sau khi bắt đầu không thể đổi kỹ thuật viên.',
    label: 'Bắt đầu sửa chữa',
    success: 'Đã chuyển phiếu sang "Đang sửa chữa".',
  },
  submit: {
    title: 'Gửi nghiệm thu',
    message: 'Gửi phiếu cho quản lý nghiệm thu? Hãy chắc chắn đã tải đủ ảnh minh chứng sau sửa chữa.',
    label: 'Gửi nghiệm thu',
    success: 'Đã gửi phiếu chờ nghiệm thu.',
  },
  close: {
    title: 'Nghiệm thu & đóng phiếu',
    message: 'Xác nhận công việc đạt yêu cầu và đóng phiếu? Khuyết tật liên quan sẽ được đánh dấu "Đã khắc phục".',
    label: 'Nghiệm thu & đóng phiếu',
    success: 'Đã nghiệm thu và đóng phiếu. Khuyết tật được đánh dấu đã khắc phục.',
  },
};

/** `/maintenance/:id`: ticket detail with the MF04 workflow actions allowed for the current role. */
@Component({
  selector: 'app-maintenance-detail',
  imports: [DatePipe, RouterLink, DataState, ConfirmDialog, AssignTechnician, DefectImage, ProofUpload, TicketTimeline],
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

  /** Route parameter (bound through withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly statusLabel = maintenanceStatusLabel;
  protected readonly statusTone = maintenanceStatusTone;
  protected readonly statusColorClass = statusColorClass;
  protected readonly priorityLabel = maintenancePriorityLabel;
  protected readonly priorityTone = maintenancePriorityTone;
  protected readonly priorityColorClass = priorityColorClass;

  protected readonly ticket = signal<MaintenanceTicket | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notFound = signal(false);
  protected readonly notice = signal<{ readonly tone: 'success' | 'error'; readonly text: string } | null>(null);
  protected readonly pendingAction = signal<TicketAction | null>(null);
  protected readonly actionBusy = signal(false);
  protected readonly actionError = signal('');
  /** Captured on load: templates must not read the clock. */
  protected readonly loadedAt = signal(Date.now());

  private readonly role = computed(() => this.auth.user()?.role);
  protected readonly isManager = computed(() => isMaintenanceManager(this.role()));
  protected readonly isTechnician = computed(() => isMaintenanceTechnician(this.role()));
  protected readonly isAssignedTechnician = computed(() => {
    const ticket = this.ticket();
    const user = this.auth.user();
    if (!ticket || !user || !this.isTechnician()) return false;
    const idMatch =
      Boolean(ticket.technicianId && user.id) &&
      String(ticket.technicianId).toLowerCase() === String(user.id).toLowerCase();
    const emailMatch =
      Boolean(ticket.technician?.email && user.email) &&
      ticket.technician!.email.toLowerCase() === user.email.toLowerCase();
    return idMatch || emailMatch;
  });

  private readonly status = computed(() => this.ticket()?.status ?? '');
  protected readonly isClosed = computed(() => isClosedStatus(this.status()));
  protected readonly isCancelled = computed(() => this.status() === 'Cancelled');
  protected readonly hasProof = computed(() => (this.ticket()?.proofs.length ?? 0) > 0);
  /** Chỉ duy nhất Technician được giao phiếu mới có quyền bắt đầu sửa chữa, tải minh chứng và gửi nghiệm thu. */
  protected readonly canWork = computed(() => this.isAssignedTechnician());
  protected readonly canAssign = computed(() => this.isManager() && (this.status() === 'Open' || this.status() === 'Assigned'));
  protected readonly canStart = computed(() =>
    Boolean(this.ticket()?.technicianId) && this.canWork() && (this.status() === 'Open' || this.status() === 'Assigned'));
  // Bắt buộc bấm "Bắt đầu sửa chữa" trước: chưa InProgress thì không được gửi nghiệm thu.
  protected readonly canSubmit = computed(() => this.hasProof() && this.canWork() && this.status() === 'InProgress');
  protected readonly canClose = computed(() => this.hasProof() && this.isManager() && this.status() === 'PendingVerification');
  // Chỉ tải minh chứng khi đang sửa chữa; Open / Assigned phải bắt đầu sửa chữa trước.
  protected readonly canAddEvidence = computed(() => this.canWork() && this.status() === 'InProgress');
  protected readonly hasActions = computed(() => this.canAssign() || this.canStart() || this.canSubmit() || this.canClose());

  protected cleanNote(text: string | null | undefined): string {
    if (!text) return '';
    const cleaned = text
      .replace(/AI evaluation:[\s\S]*?(confidence\s*[\d.,]+\s*%\.?|$)/gi, '')
      .replace(/\[AI Review\]\s*/gi, '')
      .replace(/:\s*$/, '')
      .trim();
    return cleaned;
  }

  protected readonly missionId = computed(() => this.ticket()?.anomaly?.missionId);
  protected readonly towerId = computed(() => this.ticket()?.tower?.id ?? this.ticket()?.towerId);
  protected readonly isOverdue = computed(() => {
    const ticket = this.ticket();
    return Boolean(ticket?.dueDate) && !this.isClosed() && new Date(ticket?.dueDate as string).getTime() < this.loadedAt();
  });
  protected readonly actionConfig = computed(() => {
    const action = this.pendingAction();
    return action ? ACTIONS[action] : null;
  });

  constructor() {
    this.request$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set('');
          this.notFound.set(false);
          this.loadedAt.set(Date.now());
        }),
        switchMap((id) =>
          this.api.get(id).pipe(
            map((ticket) => ({ ticket, status: 0, error: '' })),
            catchError((error: unknown) => of({ ticket: null, status: maintenanceErrorStatus(error), error: maintenanceErrorMessage(error, 'Không thể tải phiếu bảo trì.') })),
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
        this.notFound.set(status === 404);
        this.error.set(error);
      });

    effect(() => {
      const id = this.id();
      untracked(() => {
        this.ticket.set(null);
        this.notice.set(null);
        this.joinMissionRealtimeGroup('');
        this.load(id);
        this.joinRealtimeGroup(id);
      });
    });

    this.realtime.connect();
    // Sự kiện bảo trì của đúng phiếu này, hoặc thông báo tham chiếu tới phiếu này: tải lại để khỏi cần F5.
    this.realtime.maintenanceEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (this.isThisTicket(event.ticketId) || this.isThisMission(event.missionId ?? '')) {
        this.load();
      }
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
    this.request$.next(id);
  }

  protected ask(action: TicketAction): void {
    this.actionError.set('');
    this.pendingAction.set(action);
  }

  protected cancelAction(): void {
    if (!this.actionBusy()) this.pendingAction.set(null);
  }

  protected runAction(): void {
    const action = this.pendingAction();
    const ticket = this.ticket();
    if (!action || !ticket || this.actionBusy()) return;
    const request$: Observable<MaintenanceTicket> =
      action === 'close' ? this.api.close(ticket.id) : this.api.updateStatus(ticket.id, action === 'start' ? 'InProgress' : 'PendingVerification');
    this.actionBusy.set(true);
    this.actionError.set('');
    request$.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.actionBusy.set(false))).subscribe({
      next: () => {
        this.pendingAction.set(null);
        if (ticket) {
          this.notificationsStore?.markReadByReference('maintenanceticket', ticket.id);
        }
        const msg = ACTIONS[action].success;
        this.notice.set({ tone: 'success', text: msg });
        this.toast.success(msg);
        this.load();
      },
      error: (error: unknown) => {
        const msg = maintenanceErrorMessage(error, `Không thể thực hiện "${ACTIONS[action].label}".`);
        this.pendingAction.set(null);
        this.actionError.set('');
        this.toast.error(msg);
      },
    });
  }

  protected onAssigned(): void {
    const msg = 'Đã giao kỹ thuật viên cho phiếu. Kỹ thuật viên sẽ nhận được thông báo.';
    this.notice.set({ tone: 'success', text: msg });
    this.toast.success(msg);
    this.load();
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
