import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../../../../app.routes';
import { Auth } from '../../../../core/auth/auth';
import { SpanHistory } from '../../../../models/lines.models';
import { RegionsApi } from '../../data-access/regions-api';
import { SpansHistoryApi } from '../../data-access/spans-history-api';
import { SpanDetail } from './span-detail';

const baseHistory = (overrides: Partial<SpanHistory> = {}): SpanHistory => ({
  span: {
    id: 's1',
    transmissionLineId: 'l1',
    transmissionLineCode: 'L110-A',
    regionId: 'r1',
    fromTowerId: 't1',
    fromTowerCode: 'VT01',
    toTowerId: 't2',
    toTowerCode: 'VT02',
    spanCode: 'L110-A:VT01-VT02',
    sequenceOrder: 3,
    geometry: null,
    lengthMeters: 250.5,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
  anomalies: [
    {
      id: 'anom-resolved',
      mediaId: 'm1',
      missionId: 'ms-1',
      categoryCode: 'BIRD_NEST',
      categoryName: 'Tổ chim trên dây',
      validationStatus: 'Resolved',
      aiSource: 'Cloud',
      detectedAt: '2026-12-10T05:00:00Z',
      severity: 'Emergency',
    } as SpanHistory['anomalies'][number],
    {
      id: 'anom-open',
      mediaId: 'm2',
      missionId: 'ms-2',
      categoryCode: 'BROKEN_STRAND',
      categoryName: 'Đứt sợi dây dẫn',
      validationStatus: 'Confirmed',
      aiSource: 'Cloud',
      detectedAt: '2026-12-09T01:30:00Z',
      isEmergency: true,
    } as SpanHistory['anomalies'][number],
    {
      id: 'anom-rejected',
      mediaId: 'm3',
      missionId: 'ms-3',
      categoryCode: 'CORROSION',
      categoryName: 'Ăn mòn dây dẫn',
      validationStatus: 'Rejected',
      aiSource: 'Edge',
      detectedAt: '2026-12-08T01:00:00Z',
    },
  ],
  maintenanceHistory: [
    {
      id: 'tk-closed',
      ticketCode: 'BT-002',
      anomalyId: 'anom-resolved',
      status: 'Closed',
      priority: 'High',
      description: '[AI Review] Tháo dỡ tổ chim',
      managerId: 'mgr-1',
      createdAt: '2026-12-10T06:00:00Z',
      resolvedAt: '2026-12-10T09:00:00Z',
      proofs: [],
    },
    {
      id: 'tk-open',
      ticketCode: 'BT-001',
      anomalyId: 'anom-open',
      status: 'Open',
      priority: 'Emergency',
      description: '[AI Review] Nối lại sợi dây bị đứt',
      managerId: 'mgr-1',
      createdAt: '2026-12-09T02:00:00Z',
      proofs: [],
    },
    {
      id: 'tk-cancelled',
      ticketCode: 'BT-003',
      anomalyId: 'anom-rejected',
      status: 'Cancelled',
      priority: 'Low',
      description: 'Phiếu đã hủy do trùng lặp',
      managerId: 'mgr-1',
      createdAt: '2026-12-08T02:00:00Z',
      proofs: [],
    },
  ],
  stats: {
    totalAnomalies: 3,
    pendingAnomalies: 0,
    confirmedAnomalies: 1,
    openAnomalies: 1,
    totalTickets: 3,
    openTickets: 1,
    inProgressTickets: 0,
    activeTickets: 1,
    lastInspectedAt: '2026-12-10T01:30:00Z',
  },
  anomaliesPagination: { page: 1, pageSize: 20, totalItems: 3, totalPages: 2 },
  maintenancePagination: { page: 1, pageSize: 20, totalItems: 3, totalPages: 2 },
  ...overrides,
});

describe('SpanDetail (FE-REQ-246)', () => {
  const setup = (options: {
    role?: string;
    from?: string;
    historyImpl?: ReturnType<typeof vi.fn>;
    regionGetImpl?: ReturnType<typeof vi.fn>;
  } = {}) => {
    const historySpy =
      options.historyImpl ?? vi.fn().mockReturnValue(of(baseHistory()));
    const regionGetSpy =
      options.regionGetImpl ?? vi.fn().mockReturnValue(of({ id: 'r1', name: 'Phường Bến Nghé', type: 'Ward' }));
    const regionGetAllSpy = vi.fn().mockReturnValue(of([]));

    TestBed.configureTestingModule({
      imports: [SpanDetail],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: options.role ?? 'Manager' }) } },
        { provide: SpansHistoryApi, useValue: { history: historySpy } },
        { provide: RegionsApi, useValue: { get: regionGetSpy, getAll: regionGetAllSpy } },
      ],
    });

    const fixture = TestBed.createComponent(SpanDetail);
    fixture.componentRef.setInput('id', 's1');
    if (options.from) fixture.componentRef.setInput('from', options.from);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    return { fixture, root, historySpy, regionGetSpy, regionGetAllSpy, text };
  };

  it('FR-001 / HC-02 registers lazy spans/:id route for all 5 roles and preserves lines/:id route', async () => {
    const shellRoute = routes.find((r) => r.path === '' && Array.isArray(r.children));
    expect(shellRoute).toBeDefined();
    const spanRoute = shellRoute!.children!.find((r) => r.path === 'spans/:id');
    expect(spanRoute).toBeDefined();
    expect(spanRoute!.canActivate).toBeUndefined();
    expect(spanRoute!.title).toBe('Chi tiết khoảng cột | UAV-PMS');
    const loaded = await spanRoute!.loadComponent!();
    expect(loaded).toBe(SpanDetail);

    const lineRoute = shellRoute!.children!.find((r) => r.path === 'lines/:id');
    expect(lineRoute).toBeDefined();
  });

  it('FR-001 / HC-01 / HC-02 renders 2x4 overview, GET /regions/{id} lookup, UTC+7 time, read-only actions, and RBAC line link for 5 roles', () => {
    for (const role of ['SystemAdmin', 'Manager', 'Inspector', 'Analyst', 'Technician'] as const) {
      TestBed.resetTestingModule();
      const { root, regionGetSpy, regionGetAllSpy, text } = setup({ role, from: role === 'Inspector' ? 'gis' : undefined });

      expect(regionGetSpy).toHaveBeenCalledWith('r1');
      expect(regionGetAllSpy).not.toHaveBeenCalled();

      const h1 = root.querySelector('h1');
      expect(text(h1)).toBe('Khoảng cột L110-A:VT01-VT02');

      const headActions = root.querySelector('.head-actions');
      expect(headActions?.querySelector('a[href="/gis?sel=span%3As1"], a[href="/gis?sel=span:s1"]')).not.toBeNull();
      if (role === 'Inspector') {
        expect(text(headActions)).toContain('Quay lại Bản đồ GIS');
      } else {
        expect(text(headActions)).toContain('Bản đồ GIS');
      }

      // Read-only entity: no create/edit/delete/deactivate controls
      const actionTexts = Array.from(root.querySelectorAll('.head-actions button, .head-actions a')).map((el) => text(el));
      expect(actionTexts.some((t) => /Chỉnh sửa|Ngừng hoạt động|Kích hoạt lại|Xóa|Tạo/.test(t))).toBe(false);

      const cells = Array.from(root.querySelectorAll('.line-overview-card > .line-meta-grid .meta-item'));
      expect(cells).toHaveLength(8);
      const gridText = text(root.querySelector('.line-overview-card > .line-meta-grid'));
      expect(gridText).toContain('L110-A:VT01-VT02');
      expect(gridText).toContain('250.5 m');
      expect(gridText).toContain('Phường Bến Nghé');
      expect(gridText).not.toContain('r1');
      expect(gridText).toContain('10/12/2026 08:30');
      expect(gridText).toContain('Hoạt động');

      expect(root.querySelector('a[href="/towers/t1"]')?.textContent?.trim()).toBe('VT01');
      expect(root.querySelector('a[href="/towers/t2"]')?.textContent?.trim()).toBe('VT02');
      expect(root.querySelector('a[href="/admin/regions/r1"]')?.textContent?.trim()).toBe('Phường Bến Nghé');

      const lineLink = root.querySelector('.line-meta-grid a[href="/lines/l1"]');
      if (role === 'SystemAdmin' || role === 'Manager') {
        expect(lineLink?.textContent?.trim()).toBe('L110-A');
      } else {
        expect(root.querySelector('a[href="/lines/l1"]')).toBeNull();
        expect(lineLink).toBeNull();
        expect(gridText).toContain('L110-A');
      }
    }
  });

  it('FR-001 handles region lookup error without blocking page and renders — when regionId is missing', () => {
    const errRes = setup({
      regionGetImpl: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 }))),
    });
    const gridErr = errRes.text(errRes.root.querySelector('.line-overview-card > .line-meta-grid'));
    expect(errRes.text(errRes.root.querySelector('h1'))).toBe('Khoảng cột L110-A:VT01-VT02');
    expect(gridErr).toContain('Không tải được khu vực');
    expect(gridErr).not.toContain('r1');

    TestBed.resetTestingModule();
    const missingRegionHistory = baseHistory({
      span: { ...baseHistory().span, regionId: null, lengthMeters: null, isActive: null },
      stats: { ...baseHistory().stats, lastInspectedAt: undefined },
    });
    const nullRes = setup({
      historyImpl: vi.fn().mockReturnValue(of(missingRegionHistory)),
    });
    expect(nullRes.regionGetSpy).not.toHaveBeenCalled();
    const regionCell = Array.from(nullRes.root.querySelectorAll('.meta-item')).find((el) =>
      nullRes.text(el.querySelector('.meta-label')).includes('Khu vực'),
    );
    expect(nullRes.text(regionCell?.querySelector('.meta-val'))).toBe('—');
  });

  it('FR-002 / HC-03 / HC-04 renders stats, switches tabs with keyboard & independent pagination, sorts & dims resolved items with green checkmarks, and blocks reversed date range', () => {
    const { fixture, root, historySpy, text } = setup({ role: 'Analyst' });

    const pageText = text(root);
    expect(pageText).toContain('Tổng khiếm khuyết');
    expect(pageText).toContain('Đang mở');
    expect(pageText).toContain('Chờ duyệt');
    expect(pageText).toContain('Đã xác nhận');
    expect(pageText).toContain('Tổng phiếu bảo trì');
    expect(pageText).toContain('Đang xử lý');

    // Tab 1: open anomalies before resolved anomalies + .is-resolved-row + green checkmark
    const anomalyRows = Array.from(root.querySelectorAll('#span-panel-anomalies tbody tr, [role="tabpanel"] tbody tr'));
    expect(anomalyRows).toHaveLength(3);
    expect(text(anomalyRows[0])).toContain('Đứt sợi dây dẫn');
    expect(anomalyRows[0].classList.contains('is-resolved-row')).toBe(false);
    expect(anomalyRows[1].classList.contains('is-resolved-row')).toBe(true);
    expect(text(anomalyRows[1])).toContain('✓ Đã khắc phục');
    expect(anomalyRows[2].classList.contains('is-resolved-row')).toBe(true);
    expect(text(anomalyRows[2])).toContain('✓ Đã từ chối');

    // Switch to Tab 2 via ArrowRight keyboard
    const tabs = root.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect(tabs).toHaveLength(2);
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');

    const maintRows = Array.from(root.querySelectorAll('[role="tabpanel"] tbody tr'));
    expect(maintRows).toHaveLength(3);
    expect(text(maintRows[0])).toContain('BT-001');
    expect(text(maintRows[0])).not.toContain('[AI Review]');
    expect(maintRows[0].classList.contains('is-resolved-row')).toBe(false);
    expect(maintRows[1].classList.contains('is-resolved-row')).toBe(true);
    expect(text(maintRows[1])).toContain('✓ Đã đóng');
    expect(maintRows[2].classList.contains('is-resolved-row')).toBe(true);
    expect(text(maintRows[2])).toContain('✓ Đã hủy');

    // Independent pagination on Tab 2
    const nextBtn = root.querySelector<HTMLButtonElement>('app-pagination button[aria-label*="Sau"], app-pagination button[aria-label*="Tiếp"]');
    nextBtn?.click();
    fixture.detectChanges();
    expect(historySpy).toHaveBeenLastCalledWith('s1', expect.objectContaining({ page: 2, pageSize: 20 }));

    // Reversed date range blocks API call and shows alert
    const callsBefore = historySpy.mock.calls.length;
    const fromInput = root.querySelector<HTMLInputElement>('#span-history-from, #history-from');
    const toInput = root.querySelector<HTMLInputElement>('#span-history-to, #history-to');
    expect(fromInput).not.toBeNull();
    expect(toInput).not.toBeNull();

    fromInput!.value = '10/12/2026';
    fromInput!.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    toInput!.value = '05/12/2026';
    toInput!.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(historySpy.mock.calls.length).toBe(callsBefore + 1);
    const alert = root.querySelector('[role="alert"]');
    expect(text(alert)).toContain('"Đến ngày" không được trước "Từ ngày".');
  });

  it('FR-004 renders 404 empty state, 403 forbidden state, 500 retry, and keeps data on 400 filter error', () => {
    const notFoundRes = setup({
      historyImpl: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 }))),
    });
    expect(notFoundRes.text(notFoundRes.root)).toContain('Không tìm thấy khoảng cột');
    expect(notFoundRes.text(notFoundRes.root)).toContain('Khoảng cột không tồn tại hoặc nằm ngoài khu vực bạn được phân công.');

    TestBed.resetTestingModule();
    const forbiddenRes = setup({
      historyImpl: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Không thuộc khu vực được phân công.' } }))),
    });
    expect(forbiddenRes.text(forbiddenRes.root)).toContain('Không có quyền truy cập');
    expect(forbiddenRes.text(forbiddenRes.root)).toContain('Không thuộc khu vực được phân công.');

    TestBed.resetTestingModule();
    const errSpy = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Lỗi máy chủ' } })))
      .mockReturnValueOnce(of(baseHistory()));
    const retryRes = setup({ historyImpl: errSpy });
    expect(retryRes.text(retryRes.root)).toContain('Lỗi máy chủ');
    const retryBtn = retryRes.root.querySelector<HTMLButtonElement>('app-data-state button');
    expect(retryBtn).not.toBeNull();
    retryBtn!.click();
    retryRes.fixture.detectChanges();
    expect(retryRes.text(retryRes.root.querySelector('h1'))).toBe('Khoảng cột L110-A:VT01-VT02');

    TestBed.resetTestingModule();
    const filter400Spy = vi
      .fn()
      .mockReturnValueOnce(of(baseHistory()))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Khoảng ngày lọc không hợp lệ.' } })));
    const badFilterRes = setup({ historyImpl: filter400Spy });
    const statusSelect = badFilterRes.root.querySelector<HTMLSelectElement>('select');
    statusSelect!.value = 'Confirmed';
    statusSelect!.dispatchEvent(new Event('change', { bubbles: true }));
    badFilterRes.fixture.detectChanges();

    expect(badFilterRes.text(badFilterRes.root.querySelector('h1'))).toBe('Khoảng cột L110-A:VT01-VT02');
    expect(badFilterRes.text(badFilterRes.root.querySelector('[role="alert"]'))).toContain('Khoảng ngày lọc không hợp lệ.');
    expect(badFilterRes.text(badFilterRes.root)).toContain('Đứt sợi dây dẫn');
  });
});
