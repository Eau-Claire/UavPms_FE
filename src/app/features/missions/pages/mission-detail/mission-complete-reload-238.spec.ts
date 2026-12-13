import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MissionLifecycleRealtimeEvent } from '../../../notifications/data-access/notifications-realtime';
import { MissionDetail } from './mission-detail';

describe('FE-REQ-238 Complete readback', () => {
  const completedEvent: MissionLifecycleRealtimeEvent = {
    type: 'COMPLETED',
    missionId: 'm1',
    timestamp: '2026-12-13T00:00:00Z',
  };

  function setup() {
    const mission = signal({ id: 'm1', missionCode: 'M1', status: 'InProgress' });
    const response = new Subject<unknown>();
    const readback = new Subject<unknown>();
    const complete = vi.fn(() => response.asObservable());
    const get = vi.fn(() => readback.asObservable());
    const success = vi.fn();
    const error = vi.fn();
    const detail = Object.assign(Object.create(MissionDetail.prototype) as object, {
      mission,
      actionBusy: signal(false),
      completionAcceptedMissionId: signal<string | null>(null),
      completionBlocker: signal(null),
      canCompleteFlight: () => true,
      api: { complete, get },
      destroyRef: { destroyed: false, onDestroy: () => () => undefined } satisfies DestroyRef,
      toast: { success, error, warning: vi.fn() },
      loadActivities: vi.fn(),
      loadAssignmentsOverview: vi.fn(),
      loadMediaReviewStatuses: vi.fn(),
      showAuthorizedMission: vi.fn(() => true),
      showMissionLoadError: vi.fn(),
      errorMessage: vi.fn(() => 'Không thể tải lại thông tin nhiệm vụ.'),
    });
    const post = () => Reflect.apply(Reflect.get(detail, 'completeFlight'), detail, []);
    const event = (value = completedEvent) =>
      Reflect.apply(Reflect.get(detail, 'handleMissionRealtimeEvent'), detail, [value]);
    const reload = () => Reflect.apply(Reflect.get(detail, 'reloadMission'), detail, ['m1']);
    return { mission, response, readback, complete, get, success, error, post, event, reload };
  }

  it('FR-001 reuses the pending GET when COMPLETED follows successful POST', () => {
    const test = setup();
    test.post();
    test.response.next({ success: true });
    test.event();
    expect(test.complete).toHaveBeenCalledExactlyOnceWith('m1');
    expect(test.get).toHaveBeenCalledExactlyOnceWith('m1');
  });

  it('FR-001 reuses the pending GET when POST succeeds after COMPLETED', () => {
    const test = setup();
    test.post();
    test.event();
    test.response.next({ success: true });
    expect(test.complete).toHaveBeenCalledExactlyOnceWith('m1');
    expect(test.get).toHaveBeenCalledExactlyOnceWith('m1');
    expect(test.success).toHaveBeenCalledWith('Đã hoàn thành nhiệm vụ.');
  });

  it('FR-002 keeps the Complete readback error when the event opened the GET first', () => {
    const test = setup();
    test.post();
    test.event();
    test.response.next({ success: true });
    test.readback.error(new HttpErrorResponse({ status: 500 }));
    expect(test.error).toHaveBeenCalledExactlyOnceWith(
      'Đã hoàn thành nhiệm vụ, nhưng chưa tải lại được dữ liệu. Vui lòng tải lại trang.',
    );
  });

  it('FR-001 permits a new GET after the pending request fails', () => {
    const test = setup();
    test.event();
    test.readback.error(new HttpErrorResponse({ status: 500 }));
    test.reload();
    expect(test.get).toHaveBeenCalledTimes(2);
  });

  it('HC-01 ignores a COMPLETED event for another mission', () => {
    const test = setup();
    test.event({ ...completedEvent, missionId: 'other' });
    expect(test.get).not.toHaveBeenCalled();
  });
});
