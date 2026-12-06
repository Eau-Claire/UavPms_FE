import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { LinesApi } from './lines-api';

describe('LinesApi (FE-REQ-201)', () => {
  const linesUrl = `${environment.apiBaseUrl}/lines`;
  const spansUrl = `${environment.apiBaseUrl}/spans`;
  let api: LinesApi;
  let http: HttpTestingController;

  const lineDto = {
    id: 'l1', regionId: 'r1', regionName: 'Khu vực A', lineCode: 'L110-A', name: 'Tuyến A', voltageKv: 110,
    description: null, isActive: true, towerCount: 2, activeSpanCount: 1, createdAt: '2026-12-01T00:00:00Z', updatedAt: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(LinesApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists lines with page/pageSize 1-based and filters', () => {
    let result: { items: readonly { lineCode: string }[]; pagination: { totalItems: number } } | undefined;
    api.list({ page: 1, pageSize: 10, regionId: 'r1', search: ' A ', isActive: false }).subscribe((v) => (result = v));
    const req = http.expectOne((r) => r.url === linesUrl);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('10');
    expect(req.request.params.get('regionId')).toBe('r1');
    expect(req.request.params.get('search')).toBe('A');
    expect(req.request.params.get('isActive')).toBe('false');
    expect(req.request.params.has('pageIndex')).toBe(false);
    req.flush({ success: true, data: { items: [lineDto], pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 } } });
    expect(result?.items[0].lineCode).toBe('L110-A');
    expect(result?.pagination.totalItems).toBe(1);
  });

  it('listAll walks every page with pageSize 100', () => {
    let result: readonly { id: string }[] | undefined;
    api.listAll().subscribe((v) => (result = v));
    const first = http.expectOne((r) => r.url === linesUrl && r.params.get('page') === '1');
    expect(first.request.params.get('pageSize')).toBe('100');
    first.flush({ data: { items: [lineDto], pagination: { page: 1, pageSize: 100, totalItems: 101, totalPages: 2 } } });
    http.expectOne((r) => r.url === linesUrl && r.params.get('page') === '2')
      .flush({ data: { items: [{ ...lineDto, id: 'l2' }], pagination: { page: 2, pageSize: 100, totalItems: 101, totalPages: 2 } } });
    expect(result?.map((l) => l.id)).toEqual(['l1', 'l2']);
  });

  it('keeps missing fields as null instead of inventing values', () => {
    let result: Record<string, unknown> | undefined;
    api.get('l1').subscribe((v) => (result = v.line as unknown as Record<string, unknown>));
    http.expectOne(`${linesUrl}/l1`).flush({ data: { id: 'l1', regionId: 'r1', lineCode: 'L110-A', name: 'Tuyến A' } });
    expect(result?.['voltageKv']).toBeNull();
    expect(result?.['isActive']).toBeNull();
    expect(result?.['towerCount']).toBeNull();
  });

  it('reads detail towers (towerType, sequenceOrder) and spans with LineString geometry', () => {
    let result: { towers: readonly { towerType?: string; sequenceOrder?: number | null }[]; spans: readonly { spanCode: string; geometry: { coordinates: readonly (readonly number[])[] } | null }[] } | undefined;
    api.get('l1', true).subscribe((v) => (result = v));
    const req = http.expectOne((r) => r.url === `${linesUrl}/l1`);
    expect(req.request.params.get('includeInactive')).toBe('true');
    req.flush({ data: {
      ...lineDto,
      towers: [{ id: 't1', regionId: 'r1', towerCode: 'C1', towerType: 'Néo', transmissionLineId: 'l1', sequenceOrder: 1, isActive: true, latitude: 10, longitude: 106 }],
      spans: [{ id: 's1', transmissionLineId: 'l1', fromTowerId: 't1', toTowerId: 't2', spanCode: 'L110-A:C1-C2', sequenceOrder: 1,
        geometry: { type: 'LineString', coordinates: [[106, 10], [106.01, 10.01], ['x', 1]] }, lengthMeters: 1500.5, isActive: true }],
    } });
    expect(result?.towers[0].towerType).toBe('Néo');
    expect(result?.towers[0].sequenceOrder).toBe(1);
    expect(result?.spans[0].spanCode).toBe('L110-A:C1-C2');
    expect(result?.spans[0].geometry?.coordinates).toEqual([[106, 10], [106.01, 10.01]]);
  });

  it('creates and updates with the contract body (voltageKv, isActive on update)', () => {
    api.create({ regionId: 'r1', lineCode: ' L1 ', name: ' Tuyến ', voltageKv: 110, description: '' }).subscribe();
    const create = http.expectOne(linesUrl);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ regionId: 'r1', lineCode: 'L1', name: 'Tuyến', voltageKv: 110, description: undefined });
    create.flush({ data: lineDto });

    api.update('l1', { regionId: 'r1', lineCode: 'L1', name: 'Tuyến', voltageKv: 110, isActive: false }).subscribe();
    const update = http.expectOne(`${linesUrl}/l1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(expect.objectContaining({ isActive: false, voltageKv: 110 }));
    update.flush({ data: lineDto });
  });

  it('reorders with PUT /lines/{id}/towers/reorder { orderedTowerIds }', () => {
    let result: { createdSpanCount: number | null } | undefined;
    api.reorder('l1', ['t2', 't1']).subscribe((v) => (result = v));
    const req = http.expectOne(`${linesUrl}/l1/towers/reorder`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ orderedTowerIds: ['t2', 't1'] });
    req.flush({ data: { lineId: 'l1', updatedTowerCount: 2, deactivatedSpanCount: 1, createdSpanCount: 1, unchangedSpanCount: 0 } });
    expect(result?.createdSpanCount).toBe(1);
  });

  it('lists spans by line with includeInactive', () => {
    api.listSpans({ page: 1, pageSize: 20, transmissionLineId: 'l1', includeInactive: true }).subscribe();
    const req = http.expectOne((r) => r.url === spansUrl);
    expect(req.request.params.get('transmissionLineId')).toBe('l1');
    expect(req.request.params.get('includeInactive')).toBe('true');
    req.flush({ data: { items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } } });
  });

  it.each([401, 403, 404, 409, 500])('propagates HTTP %i as an error (no empty list)', (status) => {
    let failed: { status: number } | undefined;
    let value: unknown;
    api.list({ page: 1, pageSize: 10 }).subscribe({ next: (v) => (value = v), error: (e: { status: number }) => (failed = e) });
    http.expectOne((r) => r.url === linesUrl).flush({ success: false, errorCode: 'X' }, { status, statusText: 'err' });
    expect(failed?.status).toBe(status);
    expect(value).toBeUndefined();
  });
});
