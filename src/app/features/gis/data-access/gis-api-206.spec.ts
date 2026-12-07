import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { GisApi, GisDataSnapshot } from './gis-api';

/** FE-REQ-206 FR-005: màu cột theo tuyến cần `transmissionLineId` từ GisTowerDto; thiếu thì không bịa. */
describe('GisApi FE-REQ-206 transmissionLineId', () => {
  let api: GisApi;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(GisApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('giữ transmissionLineId của cột; cột không có tuyến để undefined', () => {
    let result: GisDataSnapshot | undefined;
    api.getAllGisData().subscribe((value) => (result = value));
    http.expectOne(`${environment.apiBaseUrl}/gis/infrastructure`).flush({
      success: true,
      data: {
        towers: [
          {
            id: 't1',
            code: 'VT01',
            regionId: 'r1',
            latitude: 10.78,
            longitude: 106.7,
            transmissionLineId: 'l1',
            sequenceOrder: 1,
            isActive: true,
          },
          {
            id: 't2',
            code: 'VT02',
            regionId: 'r1',
            latitude: 10.79,
            longitude: 106.71,
            transmissionLineId: null,
          },
        ],
        lines: [
          {
            id: 'l1',
            regionId: 'r1',
            lineCode: 'LN-110-HCM-171',
            name: 'Tuyến 171',
            voltageKv: 110,
            isActive: true,
          },
        ],
      },
    });
    expect(result?.towers[0].transmissionLineId).toBe('l1');
    expect(result?.towers[1].transmissionLineId).toBeUndefined();
    expect(result?.lines[0]).toEqual({
      id: 'l1',
      regionId: 'r1',
      lineCode: 'LN-110-HCM-171',
      name: 'Tuyến 171',
      voltageKv: 110,
    });
  });
});
