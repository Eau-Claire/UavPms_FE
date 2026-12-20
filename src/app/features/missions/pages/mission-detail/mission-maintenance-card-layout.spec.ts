
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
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

describe('Mission maintenance card layout', () => {
  it('puts the status beside the title, keeps short one-line rows and the open action in the footer', () => {
    const { fixture, host, getTickets, changes } = setup('maintenance');
    getTickets.mockReturnValueOnce(of([task]));
    changes.publish('m1');
    fixture.detectChanges();
    const card = host.querySelector('.maint-task-card');
    const head = card?.querySelector('.maint-task-head');
    expect(head?.querySelector('.maint-task-title')?.textContent?.trim()).toBe('Vật thể lạ');
    expect(head?.querySelector('.maint-ticket-status')).not.toBeNull();
    const labels = Array.from(card?.querySelectorAll('.maint-task-meta dt') ?? []).map((dt) => dt.textContent?.trim());
    expect(labels).toEqual(['Mức độ', 'Vị trí', 'Kỹ thuật viên', 'Mô tả']);
    expect(card?.textContent).toContain('Chưa có thông tin');
    expect(card?.textContent).not.toContain('Hiện trạng');
    expect(card?.querySelector('.maint-task-footer a[href="/maintenance/t1"]')).not.toBeNull();
  });
});
