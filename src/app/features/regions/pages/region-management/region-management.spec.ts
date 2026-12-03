import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { RegionManagement } from './region-management';

describe('RegionManagement', () => {
  let fixture: ComponentFixture<RegionManagement>;
  let api: {
    listAll: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    setStatus: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const sampleRegions: RegionLookup[] = [
    { id: 'r1', code: 'HCM-TD', name: 'Khu vực Thủ Đức', description: 'Tuyến 110kV', isActive: true },
    { id: 'r2', code: 'HCM-Q9', name: 'Khu vực Quận 9', description: 'Tuyến 220kV', isActive: false },
  ];

  beforeEach(() => {
    toast = { success: vi.fn(), error: vi.fn() };
    api = {
      listAll: vi.fn(() => of(sampleRegions)),
      create: vi.fn((req) => of({ id: 'r3', ...req, isActive: true })),
      update: vi.fn((id, req) => of({ id, ...req, isActive: true })),
      setStatus: vi.fn((id, isActive) => of({ id, code: 'HCM-TD', name: 'Khu vực Thủ Đức', isActive })),
    };

    TestBed.configureTestingModule({
      imports: [RegionManagement],
      providers: [
        provideRouter([]),
        { provide: RegionsApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(RegionManagement);
    fixture.detectChanges();
  });

  it('loads active and inactive regions on init and filters by status', () => {
    expect(api.listAll).toHaveBeenCalledWith({ includeInactive: true, refresh: true });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Khu vực Thủ Đức');
    expect(host.textContent).toContain('Khu vực Quận 9');
    expect(host.textContent).toContain('Hoạt động');
    expect(host.textContent).toContain('Ngừng hoạt động');

    const statusSelect = host.querySelector<HTMLSelectElement>('select[aria-label="Lọc theo trạng thái khu vực"]')!;
    statusSelect.value = 'inactive';
    statusSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const rows = host.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('HCM-Q9');
  });

  it('creates a new region and toggles Active/Inactive status from detail modal', () => {
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="add-region-btn"]')!.click();
    fixture.detectChanges();

    const codeInput = host.querySelector<HTMLInputElement>('#region-code')!;
    const nameInput = host.querySelector<HTMLInputElement>('#region-name')!;
    codeInput.value = 'HCM-BT';
    codeInput.dispatchEvent(new Event('input'));
    nameInput.value = 'Khu vực Bình Thạnh';
    nameInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('[data-testid="save-region-btn"]')!.click();
    fixture.detectChanges();

    expect(api.create).toHaveBeenCalledWith({ code: 'HCM-BT', name: 'Khu vực Bình Thạnh', description: undefined });
    expect(toast.success).toHaveBeenCalledWith('Đã tạo khu vực Khu vực Bình Thạnh thành công.');

    host.querySelector<HTMLButtonElement>('button[aria-label="Chi tiết khu vực Khu vực Thủ Đức"]')!.click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('[data-testid="toggle-region-status-btn"]')!.click();
    fixture.detectChanges();

    expect(api.setStatus).toHaveBeenCalledWith('r1', false);
    expect(toast.success).toHaveBeenCalledWith('Đã ngừng hoạt động khu vực Khu vực Thủ Đức.');
  });
});
