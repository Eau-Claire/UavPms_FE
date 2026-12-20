import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { UsersApi } from '../../../users/data-access/users-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { Mission, MissionAssignment } from '../../../../models/missions.models';
import { UserRecord } from '../../../../models/users.models';
import { AiAnalysisStatusChangedEvent, NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { formatMissionApprover } from '../../data-access/mission-access';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionDetail } from './mission-detail';

const inspector1: MissionAssignment = {
  id: 'a-insp-1',
  userId: 'u-insp-1',
  userName: 'insp1',
  userFullName: 'Nguyễn Phi Công 1',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  checkedInAt: '2026-12-13T01:00:00Z',
};

const inspector2: MissionAssignment = {
  id: 'a-insp-2',
  userId: 'u-insp-2',
  userName: 'insp2',
  userFullName: 'Lê Phi Công 2',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  checkedInAt: null,
};

const analystSlot: MissionAssignment = {
  id: 'a-ana-1',
  userId: 'u-ana-1',
  userName: 'ana1',
  userFullName: 'Trần Phân Tích',
  assignmentRole: 'ANALYST',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  checkedInAt: null,
};

const techSlot: MissionAssignment = {
  id: 'a-tech-1',
  userId: 'u-tech-1',
  userName: 'tech1',
  userFullName: 'Phạm Kỹ Thuật',
  assignmentRole: 'TECHNICIAN',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  checkedInAt: null,
};

const makeMission = (overrides: Partial<Mission> = {}): Mission => ({
  id: 'm-241',
  missionCode: 'MS-241',
  title: 'Kiểm tra tuyến 110kV',
  assignedToUserId: 'u-insp-1',
  assignedToUsername: 'Nguyễn Phi Công 1',
  droneCode: 'UAV-01',
  status: 'InProgress',
  description: '',
  managerId: 'mgr-1',
  createdByFullName: undefined,
  managerUsername: 'mgr@evn.vn',
  confirmationDeadline: '2026-12-13T12:00:00Z',
  createdAt: '2026-12-12T00:00:00Z',
  updatedAt: null,
  targets: [],
  team: [inspector1, analystSlot, techSlot],
  ...overrides,
});

const managerAuth: AuthUser = {
  id: 'mgr-1',
  email: 'mgr@evn.vn',
  fullName: 'Quản lý A',
  role: 'Manager',
  mustChangePassword: false,
};

const inspectorAuth: AuthUser = {
  id: 'u-insp-1',
  email: 'insp1@evn.vn',
  fullName: 'Nguyễn Phi Công 1',
  role: 'Inspector',
  mustChangePassword: false,
};

describe('FE-REQ-241 — MissionDetail URL tab, compact team/check-in, approver name, header status', () => {
  let fixture: ComponentFixture<MissionDetail> | undefined;

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    document.querySelectorAll('.app-content').forEach((el) => el.remove());
  });

  function setup(options: {
    mission?: Mission | (() => Mission);
    user?: AuthUser;
    initialTab?: string;
    users?: readonly UserRecord[];
  } = {}) {
    const query$ = new BehaviorSubject<ParamMap>(
      convertToParamMap(options.initialTab ? { tab: options.initialTab } : {}),
    );
    const missionArg = options.mission;
    const getMission: () => Mission = typeof missionArg === 'function'
      ? missionArg
      : () => missionArg ?? makeMission();
    const currentUser = options.user ?? managerAuth;

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'm-241' }),
              queryParamMap: query$.value,
            },
            queryParamMap: query$.asObservable(),
          },
        },
        {
          provide: Auth,
          useValue: {
            user: signal(currentUser),
            session: signal({ user: currentUser, accessToken: 'tok', expiresAt: Date.now() + 60_000 }),
          },
        },
        {
          provide: UsersApi,
          useValue: {
            getAll: () => of(options.users ?? []),
            getAssignable: () => of(options.users ?? []),
            getGeographicScopes: () => of({ userId: currentUser.id, regions: [] }),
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
        {
          provide: MissionsApi,
          useValue: {
            get: vi.fn(() => of(getMission())),
            getAssignmentsOverview: () => of({
              missionId: 'm-241',
              totalRequiredCount: 3,
              confirmedCount: 3,
              allConfirmed: false,
              assignments: getMission().team ?? [],
            }),
            getMissionDetections: () => of([]),
            getMissionMediaReviewStatuses: () => of({ statuses: new Map(), hasIncompleteRows: false, files: [] }),
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
          },
        },
      ],
    });

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    TestBed.inject(ToastService);

    const scrollContainer = document.createElement('div');
    scrollContainer.className = 'app-content';
    document.body.appendChild(scrollContainer);

    fixture = TestBed.createComponent(MissionDetail);
    scrollContainer.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();

    return { fixture, host: fixture.nativeElement as HTMLElement, query$, navigateSpy, scrollContainer };
  }

  it('FR-001: syncs ?tab= URL on user click (replaceUrl merge) and responds to queryParamMap changes', () => {
    const { host, query$, navigateSpy, fixture: f } = setup({ initialTab: 'overview' });
    navigateSpy.mockClear();

    const resultsTab = [...host.querySelectorAll<HTMLButtonElement>('.mission-detail-tabs button')].find((b) =>
      b.textContent?.includes('Kết quả thẩm định'),
    );
    expect(resultsTab).toBeTruthy();
    resultsTab!.click();
    f.detectChanges();

    expect(navigateSpy).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { tab: 'results' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }));

    query$.next(convertToParamMap({ tab: 'maintenance' }));
    f.detectChanges();
    const activeTabBtn = host.querySelector('.mission-detail-tabs button.active');
    expect(activeTabBtn?.textContent).toContain('Bảo trì');
  });

  it('FR-002: renders full member matrix only in PendingAcceptance/Postponed, compact line in InProgress/Completed, and Inspector check-in progress in Confirmed', () => {
    const pendingSetup = setup({
      mission: makeMission({
        status: 'PendingAcceptance',
        team: [
          { ...inspector1, responseStatus: 'PENDING', checkedInAt: null },
          { ...analystSlot, responseStatus: 'ACCEPTED' },
          { ...techSlot, responseStatus: 'PENDING' },
        ],
      }),
    });
    expect(pendingSetup.host.querySelectorAll('.matrix-member-card')).toHaveLength(3);
    expect(pendingSetup.host.querySelector('[role="progressbar"]')).not.toBeNull();
    pendingSetup.fixture.destroy();
    fixture = undefined;
    pendingSetup.scrollContainer.remove();

    const confirmedSetup = setup({
      mission: makeMission({
        status: 'Confirmed',
        team: [inspector1, inspector2, analystSlot, techSlot],
      }),
    });
    expect(confirmedSetup.host.querySelectorAll('.matrix-member-card')).toHaveLength(0);
    expect(confirmedSetup.host.querySelector('[role="progressbar"]')).toBeNull();
    const confirmedText = confirmedSetup.host.querySelector('.mf02-manager-dispatch-panel')?.textContent ?? '';
    // Bu 2026-12-20: dòng đội ngũ liệt kê vai trò tham gia thay cho tỉ lệ đã xác nhận.
    // Bu 2026-12-20: dòng đội ngũ ghi tên từng người theo vai trò.
    const confirmedTeam = confirmedText.replace(/\s+/g, ' ');
    expect(confirmedTeam).toContain('Kiểm tra viên: Nguyễn Phi Công 1, Lê Phi Công 2');
    expect(confirmedTeam).toContain('Chuyên viên phân tích: Trần Phân Tích');
    expect(confirmedTeam).toContain('Kỹ thuật viên: Phạm Kỹ Thuật');
    expect(confirmedText).toContain('Chờ Inspector check-in');
    expect(confirmedText).toContain('1/2');
    confirmedSetup.fixture.destroy();
    fixture = undefined;
    confirmedSetup.scrollContainer.remove();

    const inProgressSetup = setup({
      mission: makeMission({
        status: 'InProgress',
        allConfirmed: undefined,
        team: [inspector1, analystSlot, techSlot],
      }),
    });
    expect(inProgressSetup.host.querySelectorAll('.matrix-member-card')).toHaveLength(0);
    expect(inProgressSetup.host.querySelector('[role="progressbar"]')).toBeNull();
    const inProgressTeam = (inProgressSetup.host.querySelector('.mf02-manager-dispatch-panel')?.textContent ?? '')
      .replace(/\s+/g, ' ');
    expect(inProgressTeam).toContain('Kiểm tra viên: Nguyễn Phi Công 1');
    expect(inProgressTeam).toContain('Chuyên viên phân tích: Trần Phân Tích');
    expect(inProgressTeam).toContain('Kỹ thuật viên: Phạm Kỹ Thuật');
  });

  it('FR-003: renders Hạn chót xác nhận only in PendingAcceptance and hides it in Confirmed/InProgress/Completed', () => {
    const pending = setup({ mission: makeMission({ status: 'PendingAcceptance' }) });
    expect(pending.host.textContent).toContain('Hạn chót xác nhận:');
    pending.fixture.destroy();
    fixture = undefined;
    pending.scrollContainer.remove();

    for (const status of ['Confirmed', 'InProgress', 'Completed'] as const) {
      const view = setup({ mission: makeMission({ status }) });
      expect(view.host.textContent).not.toContain('Hạn chót xác nhận:');
      view.fixture.destroy();
      fixture = undefined;
      view.scrollContainer.remove();
    }
  });

  it('FR-004 + HC-01: never shows raw manager email in formatMissionApprover or Quản lý duyệt; resolves fullName from user directory when available', () => {
    expect(formatMissionApprover({ createdByFullName: undefined, managerUsername: 'mgr@evn.vn' })).toBe('');

    const withoutDirectory = setup({
      mission: makeMission({ createdByFullName: undefined, managerUsername: 'mgr@evn.vn', managerId: 'mgr-1' }),
      user: inspectorAuth,
      users: [],
      initialTab: 'overview',
    });
    expect(withoutDirectory.host.textContent).not.toContain('mgr@evn.vn');
    const approverDd = [...withoutDirectory.host.querySelectorAll('.mission-telemetry-panel div')]
      .find((d) => d.querySelector('dt')?.textContent?.trim() === 'Quản lý duyệt')
      ?.querySelector('dd');
    expect(approverDd?.textContent?.trim()).toBe('—');
    withoutDirectory.fixture.destroy();
    fixture = undefined;
    withoutDirectory.scrollContainer.remove();

    const withDirectory = setup({
      mission: makeMission({ createdByFullName: undefined, managerUsername: 'mgr@evn.vn', managerId: 'mgr-1' }),
      user: managerAuth,
      users: [
        {
          id: 'mgr-1',
          username: 'mgr',
          fullName: 'Trần Văn Duyệt',
          email: 'mgr@evn.vn',
          role: 'Manager',
          status: 'Active',
        },
      ],
      initialTab: 'overview',
    });
    const resolvedDd = [...withDirectory.host.querySelectorAll('.mission-telemetry-panel div')]
      .find((d) => d.querySelector('dt')?.textContent?.trim() === 'Quản lý duyệt')
      ?.querySelector('dd');
    expect(resolvedDd?.textContent?.trim()).toBe('Trần Văn Duyệt');
  });

  it('FR-005 + HC-02: preserves header status with .mission-header-status on processing tab and resets .app-content scrollTop', () => {
    const { host, scrollContainer, fixture: f } = setup({
      mission: makeMission({ status: 'InProgress' }),
      user: inspectorAuth,
      initialTab: 'upload',
    });
    scrollContainer.scrollTop = 420;

    const processingBtn = [...host.querySelectorAll<HTMLButtonElement>('.mission-detail-tabs button')].find((b) =>
      b.textContent?.includes('Xử lý dữ liệu'),
    );
    expect(processingBtn).toBeTruthy();
    processingBtn!.click();
    f.detectChanges();

    const headerStatus = host.querySelector('.header-title-row .mission-header-status');
    expect(headerStatus).not.toBeNull();
    expect(headerStatus?.textContent?.trim()).toBe('Đang thực hiện');
    expect(scrollContainer.scrollTop).toBe(0);
  });
});
