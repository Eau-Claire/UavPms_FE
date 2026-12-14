import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { OperationsDashboard } from './operations-dashboard';

function setup(role: string) {
  TestBed.configureTestingModule({
    imports: [OperationsDashboard],
    providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: Auth, useValue: { user: signal({ id: 'owner', role }) } },
    ],
  });
  const fixture = TestBed.createComponent(OperationsDashboard);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const host = fixture.nativeElement as HTMLElement;
  const flush = (path: string, data: unknown) => http.expectOne((request) => request.url.endsWith(path))
    .flush({ success: true, data });
  const area = (id: string, name: string) => ({ id, name, type: 'Ward', isActive: true });
  const tab = (id: string) => {
    host.querySelector<HTMLButtonElement>('[data-dashboard-view="' + id + '"]')?.click();
    fixture.detectChanges();
  };
  const kpi = (id: string) => host.querySelector('[data-unified-kpi="' + id + '"] .metric')?.textContent?.trim();
  return { fixture, host, http, flush, area, tab, kpi };
}

function page(items: object[]) {
  return { items, totalCount: items.length, totalPages: 1 };
}

const iso = (delta: number) => new Date(Date.now() + delta).toISOString();

describe('Operations dashboard direct scope and visual presentation', () => {
  it('does not use records outside Manager direct scope even with All areas selected', () => {
    const { fixture, host, flush, area, tab, kpi } = setup('Manager');
    flush('/regions', page([area('a', 'Phường A'), area('b', 'Phường B')]));
    flush('/users/owner/geographic-scopes', { regions: [{ regionId: 'a' }] });
    flush('/projects', page([
      { id: 'p1', status: 'Active', regionId: 'a', name: 'Đợt trong vùng', eligibleMissionCount: 10, completedMissionCount: 5 },
      { id: 'p2', status: 'Active', regionId: 'b', name: 'Đợt ngoài vùng', eligibleMissionCount: 10, completedMissionCount: 0 },
    ]));
    flush('/pre-mission-assessments', []);
    flush('/missions', page([
      { id: 'm1', status: 'InProgress', regionId: 'a', plannedStart: iso(-60_000), plannedEnd: iso(60_000) },
      { id: 'm2', status: 'InProgress', regionId: 'b', plannedStart: iso(-60_000), plannedEnd: iso(60_000) },
    ]));
    flush('/anomalies/pending', page([
      { id: 'd1', validationStatus: 'Pending', missionId: 'm1', categoryName: 'Khuyết tật trong vùng', isEmergency: true },
      { id: 'd2', validationStatus: 'Pending', missionId: 'm2', categoryName: 'Khuyết tật ngoài vùng', isEmergency: true },
    ]));
    flush('/anomalies', page([{ id: 'd3', validationStatus: 'Confirmed', missionId: 'm1', categoryName: 'Khuyết tật đã có phiếu', isEmergency: true }]));
    flush('/maintenance/tickets', page([
      { id: 't1', anomalyId: 'd3', status: 'Closed', tower: { regionId: 'a' } },
      { id: 't2', anomalyId: 'd4', status: 'Assigned', tower: { regionId: 'a' }, dueDate: iso(-60_000) },
      { id: 't3', anomalyId: 'd5', status: 'Assigned', tower: { regionId: 'b' }, dueDate: iso(-60_000) },
    ]));
    fixture.detectChanges();
    expect(kpi('tickets')).toBe('1');
    expect(kpi('missions')).toBe('1');
    expect(kpi('defects')).toBe('1');
    const progress = host.querySelector('[data-unified-chart="progress"]')?.textContent;
    expect(progress).toContain('50%');
    expect(progress).toContain('Đợt trong vùng');
    expect(progress).not.toContain('Đợt ngoài vùng');
    tab('incidents');
    const queue = host.querySelector('[role="tabpanel"]')?.textContent;
    expect(queue).toContain('Khuyết tật trong vùng');
    expect(queue).not.toContain('ngoài vùng');
    expect(queue).not.toContain('đã có phiếu');
    expect((host.querySelector('[data-dashboard-region]') as HTMLSelectElement).value).toBe('');
  });

  it('clears old campaign data as soon as the selected scope changes', () => {
    const { fixture, host, flush, area, http } = setup('Manager');
    flush('/regions', page([area('a', 'Phường A'), area('b', 'Phường B')]));
    flush('/users/owner/geographic-scopes', { regions: [{ regionId: 'a' }, { regionId: 'b' }] });
    flush('/projects', page([{ id: 'p1', status: 'Active', regionId: 'a', name: 'Đợt cũ' }]));
    fixture.detectChanges();
    const chart = host.querySelector('[data-unified-chart="progress"]');
    expect(chart?.textContent).toContain('Đợt cũ');
    const picker = host.querySelector<HTMLSelectElement>('[data-dashboard-region]')!;
    picker.value = 'b';
    picker.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(chart?.textContent).not.toContain('Đợt cũ');
    expect(http.match((request) => request.url.endsWith('/projects') && request.params.get('regionId') === 'b')).toHaveLength(1);
  });

  it('shows localized audit entries and actor, but not refresh tokens', () => {
    const { fixture, host, flush, tab } = setup('SystemAdmin');
    tab('audit');
    flush('/audit-logs', page([
      { id: 'a1', operatorEmail: 'admin@example.test', tableName: 'Missions', actionType: 'Modified' },
      { id: 'a2', tableName: 'InspectionMedia', actionType: 'MediaMarkedClean' },
      { id: 'a3', operatorEmail: 'hidden@example.test', tableName: 'RefreshTokens', actionType: 'Added' },
    ]));
    fixture.detectChanges();
    const audit = host.querySelector('[role="tabpanel"] table')?.textContent;
    expect(audit).toContain('Người thực hiện');
    expect(audit).toContain('admin@example.test');
    expect(audit).toContain('Hệ thống');
    expect(audit).toContain('Cập nhật');
    expect(audit).toContain('Nhiệm vụ bay');
    expect(audit).toContain('Đánh dấu đạt');
    expect(audit).toContain('Tư liệu kiểm tra');
    expect(audit).not.toContain('hidden@example.test');
    expect(host.querySelector('a[href="/admin/audit-logs"]')?.textContent).toContain('Xem toàn bộ nhật ký');
  });

  it('orders active campaigns by progress and shows true per-campaign and weighted totals', () => {
    const { fixture, host, flush, area } = setup('SystemAdmin');
    flush('/regions', page([area('a', 'Phường A'), area('b', 'Phường B')]));
    flush('/projects', page([
      { id: 'p1', name: 'Đợt A1', status: 'Active', regionId: 'a', eligibleMissionCount: 10, completedMissionCount: 2 },
      { id: 'p2', name: 'Đợt A2', status: 'Active', regionId: 'a', eligibleMissionCount: 20, completedMissionCount: 4 },
      { id: 'p3', name: 'Đợt B', status: 'Active', regionId: 'b', eligibleMissionCount: 14, completedMissionCount: 0 },
    ]));
    fixture.detectChanges();
    const progress = host.querySelector('[data-unified-chart="progress"]')?.textContent ?? '';
    expect(progress.indexOf('Đợt B')).toBeGreaterThanOrEqual(0);
    expect(progress.indexOf('Đợt B')).toBeLessThan(progress.indexOf('Đợt A1'));
    expect(progress).toContain('0% (0/14 nhiệm vụ)');
    expect(progress).toContain('20% (2/10 nhiệm vụ)');
    expect(progress).toContain('20% (4/20 nhiệm vụ)');
    expect(progress).toContain('13,6% (6/44 nhiệm vụ)');
  });

  it('does not show a past confirmed mission whose assigned inspector checked in', () => {
    const { fixture, host, flush, area, tab } = setup('SystemAdmin');
    flush('/regions', page([area('a', 'Phường A')]));
    flush('/missions', page([
      { id: 'm1', regionId: 'a', missionCode: 'MS-READY', status: 'Confirmed', plannedStart: iso(-60_000) },
      { id: 'm2', regionId: 'a', missionCode: 'MS-LATE', status: 'Confirmed', plannedStart: iso(-60_000) },
    ]));
    const checked = (checkedInAt: string | null) => ({
      status: 'Confirmed',
      team: [{ assignmentRole: 'INSPECTOR', status: 'Active', responseStatus: 'Accepted', checkedInAt }],
    });
    flush('/missions/m1', checked(iso(-90_000)));
    flush('/missions/m2', checked(null));
    fixture.detectChanges();
    tab('coordination');
    const queue = host.querySelector('[role="tabpanel"]')?.textContent;
    expect(queue).not.toContain('MS-READY');
    expect(queue).toContain('MS-LATE');
    expect(queue).toContain('Quá giờ chưa check-in');
  });
});
