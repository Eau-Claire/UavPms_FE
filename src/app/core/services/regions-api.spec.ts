import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { RegionLookup } from '../../models/assets.models';
import { RegionsApi } from './regions-api';

describe('RegionsApi (FE-REQ-209-ward-only-regions)', () => {
  let api: RegionsApi;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiBaseUrl}/regions`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RegionsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('FR-004: getAll() requests type=Ward across pages, excludes City/Province, and surfaces 401/403/500', () => {
    let items: readonly RegionLookup[] = [];
    api.getAll(true).subscribe((res) => (items = res));

    const req = http.expectOne((r) => r.url === baseUrl && r.params.get('page') === '1');
    expect(req.request.params.get('pageSize')).toBe('100');
    expect(req.request.params.get('type')).toBe('Ward');
    expect(req.request.params.has('includeInactive')).toBe(false);
    req.flush({
      data: {
        items: [
          { id: 'c1', code: 'HCM', name: 'TP. Hồ Chí Minh', type: 'City', parentId: null, isActive: true },
          { id: 'p1', code: 'BD', name: 'Tỉnh Bình Dương', type: 'Province', parentId: null, isActive: true },
          { id: 'w1', code: 'HCM-TD', name: 'Phường Thủ Đức', type: 'Ward', parentId: 'c1', isActive: true },
        ],
        pagination: { page: 1, pageSize: 100, totalPages: 1 },
      },
    });

    expect(items.map((r) => r.id)).toEqual(['w1']);

    for (const status of [401, 403, 500]) {
      let caught: HttpErrorResponse | undefined;
      api.getAll(true).subscribe({ error: (err: HttpErrorResponse) => (caught = err) });
      const errReq = http.expectOne((r) => r.url === baseUrl && r.params.get('type') === 'Ward');
      errReq.flush({ success: false, message: 'Server error' }, { status, statusText: 'Error' });
      expect(caught?.status).toBe(status);
    }
  });

  it('FR-001/FR-002: listAll() forwards includeInactive & type=Ward or type=City properly', () => {
    let wards: readonly RegionLookup[] = [];
    api.listAll({ includeInactive: true, type: 'Ward', refresh: true }).subscribe((res) => (wards = res));

    const wardReq = http.expectOne((r) => r.url === baseUrl);
    expect(wardReq.request.params.get('includeInactive')).toBe('true');
    expect(wardReq.request.params.get('type')).toBe('Ward');
    wardReq.flush({
      data: {
        items: [
          { id: 'c1', code: 'HCM', name: 'TP. Hồ Chí Minh', type: 'City', isActive: true },
          { id: 'w1', code: 'HCM-P1', name: 'Phường 1', type: 'Ward', parentId: 'c1', isActive: false },
        ],
        pagination: { page: 1, pageSize: 100, totalPages: 1 },
      },
    });
    expect(wards.map((w) => w.id)).toEqual(['w1']);

    let cities: readonly RegionLookup[] = [];
    api.listAll({ type: 'City', refresh: true }).subscribe((res) => (cities = res));

    const cityReq = http.expectOne((r) => r.url === baseUrl);
    expect(cityReq.request.params.get('type')).toBe('City');
    expect(cityReq.request.params.has('includeInactive')).toBe(false);
    cityReq.flush({
      data: {
        items: [{ id: 'c1', code: 'HCM', name: 'TP. Hồ Chí Minh', type: 'City', parentId: null, isActive: true }],
        pagination: { page: 1, pageSize: 100, totalPages: 1 },
      },
    });
    expect(cities.map((c) => c.id)).toEqual(['c1']);
  });

  it('FR-002: create() and update() send type=Ward, parentId, description=null when empty, and no regionCode', () => {
    api.create({ code: 'HCM-P2', name: 'Phường 2', description: '   ', type: 'Ward', parentId: 'city-1' }).subscribe();
    const createReq = http.expectOne((r) => r.method === 'POST' && r.url === baseUrl);
    expect(createReq.request.body).toEqual({
      code: 'HCM-P2',
      name: 'Phường 2',
      type: 'Ward',
      parentId: 'city-1',
      description: null,
    });
    expect(createReq.request.body).not.toHaveProperty('regionCode');
    createReq.flush({ data: { id: 'w2', code: 'HCM-P2', name: 'Phường 2', type: 'Ward', parentId: 'city-1' } });

    api.update('w2', { code: 'HCM-P2', name: 'Phường 2 mới', description: ' Ghi chú ', type: 'Ward', parentId: 'city-1' }).subscribe();
    const updateReq = http.expectOne((r) => r.method === 'PUT' && r.url === `${baseUrl}/w2`);
    expect(updateReq.request.body).toEqual({
      code: 'HCM-P2',
      name: 'Phường 2 mới',
      type: 'Ward',
      parentId: 'city-1',
      description: 'Ghi chú',
    });
    expect(updateReq.request.body).not.toHaveProperty('regionCode');
    updateReq.flush({ data: { id: 'w2', code: 'HCM-P2', name: 'Phường 2 mới', type: 'Ward', parentId: 'city-1' } });
  });
});
