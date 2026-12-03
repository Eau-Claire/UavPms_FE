import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { AnomalyApi } from '../../../analyst-review/data-access/anomaly-api';
import { MonitorApi } from '../../data-access/monitor-api';
import { pollFieldMissions } from '../../data-access/field-dashboard';
import { pollResource } from '../../data-access/polled-resource';
import { FieldHomeHeader } from '../field-home-header/field-home-header';
import { RecentDefectsTable } from '../recent-defects-table/recent-defects-table';
import { FieldAcceptancePanel } from '../field-acceptance-panel/field-acceptance-panel';

export const ANALYST_PENDING_PREVIEW = 5;

/** "Việc của tôi" for Analyst: AI detections waiting for review and recent system defects. */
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
  protected readonly missions = pollFieldMissions();

  protected readonly pending = pollResource(() => this.anomalyApi.listPending({ pageIndex: 1, pageSize: ANALYST_PENDING_PREVIEW }), {
    errorMessage: 'Không thể tải danh sách phát hiện AI chờ duyệt.',
  });
  protected readonly defects = pollResource(() => this.monitorApi.getRecentDefects(this.defectsPage(), 5), {
    errorMessage: 'Không thể tải sự cố gần đây.',
  });

  protected readonly loading = computed(() => this.pending.loading() || this.defects.loading() || this.missions.loading());
  protected readonly loadedAt = computed(() => {
    const times = [this.pending.loadedAt(), this.defects.loadedAt(), this.missions.loadedAt()].filter((t): t is number => t !== null);
    return times.length ? Math.max(...times) : null;
  });

  protected readonly pendingTotal = computed(() => this.pending.value()?.totalCount ?? 0);
  // Chờ duyệt: khẩn cấp trước, rồi mức nghiêm trọng cao hơn, rồi phát hiện gần nhất.
  protected readonly pendingItems = computed(() =>
    [...(this.pending.value()?.items ?? [])]
      .sort((a, b) => {
        if (a.isEmergency !== b.isEmergency) return a.isEmergency ? -1 : 1;
        if (a.severity !== b.severity) return (b.severity ?? 0) - (a.severity ?? 0);
        return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
      })
      .slice(0, ANALYST_PENDING_PREVIEW),
  );

  protected changeDefectsPage(page: number): void {
    this.defectsPage.set(page);
    this.defects.refresh();
  }

  protected refresh(): void {
    this.pending.refresh();
    this.defects.refresh();
    this.missions.refresh();
  }
}
