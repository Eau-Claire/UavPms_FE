import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, interval } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { OtpTiming } from '../../../../models/auth.models';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { NgOptimizedImage } from '@angular/common';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';

@Component({
  selector: 'app-otp',
  imports: [ReactiveFormsModule, RouterLink, NgOptimizedImage, NzButtonModule, NzInputModule],
  templateUrl: './otp.html',
  styleUrl: './otp.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Otp {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly email = this.route.snapshot.queryParamMap.get('email') ?? '';
  protected readonly purpose = this.route.snapshot.queryParamMap.get('purpose') ?? 'Login';
  protected readonly busy = signal(false);
  protected readonly resendBusy = signal(false);
  protected readonly error = signal('');
  protected readonly trustThisDevice = signal(true);
  protected readonly digits = signal(['', '', '', '', '', '']);
  // Thời hạn thật do BE trả về khi đăng nhập, được truyền qua router state (không nằm trên URL).
  private readonly navigationState = (this.router.currentNavigation()?.extras.state ?? history.state ?? {}) as Partial<OtpTiming>;
  // BE không trả thời hạn thì để null: UI không hiển thị số giả.
  protected readonly remainingSeconds = signal<number | null>(this.navigationState.otpExpiresInSeconds ?? null);
  protected readonly resendRemainingSeconds = signal<number>(this.navigationState.resendCooldownSeconds ?? 0);
  protected readonly deviceTrustDays = signal<number | null>(this.navigationState.deviceTrustDays ?? null);
  protected readonly countdown = computed(() => {
    const remaining = this.remainingSeconds() ?? 0;
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  });
  protected readonly form = this.fb.nonNullable.group({ otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]] });
  constructor() {
    interval(1000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.remainingSeconds.update((value) => (value !== null && value > 0 ? value - 1 : value));
      this.resendRemainingSeconds.update((value) => Math.max(0, value - 1));
    });
  }
  protected updateDigit(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digit = input.value.replace(/\D/g, '').slice(-1);
    this.setDigit(index, digit);
    input.value = digit;
    if (digit) {
      this.focusInput(input, 1);
      this.submitWhenComplete();
    }
  }
  protected handleDigitKeydown(index: number, event: KeyboardEvent): void {
    const input = event.target as HTMLInputElement;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.submit();
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (this.digits()[index]) {
        this.setDigit(index, '');
        input.value = '';
      } else if (index > 0) {
        this.setDigit(index - 1, '');
        this.focusInput(input, -1);
      }
      return;
    }
    if (event.key === 'Delete') {
      event.preventDefault();
      this.setDigit(index, '');
      input.value = '';
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.focusInput(input, -1);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.focusInput(input, 1);
    }
  }
  protected handlePaste(index: number, event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text').replace(/\D/g, '').slice(0, 6 - index) ?? '';
    if (!pasted) return;
    event.preventDefault();
    const next = [...this.digits()];
    pasted.split('').forEach((digit, offset) => next[index + offset] = digit);
    this.setDigits(next);
    const input = event.target as HTMLInputElement;
    this.focusInput(input, Math.min(pasted.length, 5 - index));
    this.submitWhenComplete();
  }
  protected submit(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.auth
      .verifyOtp({ email: this.email, otp: this.form.controls.otp.value, purpose: this.purpose, trustDevice: this.trustThisDevice() })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          if (result.authenticated) {
            void this.router.navigate(['/dashboard']);
            return;
          }
          void this.router.navigate(
            this.purpose === 'ForgotPassword' ? ['/reset-password'] : ['/login'],
            { queryParams: result.verificationToken ? { token: result.verificationToken } : undefined },
          );
        },
        error: (err: unknown) => {
          const httpError = err as HttpErrorResponse;
          const serverMsg = typeof httpError?.error === 'string'
            ? httpError.error
            : (httpError?.error as Record<string, unknown> | null)?.['message'];
          if (serverMsg && typeof serverMsg === 'string') {
            this.error.set(serverMsg);
          } else {
            this.error.set('Mã xác nhận OTP không đúng hoặc đã hết hạn.');
          }
        },
      });
  }
  protected resendCode(): void {
    if (this.resendRemainingSeconds() > 0 || this.resendBusy()) return;
    if (!this.email) {
      this.error.set('Thiếu email. Vui lòng quay lại và yêu cầu mã mới.');
      return;
    }
    this.resendBusy.set(true);
    this.error.set('');
    this.auth.sendOtp({ email: this.email, purpose: this.purpose }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.resendBusy.set(false))).subscribe({
      next: (timing) => {
        // Chỉ cập nhật khi BE thật sự trả giá trị; không tự gán số mặc định.
        if (timing.otpExpiresInSeconds != null) this.remainingSeconds.set(timing.otpExpiresInSeconds);
        if (timing.resendCooldownSeconds != null) this.resendRemainingSeconds.set(timing.resendCooldownSeconds);
        if (timing.deviceTrustDays != null) this.deviceTrustDays.set(timing.deviceTrustDays);
        this.digits.set(['', '', '', '', '', '']);
        this.form.controls.otp.setValue('');
      },
      error: (err: unknown) => {
        const retrySeconds = this.extractRetrySeconds(err);
        if (retrySeconds) {
          this.resendRemainingSeconds.set(retrySeconds);
          return;
        }
        this.error.set(describeHttpError(err, 'Không thể gửi lại mã. Vui lòng thử lại sau.'));
      },
    });
  }
  private setDigit(index: number, digit: string): void {
    const next = this.digits().map((value, position) => position === index ? digit : value);
    this.setDigits(next);
  }
  private setDigits(next: string[]): void {
    this.digits.set(next);
    this.form.controls.otp.setValue(next.join(''));
  }
  private submitWhenComplete(): void {
    if (this.digits().every(Boolean)) queueMicrotask(() => this.submit());
  }
  private focusInput(input: HTMLInputElement, offset: number): void {
    const inputs = Array.from(input.parentElement?.querySelectorAll<HTMLInputElement>('.otp-input') ?? []);
    const index = inputs.indexOf(input);
    const next = inputs[index + offset];
    if (next) {
      next.focus();
      next.select();
    }
  }
  private extractRetrySeconds(error: unknown): number | null {
    const source = error as { error?: { message?: unknown } | string; message?: unknown };
    const message = typeof source.error === 'string'
      ? source.error
      : String(source.error?.message ?? source.message ?? '');
    const match = message.match(/wait\s+(\d+)\s+seconds/i);
    return match ? Number(match[1]) : null;
  }
}
