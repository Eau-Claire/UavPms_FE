import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { CloseCircleOutline, EditOutline, EyeOutline, FileExcelOutline, FilterOutline, HistoryOutline, PlusOutline, RedoOutline, ReloadOutline, SearchOutline } from '@ant-design/icons-angular/icons';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { TowerPage, TowerSummary } from '../../../../models/assets.models';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { TowersApi } from '../../data-access/towers-api';
import { TowerList } from './tower-list';

const tower: TowerSummary = {
  id: 't1', regionId: 'r1', regionName: 'Hải Phòng', towerCode: 'T-01', towerType: 'Thép', address: 'Số 1', latitude: 20.8, longitude: 106.6,
  transmissionLineId: 'l1', transmissionLineCode: 'L110-HP', sequenceOrder: 1,
};
const line: TransmissionLineSummary = {
  id: 'l1', regionId: 'r1', regionName: 'Hải Phòng', lineCode: 'L110-HP', name: 'Tuyến 110kV Hải Phòng', voltageKv: 110,
  description: null, isActive: true, towerCount: 1, activeSpanCount: 0, createdAt: '2026-12-01T00:00:00Z', updatedAt: null,
};
const page = (items: readonly TowerSummary[]): TowerPage => ({ items, pagination: { page: 1, pageSize: 10, totalItems: items.length, totalPages: 1 } });

interface TowerListHarness {
  save(request: unknown): void;
  openEdit(tower: TowerSummary): void;
  goToPage(page: number): void;
  formError(): string;
  formOpen(): boolean;
}

describe('TowerList', () => {
  let fixture: ComponentFixture<TowerList>;
  let api: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; import: ReturnType<typeof vi.fn> };
  let linesApi: { listAll: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };
  const role = signal('Manager');

  const setup = () => {
    TestBed.configureTestingModule({
      imports: [TowerList],
      providers: [
        provideRouter([]),
        provideNzIcons([CloseCircleOutline, EditOutline, EyeOutline, FileExcelOutline, FilterOutline, HistoryOutline, PlusOutline, RedoOutline, ReloadOutline, SearchOutline]),
        { provide: TowersApi, useValue: api },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Hải Phòng' }]) } },
        { provide: LinesApi, useValue: linesApi },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: role() }) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(TowerList);
    fixture.detectChanges();
  };

  beforeEach(() => {
    role.set('Manager');
    toast = {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    };
    linesApi = { listAll: vi.fn().mockReturnValue(of([line])) };
    api = {
      list: vi.fn().mockReturnValue(of(page([tower]))),
      create: vi.fn().mockReturnValue(of(tower)),
      update: vi.fn().mockReturnValue(of(tower)),
      import: vi.fn().mockReturnValue(of({ importedCount: 3, skippedCount: 1 })),
    };
  });

  it('FR-001: includes inactive towers only after opting in and resets the page', () => {
    setup();
    expect(api.list.mock.lastCall?.[0]?.includeInactive ?? false).toBe(false);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('T-01');
    expect(host.textContent).toContain('Hải Phòng');
    const checkbox = host.querySelector<HTMLInputElement>('#tower-include-inactive');
    expect(checkbox).not.toBeNull();
    expect(checkbox?.checked).toBe(false);
    (fixture.componentInstance as unknown as TowerListHarness).goToPage(2);
    api.list.mockReturnValueOnce(of(page([tower, { ...tower, id: 't2', towerCode: 'T-02', isActive: false }])));
    checkbox?.click();
    fixture.detectChanges();
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, includeInactive: true }));
    expect(host.textContent).toContain('T-01');
    expect(host.textContent).toContain('T-02');
    expect(host.textContent).toContain('Ngừng hoạt động');
  });

  it('shows management actions only to SystemAdmin/Manager', () => {
    setup();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Thêm vị trí cột');

    TestBed.resetTestingModule();
    role.set('Inspector');
    setup();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).not.toContain('Thêm vị trí cột');
    expect(element.querySelector('[aria-label="Sửa cột T-01"]')).toBeNull();
  });

  it('creates a tower and reloads the list', () => {
    setup();
    const component = fixture.componentInstance as unknown as TowerListHarness;
    const request = { regionId: 'r1', towerCode: 'T-02', latitude: 21, longitude: 105 };
    component.save(request);
    expect(api.create).toHaveBeenCalledWith(request);
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('Đã thêm vị trí cột thành công.');
  });

  it('updates the tower being edited and surfaces backend validation errors', () => {
    api.update.mockReturnValue(throwError(() => ({ status: 400, error: { message: 'Mã cột đã tồn tại' } })));
    setup();
    const component = fixture.componentInstance as unknown as TowerListHarness;
    component.openEdit(tower);
    component.save({ regionId: 'r1', towerCode: 'T-01', latitude: 21, longitude: 105 });
    expect(api.update).toHaveBeenCalledWith('t1', expect.objectContaining({ towerCode: 'T-01' }));
    expect(component.formError()).toBe('Mã cột đã tồn tại');
    expect(component.formOpen()).toBe(true);
  });

  it('does not render legacy hard-delete tower dialog', () => {
    setup();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-tower-confirm-dialog')).toBeNull();
    expect(host.textContent).not.toContain('Xóa vị trí cột');
  });

  it('keeps the tower form open on a backdrop click and still closes with its button', () => {
    setup();
    const host = fixture.nativeElement as HTMLElement;
    const openButton = [...host.querySelectorAll('button')].find((button) => button.textContent?.includes('Thêm vị trí cột'))!;
    openButton.click();
    fixture.detectChanges();
    const dialog = host.querySelector('app-tower-form-dialog dialog')!;
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: -1, clientY: -1 }));
    fixture.detectChanges();
    expect(host.contains(dialog)).toBe(true);
    [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Hủy bỏ')!.click();
    fixture.detectChanges();
    expect(host.contains(dialog)).toBe(false);
  });

  it('shows the load error state', () => {
    api.list.mockReturnValue(throwError(() => ({ status: 500, error: { message: 'Lỗi máy chủ' } })));
    setup();
    expect(toast.error).toHaveBeenCalledWith('Lỗi máy chủ');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Thử lại');
  });

  it('provides template download and previews CSV rows before importing only valid rows', async () => {
    const createUrlOrig = URL.createObjectURL;
    const revokeUrlOrig = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: vi.fn(() => 'blob:template') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: vi.fn() });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    try {
      setup();
      const host = fixture.nativeElement as HTMLElement;
      const downloadBtn = [...host.querySelectorAll('button')].find((btn) =>
        btn.textContent?.includes('Tải file mẫu'),
      );
      expect(downloadBtn).toBeTruthy();
      downloadBtn!.click();
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);

      const csvContent = [
        'TransmissionLineCode,TowerCode,Latitude,Longitude,TowerType,Address,SequenceOrder',
        'L110-HP,T-02,20.85,106.68,Thép,Số 2,2',
        'KHONG-CO,T-03,20.85,106.68,Thép,Số 3,',
        'L110-HP,T-01,20.85,106.68,Thép,Số 4,',
      ].join('\n');
      const file = new File([csvContent], 'towers.csv', { type: 'text/csv' });
      const fileInput = host.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change'));

      // Chờ async parseTowerImportFile & loadExistingTowerCodes hoàn tất.
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      expect(api.import).not.toHaveBeenCalled();
      const modal = host.querySelector('.import-preview-modal');
      expect(modal).not.toBeNull();
      expect(modal?.textContent).toContain('T-02');
      expect(modal?.textContent).toContain('Không tìm thấy tuyến trong phạm vi của bạn');
      expect(modal?.textContent).toContain('Trùng mã cột đã có trên tuyến');

      // Clicking backdrop does not close the modal.
      const backdrop = host.querySelector('.import-preview-backdrop') as HTMLElement;
      backdrop.click();
      fixture.detectChanges();
      expect(host.querySelector('.import-preview-modal')).not.toBeNull();

      const clearInvalidBtn = [...modal!.querySelectorAll('button')].find((btn) =>
        btn.textContent?.includes('Xóa tất cả dòng lỗi'),
      );
      clearInvalidBtn!.click();
      fixture.detectChanges();

      const saveBtn = [...modal!.querySelectorAll('button')].find((btn) =>
        btn.textContent?.includes('Lưu 1 cột hợp lệ'),
      );
      expect(saveBtn?.disabled).toBe(false);
      saveBtn!.click();
      fixture.detectChanges();

      expect(api.import).toHaveBeenCalledTimes(1);
      const sentFile = api.import.mock.calls[0][0] as File;
      const sentText = await sentFile.text();
      expect(sentText.split('\r\n')[0]).toBe('TransmissionLineCode,TowerCode,Latitude,Longitude,TowerType,Address,SequenceOrder');
      expect(sentText).toContain('L110-HP,T-02,20.85,106.68,Thép,Số 2,2');
      expect(sentText).not.toContain('T-01');
      expect(sentText).not.toContain('T-03');
      expect(host.querySelector('.import-preview-modal')).toBeNull();
      expect(toast.success).toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createUrlOrig });
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeUrlOrig });
    }
  });

  it('FE-REQ-201: filters the list by transmission line', () => {
    setup();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#tower-line-filter')!;
    expect(select.textContent).toContain('L110-HP');
    select.value = 'l1';
    select.dispatchEvent(new Event('change'));
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ transmissionLineId: 'l1', page: 1 }));
  });

  it('FE-REQ-201: shows line code and sequence order columns', () => {
    setup();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Đường dây');
    expect(text).toContain('L110-HP');
  });

  it('FE-REQ-201: surfaces a lines load failure instead of an empty line list', () => {
    linesApi.listAll.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'boom' } })));
    setup();
    expect(toast.error).toHaveBeenCalledWith('Không thể tải danh sách đường dây.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Tải lại đường dây');
  });

  it('FE-REQ-201: maps DUPLICATE_TOWER_CODE (409) to a Vietnamese message', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { success: false, errorCode: 'DUPLICATE_TOWER_CODE', message: "TowerCode 'T-01' already exists in this transmission line." },
    })));
    setup();
    const component = fixture.componentInstance as unknown as TowerListHarness;
    component.save({ regionId: 'r1', transmissionLineId: 'l1', towerCode: 'T-01', latitude: 21, longitude: 105, sequenceOrder: 1, isActive: true });
    expect(component.formError()).toBe('Mã cột đã tồn tại trên tuyến này. Vui lòng dùng mã cột khác.');
  });
});
