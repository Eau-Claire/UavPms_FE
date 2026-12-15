import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../../../core/auth/auth';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import {
  EntityLink,
  entityLinkTarget,
  type EntityLinkTarget,
} from '../../../../shared/components/entity-link/entity-link';
import { GIS_SEVERITY_LABELS } from '../../../../shared/gis/gis-style';
import { formatVietnamDate, formatVietnamDateTime } from '../../../../shared/utils';
import type { GisTabAnomalyItem, GisTabTicketItem } from '../../data-access/gis-api';
import type {
  GisDetailPanelView,
  GisLinePopover,
  GisMapTarget,
  GisSpanPopover,
  GisTowerPopover,
  GisWardDetail,
} from '../../data-access/gis-map-view';

const PANEL_LABELS: Readonly<Record<GisDetailPanelView['kind'], string>> = {
  tower: 'Thông tin vị trí cột',
  span: 'Thông tin khoảng cột',
  line: 'Thông tin đường dây',
  ward: 'Thông tin khu vực',
};

const TICKET_STATUS_LABELS: Readonly<Record<string, string>> = {
  Open: 'Mới tạo',
  Assigned: 'Đã giao',
  InProgress: 'Đang xử lý',
  PendingVerification: 'Chờ nghiệm thu',
  Closed: 'Đã đóng',
  Resolved: 'Đã xử lý',
  Cancelled: 'Đã hủy',
};

const ANOMALY_STATUS_LABELS: Readonly<Record<string, string>> = {
  Pending: 'Chờ thẩm định',
  InReview: 'Đang thẩm định',
  Confirmed: 'Đã xác nhận',
  Resolved: 'Đã khắc phục',
  Rejected: 'Đã từ chối',
  Dismissed: 'Đã bỏ qua',
};

const RESOLVED_ANOMALY_STATUSES = new Set(['resolved', 'closed', 'rejected', 'dismissed']);
const RESOLVED_TICKET_STATUSES = new Set(['closed', 'resolved', 'completed', 'cancelled', 'canceled']);

const RESOLVED_ANOMALY_LABELS: Readonly<Record<string, string>> = {
  resolved: '✓ Đã khắc phục',
  closed: '✓ Đã khắc phục',
  rejected: '✓ Đã từ chối',
  dismissed: '✓ Đã bỏ qua',
};

const RESOLVED_TICKET_LABELS: Readonly<Record<string, string>> = {
  closed: '✓ Đã đóng',
  resolved: '✓ Đã xử lý',
  completed: '✓ Đã xử lý',
  cancelled: '✓ Đã hủy',
  canceled: '✓ Đã hủy',
};

function normalizeStatus(status: string): string {
  return status.trim().toLowerCase();
}

function toTimestamp(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isCriticalPriority(priority: string): boolean {
  const normalized = normalizeStatus(priority);
  return normalized === 'emergency' || normalized === 'critical';
}

function compareAnomaliesOpen(a: GisTabAnomalyItem, b: GisTabAnomalyItem): number {
  if (a.isEmergency !== b.isEmergency) return a.isEmergency ? -1 : 1;
  return toTimestamp(b.detectedAt) - toTimestamp(a.detectedAt);
}

function compareAnomaliesResolved(a: GisTabAnomalyItem, b: GisTabAnomalyItem): number {
  return toTimestamp(b.detectedAt) - toTimestamp(a.detectedAt);
}

function compareTicketsOpen(a: GisTabTicketItem, b: GisTabTicketItem): number {
  const aCritical = isCriticalPriority(a.priority);
  const bCritical = isCriticalPriority(b.priority);
  if (aCritical !== bCritical) return aCritical ? -1 : 1;
  return toTimestamp(b.createdAt) - toTimestamp(a.createdAt);
}

function compareTicketsResolved(a: GisTabTicketItem, b: GisTabTicketItem): number {
  return toTimestamp(b.createdAt) - toTimestamp(a.createdAt);
}

/**
 * FE-REQ-210-ux-ui-wave-1a — Right Panel 2 Tab trên /gis (thay popover nổi).
 * Tab 1: Thông tin địa lý & kỹ thuật; Tab 2: Khiếm khuyết & Bảo trì (lazy-load).
 */
@Component({
  selector: 'app-gis-detail-panel',
  imports: [EntityLink, NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gis-detail-panel.html',
  styleUrl: './gis-detail-panel.scss',
})
export class GisDetailPanel {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly view = input.required<GisDetailPanelView>();
  readonly canGoBack = input(false);
  readonly categoryReady = input(true);
  readonly activeTab = input<'info' | 'issues'>('info');
  readonly wardDroneCount = input<number | null>(null);
  readonly wardDroneLoading = input(false);
  readonly wardDroneError = input('');
  readonly tab2Loading = input(false);
  readonly tab2Error = input('');
  readonly tab2Notice = input('');
  readonly anomalies = input<readonly GisTabAnomalyItem[]>([]);
  readonly tickets = input<readonly GisTabTicketItem[]>([]);

  readonly closed = output<void>();
  readonly goBack = output<void>();
  readonly tabChange = output<'info' | 'issues'>();
  readonly navigateTarget = output<GisMapTarget>();
  readonly openingDetail = output<void>();
  readonly retryTab2 = output<void>();

  protected readonly severityLabels = GIS_SEVERITY_LABELS;
  protected readonly panelLabel = computed(() => PANEL_LABELS[this.view().kind]);
  protected readonly level = computed(() => this.view().level);
  private readonly expandedSections = signal<Readonly<Record<string, boolean>>>({});
  private readonly resolvedExpanded = signal<Readonly<Record<string, boolean>>>({});

  protected readonly openAnomalies = computed<readonly GisTabAnomalyItem[]>(() =>
    this.anomalies()
      .filter((item) => !RESOLVED_ANOMALY_STATUSES.has(normalizeStatus(item.status)))
      .sort(compareAnomaliesOpen),
  );

  protected readonly resolvedAnomalies = computed<readonly GisTabAnomalyItem[]>(() =>
    this.anomalies()
      .filter((item) => RESOLVED_ANOMALY_STATUSES.has(normalizeStatus(item.status)))
      .sort(compareAnomaliesResolved),
  );

  protected readonly openTickets = computed<readonly GisTabTicketItem[]>(() =>
    this.tickets()
      .filter((ticket) => !RESOLVED_TICKET_STATUSES.has(normalizeStatus(ticket.status)))
      .sort(compareTicketsOpen),
  );

  protected readonly resolvedTickets = computed<readonly GisTabTicketItem[]>(() =>
    this.tickets()
      .filter((ticket) => RESOLVED_TICKET_STATUSES.has(normalizeStatus(ticket.status)))
      .sort(compareTicketsResolved),
  );

  protected readonly tower = computed<GisTowerPopover | null>(() => {
    const view = this.view();
    return view.kind === 'tower' ? view : null;
  });

  protected readonly span = computed<GisSpanPopover | null>(() => {
    const view = this.view();
    return view.kind === 'span' ? view : null;
  });

  protected readonly line = computed<GisLinePopover | null>(() => {
    const view = this.view();
    return view.kind === 'line' ? view : null;
  });

  protected readonly ward = computed<GisWardDetail | null>(() => {
    const view = this.view();
    return view.kind === 'ward' ? view : null;
  });

  protected readonly canOpenLines = computed(
    () =>
      Boolean(this.line()) &&
      canAccess(this.auth.user()?.role, ROUTE_ROLES.lineManagement),
  );

  protected readonly canCreateFieldReport = computed(() => {
    const kind = this.view().kind;
    if (kind !== 'tower' && kind !== 'span') return false;
    return canAccess(this.auth.user()?.role, ROUTE_ROLES.fieldReportCreate);
  });

  protected readonly detailButtonLabel = computed(() => {
    const kind = this.view().kind;
    if (kind === 'tower') return 'Chi tiết cột';
    if (kind === 'span') return 'Chi tiết khoảng cột';
    if (kind === 'ward') return 'Chi tiết khu vực';
    return 'Chi tiết đường dây';
  });

  protected readonly canOpenDetail = computed(() => {
    const kind = this.view().kind;
    if (kind === 'tower' || kind === 'span' || kind === 'ward') return true;
    return this.canOpenLines();
  });

  protected openFieldReport(): void {
    const view = this.view();
    if (!this.canCreateFieldReport()) return;
    if (view.kind === 'tower') {
      const queryParams: Record<string, string> = { assetType: 'Tower', towerId: view.id };
      if (view.placeId) queryParams['regionId'] = view.placeId;
      if (view.lineId) queryParams['lineId'] = view.lineId;
      this.openingDetail.emit();
      void this.router.navigate(['/field-reports/new'], { queryParams });
      return;
    }
    if (view.kind === 'span') {
      const queryParams: Record<string, string> = { assetType: 'Span', spanId: view.id };
      if (view.regionId) queryParams['regionId'] = view.regionId;
      if (view.lineId) queryParams['lineId'] = view.lineId;
      this.openingDetail.emit();
      void this.router.navigate(['/field-reports/new'], { queryParams });
    }
  }

  protected openDetail(): void {
    const view = this.view();
    if (view.kind === 'tower') {
      this.openingDetail.emit();
      void this.router.navigate(['/towers', view.id]);
      return;
    }
    if (view.kind === 'span') {
      this.openingDetail.emit();
      void this.router.navigate(['/spans', view.id]);
      return;
    }
    if (view.kind === 'ward') {
      this.openingDetail.emit();
      void this.router.navigate(['/admin/regions', view.id]);
      return;
    }
    if (!this.canOpenLines()) return;
    this.openingDetail.emit();
    void this.router.navigate(['/lines', view.id], {});
  }

  protected isSectionOpen(section: string): boolean {
    return Boolean(this.expandedSections()[this.sectionKey(section)]);
  }

  protected toggleSection(section: string): void {
    const key = this.sectionKey(section);
    this.expandedSections.update((state) => ({ ...state, [key]: !state[key] }));
  }

  protected isResolvedOpen(group: 'anomalies' | 'tickets'): boolean {
    return Boolean(this.resolvedExpanded()[this.sectionKey(group)]);
  }

  protected toggleResolved(group: 'anomalies' | 'tickets'): void {
    const key = this.sectionKey(group);
    this.resolvedExpanded.update((state) => ({ ...state, [key]: !state[key] }));
  }

  protected selectTarget(kind: GisMapTarget['kind'], id: string | null | undefined): void {
    if (id) this.navigateTarget.emit({ kind, id });
  }

  protected anomalyLink(id: string): EntityLinkTarget | null {
    return this.authorizedLink('anomaly', id);
  }

  protected ticketLink(id: string): EntityLinkTarget | null {
    return this.authorizedLink('ticket', id);
  }

  private authorizedLink(type: 'anomaly' | 'ticket', id: string): EntityLinkTarget | null {
    const target = entityLinkTarget(type, id);
    if (!target) return null;
    if (target.access && !canAccess(this.auth.user()?.role, target.access)) return null;
    return target;
  }

  private sectionKey(section: string): string {
    const view = this.view();
    return `${view.kind}:${view.id}:${section}`;
  }

  protected anomalyStatusText(status: string): string {
    return ANOMALY_STATUS_LABELS[status] || status || '—';
  }

  protected resolvedAnomalyStatusText(status: string): string {
    const key = normalizeStatus(status);
    return RESOLVED_ANOMALY_LABELS[key] ?? `✓ ${this.anomalyStatusText(status)}`;
  }

  protected ticketStatusText(status: string): string {
    return TICKET_STATUS_LABELS[status] || status || '—';
  }

  protected resolvedTicketStatusText(status: string): string {
    const key = normalizeStatus(status);
    return RESOLVED_TICKET_LABELS[key] ?? `✓ ${this.ticketStatusText(status)}`;
  }

  protected isCriticalTicketPriority(priority: string): boolean {
    return isCriticalPriority(priority);
  }

  protected ticketPriorityText(priority: string): string {
    if (priority === 'Emergency' || priority === 'Critical') return 'Nghiêm trọng';
    if (priority === 'High' || priority === 'Medium' || priority === 'Low' || priority === 'Normal') {
      return 'Thông thường';
    }
    return priority || '—';
  }

  protected formatDateTime(value?: string): string {
    if (!value) return '—';
    return formatVietnamDateTime(value) || '—';
  }

  protected formatDateOnly(value?: string): string {
    if (!value) return '—';
    return formatVietnamDate(value) || '—';
  }

  focus(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.gis-detail-panel')?.focus();
  }
}
