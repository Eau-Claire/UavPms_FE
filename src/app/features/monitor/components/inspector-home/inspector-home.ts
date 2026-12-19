import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, from, map, mergeMap, Observable, of, switchMap, toArray } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { injectInspectorDashboardSources } from '../../../../core/services/inspector-dashboard-sources';
import { UavRecord } from '../../../../models/drone-management.models';
import { Mission, missionStatusLabel, normalizeMissionStatus } from '../../../../models/missions.models';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { formatVietnamDateTime } from '../../../../shared/utils/date-format.util';
import { groupInspectorMissions, pollFieldMissions } from '../../data-access/field-dashboard';
import { DashboardChart, DashboardItem, DashboardTone, DashboardView, UnifiedDashboardShell } from '../unified-dashboard-shell/unified-dashboard-shell';
import { inspectorWeek } from './inspector-metrics';

interface Load<T> { readonly value: T | null; readonly error?: string }
interface MediaObservation { readonly id: string; readonly missing: boolean }
interface DroneObservation { readonly id: string; readonly record: Load<UavRecord> }
interface InspectorPlan { readonly active: readonly Mission[]; readonly fleet: readonly Mission[] }
interface InspectorSummary {
  readonly media: Load<readonly MediaObservation[]>;
  readonly drones: Load<readonly DroneObservation[]>;
}

const MAX_MEDIA_LOOKUPS = 12;
const MAX_CHECK_IN_LOOKUPS = 30;
const MAX_UAV_MISSIONS = 10;
const MAX_UAV_ROWS = 5;
const LOOKUP_CONCURRENCY = 3;
const VI_NUMBER = new Intl.NumberFormat('vi-VN');

const missionStart = (mission: Mission) => mission.plannedStart ?? mission.scheduledStartAt;
const missionTimestamp = (mission: Mission) => Date.parse(missionStart(mission) ?? '');
const ownsAssignment = (mission: Mission, userId: string): Mission | null => {
  const team = mission.team?.filter(member =>
    member.userId.toLowerCase() === userId && member.assignmentRole.toUpperCase() === 'INSPECTOR' &&
    member.status.toLowerCase() === 'active' && !['REPLACED', 'CANCELLED'].includes(member.responseStatus ?? ''),
  );
  return team?.length ? { ...mission, team } : null;
};
const isOperational = (mission: Mission) => !['Draft', 'Cancelled', 'Completed'].includes(normalizeMissionStatus(mission.status));

function missionRow(mission: Mission, label: string, tone: DashboardTone, tab?: 'upload'): DashboardItem {
  const start = missionStart(mission);
  return {
    id: mission.id,
    title: mission.missionCode || '—',
    context: [mission.title, mission.regionName].filter(Boolean).join(' · ') || '—',
    meta: start ? formatVietnamDateTime(start) : '—',
    status: missionStatusLabel(mission.status),
    tone,
    action: { label, route: ['/missions', mission.id], ...(tab ? { query: { tab } } : {}) },
  };
}

function readyState(drone: UavRecord): { label: string; tone: DashboardTone; ready: boolean | null } {
  if (drone.isActive === false || ['Maintenance', 'Unavailable', 'Lost'].includes(drone.operationalStatus) ||
      drone.technicalHealth === 'Critical') {
    return { label: 'Không sẵn sàng', tone: 'danger', ready: false };
  }
  if (drone.technicalHealth === 'Warning') return { label: 'Cảnh báo kỹ thuật', tone: 'warning', ready: false };
  if (drone.operationalStatus === 'InUse') return { label: 'Đang sử dụng', tone: 'neutral', ready: false };
  const validUntil = drone.lastTechnicalInspection?.validUntil;
  if (validUntil && Number.isFinite(Date.parse(validUntil)) && Date.parse(validUntil) <= Date.now()) {
    return { label: 'Kiểm tra đã hết hạn', tone: 'danger', ready: false };
  }
  if (drone.technicalHealth === 'Unknown') return { label: 'Chưa kiểm định', tone: 'warning', ready: false };
  if (drone.technicalHealth === 'Healthy' && ['Available', 'Reserved'].includes(drone.operationalStatus)) {
    return { label: 'Tình trạng tốt', tone: 'navy', ready: true };
  }
  return { label: '—', tone: 'neutral', ready: null };
}

@Component({
  selector: 'app-inspector-home',
  imports: [UnifiedDashboardShell],
  templateUrl: './inspector-home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InspectorHome {
  private readonly auth = inject(Auth);
  private readonly sources = injectInspectorDashboardSources();
  private readonly destroyRef = inject(DestroyRef);
  protected readonly missions = pollFieldMissions();
  private readonly now = computed(() => this.missions.loadedAt() ?? Date.now());
  private readonly current = computed(() => {
    const userId = this.auth.user()?.id?.toLowerCase();
    const rows = this.missions.error() ? undefined : this.missions.value();
    if (!userId || !rows) return null;
    const assigned = rows.flatMap(mission => {
      const owned = ownsAssignment(mission, userId);
      return owned && isOperational(owned) ? [owned] : [];
    });
    return [...new Map(assigned.map(mission => [mission.id, mission])).values()];
  });
  private readonly checkIns = signal<{
    cohort: readonly Mission[];
    result: Load<ReadonlyMap<string, string | null>>;
  } | null>(null);
  private readonly checkInResult = computed(() => {
    const state = this.checkIns();
    return state && state.cohort === this.current() ? state.result : null;
  });
  private readonly groups = computed(() => {
    const verified = this.checkInResult()?.value;
    const missions = (this.current() ?? []).flatMap(mission => {
      if (normalizeMissionStatus(mission.status) !== 'Confirmed') return [mission];
      if (!verified?.has(mission.id)) return [];
      return [{ ...mission, team: mission.team?.map(member => ({
        ...member, checkedInAt: verified.get(mission.id),
      })) }];
    });
    return groupInspectorMissions(missions, this.auth.user()?.id, this.now());
  });
  private readonly week = computed(() => inspectorWeek(this.current() ?? [], this.now()));
  private readonly today = computed(() => this.week()[0].items);
  private readonly unknownSchedule = computed(() => this.current()?.some(mission => !Number.isFinite(missionTimestamp(mission))));
  private readonly refreshId = signal(0);
  private readonly plan = computed((): InspectorPlan | null => {
    this.refreshId();
    const missions = this.current();
    if (!missions) return null;
    const { flying, paused } = groupInspectorMissions(missions, this.auth.user()?.id, this.now());
    const ignored = new Set(paused.map(mission => mission.id));
    const candidates = [...flying, ...this.today().filter(mission => !ignored.has(mission.id))];
    return { active: flying, fleet: [...new Map(candidates.map(mission => [mission.id, mission])).values()] };
  });
  private readonly summary = signal<InspectorSummary | null>(null);

  constructor() {
    toObservable(computed(() => ({ cohort: this.current(), refresh: this.refreshId() }))).pipe(
      switchMap(({ cohort }) => {
        const userId = this.auth.user()?.id;
        if (!cohort || !userId) return of(null);
        const confirmed = cohort.filter(mission => normalizeMissionStatus(mission.status) === 'Confirmed');
        if (confirmed.length > MAX_CHECK_IN_LOOKUPS) {
          return of({ cohort, result: { value: null, error: 'Chưa đủ dữ liệu Check-in.' } });
        }
        const checks = from(confirmed).pipe(
          mergeMap(mission => this.sources.missions.getInspectorCheckIn(mission.id, userId)
            .pipe(map(time => [mission.id, time] as const)), LOOKUP_CONCURRENCY),
          toArray(), map(rows => new Map(rows)),
        );
        return this.safe(checks, 'Không thể tải trạng thái Check-in.').pipe(map(result => ({ cohort, result })));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(state => this.checkIns.set(state));

    toObservable(this.plan).pipe(
      switchMap(plan => {
        this.summary.set(null);
        if (!plan) return of(null);
        return forkJoin({ media: this.readMedia(plan.active), drones: this.readDrones(plan.fleet) });
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(value => this.summary.set(value));
  }

  private safe<T>(source: Observable<T>, fallback: string): Observable<Load<T>> {
    return source.pipe(map(value => ({ value })),
      catchError((error: unknown) => of({ value: null, error: describeHttpError(error, fallback) })));
  }

  private readMedia(missions: readonly Mission[]): Observable<Load<readonly MediaObservation[]>> {
    if (missions.length > MAX_MEDIA_LOOKUPS) return of({ value: null, error: 'Chưa đủ dữ liệu tư liệu cho tất cả nhiệm vụ đang thực hiện.' });
    return from(missions).pipe(
      mergeMap(mission => this.safe(this.sources.missions.getMissionMediaReviewStatuses(mission.id).pipe(
        map(response => {
          if (response.hasIncompleteRows) throw new Error('Thiếu metadata tư liệu');
          return { id: mission.id, missing: response.files.length === 0 };
        }),
      ), 'Không thể tải thông tin tư liệu.'), LOOKUP_CONCURRENCY),
      toArray(),
      map(results => {
        const error = results.find(result => result.error)?.error;
        return error ? { value: null, error } : { value: results.flatMap(result => result.value ? [result.value] : []) };
      }),
    );
  }

  private readDrones(missions: readonly Mission[]): Observable<Load<readonly DroneObservation[]>> {
    if (missions.length > MAX_UAV_MISSIONS) return of({ value: null, error: 'Chưa đủ dữ liệu UAV cho tất cả nhiệm vụ trong ca.' });
    return from(missions).pipe(
      mergeMap((mission, index) => (mission.droneId ? of<Load<string>>({ value: mission.droneId }) :
        this.safe(this.sources.missions.get(mission.id).pipe(map(detail => detail.droneId ?? '')), 'Không thể tải UAV được giao.')).pipe(map(result => ({ index, ...result }))), LOOKUP_CONCURRENCY),
      toArray(),
      switchMap(results => {
        const error = results.find(result => result.error)?.error;
        if (error) return of({ value: null, error });
        const ids = [...new Set(results.sort((a, b) => a.index - b.index).flatMap(result => result.value ? [result.value] : []))];
        if (!ids.length) return of({ value: [] });
        return from(ids).pipe(
          mergeMap(id => this.safe(this.sources.drones.getDrone(id).pipe(map(drone => {
            if (!drone || !drone.code) throw new Error('Thiếu thông tin UAV');
            return drone;
          })), 'Không thể tải tình trạng UAV chính.').pipe(map(record => ({ id, record }))), LOOKUP_CONCURRENCY),
          toArray(),
          map(rows => {
            const ordered = ids.flatMap(id => rows.filter(row => row.id === id));
            return { value: ordered, error: ordered.find(row => row.record.error)?.record.error };
          }),
        );
      }),
    );
  }

  private readonly availability = computed(() => {
    const rows = this.summary()?.drones.value;
    if (!rows) return null;
    const states = rows.map(row => row.record.value ? readyState(row.record.value) : null);
    if (states.some(state => state?.ready == null)) return null;
    return { ready: states.filter(state => state?.ready).length, total: states.length };
  });

  private readonly todayQueue = computed(() => {
    const scope = new Set(this.today().map(mission => mission.id));
    const groups = this.groups();
    const checkIn = groups.checkIn.filter(mission => scope.has(mission.id));
    const ready = groups.upcoming.filter(mission => scope.has(mission.id) && normalizeMissionStatus(mission.status) === 'Ready');
    const active = groups.flying.filter(mission => scope.has(mission.id));
    return {
      checkIn,
      rows: [
        ...checkIn.map(mission => missionRow(mission, 'Mở Check-in', 'warning')),
        ...ready.map(mission => missionRow(mission, 'Mở nhiệm vụ', 'navy')),
        ...active.map(mission => missionRow(mission, 'Tiếp tục nhiệm vụ', 'navy')),
      ],
    };
  });

  private readonly scheduleChart = computed((): DashboardChart => {
    const label = 'Lịch nhiệm vụ bay 7 ngày tới';
    if (!this.current() || this.unknownSchedule() || !this.checkInResult()?.value) return { id: 'flight-week', label, bars: [] };
    const checkIn = new Set(this.groups().checkIn.map(mission => mission.id));
    const awaiting = new Set(this.current()?.filter(mission => normalizeMissionStatus(mission.status) === 'PendingAcceptance').map(mission => mission.id));
    return {
      id: 'flight-week', label,
      max: Math.max(1, ...this.week().map(day => day.items.length)),
      bars: this.week().map(day => {
        const late = day.items.filter(mission => checkIn.has(mission.id) && missionTimestamp(mission) < this.now());
        const wait = day.items.filter(mission => awaiting.has(mission.id) ||
          checkIn.has(mission.id) && missionTimestamp(mission) >= this.now());
        return {
          id: day.date, label: day.label,
          value: VI_NUMBER.format(day.items.length),
          segments: [
            { value: day.items.length - wait.length - late.length, tone: 'navy' },
            { value: wait.length, tone: 'warning' },
            { value: late.length, tone: 'danger' },
          ],
        };
      }),
    };
  });

  private readonly fleetChart = computed((): DashboardChart => ({
    id: 'uav-readiness',
    label: 'Tình trạng UAV chính được giao',
    marker: 'primary-uav',
    max: 1,
    bars: (this.summary()?.drones.value ?? []).slice(0, MAX_UAV_ROWS).map(({ id, record }) => {
      const state = record.value ? readyState(record.value) : { label: '—', tone: 'neutral' as const, ready: null };
      return { id, label: record.value?.code || '—', value: state.label,
        segments: state.ready === null ? [] : [{ value: 1, tone: state.tone }] };
    }),
  }));

  protected readonly view = computed((): DashboardView => {
    const loaded = this.current() !== null;
    const missionError = this.missions.error() ?? undefined;
    const media = this.summary()?.media;
    const drones = this.summary()?.drones;
    const noMedia = new Set(media?.value?.filter(row => row.missing).map(row => row.id));
    const awaitRows = this.groups().awaiting.map(mission => missionRow(mission, 'Xác nhận', 'warning'));
    const uploads = this.groups().flying.filter(mission => noMedia.has(mission.id))
      .map(mission => missionRow(mission, 'Tải tư liệu', 'navy', 'upload'));
    const today = this.todayQueue();
    const availability = this.availability();
    const unknownSchedule = this.unknownSchedule();
    const checkIns = this.checkInResult();
    const flightVerified = loaded && !unknownSchedule && !!checkIns?.value;
    const relatedErrors = [missionError, checkIns?.error, media?.error, drones?.error].filter((error): error is string => Boolean(error));
    return {
      title: 'Tổng quan kiểm tra viên',
      context: ['Kiểm tra viên', this.auth.user()?.fullName, 'Nhiệm vụ được giao', 'Giờ Việt Nam (UTC+7)'].filter(Boolean).join(' · '),
      updatedAt: this.missions.loadedAt(),
      loading: this.missions.loading(),
      errors: relatedErrors,
      kpis: [
        { id: 'awaiting', label: 'Chờ tôi xác nhận', value: loaded ? awaitRows.length : null, detail: 'Phân công đang chờ phản hồi',
          tone: awaitRows.length ? 'warning' : 'neutral', link: { label: 'Hồ sơ chờ tôi xác nhận', route: '/missions', query: { focus: 'awaiting-me' } } },
        { id: 'today', label: 'Nhiệm vụ hôm nay cần bay', value: flightVerified ? today.rows.length : null,
          detail: 'Chờ Check-in: ' + (flightVerified ? VI_NUMBER.format(today.checkIn.length) : '—'),
          tone: today.checkIn.length ? 'warning' : 'neutral' },
        { id: 'no-media', label: 'Đang thực hiện, chưa có tư liệu', value: media?.value ? uploads.length : null,
          detail: media?.value ? 'Đã kiểm tra ' + VI_NUMBER.format(media.value.length) + ' nhiệm vụ' : 'Dựa trên tư liệu đã xác minh' },
        { id: 'uav-ready', label: 'UAV chính có tình trạng tốt', value: availability?.ready ?? null,
          detail: availability ? 'Trong ' + VI_NUMBER.format(availability.total) + ' UAV chính được giao' : 'Không thay thế kiểm tra trước bay' },
      ],
      charts: [this.scheduleChart(), this.fleetChart()],
      tabs: [
        { id: 'awaiting', label: 'Chờ tôi xác nhận', count: loaded ? awaitRows.length : null, rows: awaitRows,
          error: missionError, loading: this.missions.loading(), urgent: awaitRows.length > 0,
          links: [{ label: 'Xem nhiệm vụ chờ xác nhận', route: '/missions', query: { focus: 'awaiting-me' } }] },
        { id: 'flight-today', label: 'Hôm nay cần Check-in & bay', count: flightVerified ? today.rows.length : null,
          rows: today.rows, error: missionError ?? checkIns?.error, loading: this.missions.loading() || (loaded && !checkIns), urgent: today.checkIn.length > 0,
          links: [{ label: 'Mở danh sách nhiệm vụ của tôi', route: '/missions' }] },
        { id: 'upload', label: 'Đang thực hiện, chưa có tư liệu', count: media?.value ? uploads.length : null,
          rows: uploads, error: missionError ?? media?.error, loading: loaded && !media,
          links: [{ label: 'Xem nhiệm vụ đang thực hiện', route: '/missions', query: { status: 'InProgress' } }] },
      ],
      defaultTab: !awaitRows.length && today.rows.length ? 'flight-today' : 'awaiting',
    };
  });

  protected refresh(): void {
    this.checkIns.set(null);
    this.missions.refresh();
    this.refreshId.update(value => value + 1);
  }
}
