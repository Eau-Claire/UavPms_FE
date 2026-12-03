import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../../../core/toast/toast.service';
import { ReportItem, ReportListResult } from '../../../../models/reports.models';
import { ReportsApi } from '../../data-access/reports-api';
import { ReportsPage } from './reports-page';

const SAMPLE_REPORTS: readonly ReportItem[] = [
  {
    id: 'rp-001',
    code: 'BC-2026-001',
    title: 'Báo cáo khuyết tật tuyến 110kV mẫu A',
    type: 'DefectReport',
    typeName: 'Báo cáo khuyết tật',
    status: 'approved',
    statusName: 'Đã duyệt',
    createdAt: '2026-11-10T08:00:00Z',
    region: { id: 'reg-1', name: 'Khu vực Mẫu 1' },
    creator: { id: 'usr-1', fullName: 'Nguyễn Văn A' },
    defectCount: 3,
    hasSnapshot: true,
  },
  {
    id: 'rp-002',
    code: 'BC-2026-002',
    title: 'Báo cáo kiểm tra nhiệt mẫu B',
    type: 'ThermalInspection',
    typeName: 'Kiểm tra nhiệt',
    status: 'pending',
    statusName: 'Chờ duyệt',
    createdAt: '2026-11-12T09:30:00Z',
    region: null,
    creator: { id: 'usr-2', fullName: 'Trần Thị B' },
    defectCount: 0,
    hasSnapshot: false,
  },
];

const buildListResult = (items: readonly ReportItem[] = SAMPLE_REPORTS): ReportListResult => ({
  items,
  pagination: { page: 1, pageSize: 10, totalItems: items.length, totalPages: 1 },
});

describe('ReportsPage (REQ-001 Gate 5)', () => {
  let fixture: ComponentFixture<ReportsPage>;
  let api: {
    listReports: ReturnType<typeof vi.fn>;
    getRegions: ReturnType<typeof vi.fn>;
    createReport: ReturnType<typeof vi.fn>;
    deleteReport: ReturnType<typeof vi.fn>;
    downloadReportFile: ReturnType<typeof vi.fn>;
    getStatistics: ReturnType<typeof vi.fn>;
  };
  let toast: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
  };

  const setup = () => {
    TestBed.configureTestingModule({
      imports: [ReportsPage],
      providers: [
        provideRouter([]),
        { provide: ReportsApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(ReportsPage);
    fixture.detectChanges();
  };

  const queryButtonByText = (label: string): HTMLButtonElement => {
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    );
    const match = buttons.find((btn) => btn.textContent?.trim() === label);
    if (!match) throw new Error(`Button "${label}" not found`);
    return match;
  };

  beforeEach(() => {
    toast = {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    };
    api = {
      listReports: vi.fn().mockReturnValue(of(buildListResult())),
      getRegions: vi.fn().mockReturnValue(of([{ id: 'reg-1', name: 'Khu vực Mẫu 1' }])),
      createReport: vi.fn().mockReturnValue(of(SAMPLE_REPORTS[0])),
      deleteReport: vi.fn().mockReturnValue(of(null)),
      downloadReportFile: vi.fn().mockReturnValue(
        of({ blob: new Blob(['pdf-content']), fileName: 'BC-2026-001.pdf' }),
      ),
      getStatistics: vi.fn().mockReturnValue(
        of({
          total: 2,
          byType: { defect: 1, periodic: 0, thermal: 1, corridor: 0 },
          byStatus: { approved: 1, pending: 1, draft: 0 },
        }),
      ),
    };
  });

  it('loads reports on init, disables download buttons until a row is selected, and downloads PDF', () => {
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    setup();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Báo cáo khuyết tật tuyến 110kV mẫu A');
    expect(host.textContent).toContain('Báo cáo kiểm tra nhiệt mẫu B');

    const pdfBtn = queryButtonByText('Tải PDF');
    const excelBtn = queryButtonByText('Tải Excel');
    expect(pdfBtn.disabled).toBe(true);
    expect(excelBtn.disabled).toBe(true);

    const firstRow = host.querySelector<HTMLTableRowElement>('tbody tr');
    expect(firstRow).not.toBeNull();
    firstRow?.click();
    fixture.detectChanges();

    expect(pdfBtn.disabled).toBe(false);
    expect(excelBtn.disabled).toBe(false);
    expect(firstRow?.getAttribute('aria-selected')).toBe('true');

    pdfBtn.click();
    fixture.detectChanges();

    expect(api.downloadReportFile).toHaveBeenCalledWith('rp-001', 'pdf');
    expect(toast.success).toHaveBeenCalledWith('Đã tải tệp PDF thành công.');

    createObjectURL.mockRestore();
    revokeObjectURL.mockRestore();
  });

  it('supports keyboard selection (Enter and Space) with tabindex and aria-selected (WCAG 2.2 AA)', () => {
    setup();

    const host = fixture.nativeElement as HTMLElement;
    const rows = host.querySelectorAll<HTMLTableRowElement>('tbody tr');
    const firstRow = rows[0];

    expect(firstRow.getAttribute('tabindex')).toBe('0');
    expect(firstRow.getAttribute('aria-selected')).toBe('false');

    firstRow.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(firstRow.getAttribute('aria-selected')).toBe('true');

    firstRow.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    fixture.detectChanges();
    expect(firstRow.getAttribute('aria-selected')).toBe('false');
  });

  it('applies status filter and resets them cleanly', () => {
    setup();

    const host = fixture.nativeElement as HTMLElement;
    const statusSelect = host.querySelector<HTMLSelectElement>('#report-status')!;

    expect(host.querySelector('#report-type')).toBeNull();
    statusSelect.value = 'approved';
    statusSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(api.listReports).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: 'approved',
        page: 1,
      }),
    );

    const resetBtn = queryButtonByText('Xóa lọc');
    expect(resetBtn.disabled).toBe(false);
    resetBtn.click();
    fixture.detectChanges();

    expect(statusSelect.value).toBe('all');
    expect(resetBtn.disabled).toBe(true);
  });

  it('renders empty state when API returns no reports', () => {
    api.listReports.mockReturnValue(of(buildListResult([])));
    setup();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Không tìm thấy báo cáo nào phù hợp điều kiện lọc.');
  });

  it('clears stale rows, cache, and selection on 403 Forbidden so resetFilters cannot leak cached data', () => {
    setup();

    const host = fixture.nativeElement as HTMLElement;
    const firstRow = host.querySelector<HTMLTableRowElement>('tbody tr');
    firstRow?.click();
    fixture.detectChanges();
    expect(queryButtonByText('Tải PDF').disabled).toBe(false);

    // Subsequent 403 on refresh must clear rows, selection, and pageCache
    api.listReports.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
    );
    queryButtonByText('Làm mới').click();
    fixture.detectChanges();

    expect(host.querySelector('.app-error-banner')).toBeNull();
    expect(host.textContent).toContain('Không tìm thấy báo cáo nào phù hợp điều kiện lọc.');
    expect(queryButtonByText('Tải PDF').disabled).toBe(true);
    expect(toast.error).toHaveBeenCalledWith('Bạn không có quyền xem danh sách báo cáo.');
  });

  it('offers retry and shows a safe toast on a server error', () => {
    api.listReports.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Internal Server Error' })),
    );
    setup();

    expect(queryButtonByText('Thử lại')).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith('Không thể tải danh sách báo cáo. Vui lòng thử lại.');
  });

  it('shows 403 toast and re-enables download buttons when downloadReportFile is forbidden', () => {
    api.downloadReportFile.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
    );
    setup();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLTableRowElement>('tbody tr')?.click();
    fixture.detectChanges();

    const pdfBtn = queryButtonByText('Tải PDF');
    pdfBtn.click();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith('Bạn không có quyền tải báo cáo này.');
    expect(pdfBtn.disabled).toBe(false);
    expect(queryButtonByText('Tải Excel').disabled).toBe(false);
  });

  it('rejects inverted date ranges and sends a valid create request', () => {
    setup();

    queryButtonByText('Lập báo cáo mới').click();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const titleInput = host.querySelector<HTMLInputElement>('#new-title')!;
    const fromInput = host.querySelector<HTMLInputElement>('#new-date-from')!;
    const toInput = host.querySelector<HTMLInputElement>('#new-date-to')!;
    const form = host.querySelector<HTMLFormElement>('form')!;

    // 1. Blank / whitespace-only title rejected and validation alert displayed
    titleInput.value = '   ';
    titleInput.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(api.createReport).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Vui lòng nhập tiêu đề báo cáo.');
    expect(host.querySelector('small[role="alert"]')?.textContent).toContain('Tiêu đề bắt buộc');

    // 2. Native date input blocks impossible dates (31/02) by itself, so only ordering is validated here.
    titleInput.value = '  Báo cáo tuần 48  ';
    titleInput.dispatchEvent(new Event('input'));

    // 3. dateFrom > dateTo rejected
    fromInput.value = '2026-11-20';
    fromInput.dispatchEvent(new Event('input'));
    toInput.value = '2026-11-10';
    toInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(api.createReport).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Ngày bắt đầu phải trước ngày kết thúc.');

    // 4. Valid date range succeeds with trimmed title, ISO boundaries, closes modal, and refreshes list
    const listCallsBeforeCreate = api.listReports.mock.calls.length;
    fromInput.value = '2026-11-01';
    fromInput.dispatchEvent(new Event('input'));
    toInput.value = '2026-11-15';
    toInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.createReport).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Báo cáo tuần 48',
        type: 'defect',
        dateFrom: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
        dateTo: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
      }),
    );
    expect(api.listReports.mock.calls.length).toBe(listCallsBeforeCreate + 1);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Đã tạo báo cáo thành công.');
  });

  it('does not render the report type dropdowns or the Phân loại column', () => {
    setup();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Phân loại');
    queryButtonByText('Lập báo cáo mới').click();
    fixture.detectChanges();
    expect(host.querySelector('#new-type')).toBeNull();
    expect(host.querySelector('#new-date-from')?.getAttribute('type')).toBe('date');
    expect(host.querySelector('#new-date-to')?.getAttribute('type')).toBe('date');
  });

  it('shows the real BE validation errors when creating a report fails with 400', () => {
    api.createReport.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { errors: { Title: ['Tiêu đề quá ngắn'] }, detail: 'Dữ liệu không hợp lệ' },
          }),
      ),
    );
    setup();
    queryButtonByText('Lập báo cáo mới').click();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const titleInput = host.querySelector<HTMLInputElement>('#new-title')!;
    titleInput.value = 'Báo cáo';
    titleInput.dispatchEvent(new Event('input'));
    host.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith('Title: Tiêu đề quá ngắn | Dữ liệu không hợp lệ');
  });

  it('keeps Xóa disabled until a row is selected, then confirms and deletes it', () => {
    setup();
    const host = fixture.nativeElement as HTMLElement;
    const deleteBtn = queryButtonByText('Xóa');
    expect(deleteBtn.disabled).toBe(true);

    host.querySelector<HTMLTableRowElement>('tbody tr')?.click();
    fixture.detectChanges();
    expect(deleteBtn.disabled).toBe(false);

    deleteBtn.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(api.deleteReport).not.toHaveBeenCalled();

    host.querySelector<HTMLElement>('.report-modal-backdrop')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="alertdialog"]')).not.toBeNull();

    const listCallsBefore = api.listReports.mock.calls.length;
    queryButtonByText('Xóa báo cáo').click();
    fixture.detectChanges();

    expect(api.deleteReport).toHaveBeenCalledWith('rp-001');
    expect(toast.success).toHaveBeenCalledWith('Đã xóa báo cáo.');
    expect(api.listReports.mock.calls.length).toBe(listCallsBefore + 1);
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('shows the real BE error when deleting fails', () => {
    api.deleteReport.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Báo cáo đã được duyệt.' } })),
    );
    setup();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLTableRowElement>('tbody tr')?.click();
    fixture.detectChanges();
    queryButtonByText('Xóa').click();
    fixture.detectChanges();
    queryButtonByText('Xóa báo cáo').click();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith('Báo cáo đã được duyệt.');
  });
});
