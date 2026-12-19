import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../../../core/toast/toast.service';
import { ReportsApi } from '../../data-access/reports-api';
import { ReportsPage } from './reports-page';

const row = {
  id: 'report-1', title: 'Biên bản kiểm tra', code: 'BB-1', type: 'missionaudit',
  typeName: 'Biên bản kiểm tra nhiệm vụ bay', sourceId: 'mission-1', version: 2,
  pdfReady: false, hasSnapshot: true, createdAt: '2026-12-05T23:00:00Z',
};
const results = (items: readonly unknown[]) => ({
  items, pagination: { page: 1, pageSize: 10, totalItems: items.length, totalPages: 1 },
});

function setup(items: readonly unknown[] = [row], sourceId?: string) {
  const api = {
    listReports: vi.fn().mockReturnValue(of(results(items))),
    getRegions: vi.fn().mockReturnValue(of([{ id: 'reg-1', name: 'Phường Mẫu' }])),
  };
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  TestBed.configureTestingModule({
    imports: [ReportsPage],
    providers: [
      provideRouter([]), { provide: ReportsApi, useValue: api }, { provide: ToastService, useValue: toast },
      { provide: ActivatedRoute, useValue: { queryParamMap: new BehaviorSubject(convertToParamMap({ sourceId })) } },
    ],
  });
  const fixture = TestBed.createComponent(ReportsPage);
  fixture.detectChanges();
  const host: HTMLElement = fixture.nativeElement;
  const button = (label: string) => Array.from(host.querySelectorAll('button'))
    .find((element) => element.textContent?.trim() === label);
  return { fixture, host, api, toast, button };
}

describe('FE-REQ-217 Reports list', () => {
  it('FR-002/007 shows version, PDF state, date in Vietnam time and links for keyboard access', () => {
    const { host, api } = setup([row], 'mission-1');
    expect(api.listReports).toHaveBeenCalledWith(expect.objectContaining({ sourceId: 'mission-1', page: 1 }));
    expect(host.textContent).toContain('Chưa phát hành');
    expect(host.textContent).toContain('06/12/2026 06:00');
    expect(host.querySelector('tbody tr td')?.textContent?.trim()).toBe('BB-1');
    expect(host.querySelector('tbody a.app-btn-action[href="/reports/report-1"]')?.textContent?.trim()).toBe('Chi tiết');
    expect(host.querySelector('colgroup')).not.toBeNull();
  });

  it('FR-005 does not render Excel, legacy creation, or mutation controls', () => {
    const { host } = setup();
    expect(host.textContent).not.toMatch(/Tải Excel|Tạo báo cáo|Xóa báo cáo|Phê duyệt|Gửi duyệt/);
  });

  it('FR-002 filters by region and resets to page 1', () => {
    const { host, fixture, api, button } = setup();
    const region = host.querySelector<HTMLSelectElement>('#report-region')!;
    region.value = 'reg-1';
    region.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(api.listReports).toHaveBeenLastCalledWith(expect.objectContaining({ regionId: 'reg-1', page: 1 }));
    button('Xóa lọc')?.click();
    fixture.detectChanges();
    expect(region.value).toBe('');
  });

  it('FR-002 renders a genuine empty response as empty rather than an error', () => {
    const { host } = setup([]);
    expect(host.textContent).toContain('Không tìm thấy báo cáo nào phù hợp điều kiện lọc.');
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('FR-006 clears stale data on 403 and does not restore it after reset', () => {
    const { host, api, fixture, button } = setup();
    expect(host.textContent).toContain('BB-1');
    api.listReports.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    button('Làm mới')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('không có quyền');
    expect(host.textContent).not.toContain('BB-1');
    button('Xóa lọc')?.click();
    fixture.detectChanges();
    expect(host.textContent).not.toContain('BB-1');
  });

  it('FR-006 offers retry after 500', () => {
    const { host, api, fixture, button } = setup();
    api.listReports.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    button('Làm mới')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Không thể tải');
    expect(button('Thử lại')).toBeDefined();
  });
});
