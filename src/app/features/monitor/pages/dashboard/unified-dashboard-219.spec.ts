import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { Dashboard } from './dashboard';

function screen(role: string) {
  TestBed.configureTestingModule({
    imports: [Dashboard],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { user: signal({ id: 'u1', role }) } },
      { provide: FIELD_MISSIONS_API, useValue: { my: () => of([]) } },
    ],
  });
  const fixture = TestBed.createComponent(Dashboard);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
}

describe('FE-REQ-219 unified dashboard', () => {
  it.each(['SystemAdmin', 'Manager', 'Inspector', 'Analyst', 'Technician'])(
    'FR-001/002/003 renders one shared shell with four tiers, four KPIs and two accessible charts for %s',
    (role) => {
      const { host, http } = screen(role);
      expect(host.querySelectorAll('app-unified-dashboard-shell')).toHaveLength(1);
      const shell = host.querySelector('app-unified-dashboard-shell')!;
      expect(shell.querySelectorAll('[data-dashboard-tier]')).toHaveLength(4);
      // Bu 2026-12-20: bỏ KPI Chờ tôi xác nhận ở 3 vai trò hiện trường.
      expect(shell.querySelectorAll('[data-unified-kpi]')).toHaveLength(['Inspector', 'Analyst', 'Technician'].includes(role) ? 3 : 4);
      expect(shell.querySelectorAll('[data-unified-chart][role="img"][aria-label]')).toHaveLength(2);
      expect(shell.querySelectorAll('.detail-tabs-card')).toHaveLength(1);
      // Bu 2026-12-20: Inspector/Analyst/Technician bỏ tab Chờ tôi xác nhận; Manager/Admin thêm tab Nhiệm vụ đang thực hiện.
      expect(shell.querySelectorAll('[role="tab"]')).toHaveLength(['Inspector', 'Analyst', 'Technician'].includes(role) ? 2 : 4);
      expect(shell.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1);
      expect(shell.textContent).not.toMatch(/Hoàn thành gần đây|Khiếm khuyết gần đây|Đã hủy/);
      http.expectNone(req => req.url.endsWith('/audit-logs'));
    },
  );

  it.each([401, 403, 404, 500])('FR-007/008 distinguishes ticket source error %s from zero', (status) => {
    const { host, fixture, http } = screen('Technician');
    http.expectOne(req => req.url.endsWith('/maintenance/tickets/my'))
      .flush({}, { status, statusText: 'Test response' });
    fixture.detectChanges();
    const shell = host.querySelector('app-unified-dashboard-shell');
    expect(shell?.querySelector('[data-unified-kpi="overdue"]')?.textContent).toContain('—');
    expect(shell?.textContent).toContain('Thử lại');
    expect(shell?.textContent).not.toContain('Không có đầu việc tồn đọng trong ca');
  });
});
