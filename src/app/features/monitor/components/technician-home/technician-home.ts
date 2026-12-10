import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { maintenancePriorityLabel, maintenancePriorityTone } from '../../../maintenance/data-access/maintenance-labels';
import { pollFieldMissions } from '../../data-access/field-dashboard';
import { pollResource } from '../../data-access/polled-resource';
import { FieldHomeHeader } from '../field-home-header/field-home-header';
import { FieldAcceptancePanel } from '../field-acceptance-panel/field-acceptance-panel';
import { assignedTickets, dueSoon, overdue, ticketMetrics } from './technician-dashboard-metrics';

const QUEUE_PREVIEW = 7;

@Component({
  selector: 'app-technician-home',
  imports: [DatePipe, RouterLink, DataState, FieldHomeHeader, FieldAcceptancePanel],
  templateUrl: './technician-home.html',
  styleUrl: './technician-home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TechnicianHome {
  private readonly maintenanceApi = inject(MaintenanceApi);
  private readonly auth = inject(Auth);
  private readonly vi = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

  protected readonly missions = pollFieldMissions();
  protected readonly tickets = pollResource(
    () => this.maintenanceApi.mine({ strictDashboard: true }).pipe(map((rows) => assignedTickets(rows, this.auth.user()?.id))),
    { errorMessage: 'Không thể tải đầy đủ phiếu bảo trì của bạn.' },
  );

  protected readonly loading = computed(() => this.tickets.loading() || this.missions.loading());
  protected readonly loadedAt = computed(() => {
    const times = [this.tickets.loadedAt(), this.missions.loadedAt()].filter((t): t is number => t !== null);
    return times.length ? Math.max(...times) : null;
  });

  private readonly now = computed(() => this.tickets.loadedAt() ?? Date.now());
  protected readonly metrics = computed(() => {
    const rows = this.tickets.error() ? undefined : this.tickets.value();
    return rows ? ticketMetrics(rows, this.now()) : undefined;
  });
  protected readonly queue = computed(() => this.metrics()?.queue.slice(0, QUEUE_PREVIEW) ?? []);
  protected readonly statusBars = computed(() => {
    const m = this.metrics();
    return m ? [
      { label: 'Chờ xử lý', count: m.waiting, color: 'gray' },
      { label: 'Đang sửa chữa', count: m.working, color: 'blue' },
      { label: 'Chờ nghiệm thu', count: m.inReview, color: 'amber' },
    ] : [];
  });

  protected readonly priorityLabel = maintenancePriorityLabel;
  protected readonly priorityTone = maintenancePriorityTone;
  protected statusLabel(status: string): string {
    switch (status) {
      case 'Open': return 'Chờ xử lý';
      case 'Assigned': return 'Đã phân công';
      case 'InProgress': return 'Đang sửa chữa';
      case 'PendingVerification': return 'Chờ nghiệm thu';
      default: return '—';
    }
  }

  protected number(value: number | null | undefined): string {
    return value == null ? '—' : this.vi.format(value);
  }

  protected validDueDate(ticket: MaintenanceTicket): string | null {
    return ticket.dueDate && Number.isFinite(Date.parse(ticket.dueDate)) ? ticket.dueDate : null;
  }

  protected isOverdue(ticket: MaintenanceTicket): boolean {
    return overdue(ticket, this.now());
  }

  protected isDueSoon(ticket: MaintenanceTicket): boolean {
    return dueSoon(ticket, this.now());
  }

  protected refresh(): void {
    this.tickets.refresh();
    this.missions.refresh();
  }
}
