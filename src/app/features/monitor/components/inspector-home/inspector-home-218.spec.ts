import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { DroneManagementApi } from '../../../drones/data-access/drone-management-api';
import { MissionsApi, normalizeMission } from '../../../missions/data-access/missions-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { InspectorHome } from './inspector-home';
import { inspectorTowerCounts } from './inspector-metrics';

const inspectorId = 'aaaaaaaa-0000-0000-0000-000000000001';
const team = (responseStatus: string) => [
  { id: 'me', userId: inspectorId, assignmentRole: 'Inspector', status: 'Active', responseStatus },
  { id: 'other', userId: 'another-user', assignmentRole: 'Analyst', status: 'Active', responseStatus: 'Pending' },
];

async function setup(mediaFails = false) {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-10T17:01:00Z'));
  const today = normalizeMission({ id: 'today', missionCode: 'NV-TODAY', status: 'InProgress',
    plannedStart: '2026-12-10T17:00:00Z', plannedEnd: '2026-12-10T20:00:00Z', team: team('Accepted') });
  const accepted = normalizeMission({ id: 'accepted', missionCode: 'NV-ACCEPTED', status: 'PendingAcceptance',
    plannedStart: '2026-12-12T04:00:00Z', team: team('Accepted') });
  const waiting = normalizeMission({ id: 'waiting', missionCode: 'NV-WAITING', status: 'PendingAcceptance',
    plannedStart: '2026-12-13T02:00:00Z', team: team('Pending'), confirmationDeadline: '2026-12-12T12:00:00Z' });
  const yesterday = normalizeMission({ id: 'yesterday', missionCode: 'NV-YESTERDAY', status: 'Cancelled',
    plannedStart: '2026-12-10T16:58:00Z', plannedEnd: '2026-12-10T16:59:00Z', team: team('Accepted') });
  const details = vi.fn().mockImplementation((id: string) => of(id === 'today' ? {
    ...today, droneId: 'real-uav', targets: [
      { towerId: 'c1', inspectionStatus: 'Inspected' },
      { towerId: 'c2', inspectionStatus: 'Skipped' },
      { towerId: 'c3', inspectionStatus: 'Pending' },
    ],
  } : accepted));
  const media = vi.fn().mockReturnValue(mediaFails ? throwError(() => new Error('offline')) :
    of({ files: [], statuses: new Map(), hasIncompleteRows: false, totalCount: 0 }));
  const drone = vi.fn().mockReturnValue(of({ code: 'UAV-01', operationalStatus: 'Reserved', technicalHealth: 'Healthy' }));
  const list = vi.fn().mockReturnValue(of([today, accepted, waiting, yesterday]));
  TestBed.configureTestingModule({
    imports: [InspectorHome],
    providers: [
      provideRouter([]), provideHttpClient(),
      { provide: FIELD_MISSIONS_API, useValue: { my: list } },
      { provide: MissionsApi, useValue: { get: details, getMissionMediaReviewStatuses: media } },
      { provide: DroneManagementApi, useValue: { getDrone: drone } },
      { provide: Auth, useValue: { user: signal({ id: inspectorId, role: 'Inspector', fullName: 'Phi công' }) } },
    ],
  });
  const fixture = TestBed.createComponent(InspectorHome);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { page: fixture.nativeElement as HTMLElement, details, media, drone };
}

describe('FE-REQ-218 FR-003 Inspector dashboard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('uses the UTC+7 day boundary and only my pending acceptance, not the other team members', async () => {
    const { page } = await setup();
    const dayOne = page.querySelector('[data-bar="2026-12-11"]');
    expect(dayOne?.textContent).toContain('1');
    expect(page.querySelector('[data-bar="2026-12-10"]')).toBeNull();
    // Bu 2026-12-20: không còn tab chờ xác nhận; nút góc phải chỉ dẫn tới nhiệm vụ tôi chưa nhận.
    const cta = page.querySelector('.dashboard-context a.primary');
    expect(cta?.textContent?.trim()).toBe('Yêu cầu xác nhận');
    expect(cta?.getAttribute('href')).toBe('/missions/waiting');
    expect(page.querySelector('a[href="/missions/accepted"]')).toBeNull();
  });

  it('keeps checked, skipped and remaining tower counts separate and reads primary UAV and media metadata only', async () => {
    const { page, details, media, drone } = await setup();
    expect(details).toHaveBeenCalledWith('today');
    expect(media).toHaveBeenCalledWith('today');
    expect(drone).toHaveBeenCalledWith('real-uav');
    const result = await new Promise(resolve => details('today').subscribe(resolve));
    expect(inspectorTowerCounts([result as ReturnType<typeof normalizeMission>])).toEqual({ inspected: 1, skipped: 1, remaining: 1 });
    expect(page.querySelector('[data-chart-marker="primary-uav"]')?.textContent).toContain('UAV-01');
    expect(page.querySelector('[data-unified-kpi="no-media"]')?.textContent).toContain('1');
  });

  it('does not turn a failed media metadata lookup into a verified zero-media mission', async () => {
    const { page } = await setup(true);
    const status = page.querySelector('[data-unified-kpi="no-media"]');
    expect(status?.textContent).toContain('—');
    expect(status?.textContent).not.toContain('1');
    expect(page.querySelector('[role="alert"] button')?.textContent).toContain('Thử lại');
    expect(page.querySelector('[data-chart-marker="primary-uav"]')?.textContent).toContain('UAV-01');
  });
});
