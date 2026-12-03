import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Auth } from '../../../../core/auth/auth';
import { roleLabel } from '../../../../core/auth/roles';

/** Quiet Chrome header shared by the field-role dashboards ("Việc của tôi"), aligned with Admin/Manager dashboard. */
@Component({
  selector: 'app-field-home-header',
  template: `
    <header class="page-header field-page-header">
      <div>
        <nav class="page-breadcrumb" aria-label="Đường dẫn">
          <span>Tổng quan</span>
          <span class="separator">/</span>
          <strong>Việc của tôi</strong>
        </nav>
        <h1>Xin chào, {{ displayName() }}</h1>
        <p>
          <span class="role-label">{{ role() }}</span>
        </p>
      </div>
    </header>
  `,
  styles: `
    :host {
      display: block;
    }
    .field-page-header {
      margin-bottom: 14px;
    }
    .role-label {
      color: #1d4f91;
      font-weight: 600;
    }
    .role-sep {
      margin: 0 6px;
      color: #cbd5e1;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldHomeHeader {
  private readonly auth = inject(Auth);

  readonly subtitle = input('');
  readonly loading = input(false);
  readonly loadedAt = input<number | null>(null);
  readonly refresh = output<void>();

  protected readonly displayName = computed(() => {
    const user = this.auth.user();
    return user?.fullName?.trim() || user?.email || 'bạn';
  });
  protected readonly role = computed(() => roleLabel(this.auth.user()?.role));
}
