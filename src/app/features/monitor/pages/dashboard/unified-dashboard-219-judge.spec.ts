import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { MissionsApi } from '../../../missions/data-access/missions-api';
import { AnalystMediaApi } from '../../data-access/analyst-media-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { Dashboard } from './dashboard';

const NOW = new Date('2026-12-10T03:00:00Z');
const ME = 'pilot-1';
const ownTeam = { id: 'as-1', userId: ME, assignmentRole: 'INSPECTOR', status: 'Active', responseStatus: 'Accepted', checkedInAt: null };
const flight = {
  id: 'mission-1', missionCode: 'NV-001', status: 'Confirmed', plannedStart: '2026-12-10T04:00:00Z',
  plannedEnd: '2026-12-10T05:00:00Z', droneId: 'drone-1', team: [ownTeam],
};
const region = { id: 'a', name: 'Phường A', type: 'Ward', isActive: true };
const envelope = (data: unknown) => ({ success: true, data });
const page = (items: object[]) => ({ items, page: 1, totalPages: 1, totalCount: items.length, pageSize: 100 });

function configure(role = 'SystemAdmin') {
  return TestBed.configureTestingModule({
    imports: [Dashboard],
    providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: Auth, useValue: { user: signal({ id: ME, role }) } },
      { provide: FIELD_MISSIONS_API, useExisting: MissionsApi },
    ],
  });
}

function screen(role?: string) {
  configure(role);
  const fixture = TestBed.createComponent(Dashboard);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const host = fixture.nativeElement as HTMLElement;
  const flush = (path: string, value: unknown) => http.expectOne(request => request.url.endsWith(path)).flush(envelope(value));
  const kpi = (name: string) => host.querySelector('[data-unified-kpi="' + name + '"]')!;
  return { fixture, http, host, flush, kpi };
}

describe('FE-REQ-219 vòng sửa JUDGE', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([false, true])('FR-005 uses the current active Inspector check-in, source error %s', async (failure) => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW.valueOf());
    const { fixture, http, host, flush, kpi } = screen('Inspector');
    flush('/missions/my', [flight]);
    fixture.detectChanges();
    TestBed.tick();
    const detail = http.expectOne(request => request.url.endsWith('/missions/mission-1'));
    if (failure) {
      detail.flush({}, { status: 503, statusText: 'Service Unavailable' });
    } else {
      detail.flush(envelope({ ...flight, team: [
        { ...ownTeam, userId: 'another-pilot' },
        { ...ownTeam, status: 'Revoked' },
        { ...ownTeam, checkedInAt: NOW.toISOString() },
      ] }));
    }
    http.match(request => request.url.endsWith('/drones/drone-1'))
      .forEach(request => request.flush(envelope({ id: 'drone-1', code: 'UAV-01', operationalStatus: 'Available', technicalHealth: 'Healthy' })));
    fixture.detectChanges();
    expect(host.querySelector('h1')?.textContent).toContain('Tổng quan kiểm tra viên');
    expect(host.textContent).not.toContain('Mở Check-in');
    expect(kpi('today').querySelector('.dim')?.textContent).toContain(failure ? 'Chờ Check-in: —' : 'Chờ Check-in: 0');
    if (failure) {
      expect(kpi('today').querySelector('.metric')?.textContent).toBe('—');
      expect(host.querySelector('[role="alert"] button')?.textContent).toContain('Thử lại');
    }
  });

  it.each([{ id: 'a', isActive: true }, { id: 'a', type: 'Ward' }])(
    'FR-008 leaves Operations unknown when regional eligibility is incomplete',
    (invalidRegion) => {
      const { fixture, flush, kpi, host, http } = screen();
      flush('/regions', page([invalidRegion]));
      fixture.detectChanges();
      expect(kpi('missions').querySelector('.metric')?.textContent).toBe('—');
      expect(host.querySelector('[role="alert"] button')?.textContent).toContain('Thử lại');
      http.expectNone(request => request.url.endsWith('/missions'));
    },
  );

  it('FR-008 rejects inconsistent page metadata instead of publishing a zero', () => {
    const { fixture, flush, kpi, host } = screen();
    flush('/regions', page([region]));
    flush('/missions', { ...page([]), page: 2 });
    fixture.detectChanges();
    expect(kpi('missions').querySelector('.metric')?.textContent).toBe('—');
    expect(host.querySelector('[role="alert"] button')?.textContent).toContain('Thử lại');
  });

  it('FR-008 rejects incomplete mission, assigned ticket and media responses at their API boundary', async () => {
    configure();
    const http = TestBed.inject(HttpTestingController);
    const missions = TestBed.inject(MissionsApi);
    const mine = firstValueFrom(missions.my());
    http.expectOne(request => request.url.endsWith('/missions/my')).flush(envelope([{ id: 'm' }]));
    await expect(mine).rejects.toThrow();

    const tickets = firstValueFrom(TestBed.inject(MaintenanceApi).mine({ strictDashboard: true }));
    http.expectOne(request => request.url.endsWith('/maintenance/tickets/my'))
      .flush(envelope({ items: [{ id: 'ticket-1', status: 'Assigned', technicianId: ME }], totalCount: 2 }));
    await expect(tickets).rejects.toThrow();

    const uploadList = firstValueFrom(missions.getMissionMediaReviewStatuses('m'));
    const analystList = firstValueFrom(TestBed.inject(AnalystMediaApi).list('m'));
    http.match(request => request.url.endsWith('/inspections/mission/m'))
      .forEach(request => request.flush(envelope({ items: [], totalCount: 1 })));
    await expect(uploadList).rejects.toThrow();
    await expect(analystList).rejects.toThrow();
  });

  it('reconciles inactive Manager scope grants before keeping only active wards and communes', () => {
    const { fixture, flush, host, http } = screen('Manager');
    const areas = http.expectOne(request => request.url.endsWith('/regions'));
    expect(areas.request.params.get('includeInactive')).toBe('true');
    areas.flush(envelope(page([region, { ...region, id: 'b', isActive: false }])));
    flush('/geographic-scopes', { regions: [{ regionId: 'a' }, { regionId: 'b' }] });
    for (const path of ['/projects', '/pre-mission-assessments', '/missions',
      '/maintenance/tickets', '/anomalies/pending', '/anomalies']) flush(path, page([]));
    fixture.detectChanges();
    const options = host.querySelectorAll<HTMLOptionElement>('[data-dashboard-region] option');
    expect(Array.from(options, option => option.value)).toEqual(['', 'a']);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    http.verify();
  });

  it('excludes a Manager row with asset detail 404 even when the mission region is in scope', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW.valueOf());
    const { fixture, flush, http, kpi } = screen('Manager');
    flush('/regions', page([region]));
    flush('/geographic-scopes', { regions: [{ regionId: 'a' }] });
    flush('/projects', page([]));
    flush('/pre-mission-assessments', page([]));
    flush('/missions', page([{ id: 'm', regionId: 'a', status: 'InProgress', plannedStart: NOW.toISOString() }]));
    flush('/maintenance/tickets', page([
      { id: 'missing', towerId: 'missing-tower', missionId: 'm', status: 'Assigned', dueDate: '2026-12-09T00:00:00Z' },
      { id: 'valid', towerId: 'valid-tower', regionId: 'a', status: 'Assigned', dueDate: '2026-12-09T00:00:00Z' },
    ]));
    http.expectOne(request => request.url.endsWith('/towers/missing-tower'))
      .flush({}, { status: 404, statusText: 'Not Found' });
    flush('/anomalies/pending', page([]));
    flush('/anomalies', page([]));
    fixture.detectChanges();
    expect(kpi('tickets').querySelector('.metric')?.textContent).toBe('1');
    http.verify();
  });

  it('limits orphan towers to Admin All and uses the mission region only for tower detail 404', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW.valueOf());
    const { fixture, flush, host, http, kpi } = screen();
    const missingAsset = { towerId: 'deleted-tower' };
    const anchors = [
      { id: 'orphan', ...missingAsset },
      { id: 'fallback', ...missingAsset, missionId: 'm' },
      { id: 'valid', towerId: 'active-tower' },
      { id: 'outside', towerId: 'outside-tower', missionId: 'm' },
    ];
    function flushSources() {
      flush('/projects', page([]));
      flush('/pre-mission-assessments', page([]));
      flush('/missions', page([{ id: 'm', regionId: 'a', status: 'InProgress', plannedStart: NOW.toISOString() }]));
      flush('/maintenance/tickets', page(anchors.map(row => ({
        ...row, id: 'ticket-' + row.id, anomalyId: 'other-' + row.id,
        status: 'Assigned', dueDate: '2026-12-09T00:00:00Z',
      }))));
      flush('/anomalies/pending', page([]));
      flush('/anomalies', page(anchors.map(row => ({
        ...row, id: 'defect-' + row.id, isEmergency: true, validationStatus: 'Confirmed',
      }))));
      const missing = http.match(request => request.url.endsWith('/towers/deleted-tower'));
      expect(missing).toHaveLength(2);
      missing.forEach(request => request.flush({}, { status: 404, statusText: 'Not Found' }));
      for (const [id, regionId] of [['active-tower', 'a'], ['outside-tower', 'b']]) {
        const found = http.match(request => request.url.endsWith('/towers/' + id));
        expect(found).toHaveLength(2);
        found.forEach(request => request.flush(envelope({ id, regionId })));
      }
      fixture.detectChanges();
    }
    function expectCounts(count: string) {
      expect(kpi('tickets').querySelector('.metric')?.textContent).toBe(count);
      expect(kpi('defects').querySelector('.metric')?.textContent).toBe(count);
    }
    flush('/regions', page([region]));
    flushSources();
    expectCounts('3');
    const chart = host.querySelector('[data-unified-chart="backlog"]');
    expect(chart?.querySelectorAll('.chart-label')).toHaveLength(1);
    expect(chart?.querySelector('.chart-value')?.textContent).toBe('4');

    const select = host.querySelector<HTMLSelectElement>('[data-dashboard-region]')!;
    select.value = 'a';
    select.dispatchEvent(new Event('change'));
    flushSources();
    expectCounts('2');
    http.verify();
  });

  it('FR-004/Q3 uses the mission region only without an anchor and removes misleading KPI links', () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW.valueOf());
    const { fixture, flush, kpi } = screen();
    flush('/regions', page([region]));
    flush('/missions', page([{ id: 'm', regionId: 'a', status: 'InProgress', plannedStart: NOW.toISOString() }]));
    flush('/maintenance/tickets', page([
      { id: 'inside', anomalyId: 'd1', missionId: 'm', status: 'Assigned', dueDate: '2026-12-09T00:00:00Z' },
      { id: 'outside', anomalyId: 'd2', missionId: 'm', towerId: 'tower-b', tower: { regionId: 'b' },
        status: 'Assigned', dueDate: '2026-12-09T00:00:00Z' },
    ]));
    flush('/anomalies/pending', page([]));
    flush('/anomalies', page([{ id: 'd3', missionId: 'm', isEmergency: true, validationStatus: 'Confirmed' }]));
    fixture.detectChanges();
    expect(kpi('tickets').querySelector('.metric')?.textContent).toBe('1');
    expect(kpi('defects').querySelector('.metric')?.textContent).toBe('1');
    expect(kpi('tickets').querySelector('a')).toBeNull();
    expect(kpi('defects').querySelector('a')).toBeNull();
  });
});
