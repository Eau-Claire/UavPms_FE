import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { backendFallbackInterceptor } from '../../../../core/http/backend-fallback-interceptor';
import { BackendFallbackService } from '../../../../core/http/backend-fallback.service';
import { ToastService } from '../../../../core/toast/toast.service';
import { ReportsApi } from '../../data-access/reports-api';
import { ReportDetailPage } from '../mission-report-page/mission-report-page';
import { ReportsPage } from './reports-page';

const report = {
  id: 'report-a',
  code: 'BB-01',
  title: 'Biên bản thử nghiệm',
  type: 'missionaudit',
  typeName: 'Biên bản kiểm tra nhiệm vụ bay',
  pdfReady: false,
  hasSnapshot: true,
  sourceId: 'mission-a',
  version: 1,
  createdAt: '2026-12-10T00:00:00Z',
};
const routes = [{ path: 'reports/:id', component: ReportDetailPage }];
const createToast = () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() });

function button(root: ParentNode | null, label: string): HTMLButtonElement {
  const el = Array.from(root?.querySelectorAll('button') ?? [])
    .find((item) => item.textContent?.trim() === label);
  if (!el) throw new Error(`Không tìm thấy nút "${label}".`);
  return el;
}

afterEach(() => vi.restoreAllMocks());

describe('FE-REQ-217 JUDGE regressions', () => {
  it.each([502, 0])('does not replay a revision POST after HTTP %i or network failure', async (status) => {
    const toast = createToast();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([backendFallbackInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
      ],
    });
    const fallback = TestBed.inject(BackendFallbackService);
    fallback.resetToPrimary();
    try {
      const http = TestBed.inject(HttpTestingController);
      const base = `${environment.apiBaseUrl}/reports`;
      const harness = await RouterTestingHarness.create('/reports/report-a');
      http.expectOne({ method: 'GET', url: `${base}/report-a` }).flush({ success: true, data: report });
      harness.detectChanges();
      button(harness.routeNativeElement, 'Tạo phiên bản mới').click();
      const request = http.expectOne({ method: 'POST', url: base });
      expect(request.request.body).toEqual({ type: 'MissionAudit', missionId: 'mission-a' });
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush(null, { status, statusText: 'Bad Gateway' });
      http.expectNone((req) => req.method === 'POST');
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.success).not.toHaveBeenCalled();
      http.verify();
    } finally {
      fallback.resetToPrimary();
    }
  });

  it.each(['generate', 'download'])('ignores stale %s PDF after A → B → A and a fresh 403', async (kind) => {
    const toast = createToast();
    const oldFile = new Subject<{ blob: Blob; fileName: string }>();
    const initial = { ...report, pdfReady: kind === 'download' };
    const api = {
      getReport: vi.fn()
        .mockReturnValueOnce(of(initial))
        .mockReturnValueOnce(of({ ...report, id: 'report-b', code: 'BB-02' }))
        .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 }))),
      generateReportFile: vi.fn(() => oldFile),
      downloadReportFile: vi.fn(() => oldFile),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: ReportsApi, useValue: api }, { provide: ToastService, useValue: toast }],
    });
    const save = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pending');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const harness = await RouterTestingHarness.create('/reports/report-a');
    button(harness.routeNativeElement, kind === 'generate' ? 'Xuất & tải PDF' : 'Tải PDF').click();
    const pdfRequest = kind === 'generate' ? api.generateReportFile : api.downloadReportFile;
    expect(pdfRequest).toHaveBeenCalledTimes(1);
    await harness.navigateByUrl('/reports/report-b');
    await harness.navigateByUrl('/reports/report-a');
    expect(api.getReport.mock.calls).toEqual([['report-a'], ['report-b'], ['report-a']]);
    oldFile.next({ blob: new Blob(['%PDF-1.7']), fileName: 'BB-01.pdf' });
    oldFile.complete();
    harness.detectChanges();
    expect(save).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(harness.routeNativeElement?.textContent).not.toContain('BB-01');
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain('Không thể xem báo cáo này');
  });

  it('clears an active region filter after a 403 without restoring stale rows', async () => {
    const listReports = vi.fn()
      .mockReturnValueOnce(of({
        items: [report], pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
      }))
      .mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'reports', component: ReportsPage }]),
        { provide: ReportsApi, useValue: { listReports, getRegions: () => of([{ id: 'region-a', name: 'Phường thử' }]) } },
        { provide: ToastService, useValue: createToast() },
      ],
    });
    const harness = await RouterTestingHarness.create('/reports');
    const host = harness.routeNativeElement;
    expect(host?.textContent).toContain('BB-01');
    const region = host?.querySelector<HTMLSelectElement>('#report-region');
    if (!region) throw new Error('Thiếu bộ lọc khu vực.');
    region.value = 'region-a';
    region.dispatchEvent(new Event('change'));
    harness.detectChanges();
    expect(listReports).toHaveBeenLastCalledWith(expect.objectContaining({ regionId: 'region-a', page: 1 }));
    expect(host?.querySelector('[role="alert"]')?.textContent).toContain('không có quyền');
    const reset = button(host, 'Xóa lọc');
    expect(reset.disabled).toBe(false);
    reset.click();
    harness.detectChanges();
    expect(listReports).toHaveBeenCalledTimes(3);
    expect(listReports).toHaveBeenLastCalledWith(expect.objectContaining({ regionId: undefined, page: 1 }));
    expect(region.value).toBe('');
    expect(host?.textContent).not.toContain('BB-01');
    expect(host?.querySelector('[role="alert"]')?.textContent).toContain('không có quyền');
  });
});
