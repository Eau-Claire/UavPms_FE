import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { DroneManagementApi } from '../../drones/data-access/drone-management-api';
import { businessErrorMessage } from '../../../shared/errors/business-error-messages';
import { LinesApi } from './lines-api';
import { TowersApi } from './towers-api';

describe('FE-REQ-208 asset contracts', () => {
  const base = environment.apiBaseUrl;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('FR-001/005 sends includeInactive on opted-in line lists only, not in the shared picker', () => {
    const api = TestBed.inject(LinesApi);
    const query = { page: 1, pageSize: 10, regionId: 'ward1', includeInactive: true };
    api.list(query).subscribe();
    const requested = http.expectOne((request) => request.url === base + '/lines');
    expect(requested.request.params.get('regionId')).toBe('ward1');
    expect(requested.request.params.get('includeInactive')).toBe('true');
    requested.flush({ data: { items: [], pagination: { page: 1, pageSize: 10, totalPages: 1, totalItems: 0 } } });

    api.listAll('ward1').subscribe();
    const picker = http.expectOne((request) => request.url === base + '/lines');
    expect(picker.request.params.has('includeInactive')).toBe(false);
    picker.flush({ data: { items: [], pagination: { page: 1, pageSize: 100, totalPages: 1, totalItems: 0 } } });
  });

  it.each([true, false])('FR-002/003 loads tower details then sends a complete PUT with isActive=%s', (isActive) => {
    const api = TestBed.inject(TowersApi);
    const url = base + '/towers/t1';
    const body = {
      towerCode: 'T-01', regionId: 'ward1', transmissionLineId: 'line1', sequenceOrder: 2,
      latitude: 10, longitude: 106, towerType: 'Suspension', address: 'Điểm A', isActive,
    };
    const next = vi.fn();
    api.setStatus('t1', isActive).subscribe(next);
    http.expectOne({ method: 'GET', url }).flush({ data: { ...body, id: 't1', isActive: !isActive } });
    const request = http.expectOne({ method: 'PUT', url });
    expect(request.request.body).toEqual(body);
    request.flush({ data: { ...body, id: 't1' } });
    expect(next.mock.lastCall?.[0]?.isActive).toBe(isActive);
  });

  it.each([[false, 'Unavailable'], [true, 'Available']] as const)(
    'FR-003 sends UAV activation=%s as only operationalStatus=%s',
    (active, operationalStatus) => {
      const api = TestBed.inject(DroneManagementApi);
      const next = vi.fn();
      api.setDroneStatus('d1', active).subscribe(next);
      const request = http.expectOne({ method: 'PUT', url: base + '/drones/d1' });
      expect(request.request.body).toEqual({ operationalStatus });
      request.flush({ id: 'd1', operationalStatus });
      expect(next.mock.lastCall?.[0]?.operationalStatus).toBe(operationalStatus);
    },
  );

  it.each([401, 403, 404, 409, 500])('FR-004 preserves UAV PUT failure %i', (status) => {
    const next = vi.fn();
    const error = vi.fn();
    TestBed.inject(DroneManagementApi).setDroneStatus('d1', false).subscribe({ next, error });
    http.expectOne({ method: 'PUT', url: base + '/drones/d1' }).flush(
      { errorCode: 'RESOURCE_IN_ACTIVE_MISSION' },
      { status, statusText: 'Failed' },
    );
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status }));
  });

  it('FR-004 translates the active campaign conflict without exposing its error code', () => {
    expect(businessErrorMessage('TOWER_IN_ACTIVE_PROJECT')).toMatch(/đợt kiểm tra.*đang triển khai/i);
  });
});
