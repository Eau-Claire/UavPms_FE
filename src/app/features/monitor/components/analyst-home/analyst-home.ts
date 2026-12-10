import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { Mission, missionStatusLabel, normalizeMissionStatus } from '../../../../models/missions.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { statusColorClass } from '../../../../shared/status/status';
import { AnomalyApi } from '../../../analyst-review/data-access/anomaly-api';
import { MonitorApi } from '../../data-access/monitor-api';
import { fieldMissionLink, pollFieldMissions } from '../../data-access/field-dashboard';
import { pollResource } from '../../data-access/polled-resource';
import { FieldHomeHeader } from '../field-home-header/field-home-header';
import { RecentDefectsTable } from '../recent-defects-table/recent-defects-table';
import { FieldAcceptancePanel } from '../field-acceptance-panel/field-acceptance-panel';

import { DASHBOARD_PAGE_SIZE, confirmedRatio, pendingQueue, reviewMetrics, scanAnomalies } from './analyst-dashboard-metrics';

export const ANALYST_PENDING_PREVIEW = 5;
export const ANALYST_MISSION_PREVIEW = 5;

const ACTIVE_MISSION_STATUSES = new Set([
  'PendingAcceptance',
  'Confirmed',
  'Assigned',
  'Preparing',
  'Ready',
  'InProgress',
]);

const missionSortTime = (mission: Mission): number => {
  const raw = mission.plannedStart ?? mission.scheduledStartAt ?? mission.createdAt ?? '';
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
};

/** "Việc của tôi" for Analyst: AI detections waiting for review, my missions, and recent system defects. */
@Component({
  selector: 'app-analyst-home',
  imports: [DatePipe, RouterLink, DataState, FieldHomeHeader, RecentDefectsTable, FieldAcceptancePanel],
  templateUrl: './analyst-home.html',
  styleUrl: './analyst-home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalystHome {
  private readonly anomalyApi = inject(AnomalyApi);
  private readonly monitorApi = inject(MonitorApi);
  private readonly defectsPage = signal(1);
  protected readonly activeTab = signal<'pending' | 'missions' | 'defects'>('pending');
  protected readonly missions = pollFieldMissions();

  private readonly vi = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

  protected readonly pending = pollResource(
    () => scanAnomalies((pageIndex) => this.anomalyApi.listPending({ pageIndex, pageSize: DASHBOARD_PAGE_SIZE, strictDashboard: true }))
      .pipe(map(pendingQueue)),
    { errorMessage: 'Không thể tải đầy đủ hàng đợi thẩm định.' },
  );
  protected readonly reviewed = pollResource(
    () => forkJoin((['Confirmed', 'Resolved', 'Rejected'] as const).map((status) =>
      scanAnomalies((pageIndex) => this.anomalyApi.listReviewed(status, { pageIndex, pageSize: DASHBOARD_PAGE_SIZE, strictDashboard: true })),
    )).pipe(map((cohorts) => reviewMetrics(cohorts.flat()))),
    { errorMessage: 'Không thể tải đầy đủ kết quả thẩm định.' },
  );
  protected readonly defects = pollResource(() => this.monitorApi.getRecentDefects(this.defectsPage(), 5), {
    errorMessage: 'Không thể tải khiếm khuyết gần đây.',
  });

  protected readonly loading = computed(() => this.pending.loading() || this.reviewed.loading() || this.defects.loading() || this.missions.loading());
  protected readonly loadedAt = computed(() => {
    const times = [this.pending.loadedAt(), this.reviewed.loadedAt(), this.defects.loadedAt(), this.missions.loadedAt()].filter((t): t is number => t !== null);
    return times.length ? Math.max(...times) : null;
  });

  protected readonly pendingTotal = computed(() => this.pending.error() ? null : this.pending.value()?.length ?? null);
  protected readonly emergencyTotal = computed(() => {
    const rows = this.pending.error() ? undefined : this.pending.value();
    return !rows || rows.some((item) => item.dashboardUrgency === 'unknown') ? null : rows.filter((item) => item.isEmergency).length;
  });
  protected readonly pendingItems = computed(() => this.pending.error() ? [] : (this.pending.value() ?? []).slice(0, ANALYST_PENDING_PREVIEW));
  protected readonly review = computed(() => this.reviewed.error() ? undefined : this.reviewed.value());
  protected readonly myMissionsTotal = computed(() => this.missions.error() ? null : this.missions.value()?.length ?? null);
  protected readonly activeMissionsCount = computed(() => this.missions.error() ? null :
    this.missions.value()?.filter((m) => ACTIVE_MISSION_STATUSES.has(normalizeMissionStatus(m.status))).length ?? null,
  );

  protected number(value: number | null | undefined): string {
    return value == null ? '—' : this.vi.format(value);
  }

  protected percent(value: number | null): string {
    return value == null ? '—' : this.number(value) + '%';
  }

  protected readonly ratio = confirmedRatio;

  // Nhiệm vụ của tôi: sắp xếp theo kế hoạch bay hoặc thời điểm tạo gần nhất.
  protected readonly myMissionsPreview = computed(() =>
    [...(this.missions.value() ?? [])]
      .sort((a, b) => missionSortTime(b) - missionSortTime(a))
      .slice(0, ANALYST_MISSION_PREVIEW),
  );

  protected readonly missionLink = fieldMissionLink;

  protected statusLabel(status: string): string {
    const normalized = normalizeMissionStatus(status);
    if (normalized === 'Completed') return 'Hoàn thành';
    return missionStatusLabel(normalized);
  }

  protected statusClass(status: string): string {
    return statusColorClass(normalizeMissionStatus(status));
  }

  protected missionPlannedAt(mission: Mission): string | null {
    return mission.plannedStart ?? mission.scheduledStartAt ?? null;
  }

  protected changeDefectsPage(page: number): void {
    this.defectsPage.set(page);
    this.defects.refresh();
  }

  protected refresh(): void {
    this.pending.refresh();
    this.reviewed.refresh();
    this.defects.refresh();
    this.missions.refresh();
  }
}
