import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BellOutline, MenuOutline } from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LogoutReason } from '../../../models/auth.models';
import { NotificationsStore } from '../../../features/notifications/data-access/notifications-store';
import { Auth } from '../../auth/auth';
import { Shell } from './shell';

describe('Shell auth session redirection', () => {
  const setup = () => {
    const isAuthenticated = signal(true);
    const refreshing = signal(false);
    const lastLogoutReason = signal<LogoutReason | null>(null);
    const user = signal({ id: 'u1', email: 'nv.a@evn.vn', fullName: 'Nguyễn Văn A', role: 'Manager', mustChangePassword: false });
    const canSilentRefresh = vi.fn(() => false);
    const refresh = vi.fn(() => throwError(() => new Error('Expired')));
    const logout = vi.fn((reason: LogoutReason = 'manual') => {
      lastLogoutReason.set(reason);
      isAuthenticated.set(false);
    });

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
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzIcons([BellOutline, MenuOutline]),
        {
          provide: Auth,
          useValue: { user, isAuthenticated, refreshing, lastLogoutReason, canSilentRefresh, refresh, logout },
        },
        { provide: NotificationsStore, useValue: notifications },
      ],
    });

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Shell);
    fixture.detectChanges();

    return { fixture, navigateSpy, isAuthenticated, lastLogoutReason, canSilentRefresh, logout };
  };

  it('does not redirect to /login?error=session_expired after manual logout', () => {
    const { fixture, navigateSpy, logout } = setup();
    logout('manual');
    fixture.detectChanges();

    expect(navigateSpy).not.toHaveBeenCalledWith(['/login'], { queryParams: { error: 'session_expired' } });
  });

  it('redirects to /login?error=session_expired when refresh fails on expired session', () => {
    const { fixture, navigateSpy, isAuthenticated, lastLogoutReason, canSilentRefresh, logout } = setup();
    canSilentRefresh.mockReturnValue(true);
    lastLogoutReason.set(null);
    isAuthenticated.set(false);
    fixture.detectChanges();

    expect(logout).toHaveBeenCalledWith('expired');
    expect(navigateSpy).toHaveBeenCalledWith(['/login'], { queryParams: { error: 'session_expired' } });
  });
});
