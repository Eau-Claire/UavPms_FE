import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BellOutline, MenuOutline } from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsStore } from '../../../features/notifications/data-access/notifications-store';
import { Auth } from '../../auth/auth';
import { Shell } from './shell';

@Component({ template: '<p>trang</p>', changeDetection: ChangeDetectionStrategy.OnPush })
class BlankRoute {}

async function renderShellAtTowers(): Promise<HTMLElement> {
  const notifications = {
    loading: signal(false),
    deletingId: signal(''),
    error: signal(''),
    filters: signal({ read: 'all', type: '', sort: 'newest' }),
    selected: signal(null),
    unreadCount: signal(0),
    types: signal<string[]>([]),
    filteredNotifications: signal([]),
    unreadNotifications: signal([]),
    realtime$: new Subject(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    load: vi.fn(),
    select: vi.fn(),
    clearSelection: vi.fn(),
    markRead: vi.fn(),
    delete: vi.fn(),
    setReadFilter: vi.fn(),
    setTypeFilter: vi.fn(),
    setSortFilter: vi.fn(),
  };

  TestBed.configureTestingModule({
    imports: [Shell],
    providers: [
      provideRouter([{ path: 'towers', component: BlankRoute }]),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideNzIcons([BellOutline, MenuOutline]),
      {
        provide: Auth,
        useValue: {
          user: signal({ id: 'u1', email: 'manager@example.test', fullName: 'Nguyễn Văn A', role: 'Manager', mustChangePassword: false }),
          isAuthenticated: signal(true),
          refreshing: signal(false),
          lastLogoutReason: signal(null),
          canSilentRefresh: vi.fn(() => false),
          refresh: vi.fn(),
          logout: vi.fn(),
        },
      },
      { provide: NotificationsStore, useValue: notifications },
    ],
  });

  const fixture = TestBed.createComponent(Shell);
  await TestBed.inject(Router).navigateByUrl('/towers');
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Shell footer brand hotfix', () => {
  it('hiển thị đúng tên thương hiệu khớp header và giữ nguyên dòng bản quyền', async () => {
    const root = await renderShellAtTowers();
    const strong = root.querySelector('footer.app-footer .app-footer-brand strong');
    const span = root.querySelector('footer.app-footer .app-footer-brand span');
    const small = root.querySelector('footer.app-footer .app-footer-meta small');

    expect(strong?.textContent?.trim()).toBe('Giám sát Lưới điện UAV');
    expect(span?.textContent?.trim()).toBe('Quản lý kỹ thuật vận hành');
    expect(small?.textContent).toContain('© 2026 UAV-PMS');
  });
});
