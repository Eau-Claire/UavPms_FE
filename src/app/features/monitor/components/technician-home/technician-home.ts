import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { map } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { formatVietnamDateTime } from '../../../../shared/utils';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { missionActionLink, missionsAwaitingMyConfirmation, pollFieldMissions } from '../../data-access/field-dashboard';
import { pollResource } from '../../data-access/polled-resource';
import {
  DashboardChart, DashboardItem, DashboardLink, DashboardTab, DashboardTone, DashboardView, UnifiedDashboardShell,
} from '../unified-dashboard-shell/unified-dashboard-shell';
import { assignedTickets, emergency, overdue, ticketMetrics } from './technician-dashboard-metrics';

const number = new Intl.NumberFormat('vi-VN');
const maintenanceLink = (label: string, focus: string): DashboardLink => ({ label, route: '/maintenance', query: { focus } });
const awaitingLink: DashboardLink = {
  label: 'Xem tất cả nhiệm vụ chờ xác nhận',
  route: '/missions',
  query: { focus: 'awaiting-me' },
};

function statusLabel(status: string): string {
  switch (status) {
    case 'Open': return 'Chờ xử lý';
    case 'Assigned': return 'Đã phân công';
    case 'InProgress': return 'Đang sửa chữa';
    case 'PendingVerification': return 'Chờ nghiệm thu';
    default: return '—';
  }
}

function ticketItem(ticket: MaintenanceTicket, now: number): DashboardItem {
  const late = overdue(ticket, now);
  const urgent = emergency(ticket);
  // Ưu tiên (Nghiêm trọng/Thông thường) tách cột riêng; trạng thái chỉ còn tiến độ xử lý.
  const status = late ? statusLabel(ticket.status) + ' · Quá hạn' : statusLabel(ticket.status);
  let tone: DashboardTone = ticket.status === 'PendingVerification' ? 'warning' : 'navy';
  if (late) tone = 'danger';
  return {
    id: ticket.id,
    title: ticket.ticketCode || 'Phiếu bảo trì',
    context: ticket.tower?.towerCode || ticket.span?.spanCode || '—',
    meta: formatVietnamDateTime(ticket.dueDate, '—'),
    priority: urgent ? 'Nghiêm trọng' : 'Thông thường',
    priorityTone: urgent ? 'danger' : 'neutral',
    status,
    tone,
    action: {
      route: ['/maintenance', ticket.id],
      label: ticket.status === 'PendingVerification' ? 'Xem nghiệm thu' : 'Cập nhật phiếu',
    },
  };
}

function technicianCharts(result: ReturnType<typeof ticketMetrics> | undefined): readonly DashboardChart[] {
  const deadlines = result?.deadlineBuckets;
  const statuses: readonly [string, string, number, DashboardTone][] = result ? [
    ['open', 'Chờ xử lý', result.open, 'neutral'],
    ['assigned', 'Đã phân công', result.assigned, 'navy'],
    ['working', 'Đang sửa chữa', result.working, 'navy'],
    ['verification', 'Chờ nghiệm thu', result.inReview, 'warning'],
  ] : [];
  return [
    {
      id: 'deadlines',
      label: 'Hạn xử lý phiếu đang mở',
      bars: deadlines?.map(({ id, label, count, tone }) => ({
        id, label, value: number.format(count), segments: [{ value: count, tone }],
      })) ?? [],
      detail: deadlines ? 'Phiếu đã phân công và đang sửa chữa' : 'Chưa đủ dữ liệu về hạn xử lý',
    },
    {
      id: 'ticket-status',
      label: 'Phiếu theo trạng thái thi công',
      bars: statuses.map(([id, label, count, tone]) => ({
        id, label, value: number.format(count), segments: [{ value: count, tone }],
      })),
      detail: 'Phiếu đang mở được giao cho bạn',
    },
  ];
}

@Component({
  selector: 'app-technician-home',
  imports: [UnifiedDashboardShell],
  templateUrl: './technician-home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TechnicianHome {
  private readonly maintenanceApi = inject(MaintenanceApi);
  private readonly auth = inject(Auth);
  private readonly missions = pollFieldMissions();
  private readonly tickets = pollResource(
    () => this.maintenanceApi.mine({ strictDashboard: true }).pipe(map((rows) => assignedTickets(rows, this.auth.user()?.id))),
    { errorMessage: 'Không thể tải đầy đủ phiếu bảo trì của bạn.' },
  );

  private readonly now = computed(() => this.tickets.loadedAt() ?? this.missions.loadedAt() ?? Date.now());
  private readonly metrics = computed(() => {
    const rows = this.tickets.error() ? undefined : this.tickets.value();
    return rows ? ticketMetrics(rows, this.now()) : undefined;
  });
  private readonly awaiting = computed(() => {
    const rows = this.missions.error() ? undefined : this.missions.value();
    const userId = this.auth.user()?.id?.toLowerCase();
    if (!rows || !userId) return null;
    const latest = this.missions.loadedAt() ?? this.now();
    const relevant = missionsAwaitingMyConfirmation(rows, userId, latest).filter((mission) =>
      mission.team?.some((member) => member.userId.toLowerCase() === userId &&
        member.assignmentRole.toUpperCase() === 'TECHNICIAN' &&
        member.status === 'Active' && member.responseStatus === 'PENDING'));
    return [...new Map(relevant.map((row) => [row.id, row])).values()];
  });

  protected readonly view = computed<DashboardView>(() => {
    const result = this.metrics();
    const awaiting = this.awaiting();
    const now = this.now();
    const ticketError = this.tickets.error() ?? undefined;
    const missionError = this.missions.error() ?? undefined;
    const times = [this.tickets.loadedAt(), this.missions.loadedAt()].filter((value): value is number => value !== null);
    const ticketLoading = this.tickets.loading();
    const urgent = result?.queue.filter(row => emergency(row) || overdue(row, now)) ?? [];
    const repair = result?.queue.filter(row => row.status === 'InProgress' || row.status === 'PendingVerification') ?? [];
    const tabs: readonly DashboardTab[] = [
      {
        id: 'urgent', label: 'Phiếu quá hạn & khẩn cấp',
        count: result?.overdue == null ? null : urgent.length, urgent: urgent.length > 0,
        rows: urgent.slice(0, 5).map(row => ticketItem(row, now)), error: ticketError, loading: ticketLoading,
        links: [maintenanceLink('Xem tất cả phiếu quá hạn và khẩn cấp', 'overdue-emergency')],
      },
      {
        id: 'repair', label: 'Thi công & chờ nghiệm thu', count: result ? repair.length : null,
        rows: repair.slice(0, 5).map(row => ticketItem(row, now)), error: ticketError, loading: ticketLoading,
        links: [maintenanceLink('Xem tất cả phiếu thi công và nghiệm thu', 'repair-verification')],
      },
    ];
    return {
      title: 'Tổng quan kỹ thuật viên',
      context: '',
      // Không còn tab danh sách chờ xác nhận: nút góc phải dẫn tới nhiệm vụ cần xác nhận.
      cta: missionActionLink('Yêu cầu xác nhận', awaiting?.map((mission) => mission.id) ?? [], { focus: 'awaiting-me' }),
      updatedAt: times.length ? Math.max(...times) : null,
      kpis: [
        {
          id: 'overdue', label: 'Phiếu bảo trì quá hạn', value: result?.overdue ?? null,
          detail: 'Đã phân công hoặc đang sửa chữa', tone: result?.overdue ? 'danger' : undefined,
          link: maintenanceLink('Xem phiếu quá hạn', 'overdue'),
        },
        {
          id: 'due-soon', label: 'Phiếu sắp đến hạn', value: result?.dueSoon ?? null,
          detail: 'Trong 48 giờ tới', tone: result?.dueSoon ? 'warning' : undefined,
          link: maintenanceLink('Xem phiếu sắp hạn', 'due-soon'),
        },
        {
          id: 'awaiting', label: 'Chờ tôi xác nhận bay', value: awaiting?.length ?? null,
          detail: 'Phân công kỹ thuật viên', link: awaitingLink,
        },
        {
          id: 'verification', label: 'Chờ nghiệm thu đóng phiếu', value: result?.inReview ?? null,
          detail: result?.openRework ? number.format(result.openRework) + ' phiếu cần bổ sung' : 'Phiếu đã gửi nghiệm thu',
          link: { label: 'Xem phiếu chờ nghiệm thu', route: '/maintenance', query: { status: 'PendingVerification' } },
        },
      ],
      charts: technicianCharts(result), tabs, defaultTab: 'urgent',
      errors: [ticketError, missionError].filter((error): error is string => !!error),
      loading: ticketLoading || this.missions.loading(),
    };
  });

  protected refresh(): void {
    this.tickets.refresh();
    this.missions.refresh();
  }
}
