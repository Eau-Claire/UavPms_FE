import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../../../app.routes';
import { Auth } from '../../../../core/auth/auth';
import { notificationLink } from '../../../../core/layout/header/notification-link';
import { LinesApi } from '../../../../core/services/lines-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { SpanSummary } from '../../../../models/lines.models';
import { Mission, MissionAssignment } from '../../../../models/missions.models';
import {
  AiAnalysisStatusChangedEvent,
  NotificationsRealtime,
} from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { missionRowLink } from '../../data-access/mission-access';
import { MissionsApi } from '../../data-access/missions-api';
import {
  DroneTelemetry,
  MissionTelemetryService,
} from '../../data-access/mission-telemetry.service';
import { MissionDetail } from './mission-detail';

const deadlineUtc = '2026-12-19T10:52:00Z';

const techAssignment: MissionAssignment = {
  id: 'assign-tech',
  userId: 'tech-1',
  userName: 'Kỹ thuật viên A',
  assignmentRole: 'TECHNICIAN',
  status: 'Active',
  responseStatus: 'PENDING',
  isRequired: true,
};

const acceptedInspectorAssignment: MissionAssignment = {
  id: 'assign-insp',
  userId: 'insp-1',
  userName: 'Kiểm tra viên A',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  respondedAt: '2026-12-19T09:00:00Z',
  checkedInAt: null,
  isRequired: true,
};

const techUser: AuthUser = {
  id: 'tech-1',
  email: 'tech@evn.vn',
  fullName: 'Kỹ thuật viên A',
  role: 'Technician',
  mustChangePassword: false,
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
  id: 'm-255',
  missionCode: 'MS-255',
  title: 'Kiểm tra tuyến 110kV',
  sourceAssessmentCode: 'PMA-255',
  priority: 'NORMAL',
  assignedToUserId: 'insp-1',
  assignedToUsername: 'Kiểm tra viên A',
  droneCode: 'UAV-255',
  status: 'PendingAcceptance',
  description: '',
  managerId: 'mgr-1',
  managerUsername: 'Quản lý A',
  confirmationDeadline: deadlineUtc,
  createdAt: '2026-12-19T08:00:00Z',
  updatedAt: null,
  targets: [
    { id: 'mt-1', towerId: 't1', towerCode: 'C1', sequence: 1, inspectionStatus: 'PENDING', latitude: 10.8231234, longitude: 106.6297891 },
    { id: 'mt-2', towerId: 't2', towerCode: 'C2', sequence: 2, inspectionStatus: 'PENDING', latitude: 10.8241234, longitude: 106.6307891 },
    { id: 'mt-3', towerId: 't3', towerCode: 'C3', sequence: 3, inspectionStatus: 'PENDING', latitude: 10.8251234, longitude: 106.6317891 },
    { id: 'mt-4', towerId: 't4', towerCode: 'C4', sequence: 4, inspectionStatus: 'PENDING', latitude: 10.8261234, longitude: 106.6327891 },
  ],
  spans: [],
  team: [techAssignment, acceptedInspectorAssignment],
  ...overrides,
});

describe('FE-REQ-255 — Bỏ màn MissionInspector, vào thẳng MissionDetail', () => {
  let fixture: ComponentFixture<MissionDetail> | undefined;

  afterEach(() => {
    TestBed.inject(ToastService).clear();
    fixture?.destroy();
    fixture = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setupDetail(options: {
    user: AuthUser;
    mission: Mission;
    acceptImpl?: () => Observable<Mission>;
    spansFromLine?: readonly SpanSummary[];
    telemetryData?: DroneTelemetry | null;
  }) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T10:29:00Z'));

    const acceptSpy = vi.fn(
      options.acceptImpl ??
        (() =>
          of({
            ...options.mission,
            status: 'Confirmed',
            team: (options.mission.team ?? []).map((member) =>
              member.userId === options.user.id
                ? { ...member, responseStatus: 'ACCEPTED' as const }
                : member,
            ),
          })),
    );
    const getSpy = vi.fn(() => of(options.mission));

    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: options.mission.id }),
              queryParamMap: convertToParamMap({ tab: 'overview' }),
            },
          },
        },
        {
          provide: Auth,
          useValue: { user: signal(options.user), roles: signal([options.user.role]) },
        },
        {
          provide: UsersApi,
          useValue: { getAll: () => of([]), getAssignable: () => of([]) },
        },
        {
          provide: LinesApi,
          useValue: {
            getMissionSpanContext: vi.fn(() => of(options.spansFromLine ?? [])),
            getSpansForTowerLine: vi.fn(() => of(options.spansFromLine ?? [])),
          },
        },
        {
          provide: MissionTelemetryService,
          useValue: {
            status: signal(options.telemetryData ? 'connected' : 'disconnected'),
            telemetry: signal<DroneTelemetry | null>(options.telemetryData ?? null),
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
            get: getSpy,
            getAssignmentsOverview: () =>
              of({
                missionId: options.mission.id,
                totalRequiredCount: (options.mission.team ?? []).length,
                confirmedCount: (options.mission.team ?? []).filter((m) => m.responseStatus === 'ACCEPTED').length,
                allConfirmed: false,
                assignments: options.mission.team ?? [],
              }),
            getMissionDetections: () => of([]),
            getMissionMediaReviewStatuses: () =>
              of({ statuses: new Map(), hasIncompleteRows: false, files: [] }),
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
            acceptAssignment: acceptSpy,
            postponeAssignment: vi.fn(() => of({ ...options.mission, status: 'Postponed' })),
          },
        },
      ],
    });

    const toast = TestBed.inject(ToastService);
    const errorSpy = vi.spyOn(toast, 'error');
    const successSpy = vi.spyOn(toast, 'success');

    fixture = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();

    return { acceptSpy, getSpy, errorSpy, successSpy };
  }

  it('AC-1 FR-001: missionRowLink và notificationLink của Inspector/Analyst/Technician trỏ thẳng /missions/:id', () => {
    const pendingMission = makeMission({
      team: [
        { ...techAssignment, userId: 'u-insp', assignmentRole: 'INSPECTOR' },
        { ...techAssignment, userId: 'u-ana', assignmentRole: 'ANALYST' },
        { ...techAssignment, userId: 'u-tech', assignmentRole: 'TECHNICIAN' },
      ],
    });

    expect(missionRowLink(pendingMission, 'Inspector', 'u-insp').commands).toEqual(['/missions', 'm-255']);
    expect(missionRowLink(pendingMission, 'Analyst', 'u-ana').commands).toEqual(['/missions', 'm-255']);
    expect(missionRowLink(pendingMission, 'Technician', 'u-tech').commands).toEqual(['/missions', 'm-255']);

    for (const role of ['Inspector', 'Analyst', 'Technician'] as const) {
      const dispatch = notificationLink({ type: 'MISSION_DISPATCH', referenceType: 'MISSION', referenceId: 'm-255' }, role);
      const assigned = notificationLink({ type: 'MISSION_ASSIGNED', referenceType: 'Mission', referenceId: 'm-255' }, role);
      const reminder = notificationLink({ type: 'MISSION_REMINDER', referenceType: 'MISSION', referenceId: 'm-255' }, role);

      expect(dispatch?.commands).toEqual(['/missions', 'm-255']);
      expect(assigned?.commands).toEqual(['/missions', 'm-255']);
      expect(reminder?.commands).toEqual(['/missions', 'm-255']);
    }
  });

  it('AC-2 FR-001: route /missions/:id/inspector redirect sang /missions/:id và không load MissionInspector', async () => {
    const shellRoute = routes.find((route) => Array.isArray(route.children));
    const legacyRoute = shellRoute?.children?.find((route) => route.path === 'missions/:id/inspector');

    expect(legacyRoute).toBeDefined();
    expect(legacyRoute?.redirectTo).toBe('missions/:id');
    expect(legacyRoute?.loadComponent).toBeUndefined();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'missions/:id/inspector', pathMatch: 'full', redirectTo: 'missions/:id' },
          { path: 'missions/:id', component: MissionDetail },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/missions/m-255/inspector');
    expect(router.url).toBe('/missions/m-255');
  });

  it('AC-3 FR-002: thành viên chưa xác nhận thấy banner tiếp nhận, bấm xác nhận gọi assignments/accept, lỗi BE hiện toast thật', () => {
    const { acceptSpy, errorSpy, successSpy } = setupDetail({
      user: techUser,
      mission: makeMission(),
      acceptImpl: () => throwError(() => new HttpErrorResponse({ status: 500 })),
    });

    const host = fixture!.nativeElement as HTMLElement;
    const banner = host.querySelector('.acceptance-hero-banner');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('Yêu cầu tiếp nhận vai trò: Kỹ thuật viên');
    expect(banner?.textContent).toContain('Kiểm tra danh sách cột và UAV trước khi xác nhận.');

    const buttons = Array.from(banner!.querySelectorAll('button')).map((btn) => btn.textContent?.trim());
    expect(buttons).toContain('Xác nhận nhận nhiệm vụ');
    expect(buttons).toContain('Báo bận / Yêu cầu hoãn');

    const acceptBtn = Array.from(banner!.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Xác nhận nhận nhiệm vụ'),
    ) as HTMLButtonElement;
    acceptBtn.click();
    fixture!.detectChanges();

    const confirmBtn = host.querySelector(
      'app-tower-confirm-dialog .tower-dialog-actions button.primary',
    ) as HTMLButtonElement | null;
    expect(confirmBtn).not.toBeNull();
    confirmBtn!.click();
    fixture!.detectChanges();

    expect(acceptSpy).toHaveBeenCalledExactlyOnceWith('m-255');
    expect(errorSpy).toHaveBeenCalledOnce();
    expect(successSpy).not.toHaveBeenCalled();
  });

  it('AC-4 FR-002: Inspector đã xác nhận chưa check-in thấy banner check-in; Manager không thấy banner', () => {
    setupDetail({
      user: inspectorUser,
      mission: makeMission({ status: 'Confirmed', allConfirmed: true }),
    });

    const inspectorHost = fixture!.nativeElement as HTMLElement;
    const checkInBanner = inspectorHost.querySelector('.acceptance-hero-banner');
    expect(checkInBanner).not.toBeNull();
    expect(checkInBanner?.textContent).toContain('Check-in tại điểm bay');
    const checkInBtn = Array.from(checkInBanner!.querySelectorAll('button')).find((btn) =>
      btn.textContent?.trim() === 'Check-in',
    );
    expect(checkInBtn).toBeDefined();

    fixture!.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();

    setupDetail({
      user: managerUser,
      mission: makeMission({ status: 'PendingAcceptance' }),
    });

    const managerHost = fixture!.nativeElement as HTMLElement;
    expect(managerHost.querySelector('.acceptance-hero-banner')).toBeNull();
  });

  it('AC-5 FR-003: khoảng cột sắp 1,2,3; tọa độ 5 số thập phân; không còn chữ telemetry; header & màu trạng thái chuẩn', () => {
    const unsortedSpans: SpanSummary[] = [
      { id: 'sp-2', transmissionLineId: 'l1', transmissionLineCode: 'L1', regionId: 'r1', spanCode: 'S-2', fromTowerId: 't2', toTowerId: 't3', fromTowerCode: 'C2', toTowerCode: 'C3', sequenceOrder: 2, geometry: null, lengthMeters: 120, isActive: true, createdAt: null },
      { id: 'sp-1', transmissionLineId: 'l1', transmissionLineCode: 'L1', regionId: 'r1', spanCode: 'S-1', fromTowerId: 't1', toTowerId: 't2', fromTowerCode: 'C1', toTowerCode: 'C2', sequenceOrder: 1, geometry: null, lengthMeters: 110, isActive: true, createdAt: null },
      { id: 'sp-3', transmissionLineId: 'l1', transmissionLineCode: 'L1', regionId: 'r1', spanCode: 'S-3', fromTowerId: 't3', toTowerId: 't4', fromTowerCode: 'C3', toTowerCode: 'C4', sequenceOrder: 3, geometry: null, lengthMeters: 130, isActive: true, createdAt: null },
    ];

    setupDetail({
      user: managerUser,
      mission: makeMission({ status: 'PendingAcceptance', priority: 'NORMAL' }),
      spansFromLine: unsortedSpans,
    });

    const host = fixture!.nativeElement as HTMLElement;
    const spanLabels = Array.from(
      host.querySelectorAll('[aria-labelledby="mission-spans-title"] .mission-span-label'),
    ).map((el) => el.textContent?.trim());
    expect(spanLabels).toEqual(['C1 → C2', 'C2 → C3', 'C3 → C4']);

    const arrowJoins = host.querySelectorAll('[aria-labelledby="mission-spans-title"] .span-arrow-join');
    expect(arrowJoins.length).toBe(3);

    expect(host.querySelector('.header-title-row')?.textContent).toContain('Ưu tiên: Bình thường');
    expect(host.querySelector('.header-sub-desc')?.textContent).toContain('·');
    expect(host.querySelector('.telemetry-status-pill')?.textContent?.trim()).toBe('Chưa bay');
    expect(host.textContent?.toLowerCase()).not.toContain('telemetry');
    expect(host.querySelector('.team-matrix-status .text-sky-600')).toBeNull();

    fixture!.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();

    setupDetail({
      user: managerUser,
      mission: makeMission({ status: 'InProgress', priority: 'NORMAL' }),
      telemetryData: {
        droneId: 'UAV-255',
        lat: 10.8231234,
        lng: 106.6297891,
        alt: 50,
        speed: 8,
        batteryRemaining: 80,
        batteryVoltage: 22.4,
        timestamp: '2026-12-19T10:30:00Z',
      },
    });

    const inProgressHost = fixture!.nativeElement as HTMLElement;
    const telemetryText = inProgressHost.querySelector('.mission-telemetry-bar')?.textContent ?? '';
    expect(telemetryText).toContain('10.82312');
    expect(telemetryText).toContain('106.62979');
    expect(telemetryText).not.toContain('10.823123');
    expect(inProgressHost.textContent?.toLowerCase()).not.toContain('telemetry');
  });
});
