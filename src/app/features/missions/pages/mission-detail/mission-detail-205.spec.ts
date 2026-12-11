import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, signal } from '@angular/core';
import { throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MissionDetail } from './mission-detail';

describe('FE-REQ-205 mission completion and cancellation', () => {
  function setup(manager = true) {
    const error = vi.fn();
    const complete = vi.fn(() => throwError(() => new HttpErrorResponse({
      status: 409, error: { errorCode: 'MISSION_COMPLETE_REQUIRES_MEDIA_OR_REVIEW' },
    })));
    const cancelMissionWithReason = vi.fn(() => throwError(() => new HttpErrorResponse({
      status: 400, error: { errorCode: 'CANCEL_REASON_REQUIRED' },
    })));
    const detail = Object.assign(Object.create(MissionDetail.prototype) as object, {
      mission: signal({ id: 'm1', status: 'InProgress' }),
      actionBusy: signal(false),
      cancelReason: signal(''),
      completionBlocker: signal(null),
      canCompleteFlight: () => true,
      isManager: () => manager,
      api: { complete, cancelMissionWithReason },
      destroyRef: { destroyed: false, onDestroy: () => () => undefined } satisfies DestroyRef,
      toast: { error, suppressTag: vi.fn() },
      errorMessage: () => 'Lỗi chung',
    });
    const invoke = (method: string) => Reflect.apply(Reflect.get(detail, method), detail, []);
    return { invoke, detail, error, complete, cancelMissionWithReason };
  }

  it('FR-005 translates completion 409 without changing mission state', () => {
    const { invoke, detail, error, complete } = setup();
    invoke('completeFlight');
    expect(complete).toHaveBeenCalledWith('m1');
    expect(error).toHaveBeenCalledWith(expect.stringContaining('ít nhất một tệp'));
    expect(detail.mission().status).toBe('InProgress');
  });

  it('FR-006 refuses blank reason and then trims reason; translates backend 400', () => {
    const { invoke, detail, error, cancelMissionWithReason } = setup();
    detail.cancelReason.set('   ');
    invoke('submitCancel');
    expect(cancelMissionWithReason).not.toHaveBeenCalled();
    detail.cancelReason.set('  Thời tiết xấu  ');
    invoke('submitCancel');
    expect(cancelMissionWithReason).toHaveBeenCalledWith('m1', 'Thời tiết xấu');
    expect(error).toHaveBeenCalledWith(expect.stringContaining('lý do hủy'));
  });

  it('FR-006 never sends cancel for an unauthorized role', () => {
    const { invoke, detail, cancelMissionWithReason } = setup(false);
    detail.cancelReason.set('Thời tiết xấu');
    invoke('submitCancel');
    expect(cancelMissionWithReason).not.toHaveBeenCalled();
  });
});
