import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, finalize } from 'rxjs';
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_TABLE_OPTIONS,
  AuditFilters,
  AuditPagination,
  AuditRecord,
} from '../../../../models/audit.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import {
  auditActionLabel,
  auditChangeSummary,
  auditTableLabel,
  mergeAuditPage,
  parseAuditValues,
} from '../../../../shared/utils/audit-presentation';
import { DEFAULT_PAGE_SIZE, formatVietnamDateTimeWithSeconds } from '../../../../shared/utils';
import { readBackendError } from '../../../../shared/errors/business-error-messages';
import { AuditApi } from '../../data-access/audit-api';
import { isSettingUpdate, settingUpdateSummary } from './audit-sla-change';

export interface FieldDiff {
  readonly key: string;
  readonly oldValue: string;
  readonly newValue: string;
  readonly status: 'added' | 'modified' | 'deleted' | 'unchanged';
}

@Component({
  selector: 'app-audit-log-viewer',
  imports: [ReactiveFormsModule, RouterLink, DataState, Pagination],
  templateUrl: './audit-log-viewer.html',
  styleUrl: './audit-log-viewer.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
})
export class AuditLogViewer {
  private readonly api = inject(AuditApi);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tableOptions = AUDIT_TABLE_OPTIONS.map((option) => option.value ? { ...option, label: auditTableLabel(option.value) } : option);
  protected readonly actionOptions = AUDIT_ACTION_OPTIONS.map((option) => option.value ? { ...option, label: auditActionLabel(option.value) } : option);

  protected readonly records = signal<readonly AuditRecord[]>([]);
  protected readonly pagination = signal<AuditPagination>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  });
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly selectedRecord = signal<AuditRecord | null>(null);

  protected readonly filterForm = this.fb.nonNullable.group({
    search: '',
    actionType: '',
    tableName: '',
  });

  protected readonly currentFilters = signal<AuditFilters>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    search: '',
    actionType: '',
    tableName: '',
  });

  protected readonly filteredRecords = computed(() => mergeAuditPage(this.records()));
  protected readonly actionLabel = auditActionLabel;
  protected readonly tableLabel = auditTableLabel;
  private readonly emergencySlaId = signal<string | null>(null);
  private slaLookupStarted = false;
  protected readonly changeSummary = (row: AuditRecord): string =>
    isSettingUpdate(row) ? settingUpdateSummary(row, this.emergencySlaId()) : auditChangeSummary(row);
  protected readonly formatTime = formatVietnamDateTimeWithSeconds;

  protected readonly currentDiff = computed<readonly FieldDiff[]>(() => {
    const item = this.selectedRecord();
    if (!item) return [];
    return this.parseDiff(item.oldValues, item.newValues);
  });

  constructor() {
    this.fetchLogs();
    this.setupRealtimeFilter();
  }

  private setupRealtimeFilter(): void {
    this.filterForm.valueChanges
      .pipe(
        debounceTime(250),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.applyFilters();
      });
  }

  protected fetchLogs(): void {
    this.loading.set(true);
    this.error.set('');

    this.api
      .list(this.currentFilters())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.records.set(result.items);
          this.pagination.set(result.pagination);
          this.lookupEmergencySlaId(result.items);
        },
        error: (err: unknown) => {
          this.records.set([]);
          const status = readBackendError(err).status;
          if (status === 401 || status === 403) {
            this.error.set('Không có quyền xem nhật ký hệ thống.');
            return;
          }
          this.error.set('Không thể tải nhật ký hệ thống. Vui lòng thử lại.');
        },
      });
  }

  private lookupEmergencySlaId(items: readonly AuditRecord[]): void {
    if (this.slaLookupStarted || !items.some(isSettingUpdate)) return;
    this.slaLookupStarted = true;
    // Lịch sử vẫn xem được khi chỉ phần nhận diện tham số không tải được.
    this.api.getEmergencySlaSettingId()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (id) => this.emergencySlaId.set(id),
        error: () => this.emergencySlaId.set(null),
      });
  }

  protected onSearchEnter(event: Event): void {
    event.preventDefault();
    this.applyFilters();
  }

  protected applyFilters(): void {
    const formVal = this.filterForm.getRawValue();
    this.currentFilters.update((prev) => ({
      ...prev,
      page: 1,
      search: formVal.search.trim(),
      actionType: formVal.actionType,
      tableName: formVal.tableName,
    }));
    this.fetchLogs();
  }

  protected resetFilters(): void {
    this.filterForm.reset({
      search: '',
      actionType: '',
      tableName: '',
    });
    this.currentFilters.set({
      page: 1,
      pageSize: this.currentFilters().pageSize,
      search: '',
      actionType: '',
      tableName: '',
    });
    this.fetchLogs();
  }

  protected onPageChange(page: number): void {
    if (page === this.currentFilters().page) return;
    this.currentFilters.update((prev) => ({ ...prev, page }));
    this.fetchLogs();
  }

  protected openDetail(record: AuditRecord): void {
    this.selectedRecord.set(record);
  }

  protected closeDetail(): void {
    this.selectedRecord.set(null);
  }

  protected onEscapeKey(): void {
    if (this.selectedRecord()) {
      this.closeDetail();
    }
  }

  protected exportCsv(): void {
    const items = this.filteredRecords();
    if (!items.length) return;

    const header = ['Thời gian (UTC+7)', 'Hành động', 'Đối tượng', 'Chi tiết thay đổi'];
    const rows = items.map((item) => [
      formatVietnamDateTimeWithSeconds(item.createdAt, '—'),
      auditActionLabel(item.actionType),
      auditTableLabel(item.tableName),
      auditChangeSummary(item, true),
    ]);
    const quote = (value: string): string => `"${value.replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nhat-ky-quan-tri.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }


  private parseDiff(oldVal: string | null, newVal: string | null): FieldDiff[] {
    const oldObj = parseAuditValues(oldVal);
    const newObj = parseAuditValues(newVal);

    const rawKeys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)])).sort();
    // Filter out internal null deletedAt artifacts
    const allKeys = rawKeys.filter((k) => {
      const lower = k.toLowerCase();
      if (lower === 'deletedat' && (!newObj[k] || newObj[k] === 'null')) return false;
      return true;
    });

    if (allKeys.length === 0) return [];

    return allKeys.map((key) => {
      const hasOld = Object.prototype.hasOwnProperty.call(oldObj, key);
      const hasNew = Object.prototype.hasOwnProperty.call(newObj, key);
      const vOld = hasOld ? this.formatValue(oldObj[key]) : '-';
      const vNew = hasNew ? this.formatValue(newObj[key]) : '-';

      let status: FieldDiff['status'] = 'unchanged';
      if (!hasOld && hasNew) status = 'added';
      else if (hasOld && !hasNew) status = 'deleted';
      else if (vOld !== vNew) status = 'modified';

      return { key, oldValue: vOld, newValue: vNew, status };
    });
  }

  private formatValue(val: unknown): string {
    if (val === null || val === undefined) return 'null';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }
}
