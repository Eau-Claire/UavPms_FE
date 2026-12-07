import '@angular/compiler';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { ALL_REGIONS, FacilityStore } from './facility-store';
import { RegionsApi } from '../../features/towers/data-access/regions-api';
import { UsersApi } from '../../features/users/data-access/users-api';
import { Auth } from '../auth/auth';
import { ToastService } from '../toast/toast.service';

describe('FacilityStore', () => {
  let store: FacilityStore;
  let getAllMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.removeItem('uavpms.selectedFacilityId');
    getAllMock = vi.fn(() => of([{ id: 'r1', name: 'Hải Phòng' }, { id: 'r2', name: 'Hà Nội' }]));
    TestBed.configureTestingModule({
      providers: [
        FacilityStore,
        {
          provide: RegionsApi,
          useValue: {
            getAll: getAllMock,
          },
        },
        {
          provide: Auth,
          useValue: {
            isAuthenticated: signal(true),
            user: signal({ id: 'u-admin', role: 'Admin' }),
          },
        },
      ],
    });
    store = TestBed.inject(FacilityStore);
    TestBed.flushEffects();
  });

  afterEach(() => {
    TestBed.inject(ToastService).clear();
  });

  it('lists the "all regions" entry followed by the regions from the API', () => {
    expect(store.facilities().map((item) => item.id)).toEqual([ALL_REGIONS.id, 'r1', 'r2']);
    expect(store.selectedFacility().id).toBe(ALL_REGIONS.id);
    expect(store.currentFacilityName()).toBe(ALL_REGIONS.name);
  });

  it('updates the selected facility when selectFacility is called', () => {
    const target = store.facilities()[1];
    store.selectFacility(target);
    expect(store.selectedFacilityId()).toBe('r1');
    expect(store.currentFacilityName()).toBe('HẢI PHÒNG');
  });

  it('filters facilities to only the assigned region when user has a single geographic scope', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        FacilityStore,
        {
          provide: RegionsApi,
          useValue: {
            getAll: () => of([
              { id: 'r1', name: 'Phường 1, Quận 3' },
              { id: 'r2', name: 'Phường 25, Quận Bình Thạnh' },
            ]),
          },
        },
        {
          provide: Auth,
          useValue: {
            isAuthenticated: signal(true),
            user: signal({ id: 'u-mgr-1', role: 'Manager' }),
          },
        },
        {
          provide: UsersApi,
          useValue: {
            getGeographicScopes: () => of({
              userId: 'u-mgr-1',
              regions: [{ regionId: 'r2', name: 'Phường 25, Quận Bình Thạnh' }],
            }),
          },
        },
      ],
    });
    const scopedStore = TestBed.inject(FacilityStore);
    TestBed.flushEffects();
    expect(scopedStore.facilities().length).toBe(1);
    expect(scopedStore.facilities()[0].id).toBe('r2');
    expect(scopedStore.selectedFacilityId()).toBe('r2');
    expect(scopedStore.currentFacilityName()).toBe('PHƯỜNG 25, QUẬN BÌNH THẠNH');
  });

  it('does not call regionsApi.getAll() when user is not authenticated', () => {
    TestBed.resetTestingModule();
    const unauthGetAll = vi.fn(() => of([]));
    TestBed.configureTestingModule({
      providers: [
        FacilityStore,
        { provide: RegionsApi, useValue: { getAll: unauthGetAll } },
        { provide: Auth, useValue: { isAuthenticated: signal(false), user: signal(null) } },
      ],
    });
    const unauthStore = TestBed.inject(FacilityStore);
    TestBed.flushEffects();

    expect(unauthGetAll).not.toHaveBeenCalled();
    expect(unauthStore.facilities()).toEqual([ALL_REGIONS]);
  });

  it('surfaces geographic-scope HTTP errors instead of falling back to localStorage', () => {
    localStorage.setItem('uavpms.scopes.u-mgr-err', JSON.stringify({ userId: 'u-mgr-err', regions: [{ regionId: 'r1', name: 'Cached' }] }));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        FacilityStore,
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Hải Phòng' }]) } },
        { provide: Auth, useValue: { isAuthenticated: signal(true), user: signal({ id: 'u-mgr-err', role: 'Manager' }) } },
        {
          provide: UsersApi,
          useValue: {
            getGeographicScopes: () => throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
          },
        },
      ],
    });
    const errStore = TestBed.inject(FacilityStore);
    TestBed.flushEffects();

    expect(errStore.error()).toContain('không có quyền');
    expect(TestBed.inject(ToastService).toasts().some((t) => t.type === 'error')).toBe(true);
    localStorage.removeItem('uavpms.scopes.u-mgr-err');
  });

  it('FR-005: excludes legacy City/Province scope entries from header dropdown when user has no active Ward scope', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        FacilityStore,
        {
          provide: RegionsApi,
          useValue: {
            getAll: () => of([{ id: 'w1', name: 'Phường Thủ Đức', type: 'Ward', parentId: 'c1' }]),
          },
        },
        {
          provide: Auth,
          useValue: {
            isAuthenticated: signal(true),
            user: signal({ id: 'u-mgr-legacy', role: 'Manager' }),
          },
        },
        {
          provide: UsersApi,
          useValue: {
            getGeographicScopes: () => of({
              userId: 'u-mgr-legacy',
              regions: [{ regionId: 'c1', code: 'HCM', name: 'TP. Hồ Chí Minh', type: 'City' }],
            }),
          },
        },
      ],
    });
    const legacyStore = TestBed.inject(FacilityStore);
    TestBed.flushEffects();

    expect(legacyStore.facilities().map((item) => item.id)).toEqual([ALL_REGIONS.id]);
    expect(legacyStore.facilities().some((item) => item.id === 'c1')).toBe(false);
  });
});
