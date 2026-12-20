import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { Mission, MissionAssignment, MissionMediaReviewSnapshot } from '../../../../models/missions.models';
import {
  AiAnalysisSessionStore,
  StandaloneMediaPreview,
} from '../../../ai-analysis/data-access/ai-analysis-session-store';
import { buildTimeline } from '../../../maintenance/components/ticket-timeline/ticket-timeline';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import {
  canCheckInMission,
  canOperateFlight,
  missionStartBlocker,
} from '../../data-access/mission-access';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionTelemetryService } from '../../data-access/mission-telemetry.service';
import { MissionDetail } from './mission-detail';

@Component({
  imports: [RouterOutlet],
  template: '<router-outlet />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestRootHost {}

const inspectorUser: AuthUser = {
  id: 'u-insp',
  email: 'insp@evn.vn',
  fullName: 'Phi công A',
  role: 'Inspector',
  mustChangePassword: false,
};

const managerUser: AuthUser = {
  id: 'u-mgr',
  email: 'mgr@evn.vn',
  fullName: 'Quản lý A',
  role: 'Manager',
  mustChangePassword: false,
};

const adminUser: AuthUser = { ...managerUser, role: 'SystemAdmin' };

const inspectorSlot: MissionAssignment = {
  id: 'a-insp',
  userId: 'u-insp',
  userName: 'insp',
  userFullName: 'Phi công A',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  checkedInAt: null,
};

function makeMission(overrides: Partial<Mission> = {}): Mission {
  return {
    id: 'm-249',
    missionCode: 'MS-249',
    title: 'Kiểm tra tuyến 110kV',
    assignedToUserId: 'u-insp',
    assignedToUsername: 'Phi công A',
    droneId: 'drone-1',
    droneCode: 'UAV-01',
    status: 'Ready',
    description: '',
    managerId: 'u-mgr',
    createdByFullName: 'Quản lý A',
    managerUsername: 'mgr@evn.vn',
    createdAt: '2026-12-14T00:00:00Z',
    updatedAt: null,
    actualStart: null,
    targets: [],
    team: [inspectorSlot],
    ...overrides,
  };
}

function makeSnapshot(
  files: readonly { id: string; aiProcessingStatus?: string | null; validationStatus?: string }[],
): MissionMediaReviewSnapshot {
  return {
    statuses: new Map(files.map((f) => [f.id, f.validationStatus ?? 'pending'])),
    hasIncompleteRows: false,
    files: files.map((f) => ({
      id: f.id,
      kind: 'image',
      fileUrl: `/m/${f.id}.jpg`,
      validationStatus: f.validationStatus ?? 'pending',
      aiProcessingStatus: f.aiProcessingStatus,
      reviewStatus: 'Pending',
      capturedAt: null,
      createdAt: '2026-12-14T00:00:00Z',
      detectedCount: 0,
    })),
  };
}

describe('FE-REQ-249 FR-005, FR-006 & FR-009: Remove Activity tab, honest AI stepper, and Start/Check-in guards', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  function setupMissionDetail(options: { user?: AuthUser; mission?: Mission; snapshot?: MissionMediaReviewSnapshot }) {
    const realtime = {
      status$: new Subject(),
      aiAnalysisStatus$: new Subject(),
      missionEvents$: new Subject(),
      notifications$: new Subject(),
      resync$: new Subject(),
      maintenanceEvents$: new Subject(),
      connect: vi.fn(),
      joinMission: vi.fn(),
      leaveMission: vi.fn(),
    };
    const m = options.mission ?? makeMission();
    const api = {
      get: vi.fn(() => of(m)),
      getAssignmentsOverview: vi.fn(() =>
        of({
          missionId: m.id,
          totalRequiredCount: 1,
          confirmedCount: 1,
          allConfirmed: true,
          assignments: m.team ?? [],
        }),
      ),
      getMissionDetections: vi.fn(() => of([])),
      getMissionMediaReviewStatuses: vi.fn(() => of(options.snapshot ?? makeSnapshot([]))),
      getMissionMaintenanceTasks: vi.fn(() => of([])),
      getMissionActivities: vi.fn(() => of([])),
      getDroneTelemetryIds: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      imports: [TestRootHost],
      providers: [
        provideRouter([{ path: 'missions/:id', component: MissionDetail }]),
        { provide: Auth, useValue: { user: signal(options.user ?? managerUser), session: signal(null) } },
        { provide: UsersApi, useValue: { getAll: () => of([]), getAssignable: () => of([]), getGeographicScopes: () => of({ userId: 'u-mgr', regions: [] }) } },
        { provide: NotificationsRealtime, useValue: realtime },
        { provide: LinesApi, useValue: { getSpansForTowerLine: vi.fn(() => of([])), getMissionSpanContext: vi.fn(() => of([])) } },
        { provide: MissionsApi, useValue: api },
        {
          provide: MissionTelemetryService,
          useValue: {
            telemetry: signal(null),
            status: signal('disconnected'),
            errorMessage: signal(''),
            connect: vi.fn(),
            disconnect: vi.fn(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TestRootHost);
    const router = TestBed.inject(Router);
    return { fixture, host: fixture.nativeElement as HTMLElement, router, api };
  }

  async function flush(fixture: { detectChanges(): void; whenStable(): Promise<void> }) {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('FR-005 (BUG-5): completely removes Hoạt động tab and redirects ?tab=activity without calling getMissionActivities', async () => {
    const { fixture, host, router, api } = setupMissionDetail({ user: managerUser, mission: makeMission() });
    await router.navigateByUrl('/missions/m-249?tab=activity');
    await flush(fixture);

    const tabs = Array.from(host.querySelectorAll<HTMLButtonElement>('.mission-detail-tabs button'));
    expect(tabs.length).toBeLessThanOrEqual(7);
    expect(tabs.some((b) => b.textContent?.includes('Hoạt động'))).toBe(false);
    expect(host.querySelector('.mission-activity-layout')).toBeNull();
    expect(host.querySelector('.mission-detail-tabs button.active')?.textContent).toContain('Tổng quan');
    expect(router.url).toBe('/missions/m-249?tab=overview');
    expect(api.getMissionActivities).not.toHaveBeenCalled();
    expect(api.getAssignmentsOverview).toHaveBeenCalled();
  });

  it('FR-006 (BUG-6 & Q-249-3=PA1): keeps all 4 AI steps pending on 0 files and marks only Step 1 done on Skipped-only files', async () => {
    // 0 saved files -> all 4 steps pending + "Chưa có dữ liệu"
    const emptyCtx = setupMissionDetail({
      user: adminUser,
      mission: makeMission({ status: 'InProgress' }),
      snapshot: makeSnapshot([]),
    });
    await emptyCtx.router.navigateByUrl('/missions/m-249?tab=processing');
    await flush(emptyCtx.fixture);
    const emptySteps = Array.from(emptyCtx.host.querySelectorAll('.proc-pipeline-flow .step'));
    expect(emptySteps).toHaveLength(4);
    expect(emptySteps.every((s) => s.classList.contains('pending'))).toBe(true);
    expect(emptyCtx.host.querySelector('.processing-hero-pipeline')?.textContent).toContain('Chưa có dữ liệu');
    TestBed.resetTestingModule();

    // Only Skipped files -> ONLY Step 1 done, Steps 2..4 pending + count message
    const skippedCtx = setupMissionDetail({
      user: adminUser,
      mission: makeMission({ status: 'InProgress' }),
      snapshot: makeSnapshot([
        { id: 's1', aiProcessingStatus: 'Skipped' },
        { id: 's2', aiProcessingStatus: 'Skipped' },
      ]),
    });
    await skippedCtx.router.navigateByUrl('/missions/m-249?tab=processing');
    await flush(skippedCtx.fixture);
    const skippedSteps = Array.from(skippedCtx.host.querySelectorAll('.proc-pipeline-flow .step'));
    expect(skippedSteps[0].classList.contains('done')).toBe(true);
    expect(skippedSteps[1].classList.contains('done')).toBe(false);
    expect(skippedSteps[1].classList.contains('pending')).toBe(true);
    expect(skippedSteps[2].classList.contains('pending')).toBe(true);
    expect(skippedSteps[3].classList.contains('pending')).toBe(true);
    expect(skippedCtx.host.querySelector('.processing-hero-pipeline')?.textContent).toContain(
      '2 khung hình chụp thủ công không cần AI phân tích.',
    );
    TestBed.resetTestingModule();

    // Mixed Completed + Skipped (Q-249-3 = PA1) -> 4 steps done + clear summary
    const mixedCtx = setupMissionDetail({
      user: adminUser,
      mission: makeMission({ status: 'InProgress' }),
      snapshot: makeSnapshot([
        { id: 'c1', aiProcessingStatus: 'Completed' },
        { id: 'c2', aiProcessingStatus: 'Completed' },
        { id: 'c3', aiProcessingStatus: 'Completed' },
        { id: 's1', aiProcessingStatus: 'Skipped' },
      ]),
    });
    await mixedCtx.router.navigateByUrl('/missions/m-249?tab=processing');
    await flush(mixedCtx.fixture);
    const mixedSteps = Array.from(mixedCtx.host.querySelectorAll('.proc-pipeline-flow .step'));
    expect(mixedSteps.every((s) => s.classList.contains('done'))).toBe(true);
    expect(mixedCtx.host.querySelector('.processing-hero-pipeline')?.textContent).toContain(
      'AI đã phân tích xong 3 tệp; 1 khung hình chụp thủ công không cần AI phân tích.',
    );
  });

  it('FR-006 (Rà mục e): AiAnalysisSessionStore stays on step 2 during Queued poll and TicketTimeline has no current step when Cancelled', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AiAnalysisSessionStore],
    });
    const store = TestBed.inject(AiAnalysisSessionStore);
    const http = TestBed.inject(HttpTestingController);
    const preview: StandaloneMediaPreview = {
      id: 'media-249',
      file: new File(['img'], 'tower.jpg', { type: 'image/jpeg' }),
      name: 'tower.jpg',
      sizeFormatted: '1.0 MB',
      previewUrl: 'blob:1',
      thumbnailUrl: 'blob:1',
      resolution: '1920 x 1080',
      fps: '-',
      duration: '-',
      durationSeconds: 0,
      kind: 'image',
      status: 'Sẵn sàng kiểm tra',
      progress: 0,
    };
    store.setFiles([preview]);
    store.startAnalysis();
    http.expectOne(`${environment.apiBaseUrl}/ai-analysis/upload`).flush({
      success: true,
      data: { id: 'run-1', status: 'Queued', detections: [] },
    });
    expect(store.processingStep()).toBe(2);

    vi.advanceTimersByTime(1500);
    http.expectOne(`${environment.apiBaseUrl}/ai-analysis/run-1`).flush({
      success: true,
      data: { id: 'run-1', status: 'Queued' },
    });
    expect(store.processingStep()).toBe(2);

    vi.advanceTimersByTime(1500);
    http.expectOne(`${environment.apiBaseUrl}/ai-analysis/run-1`).flush({
      success: true,
      data: { id: 'run-1', status: 'Processing' },
    });
    expect(store.processingStep()).toBe(3);

    store.resetSession();
    http.verify();
    vi.useRealTimers();

    const cancelledTicket: MaintenanceTicket = {
      id: 't-cancel',
      ticketCode: 'TKT-C',
      anomalyId: 'a1',
      managerId: 'mgr-1',
      status: 'Cancelled',
      priority: 'Normal',
      description: 'Hủy',
      createdAt: '2026-12-14T00:00:00Z',
      proofs: [],
    };
    const steps = buildTimeline(cancelledTicket);
    expect(steps.some((step) => step.state === 'current')).toBe(false);
  });

  it('FR-009 (Freeze Corrections #2 & #3): hides Start button from pure Manager while preserving overdue banner; keeps Start disabled with Check-in blocker for Confirmed/Preparing/Assigned and enabled on Ready', async () => {
    // 1. Pure Manager on Ready mission -> no "Bắt đầu nhiệm vụ" button
    const mgrReady = setupMissionDetail({ user: managerUser, mission: makeMission({ status: 'Ready' }) });
    await mgrReady.router.navigateByUrl('/missions/m-249?tab=overview');
    await flush(mgrReady.fixture);
    const startBtnForMgr = Array.from(mgrReady.host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Bắt đầu nhiệm vụ'),
    );
    expect(startBtnForMgr).toBeUndefined();
    TestBed.resetTestingModule();

    // 2. Pure Manager on InProgress overdue mission -> canOperateFlight preserved for overdue alert banner
    expect(canOperateFlight('Manager')).toBe(true);
    const mgrOverdue = setupMissionDetail({
      user: managerUser,
      mission: makeMission({ status: 'InProgress', actualStart: '2026-12-14T01:00:00Z', isOverdue: true }),
    });
    await mgrOverdue.router.navigateByUrl('/missions/m-249?tab=overview');
    await flush(mgrOverdue.fixture);
    expect(TestBed.inject(ToastService).toasts().some((t) => t.message.includes('Nhiệm vụ đã quá giờ kết thúc dự kiến'))).toBe(true);
    TestBed.inject(ToastService).clear();
    TestBed.resetTestingModule();

    // 3. Assigned Inspector on Confirmed mission -> button rendered disabled + Check-in blocker reason
    const inspConfirmed = setupMissionDetail({
      user: inspectorUser,
      mission: makeMission({ status: 'Confirmed', actualStart: null }),
    });
    await inspConfirmed.router.navigateByUrl('/missions/m-249?tab=overview');
    await flush(inspConfirmed.fixture);
    const startBtnConfirmed = Array.from(inspConfirmed.host.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Bắt đầu nhiệm vụ'),
    );
    expect(startBtnConfirmed).toBeDefined();
    expect(startBtnConfirmed?.disabled).toBe(true);
    expect(inspConfirmed.host.querySelector('#start-blocker-reason')?.textContent).toContain('Check-in');
    expect(missionStartBlocker(makeMission({ status: 'Confirmed' }), Date.now())).toContain('Check-in');
    TestBed.resetTestingModule();

    // 4. Assigned Inspector on Ready mission -> Start button enabled
    const inspReady = setupMissionDetail({
      user: inspectorUser,
      mission: makeMission({ status: 'Ready', actualStart: null }),
    });
    await inspReady.router.navigateByUrl('/missions/m-249?tab=overview');
    await flush(inspReady.fixture);
    const startBtnReady = Array.from(inspReady.host.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Bắt đầu nhiệm vụ'),
    );
    expect(startBtnReady).toBeDefined();
    expect(startBtnReady?.disabled).toBe(false);

    // 5. canCheckInMission supports SystemAdmin & multi-role Inspector
    const checkInMission = makeMission({ status: 'Confirmed', team: [inspectorSlot] });
    expect(canCheckInMission(checkInMission, 'SystemAdmin', 'u-insp')).toBe(true);
    expect(canCheckInMission(checkInMission, ['Manager', 'Inspector'], 'u-insp')).toBe(true);
  });
});
