import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ALL_REGIONS, FacilityStore } from '../../../../core/facility/facility-store';
import { ToastService } from '../../../../core/toast/toast.service';
import { UsersApi } from '../../../users/data-access/users-api';
import { ChangePassword } from './change-password';

describe('FE-REQ-251 FR-001 ChangePassword trusted devices error state', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  const setup = (getMyTrustedDevices: ReturnType<typeof vi.fn>) => {
    const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ChangePassword],
      providers: [
        provideRouter([]),
        {
          provide: Auth,
          useValue: {
            user: signal({
              id: 'u1',
              email: 'u@example.test',
              fullName: 'Người dùng thử',
              role: 'Manager',
              mustChangePassword: false,
            }),
          },
        },
        {
          provide: FacilityStore,
          useValue: {
            facilities: signal([ALL_REGIONS]),
            selected: signal(ALL_REGIONS),
          },
        },
        { provide: ToastService, useValue: toast },
        {
          provide: UsersApi,
          useValue: {
            getGeographicScopes: vi.fn().mockReturnValue(of({ userId: 'u1', regions: [] })),
            getMyTrustedDevices,
            revokeMyTrustedDevice: vi.fn().mockReturnValue(of(undefined)),
            revokeAllOtherMyTrustedDevices: vi.fn().mockReturnValue(of(undefined)),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ChangePassword);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const devicesTab = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((btn) =>
      btn.textContent?.includes('Thiết bị đăng nhập'),
    );
    expect(devicesTab).toBeDefined();
    devicesTab!.click();
    fixture.detectChanges();
    return { fixture, host, toast, getMyTrustedDevices };
  };

  it('shows error state with Thử lại button and does not show empty message when GET returns 404', () => {
    const getDevices = vi.fn().mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' })),
    );
    const { host } = setup(getDevices);

    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.textContent).not.toContain('Chưa có dữ liệu thiết bị đăng nhập');
    const retryBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Thử lại',
    );
    expect(retryBtn).toBeDefined();
  });

  it('shows empty message only when GET succeeds with an empty list', () => {
    const getDevices = vi.fn().mockReturnValue(of([]));
    const { host } = setup(getDevices);

    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).toContain('Chưa có dữ liệu thiết bị đăng nhập');
  });
});
