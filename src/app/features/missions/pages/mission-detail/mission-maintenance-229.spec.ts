import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { UsersApi } from '../../../users/data-access/users-api';
import { MissionReviewChanges } from '../../../../core/services/mission-review-changes';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionDetail } from './mission-detail';

const task = {
  id: 't1', title: 'Vật thể lạ', status: 'Open', priority: 'Urgent',
  assignedTeam: 'Khu vực demo', defectDescription: 'Dị vật vướng dây dẫn',
  suggestedAction: 'Vật lạ trên dây dẫn (nhãn foreign_object)',
};

function setup(tab = 'overview') {
  const getTickets = vi.fn(() => of<readonly typeof task[]>([]));
  const getDetections = vi.fn(() => of([]));
  TestBed.configureTestingModule({ providers: [
    provideRouter([]),
    { provide: ActivatedRoute, useValue: { snapshot: {
      paramMap: convertToParamMap({ id: 'm1' }), queryParamMap: convertToParamMap({ tab }),
    } } },
    { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'SystemAdmin' }) } },
    { provide: UsersApi, useValue: { getAll: () => of([]), getAssignable: () => of([]) } },
    { provide: NotificationsRealtime, useValue: {
      connect: vi.fn(), joinMission: vi.fn(), leaveMission: vi.fn(),
      status$: new Subject(), aiAnalysisStatus$: new Subject(), missionEvents$: new Subject(),
      notifications$: new Subject(), maintenanceEvents$: new Subject(),
    } },
    { provide: MissionsApi, useValue: {
      get: () => of({ id: 'm1', missionCode: 'MS-1', title: 'Kiểm tra', status: 'InProgress', targets: [], team: [] }),
      getAssignmentsOverview: () => of({ assignments: [], totalRequiredCount: 0, confirmedCount: 0 }),
      getMissionDetections: getDetections, getMissionMaintenanceTasks: getTickets,
      getMissionMediaReviewStatuses: () => of({ statuses: new Map(), files: [], hasIncompleteRows: false }),
      getMissionActivities: () => of([]),
    } },
  ] });
  const fixture = TestBed.createComponent(MissionDetail);
  fixture.detectChanges();
  return { fixture, getTickets, getDetections, host: fixture.nativeElement as HTMLElement,
    changes: TestBed.inject(MissionReviewChanges) };
}

describe('FE-REQ-229 mission ticket readback', () => {
  it('refreshes only the current mission as soon as review is confirmed, before clicking the tab', () => {
    const { fixture, host, getTickets, getDetections, changes } = setup();
    const reads = getTickets.mock.calls.length;
    const detectionReads = getDetections.mock.calls.length;
    changes.publish('different');
    expect(getTickets).toHaveBeenCalledTimes(reads);
    getTickets.mockReturnValueOnce(of([task]));
    changes.publish('m1');
    fixture.detectChanges();
    expect(getTickets).toHaveBeenCalledTimes(reads + 1);
    expect(getDetections).toHaveBeenCalledTimes(detectionReads + 1);
    expect(host.querySelector('.mission-detail-tabs')?.textContent).toMatch(/Bảo trì\s*1/);
  });

  it('presents a real ticket without AI codes or implying that an open ticket is assigned', () => {
    const { fixture, host, getTickets, changes } = setup('maintenance');
    getTickets.mockReturnValueOnce(of([task]));
    changes.publish('m1');
    fixture.detectChanges();
    const panel = host.querySelector('.mission-maintenance-panel');
    expect(panel?.textContent).toContain('Phiếu bảo trì');
    expect(panel?.textContent).toContain('Chưa phân công');
    expect(panel?.textContent).toContain('Vật lạ trên dây dẫn');
    expect(panel?.textContent).not.toMatch(/Lệnh Công tác|Biện pháp|foreign_object|Khu vực demo/);
    expect(panel?.querySelectorAll('a[href="/maintenance/t1"]')).toHaveLength(1);
  });

  it('ignores a stale tickets response and reports a read failure without showing an empty state', () => {
    const { fixture, host, getTickets, changes } = setup('maintenance');
    const old = new Subject<readonly typeof task[]>();
    getTickets.mockReturnValueOnce(old);
    changes.publish('m1');
    getTickets.mockReturnValueOnce(of([task]));
    changes.publish('m1');
    old.next([]);
    fixture.detectChanges();
    expect(host.querySelector('.mission-detail-tabs')?.textContent).toMatch(/Bảo trì\s*1/);
    getTickets.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 502 })));
    changes.publish('m1');
    fixture.detectChanges();
    const panel = host.querySelector('.mission-maintenance-panel');
    expect(panel?.querySelector('[role=alert]')?.textContent).toBeTruthy();
    expect(panel?.textContent).toContain('Thử lại');
    expect(panel?.textContent).not.toContain('Chưa có phiếu bảo trì');
  });
});
