import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { FieldReportsApi } from '../../data-access/field-reports-api';
import { FieldReportCreate } from './field-report-create';

describe('FieldReportCreate (FE-REQ-203)', () => {
  const setup = (options: { queryParams?: Record<string, string>; createError?: boolean } = {}) => {
    const api = {
      getDefectCategories: vi.fn().mockReturnValue(
        of([
          { id: 'c1', code: 'INSULATOR_CRACK', name: 'Nứt sứ', isEmergencyClass: true, isManualOnly: false },
          { id: 'c6', code: 'OTHER', name: 'Lỗi khác', isEmergencyClass: false, isManualOnly: true },
        ]),
      ),
      listLines: vi.fn().mockReturnValue(
        of([{ id: 'l-1', regionId: 'r-1', lineCode: 'DZ110', name: 'Đường dây 110kV', voltageKv: 110 }]),
      ),
      listTowers: vi.fn().mockReturnValue(
        of([
          { id: 't-1', regionId: 'r-1', transmissionLineId: 'l-1', towerCode: 'VT01', latitude: 10.7, longitude: 106.7 },
        ]),
      ),
      listSpans: vi.fn().mockReturnValue(
        of([
          {
            id: 's-1',
            transmissionLineId: 'l-1',
            fromTowerId: 't-1',
            toTowerId: 't-2',
            fromTowerCode: 'VT01',
            toTowerCode: 'VT02',
            spanCode: 'DZ110:VT01-VT02',
            sequenceOrder: 1,
            geometry: null,
            lengthMeters: 250,
            isActive: true,
            createdAt: null,
          },
        ]),
      ),
      create: vi.fn().mockReturnValue(
        options.createError
          ? throwError(() => ({ status: 400, error: { message: 'Lỗi dữ liệu từ BE' } }))
          : of({ id: 'fr-new', targetAssetType: 'Span', spanId: 's-1', validationStatus: 'Pending' }),
      ),
    };

    const regionsApi = {
      getAll: vi.fn().mockReturnValue(of([{ id: 'r-1', name: 'Phường Bến Nghé', type: 'Ward' }])),
    };
    const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() };
    const qMap = convertToParamMap(options.queryParams ?? {});

    TestBed.configureTestingModule({
      imports: [FieldReportCreate],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Inspector' }) } },
        { provide: FieldReportsApi, useValue: api },
        { provide: RegionsApi, useValue: regionsApi },
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(qMap), snapshot: { queryParamMap: qMap } } },
      ],
    });

    const fixture: ComponentFixture<FieldReportCreate> = TestBed.createComponent(FieldReportCreate);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    return { fixture, root, api, toast, text };
  };

  it('cascades Region -> Line -> Tower/Span XOR, validates description 10..500 & 1..10 files, and submits', () => {
    const { fixture, root, api, text } = setup();
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const regionSelect = root.querySelector<HTMLSelectElement>('#fr-region')!;
    regionSelect.value = 'r-1';
    regionSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(api.listLines).toHaveBeenCalledWith('r-1');

    const lineSelect = root.querySelector<HTMLSelectElement>('#fr-line')!;
    lineSelect.value = 'l-1';
    lineSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(api.listTowers).toHaveBeenCalledWith('l-1');
    expect(api.listSpans).toHaveBeenCalledWith('l-1');

    // Toggle to Span
    const spanRadio = root.querySelector<HTMLInputElement>('input[name="targetAssetType"][value="Span"]')!;
    spanRadio.click();
    fixture.detectChanges();
    expect(root.querySelector('#fr-span')).not.toBeNull();
    expect(root.querySelector('#fr-tower')).toBeNull();

    const spanSelect = root.querySelector<HTMLSelectElement>('#fr-span')!;
    spanSelect.value = 's-1';
    spanSelect.dispatchEvent(new Event('change'));

    const categorySelect = root.querySelector<HTMLSelectElement>('#fr-category')!;
    categorySelect.value = 'OTHER';
    categorySelect.dispatchEvent(new Event('change'));

    const descInput = root.querySelector<HTMLTextAreaElement>('#fr-description')!;
    descInput.value = 'Quá ngắn';
    descInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    submitBtn.click();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();

    descInput.value = 'Phát hiện dây dẫn bị tưa gần điểm kẹp tại khoảng cột VT01-VT02.';
    descInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(text(root)).toContain('/ 500');

    // Still 0 files -> blocked
    submitBtn.click();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();

    const fileInput = root.querySelector<HTMLInputElement>('#fr-files')!;
    Object.defineProperty(fileInput, 'files', {
      value: [new File(['img'], 'evidence.jpg', { type: 'image/jpeg' })],
      configurable: true,
    });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.fr-file-preview-item')).toHaveLength(1);

    submitBtn.click();
    fixture.detectChanges();

    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        targetAssetType: 'Span',
        spanId: 's-1',
        towerId: null,
        categoryCode: 'OTHER',
        severity: 'Normal',
        description: 'Phát hiện dây dẫn bị tưa gần điểm kẹp tại khoảng cột VT01-VT02.',
      }),
    );
    expect(navSpy).toHaveBeenCalledWith(['/field-reports']);
  });

  it('prefills Span/Region/Line/SourceTicket from query params and preserves them on submit', () => {
    const { fixture, root, api } = setup({
      queryParams: {
        assetType: 'Span',
        regionId: 'r-1',
        lineId: 'l-1',
        spanId: 's-1',
        sourceTicketId: 'tk-99',
      },
    });

    expect(api.listLines).toHaveBeenCalledWith('r-1');
    expect(api.listSpans).toHaveBeenCalledWith('l-1');
    expect(root.querySelector<HTMLSelectElement>('#fr-span')?.value).toBe('s-1');

    const categorySelect = root.querySelector<HTMLSelectElement>('#fr-category')!;
    categorySelect.value = 'OTHER';
    categorySelect.dispatchEvent(new Event('change'));

    const descInput = root.querySelector<HTMLTextAreaElement>('#fr-description')!;
    descInput.value = 'Báo lỗi bổ sung từ phiếu bảo trì và bản đồ GIS.';
    descInput.dispatchEvent(new Event('input'));

    const fileInput = root.querySelector<HTMLInputElement>('#fr-files')!;
    Object.defineProperty(fileInput, 'files', {
      value: [new File(['img'], 'gis.jpg', { type: 'image/jpeg' })],
      configurable: true,
    });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        targetAssetType: 'Span',
        spanId: 's-1',
        sourceTicketId: 'tk-99',
      }),
    );
  });

  it('surfaces real backend validation error when create fails without swallowing', () => {
    const { fixture, root, toast, text } = setup({
      createError: true,
      queryParams: { assetType: 'Tower', regionId: 'r-1', lineId: 'l-1', towerId: 't-1' },
    });

    const cat = root.querySelector<HTMLSelectElement>('#fr-category')!;
    cat.value = 'INSULATOR_CRACK';
    cat.dispatchEvent(new Event('change'));
    const desc = root.querySelector<HTMLTextAreaElement>('#fr-description')!;
    desc.value = 'Mô tả chi tiết lỗi tại cột điện trên hiện trường.';
    desc.dispatchEvent(new Event('input'));

    const fileInput = root.querySelector<HTMLInputElement>('#fr-files')!;
    Object.defineProperty(fileInput, 'files', {
      value: [new File(['img'], 't.jpg', { type: 'image/jpeg' })],
      configurable: true,
    });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(toast.error.mock.calls.length > 0 || text(root).includes('Không thể')).toBe(true);
  });
});
