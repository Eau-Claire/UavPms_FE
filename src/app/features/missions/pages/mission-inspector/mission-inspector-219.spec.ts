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
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionInspector } from './mission-inspector';

const deadlineUtc = '2026-12-12T01:30:00Z'; // 08:30 12/12/2026 UTC+7

const inspectorAssignment: MissionAssignment = {
  id: 'assign-insp',
  userId: 'inspector-1',
  userName: 'Inspector A',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'PENDING',
  isRequired: true,
};

const acceptedAssignment: MissionAssignment = {
  ...inspectorAssignment,
  responseStatus: 'ACCEPTED',
  respondedAt: '2026-12-12T02:00:00Z',
};

const inspectorUser: AuthUser = {
  id: 'inspector-1',
  email: 'inspector@evn.vn',
  fullName: 'Phi công A',
  role: 'Inspector',
  mustChangePassword: false,
};

const makeMission = (overrides: Partial<Mission> = {}): Mission => ({
  id: 'mission-219',
  missionCode: 'MS-219',
  title: 'Nhiệm vụ quá hạn xác nhận',
  routeData: '',
  assignedToUserId: 'inspector-1',
  assignedToUsername: 'Phi công A',
  droneCode: 'UAV-01',
  status: 'PendingAcceptance',
  description: '',
  managerId: 'manager-1',
  managerUsername: 'Manager',
  confirmationDeadline: deadlineUtc,
  createdAt: '2026-12-11T00:00:00Z',
  updatedAt: null,
  targets: [],
  team: [inspectorAssignment],
  ...overrides,
});

describe('FE-REQ-223 — MissionInspector advisory confirmation deadline', () => {
  let fixture: ComponentFixture<MissionInspector> | undefined;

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
  ) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(nowIso));

    const getSpy = vi.fn(getImpl);
    const acceptSpy = vi.fn(acceptImpl);

    TestBed.configureTestingModule({
      imports: [MissionInspector],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: 'mission-219' }) },
          },
        },
        {
          provide: Auth,
          useValue: { user: signal(inspectorUser) },
        },
        {
          provide: NotificationsRealtime,
          useValue: {
            missionEvents$: new Subject(),
            notifications$: new Subject(),
            resync$: new Subject<void>(),
            connect: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
          },
        },
        {
          provide: MissionsApi,
          useValue: {
            get: getSpy,
            acceptAssignment: acceptSpy,
            postponeAssignment: vi.fn(() => of(makeMission({ status: 'Postponed' }))),
          },
        },
      ],
    });

    const toast = TestBed.inject(ToastService);
    const successSpy = vi.spyOn(toast, 'success');
    const warningSpy = vi.spyOn(toast, 'warning');
    const errorSpy = vi.spyOn(toast, 'error');

    fixture = TestBed.createComponent(MissionInspector);
    fixture.detectChanges();

    return { getSpy, acceptSpy, successSpy, warningSpy, errorSpy };
  }

  function clickHeroAcceptThroughDialog(): HTMLButtonElement | null {
    const host = fixture!.nativeElement as HTMLElement;
    const acceptBtn = Array.from(host.querySelectorAll('.hero-actions button')).find((btn) =>
      (btn.textContent ?? '').includes('Xác nhận nhận nhiệm vụ'),
    ) as HTMLButtonElement | undefined;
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

  it('FR-002 before deadline shows remaining time without overdue badge and allows Accept', () => {
    const { acceptSpy, successSpy } = setup(
      '2026-12-12T00:30:00Z',
      () => of(makeMission()),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const host = fixture!.nativeElement as HTMLElement;
    const tag = host.querySelector('.deadline-tag');
    expect(tag).toBeTruthy();
    expect(tag!.classList.contains('overdue')).toBe(false);
    expect(tag!.textContent).toContain('08:30 12/12/2026');

    expect(clickHeroAcceptThroughDialog()).toBeTruthy();
    expect(acceptSpy).toHaveBeenCalledExactlyOnceWith('mission-219');
    expect(successSpy).toHaveBeenCalledOnce();
  });

  it('FR-001 & FR-002 at exact deadline renders Quá hạn 0 phút (not Còn) AND keeps Accept button usable', () => {
    const { acceptSpy, warningSpy, successSpy } = setup(
      deadlineUtc,
      () => of(makeMission()),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const host = fixture!.nativeElement as HTMLElement;
    const tag = host.querySelector('.deadline-tag');
    expect(tag).toBeTruthy();
    expect(tag!.classList.contains('overdue')).toBe(true);
    expect(tag!.textContent).toContain('Quá hạn 0 phút');
    expect(tag!.textContent).toContain('08:30 12/12/2026');

    expect(clickHeroAcceptThroughDialog()).toBeTruthy();
    expect(warningSpy).not.toHaveBeenCalledWith(expect.stringContaining('quá hạn'));
    expect(acceptSpy).toHaveBeenCalledExactlyOnceWith('mission-219');
    expect(successSpy).toHaveBeenCalledOnce();
  });

  it('FR-001 after deadline shows overdue badge UTC+7 AND still exposes and submits Accept', () => {
    const { acceptSpy, warningSpy, successSpy } = setup(
      '2026-12-12T03:00:00Z',
      () => of(makeMission()),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const host = fixture!.nativeElement as HTMLElement;
    const tag = host.querySelector('.deadline-tag');
    expect(tag?.classList.contains('overdue')).toBe(true);
    expect(tag?.textContent).toContain('Quá hạn');
    expect(tag?.textContent).toContain('08:30 12/12/2026');

    expect(clickHeroAcceptThroughDialog()).toBeTruthy();
    expect(warningSpy).not.toHaveBeenCalledWith(expect.stringContaining('quá hạn'));
    expect(acceptSpy).toHaveBeenCalledExactlyOnceWith('mission-219');
    expect(successSpy).toHaveBeenCalledOnce();
  });

  it('FR-002 ignores missing or malformed confirmationDeadline cleanly without blocking Accept', () => {
    const { acceptSpy } = setup(
      '2026-12-12T03:00:00Z',
      () => of(makeMission({ confirmationDeadline: 'bad-timestamp' })),
      () => of(makeMission({ status: 'Confirmed', team: [acceptedAssignment] })),
    );

    const host = fixture!.nativeElement as HTMLElement;
    expect(host.querySelector('.deadline-tag.overdue')).toBeNull();
    expect(host.textContent ?? '').not.toContain('Invalid Date');
    expect(Reflect.apply(Reflect.get(fixture!.componentInstance, 'confirmationDeadlineDate'), fixture!.componentInstance, [])).toBeNull();

    expect(clickHeroAcceptThroughDialog()).toBeTruthy();
    expect(acceptSpy).toHaveBeenCalledOnce();
  });

  it.each([409, 403, 400])(
    'FR-003 on HTTP %d error after deadline shows error, reloads Mission, and emits no success toast',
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
                error: { errorCode: 'INVALID_MISSION_STATE', message: 'Cannot confirm stale mission' },
              }),
          ),
      );

      expect(clickHeroAcceptThroughDialog()).toBeTruthy();
      expect(acceptSpy).toHaveBeenCalledOnce();
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(successSpy).not.toHaveBeenCalled();
      expect(getSpy).toHaveBeenCalledTimes(2);
    },
  );
});
