import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { SpansHistoryApi } from './spans-history-api';
import { toHistoryIsoEnd, toHistoryIsoStart } from './towers-api';

describe('SpansHistoryApi (FE-REQ-246 FR-002 / FR-004)', () => {
  let api: SpansHistoryApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(SpansHistoryApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('FR-002 sends GET /spans/{id}/history with UTC query params and normalizes SpanHistoryDto', () => {
    let actual: unknown;
    api
      .history('span-1', {
        page: 2,
        pageSize: 20,
        validationStatus: 'Confirmed',
        from: '2026-12-01',
        to: '2026-12-10',
      })
      .subscribe({
        next: (res) => {
          actual = res;
        },
        error: () => undefined,
      });

    const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/spans/span-1/history`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('20');
    expect(req.request.params.get('validationStatus')).toBe('Confirmed');
    expect(req.request.params.get('from')).toBe(toHistoryIsoStart('2026-12-01'));
    expect(req.request.params.get('to')).toBe(toHistoryIsoEnd('2026-12-10'));
    expect(req.request.params.get('from')?.endsWith('Z')).toBe(true);
    expect(req.request.params.get('to')?.endsWith('Z')).toBe(true);

    req.flush({
      success: true,
      data: {
        span: {
          id: 'span-1',
          transmissionLineId: 'line-1',
          transmissionLineCode: 'DZ110-A',
          regionId: 'reg-1',
          fromTowerId: 'tw-1',
          fromTowerCode: 'VT01',
          toTowerId: 'tw-2',
          toTowerCode: 'VT02',
          spanCode: 'DZ110-A:VT01-VT02',
          sequenceOrder: 1,
          geometry: { type: 'LineString', coordinates: [[106.7, 10.78], [106.71, 10.79]] },
          lengthMeters: 312.5,
          isActive: true,
          createdAt: '2026-12-01T00:00:00Z',
        },
        anomalies: [
          {
            id: 'anom-1',
            mediaId: 'med-1',
            missionId: 'ms-1',
            categoryCode: 'BROKEN_STRAND',
            categoryName: 'Đứt sợi dây dẫn',
            validationStatus: 'Confirmed',
            aiSource: 'Cloud',
            detectedAt: '2026-12-10T02:00:00Z',
            isEmergency: true,
          },
        ],
        maintenanceHistory: [
          {
            id: 'tk-1',
            ticketCode: 'BT-001',
            anomalyId: 'anom-1',
            status: 'InProgress',
            priority: 'Emergency',
            description: '[AI Review] Thay nối dây khoảng cột',
            managerId: 'mgr-1',
            createdAt: '2026-12-10T03:00:00Z',
            proofs: [],
          },
        ],
        stats: {
          totalAnomalies: 5,
          pendingAnomalies: 1,
          confirmedAnomalies: 2,
          openAnomalies: 3,
          totalTickets: 2,
          openTickets: 1,
          inProgressTickets: 1,
          activeTickets: 2,
          lastInspectedAt: '2026-12-10T02:00:00Z',
        },
        anomaliesPagination: { page: 2, pageSize: 20, totalItems: 25, totalPages: 2 },
        maintenancePagination: { page: 2, pageSize: 20, totalItems: 2, totalPages: 1 },
      },
    });

    expect(actual).toEqual({
      span: {
        id: 'span-1',
        transmissionLineId: 'line-1',
        transmissionLineCode: 'DZ110-A',
        regionId: 'reg-1',
        fromTowerId: 'tw-1',
        fromTowerCode: 'VT01',
        toTowerId: 'tw-2',
        toTowerCode: 'VT02',
        spanCode: 'DZ110-A:VT01-VT02',
        sequenceOrder: 1,
        geometry: { type: 'LineString', coordinates: [[106.7, 10.78], [106.71, 10.79]] },
        lengthMeters: 312.5,
        isActive: true,
        createdAt: '2026-12-01T00:00:00Z',
      },
      anomalies: [
        expect.objectContaining({
          id: 'anom-1',
          categoryCode: 'BROKEN_STRAND',
          categoryName: 'Đứt sợi dây dẫn',
          validationStatus: 'Confirmed',
          isEmergency: true,
        }),
      ],
      maintenanceHistory: [
        expect.objectContaining({
          id: 'tk-1',
          ticketCode: 'BT-001',
          status: 'InProgress',
          priority: 'Emergency',
        }),
      ],
      stats: {
        totalAnomalies: 5,
        pendingAnomalies: 1,
        confirmedAnomalies: 2,
        openAnomalies: 3,
        totalTickets: 2,
        openTickets: 1,
        inProgressTickets: 1,
        activeTickets: 2,
        lastInspectedAt: '2026-12-10T02:00:00Z',
      },
      anomaliesPagination: { page: 2, pageSize: 20, totalItems: 25, totalPages: 2 },
      maintenancePagination: { page: 2, pageSize: 20, totalItems: 2, totalPages: 1 },
    });
  });

  it('HC-03 keeps missing optional fields as null/undefined without fabricating values', () => {
    let actual: { span: Record<string, unknown>; stats: Record<string, unknown>; anomalies: Record<string, unknown>[] } | null = null;
    api.history('span-2', { page: 1, pageSize: 20 }).subscribe({
      next: (res) => {
        actual = res as unknown as {
          span: Record<string, unknown>;
          stats: Record<string, unknown>;
          anomalies: Record<string, unknown>[];
        };
      },
      error: () => undefined,
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/spans/span-2/history?page=1&pageSize=20`);
    req.flush({
      success: true,
      data: {
        span: {
          id: 'span-2',
          transmissionLineId: 'line-1',
          transmissionLineCode: null,
          regionId: null,
          fromTowerId: 'tw-1',
          fromTowerCode: null,
          toTowerId: 'tw-2',
          toTowerCode: null,
          spanCode: 'DZ110-A:VT01-VT02',
          sequenceOrder: null,
          geometry: null,
          lengthMeters: null,
          isActive: null,
          createdAt: null,
        },
        anomalies: [
          {
            id: 'anom-2',
            mediaId: 'med-2',
            missionId: 'ms-2',
            validationStatus: 'Pending',
            aiSource: 'Edge',
            detectedAt: '2026-12-10T01:00:00Z',
          },
        ],
        maintenanceHistory: [],
        stats: {
          totalAnomalies: 1,
          pendingAnomalies: 1,
          confirmedAnomalies: 0,
          openAnomalies: 1,
          totalTickets: 0,
          openTickets: 0,
          inProgressTickets: 0,
          activeTickets: 0,
          lastInspectedAt: null,
        },
        anomaliesPagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
        maintenancePagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
      },
    });

    expect(actual).not.toBeNull();
    expect(actual!.span['regionId']).toBeNull();
    expect(actual!.span['lengthMeters']).toBeNull();
    expect(actual!.span['isActive']).toBeNull();
    expect(actual!.stats['lastInspectedAt']).toBeUndefined();
    expect(actual!.anomalies[0]['categoryName']).toBeUndefined();
    expect(actual!.anomalies[0]['validatedByName']).toBeUndefined();
  });

  it.each([400, 401, 403, 404, 500])(
    'FR-004 / HC-03 propagates HTTP %s error without swallowing',
    (status) => {
      const errors: HttpErrorResponse[] = [];
      api.history('span-err', { page: 1, pageSize: 20 }).subscribe({
        next: () => {
          throw new Error('Expected error response');
        },
        error: (err: HttpErrorResponse) => {
          errors.push(err);
        },
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/spans/span-err/history?page=1&pageSize=20`);
      req.flush({ message: `HTTP ${status}` }, { status, statusText: 'Error' });

      expect(errors).toHaveLength(1);
      expect(errors[0]).toBeInstanceOf(HttpErrorResponse);
      expect(errors[0].status).toBe(status);
    },
  );
});
