import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { DroneManagementApi } from '../../../drones/data-access/drone-management-api';
import { MissionsApi, normalizeMission } from '../../../missions/data-access/missions-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { MonitorApi } from '../../data-access/monitor-api';
import { InspectorHome } from './inspector-home';

const ME = 'aaaaaaaa-0000-0000-0000-000000000001';
const NOW = Date.parse('2026-12-10T02:00:00Z');
const team = (responseStatus: string, checkedInAt?: string) => [
  { id: 'as-1', userId: ME, userName: 'Tôi', assignmentRole: 'Inspector', status: 'Active', responseStatus, checkedInAt },
];
const mission = (id: string, missionCode: string, title: string, status: string, response: string, regionName?: string) =>
  normalizeMission({ id, missionCode, title, status, regionName, plannedStart: '2026-12-10T03:00:00Z',
    plannedEnd: '2026-12-10T05:00:00Z', confirmationDeadline: '2026-12-10T03:00:00Z',
    droneId: 'uav-1', team: team(response) });

const missions = [
  mission('m-pending', 'NV-001', 'Tuyến 110kV A', 'PendingAcceptance', 'Pending', 'Đà Nẵng'),
  mission('m-ready', 'NV-002', 'Tuyến 220kV B', 'Ready', 'Accepted', 'Huế'),
  mission('m-flying', 'NV-003', 'Tuyến 500kV C', 'InProgress', 'Accepted'),
  mission('m-done', 'NV-004', 'Tuyến 35kV D', 'Completed', 'Accepted'),
];

async function setup(myMissions = of(missions)) {
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  const missionsApi = { my: vi.fn().mockReturnValue(myMissions) };
  const checkIn = vi.fn().mockReturnValue(of(null));
  const monitorApi = { getAlerts: vi.fn().mockReturnValue(of([])) };
  const media = vi.fn().mockReturnValue(of({ files: [], statuses: new Map(), hasIncompleteRows: false, totalCount: 0 }));
  const drones = vi.fn().mockReturnValue(of({ code: 'UAV-01', operationalStatus: 'Available', technicalHealth: 'Healthy' }));
  await TestBed.configureTestingModule({
    imports: [InspectorHome],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FIELD_MISSIONS_API, useValue: missionsApi },
      { provide: MissionsApi, useValue: { getMissionMediaReviewStatuses: media, getInspectorCheckIn: checkIn } },
      { provide: DroneManagementApi, useValue: { getDrone: drones } },
      { provide: MonitorApi, useValue: monitorApi },
      { provide: Auth, useValue: { user: signal({ id: ME, fullName: 'Nguyễn Văn Bay', role: 'Inspector' }) } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(InspectorHome);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, missionsApi, monitorApi, checkIn };
}

const panel = (el: HTMLElement) => el.querySelector('[role="tabpanel"]') as HTMLElement;
const tab = (el: HTMLElement, key: string) =>
  el.querySelector<HTMLButtonElement>('[role="tab"][data-dashboard-view="' + key + '"]')!;
const rowLink = (el: HTMLElement, id: string) =>
  panel(el).querySelector<HTMLAnchorElement>('a.app-btn-action[href^="/missions/' + id + '"]');

describe('InspectorHome', () => {
  afterEach(() => vi.restoreAllMocks());

  it('greets the user with the role label and loads only personal data without embedded alert sidebar', async () => {
    const { el, missionsApi, monitorApi } = await setup();
    expect(el.querySelector('h1')?.textContent).toContain('Tổng quan kiểm tra viên');
    // Bu 2026-12-20: bỏ dòng phụ (vai trò · tên · giờ) dưới tiêu đề.
    expect(el.querySelector('.dashboard-context p')).toBeNull();
    expect(missionsApi.my).toHaveBeenCalledTimes(1);
    expect(monitorApi.getAlerts).not.toHaveBeenCalled();
    expect(el.querySelector('app-personal-alerts-card')).toBeNull();
  });

  it('groups actionable missions under one shared panel and links each to its task', async () => {
    const { fixture, el } = await setup();
    // Bu 2026-12-20: không còn tab chờ xác nhận; nút góc phải mở thẳng nhiệm vụ cần xác nhận.
    expect(tab(el, 'awaiting')).toBeNull();
    const cta = el.querySelector('.dashboard-context a.primary');
    expect(cta?.textContent?.trim()).toBe('Yêu cầu xác nhận');
    expect(cta?.getAttribute('href')).toBe('/missions/m-pending');

    expect(tab(el, 'flight-today').getAttribute('aria-selected')).toBe('true');
    expect(panel(el).textContent).toContain('NV-002');
    expect(panel(el).textContent).toContain('Sẵn sàng');
    expect(rowLink(el, 'm-ready')?.getAttribute('href')).toBe('/missions/m-ready');

    tab(el, 'upload').click();
    fixture.detectChanges();
    expect(rowLink(el, 'm-flying')?.getAttribute('href')).toBe('/missions/m-flying?tab=upload');
    expect(el.textContent).not.toContain('NV-004');
    expect(el.textContent).not.toContain('Hoàn thành gần đây');
    expect(el.querySelector('.badge')).toBeNull();
    expect(el.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
    expect(tab(el, 'paused')).toBeNull();
  });

  it('moves the mission from confirmation to check-in, then removes that action after check-in', async () => {
    const { fixture, el, missionsApi, checkIn } = await setup();
    const confirmed = { ...missions[0], status: 'Confirmed' as const, team: normalizeMission({ team: team('Accepted') }).team };
    missionsApi.my.mockReturnValue(of([confirmed]));
    (fixture.componentInstance as unknown as { missions: { refresh(): void } }).missions.refresh();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(tab(el, 'flight-today').getAttribute('aria-selected')).toBe('true');
    // Cột thao tác luôn là "Chi tiết"; hành động cụ thể nằm trong nhãn trợ năng và nút Check-in góc phải.
    expect(rowLink(el, 'm-pending')?.getAttribute('aria-label')).toContain('Mở Check-in');
    expect(el.querySelector('.dashboard-context a.primary')?.textContent?.trim()).toBe('Check-in');

    checkIn.mockReturnValue(of('2026-12-10T02:01:00Z'));
    missionsApi.my.mockReturnValue(of([{ ...confirmed }]));
    (fixture.componentInstance as unknown as { missions: { refresh(): void } }).missions.refresh();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(rowLink(el, 'm-pending')).toBeNull();
    expect(el.querySelector('.dashboard-context a.primary')).toBeNull();
  });

  it('shows an error state with retry when the missions cannot be loaded', async () => {
    const { el } = await setup(throwError(() => new Error('down')));
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Không thể tải danh sách nhiệm vụ của bạn.');
    expect(el.querySelector('[role="alert"] button')?.textContent).toContain('Thử lại');
  });
});
