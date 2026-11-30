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
      key: 'CheckInRadiusMeters',
      value: '50',
      category: 'Mission',
      dataType: 'Int',
    },
    {
      id: 's2',
      key: 'PreMissionMaxValidityDays',
      value: '7',
      category: 'Mission',
      dataType: 'Int',
    },
    {
      id: 's3',
      key: 'MaxImageSizeMb',
      value: '20',
      category: 'AI',
      dataType: 'Int',
    },
    {
      id: 's4',
      key: 'RemindBeforeFlightMinutes',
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

  it('filters out internal secret keys and blocks saving PreMission validity > 7 days', () => {
    fixture.detectChanges();
    const getReq = http.expectOne(primaryUrl);
    getReq.flush({ data: mockSettings });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('CheckInRadiusMeters');
    expect(text).toContain('PreMissionMaxValidityDays');
    expect(text).toContain('RemindBeforeFlightMinutes');
    expect(text).not.toContain('Smtp:Password');
    expect(text).not.toContain('top-secret-password');
    expect(text).not.toContain('Otp:BypassCode');

    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));
    const validityRow = rows.find((row) => row.textContent?.includes('PreMissionMaxValidityDays'));
    expect(validityRow).toBeDefined();

    validityRow?.querySelector<HTMLButtonElement>('button')?.click();
    fixture.detectChanges();

    const editInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.inline-edit-input');
    expect(editInput).not.toBeNull();
    if (editInput) {
      editInput.value = '8';
      editInput.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();

    const saveBtn = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find((btn) => btn.textContent?.trim() === 'Lưu');
    saveBtn?.click();
    fixture.detectChanges();

    http.expectNone(`${primaryUrl}/PreMissionMaxValidityDays`);
    expect(toast.toasts().some((item) => item.type === 'error' && item.message.includes('7 ngày'))).toBe(true);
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
      .find((row) => row.textContent?.includes('CheckInRadiusMeters'));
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

    const putReq = http.expectOne(`${primaryUrl}/CheckInRadiusMeters`);
    expect(putReq.request.method).toBe('PUT');
    putReq.flush({ message: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(toast.toasts().some((item) => item.type === 'error' && item.message.includes('CheckInRadiusMeters'))).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.inline-edit-input')).not.toBeNull();
  });
});
