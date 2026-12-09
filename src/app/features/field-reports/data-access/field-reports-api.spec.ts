import '@angular/compiler';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import {
  DefectCategoryItem,
  FieldReportItem,
  FieldReportPage,
} from '../../../models/field-reports.models';
import { FieldReportsApi } from './field-reports-api';

describe('FieldReportsApi (FE-REQ-203)', () => {
  let api: FieldReportsApi;
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(FieldReportsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads defect categories including OTHER and isManualOnly flag', () => {
    let categories: readonly DefectCategoryItem[] = [];
    api.getDefectCategories().subscribe((res) => (categories = res));

    const req = http.expectOne(`${base}/defect-categories`);
    expect(req.request.method).toBe('GET');
    req.flush({
      success: true,
      data: [
        { id: 'c1', code: 'INSULATOR_CRACK', name: 'Nứt sứ cách điện', isEmergencyClass: true, isManualOnly: false },
        { id: 'c6', code: 'OTHER', name: 'Lỗi khác tại hiện trường', isEmergencyClass: false, isManualOnly: true },
      ],
    });

    expect(categories).toHaveLength(2);
    expect(categories[0]).toMatchObject({
      code: 'INSULATOR_CRACK',
      name: 'Nứt sứ cách điện',
      isEmergencyClass: true,
      isManualOnly: false,
    });
    expect(categories[1]).toMatchObject({
      code: 'OTHER',
      name: 'Lỗi khác tại hiện trường',
      isManualOnly: true,
    });
  });

  it('lists field reports using 1-based page/pageSize=10 and preserves missing fields as null', () => {
    let page: FieldReportPage | undefined;
    api
      .list({
        page: 2,
        pageSize: 10,
        status: 'Pending',
        severity: 'Emergency',
        targetAssetType: 'Span',
        regionId: 'r-1',
        search: 'VT01',
      })
      .subscribe((res) => (page = res));

    const req = http.expectOne((r) => r.url === `${base}/field-reports`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('10');
    expect(req.request.params.get('status')).toBe('Pending');
    expect(req.request.params.get('severity')).toBe('Emergency');
    expect(req.request.params.get('targetAssetType')).toBe('Span');
    expect(req.request.params.get('regionId')).toBe('r-1');
    expect(req.request.params.get('search')).toBe('VT01');

    req.flush({
      success: true,
      data: {
        items: [
          {
            id: 'fr-1',
            reportCode: 'FR-2026-001',
            targetAssetType: 'Span',
            spanId: 'sp-1',
            spanCode: 'DZ110-VT01-VT02',
            categoryCode: 'OTHER',
            categoryName: 'Lỗi khác tại hiện trường',
            severity: 'Emergency',
            description: 'Dây dẫn bị tưa gần mối nối giữa khoảng cột.',
            validationStatus: 'Pending',
            mediaUrls: [
              { id: 'm1', url: 'https://minio.local/fr-1.jpg', mediaType: 'image' },
            ],
            createdAt: '2026-12-09T07:00:00Z',
          },
        ],
        pagination: { page: 2, pageSize: 10, totalItems: 11, totalPages: 2 },
      },
    });

    expect(page?.pagination).toEqual({ page: 2, pageSize: 10, totalItems: 11, totalPages: 2 });
    expect(page?.items[0]).toMatchObject({
      id: 'fr-1',
      reportCode: 'FR-2026-001',
      targetAssetType: 'Span',
      towerId: null,
      towerCode: null,
      spanId: 'sp-1',
      spanCode: 'DZ110-VT01-VT02',
      severity: 'Emergency',
      validationStatus: 'Pending',
    });
    expect(page?.items[0].mediaUrls).toHaveLength(1);
  });

  it('submits multipart FormData for Tower report without GPS coordinates', () => {
    let created: FieldReportItem | undefined;
    const file = new File(['img-bytes'], 'crack.jpg', { type: 'image/jpeg' });
    api
      .create({
        targetAssetType: 'Tower',
        towerId: 'tw-1',
        categoryCode: 'INSULATOR_CRACK',
        severity: 'Normal',
        description: 'Nứt nhẹ bát sứ chuỗi néo pha A tại hiện trường.',
        sourceTicketId: 'tk-1',
        files: [file],
      })
      .subscribe((res) => (created = res));

    const req = http.expectOne(`${base}/field-reports`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);
    const body = req.request.body as FormData;
    expect(body.get('targetAssetType')).toBe('Tower');
    expect(body.get('towerId')).toBe('tw-1');
    expect(body.get('spanId')).toBeNull();
    expect(body.get('categoryCode')).toBe('INSULATOR_CRACK');
    expect(body.get('severity')).toBe('Normal');
    expect(body.get('description')).toBe('Nứt nhẹ bát sứ chuỗi néo pha A tại hiện trường.');
    expect(body.get('sourceTicketId')).toBe('tk-1');
    expect(body.get('latitude')).toBeNull();
    expect(body.get('longitude')).toBeNull();
    expect(body.getAll('files')).toHaveLength(1);

    req.flush({
      success: true,
      data: { id: 'fr-new', targetAssetType: 'Tower', towerId: 'tw-1', validationStatus: 'Pending' },
    });

    expect(created?.id).toBe('fr-new');
  });

  it('submits multipart FormData for Span report with spanId and without towerId', () => {
    const file1 = new File(['v'], 'span.mp4', { type: 'video/mp4' });
    const file2 = new File(['i'], 'span.png', { type: 'image/png' });
    api
      .create({
        targetAssetType: 'Span',
        spanId: 'sp-9',
        categoryCode: 'OTHER',
        severity: 'Emergency',
        description: 'Cây cao chạm hành lang tuyến giữa khoảng cột.',
        files: [file1, file2],
      })
      .subscribe();

    const req = http.expectOne(`${base}/field-reports`);
    const body = req.request.body as FormData;
    expect(body.get('targetAssetType')).toBe('Span');
    expect(body.get('spanId')).toBe('sp-9');
    expect(body.get('towerId')).toBeNull();
    expect(body.get('sourceTicketId')).toBeNull();
    expect(body.getAll('files')).toHaveLength(2);
    req.flush({ success: true, data: { id: 'fr-span', targetAssetType: 'Span', spanId: 'sp-9' } });
  });

  it('propagates HTTP 403/500 errors without swallowing into empty data', () => {
    let catError: unknown;
    api.getDefectCategories().subscribe({ error: (e) => (catError = e) });
    http
      .expectOne(`${base}/defect-categories`)
      .flush({ success: false, message: 'Server error' }, { status: 500, statusText: 'Server Error' });
    expect((catError as HttpErrorResponse).status).toBe(500);

    let listError: unknown;
    api.list({ page: 1, pageSize: 10 }).subscribe({ error: (e) => (listError = e) });
    http
      .expectOne((r) => r.url === `${base}/field-reports`)
      .flush({ success: false, message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    expect((listError as HttpErrorResponse).status).toBe(403);
  });
});
