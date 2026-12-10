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
  return { fixture, host, http, flush, area };
}

function page(items: object[]) {
  return { items, totalCount: items.length, totalPages: 1 };
}

describe('FE-REQ-218 Judge correction and operations UX', () => {
  it('does not use records outside Manager direct scope even with All areas selected', () => {
    const { fixture, host, flush, area } = setup('Manager');
    flush('/regions', page([area('a', 'Phường A'), area('b', 'Phường B')]));
    flush('/users/owner/geographic-scopes', { regions: [{ regionId: 'a' }] });
    flush('/projects', page([
      { id: 'p1', status: 'Active', regionId: 'a', name: 'Đợt trong vùng', totalScopeTowerCount: 10, inspectedTowerCount: 5 },
      { id: 'p2', status: 'Active', regionId: 'b', name: 'Đợt ngoài vùng', totalScopeTowerCount: 10, inspectedTowerCount: 0 },
    ]));
    flush('/pre-mission-assessments', []);
    flush('/missions', page([
      { id: 'm1', status: 'InProgress', regionId: 'a' },
      { id: 'm2', status: 'InProgress', regionId: 'b' },
    ]));
    flush('/anomalies/pending', page([
      { id: 'd1', validationStatus: 'Pending', missionId: 'm1', categoryName: 'Khuyết tật trong vùng', isEmergency: true },
      { id: 'd2', validationStatus: 'Pending', missionId: 'm2', categoryName: 'Khuyết tật ngoài vùng', isEmergency: true },
    ]));
    flush('/anomalies', page([]));
    const createdAt = new Date(Date.now() - 86_400_000).toISOString();
    flush('/maintenance/tickets', page([
      { id: 't1', status: 'Closed', tower: { regionId: 'a' }, createdAt },
      { id: 't2', status: 'Open', tower: { regionId: 'a' }, createdAt },
      { id: 't3', status: 'Closed', tower: { regionId: 'b' }, createdAt },
    ]));
    fixture.detectChanges();
    const kpi = (key: string) => host.querySelector('[data-dashboard-kpi="' + key + '"] .kpi-number')?.textContent?.trim();
    expect(kpi('closure')).toBe('50%');
    expect(kpi('progress')).toBe('50%');
    expect(kpi('missions')).toBe('1');
    expect(kpi('defects')).toBe('1');
    const queue = host.querySelector('table[aria-label="Việc ưu tiên"]')?.textContent;
    expect(queue).toContain('Đợt trong vùng');
    expect(queue).toContain('Khuyết tật trong vùng');
    expect(queue).not.toContain('ngoài vùng');
    expect((host.querySelector('[data-dashboard-region]') as HTMLSelectElement).value).toBe('');
  });

  it('clears the project detail at scope reload before any new data is returned', () => {
    const { fixture, host, flush, area, http } = setup('Manager');
    flush('/regions', page([area('a', 'Phường A')]));
    flush('/users/owner/geographic-scopes', { regions: [{ regionId: 'a' }] });
    flush('/projects', page([{ id: 'p1', status: 'Active', regionId: 'a', name: 'Đợt A' }]));
    fixture.detectChanges();
    const picker = host.querySelector<HTMLSelectElement>('.project-select select')!;
    picker.value = 'p1';
    picker.dispatchEvent(new Event('change'));
    flush('/projects/p1', { towers: [{ id: 't1', transmissionLineId: 'l1', transmissionLineCode: 'Đường dây cũ', isInspected: true }] });
    fixture.detectChanges();
    expect(host.textContent).toContain('Đường dây cũ');
    Array.from(host.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Làm mới')?.click();
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Đường dây cũ');
    expect(http.match((request) => request.url.endsWith('/users/owner/geographic-scopes'))).toHaveLength(1);
  });

  it('shows localized audit entries and actor, but not refresh tokens', () => {
    const { fixture, host, flush } = setup('SystemAdmin');
    host.querySelector<HTMLButtonElement>('[data-dashboard-view="audit"]')?.click();
    flush('/audit-logs', page([
      { id: 'a1', operatorEmail: 'admin@example.test', tableName: 'Missions', actionType: 'Modified' },
      { id: 'a2', tableName: 'InspectionMedia', actionType: 'MediaMarkedClean' },
      { id: 'a3', operatorEmail: 'hidden@example.test', tableName: 'RefreshTokens', actionType: 'Added' },
    ]));
    fixture.detectChanges();
    const audit = host.querySelector('table[aria-label="Nhật ký quản trị"]')?.textContent;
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

  it('orders ward progress from low to high and shows real inspected totals and campaign count', () => {
    const { fixture, host, flush, area } = setup('SystemAdmin');
    flush('/regions', page([area('a', 'Phường A'), area('b', 'Phường B')]));
    flush('/projects', page([
      { id: 'p1', status: 'Active', regionId: 'a', totalScopeTowerCount: 10, inspectedTowerCount: 2 },
      { id: 'p2', status: 'Active', regionId: 'a', totalScopeTowerCount: 20, inspectedTowerCount: 4 },
      { id: 'p3', status: 'Active', regionId: 'b', totalScopeTowerCount: 14, inspectedTowerCount: 0 },
    ]));
    fixture.detectChanges();
    const progress = host.querySelector('.progress-bars')?.textContent ?? '';
    expect(progress.indexOf('Phường B')).toBeGreaterThanOrEqual(0);
    expect(progress.indexOf('Phường B')).toBeLessThan(progress.indexOf('Phường A'));
    expect(progress).toContain('0% (0/14 cột · 1 đợt)');
    expect(progress).toContain('20% (6/30 cột · 2 đợt)');
  });
});
