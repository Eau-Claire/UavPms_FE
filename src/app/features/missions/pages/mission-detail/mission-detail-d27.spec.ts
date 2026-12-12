import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import * as missionAccess from '../../data-access/mission-access';
import { MissionDetail } from './mission-detail';

describe('FE-REQ-220 / D-27', () => {
  function setup(allowed: boolean, failure?: HttpErrorResponse) {
    const mission = signal({ id: 'm1', status: 'InProgress' });
    const complete = vi.fn(() => failure ? throwError(() => failure) : of({ success: true }));
    const reloadMission = vi.fn();
    const success = vi.fn();
    const error = vi.fn();
    const detail = Object.assign(Object.create(MissionDetail.prototype) as object, {
      mission, actionBusy: signal(false), completionAcceptedMissionId: signal<string | null>(null),
      completionBlocker: signal(null), canOperateFlight: () => true, canCompleteFlight: () => allowed,
      api: { complete }, reloadMission, loadActivities: vi.fn(),
      destroyRef: { destroyed: false, onDestroy: () => () => undefined } satisfies DestroyRef,
      toast: { success, error }, errorMessage: () => 'Lỗi từ máy chủ',
    });
    const invoke = () => Reflect.apply(Reflect.get(detail, 'completeFlight'), detail, []);
    return { invoke, mission, complete, reloadMission, success, error };
  }

  it('FR-001 does not call Complete when only the Start/operate gate is true', () => {
    const test = setup(false);
    test.invoke();
    expect(test.complete).not.toHaveBeenCalled();
    expect(test.success).not.toHaveBeenCalled();
  });

  it.each([
    [['Manager'], 'Active', 'INSPECTOR', ['r1'], false],
    [['Manager', 'Inspector'], 'Active', 'INSPECTOR', ['r1'], true],
    [['Inspector'], 'Active', 'INSPECTOR', ['r2'], false],
    [['Inspector'], 'Active', 'ANALYST', ['r1'], false],
    [['Inspector'], 'Revoked', 'INSPECTOR', ['r1'], false],
    [['SystemAdmin'], 'Revoked', 'ANALYST', [], true],
  ] as const)('FR-001 uses account roles, active slot and direct scope: %j', (roles, status, slot, scopes, expected) => {
    const predicate: unknown = Reflect.get(missionAccess, 'canCompleteMission');
    expect(typeof predicate).toBe('function');
    const result: unknown = Reflect.apply(predicate as (...args: unknown[]) => unknown, undefined, [
      { status: 'InProgress', regionId: 'r1', team: [{ userId: 'u1', status, assignmentRole: slot }] },
      'u1', roles, scopes,
    ]);
    expect(result).toBe(expected);
  });

  it.each([null, { title: 'Forbidden' }])('FR-003 handles 403 by HTTP status: %j', (body) => {
    const test = setup(true, new HttpErrorResponse({ status: 403, error: body }));
    test.invoke();
    expect(test.error).toHaveBeenCalledWith(expect.stringContaining('không có quyền'));
    expect(test.success).not.toHaveBeenCalled();
    expect(test.reloadMission).not.toHaveBeenCalled();
    expect(test.mission().status).toBe('InProgress');
  });

  it.each([401, 404, 500, 0])('FR-003 never shows success or changes state on HTTP %d', (status) => {
    const test = setup(true, new HttpErrorResponse({ status }));
    test.invoke();
    expect(test.error).toHaveBeenCalledOnce();
    expect(test.success).not.toHaveBeenCalled();
    expect(test.mission().status).toBe('InProgress');
  });

  it('FR-003 reloads authoritative mission data after success without guessing Completed', () => {
    const test = setup(true);
    test.invoke();
    expect(test.complete).toHaveBeenCalledWith('m1');
    expect(test.reloadMission).toHaveBeenCalledWith('m1', expect.stringContaining('tải lại'));
    expect(test.mission().status).toBe('InProgress');
    expect(test.success).toHaveBeenCalledOnce();
  });
});
