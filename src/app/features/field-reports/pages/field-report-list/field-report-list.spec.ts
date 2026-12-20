import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { FieldReportPage } from '../../../../models/field-reports.models';
import { FieldReportsApi } from '../../data-access/field-reports-api';
import { FieldReportList } from './field-report-list';

describe('FieldReportList (FE-REQ-203)', () => {
  const samplePage: FieldReportPage = {
    items: [
      {
        id: 'fr-1',
        reportCode: 'FR-001',
        targetAssetType: 'Span',
        towerId: null,
        towerCode: null,
        spanId: 'sp-1',
        spanCode: 'DZ110:VT01-VT02',
        transmissionLineId: 'l-1',
        transmissionLineCode: 'DZ110',
        regionId: 'r-1',
        regionName: 'Phường Bến Nghé',
        categoryCode: 'OTHER',
        categoryName: 'Lỗi khác tại hiện trường',
        severity: 'Emergency',
        description: 'Võng dây bất thường giữa khoảng cột.',
        validationStatus: 'Pending',
        reporterId: 'u-1',
        reporterName: 'Nguyễn Văn A',
        sourceTicketId: null,
        mediaUrls: [{ id: 'm1', url: 'https://minio.local/1.jpg', mediaType: 'image' }],
        createdAt: '2026-12-09T03:00:00Z',
      },
      {
        id: 'fr-2',
        reportCode: 'FR-002',
        targetAssetType: 'Tower',
        towerId: 'tw-1',
        towerCode: 'VT01',
        spanId: null,
        spanCode: null,
        transmissionLineId: 'l-1',
        transmissionLineCode: 'DZ110',
        regionId: 'r-1',
        regionName: 'Phường Bến Nghé',
        categoryCode: 'INSULATOR_CRACK',
        categoryName: 'Nứt sứ',
        severity: 'Normal',
        description: 'Nứt nhẹ bát sứ.',
        validationStatus: 'Confirmed',
        reporterId: 'u-2',
        reporterName: 'Trần Văn B',
        sourceTicketId: null,
        mediaUrls: [],
        createdAt: '2026-12-08T10:00:00Z',
      },
    ],
    pagination: { page: 1, pageSize: 10, totalItems: 2, totalPages: 1 },
  };

  const setup = (options: { role?: string; listError?: boolean } = {}) => {
    const api = {
      list: vi
        .fn()
        .mockReturnValue(options.listError ? throwError(() => ({ status: 500 })) : of(samplePage)),
    };
    const regionsApi = {
      getAll: vi.fn().mockReturnValue(of([{ id: 'r-1', name: 'Phường Bến Nghé', type: 'Ward' }])),
    };

    TestBed.configureTestingModule({
      imports: [FieldReportList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: options.role ?? 'Inspector' }) } },
        { provide: FieldReportsApi, useValue: api },
        { provide: RegionsApi, useValue: regionsApi },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } },
      ],
    });

    const fixture: ComponentFixture<FieldReportList> = TestBed.createComponent(FieldReportList);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    return { fixture, root, api, text };
  };

  it('requests 20 items per page, renders EVN flat table with plain semantic text and Chi tiết link to /ai-review/:id', () => {
    const { root, api, text } = setup({ role: 'Inspector' });
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 20 }));

    const table = root.querySelector('table.app-data-table');
    expect(table).not.toBeNull();
    expect(root.querySelector('.app-table-stage')).not.toBeNull();
    expect(root.querySelector('.app-pagination-footer app-pagination')).not.toBeNull();

    const search = root.querySelector<HTMLInputElement>('.app-filter-bar input[type="search"]');
    expect(search?.getAttribute('placeholder')).toMatch(/mã|mô tả|cột|khoảng cột/i);

    const rows = Array.from(root.querySelectorAll('tbody tr'));
    expect(rows).toHaveLength(2);
    expect(text(rows[0])).toContain('Khoảng cột');
    expect(text(rows[0])).toContain('DZ110:VT01-VT02');
    expect(text(rows[0])).toContain('Khẩn cấp');
    expect(text(rows[0])).toContain('Chờ duyệt');
    // Bu 2026-12-20: thống nhất tên tài sản; loại đã biết ghi Cột điện / Khoảng cột.
    expect(text(rows[1])).toContain('Cột điện');
    expect(text(rows[1])).toContain('VT01');
    expect(text(rows[1])).toContain('Bình thường');

    // No pill/badge styling wrappers in table cells
    expect(root.querySelectorAll('tbody td .badge, tbody td .status-pill')).toHaveLength(0);

    const detailLink = rows[0].querySelector<HTMLAnchorElement>('a.app-btn-action');
    expect(detailLink).not.toBeNull();
    expect(text(detailLink)).toBe('Chi tiết');
    expect(detailLink?.getAttribute('href')).toBe('/ai-review/fr-1');
  });

  it('shows Tạo báo lỗi hiện trường only for Inspector, Technician, SystemAdmin and hides for Manager/Analyst', () => {
    for (const allowedRole of ['Inspector', 'Technician', 'SystemAdmin']) {
      TestBed.resetTestingModule();
      const { root, text } = setup({ role: allowedRole });
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const createBtn = Array.from(root.querySelectorAll<HTMLElement>('.page-header .head-actions button, .page-header .head-actions a')).find(
        (el) => text(el) === 'Tạo báo lỗi hiện trường',
      );
      expect(createBtn).toBeDefined();
      createBtn!.click();
      expect(navSpy).toHaveBeenCalledWith(['/field-reports/new']);
    }

    for (const deniedRole of ['Manager', 'Analyst']) {
      TestBed.resetTestingModule();
      const { root, text } = setup({ role: deniedRole });
      const createBtn = Array.from(root.querySelectorAll<HTMLElement>('.page-header .head-actions button, .page-header .head-actions a')).find(
        (el) => text(el) === 'Tạo báo lỗi hiện trường',
      );
      expect(createBtn).toBeUndefined();
    }
  });

  it('surfaces HTTP 500 load error explicitly without faking empty success', () => {
    const { root, text } = setup({ role: 'Manager', listError: true });
    expect(text(root)).toContain('Không thể tải');
  });
});
