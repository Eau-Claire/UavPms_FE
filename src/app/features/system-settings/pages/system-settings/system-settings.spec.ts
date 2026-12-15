import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { SystemSettingsPage } from './system-settings';

describe('SystemSettingsPage', () => {
  let fixture: ComponentFixture<SystemSettingsPage>;
  let http: HttpTestingController;
  let toast: ToastService;
  const primaryUrl = `${environment.apiBaseUrl}/system-settings`;

  const mockSettings = [
    {
      id: 's1',
      key: 'Mission:CheckInGeofenceRadiusMeters',
      value: '50',
      category: 'Mission',
      dataType: 'Double',
    },
    {
      id: 's2',
      key: 'Assessment:ValidityHours',
      value: '24',
      category: 'Mission',
      dataType: 'Int',
    },
    {
      id: 's3',
      key: 'Media:MaxUploadSizeMb',
      value: '20',
      category: 'AI',
      dataType: 'Int',
    },
    {
      id: 's4',
      key: 'Reminder:CheckInUpcomingMinutes',
      value: '30',
      category: 'Mission',
      dataType: 'Int',
    },
    {
      id: 'sec1',
      key: 'Smtp:Password',
      value: 'top-secret-password',
      category: 'Auth',
      dataType: 'String',
    },
    {
      id: 'sec2',
      key: 'Otp:BypassCode',
      value: '123456',
      category: 'Otp',
      dataType: 'String',
    },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SystemSettingsPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        ToastService,
        {
          provide: Auth,
          useValue: {
            user: signal({ id: 'admin-1', email: 'admin@evn.vn', role: 'SystemAdmin', roles: ['SystemAdmin'] }),
          },
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(SystemSettingsPage);
  });

  afterEach(() => {
    toast.clear();
    try {
      http.verify();
    } finally {
      vi.restoreAllMocks();
      TestBed.resetTestingModule();
    }
  });

  it('filters out internal secret keys and blocks saving Assessment:ValidityHours > 168 hours', () => {
    fixture.detectChanges();
    const getReq = http.expectOne(primaryUrl);
    getReq.flush({ data: mockSettings });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Mission:CheckInGeofenceRadiusMeters');
    expect(text).toContain('Assessment:ValidityHours');
    expect(text).toContain('Reminder:CheckInUpcomingMinutes');
    expect(text).not.toContain('Smtp:Password');
    expect(text).not.toContain('top-secret-password');
    expect(text).not.toContain('Otp:BypassCode');

    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));
    const validityRow = rows.find((row) => row.textContent?.includes('Assessment:ValidityHours'));
    expect(validityRow).toBeDefined();

    validityRow?.querySelector<HTMLButtonElement>('button')?.click();
    fixture.detectChanges();

    const editInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.inline-edit-input');
    expect(editInput).not.toBeNull();
    if (editInput) {
      editInput.value = '169';
      editInput.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();

    const saveBtn = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((btn) => btn.textContent?.trim() === 'Lưu');
    saveBtn?.click();
    fixture.detectChanges();

    http.expectNone(`${primaryUrl}/${encodeURIComponent('Assessment:ValidityHours')}`);
    expect(toast.toasts().some((item) => item.type === 'error' && item.message.includes('168 giờ'))).toBe(true);
  });

  it('surfaces real HTTP 403 on load() and HTTP 500 on saveEdit() without swallowing', () => {
    fixture.detectChanges();
    const failedLoad = http.expectOne(primaryUrl);
    failedLoad.flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(toast.toasts().some((item) => item.type === 'error' && item.message.includes('quyền'))).toBe(true);

    toast.clear();
    const retryBtn = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((btn) => btn.textContent?.trim() === 'Thử lại');
    retryBtn?.click();
    const successLoad = http.expectOne(primaryUrl);
    successLoad.flush({ data: mockSettings });
    fixture.detectChanges();

    const checkInRow = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'))
      .find((row) => row.textContent?.includes('Mission:CheckInGeofenceRadiusMeters'));
    checkInRow?.querySelector<HTMLButtonElement>('button')?.click();
    fixture.detectChanges();

    const editInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.inline-edit-input');
    if (editInput) {
      editInput.value = '65';
      editInput.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();

    const saveBtn = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((btn) => btn.textContent?.trim() === 'Lưu');
    saveBtn?.click();

    const putReq = http.expectOne(`${primaryUrl}/${encodeURIComponent('Mission:CheckInGeofenceRadiusMeters')}`);
    expect(putReq.request.method).toBe('PUT');
    putReq.flush({ message: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(toast.toasts().some((item) => item.type === 'error' && item.message.includes('Mission:CheckInGeofenceRadiusMeters'))).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.inline-edit-input')).not.toBeNull();
  });

  for (const { key, type, hint, low, minimum, maximum, high } of [
    { key: 'Assessment:ValidityHours', type: 'Int', hint: '1–168 giờ', low: '0', minimum: '1', maximum: '168', high: '169' },
    { key: 'Assessment:ReserveBatteryPercent', type: 'Double', hint: 'Lớn hơn 0% và nhỏ hơn 100%', low: '0', minimum: '0.1', maximum: '99.9', high: '100' },
  ]) {
    it('shows verified bounds and refuses invalid draft values for ' + key, () => {
      fixture.detectChanges();
      http.expectOne(primaryUrl).flush({ data: [{ key, dataType: type, value: '20' }] });
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      host.querySelector<HTMLButtonElement>('tbody button')!.click();
      fixture.detectChanges();
      const input = host.querySelector<HTMLInputElement>('.inline-edit-input')!;
      const setValue = (value: string) => {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
      };

      expect(host.querySelector('#setting-value-hint')?.textContent).toContain(hint);
      for (const value of [low, high]) {
        setValue(value);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(host.querySelector('#setting-value-error')?.textContent).toBeTruthy();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        http.expectNone(primaryUrl + '/' + encodeURIComponent(key));
      }
      for (const value of [minimum, maximum]) {
        setValue(value);
        expect(input.getAttribute('aria-invalid')).not.toBe('true');
        expect(host.querySelector('#setting-value-error')).toBeNull();
      }
    });
  }

  it('keeps the draft and saved MF01 values when the backend refuses the PUT', () => {
    fixture.detectChanges();
    const key = 'Assessment:ValidityHours';
    http.expectOne(primaryUrl).flush({ data: [{ key, dataType: 'Int', value: '24' }] });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('tbody button')!.click();
    fixture.detectChanges();
    const input = host.querySelector<HTMLInputElement>('.inline-edit-input')!;
    input.value = '48';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const put = http.expectOne(primaryUrl + '/' + encodeURIComponent(key));
    expect(put.request.body).toEqual({ value: '48' });
    const message = 'Giá trị đã bị máy chủ từ chối.';
    put.flush({ message }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(host.querySelector('#setting-value-error')?.textContent).toContain(message);
    expect(input.value).toBe('48');
    expect(toast.toasts().some(item => item.type === 'success')).toBe(false);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('tbody strong.cell-primary')?.textContent).toContain('24');
  });


  it('does not show a delayed error on a different setting row', () => {
    fixture.detectChanges();
    const validity = 'Assessment:ValidityHours';
    const reserve = 'Assessment:ReserveBatteryPercent';
    http.expectOne(primaryUrl).flush({ data: [
      { key: validity, dataType: 'Int', value: '24' },
      { key: reserve, dataType: 'Double', value: '20' },
    ] });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const rows = host.querySelectorAll('tbody tr');
    rows[0].querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    const input = host.querySelector<HTMLInputElement>('.inline-edit-input')!;
    input.value = '48';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const put = http.expectOne(primaryUrl + '/' + encodeURIComponent(validity));

    rows[1].querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    put.flush({ message: 'Giá trị không được máy chủ chấp nhận.' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(host.querySelector<HTMLInputElement>('.inline-edit-input')?.value).toBe('20');
    expect(host.querySelector('#setting-value-error')).toBeNull();
    expect(toast.toasts().some(item => item.type === 'error')).toBe(true);
  });
});
