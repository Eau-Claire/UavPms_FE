import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, from, map, mergeMap, Observable, of, switchMap, toArray } from 'rxjs';
import { RouterLink } from '@angular/router';
import { Auth } from '../../../../core/auth/auth';
import { Mission, missionStatusLabel, normalizeMissionStatus } from '../../../../models/missions.models';
import { injectInspectorDashboardSources } from '../../../../core/services/inspector-dashboard-sources';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { inspectorTowerCounts, inspectorWeek } from './inspector-metrics';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { InspectorGroupKey, fieldMissionLink, groupInspectorMissions, myResponseStatus, pollFieldMissions } from '../../data-access/field-dashboard';
import { FieldHomeHeader } from '../field-home-header/field-home-header';

import type { MissionMediaReviewSnapshot } from '../../../../models/missions.models';
import type { UavRecord } from '../../../../models/drone-management.models';

interface InspectorLoad<T> { readonly value: T | null; readonly error: string | null }
interface InspectorObservation {
  readonly id: string; readonly today: boolean; readonly active: boolean;
  readonly detail: InspectorLoad<Mission & { readonly targetsComplete?: boolean }> | null;
  readonly media: InspectorLoad<MissionMediaReviewSnapshot> | null;
  readonly drone: InspectorLoad<UavRecord> | null;
}
interface InspectorSummary {
  readonly towers: InspectorLoad<NonNullable<ReturnType<typeof inspectorTowerCounts>>>;
  readonly media: InspectorLoad<number> & { readonly observed: number; readonly missingIds: ReadonlySet<string> };
  readonly drone: InspectorLoad<UavRecord>;
}

interface MissionGroupView {
  readonly key: InspectorGroupKey;
  readonly title: string;
  readonly empty: string;
  readonly action: string;
  readonly items: readonly Mission[];
  readonly total: number;
}

const INSPECTOR_PREVIEW = 7;
type InspectorListTab = 'flying' | 'upcoming' | 'completed';

type Tone = 'info' | 'warning' | 'danger' | 'success' | 'neutral';

const STATUS_TONES: Record<string, Tone> = {
  PendingAcceptance: 'warning',
  Assigned: 'info',
  Preparing: 'info',
  Ready: 'success',
  InProgress: 'danger',
  Suspended: 'warning',
  Postponed: 'warning',
  Completed: 'success',
};

/** "Việc của tôi" for Inspector / Pilot: my missions grouped by what I have to do next (`GET /missions/my`). */
@Component({
  selector: 'app-inspector-home',
  imports: [DatePipe, NgTemplateOutlet, RouterLink, DataState, FieldHomeHeader, FeedbackToast],
  templateUrl: './inspector-home.html',
  styleUrl: './inspector-home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InspectorHome {
  private readonly auth = inject(Auth);
  private readonly sources = injectInspectorDashboardSources();
  private readonly destroyRef = inject(DestroyRef);

  protected readonly missions = pollFieldMissions();

  private readonly userId = computed(() => this.auth.user()?.id ?? null);
  private readonly now = computed(() => this.missions.loadedAt() ?? Date.now());
  private readonly inspectorMissions = computed(() => {
    const me = this.userId()?.toLowerCase();
    if (!me) return [];
    return (this.missions.value() ?? []).flatMap(mission => {
      const team = (mission.team ?? []).filter(member => member.userId.toLowerCase() !== me || member.assignmentRole.toUpperCase() === 'INSPECTOR');
      return team.some(member => member.userId.toLowerCase() === me && member.status.toLowerCase() === 'active' &&
        member.responseStatus !== 'REPLACED' && member.responseStatus !== 'CANCELLED') ? [{ ...mission, team }] : [];
    });
  });
  protected readonly groups = computed(() => groupInspectorMissions(this.inspectorMissions(), this.userId(), this.now()));

  protected readonly week = computed(() => inspectorWeek(this.missions.error() ? [] : this.inspectorMissions(), this.now()));
  protected readonly formatCount = new Intl.NumberFormat('vi-VN').format;
  protected readonly formatCountOrDash = (value: number | null | undefined): string => typeof value === 'number' ? this.formatCount(value) : '—';
  protected readonly calendarMaximum = computed(() => Math.max(1, ...this.week().map(day => day.items.length)));
  private readonly today = computed(() => this.week()[0].items);
  private readonly metricRun = signal(0);
  private readonly metricPlan = computed(() => {
    this.metricRun();
    if (!this.missions.value() || this.missions.error()) return null;
    const active = this.groups().flying;
    const today = new Set(this.today().map(m => m.id));
    const candidates = [...new Map([...active, ...this.today()].map(m => [m.id, m])).values()];
    return { items: candidates.slice(0, 7), today, primary: candidates[0]?.id };
  });
  private readonly summary = signal<InspectorSummary | null>(null);
  protected readonly towerSummary = computed(() => this.missions.error() ? null : this.summary()?.towers ?? null);
  protected readonly uploadSummary = computed(() => this.missions.error() ? null : this.summary()?.media ?? null);
  protected readonly droneSummary = computed(() => this.missions.error() ? null : this.summary()?.drone ?? null);

  constructor() {
    toObservable(this.metricPlan).pipe(
      switchMap(plan => {
        this.summary.set(null);
        if (!plan) return of(null);
        return from(plan.items).pipe(
          mergeMap(item => this.inspectMission(item, plan.today.has(item.id), item.id === plan.primary), 3),
          toArray(),
          map(rows => this.summarize(rows, plan.today.size, plan.primary)),
        );
      }), takeUntilDestroyed(this.destroyRef),
    ).subscribe(value => this.summary.set(value));
  }

  protected refreshMetrics(): void { this.metricRun.update(value => value + 1); }

  private inspectMission(item: Mission, today: boolean, primary: boolean): Observable<InspectorObservation> {
    const active = normalizeMissionStatus(item.status) === 'InProgress';
    const media = active ? this.safe(this.sources.missions.getMissionMediaReviewStatuses(item.id), 'Không thể tải thông tin tư liệu.') : of(null);
    const detail = today || primary ? this.safe(this.sources.missions.get(item.id), 'Không thể tải chi tiết nhiệm vụ.') : of(null);
    return forkJoin({ media, detail }).pipe(
      switchMap(({ media, detail }) => {
        const droneId = detail?.value?.droneId;
        const drone: Observable<InspectorLoad<UavRecord> | null> = primary && droneId ? this.safe(this.sources.drones.getDrone(droneId), 'Không thể tải tình trạng UAV chính.') : of(null);
        return drone.pipe(map(value => ({ id: item.id, today, active, detail, media, drone: value })));
      }),
    );
  }

  private summarize(rows: readonly InspectorObservation[], expectedToday: number, primary?: string): InspectorSummary {
    const today = rows.filter(row => row.today);
    const details = today.flatMap(row => row.detail?.value && row.detail.value.targetsComplete !== false ? [row.detail.value] : []);
    const towerError = today.find(row => row.detail?.error)?.detail?.error;
    const towers = details.length === expectedToday ? inspectorTowerCounts(details) : null;
    const active = rows.filter(row => row.active);
    const sourceError = active.find(row => row.media?.error)?.media?.error;
    const mediaKnown = active.every(row => row.media?.value && !row.media.value.hasIncompleteRows);
    const missingIds = new Set(active.filter(row => row.media?.value && !row.media.value.hasIncompleteRows &&
      row.media.value.files.length === 0).map(row => row.id));
    const main = rows.find(row => row.id === primary);
    const uav = main?.drone?.value;
    return {
      towers: { value: towers, error: towerError ?? (!towers ? 'Chưa đủ dữ liệu vị trí cột trong phạm vi hiển thị.' : null) },
      media: { value: mediaKnown ? missingIds.size : null,
        observed: active.length, missingIds, error: sourceError ?? (!mediaKnown ? 'Chưa đủ dữ liệu tư liệu.' : null) },
      drone: { value: uav ?? null, error: main?.drone?.error ?? main?.detail?.error ?? null },
    };
  }

  private safe<T>(source: Observable<T>, fallback: string): Observable<InspectorLoad<T>> {
    return source.pipe(map(value => ({ value, error: null })),
      catchError((error: unknown) => of({ value: null, error: describeHttpError(error, fallback) })));
  }

  protected operationalLabel(status?: string | null): string {
    return ({ Available: 'Khả dụng', Reserved: 'Đã đặt trước', InUse: 'Đang sử dụng', Maintenance: 'Bảo trì',
      Unavailable: 'Không khả dụng', Lost: 'Mất liên lạc' } as Record<string, string>)[status ?? ''] ?? '—';
  }

  protected technicalLabel(status?: string | null): string {
    return ({ Healthy: 'Tốt', Warning: 'Cảnh báo', Critical: 'Nghiêm trọng' } as Record<string, string>)[status ?? ''] ?? '—';
  }

  private readonly sections = computed((): readonly MissionGroupView[] => {
    const g = this.groups();
    const sections: MissionGroupView[] = [];
    if (g.awaiting.length) {
      sections.push({ key: 'awaiting', title: 'Chờ tôi xác nhận', empty: '', action: 'Xem và xác nhận', items: g.awaiting, total: g.awaiting.length });
    }
    if (g.checkIn.length) {
      sections.push({ key: 'check-in', title: 'Chờ check-in', empty: '', action: 'Check-in ngay', items: g.checkIn, total: g.checkIn.length });
    }
    const noMedia = this.uploadSummary()?.missingIds;
    const activeQueue = [...g.flying].sort((a, b) => Number(noMedia?.has(b.id) ?? false) - Number(noMedia?.has(a.id) ?? false));
    sections.push(
      { key: 'flying', title: 'Đang triển khai', empty: 'Không có nhiệm vụ đang triển khai.', action: 'Tiếp tục nhiệm vụ', items: activeQueue, total: g.flying.length },
      { key: 'upcoming', title: 'Sắp bay', empty: 'Chưa có chuyến bay sắp tới.', action: 'Chuẩn bị bay', items: g.upcoming, total: g.upcoming.length },
    );
    if (g.paused.length) {
      sections.push({ key: 'paused', title: 'Tạm hoãn / đình chỉ', empty: '', action: 'Xem chi tiết', items: g.paused, total: g.paused.length });
    }
    sections.push({ key: 'completed', title: 'Hoàn thành gần đây', empty: 'Chưa có nhiệm vụ hoàn thành.', action: 'Xem kết quả', items: g.completed, total: g.completedTotal });
    return sections;
  });

  protected readonly listTabs = computed(() => this.sections()
    .filter((section): section is MissionGroupView & { readonly key: InspectorListTab } =>
      section.key === 'flying' || section.key === 'upcoming' || section.key === 'completed',
    )
    .map((section) => ({ ...section, items: section.items.slice(0, INSPECTOR_PREVIEW) })));
  protected readonly urgentSections = computed(() => {
    let remaining = INSPECTOR_PREVIEW;
    return this.sections().flatMap((section) => {
      if (!remaining || section.key === 'flying' || section.key === 'upcoming' || section.key === 'completed') return [];
      const items = section.items.slice(0, remaining);
      remaining -= items.length;
      return [{ ...section, items }];
    });
  });
  protected readonly selectedTab = signal<InspectorListTab | null>(null);
  protected readonly activeTab = computed(() => this.selectedTab()
    ?? this.listTabs().find((tab) => tab.total > 0)?.key
    ?? 'flying');

  protected statusLabel(status: string): string {
    return normalizeMissionStatus(status) === 'InProgress' ? 'Đang triển khai' : missionStatusLabel(status);
  }
  protected readonly link = fieldMissionLink;

  protected statusTone(status: string): Tone {
    return STATUS_TONES[normalizeMissionStatus(status)] ?? 'neutral';
  }

  protected plannedStart(mission: Mission): string | null {
    return mission.plannedStart ?? mission.scheduledStartAt ?? null;
  }

  protected iPostponed(mission: Mission): boolean {
    return myResponseStatus(mission, this.userId()) === 'POSTPONED';
  }

  protected refresh(): void {
    this.refreshMetrics();
    this.missions.refresh();
  }
}
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
