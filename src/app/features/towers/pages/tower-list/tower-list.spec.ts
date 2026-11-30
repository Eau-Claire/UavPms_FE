import { signal } from '@angular/core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { CloseCircleOutline, EditOutline, EyeOutline, FileExcelOutline, FilterOutline, HistoryOutline, PlusOutline, RedoOutline, ReloadOutline, SearchOutline } from '@ant-design/icons-angular/icons';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { TowerPage, TowerSummary } from '../../../../models/assets.models';
import { RegionsApi } from '../../data-access/regions-api';
import { TowersApi } from '../../data-access/towers-api';
import { TowerList } from './tower-list';

const tower: TowerSummary = { id: 't1', regionId: 'r1', regionName: 'Hải Phòng', towerCode: 'T-01', poleType: 'Thép', address: 'Số 1', latitude: 20.8, longitude: 106.6 };
const page = (items: readonly TowerSummary[]): TowerPage => ({ items, pagination: { page: 1, pageSize: 10, totalItems: items.length, totalPages: 1 } });

interface TowerListHarness {
  save(request: unknown): void;
  openEdit(tower: TowerSummary): void;
  askDelete(tower: TowerSummary): void;
  confirmDelete(): void;
  goToPage(page: number): void;
  formError(): string;
  formOpen(): boolean;
}

describe('TowerList', () => {
  let fixture: ComponentFixture<TowerList>;
  let api: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn>; import: ReturnType<typeof vi.fn> };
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
    api = {
      list: vi.fn().mockReturnValue(of(page([tower]))),
      create: vi.fn().mockReturnValue(of(tower)),
      update: vi.fn().mockReturnValue(of(tower)),
      delete: vi.fn().mockReturnValue(of(undefined)),
      import: vi.fn().mockReturnValue(of({ importedCount: 3, skippedCount: 1 })),
    };
  });

  it('loads the first page on init and renders the rows', () => {
    setup();
    expect(api.list).toHaveBeenCalledWith({ page: 1, pageSize: 10, regionId: undefined, search: undefined });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('T-01');
    expect(text).toContain('Hải Phòng');
  });

  it('shows management actions only to SystemAdmin/Manager', () => {
    setup();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Thêm cột điện');

    TestBed.resetTestingModule();
    role.set('Inspector');
    setup();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).not.toContain('Thêm cột điện');
    expect(element.querySelector('[aria-label="Sửa cột T-01"]')).toBeNull();
  });

  it('creates a tower and reloads the list', () => {
    setup();
    const component = fixture.componentInstance as unknown as TowerListHarness;
    const request = { regionId: 'r1', towerCode: 'T-02', latitude: 21, longitude: 105 };
    component.save(request);
    expect(api.create).toHaveBeenCalledWith(request);
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('Đã thêm cột điện thành công.');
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

  it('deletes after confirmation', () => {
    setup();
    const component = fixture.componentInstance as unknown as TowerListHarness;
    component.askDelete(tower);
    component.confirmDelete();
    expect(api.delete).toHaveBeenCalledWith('t1');
    expect(toast.success).toHaveBeenCalledWith('Đã xóa cột điện thành công.');
  });

  it('keeps the tower form open on a backdrop click and still closes with its button', () => {
    setup();
    const host = fixture.nativeElement as HTMLElement;
    const openButton = [...host.querySelectorAll('button')].find((button) => button.textContent?.includes('Thêm cột điện'))!;
    openButton.click();
    fixture.detectChanges();
    const dialog = host.querySelector('app-tower-form-dialog dialog')!;
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: -1, clientY: -1 }));
    fixture.detectChanges();
    expect(host.contains(dialog)).toBe(true);
    dialog.querySelector<HTMLButtonElement>('button[aria-label="Đóng"]')!.click();
    fixture.detectChanges();
    expect(host.contains(dialog)).toBe(false);
  });

  it('shows the load error state', () => {
    api.list.mockReturnValue(throwError(() => ({ status: 500, error: { message: 'Lỗi máy chủ' } })));
    setup();
    expect(toast.error).toHaveBeenCalledWith('Lỗi máy chủ');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Thử lại');
  });
});
