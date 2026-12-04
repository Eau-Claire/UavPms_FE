import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { MaintenanceTicket, TechnicianSummary } from '../../../../models/maintenance.models';
import { parseVietnameseDateToIso } from '../../../../shared/utils/date-utils';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { DateInput } from '../../../../shared/components/date-input/date-input';
import { MaintenanceApi, maintenanceErrorMessage } from '../../data-access/maintenance-api';
import { cleanPersonName } from '../../data-access/maintenance-labels';

/** Local calendar day as yyyy-MM-dd. */
export const localDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const dueDateValidator = (control: AbstractControl<string>): ValidationErrors | null => {
  const raw = (control.value ?? '').trim();
  if (!raw) return null;
  const iso = parseVietnameseDateToIso(raw);
  if (!iso) return { invalidDate: true };
  return iso < localDay(new Date()) ? { past: true } : null;
};

/** Thay đổi đang chờ người dùng xác nhận trong hộp thoại. */
interface PendingChange {
  readonly kind: 'technician' | 'dueDate';
  readonly technicianId: string;
  readonly dueDate: string;
  readonly title: string;
  readonly message: string;
}

/**
 * Manager/Admin (re)assign a technician or change the due date: PUT /maintenance/tickets/{id}/assign.
 * Không có nút submit: mỗi thay đổi trên dropdown / ô ngày đều hỏi xác nhận rồi gọi API ngay.
 */
@Component({
  selector: 'app-assign-technician',
  imports: [DatePipe, ReactiveFormsModule, ConfirmDialog, DateInput],
  templateUrl: './assign-technician.html',
  styleUrl: './assign-technician.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssignTechnician {
  private readonly api = inject(MaintenanceApi);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly ticket = input.required<MaintenanceTicket>();
  readonly assigned = output<MaintenanceTicket>();

  protected readonly technicians = signal<readonly TechnicianSummary[]>([]);
  protected readonly loadingTechnicians = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly minDate = localDay(new Date());
  protected readonly pendingChange = signal<PendingChange | null>(null);
  /** Hạn xử lý đã được xác nhận gần nhất; dùng để hoàn lại ô ngày khi bấm Hủy. */
  private committedDueDate = '';

  protected readonly form = this.fb.nonNullable.group({
    technicianId: ['', Validators.required],
    dueDate: ['', dueDateValidator],
  });

  protected readonly isReassign = computed(() => Boolean(this.ticket().technicianId));

  constructor() {
    effect(() => {
      const ticket = this.ticket();
      untracked(() => {
        this.form.reset({ technicianId: ticket.technicianId ?? '', dueDate: '' });
        this.committedDueDate = '';
        this.pendingChange.set(null);
        this.error.set('');
      });
    });
    this.loadTechnicians();
  }

  protected loadTechnicians(): void {
    this.loadingTechnicians.set(true);
    this.loadError.set('');
    this.api.technicians().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loadingTechnicians.set(false))).subscribe({
      next: (technicians) => this.technicians.set(technicians),
      error: (error: unknown) => this.loadError.set(maintenanceErrorMessage(error, 'Không thể tải danh sách kỹ thuật viên.')),
    });
  }

  protected technicianLabel(technician: TechnicianSummary): string {
    const name = cleanPersonName(technician.fullName) || technician.email;
    return `${name} — ${technician.activeTicketCount} phiếu chưa đóng`;
  }

  protected onTechnicianChange(): void {
    const technicianId = this.form.controls.technicianId.value;
    const currentId = this.ticket().technicianId ?? '';
    if (!technicianId || technicianId === currentId) return;

    const technician = this.technicians().find((item) => item.id === technicianId);
    const name = cleanPersonName(technician?.fullName) || technician?.email || 'kỹ thuật viên đã chọn';
    const dueDate = this.form.controls.dueDate.valid ? this.form.controls.dueDate.value : '';
    this.pendingChange.set({
      kind: 'technician',
      technicianId,
      dueDate,
      title: this.isReassign() ? 'Đổi kỹ thuật viên' : 'Giao phiếu bảo trì',
      message: this.isReassign()
        ? `Đổi kỹ thuật viên phụ trách sang ${name}?`
        : `Giao phiếu bảo trì cho ${name}?`,
    });
  }

  protected onDueDateChange(): void {
    const control = this.form.controls.dueDate;
    control.markAsTouched();
    const currentId = this.ticket().technicianId ?? '';
    // Chưa có kỹ thuật viên: ngày chỉ được gửi cùng lúc với lần giao phiếu.
    if (!currentId || !control.value || control.invalid) return;

    this.pendingChange.set({
      kind: 'dueDate',
      technicianId: currentId,
      dueDate: control.value,
      title: 'Cập nhật hạn xử lý',
      message: `Cập nhật hạn xử lý thành ${this.displayDate(control.value)}?`,
    });
  }

  protected confirmChange(): void {
    const change = this.pendingChange();
    if (!change || this.busy()) return;

    this.busy.set(true);
    this.error.set('');
    this.api
      .assign(this.ticket().id, { technicianId: change.technicianId, dueDate: change.dueDate || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: (ticket) => {
          this.committedDueDate = change.dueDate;
          this.pendingChange.set(null);
          this.assigned.emit(ticket);
        },
        error: (error: unknown) => this.error.set(maintenanceErrorMessage(error, 'Không thể cập nhật phiếu bảo trì.')),
      });
  }

  /** Hủy: hoàn lại dropdown và ô ngày về giá trị đang áp dụng. */
  protected cancelChange(): void {
    if (this.busy()) return;
    this.pendingChange.set(null);
    this.error.set('');
    this.form.patchValue({ technicianId: this.ticket().technicianId ?? '', dueDate: this.committedDueDate });
  }

  private displayDate(isoDay: string): string {
    const [year, month, day] = isoDay.split('-');
    return `${day}/${month}/${year}`;
  }
}
