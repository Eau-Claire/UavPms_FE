import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../../../app.routes';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { ReportsApi } from '../../data-access/reports-api';

@Component({ template: 'Route terminus', changeDetection: ChangeDetectionStrategy.OnPush })
class Terminus {}

const report = {
  id: 'report-1', title: 'Biên bản kiểm tra', code: 'BB-1', type: 'missionaudit',
  typeName: 'Biên bản kiểm tra nhiệm vụ bay', sourceId: 'mission-1', version: 2,
  pdfReady: false, hasSnapshot: true, createdAt: '2026-12-05T23:00:00Z',
};

async function setup(path: string, role = 'Manager', detail: unknown = report) {
  const api = {
    getReport: vi.fn().mockReturnValue(of(detail)),
    getMissionReport: vi.fn().mockReturnValue(of(null)),
    listReports: vi.fn().mockReturnValue(of({
      items: [], pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 },
    })),
    getRegions: vi.fn().mockReturnValue(of([])),
    generateReportFile: vi.fn(), downloadReportFile: vi.fn(),
    createMissionReport: vi.fn().mockReturnValue(of({ ...report, id: 'report-3', version: 3 })),
  };
  const reportRoutes = routes.flatMap((route) => route.children ?? [])
    .filter((route) => route.path?.startsWith('reports'));
  const testRoutes: Routes = [
    ...reportRoutes, { path: '403', component: Terminus }, { path: 'login', component: Terminus },
    { path: '**', component: Terminus },
  ];
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(testRoutes), { provide: ReportsApi, useValue: api },
      { provide: Auth, useValue: { isAuthenticated: () => Boolean(role), user: () => ({ role }) } },
      { provide: ToastService, useValue: toast },
    ],
  });
  const harness = await RouterTestingHarness.create(path);
  const button = (label: string) => Array.from(harness.routeNativeElement?.querySelectorAll('button') ?? [])
    .find((entry) => entry.textContent?.trim() === label);
  return { harness, button, api, toast, router: TestBed.inject(Router) };
}

afterEach(() => vi.restoreAllMocks());

describe('FE-REQ-217 Reports detail and route guards', () => {
  it.each(['Inspector', 'Analyst', 'Technician', ''])('FR-001 denies %s before report calls', async (role) => {
    const { api, router } = await setup('/reports/mission/mission-1', role);
    expect(router.url.split('?')[0]).toBe(role ? '/403' : '/login');
    expect(api.getReport).not.toHaveBeenCalled();
    expect(api.getMissionReport).not.toHaveBeenCalled();
    expect(api.listReports).not.toHaveBeenCalled();
  });

  it('FR-005 redirects the old FE link to the source filter without a legacy API call', async () => {
    const { api, router } = await setup('/reports/mission/mission-1', 'SystemAdmin');
    expect(router.url).toBe('/reports?sourceId=mission-1');
    expect(api.listReports).toHaveBeenCalledWith(expect.objectContaining({ sourceId: 'mission-1' }));
    expect(api.getMissionReport).not.toHaveBeenCalled();
  });

  it('FR-003 downloads once on generate, then uses the GET action', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pdf-test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { api, button, harness } = await setup('/reports/report-1');
    expect(api.getReport).toHaveBeenCalledWith('report-1');
    const pending = new Subject<{ blob: Blob; fileName: string }>();
    api.generateReportFile.mockReturnValue(pending);
    const file = { blob: new Blob(['%PDF-1.7']), fileName: 'BB-1.pdf' };
    api.downloadReportFile.mockReturnValue(of(file));
    button('Xuất & tải PDF')?.click();
    harness.detectChanges();
    expect(button('Xuất & tải PDF')?.disabled).toBe(true);
    expect(api.generateReportFile).toHaveBeenCalledTimes(1);
    pending.next(file);
    pending.complete();
    harness.detectChanges();
    expect(api.downloadReportFile).not.toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    button('Tải PDF')?.click();
    expect(api.downloadReportFile).toHaveBeenCalledWith('report-1', 'pdf');
  });

  it('FR-003 only offers GET for a historical snapshot and hides export without a snapshot', async () => {
    const { api, button, harness } = await setup('/reports/report-1', 'Manager',
      { ...report, type: 'defect', sourceId: null });
    expect(button('Tải PDF')).toBeDefined();
    expect(button('Xuất & tải PDF')).toBeUndefined();
    expect(button('Tạo phiên bản mới')).toBeUndefined();
    api.getReport.mockReturnValue(of({ ...report, type: 'defect', sourceId: null, hasSnapshot: false }));
    await harness.navigateByUrl('/reports/report-2');
    expect(button('Tải PDF')).toBeUndefined();
  });

  it('FR-004 creates a revision from MissionAudit and never offers creation on ClosedTicket', async () => {
    const { api, button, harness, router } = await setup('/reports/report-1');
    expect(button('Tạo phiên bản mới')).toBeDefined();
    button('Tạo phiên bản mới')?.click();
    await harness.fixture.whenStable();
    expect(api.createMissionReport).toHaveBeenCalledWith({ missionId: 'mission-1' });
    expect(router.url).toBe('/reports/report-3');
    api.getReport.mockReturnValue(of({ ...report, type: 'closedticket' }));
    await harness.navigateByUrl('/reports/report-2');
    expect(button('Tạo phiên bản mới')).toBeUndefined();
  });

  it('FR-006 shows 409 on PDF failure without treating the report as issued', async () => {
    const { api, button, toast, harness } = await setup('/reports/report-1');
    api.generateReportFile.mockReturnValue(throwError(() =>
      new HttpErrorResponse({ status: 409, error: { errorCode: 'REPORT_READ_ONLY' } }),
    ));
    expect(button('Xuất & tải PDF')).toBeDefined();
    button('Xuất & tải PDF')?.click();
    harness.detectChanges();
    expect(toast.error.mock.calls[0]?.[0]).toMatch(/chỉ đọc/i);
    expect(button('Xuất & tải PDF')?.disabled).toBe(false);
    expect(button('Tải PDF')).toBeUndefined();
  });
});
