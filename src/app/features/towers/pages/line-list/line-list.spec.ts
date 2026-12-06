import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { LineList } from './line-list';

const line: TransmissionLineSummary = {
  id: 'l1', regionId: 'r1', regionName: 'Khu vực A', lineCode: 'L110-A', name: 'Tuyến A', voltageKv: 110,
  description: null, isActive: true, towerCount: 3, activeSpanCount: 2, createdAt: null, updatedAt: null,
};
const page = (items: readonly TransmissionLineSummary[]) => ({ items, pagination: { page: 1, pageSize: 10, totalItems: items.length, totalPages: 1 } });

interface Harness {
  askDelete(line: TransmissionLineSummary): void;
  confirmDelete(): void;
  deleteError(): string;
  save(request: unknown): void;
  formError(): string;
  openCreate(): void;
}

describe('LineList (FE-REQ-201)', () => {
  let fixture: ComponentFixture<LineList>;
  let api: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const setup = () => {
    TestBed.configureTestingModule({
      imports: [LineList],
      providers: [
        provideRouter([]),
        { provide: LinesApi, useValue: api },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Khu vực A' }]) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(LineList);
    fixture.detectChanges();
  };

  beforeEach(() => {
    toast = { success: vi.fn(), error: vi.fn() };
    api = {
      list: vi.fn().mockReturnValue(of(page([line]))),
      create: vi.fn().mockReturnValue(of(line)),
      update: vi.fn().mockReturnValue(of(line)),
      delete: vi.fn().mockReturnValue(of(undefined)),
    };
  });

  it('loads page 1 and renders line code, tower count and status as text', () => {
    setup();
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10 }));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('L110-A');
    expect(text).toContain('110 kV');
    expect(text).toContain('Hoạt động');
  });

  it('shows the real load error, not an empty "no data" success', () => {
    api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { errorCode: 'FORBIDDEN' } })));
    setup();
    expect(toast.error).toHaveBeenCalledWith('Bạn không có quyền thực hiện thao tác này.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Chưa tải được danh sách tuyến dây.');
  });

  it('shows LINE_HAS_TOWERS (409) in the delete confirmation', () => {
    api.delete.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode: 'LINE_HAS_TOWERS', message: 'Cannot delete' } })));
    setup();
    const component = fixture.componentInstance as unknown as Harness;
    component.askDelete(line);
    component.confirmDelete();
    expect(component.deleteError()).toBe('Tuyến vẫn còn cột điện nên không thể xóa hoặc đổi khu vực. Hãy chuyển hoặc xóa các cột trước.');
  });

  it('maps DUPLICATE_LINE_CODE and INVALID_VOLTAGE_LEVEL on save', () => {
    setup();
    const component = fixture.componentInstance as unknown as Harness;
    component.openCreate();
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode: 'DUPLICATE_LINE_CODE' } })));
    component.save({ regionId: 'r1', lineCode: 'L1', name: 'A', voltageKv: 110, isActive: true });
    expect(component.formError()).toBe('Mã tuyến đã tồn tại. Vui lòng dùng mã tuyến khác.');

    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { errorCode: 'INVALID_VOLTAGE_LEVEL' } })));
    component.save({ regionId: 'r1', lineCode: 'L1', name: 'A', voltageKv: 220, isActive: true });
    expect(component.formError()).toBe('Hệ thống chỉ hỗ trợ tuyến điện 110kV.');
  });
});
