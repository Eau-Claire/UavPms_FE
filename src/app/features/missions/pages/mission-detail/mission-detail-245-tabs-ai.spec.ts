import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { Mission, MissionAssignment, MissionMediaReviewSnapshot } from '../../../../models/missions.models';
import {
  AiAnalysisStatusChangedEvent,
  NotificationsRealtime,
} from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionTelemetryService } from '../../data-access/mission-telemetry.service';
import { MissionDetail } from './mission-detail';

interface CompiledComponentMeta {
  readonly ɵcmp?: {
    readonly styles?: readonly string[];
  };
}

@Component({
  imports: [RouterOutlet],
  template: '<router-outlet />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestRootHost {}

@Component({
  template: '<p data-dummy-media-review>Dummy media review</p>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class DummyMediaReviewChild {}

const inspectorUser: AuthUser = {
  id: 'u-insp-1',
  email: 'insp1@evn.vn',
  fullName: 'Nguyễn Phi Công',
  role: 'Inspector',
  mustChangePassword: false,
};

const managerUser: AuthUser = {
  id: 'u-mgr-1',
  email: 'mgr@evn.vn',
  fullName: 'Trần Quản Lý',
  role: 'Manager',
  mustChangePassword: false,
};

const analystUser: AuthUser = {
  id: 'u-ana-1',
  email: 'ana@evn.vn',
  fullName: 'Lê Phân Tích',
  role: 'Analyst',
  mustChangePassword: false,
};

const inspectorAssignment: MissionAssignment = {
  id: 'a-insp-1',
  userId: 'u-insp-1',
  userName: 'insp1',
  userFullName: 'Nguyễn Phi Công',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  checkedInAt: '2026-12-13T01:00:00Z',
};

function makeMission(overrides: Partial<Mission> = {}): Mission {
  return {
    id: 'm-245',
    missionCode: 'MS-245',
    title: 'Kiểm tra tuyến 110kV',
    assignedToUserId: 'u-insp-1',
    assignedToUsername: 'Nguyễn Phi Công',
    droneCode: 'UAV-01',
    status: 'InProgress',
    description: '',
    managerId: 'u-mgr-1',
    createdByFullName: 'Trần Quản Lý',
    managerUsername: 'mgr@evn.vn',
    createdAt: '2026-12-13T00:00:00Z',
    updatedAt: null,
    targets: [],
    team: [inspectorAssignment],
    ...overrides,
  };
}

function makeSnapshot(
  files: readonly {
    id: string;
    aiProcessingStatus?: string | null;
    validationStatus?: string;
    reviewStatus?: string | null;
  }[],
): MissionMediaReviewSnapshot {
  return {
    statuses: new Map(files.map((file) => [file.id, file.validationStatus ?? 'pending'])),
    hasIncompleteRows: false,
    files: files.map((file) => ({
      id: file.id,
      kind: 'image',
      fileUrl: `/media/${file.id}.jpg`,
      validationStatus: file.validationStatus ?? 'pending',
      aiProcessingStatus: file.aiProcessingStatus,
      reviewStatus: file.reviewStatus ?? 'Pending',
      capturedAt: null,
      createdAt: '2026-12-14T00:00:00Z',
      detectedCount: 0,
    })),
  };
}

describe('FE-REQ-245 MissionDetail F5 AI pipeline, bounded polling, 8-tab URL sync & focus ring', () => {
  let fixture: ComponentFixture<TestRootHost> | undefined;

  afterEach(() => {
    vi.useRealTimers();
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  function setupRouterTest(options: {
    user?: AuthUser;
    mission$?: Subject<Mission>;
    mission?: Mission;
    snapshots?: (() => ReturnType<MissionsApi['getMissionMediaReviewStatuses']>)[];
    initialCanLeave?: boolean;
  } = {}) {
    let canLeave = options.initialCanLeave ?? true;
    let pollIdx = 0;
    const snapshots = options.snapshots ?? [() => of(makeSnapshot([]))];
    const currentUser = options.user ?? inspectorUser;
    const missionData = options.mission ?? makeMission();

    const api = {
      get: vi.fn(() => options.mission$?.asObservable() ?? of(missionData)),
      getAssignmentsOverview: vi.fn(() =>
        of({
          missionId: missionData.id,
          totalRequiredCount: 1,
          confirmedCount: 1,
          allConfirmed: true,
          assignments: missionData.team ?? [],
        }),
      ),
      getMissionDetections: vi.fn(() => of([])),
      getMissionMediaReviewStatuses: vi.fn(() => {
        const idx = Math.min(pollIdx++, snapshots.length - 1);
        return snapshots[idx]();
      }),
      getMissionMaintenanceTasks: vi.fn(() => of([])),
      getMissionActivities: vi.fn(() => of([])),
      getDroneTelemetryIds: vi.fn(() => of([])),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'missions/:id',
            component: MissionDetail,
            children: [
              {
                path: 'media-review',
                canDeactivate: [() => canLeave],
                component: DummyMediaReviewChild,
              },
            ],
          },
        ]),
        {
          provide: Auth,
          useValue: {
            user: signal(currentUser),
            roles: signal([currentUser.role]),
            session: signal({ user: currentUser, accessToken: 'tok', expiresAt: Date.now() + 60_000 }),
          },
        },
        { provide: MissionsApi, useValue: api },
        {
          provide: UsersApi,
          useValue: {
            getAll: () => of([]),
            getAssignable: () => of([]),
            getGeographicScopes: () => of({ userId: currentUser.id, regions: [] }),
          },
        },
        { provide: LinesApi, useValue: { getSpansForTowerLine: () => of([]) } },
        {
          provide: MissionTelemetryService,
          useValue: {
            telemetry: signal(null),
            status: signal('disconnected'),
            errorMessage: signal<string | null>(null),
            connect: vi.fn(),
            disconnect: vi.fn(),
          },
        },
        {
          provide: NotificationsRealtime,
          useValue: {
            status$: new Subject(),
            aiAnalysisStatus$: new Subject<AiAnalysisStatusChangedEvent>(),
            missionEvents$: new Subject(),
            notifications$: new Subject(),
            resync$: new Subject(),
            maintenanceEvents$: new Subject(),
            connect: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
          },
        },
      ],
    });

    TestBed.inject(ToastService);
    const router = TestBed.inject(Router);
    fixture = TestBed.createComponent(TestRootHost);

    return {
      fixture,
      host: fixture.nativeElement as HTMLElement,
      router,
      api,
      setCanLeave: (value: boolean) => {
        canLeave = value;
      },
    };
  }

  async function flushAsync(f: ComponentFixture<TestRootHost>): Promise<void> {
    f.detectChanges();
    await Promise.resolve();
    f.detectChanges();
  }

  it.each([
    {
      label: 'Processing -> step index 2 active',
      files: [
        { id: 'f1', aiProcessingStatus: 'Completed' },
        { id: 'f2', aiProcessingStatus: 'Processing' },
      ],
      stepIndex: 2,
      expectedClass: 'active',
      expectedText: 'Máy chủ đang phân tích dữ liệu.',
    },
    {
      label: 'Queued -> step index 1 active',
      files: [{ id: 'f1', aiProcessingStatus: 'Queued' }],
      stepIndex: 1,
      expectedClass: 'active',
      expectedText: 'Đã tải lên, đang chờ máy chủ phân tích.',
    },
    {
      label: 'Failed -> step index 2 error',
      files: [{ id: 'f1', aiProcessingStatus: 'Failed' }],
      stepIndex: 2,
      expectedClass: 'error',
      expectedText: 'Có tệp xử lý AI thất bại.',
    },
    {
      label: 'All Completed -> step index 3 done',
      files: [
        { id: 'f1', aiProcessingStatus: 'Completed' },
        { id: 'f2', aiProcessingStatus: 'Completed' },
      ],
      stepIndex: 3,
      expectedClass: 'done',
      expectedText: 'Máy chủ đã hoàn tất phân tích các tệp đã tải.',
    },
  ])('FR-003 (A3 F5 rebuild): $label', async ({ files, stepIndex, expectedClass, expectedText }) => {
    const { fixture: f, host, router } = setupRouterTest({
      snapshots: [() => of(makeSnapshot(files))],
    });

    await router.navigateByUrl('/missions/m-245?tab=processing');
    await flushAsync(f);

    const steps = Array.from(host.querySelectorAll('.proc-pipeline-flow .step'));
    expect(steps).toHaveLength(4);
    expect(steps[stepIndex].classList.contains(expectedClass)).toBe(true);
    expect(host.querySelector('.processing-hero-pipeline')?.textContent).toContain(expectedText);
  });

  it('FR-003 + HC-02 (A3 F5 rebuild): missing aiProcessingStatus with pendingreview keeps all steps pending and shows server status unknown', async () => {
    const { fixture: f, host, router } = setupRouterTest({
      snapshots: [() => of(makeSnapshot([{ id: 'f1', aiProcessingStatus: undefined, validationStatus: 'pendingreview' }]))],
    });

    await router.navigateByUrl('/missions/m-245?tab=processing');
    await flushAsync(f);

    const steps = Array.from(host.querySelectorAll('.proc-pipeline-flow .step'));
    expect(steps).toHaveLength(4);
    expect(steps.every((step) => step.classList.contains('pending'))).toBe(true);
    expect(host.querySelector('.processing-hero-pipeline')?.textContent).toContain('Chưa có trạng thái từ máy chủ');
  });

  it('FR-003 (A3 bounded poll): polls every 5000 ms while Queued and stops when Completed', async () => {
    vi.useFakeTimers();
    const { fixture: f, router, api } = setupRouterTest({
      snapshots: [
        () => of(makeSnapshot([{ id: 'f1', aiProcessingStatus: 'Queued' }])),
        () => of(makeSnapshot([{ id: 'f1', aiProcessingStatus: 'Processing' }])),
        () => of(makeSnapshot([{ id: 'f1', aiProcessingStatus: 'Completed' }])),
      ],
    });

    await router.navigateByUrl('/missions/m-245?tab=processing');
    await flushAsync(f);
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5000);
    f.detectChanges();
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(5000);
    f.detectChanges();
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(15_000);
    f.detectChanges();
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(3);
  });

  it('FR-003 (A3 bounded poll): stops polling when switching from processing to overview tab', async () => {
    vi.useFakeTimers();
    const { fixture: f, host, router, api } = setupRouterTest({
      snapshots: [() => of(makeSnapshot([{ id: 'f1', aiProcessingStatus: 'Queued' }]))],
    });

    await router.navigateByUrl('/missions/m-245?tab=processing');
    await flushAsync(f);
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(1);

    const overviewBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.mission-detail-tabs button')).find(
      (btn) => btn.textContent?.includes('Tổng quan'),
    );
    overviewBtn!.click();
    await flushAsync(f);

    await vi.advanceTimersByTimeAsync(15_000);
    f.detectChanges();
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(1);
  });

  it('FR-003 + HC-02 (A3 bounded poll): stops polling and renders [role="alert"] on HTTP 403', async () => {
    vi.useFakeTimers();
    const { fixture: f, host, router, api } = setupRouterTest({
      snapshots: [
        () => of(makeSnapshot([{ id: 'f1', aiProcessingStatus: 'Queued' }])),
        () => throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })),
      ],
    });

    await router.navigateByUrl('/missions/m-245?tab=processing');
    await flushAsync(f);
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5000);
    f.detectChanges();
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.processing-hero-pipeline [role="alert"]')).not.toBeNull();

    await vi.advanceTimersByTimeAsync(15_000);
    f.detectChanges();
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(2);
  });

  it('FR-003 (A3 bounded poll): stops auto-polling after 24 polls, renders limit notice and [data-refresh-ai-status]', async () => {
    vi.useFakeTimers();
    const { fixture: f, host, router, api } = setupRouterTest({
      snapshots: [() => of(makeSnapshot([{ id: 'f1', aiProcessingStatus: 'Queued' }]))],
    });

    await router.navigateByUrl('/missions/m-245?tab=processing');
    await flushAsync(f);
    const initialCalls = api.getMissionMediaReviewStatuses.mock.calls.length;
    expect(initialCalls).toBe(1);

    for (let poll = 0; poll < 24; poll++) {
      await vi.advanceTimersByTimeAsync(5000);
      f.detectChanges();
    }
    const callsAtLimit = api.getMissionMediaReviewStatuses.mock.calls.length;
    expect(callsAtLimit).toBe(25);

    await vi.advanceTimersByTimeAsync(20_000);
    f.detectChanges();
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(25);

    const refreshBtn = host.querySelector<HTMLButtonElement>('[data-refresh-ai-status]');
    expect(refreshBtn).not.toBeNull();
    expect(host.querySelector('.processing-hero-pipeline')?.textContent).toMatch(/giới hạn|tự động|làm mới/i);

    refreshBtn!.click();
    await flushAsync(f);
    expect(api.getMissionMediaReviewStatuses).toHaveBeenCalledTimes(26);
  });

  it('FR-004 (B1): preserves /missions/m-245/media-review when api.get resolves asynchronously', async () => {
    const mission$ = new Subject<Mission>();
    const { fixture: f, host, router } = setupRouterTest({ mission$, user: managerUser });

    await router.navigateByUrl('/missions/m-245/media-review');
    await flushAsync(f);

    mission$.next(makeMission({ status: 'InProgress' }));
    await flushAsync(f);
    await f.whenStable();
    f.detectChanges();

    expect(router.url).toBe('/missions/m-245/media-review');
    const activeTab = host.querySelector('.mission-detail-tabs button.active');
    expect(activeTab).not.toBeNull();
    expect(activeTab?.textContent).toContain('Thẩm định tư liệu');
  });

  it('FR-004 (B1): keeps media-review tab and URL when canDeactivate blocks, and switches both when allowed', async () => {
    const { fixture: f, host, router, setCanLeave } = setupRouterTest({
      user: managerUser,
      initialCanLeave: false,
    });

    await router.navigateByUrl('/missions/m-245/media-review');
    await flushAsync(f);

    const resultsTab = Array.from(host.querySelectorAll<HTMLButtonElement>('.mission-detail-tabs button')).find((btn) =>
      btn.textContent?.includes('Kết quả thẩm định'),
    )!;
    resultsTab.click();
    await f.whenStable();
    f.detectChanges();

    expect(router.url).toBe('/missions/m-245/media-review');
    expect(host.querySelector('.mission-detail-tabs button.active')?.textContent).toContain('Thẩm định tư liệu');

    setCanLeave(true);
    resultsTab.click();
    await f.whenStable();
    f.detectChanges();

    expect(router.url).toBe('/missions/m-245?tab=results');
    expect(host.querySelector('.mission-detail-tabs button.active')?.textContent).toContain('Kết quả thẩm định');
  });

  it('FR-004 (B1): synchronizes all 8 tabs with URL, handles null ?tab back navigation, and corrects ?tab=upload on Completed mission', async () => {
    const { fixture: f, host, router } = setupRouterTest({ user: managerUser });

    await router.navigateByUrl('/missions/m-245?tab=results');
    await flushAsync(f);
    expect(host.querySelector('.mission-detail-tabs button.active')?.textContent).toContain('Kết quả thẩm định');

    // Back to URL without ?tab query param -> must reset active tab to overview.
    await router.navigateByUrl('/missions/m-245');
    await flushAsync(f);
    expect(host.querySelector('.mission-detail-tabs button.active')?.textContent).toContain('Tổng quan');

    const tabCases = [
      { label: 'Tổng quan', expectedUrl: '/missions/m-245?tab=overview' },
      { label: 'Tải dữ liệu', expectedUrl: '/missions/m-245?tab=upload' },
      { label: 'Xử lý dữ liệu', expectedUrl: '/missions/m-245?tab=processing' },
      { label: 'Thẩm định tư liệu', expectedUrl: '/missions/m-245/media-review' },
      { label: 'Kết quả thẩm định', expectedUrl: '/missions/m-245?tab=results' },
      { label: 'Cột điện', expectedUrl: '/missions/m-245?tab=towers' },
      { label: 'Bảo trì', expectedUrl: '/missions/m-245?tab=maintenance' },
      { label: 'Hoạt động', expectedUrl: '/missions/m-245?tab=activity' },
    ] as const;

    for (const item of tabCases) {
      const btn = Array.from(host.querySelectorAll<HTMLButtonElement>('.mission-detail-tabs button')).find((b) =>
        b.textContent?.includes(item.label),
      );
      expect(btn).toBeTruthy();
      btn!.click();
      await f.whenStable();
      f.detectChanges();
      expect(router.url).toBe(item.expectedUrl);
      expect(host.querySelector('.mission-detail-tabs button.active')?.textContent).toContain(item.label);
    }

    // Completed mission with ?tab=upload must downgrade to overview and correct URL.
    f.destroy();
    const completedSetup = setupRouterTest({
      user: managerUser,
      mission: makeMission({ status: 'Completed' }),
    });
    await completedSetup.router.navigateByUrl('/missions/m-245?tab=upload');
    await flushAsync(completedSetup.fixture);
    await completedSetup.fixture.whenStable();
    completedSetup.fixture.detectChanges();

    expect(completedSetup.router.url).toBe('/missions/m-245?tab=overview');
    expect(completedSetup.host.querySelector('.mission-detail-tabs button.active')?.textContent).toContain('Tổng quan');
  });

  it('HC-04: hides upload and processing tabs for Analyst even on InProgress mission', async () => {
    const { fixture: f, host, router } = setupRouterTest({ user: analystUser });
    await router.navigateByUrl('/missions/m-245');
    await flushAsync(f);

    const labels = Array.from(host.querySelectorAll<HTMLButtonElement>('.mission-detail-tabs button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(labels.some((l) => l?.includes('Tải dữ liệu'))).toBe(false);
    expect(labels.some((l) => l?.includes('Xử lý dữ liệu'))).toBe(false);
  });

  it('FR-005 (B2): MissionDetail stylesheet defines :focus:not(:focus-visible) and :focus-visible on .mission-detail-tabs and .review-status-tabs', () => {
    const styles = ((MissionDetail as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).toMatch(/\.mission-detail-tabs\s+button[^}]*:focus:not\(:focus-visible\)/);
    expect(styles).toMatch(/\.mission-detail-tabs\s+button[^}]*:focus-visible/);
    expect(styles).toMatch(/\.review-status-tabs\s+button[^}]*:focus:not\(:focus-visible\)/);
    expect(styles).toMatch(/\.review-status-tabs\s+button[^}]*:focus-visible/);
  });
});
