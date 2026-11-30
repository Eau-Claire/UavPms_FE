import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { UsersApi } from './users-api';

describe('UsersApi', () => {
  const url = `${environment.apiBaseUrl}/users`;
  let api: UsersApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(UsersApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('follows /users pagination to load every user', () => {
    let count = 0;
    api.getAll().subscribe((users) => (count = users.length));
    const first = http.expectOne((req) => req.url === url && req.params.get('page') === '1');
    expect(first.request.params.get('pageSize')).toBe('100');
    first.flush({ data: { items: [{ id: 'u1', email: 'a@evn.vn', roles: ['SystemAdmin'] }], pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 2 } } });
    http.expectOne((req) => req.url === url && req.params.get('page') === '2')
      .flush({ data: { items: [{ id: 'u2', email: 'b@evn.vn', roles: ['Inspector'] }], pagination: { page: 2, pageSize: 100, totalItems: 2, totalPages: 2 } } });
    expect(count).toBe(2);
  });

  it('reads geographic scopes', () => {
    let result: unknown;
    api.getGeographicScopes('u1').subscribe((value) => (result = value));
    http.expectOne(`${url}/u1/geographic-scopes`).flush({ success: true, data: {
      userId: 'u1', regions: [{ regionId: 'r1', code: 'HP', name: 'Hải Phòng', type: 'Province' }],
    } });
    expect(result).toEqual({ userId: 'u1', regions: [{ regionId: 'r1', code: 'HP', name: 'Hải Phòng', type: 'Province' }] });
  });

  it('replaces geographic scopes with PUT { regionIds }', () => {
    api.setGeographicScopes('u1', ['r1', 'r2']).subscribe();
    const request = http.expectOne(`${url}/u1/geographic-scopes`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ regionIds: ['r1', 'r2'] });
    request.flush({ data: { userId: 'u1', regions: [] } });
  });

  it('reads and revokes self-service and admin trusted devices', () => {
    const authUrl = `${environment.apiBaseUrl}/auth/trusted-devices`;
    let selfListLength = 0;
    api.getMyTrustedDevices().subscribe((devices) => (selfListLength = devices.length));
    http.expectOne(authUrl).flush({
      data: [
        {
          id: 'dev-1',
          deviceName: 'Chrome on Windows',
          userAgent: 'Mozilla/5.0',
          ipAddress: '10.0.0.5',
          lastUsedAt: '2026-11-29T04:00:00Z',
          createdAt: '2026-11-28T04:00:00Z',
          isCurrentDevice: true,
        },
      ],
    });
    expect(selfListLength).toBe(1);

    api.revokeMyTrustedDevice('dev-1').subscribe();
    const revokeMine = http.expectOne(`${authUrl}/dev-1`);
    expect(revokeMine.request.method).toBe('DELETE');
    revokeMine.flush(null);

    api.revokeAllOtherMyTrustedDevices().subscribe();
    const revokeAllOther = http.expectOne(authUrl);
    expect(revokeAllOther.request.method).toBe('DELETE');
    revokeAllOther.flush(null);

    let adminListLength = 0;
    api.getUserTrustedDevices('u1').subscribe((devices) => (adminListLength = devices.length));
    http.expectOne(`${url}/u1/trusted-devices`).flush({
      data: {
        items: [{ id: 'dev-2', deviceName: 'Edge on Linux', userAgent: 'Edg', ipAddress: '10.0.0.9', isCurrentDevice: false }],
      },
    });
    expect(adminListLength).toBe(1);

    api.revokeUserTrustedDevice('u1', 'dev-2').subscribe();
    const revokeUser = http.expectOne(`${url}/u1/trusted-devices/dev-2`);
    expect(revokeUser.request.method).toBe('DELETE');
    revokeUser.flush(null);

    api.revokeAllUserTrustedDevices('u1').subscribe();
    const revokeAllUser = http.expectOne(`${url}/u1/trusted-devices`);
    expect(revokeAllUser.request.method).toBe('DELETE');
    revokeAllUser.flush(null);
  });
});
