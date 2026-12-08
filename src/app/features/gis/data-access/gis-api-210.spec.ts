import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { RegionsApi } from '../../../core/services/regions-api';
import { RegionLookup } from '../../../models/assets.models';
import { GisApi, GisTabTicketItem, GisTowerTabHistory } from './gis-api';

describe('GisApi FE-REQ-210-ux-ui-wave-1a', () => {
  let gisApi: GisApi;
  let regionsApi: RegionsApi;
  let http: HttpTestingController;
  const baseUrl = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    gisApi = TestBed.inject(GisApi);
    regionsApi = TestBed.inject(RegionsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('FR-001: getRegions() calls /regions without type=Ward and preserves Commune, inactive, and Level-1 regions', () => {
    let actual: readonly RegionLookup[] = [];
    gisApi.getRegions().subscribe((regions) => (actual = regions));

    const req = http.expectOne((r) => r.url === `${baseUrl}/regions` && r.params.get('page') === '1');
    expect(req.request.params.get('pageSize')).toBe('100');
    expect(req.request.params.get('includeInactive')).toBe('true');
    expect(req.request.params.has('type')).toBe(false);

    req.flush({
      success: true,
      data: {
        items: [
          { id: 'c1', code: 'HCM', name: 'TP. Hồ Chí Minh', type: 'City', parentId: null, isActive: true },
          { id: 'w1', code: 'HCM-BN', name: 'Phường Bến Nghé', type: 'Ward', parentId: 'c1', isActive: true },
          { id: 'cm1', code: 'HCM-LH', name: 'Xã Long Hòa', type: 'Commune', parentId: 'c1', isActive: true },
          { id: 'w-off', code: 'HCM-OLD', name: 'Phường Cũ', type: 'Ward', parentId: 'c1', isActive: false },
        ],
        pagination: { page: 1, pageSize: 100, totalPages: 1 },
      },
    });

    expect(actual.map((item) => item.id)).toEqual(['c1', 'w1', 'cm1', 'w-off']);
  });

  it('FR-001 non-regression: RegionsApi.getAll() continues sending type=Ward and filtering Level-1', () => {
    let actual: readonly RegionLookup[] = [];
    regionsApi.getAll(true).subscribe((regions) => (actual = regions));

    const req = http.expectOne((r) => r.url === `${baseUrl}/regions` && r.params.get('type') === 'Ward');
    expect(req.request.params.has('includeInactive')).toBe(false);
    req.flush({
      success: true,
      data: {
        items: [
          { id: 'c1', code: 'HCM', name: 'TP. Hồ Chí Minh', type: 'City', isActive: true },
          { id: 'w1', code: 'HCM-BN', name: 'Phường Bến Nghé', type: 'Ward', parentId: 'c1', isActive: true },
        ],
        pagination: { page: 1, pageSize: 100, totalPages: 1 },
      },
    });

    expect(actual.map((item) => item.id)).toEqual(['w1']);
  });

  it('FR-005: getWardDroneCount() calls GET /drones?regionId= and handles array or envelope responses', () => {
    let countA = -1;
    gisApi.getWardDroneCount('w1').subscribe((count) => (countA = count));
    const reqA = http.expectOne((r) => r.url === `${baseUrl}/drones` && r.params.get('regionId') === 'w1');
    reqA.flush([{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }]);
    expect(countA).toBe(3);

    let countB = -1;
    gisApi.getWardDroneCount('w2').subscribe((count) => (countB = count));
    const reqB = http.expectOne((r) => r.url === `${baseUrl}/drones` && r.params.get('regionId') === 'w2');
    reqB.flush({ success: true, data: [{ id: 'd9' }] });
    expect(countB).toBe(1);
  });

  it.each([401, 403, 500])('FR-005: getWardDroneCount() propagates HTTP %i error', (status) => {
    let actualStatus = 0;
    gisApi.getWardDroneCount('w1').subscribe({ error: (err: { status?: number }) => (actualStatus = err.status ?? 0) });
    http.expectOne(`${baseUrl}/drones?regionId=w1`).flush({}, { status, statusText: 'Error' });
    expect(actualStatus).toBe(status);
  });

  it('FR-006: getTowerHistory() calls GET /towers/{id}/history and maps anomalies & maintenance tickets', () => {
    let history: GisTowerTabHistory | undefined;
    gisApi.getTowerHistory('t1').subscribe((res) => (history = res));

    const req = http.expectOne(
      (r) => r.url === `${baseUrl}/towers/t1/history` && r.params.get('page') === '1' && r.params.get('pageSize') === '20',
    );
    req.flush({
      success: true,
      data: {
        tower: { id: 't1', towerCode: 'VT01', regionId: 'w1', latitude: 10.8, longitude: 106.7 },
        anomalies: [
          {
            id: 'a1',
            categoryName: 'Nứt sứ',
            validationStatus: 'Confirmed',
            isEmergency: true,
            detectedAt: '2026-12-01T10:00:00Z',
          },
        ],
        maintenanceHistory: [
          {
            id: 'tk1',
            ticketCode: 'TKT-001',
            anomalyId: 'a1',
            status: 'InProgress',
            priority: 'Emergency',
            description: 'Thay bát sứ',
            createdAt: '2026-12-02T00:00:00Z',
            dueDate: '2026-12-05T00:00:00Z',
          },
        ],
        stats: {},
      },
    });

    expect(history?.anomalies).toEqual([
      {
        id: 'a1',
        categoryName: 'Nứt sứ',
        status: 'Confirmed',
        isEmergency: true,
        detectedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    expect(history?.tickets).toEqual([
      {
        id: 'tk1',
        ticketCode: 'TKT-001',
        anomalyId: 'a1',
        towerId: 't1',
        towerCode: 'VT01',
        status: 'InProgress',
        priority: 'Emergency',
        description: 'Thay bát sứ',
        createdAt: '2026-12-02T00:00:00Z',
        dueDate: '2026-12-05T00:00:00Z',
      },
    ]);
  });

  it.each([401, 403, 404, 500])('FR-006: getTowerHistory() propagates HTTP %i error', (status) => {
    let actualStatus = 0;
    gisApi.getTowerHistory('t1').subscribe({ error: (err: { status?: number }) => (actualStatus = err.status ?? 0) });
    http
      .expectOne((r) => r.url === `${baseUrl}/towers/t1/history`)
      .flush({}, { status, statusText: 'Error' });
    expect(actualStatus).toBe(status);
  });

  it('FR-006: getMaintenanceTickets() calls GET /maintenance/tickets and maps towerId/spanId/anomalyId', () => {
    let tickets: readonly GisTabTicketItem[] = [];
    gisApi.getMaintenanceTickets(50).subscribe((res) => (tickets = res));

    const req = http.expectOne(
      (r) =>
        r.url === `${baseUrl}/maintenance/tickets` &&
        r.params.get('page') === '1' &&
        r.params.get('pageSize') === '50',
    );
    req.flush({
      success: true,
      data: {
        items: [
          {
            id: 'tk2',
            ticketCode: 'TKT-002',
            anomalyId: 'a3',
            towerId: null,
            spanId: 's1',
            status: 'Open',
            priority: 'High',
            description: 'Sửa dây khoảng cột',
            createdAt: '2026-12-03T00:00:00Z',
            dueDate: '2026-12-10T00:00:00Z',
          },
        ],
      },
    });

    expect(tickets).toEqual([
      {
        id: 'tk2',
        ticketCode: 'TKT-002',
        anomalyId: 'a3',
        towerId: undefined,
        spanId: 's1',
        towerCode: undefined,
        status: 'Open',
        priority: 'High',
        description: 'Sửa dây khoảng cột',
        createdAt: '2026-12-03T00:00:00Z',
        dueDate: '2026-12-10T00:00:00Z',
      },
    ]);
  });

  it.each([401, 403, 500])('FR-006: getMaintenanceTickets() propagates HTTP %i error', (status) => {
    let actualStatus = 0;
    gisApi.getMaintenanceTickets().subscribe({ error: (err: { status?: number }) => (actualStatus = err.status ?? 0) });
    http
      .expectOne((r) => r.url === `${baseUrl}/maintenance/tickets`)
      .flush({}, { status, statusText: 'Error' });
    expect(actualStatus).toBe(status);
  });
});
