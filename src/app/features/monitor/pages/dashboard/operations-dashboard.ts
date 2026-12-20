import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Observable, Subscription, auditTime, catchError, forkJoin, from, map, mergeMap, of, switchMap, throwError, toArray } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { isAdminRole, isManagerRole } from '../../../../core/auth/roles';
import { RealtimeRefreshService } from '../../../../core/services/realtime-refresh.service';
import { describeHttpError, readBackendError } from '../../../../shared/errors/business-error-messages';
import { asRecord, formatVietnamDateTime } from '../../../../shared/utils';
import { priorityLabel } from '../../../../shared/status/status';
import { UnifiedDashboardShell } from '../../components/unified-dashboard-shell/unified-dashboard-shell';
import type { DashboardChart, DashboardItem, DashboardKpi, DashboardTab, DashboardView } from '../../components/unified-dashboard-shell/unified-dashboard-shell';
import { DashboardRow, IncompleteDashboardData, OperationsDashboardApi } from '../../data-access/operations-dashboard-api';
import {
  checkInLateCandidate, DAY, dateOf, lacksAcceptance, lacksCheckIn, numberLabel, pendingDispatch, percent,
  progressTotals, rowRegion, stillReady, textOf, ticketCohorts, todayMissions, unticketedEmergencies,
} from '../../data-access/operations-dashboard-metrics';

const LABELS = {
  projects: 'đợt kiểm tra',
  assessments: 'kiểm tra tiền bay',
  missions: 'nhiệm vụ',
  defects: 'khiếm khuyết',
  tickets: 'phiếu bảo trì',
} as const;
type Source = keyof typeof LABELS;
interface Load<T> { readonly loading: boolean; readonly data: T | null; readonly error: string }
// Tab chỉ đếm nhiệm vụ thiếu xác nhận đội bay hoặc quá giờ chưa check-in; nhiệm vụ đang bay không cần điều phối.
const COORDINATION_EMPTY = 'Không có nhiệm vụ thiếu xác nhận đội bay hoặc quá giờ chưa check-in. Nhiệm vụ đang thực hiện xem ở danh sách nhiệm vụ.';
interface NeedsCoordination { readonly row: DashboardRow; readonly kind: 'acceptance' | 'check-in' }
const pending = <T>(): Load<T> => ({ loading: true, data: null, error: '' });
const emptySources = (loading = true): Record<Source, Load<DashboardRow[]>> => ({
  projects: { loading, data: null, error: '' }, assessments: { loading, data: null, error: '' },
  missions: { loading, data: null, error: '' }, defects: { loading, data: null, error: '' }, tickets: { loading, data: null, error: '' },
});
const MAX_DETAIL_LOOKUPS = 30;
const DETAIL_CONCURRENCY = 4;
const PREVIEW_SIZE = 5;
const failure = (error: unknown, label: string) => error instanceof IncompleteDashboardData
  ? 'Chưa đủ dữ liệu ' + label + ' để tính chính xác.'
  : describeHttpError(error, 'Không thể tải ' + label + '.');
const unavailable = 'Chưa đủ dữ liệu để tính chính xác.';

function assetAnchor(row: DashboardRow) {
  const tower = asRecord(row['tower']);
  const span = asRecord(row['span']);
  const towerId = textOf(row, 'towerId') || textOf(tower ?? {}, 'id');
  const spanId = textOf(row, 'spanId') || textOf(span ?? {}, 'id');
  if (towerId && !textOf(tower ?? {}, 'regionId') && !textOf(row, 'regionId')) return { kind: 'towers' as const, id: towerId };
  if (spanId && !textOf(span ?? {}, 'regionId') && !textOf(row, 'regionId')) return { kind: 'spans' as const, id: spanId };
  return null;
}

// Chú thích màu biểu đồ tồn đọng: mỗi màu một loại, đọc như chú thích bản đồ.
const BACKLOG_LEGEND = [
  { label: 'Khẩn chưa lập phiếu', tone: 'danger' },
  { label: 'Phiếu quá hạn', tone: 'alert' },
  { label: 'Phiếu đang mở', tone: 'info' },
] as const;

function needsVerification(row: DashboardRow): DashboardItem {
  const id = textOf(row, 'id');
  return {
    id: 'ticket:' + id,
    title: textOf(row, 'ticketCode') || 'Phiếu bảo trì',
    context: textOf(asRecord(row['tower']) ?? {}, 'towerCode') || textOf(asRecord(row['span']) ?? {}, 'spanCode') || 'Tài sản chưa xác định',
    status: 'Chờ nghiệm thu', tone: 'warning',
    action: { label: 'Mở phiếu nghiệm thu', route: ['/maintenance', id] },
  };
}

@Component({
  selector: 'app-operations-dashboard',
  imports: [UnifiedDashboardShell],
  templateUrl: './operations-dashboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperationsDashboard {
  private readonly api = inject(OperationsDashboardApi);
  private readonly user = inject(Auth).user();
  private readonly destroy = inject(DestroyRef);
  private readonly refreshBus = inject(RealtimeRefreshService);
  private readonly subscriptions = new Map<string, Subscription>();
  private readonly missingAssetRows = new WeakSet<DashboardRow>();
  private readonly admin = isAdminRole(this.user?.role);
  private readonly regions = signal<Load<DashboardRow[]>>(pending());
  private readonly region = signal('');
  private readonly source = signal(emptySources());
  private readonly coordination = signal<Load<readonly NeedsCoordination[]>>(pending());
  private readonly now = signal(Date.now());
  private readonly loadedAt = signal<number | null>(null);

  private readonly regionOptions = computed(() => (this.regions().data ?? []).map((row) => ({
    id: textOf(row, 'id'), label: textOf(row, 'name') || 'Khu vực chưa xác định',
  })));
  private readonly regionNames = computed(() => new Map(this.regionOptions().map(({ id, label }) => [id, label])));
  private readonly projects = computed(() => this.regionRows('projects')?.filter((row) => row['status'] === 'Active') ?? null);
  private readonly ready = computed(() => {
    const rows = this.regionRows('assessments');
    return rows === null ? null : stillReady(rows, this.now());
  });
  private readonly today = computed(() => {
    const rows = this.regionRows('missions');
    return rows === null ? null : todayMissions(rows, this.now());
  });
  private readonly tickets = computed(() => {
    const rows = this.regionRows('tickets');
    return rows === null ? null : ticketCohorts(rows, this.now());
  });
  private readonly defects = computed(() => {
    const defects = this.regionRows('defects');
    const tickets = this.regionRows('tickets');
    return defects && tickets ? unticketedEmergencies(defects, tickets) : null;
  });

  protected readonly view = computed<DashboardView>(() => ({
    title: 'Tổng quan vận hành',
    context: this.selectedRegionLabel(),
    updatedAt: this.loadedAt(),
    kpis: this.kpis(),
    charts: [this.projectProgress(), this.backlogChart()],
    tabs: this.tabs(),
    defaultTab: 'readiness',
    regions: this.regionOptions(),
    regionId: this.region(),
    cta: this.regionOptions().length ? { label: 'Tạo hồ sơ tiền bay', route: '/pre-mission/new' } : undefined,
    errors: this.errors(),
    loading: this.regions().loading || Object.values(this.source()).some((source) => source.loading),
  }));

  constructor() {
    this.destroy.onDestroy(() => this.subscriptions.forEach((sub) => sub.unsubscribe()));
    if (!isManagerRole(this.user?.role)) return;
    this.loadScope();
    this.subscriptions.set('realtime', this.refreshBus.events$.pipe(auditTime(300)).subscribe(() => {
      if (this.regions().data) this.refreshSources();
    }));
  }

  private selectedRegionLabel() {
    const label = this.regionNames().get(this.region());
    if (label) return label;
    if (!this.regions().data) return 'Phạm vi phụ trách: —';
    if (this.admin) return 'Toàn bộ khu vực đang hoạt động';
    return 'Phạm vi phụ trách: ' + numberLabel(this.regionOptions().length) + ' khu vực được giao trực tiếp';
  }

  private errors(): string[] {
    const sources = this.source();
    const errors = (Object.keys(LABELS) as Source[]).map(key => {
      const state = sources[key];
      const waitingForMissionRegions = (key === 'tickets' || key === 'defects') && sources.missions.loading;
      if (!state.data || waitingForMissionRegions || this.regionRows(key)) return state.error;
      return 'Chưa đủ dữ liệu vùng cho ' + LABELS[key] + '.';
    });
    return [...new Set([this.regions().error, ...errors, this.coordination().error].filter(Boolean))];
  }

  private kpis(): DashboardKpi[] {
    const now = this.now();
    const ready = this.ready();
    const defects = this.defects();
    const tickets = this.tickets();
    const overdue = tickets?.overdue?.length;
    const verification = tickets?.verification.length;
    // Dòng phụ nằm dưới "Nhiệm vụ hôm nay" nên chỉ đếm nhiệm vụ hôm nay chưa đủ xác nhận.
    const todayIds = new Set(this.today()?.map((row) => textOf(row, 'id')));
    const waiting = this.coordination().data?.filter((need) => need.kind === 'acceptance' && todayIds.has(textOf(need.row, 'id'))).length;
    const withinDay = ready?.map((row) => dateOf(row, 'plannedStart'));
    const upcoming = withinDay?.every(Number.isFinite) ? withinDay.filter((start) => start >= now && start <= now + DAY).length : null;
    return [
      { id: 'readiness', label: 'Hồ sơ sẵn sàng lập nhiệm vụ', value: ready?.length ?? null,
        detail: 'Bắt đầu trong 24 giờ: ' + numberLabel(upcoming), link: { label: 'Xem hồ sơ tiền bay', route: '/pre-mission', query: { status: 'Ready' } } },
      { id: 'missions', label: 'Nhiệm vụ hôm nay', value: this.today()?.length ?? null,
        detail: 'Chưa đủ xác nhận: ' + numberLabel(waiting), tone: waiting ? 'warning' : undefined,
        link: { label: 'Xem nhiệm vụ', route: '/missions' } },
      { id: 'defects', label: 'Khiếm khuyết khẩn chưa lập phiếu', value: defects?.length ?? null,
        detail: 'Chưa có phiếu liên kết', tone: defects?.length ? 'danger' : undefined },
      { id: 'tickets', label: 'Phiếu bảo trì quá hạn', value: overdue ?? null,
        detail: 'Chờ nghiệm thu: ' + numberLabel(verification), tone: overdue ? 'danger' : verification ? 'warning' : undefined },
    ];
  }

  private projectProgress(): DashboardChart {
    const projects = this.projects();
    const totals = projects ? progressTotals(projects) : null;
    const bars = (projects ?? []).map((row) => {
      const total = progressTotals([row]);
      const value = total?.value;
      return {
        id: textOf(row, 'id'),
        label: textOf(row, 'name') || textOf(row, 'projectCode') || 'Đợt kiểm tra',
        value: total?.value == null ? '—' : percent(total.value) + ' (' + numberLabel(total.completed) + '/' + numberLabel(total.eligible) + ' nhiệm vụ)',
        segments: value == null ? [] : [{ value }],
      };
    }).sort((a, b) => (a.segments[0]?.value ?? Infinity) - (b.segments[0]?.value ?? Infinity) || a.label.localeCompare(b.label, 'vi'));
    return {
      id: 'progress', label: 'Tiến độ nhiệm vụ theo đợt đang mở', max: 100, bars: bars.slice(0, PREVIEW_SIZE),
      detail: totals?.value == null ? '—' : 'Tổng: ' + percent(totals.value) + ' (' + numberLabel(totals.completed) + '/' + numberLabel(totals.eligible) + ' nhiệm vụ)',
    };
  }

  private backlogChart(): DashboardChart {
    const tickets = this.tickets();
    const defects = this.defects();
    const label = 'Tồn đọng khiếm khuyết và phiếu theo khu vực';
    if (!tickets?.overdue || !defects) return { id: 'backlog', label, bars: [], legend: BACKLOG_LEGEND };
    const active = new Map<string, [number, number, number]>();
    const regions = this.regionNames();
    const lateIds = new Set(tickets.overdue.map((row) => textOf(row, 'id')));
    const missionRegions = this.missionRegions();
    const bump = (row: DashboardRow, index: 0 | 1 | 2) => {
      const region = this.resolvedRegion(row, missionRegions, index !== 0);
      if (!regions.has(region)) return;
      const buckets = active.get(region) ?? [0, 0, 0];
      buckets[index]++;
      active.set(region, buckets);
    };
    defects.forEach((row) => bump(row, 0));
    tickets.open.forEach((row) => bump(row, lateIds.has(textOf(row, 'id')) ? 1 : 2));
    const bars = [...active].map(([id, [urgent, late, open]]) => ({
      id, label: regions.get(id) ?? 'Khu vực chưa xác định', value: numberLabel(urgent + late + open),
      total: urgent + late + open,
      segments: [
        { value: urgent, tone: 'danger' as const }, { value: late, tone: 'alert' as const }, { value: open, tone: 'info' as const },
      ],
    })).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'vi'));
    return {
      id: 'backlog', label, bars: bars.slice(0, PREVIEW_SIZE), max: Math.max(1, bars[0]?.total ?? 0),
      legend: BACKLOG_LEGEND,
    };
  }

  private tabs(): DashboardTab[] {
    const src = this.source();
    const scope = this.regions();
    const ready = this.ready();
    const verification = this.tickets()?.verification;
    const defects = this.defects();
    const dispatch = this.coordination();
    return [
      { id: 'readiness', label: 'Hồ sơ sẵn sàng lập nhiệm vụ', count: ready?.length ?? null,
        loading: scope.loading || src.assessments.loading, error: this.tabError(scope.error || src.assessments.error, ready === null, scope.loading || src.assessments.loading),
        rows: (ready ?? []).slice(0, PREVIEW_SIZE).map((row) => ({
          id: textOf(row, 'id'), title: textOf(row, 'assessmentCode') || 'Hồ sơ tiền bay',
          context: this.regionNames().get(textOf(row, 'regionId')), meta: this.dateLabel(row, 'plannedStart'), status: 'Còn hiệu lực', tone: 'navy',
          action: { label: 'Mở hồ sơ tiền bay', route: ['/pre-mission', textOf(row, 'id')] },
        })), links: [{ label: 'Xem toàn bộ hồ sơ tiền bay', route: '/pre-mission', query: { status: 'Ready' } }] },
      this.incidentTab(src, scope, defects, verification),
      { id: 'coordination', label: 'Nhiệm vụ cần điều phối', count: dispatch.data?.length ?? null,
        loading: scope.loading || src.missions.loading || dispatch.loading,
        error: scope.error || src.missions.error || dispatch.error || undefined, urgent: !!dispatch.data?.length,
        emptyText: COORDINATION_EMPTY,
        rows: (dispatch.data ?? []).slice(0, PREVIEW_SIZE).map(({ row, kind }) => ({
          id: textOf(row, 'id'), title: textOf(row, 'missionCode') || textOf(row, 'title') || 'Nhiệm vụ',
          context: textOf(row, 'title'), meta: this.dateLabel(row, 'plannedStart'),
          status: kind === 'acceptance' ? 'Chưa đủ xác nhận' : 'Quá giờ chưa check-in',
          tone: kind === 'acceptance' ? 'warning' : 'danger',
          action: { label: 'Mở điều phối', route: ['/missions', textOf(row, 'id')] },
        })), links: [{ label: 'Xem nhiệm vụ', route: '/missions' }] },
      this.inProgressTab(src, scope),
    ];
  }

  /** Nhiệm vụ đang bay trong phạm vi khu vực: Manager theo dõi trực tiếp, không chỉ việc cần điều phối. */
  private inProgressTab(src: Record<Source, Load<DashboardRow[]>>, scope: Load<DashboardRow[]>): DashboardTab {
    const missions = this.regionRows('missions');
    const flying = missions?.filter((row) => textOf(row, 'status') === 'InProgress') ?? null;
    const loading = scope.loading || src.missions.loading;
    return {
      id: 'in-progress', label: 'Nhiệm vụ đang thực hiện', count: flying?.length ?? null,
      loading, error: this.tabError(scope.error || src.missions.error, flying === null, loading),
      rows: (flying ?? []).slice(0, PREVIEW_SIZE).map((row) => {
        const priority = textOf(row, 'priority');
        const urgent = ['EMERGENCY', 'CRITICAL'].includes(priority.toUpperCase());
        return {
          id: textOf(row, 'id'), title: textOf(row, 'missionCode') || textOf(row, 'title') || 'Nhiệm vụ',
          context: textOf(row, 'title'), meta: this.dateLabel(row, 'plannedStart'),
          priority: priorityLabel(priority), priorityTone: urgent ? 'danger' : 'neutral',
          status: 'Đang thực hiện', tone: 'navy',
          action: { label: 'Mở nhiệm vụ', route: ['/missions', textOf(row, 'id')] },
        };
      }),
      links: [{ label: 'Xem nhiệm vụ đang thực hiện', route: '/missions', query: { status: 'InProgress' } }],
    };
  }

  private incidentTab(src: Record<Source, Load<DashboardRow[]>>, scope: Load<DashboardRow[]>, defects: DashboardRow[] | null, verification?: DashboardRow[]): DashboardTab {
    const loading = scope.loading || src.defects.loading || src.tickets.loading || src.missions.loading;
    return {
      id: 'incidents', label: 'Khiếm khuyết khẩn và nghiệm thu', count: defects && verification ? defects.length + verification.length : null,
      loading, error: this.tabError(scope.error || src.defects.error || src.tickets.error || src.missions.error, !defects || !verification, loading),
      urgent: !!defects?.length || !!verification?.length,
      rows: [
        ...(defects ?? []).slice(0, PREVIEW_SIZE).map((row): DashboardItem => ({
          id: 'defect:' + textOf(row, 'id'), title: textOf(row, 'categoryName') || 'Khiếm khuyết',
          context: textOf(row, 'towerCode') || textOf(row, 'spanCode') || textOf(row, 'missionCode'),
          meta: this.dateLabel(row, 'createdAt'), priority: 'Khẩn cấp', priorityTone: 'danger', status: 'Chưa lập phiếu', tone: 'danger',
          action: { label: 'Mở khiếm khuyết', route: ['/ai-review', textOf(row, 'id')] },
        })), ...(verification ?? []).slice(0, PREVIEW_SIZE).map(needsVerification),
      ].slice(0, PREVIEW_SIZE),
      links: [{ label: 'Xem khiếm khuyết', route: '/ai-review' },
        { label: 'Xem phiếu chờ nghiệm thu', route: '/maintenance', query: { status: 'PendingVerification' } }],
    };
  }

  private tabError(error: string, unknown: boolean, loading: boolean): string | undefined {
    if (error) return error;
    return unknown && !loading ? unavailable : undefined;
  }

  private dateLabel(row: DashboardRow, key: string): string {
    const value = textOf(row, key);
    return formatVietnamDateTime(value, '—');
  }

  protected reloadDashboard() {
    this.loadScope();
  }

  protected selectRegion(value: string) {
    if (!this.regions().data || (value && !this.regionNames().has(value))) return;
    this.region.set(value);
    this.refreshSources();
  }

  private loadScope() {
    this.resetSources();
    this.regions.set(pending());
    const areas = this.api.all('/regions', this.admin ? {} : { includeInactive: 'true' }).pipe(map((rows) => {
      if (rows.some(row => !['City', 'Province', 'Ward', 'Commune'].includes(textOf(row, 'type')) ||
          typeof row['isActive'] !== 'boolean')) throw new IncompleteDashboardData();
      return rows;
    }));
    const userId = this.user?.id;
    if (!this.admin && !userId) {
      this.regions.set({ loading: false, data: null, error: 'Không thể xác minh phạm vi phụ trách.' });
      this.source.set(emptySources(false));
      this.coordination.set({ loading: false, data: null, error: '' });
      return;
    }
    const scope = this.admin ? areas : forkJoin([areas, this.api.scopes(userId ?? '')]).pipe(
      map(([rows, scopes]) => {
        const ids = new Set(scopes.map((row) => textOf(row, 'regionId')));
        const known = new Set(rows.map(row => textOf(row, 'id')));
        if ([...ids].some(id => !id || !known.has(id))) throw new IncompleteDashboardData();
        return rows.filter((row) => ids.has(textOf(row, 'id')));
      }),
    );
    const operationalAreas = scope.pipe(map(rows => rows.filter(row =>
      ['Ward', 'Commune'].includes(textOf(row, 'type')) && row['isActive'] === true)));
    this.fetch('regions', operationalAreas, (result) => {
      this.regions.set(result);
      if (!result.data) {
        this.source.set(emptySources(false));
        this.coordination.set({ loading: false, data: null, error: '' });
        return;
      }
      if (!this.regionNames().has(this.region())) this.region.set('');
      this.refreshSources();
    }, 'phạm vi khu vực');
  }

  private resetSources() {
    for (const key of Object.keys(LABELS)) this.subscriptions.get(key)?.unsubscribe();
    this.subscriptions.get('coordination')?.unsubscribe();
    this.source.set(emptySources());
    this.coordination.set(pending());
    this.loadedAt.set(null);
  }

  private refreshSources() {
    this.resetSources();
    this.now.set(Date.now());
    const selected = this.region();
    for (const key of Object.keys(LABELS) as Source[]) {
      const request = this.regionOptions().length ? this.request(key, selected) : of([]);
      this.fetch(key, request, (result) => {
        this.source.update((sources) => ({ ...sources, [key]: result }));
        if (key === 'missions') this.loadCoordination();
        if (result.data) this.loadedAt.set(Date.now());
      }, LABELS[key]);
    }
  }

  private request(key: Source, regionId: string): Observable<DashboardRow[]> {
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
        ]).pipe(
          map(([pendingItems, confirmed]) => [...new Map([...pendingItems, ...confirmed].map((row) => [textOf(row, 'id'), row])).values()]),
          switchMap((rows) => this.resolveAssetRegions(rows)),
        );
      case 'tickets':
        return this.api.all('/maintenance/tickets').pipe(switchMap((rows) => this.resolveAssetRegions(rows)));
    }
  }

  private resolveAssetRegions(rows: DashboardRow[]): Observable<DashboardRow[]> {
    const anchors = new Map(rows.flatMap((row) => {
      const anchor = assetAnchor(row);
      return anchor ? [[anchor.kind + ':' + anchor.id, anchor] as const] : [];
    }));
    if (!anchors.size) return of(rows);
    // Do not quietly total a partial scan when the bounded overview cannot resolve the entire cohort.
    return from(anchors).pipe(
      mergeMap(([key, value]) => {
        if (anchors.size > MAX_DETAIL_LOOKUPS) throw new IncompleteDashboardData();
        return this.api.assetRegion(value.kind, value.id).pipe(
          map((region) => [key, region] as const),
          catchError((error: unknown) => readBackendError(error).status === 404
            ? of([key, null] as const)
            : throwError(() => error)),
        );
      }, DETAIL_CONCURRENCY), toArray(), map((entries) => {
        const lookup = new Map(entries);
        return rows.map((row) => {
          const anchor = assetAnchor(row);
          if (!anchor) return row;
          const regionId = lookup.get(anchor.kind + ':' + anchor.id);
          if (regionId !== null) return { ...row, regionId };
          // Giữ bản ghi từ danh sách; chỉ chi tiết tài sản trả 404 mới cho phép dùng vùng nhiệm vụ.
          this.missingAssetRows.add(row);
          return row;
        });
      }),
    );
  }

  private loadCoordination() {
    const missions = this.regionRows('missions');
    if (!missions || missions.some((row) => !textOf(row, 'status')
      || (textOf(row, 'status') === 'Confirmed' && !Number.isFinite(dateOf(row, 'plannedStart'))))) {
      this.coordination.set({ loading: false, data: null, error: this.source().missions.error || unavailable });
      return;
    }
    const candidates = missions.filter((row) => pendingDispatch(row) || checkInLateCandidate(row, this.now()));
    this.fetch('coordination', from(candidates).pipe(
      mergeMap((row) => {
        if (candidates.length > MAX_DETAIL_LOOKUPS) throw new IncompleteDashboardData();
        return this.coordinationNeed(row);
      }, DETAIL_CONCURRENCY),
      toArray(), map((rows) => rows.filter((row): row is NeedsCoordination => row !== null).sort((a, b) =>
        Number(b.kind === 'check-in') - Number(a.kind === 'check-in')
        || dateOf(a.row, 'plannedStart') - dateOf(b.row, 'plannedStart')
        || textOf(a.row, 'id').localeCompare(textOf(b.row, 'id')))),
    ), this.coordination.set.bind(this.coordination), 'điều phối nhiệm vụ');
  }

  private coordinationNeed(row: DashboardRow): Observable<NeedsCoordination | null> {
    const id = textOf(row, 'id');
    if (pendingDispatch(row)) return this.api.assignments(id).pipe(map((data) =>
      lacksAcceptance(data) ? { row, kind: 'acceptance' } : null));
    return this.api.mission(id).pipe(map((data) =>
      lacksCheckIn(data) ? { row, kind: 'check-in' } : null));
  }

  private fetch<T>(key: string, stream: Observable<T>, apply: (state: Load<T>) => void, label: string) {
    this.subscriptions.get(key)?.unsubscribe();
    this.subscriptions.set(key, stream.subscribe({
      next: (data) => apply({ data, loading: false, error: '' }),
      error: (err: unknown) => apply({ data: null, loading: false, error: failure(err, label) }),
    }));
  }

  private missionRegions(): Map<string, string> {
    return new Map(this.source().missions.data?.map((row) => [textOf(row, 'id'), textOf(row, 'regionId')]));
  }

  private resolvedRegion(row: DashboardRow, missions: ReadonlyMap<string, string>, ticket: boolean): string {
    if (this.missingAssetRows.has(row)) {
      return this.admin ? missions.get(textOf(row, 'missionId')) ?? '' : '';
    }
    return rowRegion(row, missions, ticket);
  }

  private regionRows(key: Source): DashboardRow[] | null {
    const rows = this.source()[key].data;
    if (!rows || !this.regions().data) return null;
    const selected = this.region();
    const allowed = this.regionNames();
    if (selected && !allowed.has(selected)) return null;
    const missions = key === 'defects' || key === 'tickets' ? this.missionRegions() : new Map<string, string>();
    const scoped: DashboardRow[] = [];
    for (const row of rows) {
      const region = this.resolvedRegion(row, missions, key === 'tickets');
      if (!region && this.missingAssetRows.has(row)) {
        if (this.admin && !selected) scoped.push(row);
        continue;
      }
      if (!region) return null;
      if (allowed.has(region) && (!selected || region === selected)) scoped.push(row);
    }
    return scoped;
  }
}
