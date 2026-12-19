import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Observable, catchError, defer, forkJoin, from, map, mergeMap, of, reduce, startWith, switchMap } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { Mission, normalizeMissionStatus } from '../../../../models/missions.models';
import { describeHttpError, readBackendError } from '../../../../shared/errors/business-error-messages';
import { formatVietnamDateTime, readOptionalString } from '../../../../shared/utils';
import { AnomalyApi, AnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { AnalystMediaApi } from '../../data-access/analyst-media-api';
import { FIELD_MISSIONS_API, missionsAwaitingMyConfirmation } from '../../data-access/field-dashboard';
import { DashboardRow, OperationsDashboardApi } from '../../data-access/operations-dashboard-api';
import { pollResource } from '../../data-access/polled-resource';
import { DashboardChart, DashboardItem, DashboardKpi, DashboardTab, DashboardTone, DashboardView, UnifiedDashboardShell } from '../unified-dashboard-shell/unified-dashboard-shell';
import { DASHBOARD_PAGE_SIZE, confirmedRatio, pendingQueue, reviewMetrics, scanAnomalies } from './analyst-dashboard-metrics';

const MEDIA_CONCURRENCY = 3;
const MEDIA_ERROR_FALLBACK = 'Không thể tải đầy đủ tư liệu chờ thẩm định.';
const MEDIA_LABELS: Readonly<Record<string, string>> = { image: 'Ảnh nhiệm vụ', video: 'Video nhiệm vụ' };
const MAX_MEDIA_MISSIONS = 25;
const PENDING_REVIEW = ['Pending', 'InReview'] as const;
const DATE_ORDER = (a: DashboardItem, b: DashboardItem) => a.id.localeCompare(b.id);

interface MediaFailure {
  readonly status: number;
  readonly detail: string;
}

interface MissionMediaResult {
  readonly items: readonly DashboardItem[];
  readonly failure: MediaFailure | null;
}

interface PendingMediaLoad {
  readonly items: readonly DashboardItem[] | null;
  readonly error: string | null;
  /** Tổng số nhiệm vụ đủ điều kiện khi phải cắt bớt; `null` khi đã xét hết. */
  readonly truncatedFrom?: number | null;
}

/** Mốc thời gian gần nhất của nhiệm vụ để ưu tiên nhiệm vụ mới; thiếu mốc thì xếp cuối. */
function missionRecency(mission: Mission): number {
  const stamp = mission.actualCompleted ?? mission.plannedEnd ?? mission.plannedStart ?? mission.scheduledStartAt ?? mission.createdAt;
  const value = stamp ? Date.parse(stamp) : Number.NaN;
  return Number.isNaN(value) ? 0 : value;
}

function describeMediaFailure(error: unknown): MediaFailure {
  const { status } = readBackendError(error);
  const detail = status === -1 && error instanceof Error && error.message.trim()
    ? error.message.trim()
    : describeHttpError(error, MEDIA_ERROR_FALLBACK);
  return { status, detail };
}

function formatMediaFailures(failures: readonly MediaFailure[], total: number): string {
  const statuses = [...new Set(failures.map((item) => item.status).filter((status) => status > 0))];
  const details = [...new Set(failures.map((item) => item.detail).filter(Boolean))];
  const prefix = `Không thể tải tư liệu của ${failures.length}/${total} nhiệm vụ`;
  const statusText = statuses.length ? `HTTP ${statuses.join(', ')}` : '';
  const detailText = details.join(' · ');
  if (statusText && detailText) return `${prefix} (${statusText}: ${detailText}).`;
  if (statusText) return `${prefix} (${statusText}).`;
  return detailText ? `${prefix} (${detailText}).` : `${prefix}.`;
}

const text = (row: DashboardRow, key: string) => readOptionalString(row, key)?.trim();
const missionTitle = (mission: Mission) => mission.title || mission.missionCode || 'Nhiệm vụ bay';

function myAnalystAssignments(mission: Mission, id: string) {
  return mission.team?.filter((member) => member.userId.toLowerCase() === id.toLowerCase() &&
    member.assignmentRole.toLowerCase() === 'analyst' && member.status.toLowerCase() === 'active' &&
    !['REPLACED', 'CANCELLED'].includes(member.responseStatus?.toUpperCase() ?? '')) ?? [];
}

function missionItem(mission: Mission): DashboardItem {
  return {
    id: mission.id, title: mission.missionCode || missionTitle(mission),
    context: mission.title, meta: formatVietnamDateTime(mission.plannedStart ?? mission.scheduledStartAt, '—'),
    status: 'Chờ xác nhận', tone: 'warning',
    action: { label: 'Xác nhận nhận', route: ['/missions', mission.id] },
  };
}

function fieldReportItem(row: DashboardRow): DashboardItem {
  const id = text(row, 'id');
  const status = text(row, 'validationStatus');
  if (!id || !status || !(PENDING_REVIEW as readonly string[]).includes(status)) {
    throw new Error('Báo lỗi hiện trường thiếu mã hoặc trạng thái chờ thẩm định.');
  }
  const emergency = text(row, 'severity')?.toLowerCase() === 'emergency';
  return {
    id: 'field:' + id, title: text(row, 'categoryName') || 'Báo lỗi hiện trường',
    context: text(row, 'towerCode') || text(row, 'spanCode'),
    meta: formatVietnamDateTime(text(row, 'createdAt'), '—'),
    status: emergency ? 'Khẩn cấp' : 'Chờ thẩm định', tone: emergency ? 'danger' : 'warning',
    action: { label: 'Thẩm định', route: ['/ai-review', id] },
  };
}

function emergencyItem(item: AnomalyItem): DashboardItem {
  return {
    id: item.id, title: item.categoryName || 'Khiếm khuyết',
    context: item.towerCode || item.spanCode || item.missionCode || undefined,
    meta: formatVietnamDateTime(item.createdAt, '—'),
    status: 'Khẩn cấp', tone: 'danger',
    action: { label: 'Thẩm định', route: ['/ai-review', item.id] },
  };
}

function activeAnomalyRows(items: readonly AnomalyItem[], missions: readonly Mission[] | undefined) {
  const active = new Set(missions?.filter((mission) => normalizeMissionStatus(mission.status) !== 'Cancelled').map((mission) => mission.id));
  return items.filter((item) => !item.supersededById &&
    (item.validationStatus === 'Pending' || item.validationStatus === 'InReview') &&
    (!item.missionId || active.has(item.missionId)));
}

@Component({
  selector: 'app-analyst-home',
  imports: [UnifiedDashboardShell],
  templateUrl: './analyst-home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalystHome {
  private readonly anomalyApi = inject(AnomalyApi);
  private readonly dashboardApi = inject(OperationsDashboardApi);
  private readonly mediaApi = inject(AnalystMediaApi);
  private readonly myMissionsApi = inject(FIELD_MISSIONS_API);
  private readonly auth = inject(Auth);
  private readonly vi = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

  private readonly work = pollResource(() => this.myMissionsApi.my().pipe(
    switchMap((missions) => defer(() => this.pendingMedia(missions)).pipe(
      map((result) => ({
        missions,
        media: result.items,
        mediaError: result.error,
        mediaLoading: false,
        mediaTruncatedFrom: result.truncatedFrom ?? null,
      })),
      startWith({
        missions,
        media: null as readonly DashboardItem[] | null,
        mediaError: null as string | null,
        mediaLoading: true,
        mediaTruncatedFrom: null as number | null,
      }),
      catchError((error: unknown) => {
        const { status, detail } = describeMediaFailure(error);
        const mediaError = status > 0 ? `${detail} (HTTP ${status})` : detail;
        return of({
          missions,
          media: null as readonly DashboardItem[] | null,
          mediaError,
          mediaLoading: false,
          mediaTruncatedFrom: null as number | null,
        });
      }),
    )),
  ), { errorMessage: 'Không thể tải danh sách nhiệm vụ của bạn.' });

  private readonly pending = pollResource(
    () => scanAnomalies((pageIndex) => this.anomalyApi.listPending({ pageIndex, pageSize: DASHBOARD_PAGE_SIZE, strictDashboard: true }))
      .pipe(map(pendingQueue)),
    { errorMessage: 'Không thể tải đầy đủ hàng đợi thẩm định.' },
  );
  private readonly reviewed = pollResource(
    () => forkJoin((['Confirmed', 'Resolved', 'Rejected'] as const).map((status) =>
      scanAnomalies((pageIndex) => this.anomalyApi.listReviewed(status, { pageIndex, pageSize: DASHBOARD_PAGE_SIZE, strictDashboard: true })),
    )).pipe(map((cohorts) => cohorts.flat().filter((item) => !item.supersededById))),
    { errorMessage: 'Không thể tải đầy đủ kết quả thẩm định.' },
  );
  private readonly reports = pollResource(
    () => forkJoin(PENDING_REVIEW.map((status) => this.dashboardApi.all('/field-reports', { status }))).pipe(
      map((pages) => [...new Map(pages.flat().map((row) => {
        const item = fieldReportItem(row);
        return [item.id, item] as const;
      })).values()]),
    ),
    { errorMessage: 'Không thể tải đầy đủ báo lỗi hiện trường.' },
  );

  private pendingMedia(missions: readonly Mission[]) {
    const id = this.auth.user()?.id;
    if (!id) throw new Error('Thiếu thông tin người thẩm định.');
    const current = missions.filter((mission) =>
      ['Ready', 'InProgress', 'Completed'].includes(normalizeMissionStatus(mission.status)) &&
      myAnalystAssignments(mission, id).length > 0);
    const eligible = [...new Map(current.map((mission) => [mission.id, mission])).values()];
    if (!eligible.length) return of<PendingMediaLoad>({ items: [], error: null });
    // Giới hạn số lời gọi tư liệu: chỉ xét các nhiệm vụ gần nhất thay vì báo lỗi cả tab.
    const selected = [...eligible].sort((a, b) => missionRecency(b) - missionRecency(a)).slice(0, MAX_MEDIA_MISSIONS);
    const truncatedFrom = eligible.length > selected.length ? eligible.length : null;
    return from(selected).pipe(
      mergeMap((mission) => this.mediaApi.list(mission.id).pipe(
        map((files): MissionMediaResult => ({
          items: files.filter((file) => file.reviewStatus === 'pending').map((file): DashboardItem => ({
            id: 'media:' + file.id, title: MEDIA_LABELS[file.mediaType ?? ''] ?? 'Tư liệu nhiệm vụ',
            context: mission.missionCode || missionTitle(mission), meta: formatVietnamDateTime(file.time, '—'),
            status: 'Chờ thẩm định', tone: 'warning',
            action: { label: 'Thẩm định tư liệu', route: ['/ai-review', 'mission', mission.id] },
          })),
          failure: null,
        })),
        // Isolate per-mission failures so one 403/404/5xx never wipes healthy missions' media (C-03).
        catchError((error: unknown): Observable<MissionMediaResult> => of({
          items: [],
          failure: describeMediaFailure(error),
        })),
      ), MEDIA_CONCURRENCY),
      reduce((state, result) => {
        for (const item of result.items) state.rows.set(item.id, item);
        if (result.failure) state.failures.push(result.failure);
        return state;
      }, { rows: new Map<string, DashboardItem>(), failures: [] as MediaFailure[] }),
      map(({ rows, failures }): PendingMediaLoad => ({
        items: failures.length === selected.length ? null : [...rows.values()].sort(DATE_ORDER),
        error: failures.length ? formatMediaFailures(failures, selected.length) : null,
        truncatedFrom,
      })),
    );
  }

  private pendingSeverity(rows: readonly AnomalyItem[] | null): DashboardChart {
    const groups: readonly { id: string; label: string; tone: DashboardTone; match: (item: AnomalyItem) => boolean }[] = [
      { id: 'emergency', label: 'Khẩn cấp', tone: 'danger', match: (item) => item.isEmergency },
      { id: 'normal', label: 'Không khẩn', tone: 'navy', match: (item) => !item.isEmergency && item.dashboardUrgency !== 'unknown' },
      { id: 'unknown', label: 'Không xác định', tone: 'neutral', match: (item) => !item.isEmergency && item.dashboardUrgency === 'unknown' },
    ];
    return {
      id: 'pending-severity', label: 'Khiếm khuyết chờ thẩm định theo mức độ',
      detail: rows ? this.vi.format(rows.length) + ' phát hiện' : '—',
      bars: rows ? groups.flatMap((group) => {
        const value = rows.filter(group.match).length;
        if (group.id === 'unknown' && value === 0) return [];
        return [{ id: group.id, label: group.label, value: this.vi.format(value), segments: [{ value, tone: group.tone }] }];
      }) : [],
    };
  }

  private reviewOutcomes(rows: readonly AnomalyItem[] | null): DashboardChart {
    const result = rows ? reviewMetrics(rows) : null;
    return {
      id: 'review-outcomes', label: 'Kết quả thẩm định theo loại',
      detail: result ? `Xác nhận: ${this.vi.format(result.confirmed)} · Bác bỏ: ${this.vi.format(result.rejected)}` : '—',
      bars: (result?.categories.slice(0, 5) ?? []).map((group) => ({
        id: group.key, label: group.label, value: `${group.confirmed} / ${group.rejected}`,
        segments: [{ value: group.confirmed, tone: 'navy' }, { value: group.rejected, tone: 'neutral' }],
      })),
    };
  }

  private materialsTab(rows: readonly DashboardItem[], error: string | null, loading: boolean, truncatedFrom: number | null): DashboardTab {
    const note = truncatedFrom ? `Đang xét tư liệu của ${MAX_MEDIA_MISSIONS}/${truncatedFrom} nhiệm vụ gần nhất.` : undefined;
    return {
      id: 'materials', label: 'Tư liệu và báo lỗi hiện trường', count: error || loading ? null : rows.length, rows,
      error: error || undefined, loading, note,
      links: [{ label: 'Xem báo lỗi chờ thẩm định', route: '/field-reports', query: { status: 'InReview' } },
        { label: 'Xem báo lỗi mới', route: '/field-reports', query: { status: 'Pending' } }],
      urgent: rows.some((row) => row.tone === 'danger'),
    };
  }

  protected readonly view = computed<DashboardView>(() => {
    const work = this.work.error() ? undefined : this.work.value();
    const loadedPending = this.pending.value();
    const pending = this.pending.error() || !loadedPending || !work ? null : activeAnomalyRows(loadedPending, work.missions);
    const outcomes = this.reviewed.error() ? null : this.reviewed.value() ?? null;
    const aiResult = outcomes ? reviewMetrics(outcomes.filter((item) => Boolean(item.analysisRunId) && item.aiSource.toLowerCase() !== 'manual')) : null;
    const rate = confirmedRatio(aiResult?.confirmed ?? 0, aiResult?.count ?? 0);
    const awaiting = work ? missionsAwaitingMyConfirmation(
      work.missions.map((mission) => ({ ...mission, team: myAnalystAssignments(mission, this.auth.user()?.id ?? '') })),
      this.auth.user()?.id, this.work.loadedAt() ?? Date.now(),
    ).map(missionItem) : [];
    const emergency = pending?.filter((item) => item.isEmergency).map(emergencyItem) ?? [];
    const emergencyCount = pending && !pending.some((item) => item.dashboardUrgency === 'unknown') ? emergency.length : null;
    const materialsError = this.work.error() || work?.mediaError || this.reports.error() || null;
    const materials = [...(work?.media ?? []), ...(this.reports.error() ? [] : this.reports.value() ?? [])];
    const materialsLoading = this.work.loading() || Boolean(work?.mediaLoading) || this.reports.loading() || (!work && !materialsError);
    const starts = [this.work, this.pending, this.reviewed, this.reports].map((source) => source.loadedAt() ?? 0);
    return {
      title: 'Tổng quan thẩm định', context: 'Chuyên viên phân tích · Nhiệm vụ được giao và báo lỗi trong khu vực phụ trách',
      updatedAt: Math.max(...starts) || null,
      kpis: [
        { id: 'awaiting', label: 'Chờ tôi xác nhận', value: work ? awaiting.length : null, detail: 'Nhiệm vụ được phân công', link: { label: 'Xem nhiệm vụ chờ xác nhận', route: '/missions', query: { focus: 'awaiting-me' } } },
        { id: 'emergency', label: 'Khiếm khuyết khẩn chờ thẩm định', value: emergencyCount, detail: pending ? this.vi.format(pending.length) + ' phát hiện đang chờ' : 'Chưa đủ dữ liệu', tone: emergency.length ? 'danger' : 'neutral', link: { label: 'Xem khiếm khuyết khẩn', route: '/ai-review', query: { status: 'Pending', priority: 'emergency' } } },
        { id: 'pending-materials', label: 'Tư liệu và báo lỗi chờ xử lý', value: materialsError || materialsLoading ? null : materials.length, detail: 'Tư liệu nhiệm vụ và báo lỗi trong vùng', link: { label: 'Xem báo lỗi hiện trường', route: '/field-reports', query: { status: 'InReview' } } },
        { id: 'confirmation', label: 'Tỷ lệ xác nhận phát hiện AI', value: rate === null ? null : this.vi.format(rate) + '%', detail: aiResult ? `${aiResult.confirmed}/${aiResult.count} phát hiện AI đã thẩm định` : 'Chưa đủ dữ liệu', link: { label: 'Xem kết quả thẩm định', route: '/ai-review', query: { status: 'Confirmed' } } },
      ] as readonly DashboardKpi[],
      charts: [this.pendingSeverity(pending), this.reviewOutcomes(outcomes)],
      tabs: [
        { id: 'awaiting', label: 'Chờ tôi xác nhận', rows: awaiting, count: work ? awaiting.length : null, loading: this.work.loading(), error: this.work.error() || undefined, links: [{ label: 'Xem nhiệm vụ chờ xác nhận', route: '/missions', query: { focus: 'awaiting-me' } }] },
        { id: 'emergency', label: 'Khiếm khuyết khẩn chờ thẩm định', rows: emergency, count: emergencyCount, loading: this.pending.loading() || this.work.loading(), error: this.pending.error() || this.work.error() || undefined, urgent: emergency.length > 0, links: [{ label: 'Xem khiếm khuyết khẩn', route: '/ai-review', query: { status: 'Pending', priority: 'emergency' } }] },
        this.materialsTab(materials, materialsError, materialsLoading, work?.mediaTruncatedFrom ?? null),
      ],
      loading: this.work.loading() || this.pending.loading() || this.reviewed.loading() || this.reports.loading(),
      defaultTab: awaiting.length ? 'awaiting' : 'emergency',
      errors: [...new Set([this.work.error(), this.pending.error(), this.reviewed.error(), materialsError]
        .filter((error): error is string => Boolean(error)))],
    };
  });

  protected refresh(): void {
    this.work.refresh();
    this.pending.refresh();
    this.reviewed.refresh();
    this.reports.refresh();
  }
}
