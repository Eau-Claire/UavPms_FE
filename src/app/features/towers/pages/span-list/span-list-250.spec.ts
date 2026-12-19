import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { routes } from '../../../../app.routes';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { TowerHistory, TowerPage } from '../../../../models/assets.models';
import { SpanHistory } from '../../../../models/lines.models';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { SpansHistoryApi } from '../../data-access/spans-history-api';
import { TowersApi } from '../../data-access/towers-api';
import { SpanDetail } from '../span-detail/span-detail';
import { TowerDetail } from '../tower-detail/tower-detail';
import { TowerList } from '../tower-list/tower-list';
import { SpanList } from './span-list';

const text = (el: Element | null | undefined): string =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

const sampleTowerHistory = (): TowerHistory => ({
  tower: {
    id: 't1',
    regionId: 'r1',
    regionName: 'Phường Thủ Đức',
    towerCode: 'HCM-TD-01',
    towerType: 'Thép đơn thân',
    transmissionLineId: 'l1',
    transmissionLineCode: 'LN-HCM-TDUC-01',
    sequenceOrder: 1,
    address: 'Đường Võ Văn Ngân',
    latitude: 10.85,
    longitude: 106.75,
    isActive: true,
  },
  anomalies: [],
  maintenanceHistory: [],
  stats: {
    totalAnomalies: 0,
    pendingAnomalies: 0,
    confirmedAnomalies: 0,
    openAnomalies: 0,
    totalTickets: 0,
    openTickets: 0,
    inProgressTickets: 0,
    activeTickets: 0,
  },
  anomaliesPagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
  maintenancePagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
});

const sampleSpanHistory = (): SpanHistory => ({
  span: {
    id: 's1',
    transmissionLineId: 'l1',
    transmissionLineCode: 'LN-HCM-TDUC-KCC',
    regionId: 'r1',
    fromTowerId: 't1',
    fromTowerCode: 'SPC_TD_01_001',
    toTowerId: 't2',
    toTowerCode: 'SPC_TD_01_006',
    spanCode: 'LN-HCM-TDUC-KCC:SPC_TD_01_001-SPC_TD_01_006',
    sequenceOrder: 1,
    geometry: null,
    lengthMeters: 312.4,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
  anomalies: [],
  maintenanceHistory: [],
  stats: {
    totalAnomalies: 0,
    pendingAnomalies: 0,
    confirmedAnomalies: 0,
    openAnomalies: 0,
    totalTickets: 0,
    openTickets: 0,
    inProgressTickets: 0,
    activeTickets: 0,
  },
  anomaliesPagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
  maintenancePagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
});

describe('FE-REQ-250 Asset Detail Unification & Span List', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('registers lazy /spans route for all authenticated roles with title Quản lý khoảng cột | UAV-PMS', async () => {
    const shellRoute = routes.find((r) => r.path === '' && Array.isArray(r.children));
    const spansRoute = shellRoute?.children?.find((r) => r.path === 'spans');
    expect(spansRoute).toBeDefined();
    expect(spansRoute?.canActivate).toBeUndefined();
    expect(spansRoute?.title).toBe('Quản lý khoảng cột | UAV-PMS');
    expect(await spansRoute?.loadComponent?.()).toBe(SpanList);
  });

  it('TowerDetail uses app-asset-history-tabs, has no stats strip, and omits Thứ tự trên tuyến', () => {
    TestBed.configureTestingModule({
      imports: [TowerDetail],
      providers: [
        provideRouter([]),
        { provide: TowersApi, useValue: { history: vi.fn().mockReturnValue(of(sampleTowerHistory())) } },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        { provide: LinesApi, useValue: { listAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
      ],
    });

    const fixture = TestBed.createComponent(TowerDetail);
    fixture.componentRef.setInput('id', 't1');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('app-asset-history-tabs')).not.toBeNull();
    expect(host.querySelector('.span-stats-strip, .tower-stats-row')).toBeNull();
    expect(text(host)).toContain('Khiếm khuyết');
    expect(text(host)).toContain('Lịch sử bảo trì');
    expect(text(host)).not.toContain('Thứ tự trên tuyến');
    expect(host.querySelectorAll('.line-overview-card > .line-meta-grid .meta-item')).toHaveLength(8);
  });

  it('SpanDetail splits Cột đầu and Cột cuối, drops Thứ tự trên tuyến and stats strip, and links breadcrumb/action to /spans', () => {
    TestBed.configureTestingModule({
      imports: [SpanDetail],
      providers: [
        provideRouter([]),
        { provide: SpansHistoryApi, useValue: { history: vi.fn().mockReturnValue(of(sampleSpanHistory())) } },
        { provide: RegionsApi, useValue: { get: () => of({ id: 'r1', name: 'Phường Thủ Đức' }) } },
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
      ],
    });

    const fixture = TestBed.createComponent(SpanDetail);
    fixture.componentRef.setInput('id', 's1');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const labels = Array.from(host.querySelectorAll('.line-meta-grid .meta-label')).map((el) => text(el));
    expect(labels).toContain('Cột đầu');
    expect(labels).toContain('Cột cuối');
    expect(labels).not.toContain('Cột đầu / cột cuối');
    expect(labels).not.toContain('Thứ tự trên tuyến');

    expect(host.querySelector('.span-stats-strip')).toBeNull();
    expect(text(host)).not.toContain('Tổng khiếm khuyết');
    expect(host.querySelector('.page-breadcrumb a[href="/spans"]')?.textContent?.trim()).toBe('Khoảng cột');
    expect(host.querySelector('.head-actions a[href="/spans"]')?.textContent?.trim()).toBe('Danh sách khoảng cột');
  });

  it('SpanList calls GET /spans?page=1&pageSize=20, renders plain text codes + Chi tiết link, and shows error + Thử lại on 500', () => {
    TestBed.configureTestingModule({
      imports: [SpanList],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Phường Thủ Đức' }]) } },
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Inspector' }) } },
      ],
    });

    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SpanList);
    fixture.detectChanges();

    const linesReq = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/lines`);
    linesReq.flush({ success: true, data: { items: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } } });

    const spansReq = http.expectOne(
      `${environment.apiBaseUrl}/spans?page=1&pageSize=20`,
    );
    spansReq.flush({
      success: true,
      data: {
        items: [
          {
            id: 's1',
            transmissionLineId: 'l1',
            transmissionLineCode: 'LN-HCM-01',
            regionId: 'r1',
            fromTowerId: 't1',
            fromTowerCode: 'T01',
            toTowerId: 't2',
            toTowerCode: 'T02',
            spanCode: 'LN-HCM-01:T01-T02',
            sequenceOrder: 1,
            lengthMeters: 245.5,
            isActive: true,
          },
        ],
        pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
      },
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const firstRow = host.querySelector('tbody tr')!;
    expect(text(firstRow)).toContain('LN-HCM-01');
    expect(text(firstRow)).toContain('LN-HCM-01:T01-T02');
    expect(text(firstRow)).toContain('T01');
    expect(text(firstRow)).toContain('T02');
    expect(text(firstRow)).toContain('245.5');
    // Plain text codes (no blue link in code cells), only Chi tiết action link
    expect(firstRow.querySelectorAll('a')).toHaveLength(1);
    const detailLink = firstRow.querySelector('a.app-btn-action[href="/spans/s1"]');
    expect(detailLink?.textContent?.trim()).toBe('Chi tiết');
    expect(detailLink?.getAttribute('aria-label')).toContain('LN-HCM-01:T01-T02');

    // Trigger 500 error on refresh -> shows error state + Thử lại
    const refreshBtn = host.querySelector<HTMLButtonElement>('.btn-refresh');
    refreshBtn?.click();
    const errReq = http.expectOne(`${environment.apiBaseUrl}/spans?page=1&pageSize=20`);
    errReq.flush(
      { message: 'Lỗi máy chủ' },
      new HttpErrorResponse({ status: 500, statusText: 'Internal Server Error' }),
    );
    fixture.detectChanges();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Lỗi máy chủ');
    expect(host.querySelector('[role="alert"] button')?.textContent?.trim()).toBe('Thử lại');
    http.verify();
  });

  it('TowerList renders towerCode as plain text and navigates via Chi tiết action link with aria-label', () => {
    const page: TowerPage = {
      items: [
        {
          id: 't1',
          regionId: 'r1',
          regionName: 'Phường Thủ Đức',
          towerCode: 'HCM-BT-171-T01',
          latitude: 10.8,
          longitude: 106.7,
          transmissionLineId: 'l1',
          transmissionLineCode: 'LN-171',
          isActive: true,
        },
      ],
      pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
    };

    TestBed.configureTestingModule({
      imports: [TowerList],
      providers: [
        provideRouter([]),
        { provide: TowersApi, useValue: { list: vi.fn().mockReturnValue(of(page)) } },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        { provide: LinesApi, useValue: { listAll: () => of([]) } },
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Inspector' }) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });

    const fixture = TestBed.createComponent(TowerList);
    fixture.detectChanges();
    const row = (fixture.nativeElement as HTMLElement).querySelector('tbody tr')!;
    expect(row.querySelectorAll('a')).toHaveLength(1);
    const link = row.querySelector('a.app-btn-action[href="/towers/t1"]');
    expect(link?.textContent?.trim()).toBe('Chi tiết');
    expect(link?.getAttribute('aria-label')).toBe('Xem chi tiết cột HCM-BT-171-T01');
  });
});
