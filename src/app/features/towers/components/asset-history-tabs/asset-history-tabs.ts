import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AnomalyValidationStatus,
  PaginationMeta,
  TowerAnomaly,
  TowerMaintenanceRecord,
} from '../../../../models/assets.models';
import { DateInput } from '../../../../shared/components/date-input/date-input';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { defectCategoryLabel, priorityColorClass, statusColorClass } from '../../../../shared/status/status';
import { DEFAULT_PAGE_SIZE, formatVietnamDate, formatVietnamDateTime } from '../../../../shared/utils';
import {
  ANOMALY_STATUSES,
  anomalyStatusLabel,
  ticketPriorityLabel,
  ticketStatusLabel,
} from '../../data-access/tower-labels';
import { resolveTowerAnomalySeverity } from '../../data-access/towers-api';

export type AssetHistoryTab = 'anomalies' | 'maintenance';

const RESOLVED_ANOMALY_STATUSES = new Set(['resolved', 'rejected']);
const RESOLVED_TICKET_STATUSES = new Set(['closed', 'cancelled', 'canceled']);

function isResolvedAnomaly(status: string): boolean {
  return RESOLVED_ANOMALY_STATUSES.has(status.trim().toLowerCase());
}

function isResolvedTicket(status: string): boolean {
  return RESOLVED_TICKET_STATUSES.has(status.trim().toLowerCase());
}

/**
 * FE-REQ-246 FR-002 — Khối 2 tab "Khiếm khuyết" và "Lịch sử bảo trì" tái dùng theo cấu trúc EVN.
 */
@Component({
  selector: 'app-asset-history-tabs',
  imports: [RouterLink, DateInput, Pagination],
  templateUrl: './asset-history-tabs.html',
  styleUrl: './asset-history-tabs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssetHistoryTabs {
  readonly assetLabel = input.required<string>();
  readonly anomalies = input<readonly TowerAnomaly[]>([]);
  readonly maintenanceHistory = input<readonly TowerMaintenanceRecord[]>([]);
  readonly anomaliesPagination = input.required<PaginationMeta>();
  readonly maintenancePagination = input.required<PaginationMeta>();
  readonly loading = input(false);
  readonly filterError = input('');
  readonly activeTab = input<AssetHistoryTab>('anomalies');
  readonly pageSize = input(DEFAULT_PAGE_SIZE);
  readonly validationStatus = input<AnomalyValidationStatus | ''>('');
  readonly fromDate = input('');
  readonly toDate = input('');
  readonly dateRangeInvalid = input(false);
  readonly canReview = input(false);
  readonly canOpenTicket = input(false);

  readonly tabChange = output<AssetHistoryTab>();
  readonly validationStatusChange = output<AnomalyValidationStatus | ''>();
  readonly fromDateChange = output<string>();
  readonly toDateChange = output<string>();
  readonly resetFilters = output<void>();
  readonly refresh = output<void>();
  readonly anomalyPageChange = output<number>();
  readonly maintenancePageChange = output<number>();

  protected readonly statuses = ANOMALY_STATUSES;
  protected readonly anomalyStatusLabel = anomalyStatusLabel;
  protected readonly ticketStatusLabel = ticketStatusLabel;
  protected readonly ticketPriorityLabel = ticketPriorityLabel;
  protected readonly statusColorClass = statusColorClass;
  protected readonly priorityColorClass = priorityColorClass;
  protected readonly anomalySeverity = resolveTowerAnomalySeverity;
  protected readonly formatDate = formatVietnamDate;
  protected readonly formatDateTime = formatVietnamDateTime;

  protected readonly historySearch = signal('');

  protected readonly hasActiveFilters = computed(() =>
    Boolean(
      this.historySearch().trim() ||
        this.validationStatus() ||
        this.fromDate().trim() ||
        this.toDate().trim(),
    ),
  );

  protected readonly displayedAnomalies = computed<readonly TowerAnomaly[]>(() => {
    const q = this.historySearch().trim().toLowerCase();
    const filtered = q
      ? this.anomalies().filter(
          (a) =>
            (a.categoryName && a.categoryName.toLowerCase().includes(q)) ||
            (a.categoryCode && a.categoryCode.toLowerCase().includes(q)) ||
            (a.validatedByName && a.validatedByName.toLowerCase().includes(q)),
        )
      : [...this.anomalies()];

    return [...filtered].sort((a, b) => {
      const aResolved = isResolvedAnomaly(a.validationStatus) ? 1 : 0;
      const bResolved = isResolvedAnomaly(b.validationStatus) ? 1 : 0;
      return aResolved - bResolved;
    });
  });

  protected readonly displayedMaintenance = computed<readonly TowerMaintenanceRecord[]>(() => {
    const q = this.historySearch().trim().toLowerCase();
    const filtered = q
      ? this.maintenanceHistory().filter(
          (m) =>
            (m.ticketCode && m.ticketCode.toLowerCase().includes(q)) ||
            (m.description && m.description.toLowerCase().includes(q)) ||
            (m.status && m.status.toLowerCase().includes(q)),
        )
      : [...this.maintenanceHistory()];

    return [...filtered].sort((a, b) => {
      const aResolved = isResolvedTicket(a.status) ? 1 : 0;
      const bResolved = isResolvedTicket(b.status) ? 1 : 0;
      return aResolved - bResolved;
    });
  });

  protected readonly isAnomalyResolved = isResolvedAnomaly;
  protected readonly isTicketResolved = isResolvedTicket;

  protected resolvedAnomalyLabel(status: string): string {
    return status.trim().toLowerCase() === 'rejected' ? '✓ Đã từ chối' : '✓ Đã khắc phục';
  }

  protected resolvedTicketLabel(status: string): string {
    const normalized = status.trim().toLowerCase();
    return normalized === 'cancelled' || normalized === 'canceled' ? '✓ Đã hủy' : '✓ Đã đóng';
  }

  protected anomalyReviewerName(anomaly: TowerAnomaly): string {
    if (anomaly.validationStatus === 'Pending' || anomaly.validationStatus === 'InReview') {
      return '—';
    }
    return anomaly.validatedByName?.trim() || '—';
  }

  protected anomalyCategoryLabel(anomaly: TowerAnomaly): string {
    return defectCategoryLabel(anomaly.categoryName, anomaly.categoryCode);
  }

  protected cleanTicketDescription(description?: string | null): string {
    const cleaned = (description ?? '').replace(/\[AI\s*Review\]\s*[-:–]?\s*/gi, '').trim();
    return cleaned || '—';
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.historySearch.set(target?.value ?? '');
  }

  protected onStatusChange(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.validationStatusChange.emit((target?.value ?? '') as AnomalyValidationStatus | '');
  }

  protected onResetClick(): void {
    this.historySearch.set('');
    this.resetFilters.emit();
  }

  protected selectTab(tab: AssetHistoryTab): void {
    if (this.activeTab() === tab) return;
    this.tabChange.emit(tab);
  }

  protected onTabKeydown(
    event: KeyboardEvent,
    anomaliesTab: HTMLElement,
    maintenanceTab: HTMLElement,
  ): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next: AssetHistoryTab = this.activeTab() === 'anomalies' ? 'maintenance' : 'anomalies';
    this.selectTab(next);
    (next === 'anomalies' ? anomaliesTab : maintenanceTab).focus();
  }
}
