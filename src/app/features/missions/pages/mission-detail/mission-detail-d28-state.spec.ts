import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { MissionDetail, isMissionResourceLocked } from './mission-detail';
import { MissionInspector } from '../mission-inspector/mission-inspector';

const startedAt = '2026-12-11T12:00:00Z';
const assignment = {
  id: 'assignment-1',
  userId: 'u1',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'PENDING',
} as const;
const destroyRef = {
  destroyed: false,
  onDestroy: () => () => undefined,
} satisfies DestroyRef;

function detailPage(status: string, actualStart: string | null, manager: boolean, failure?: number) {
  const mission = signal({ id: 'm1', status, actualStart, team: [assignment] });
  const reply = () => failure
    ? throwError(() => new HttpErrorResponse({ status: failure }))
    : of(mission());
  const api = {
    postponeMission: vi.fn(reply),
    postponeAssignment: vi.fn(reply),
    suspendMission: vi.fn(reply),
    resumeMission: vi.fn(reply),
    reassignAssignment: vi.fn(reply),
  };
  const toast = { warning: vi.fn(), success: vi.fn(), error: vi.fn() };
  const detail = Object.assign(Object.create(MissionDetail.prototype) as object, {
    mission,
    actionBusy: signal(false),
    isManager: () => manager,
    auth: { user: () => ({ id: 'u1' }) },
    isDeadlineOverdue: () => false,
    selectedAssignmentToPostpone: signal<typeof assignment | null>(null),
    showPostponeModal: signal(false),
    postponeReason: signal('Bảo trì tuyến'),
    suspendReason: signal('Thời tiết xấu'),
    showSuspendModal: signal(false),
    selectedAssignmentToReassign: signal(assignment),
    reassignNewUserId: signal('replacement-user'),
    reassignReason: signal('Đổi ca'),
    showReassignModal: signal(false),
    availableUsers: () => [],
    loadAssignmentsOverview: vi.fn(),
    destroyRef,
    api,
    toast,
    errorMessage: () => 'Thông báo lỗi từ máy chủ',
  });
  const invoke = (key: string, ...args: unknown[]) => Reflect.apply(
    Reflect.get(detail, key) as (...args: unknown[]) => unknown, detail, args,
  );
  return { detail, invoke, mission, api, toast };
}

describe('FE-REQ-221 D-28 state gates', () => {
  it('FR-002 uses only the whole-mission endpoint for Manager postponement', () => {
    const { invoke, api } = detailPage('PendingAcceptance', null, true);
    invoke('submitPostpone');
    expect(api.postponeMission).toHaveBeenCalledExactlyOnceWith('m1', 'Bảo trì tuyến');
    expect(api.postponeAssignment).not.toHaveBeenCalled();
  });

  it('FR-002 uses only the assignment endpoint for the active member', () => {
    const { detail, invoke, api } = detailPage('PendingAcceptance', null, false);
    detail.selectedAssignmentToPostpone.set(assignment);
    invoke('submitPostpone');
    expect(api.postponeAssignment).toHaveBeenCalledExactlyOnceWith('m1', 'Bảo trì tuyến');
    expect(api.postponeMission).not.toHaveBeenCalled();
  });

  it.each(['Draft', 'Confirmed', 'Ready', 'Postponed', 'InProgress', 'Suspended'])(
    'FR-002 refuses whole-mission and member postpone in %s even from a stale dialog',
    (status) => {
      const manager = detailPage(status, null, true);
      manager.invoke('submitPostpone');
      expect(manager.api.postponeMission).not.toHaveBeenCalled();
      expect(manager.api.postponeAssignment).not.toHaveBeenCalled();
      const member = detailPage(status, null, false);
      member.detail.selectedAssignmentToPostpone.set(assignment);
      member.invoke('submitPostpone');
      expect(member.api.postponeAssignment).not.toHaveBeenCalled();
    },
  );

  it('FR-002 does not call the Manager route for an Inspector with no selected assignment', () => {
    const { invoke, api } = detailPage('PendingAcceptance', null, false);
    invoke('submitPostpone');
    expect(api.postponeMission).not.toHaveBeenCalled();
    expect(api.postponeAssignment).not.toHaveBeenCalled();
  });

  it('FR-002 blocks a stale Inspector postpone after changing from PendingAcceptance to Ready', () => {
    const mission = signal({ id: 'm1', status: 'Ready' });
    const postponeAssignment = vi.fn(() => of(mission()));
    const inspector = Object.assign(Object.create(MissionInspector.prototype) as object, {
      mission,
      myAssignment: () => assignment,
      state: () => 'awaiting',
      actionBusy: signal(false),
      postponeReason: signal('Không thể tiếp nhận'),
      actionMessage: signal(''),
      showPostponeModal: signal(true),
      destroyRef,
      api: { postponeAssignment },
    });
    Reflect.apply(Reflect.get(inspector, 'submitPostpone'), inspector, []);
    expect(postponeAssignment).not.toHaveBeenCalled();
  });

  it.each([401, 403, 404, 500])(
    'FR-002 reports HTTP %d and preserves the previous state',
    (status) => {
      const { invoke, mission, toast } = detailPage('PendingAcceptance', null, true, status);
      invoke('submitPostpone');
      expect(toast.error).toHaveBeenCalledOnce();
      expect(toast.success).not.toHaveBeenCalled();
      expect(mission().status).toBe('PendingAcceptance');
    },
  );

  it.each(['Confirmed', 'Ready'])('FR-004 locks the roster in %s even from a stale dialog', (status) => {
    expect(isMissionResourceLocked(status)).toBe(true);
    const { invoke, api } = detailPage(status, null, true);
    invoke('submitReassign');
    expect(api.reassignAssignment).not.toHaveBeenCalled();
  });

  it.each([
    ['Draft', null, true, false, false],
    ['Confirmed', null, true, false, false],
    ['Ready', null, true, false, false],
    ['InProgress', null, true, false, false],
    ['InProgress', 'not-a-date', true, false, false],
    ['InProgress', startedAt, true, true, false],
    ['Suspended', null, true, false, false],
    ['Suspended', startedAt, true, false, true],
    ['InProgress', startedAt, false, false, false],
    ['Suspended', startedAt, false, false, false],
  ] as const)('FR-004 guards Suspend/Resume: %s, start %s, manager %s', (status, actualStart, manager, suspend, resume) => {
    const { api, invoke } = detailPage(status, actualStart, manager);
    invoke('submitSuspend');
    invoke('resumeMission');
    expect(api.suspendMission).toHaveBeenCalledTimes(suspend ? 1 : 0);
    expect(api.resumeMission).toHaveBeenCalledTimes(resume ? 1 : 0);
  });
});
