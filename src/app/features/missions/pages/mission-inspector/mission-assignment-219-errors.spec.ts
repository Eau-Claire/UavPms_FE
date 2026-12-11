import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { MissionDetail } from '../mission-detail/mission-detail';
import { MissionInspector } from './mission-inspector';

const mission = { id: 'mission-219', status: 'PendingAcceptance' };
const assignment = { assignmentRole: 'INSPECTOR' };

function failedActionFixture(prototype: object, status: number) {
  const reject = () => throwError(() => new HttpErrorResponse({ status }));
  const api = {
    get: vi.fn(() => of({ ...mission, status: 'Cancelled' })),
    acceptAssignment: vi.fn(reject),
    postponeAssignment: vi.fn(reject),
  };
  const toast = { error: vi.fn(), success: vi.fn() };
  const component = Object.assign(Object.create(prototype) as object, {
    api,
    toast,
    mission: signal(mission),
    actionBusy: signal(false),
    destroyRef: { onDestroy: () => () => undefined },
    myAssignment: () => assignment,
    state: () => 'awaiting',
    canAcceptMemberAssignment: () => true,
    canRespondTo: () => true,
    canPostponeMyAssignment: () => true,
    postponeReason: () => 'Cần dời lịch',
    showAuthorizedMission: vi.fn(() => false),
  });
  return { component, api, toast };
}

describe('FE-REQ-223 response handling', () => {
  it.each([
    ['Mission Detail', MissionDetail.prototype, 'acceptMemberAssignment'],
    ['Mission Inspector', MissionInspector.prototype, 'confirmMission'],
  ] as const)('reloads %s on Accept 404 without reporting success', (_screen, prototype, action) => {
    const { component, api, toast } = failedActionFixture(prototype, 404);
    Reflect.apply(Reflect.get(component, action), component, [assignment]);

    expect(api.acceptAssignment).toHaveBeenCalledWith(mission.id);
    expect(api.get).toHaveBeenCalledExactlyOnceWith(mission.id);
    expect(toast.error).toHaveBeenCalledOnce();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each([400, 404])('keeps Inspector Postpone behavior on HTTP %d', (status) => {
    const { component, api, toast } = failedActionFixture(MissionInspector.prototype, status);
    Reflect.apply(Reflect.get(component, 'submitPostpone'), component, []);

    expect(api.postponeAssignment).toHaveBeenCalledWith(mission.id, 'Cần dời lịch');
    expect(api.get).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledOnce();
  });
});
