import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RegionsApi, RegionListOptions } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { RegionManagement } from './region-management';

describe('RegionManagement (FE-REQ-209-ward-only-regions)', () => {
  let fixture: ComponentFixture<RegionManagement>;
  let api: {
    listAll: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    setStatus: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const activeCity: RegionLookup = {
    id: 'city-1',
    code: 'HCM',
    name: 'TP. Hồ Chí Minh',
    type: 'City',
    parentId: null,
    isActive: true,
  };

  const sampleWards: RegionLookup[] = [
    activeCity,
    {
      id: 'r1',
      code: 'HCM-TD',
      name: 'Khu vực Thủ Đức',
      description: 'Tuyến 110kV',
      type: 'Ward',
      parentId: 'city-1',
      isActive: true,
    },
    {
      id: 'r2',
      code: 'HCM-Q9',
      name: 'Khu vực Quận 9',
      description: 'Tuyến 220kV',
      type: 'Ward',
      parentId: 'city-1',
      isActive: false,
    },
  ];

  const setupComponent = (citiesResponse = of<readonly RegionLookup[]>([activeCity])) => {
    toast = { success: vi.fn(), error: vi.fn() };
    api = {
      listAll: vi.fn((options?: RegionListOptions) =>
        options?.type === 'City' ? citiesResponse : of(sampleWards),
      ),
      create: vi.fn((req) => of({ id: 'r3', ...req, isActive: true })),
      update: vi.fn((id, req) => of({ id, ...req, isActive: true })),
      setStatus: vi.fn((id, isActive) => of({ id, code: 'HCM-TD', name: 'Khu vực Thủ Đức', isActive })),
    };

    TestBed.resetTestingModule();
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
  };

  beforeEach(() => {
    setupComponent();
  });

  it('FR-001: loads wards with type=Ward, hides City/Province rows, and filters by status', () => {
    expect(api.listAll).toHaveBeenCalledWith({ includeInactive: true, type: 'Ward', refresh: true });
    expect(api.listAll).toHaveBeenCalledWith({ type: 'City', refresh: true });

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Khu vực Thủ Đức');
    expect(host.textContent).toContain('Khu vực Quận 9');
    expect(host.textContent).not.toContain('TP. Hồ Chí Minh');

    const statusSelect = host.querySelector<HTMLSelectElement>('select[aria-label="Lọc theo trạng thái khu vực"]')!;
    statusSelect.value = 'inactive';
    statusSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const rows = host.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('HCM-Q9');
  });

  it('FR-002: renders only code/name/description fields and submits type=Ward + parentId from active City on create/edit', () => {
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="add-region-btn"]')!.click();
    fixture.detectChanges();

    const form = host.querySelector('form')!;
    expect(form.querySelectorAll('input, textarea, select').length).toBe(3);

    const codeInput = host.querySelector<HTMLInputElement>('#region-code')!;
    const nameInput = host.querySelector<HTMLInputElement>('#region-name')!;
    codeInput.value = 'HCM-BT';
    codeInput.dispatchEvent(new Event('input'));
    nameInput.value = 'Khu vực Bình Thạnh';
    nameInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('[data-testid="save-region-btn"]')!.click();
    fixture.detectChanges();

    expect(api.create).toHaveBeenCalledWith({
      code: 'HCM-BT',
      name: 'Khu vực Bình Thạnh',
      description: null,
      type: 'Ward',
      parentId: 'city-1',
    });
    expect(toast.success).toHaveBeenCalledWith('Đã tạo khu vực Khu vực Bình Thạnh thành công.');

    expect(host.querySelector('a[aria-label="Chi tiết khu vực Khu vực Thủ Đức"]')?.getAttribute('href'))
      .toBe('/admin/regions/r1');
  });

  it('FR-002: blocks form submit with clear Vietnamese error when 0, >1, or failed City lookup', () => {
    for (const scenario of [
      of<readonly RegionLookup[]>([]),
      of<readonly RegionLookup[]>([activeCity, { ...activeCity, id: 'city-2', code: 'HN', name: 'Hà Nội' }]),
      throwError(() => new HttpErrorResponse({ status: 500 })),
    ]) {
      setupComponent(scenario);
      const host = fixture.nativeElement as HTMLElement;
      host.querySelector<HTMLButtonElement>('[data-testid="add-region-btn"]')!.click();
      fixture.detectChanges();

      const codeInput = host.querySelector<HTMLInputElement>('#region-code')!;
      const nameInput = host.querySelector<HTMLInputElement>('#region-name')!;
      codeInput.value = 'HCM-ERR';
      codeInput.dispatchEvent(new Event('input'));
      nameInput.value = 'Phường Lỗi';
      nameInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      host.querySelector<HTMLButtonElement>('[data-testid="save-region-btn"]')!.click();
      fixture.detectChanges();

      expect(api.create).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalled();
    }
  });

});
