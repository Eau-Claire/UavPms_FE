import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { Mission, MissionAssignment } from '../../../../models/missions.models';
import {
  AiAnalysisStatusChangedEvent,
  NotificationsRealtime,
} from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { isConfirmationDeadlineExpired } from '../../data-access/mission-access';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionDetail } from './mission-detail';

const deadlineUtc = '2026-12-12T01:30:00Z'; // 08:30 12/12/2026 UTC+7

const pendingAssignment: MissionAssignment = {
  id: 'assign-1',
  userId: 'analyst-1',
  userName: 'Analyst A',
  assignmentRole: 'ANALYST',
  status: 'Active',
  responseStatus: 'PENDING',
  isRequired: true,
};

const acceptedAssignment: MissionAssignment = {
  ...pendingAssignment,
  responseStatus: 'ACCEPTED',
  respondedAt: '2026-12-12T02:00:00Z',
};

const analystUser: AuthUser = {
  id: 'analyst-1',
  email: 'analyst@evn.vn',
  fullName: 'Phân tích viên A',
  role: 'Analyst',
  mustChangePassword: false,
};

const makeMission = (
  overrides: Partial<Mission> = {},
): Mission => ({
  id: 'mission-219',
  missionCode: 'MS-219',
  title: 'Nhiệm vụ hạn xác nhận advisory',
  routeData: '',
  assignedToUserId: 'inspector-1',
  assignedToUsername: 'Inspector A',
  droneCode: 'UAV-01',
  status: 'PendingAcceptance',
  description: '',
  managerId: 'manager-1',
  managerUsername: 'Manager',
  confirmationDeadline: deadlineUtc,
  createdAt: '2026-12-11T00:00:00Z',
  updatedAt: null,
  targets: [],
  team: [pendingAssignment],
  ...overrides,
});

describe('FE-REQ-223 — MissionDetail advisory confirmation deadline', () => {
  let fixture: ComponentFixture<MissionDetail> | undefined;

  afterEach(() => {
    TestBed.inject(ToastService).clear();
    fixture?.destroy();
    fixture = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup(
    nowIso: string,
    getImpl: () => Observable<Mission>,
    acceptImpl: () => Observable<Mission>,
    postponeImpl: () => Observable<Mission> = () => of(makeMission({ status: 'Postponed' })),
  ) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(nowIso));

    const getSpy = vi.fn(getImpl);
    const acceptSpy = vi.fn(acceptImpl);
    const postponeSpy = vi.fn(postponeImpl);
    const overviewSpy = vi.fn(() =>
      of({
        missionId: 'mission-219',
        totalRequiredCount: 1,
        confirmedCount: 0,
        allConfirmed: false,
        assignments: [pendingAssignment],
      }),
    );

    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'mission-219' }),
              queryParamMap: convertToParamMap({ tab: 'overview' }),
            },
          },
        },
        {
          provide: Auth,
          useValue: { user: signal(analystUser), roles: signal(['Analyst']) },
        },
        {
          provide: UsersApi,
          useValue: { getAll: () => of([]), getAssignable: () => of([]) },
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
            getAssignmentsOverview: overviewSpy,
            getMissionDetections: () => of([]),
            getMissionMediaReviewStatuses: () =>
              of({ statuses: new Map(), hasIncompleteRows: false, files: [] }),
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
            acceptAssignment: acceptSpy,
            postponeAssignment: postponeSpy,
          },
        },
      ],
    });

    const toast = TestBed.inject(ToastService);
    const successSpy = vi.spyOn(toast, 'success');
    const warningSpy = vi.spyOn(toast, 'warning');
    const errorSpy = vi.spyOn(toast, 'error');

    fixture = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();

    return { getSpy, acceptSpy, postponeSpy, overviewSpy, successSpy, warningSpy, errorSpy };
  }

  function clickAcceptThroughDialog(): HTMLButtonElement | null {
    const host = fixture!.nativeElement as HTMLElement;
    const acceptBtn = host.querySelector('button.btn-member-accept') as HTMLButtonElement | null;
    if (!acceptBtn) return null;
    acceptBtn.click();
    fixture!.detectChanges();

    const confirmBtn = host.querySelector(
      'app-tower-confirm-dialog .tower-dialog-actions button.primary',
    ) as HTMLButtonElement | null;
    expect(confirmBtn).toBeTruthy();
    confirmBtn!.click();
    fixture!.detectChanges();
    return acceptBtn;
  }

  it('FR-002 before deadline shows remaining countdown without overdue text and enables Accept', () => {
    const { acceptSpy, successSpy } = setup(
      '2026-12-12T00:30:00Z',
      () => of(makeMission()),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const text = (fixture!.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Còn');
    expect(text).not.toContain('Quá hạn');
    expect(text).toContain('08:30 12/12/2026');

    const btn = clickAcceptThroughDialog();
    expect(btn).toBeTruthy();
    expect(acceptSpy).toHaveBeenCalledExactlyOnceWith('mission-219');
    expect(successSpy).toHaveBeenCalledOnce();
  });

  it('FR-001 & FR-002 at exact deadline render overdue 0 phút in UTC+7 AND allow Accept', () => {
    const { acceptSpy, warningSpy, successSpy } = setup(
      deadlineUtc,
      () => of(makeMission()),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const text = (fixture!.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Quá hạn');
    expect(text).toContain('08:30 12/12/2026');

    const btn = clickAcceptThroughDialog();
    expect(btn).toBeTruthy();
    expect(warningSpy).not.toHaveBeenCalledWith(expect.stringContaining('quá hạn'));
    expect(acceptSpy).toHaveBeenCalledExactlyOnceWith('mission-219');
    expect(successSpy).toHaveBeenCalledOnce();
  });

  it('FR-001 after deadline renders overdue warning UTC+7 AND still allows valid Accept', () => {
    const { acceptSpy, warningSpy, successSpy } = setup(
      '2026-12-12T03:00:00Z',
      () => of(makeMission()),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const text = (fixture!.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Quá hạn');
    expect(text).toContain('08:30 12/12/2026');

    const btn = clickAcceptThroughDialog();
    expect(btn).toBeTruthy();
    expect(warningSpy).not.toHaveBeenCalledWith(expect.stringContaining('quá hạn'));
    expect(acceptSpy).toHaveBeenCalledExactlyOnceWith('mission-219');
    expect(successSpy).toHaveBeenCalledOnce();
  });

  it('FR-002 handles missing or malformed confirmationDeadline without false overdue or blocking Accept', () => {
    expect(isConfirmationDeadlineExpired(makeMission({ confirmationDeadline: undefined }), Date.now())).toBe(false);
    expect(isConfirmationDeadlineExpired(makeMission({ confirmationDeadline: 'not-a-valid-iso' }), Date.now())).toBe(false);

    const { acceptSpy } = setup(
      '2026-12-12T03:00:00Z',
      () => of(makeMission({ confirmationDeadline: 'not-a-valid-iso' })),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const text = (fixture!.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Quá hạn');
    expect(text).not.toContain('Invalid Date');
    expect(Reflect.apply(Reflect.get(fixture!.componentInstance, 'confirmationDeadlineDate'), fixture!.componentInstance, [])).toBeNull();

    const btn = clickAcceptThroughDialog();
    expect(btn).toBeTruthy();
    expect(acceptSpy).toHaveBeenCalledOnce();
  });

  it.each([409, 403, 400])(
    'FR-003 on HTTP %d error after deadline surfaces error, reloads Mission, and emits no success toast',
    (status) => {
      let reads = 0;
      const { getSpy, acceptSpy, errorSpy, successSpy } = setup(
        '2026-12-12T03:00:00Z',
        () => {
          reads += 1;
          return of(makeMission({ status: reads === 1 ? 'PendingAcceptance' : 'Cancelled' }));
        },
        () =>
          throwError(
            () =>
              new HttpErrorResponse({
                status,
                error: { errorCode: 'INVALID_MISSION_STATE', message: 'Cannot accept in stale state' },
              }),
          ),
      );

      const btn = clickAcceptThroughDialog();
      expect(btn).toBeTruthy();
      expect(acceptSpy).toHaveBeenCalledOnce();
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(successSpy).not.toHaveBeenCalled();
      expect(getSpy).toHaveBeenCalledTimes(2);
    },
  );
});
