import '@angular/compiler';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/auth/auth';
import { ToastService } from '../../../core/toast/toast.service';
import { AppNotification } from '../../../models/notification.models';
import { NotificationsApi } from './notifications-api';
import { NotificationsRealtime } from './notifications-realtime';
import { NotificationsStore } from './notifications-store';

const notification = (id: string, referenceId: string): AppNotification => ({
  id,
  type: 'MissionSuspended',
  referenceType: 'Mission',
  referenceId,
  title: 'Nhiệm vụ tạm đình chỉ',
  body: 'con gió to',
  createdAt: '2026-12-20T10:00:00Z',
  isRead: false,
});

describe('NotificationsStore popup while the referenced mission is open', () => {
  afterEach(() => TestBed.resetTestingModule());

  const setup = (url: string) => {
    TestBed.configureTestingModule({
      providers: [
        NotificationsStore,
        ToastService,
        { provide: Router, useValue: { url, events: new Subject() } },
        {
          provide: NotificationsRealtime,
          useValue: { notifications$: new Subject(), status$: new Subject() },
        },
        {
          provide: NotificationsApi,
          useValue: {
            getHistory: vi.fn(() => of([])),
            markRead: vi.fn(() => of()),
            delete: vi.fn(() => of({})),
          },
        },
        { provide: Auth, useValue: { session: signal(null), user: signal(null) } },
      ],
    });
    return { store: TestBed.inject(NotificationsStore), toast: TestBed.inject(ToastService) };
  };

  it('keeps the notification in the bell but shows no popup on the mission detail page it refers to', () => {
    const { store, toast } = setup('/missions/mission-9?tab=overview');

    expect(store.receiveRealtime(notification('n-1', 'mission-9'))).toBe(true);

    expect(store.notifications().some((item) => item.id === 'n-1')).toBe(true);
    expect(toast.toasts()).toHaveLength(0);
  });

  it('still shows the popup for another mission', () => {
    const { store, toast } = setup('/missions/mission-9');

    store.receiveRealtime(notification('n-2', 'mission-other'));

    expect(toast.toasts()).toHaveLength(1);
  });
});
