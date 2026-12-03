import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { Otp } from './otp';

function setup(state: Record<string, unknown>) {
  TestBed.configureTestingModule({
    imports: [Otp],
    providers: [
      provideRouter([]),
      { provide: Auth, useValue: { verifyOtp: vi.fn(), sendOtp: vi.fn() } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ email: 'a@b.c' }) } } },
    ],
  });
  vi.spyOn(history, 'state', 'get').mockReturnValue(state);
  const router = TestBed.inject(Router);
  vi.spyOn(router, 'currentNavigation').mockReturnValue(null);
  const fixture = TestBed.createComponent(Otp);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Otp countdown', () => {
  it('does not show a fake 15:00 when BE returns no expiry', () => {
    const root = setup({});
    expect(root.textContent).not.toContain('15:00');
    expect(root.textContent).toContain('Mã OTP có hiệu lực theo cấu hình hệ thống');
  });

  it('counts down from the BE value (300s -> 5:00)', () => {
    const root = setup({ otpExpiresInSeconds: 300 });
    expect(root.textContent).toContain('Mã hết hạn sau 5:00');
  });

  it('displays exact deviceTrustDays when BE provides it and falls back when omitted', () => {
    const withDays = setup({ deviceTrustDays: 30 });
    expect(withDays.textContent).toContain('Tin cậy thiết bị này (không hỏi lại OTP trong 30 ngày)');

    TestBed.resetTestingModule();
    const withoutDays = setup({});
    expect(withoutDays.textContent).toContain('Tin cậy thiết bị này (không hỏi lại OTP theo cấu hình hệ thống)');
  });
});
