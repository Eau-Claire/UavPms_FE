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

/** FE-REQ-207-gis-anchor bản chốt FR-004 — /gis toàn màn hình: shell không render footer trên route /gis. */

@Component({ template: '<p>trang</p>', changeDetection: ChangeDetectionStrategy.OnPush })
class Blank {}

async function renderAt(url: string): Promise<HTMLElement> {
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
      provideRouter([
        { path: 'gis', component: Blank },
        { path: 'towers', component: Blank },
      ]),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideNzIcons([BellOutline, MenuOutline]),
      {
        provide: Auth,
        useValue: {
          user: signal({ id: 'u1', email: 'manager@example.test', role: 'Manager' }),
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
  await TestBed.inject(Router).navigateByUrl(url);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('FE-REQ-207 FR-004 shell: /gis không có footer', () => {
  it('route /gis (kể cả có deep link) không render footer ứng dụng', async () => {
    const root = await renderAt('/gis?tower=t1');
    expect(root.querySelector('main.app-content-gis')).not.toBeNull();
    expect(root.querySelector('footer.app-footer')).toBeNull();
  });

  it('route khác vẫn giữ footer', async () => {
    const root = await renderAt('/towers');
    expect(root.querySelector('footer.app-footer')).not.toBeNull();
  });
});
