import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { normalizeRegion } from '../../towers/data-access/regions-api';
import { GisApi, GisDataSnapshot } from './gis-api';

/** FE-REQ-207 FR-020: parse contract BE-REQ-207 (@37d18c2). Dữ liệu synthetic, tọa độ giả. */
describe('GisApi FE-REQ-207 FR-020 anchor theo tài sản', () => {
  let api: GisApi;
  let http: HttpTestingController;
  const url = `${environment.apiBaseUrl}/gis/infrastructure`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(GisApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('FR-039 tải danh mục lỗi theo envelope chuẩn', () => {
    const read = api as unknown as { getDefectCategories: () => ReturnType<GisApi['getRegions']> };
    expect(typeof read.getDefectCategories).toBe('function');
    const next = vi.fn();
    read.getDefectCategories().subscribe(next);
    http.expectOne(`${environment.apiBaseUrl}/defect-categories`).flush({
      success: true, data: [{ categoryName: 'Mẫu', isEmergencyClass: true }],
    });
    expect(next).toHaveBeenCalledWith([{ categoryName: 'Mẫu', isEmergencyClass: true }]);
  });

  it.each([401, 403, 404, 500])('FR-039 giữ trạng thái lỗi HTTP %i', (status) => {
    const read = api as unknown as { getDefectCategories: () => ReturnType<GisApi['getRegions']> };
    expect(typeof read.getDefectCategories).toBe('function');
    const error = vi.fn();
    read.getDefectCategories().subscribe({ error });
    http.expectOne(`${environment.apiBaseUrl}/defect-categories`).flush(null, { status, statusText: 'Test' });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status }));
  });

  function load(data: unknown): GisDataSnapshot | undefined {
    let result: GisDataSnapshot | undefined;
    api.getAllGisData().subscribe((value) => (result = value));
    http.expectOne(url).flush({ success: true, data });
    return result;
  }

  it('đọc targetAssetType, spanId, spanCode, transmissionLineId, anchor* của lỗi Tower và Span', () => {
    const result = load({
      towers: [
        {
          id: 't1',
          code: 'VT01',
          regionId: 'w1',
          latitude: 10.8,
          longitude: 106.7,
          sequenceOrder: 3,
        },
      ],
      lines: [
        {
          id: 'l1',
          regionId: 'w1',
          lineCode: 'LN-110-HCM-182',
          name: 'Tuyến 182',
          voltageKv: 110,
          isActive: true,
        },
      ],
      spans: [
        {
          id: 's1',
          transmissionLineId: 'l1',
          fromTowerId: 't1',
          toTowerId: 't2',
          spanCode: 'LN-110-HCM-182:VT01-VT02',
          sequenceOrder: 1,
          coordinates: [
            [106.7, 10.8],
            [106.71, 10.81],
          ],
          lengthMeters: 300.5,
          openAnomalyCount: 2,
          maxSeverity: 4.5,
        },
      ],
      anomalies: [
        {
          id: 'a1',
          anomalyId: 'a1',
          towerId: 't1',
          towerCode: 'VT01',
          category: 'Nứt sứ',
          severity: 3,
          latitude: 10.8,
          longitude: 106.7,
          status: 'Pending',
          confidenceScore: 0.9,
          detectedAt: '2026-12-01T00:00:00Z',
          targetAssetType: 'Tower',
          spanId: null,
          spanCode: null,
          transmissionLineId: 'l1',
          anchorLatitude: 10.8,
          anchorLongitude: 106.7,
        },
        {
          id: 'a2',
          anomalyId: 'a2',
          towerId: null,
          towerCode: null,
          category: 'Dây tưa',
          severity: 4.5,
          latitude: 10.805,
          longitude: 106.705,
          status: 'Resolved',
          confidenceScore: 0.8,
          detectedAt: '2026-11-20T00:00:00Z',
          targetAssetType: 'Span',
          spanId: 's1',
          spanCode: 'LN-110-HCM-182:VT01-VT02',
          transmissionLineId: 'l1',
          anchorLatitude: 10.805,
          anchorLongitude: 106.705,
        },
      ],
      alerts: [],
    });

    expect(result?.towers[0].sequenceOrder).toBe(3);
    expect(result?.lines[0].voltageKv).toBe(110);
    expect(result?.spans[0]).toMatchObject({
      fromTowerId: 't1',
      toTowerId: 't2',
      openAnomalyCount: 2,
      maxSeverity: 4.5,
      lengthMeters: 300.5,
    });
    const tower = result?.anomalies.find((a) => a.id === 'a1');
    const span = result?.anomalies.find((a) => a.id === 'a2');
    expect(tower).toMatchObject({
      targetAssetType: 'Tower',
      towerId: 't1',
      spanId: undefined,
      transmissionLineId: 'l1',
      anchorLatitude: 10.8,
      anchorLongitude: 106.7,
    });
    expect(span).toMatchObject({
      targetAssetType: 'Span',
      towerId: undefined,
      towerCode: '',
      spanId: 's1',
      spanCode: 'LN-110-HCM-182:VT01-VT02',
      anchorLatitude: 10.805,
      anchorLongitude: 106.705,
      status: 'Resolved',
    });
  });

  it('span không có lỗi mở → openAnomalyCount 0, maxSeverity null; thiếu voltageKv → null (không bịa)', () => {
    const result = load({
      towers: [],
      lines: [{ id: 'l1', regionId: 'w1', lineCode: 'LN-1', name: 'T1' }],
      spans: [
        {
          id: 's1',
          transmissionLineId: 'l1',
          spanCode: 'LN-1:VT01-VT02',
          coordinates: [
            [106.7, 10.8],
            [106.71, 10.81],
          ],
          openAnomalyCount: 0,
          maxSeverity: null,
        },
      ],
      anomalies: [],
      alerts: [],
    });
    expect(result?.lines[0].voltageKv).toBeNull();
    expect(result?.spans[0]).toMatchObject({
      openAnomalyCount: 0,
      maxSeverity: null,
      lengthMeters: null,
    });
  });

  it('dữ liệu trước BE-REQ-207 (thiếu targetAssetType) có towerId → coi là Tower', () => {
    const result = load({
      towers: [],
      anomalies: [
        {
          id: 'a1',
          anomalyId: 'a1',
          towerId: 't1',
          towerCode: 'VT01',
          category: 'X',
          severity: 3,
          latitude: 10.8,
          longitude: 106.7,
          status: 'Pending',
        },
      ],
    });
    expect(result?.anomalies[0].targetAssetType).toBe('Tower');
  });

  for (const status of [401, 403, 404, 500]) {
    it(`HTTP ${status} lan ra lỗi thật, không thành dữ liệu rỗng`, () => {
      let received: unknown;
      let value: GisDataSnapshot | undefined;
      api
        .getAllGisData()
        .subscribe({
          next: (data) => (value = data),
          error: (error: unknown) => (received = error),
        });
      http.expectOne(url).flush({ success: false }, { status, statusText: 'Error' });
      expect(value).toBeUndefined();
      expect((received as { status?: number }).status).toBe(status);
    });
  }
});

describe('RegionsApi FE-REQ-207 FR-020 parentId / type', () => {
  it('đọc parentId và type của RegionDto', () => {
    const ward = normalizeRegion({
      id: 'w1',
      code: 'HCM-BT',
      name: 'Phường Bình Thạnh',
      parentId: 'p1',
      type: 'Ward',
    });
    expect(ward).toMatchObject({ id: 'w1', code: 'HCM-BT', parentId: 'p1', type: 'Ward' });
  });

  it('thiếu parentId → null; thiếu type → chuỗi rỗng (không bịa)', () => {
    const city = normalizeRegion({ id: 'p1', code: 'HCM', name: 'Thành phố Hồ Chí Minh' });
    expect(city.parentId).toBeNull();
    expect(city.type).toBe('');
  });
});
