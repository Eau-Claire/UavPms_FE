import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { Mission, MissionAssignment } from '../../../../models/missions.models';
import {
  AiAnalysisStatusChangedEvent,
  NotificationsRealtime,
} from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { MissionsApi } from '../../data-access/missions-api';
import {
  DroneTelemetry,
  MissionTelemetryService,
} from '../../data-access/mission-telemetry.service';
import { MissionDetail } from './mission-detail';

const deadlineUtc = '2026-12-19T10:52:00Z';

const pendingInspector: MissionAssignment = {
  id: 'assign-insp',
  userId: 'insp-1',
  userName: 'insp1',
  userFullName: 'Kiểm tra viên A',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'PENDING',
  isRequired: true,
};

const acceptedTech: MissionAssignment = {
  id: 'assign-tech',
  userId: 'tech-1',
  userName: 'tech1',
  userFullName: 'Kỹ thuật viên A',
  assignmentRole: 'TECHNICIAN',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  respondedAt: '2026-12-19T09:00:00Z',
  isRequired: true,
};

const inspectorUser: AuthUser = {
  id: 'insp-1',
  email: 'insp@evn.vn',
  fullName: 'Kiểm tra viên A',
  role: 'Inspector',
  mustChangePassword: false,
};

const managerUser: AuthUser = {
  id: 'mgr-1',
  email: 'mgr@evn.vn',
  fullName: 'Quản lý A',
  role: 'Manager',
  mustChangePassword: false,
};

const makeMission = (overrides: Partial<Mission> = {}): Mission => ({
  id: 'm-257c',
  missionCode: 'MS-257C',
  title: 'Kiểm tra đường dây 110kV',
  sourceAssessmentCode: 'PMA-257C',
  priority: 'NORMAL',
  assignedToUserId: 'insp-1',
  assignedToUsername: 'Kiểm tra viên A',
  droneCode: 'UAV-257',
  status: 'PendingAcceptance',
  description: '',
  managerId: 'mgr-1',
  managerUsername: 'Quản lý A',
  confirmationDeadline: deadlineUtc,
  createdAt: '2026-12-19T08:00:00Z',
  updatedAt: null,
  targets: [],
  spans: [],
  team: [pendingInspector, acceptedTech],
  ...overrides,
});

function buttonsMatching(root: ParentNode, label: string): HTMLButtonElement[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).filter((btn) =>
    btn.textContent?.trim().includes(label),
  );
}

describe('FE-REQ-257/c (FR-006) — Bỏ nút xác nhận/hoãn trùng trong thẻ thành viên', () => {
  let fixture: ComponentFixture<MissionDetail> | undefined;

  afterEach(() => {
    TestBed.inject(ToastService).clear();
    fixture?.destroy();
    fixture = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup(user: AuthUser, mission: Mission): HTMLElement {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T10:29:00Z'));

    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: mission.id }),
              queryParamMap: convertToParamMap({ tab: 'overview' }),
            },
          },
        },
        {
          provide: Auth,
          useValue: {
            user: signal(user),
            roles: signal([user.role]),
            session: signal({ user, accessToken: 'tok', expiresAt: Date.now() + 60_000 }),
          },
        },
        {
          provide: UsersApi,
          useValue: {
            getAll: () => of([]),
            getAssignable: () => of([]),
            getGeographicScopes: () => of({ userId: user.id, regions: [] }),
          },
        },
        {
          provide: LinesApi,
          useValue: {
            getMissionSpanContext: vi.fn(() => of([])),
            getSpansForTowerLine: vi.fn(() => of([])),
          },
        },
        {
          provide: MissionTelemetryService,
          useValue: {
            status: signal('disconnected'),
            telemetry: signal<DroneTelemetry | null>(null),
            errorMessage: signal(''),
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
            connect: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
          },
        },
        {
          provide: MissionsApi,
          useValue: {
            get: vi.fn(() => of(mission)),
            getAssignmentsOverview: () =>
              of({
                missionId: mission.id,
                totalRequiredCount: (mission.team ?? []).length,
                confirmedCount: (mission.team ?? []).filter((m) => m.responseStatus === 'ACCEPTED')
                  .length,
                allConfirmed: false,
                assignments: mission.team ?? [],
              }),
            getMissionDetections: () => of([]),
            getMissionMediaReviewStatuses: () =>
              of({ statuses: new Map(), hasIncompleteRows: false, files: [] }),
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
            acceptAssignment: vi.fn(() => of(mission)),
            postponeAssignment: vi.fn(() => of({ ...mission, status: 'Postponed' })),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('FR-006: thành viên chưa xác nhận thấy đúng 1 nút "Xác nhận nhận nhiệm vụ" và 1 nút "Báo bận / Yêu cầu hoãn" ở banner, không trùng trong thẻ thành viên', () => {
    const host = setup(inspectorUser, makeMission());
    const banner = host.querySelector('.acceptance-hero-banner');
    const card = host.querySelector('.matrix-member-card');

    expect(banner).not.toBeNull();
    expect(card).not.toBeNull();

    expect(buttonsMatching(host, 'Xác nhận nhận nhiệm vụ')).toHaveLength(1);
    expect(buttonsMatching(host, 'Báo bận / Yêu cầu hoãn')).toHaveLength(1);

    expect(buttonsMatching(banner!, 'Xác nhận nhận nhiệm vụ')).toHaveLength(1);
    expect(buttonsMatching(banner!, 'Báo bận / Yêu cầu hoãn')).toHaveLength(1);

    expect(card!.querySelectorAll('button')).toHaveLength(0);
    expect(card!.textContent).toContain('Kiểm tra viên A');
    expect(card!.textContent).toContain('Chờ xác nhận');
  });

  it('FR-006: không còn chữ "Báo hoãn phân công" ở cả trang chính lẫn modal báo bận', () => {
    const host = setup(inspectorUser, makeMission());
    expect(host.textContent).not.toContain('Báo hoãn phân công');

    const postponeBtn = buttonsMatching(host, 'Báo bận / Yêu cầu hoãn')[0];
    expect(postponeBtn).toBeDefined();
    postponeBtn.click();
    fixture!.detectChanges();

    const modalTitle = host.querySelector('#postpone-modal-title');
    expect(modalTitle?.textContent?.trim()).toBe('Báo bận / Yêu cầu hoãn');
    expect(host.textContent).not.toContain('Báo hoãn phân công');
  });

  it('FR-006: khi banner tiếp nhận đang hiện thì khối đội ngũ bỏ "Hạn chót xác nhận:" và nhãn lặp vai trò người xem', () => {
    const host = setup(inspectorUser, makeMission());
    const banner = host.querySelector('.acceptance-hero-banner');
    const panel = host.querySelector('.mf02-manager-dispatch-panel');

    expect(banner).not.toBeNull();
    expect(panel).not.toBeNull();
    expect(panel!.textContent).not.toContain('Hạn chót xác nhận:');
    expect(panel!.querySelector('.dispatch-label-group')).toBeNull();
  });

  it('FR-006: Manager vẫn thấy đầy đủ các nút quản lý đội ngũ và hạn chót xác nhận', () => {
    const host = setup(managerUser, makeMission());
    const panel = host.querySelector('.mf02-manager-dispatch-panel');

    expect(host.querySelector('.acceptance-hero-banner')).toBeNull();
    expect(panel).not.toBeNull();
    expect(panel!.textContent).toContain('Hạn chót xác nhận:');
    expect(panel!.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(buttonsMatching(panel!, 'Gửi nhắc nhở tiếp nhận')).toHaveLength(1);
    expect(buttonsMatching(panel!, 'Hoãn nhiệm vụ')).toHaveLength(1);
    // Bu 2026-12-20: không cho điều chỉnh ưu tiên trên nhiệm vụ.
    expect(buttonsMatching(panel!, 'Điều chỉnh ưu tiên')).toHaveLength(0);
    expect(buttonsMatching(panel!, 'Hủy nhiệm vụ')).toHaveLength(1);
  });
});
