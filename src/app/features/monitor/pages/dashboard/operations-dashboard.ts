import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, Subscription, auditTime, forkJoin, map } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { isAdminRole, isManagerRole } from '../../../../core/auth/roles';
import { RealtimeRefreshService } from '../../../../core/services/realtime-refresh.service';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import {
  DashboardRow, IncompleteDashboardData, OperationsDashboardApi,
} from '../../data-access/operations-dashboard-api';
import {
  bySeverityAndAge, closingRatio, hasSeverity, isEmergency, numberLabel, OPEN_DEFECT,
  percent, progress, progressTotals, rowRegion, stillReady, textOf,
} from '../../data-access/operations-dashboard-metrics';
import { presentDashboardAudit } from '../../data-access/operations-dashboard-audit';
import type { AuditRecord } from '../../../../models/audit.models';
import { formatVietnamDateTime } from '../../../../shared/utils';
import { auditActionLabel, auditChangeSummary, auditTableLabel } from '../../../../shared/utils/audit-presentation';

const LABELS = {
  projects: 'đợt kiểm tra',
  assessments: 'kiểm tra tiền bay',
  missions: 'nhiệm vụ',
  defects: 'khiếm khuyết',
  tickets: 'phiếu bảo trì',
} as const;

type Source = keyof typeof LABELS;
interface Load<T> { readonly loading: boolean; readonly data: T | null; readonly error: string }
const pending = <T>(): Load<T> => ({ loading: true, data: null, error: '' });
const failure = (error: unknown, label: string) => error instanceof IncompleteDashboardData
  ? 'Chưa đủ dữ liệu ' + label + ' để tính chính xác.'
  : describeHttpError(error, 'Không thể tải ' + label + '.');

function groupRows(rows: readonly DashboardRow[], key: (row: DashboardRow) => string) {
  const groups = new Map<string, DashboardRow[]>();
  for (const row of rows) {
    const id = key(row);
    const items = groups.get(id);
    if (items) items.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

const MISSION_BUCKETS = [
  { label: 'Đang triển khai', statuses: ['InProgress'] },
  { label: 'Chờ tiếp nhận', statuses: ['PendingAcceptance'] },
  { label: 'Tạm hoãn / Hủy', statuses: ['Postponed', 'Cancelled'] },
];
const TICKET_BUCKETS = [
  { label: 'Chưa vào thi công', statuses: ['Open', 'Assigned'] },
  { label: 'Đang thi công', statuses: ['InProgress'] },
  { label: 'Chờ nghiệm thu', statuses: ['PendingVerification'] },
];

function counts(rows: DashboardRow[] | null, buckets: typeof MISSION_BUCKETS) {
  const complete = rows !== null && rows.every((row) => Boolean(textOf(row, 'status')));
  return buckets.map(({ label, statuses }) => ({
    label,
    value: complete ? rows.filter((row) => statuses.includes(textOf(row, 'status'))).length : null,
  }));
}

@Component({
  selector: 'app-operations-dashboard',
  imports: [RouterLink],
  templateUrl: './operations-dashboard.html',
  styleUrl: './operations-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperationsDashboard {
  private readonly api = inject(OperationsDashboardApi);
  private readonly user = inject(Auth).user();
  private readonly destroy = inject(DestroyRef);
  private readonly refreshBus = inject(RealtimeRefreshService);
  private readonly subscriptions = new Map<string, Subscription>();

  protected readonly admin = isAdminRole(this.user?.role);
  protected readonly regions = signal<Load<DashboardRow[]>>(pending());
  protected readonly region = signal('');
  protected readonly project = signal('');
  protected readonly view = signal<'queue' | 'audit'>('queue');
  protected readonly read = textOf;
  protected readonly number = numberLabel;
  protected readonly percent = percent;
  protected readonly auditAction = auditActionLabel;
  protected readonly auditTable = auditTableLabel;
  protected readonly auditSummary = auditChangeSummary;
  protected readonly auditTime = formatVietnamDateTime;
  protected readonly now = signal(Date.now());
  protected readonly source = signal<Record<Source, Load<DashboardRow[]>>>({
    projects: pending(), assessments: pending(), missions: pending(), defects: pending(), tickets: pending(),
  });
  protected readonly audit = signal<Load<{ items: readonly AuditRecord[]; pages: number }>>(pending());
  protected readonly auditPage = signal(1);
  protected readonly projectTowers = signal<Load<DashboardRow[]>>(pending());

  protected readonly activeProjects = computed(() => this.regionRows('projects')?.filter((row) => row['status'] === 'Active') ?? null);
  protected readonly missionCounts = computed(() => counts(this.regionRows('missions'), MISSION_BUCKETS));
  protected readonly ticketCounts = computed(() => counts(this.regionRows('tickets'), TICKET_BUCKETS));
  protected readonly ready = computed(() => {
    const rows = this.regionRows('assessments');
    return rows === null ? null : stillReady(rows, this.now());
  });
  protected readonly emergencies = computed(() => {
    const rows = this.regionRows('defects');
    if (rows === null || rows.some((row) => !textOf(row, 'validationStatus'))) return null;
    const open = rows.filter((row) => OPEN_DEFECT.has(textOf(row, 'validationStatus')));
    return open.every(hasSeverity) ? open.filter(isEmergency).sort(bySeverityAndAge) : null;
  });

  protected readonly cards = computed(() => {
    const projects = this.activeProjects();
    const tickets = this.regionRows('tickets');
    const missions = this.missionCounts();
    return [
      { key: 'progress', source: 'projects' as const, label: 'Tiến độ đợt kiểm tra', value: percent(projects ? progress(projects) : null), hint: 'Vị trí đã kiểm tra / phạm vi các đợt đang triển khai', path: '/projects' },
      { key: 'readiness', source: 'assessments' as const, label: 'Sẵn sàng lập nhiệm vụ', value: numberLabel(this.ready()?.length), hint: 'Hồ sơ tiền bay đạt và còn hiệu lực', path: '/pre-mission' },
      { key: 'missions', source: 'missions' as const, label: 'Nhiệm vụ đang triển khai', value: numberLabel(missions[0].value), hint: 'Chờ tiếp nhận: ' + numberLabel(missions[1].value) + ' · Hoãn/Hủy: ' + numberLabel(missions[2].value), path: '/missions' },
      { key: 'defects', source: 'defects' as const, label: 'Khiếm khuyết khẩn chưa xử lý', value: numberLabel(this.emergencies()?.length), hint: 'Chờ thẩm định hoặc đã xác nhận, chưa xử lý xong', path: '/ai-review' },
      { key: 'closure', source: 'tickets' as const, label: 'Tỷ lệ đóng phiếu', value: percent(tickets ? closingRatio(tickets, this.now()) : null), hint: 'Phiếu tạo trong 30 ngày gần nhất, không tính phiếu hủy', path: '/maintenance' },
    ];
  });

  protected readonly priority = computed(() => [
    { label: 'Khiếm khuyết khẩn', value: this.emergencies()?.length, tone: 'danger' },
    { label: 'Phiếu quá hạn', value: this.overdue(), tone: 'danger' },
    { label: 'Sẵn sàng lập nhiệm vụ', value: this.ready()?.length, tone: 'warning' },
  ]);

  protected readonly chartProgress = computed(() => {
    if (!this.admin) return this.lineProgress();
    const projects = this.activeProjects();
    if (projects === null) return [];
    const groups = groupRows(projects, (row) => textOf(row, 'regionId'));
    const regionNames = new Map(this.regions().data?.map((row) => [textOf(row, 'id'), textOf(row, 'name')]));
    return [...groups].map(([id, rows]) => {
      const totals = progressTotals(rows);
      const detail = totals ? numberLabel(totals.inspected) + '/' + numberLabel(totals.scope)
        + ' cột · ' + numberLabel(rows.length) + ' đợt' : '';
      return {
        label: regionNames.get(id) || textOf(rows[0], 'regionName') || 'Khu vực chưa xác định',
        value: totals?.value ?? null,
        detail,
      };
    }).sort((a, b) => (a.value ?? Infinity) - (b.value ?? Infinity) || a.label.localeCompare(b.label, 'vi'));
  });

  protected readonly queue = computed(() => [
    ...(this.emergencies() ?? []).slice(0, 7).map((row) => ({
      path: '/ai-review', id: textOf(row, 'id'), label: textOf(row, 'categoryName') || 'Khiếm khuyết', state: 'Khẩn cấp', tone: 'danger',
    })),
    ...(this.ready() ?? []).slice(0, 7).map((row) => ({
      path: '/pre-mission', id: textOf(row, 'id'), label: textOf(row, 'assessmentCode') || 'Kiểm tra tiền bay', state: 'Sẵn sàng lập nhiệm vụ', tone: 'info',
    })),
    ...(this.activeProjects() ?? []).slice(0, 7).map((row) => ({
      path: '/projects', id: textOf(row, 'id'), label: textOf(row, 'name') || textOf(row, 'projectCode') || 'Đợt kiểm tra', state: 'Đang triển khai', tone: 'info',
    })),
  ].slice(0, 7));

  constructor() {
    this.destroy.onDestroy(() => this.subscriptions.forEach((sub) => sub.unsubscribe()));
    if (!isManagerRole(this.user?.role)) return;
    this.loadScope();
    if (this.admin) this.refresh();
    this.subscriptions.set('realtime', this.refreshBus.events$.pipe(auditTime(300)).subscribe(() => {
      if (this.admin || this.regions().data) this.reloadDashboard();
    }));
  }

  protected loadScope() {
    const areas = this.api.all('/regions').pipe(map((rows) => rows.filter((row) =>
      ['Ward', 'Commune'].includes(textOf(row, 'type')) && row['isActive'] === true,
    )));
    const userId = this.user?.id;
    if (!this.admin && !userId) return;
    const data = this.admin ? areas : forkJoin([areas, this.api.scopes(userId ?? '')]).pipe(
      map(([rows, scopes]) => {
        const ids = new Set(scopes.map((row) => textOf(row, 'regionId')));
        return rows.filter((row) => ids.has(textOf(row, 'id')));
      }),
    );
    this.clearProject();
    this.regions.set(pending());
    if (!this.admin) {
      for (const key of Object.keys(LABELS) as Source[]) this.subscriptions.get(key)?.unsubscribe();
      this.source.set({ projects: pending(), assessments: pending(), missions: pending(), defects: pending(), tickets: pending() });
    }
    this.fetch('regions', data, (state) => {
      this.regions.set(state);
      if (!state.data) {
        if (state.error && !this.admin) this.refresh();
        return;
      }
      if (!state.data.some((row) => row['id'] === this.region())) this.region.set('');
      if (!this.admin) this.refresh();
    }, 'phạm vi khu vực');
  }

  protected changeRegion(value: string) {
    if (value && !this.regions().data?.some((row) => row['id'] === value)) return;
    this.region.set(value);
    this.clearProject();
    this.refresh();
  }

  protected reloadDashboard() {
    if (this.admin) this.refresh();
    else this.loadScope();
  }

  private refresh() {
    this.now.set(Date.now());
    for (const key of Object.keys(LABELS) as Source[]) this.reload(key);
  }

  protected reload(key: Source) {
    const selected = this.region();
    const set = (state: Load<DashboardRow[]>) => this.source.update((sources) => ({ ...sources, [key]: state }));
    if (!this.admin && !this.regions().data?.length) {
      set({ loading: false, data: null, error: '' });
      return;
    }
    set(pending());
    this.fetch(key, this.request(key, selected), set, LABELS[key]);
  }

  private request(key: Source, regionId: string) {
    switch (key) {
      case 'projects':
        return this.api.all('/projects', regionId ? { status: 'Active', regionId } : { status: 'Active' });
      case 'assessments':
        return this.api.all('/pre-mission-assessments', { status: 'Ready' });
      case 'missions':
        return this.api.all('/missions');
      case 'defects':
        return forkJoin([
          this.api.all('/anomalies/pending', {}, 'pageIndex'),
          this.api.all('/anomalies', { status: 'Confirmed' }, 'pageIndex'),
        ]).pipe(map(([pendingItems, confirmed]) => {
          const deduped = new Map<string, DashboardRow>();
          for (const row of [...pendingItems, ...confirmed]) deduped.set(textOf(row, 'id'), row);
          return [...deduped.values()];
        }));
      case 'tickets':
        return this.api.all('/maintenance/tickets');
    }
  }

  private fetch<T>(key: string, stream: Observable<T>, apply: (state: Load<T>) => void, label: string) {
    this.subscriptions.get(key)?.unsubscribe();
    this.subscriptions.set(key, stream.subscribe({
      next: (data) => apply({ data, loading: false, error: '' }),
      error: (err: unknown) => apply({ data: null, loading: false, error: failure(err, label) }),
    }));
  }

  private regionRows(key: Source): DashboardRow[] | null {
    const rows = this.source()[key].data;
    const selected = this.region();
    if (rows === null || (this.admin && !selected)) return rows;
    const allowed = new Set(this.regions().data?.map((row) => textOf(row, 'id')));
    if (!allowed.size || (selected && !allowed.has(selected))) return null;
    const missions = new Map(this.source().missions.data?.map((row) => [textOf(row, 'id'), textOf(row, 'regionId')]));
    const scoped: DashboardRow[] = [];
    // "Tất cả" means the Manager's direct regions, not the whole API cohort.
    for (const row of rows) {
      const id = rowRegion(row, missions, key === 'tickets');
      if (!id) return null;
      if (allowed.has(id) && (!selected || selected === id)) scoped.push(row);
    }
    return scoped;
  }

  private overdue() {
    const rows = this.regionRows('tickets');
    if (rows === null) return null;
    const active = rows.filter((row) => ['Assigned', 'InProgress'].includes(textOf(row, 'status')));
    if (active.some((row) => !Number.isFinite(Date.parse(textOf(row, 'dueDate'))))) return null;
    return active.filter((row) => Date.parse(textOf(row, 'dueDate')) < this.now()).length;
  }

  private clearProject() {
    this.subscriptions.get('project-detail')?.unsubscribe();
    this.project.set('');
    this.projectTowers.set(pending());
  }

  protected selectProject(id: string) {
    this.clearProject();
    if (!id || !this.activeProjects()?.some((row) => row['id'] === id)) return;
    this.project.set(id);
    this.fetch('project-detail', this.api.projectTowers(id), (state) => this.projectTowers.set(state), 'vị trí cột trong đợt');
  }

  private lineProgress() {
    const towers = this.projectTowers().data;
    if (towers === null || !this.activeProjects()?.some((row) => row['id'] === this.project())) return [];
    return [...groupRows(towers, (row) => textOf(row, 'transmissionLineId'))].map(([line, rows]) => ({
      label: textOf(rows[0], 'transmissionLineCode') || 'Chưa xác định đường dây',
      detail: '',
      value: line && rows.every((row) => typeof row['isInspected'] === 'boolean')
        ? 100 * rows.filter((row) => row['isInspected'] === true).length / rows.length
        : null,
    }));
  }

  protected setView(view: 'queue' | 'audit') {
    if (view === 'audit' && !this.admin) return;
    this.view.set(view);
    if (view === 'audit' && !this.audit().data) this.loadAudit(1);
  }

  protected loadAudit(page: number) {
    if (!this.admin || page < 1) return;
    this.auditPage.set(page);
    this.audit.set(pending());
    const listing = this.api.audit(page).pipe(map(({ items, pages }) => ({
      items: presentDashboardAudit(items), pages,
    })));
    this.fetch('audit', listing, (state) => this.audit.set(state), 'nhật ký quản trị');
  }

  protected relative(value: number | null, bars: readonly { value: number | null }[]) {
    const max = Math.max(1, ...bars.map((bar) => bar.value ?? 0));
    return value === null ? 0 : 100 * value / max;
  }
}
