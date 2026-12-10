import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { businessErrorMessage, describeHttpError } from '../../../shared/errors/business-error-messages';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ReportDetail, ReportFile, ReportListResult } from '../../../models/reports.models';
import { fileNameFromDisposition, ReportsApi } from './reports-api';

describe('ReportsApi', () => {
  let api: ReportsApi;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/reports`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ReportsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try { http.verify(); } finally { TestBed.resetTestingModule(); }
  });

  it('filters by regionId and maps region, creator and snapshot state', () => {
    let result: ReportListResult | undefined;
    api.listReports({ regionId: 'r1', status: 'approved', page: 1, pageSize: 10 }).subscribe((r) => (result = r));
    const req = http.expectOne((r) => r.url === base);
    expect(req.request.params.get('regionId')).toBe('r1');
    expect(req.request.params.get('status')).toBe('approved');
    req.flush({
      success: true,
      data: {
        items: [{ id: 'rp1', code: 'BC-1', title: 'T', type: 'defect', status: 'approved', createdAt: '2026-10-30T00:00:00Z', region: { id: 'r1', name: 'Hải Phòng' }, creator: { id: 'u1', fullName: 'A' }, defectCount: 4, hasSnapshot: true }],
        pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
      },
    });

    expect(result?.items[0]).toMatchObject({ region: { id: 'r1', name: 'Hải Phòng' }, creator: { fullName: 'A' }, defectCount: 4, hasSnapshot: true, statusName: 'Đã duyệt' });
    expect(result?.pagination.totalItems).toBe(1);
  });


  const revisionInput = { missionId: 'm1' } as Parameters<ReportsApi['createMissionReport']>[0];
  const v3 = { id: 'rp2', code: 'BC-2', title: 'Biên bản nhiệm vụ', type: 'missionaudit',
    status: 'approved', sourceId: 'm1', version: 2, pdfReady: false, hasSnapshot: true };

  it('FR-004 posts just the MissionAudit type and missionId, then maps the 201 revision', () => {
    let result: unknown;
    api.createMissionReport(revisionInput).subscribe((res) => (result = res));
    const req = http.expectOne({ method: 'POST', url: base });
    expect(req.request.body).toEqual({ type: 'MissionAudit', missionId: 'm1' });
    req.flush({ success: true, data: v3 }, { status: 201, statusText: 'Created' });
    expect(result).toMatchObject(v3);
  });

  it('FR-004 rejects creation without a report id', () => {
    let error: unknown;
    api.createMissionReport(revisionInput).subscribe({ error: (value: unknown) => (error = value) });
    http.expectOne({ method: 'POST', url: base }).flush({ data: {} });
    expect(error).toBeInstanceOf(Error);
  });

  it('FR-002 rejects a list row without an id', () => {
    let error: unknown;
    api.listReports().subscribe({ error: (value: unknown) => (error = value) });
    http.expectOne((request) => request.url === base).flush({ data: {
      items: [{ missionCode: 'MS-1' }], pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
    } });
    expect(error).toBeInstanceOf(Error);
  });

  it('FR-003 downloads directly with format=pdf and reads the file name', async () => {
    const result = firstValueFrom(api.downloadReportFile('rp1', 'pdf'));
    const req = http.expectOne((r) => r.url === `${base}/rp1/download`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('format')).toBe('pdf');
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    req.flush(blob, { headers: { 'Content-Disposition': 'attachment; filename="BC-1.pdf"' } });
    expect(await result).toEqual({ blob, fileName: 'BC-1.pdf' });
  });

  it('FR-002 loads detail by report id and preserves report fields and missing values', () => {
    let result: ReportDetail | undefined;
    api.getReport('rp2').subscribe((report) => (result = report));
    http.expectOne(`${base}/rp2`).flush({ data: { ...v3, pdfReady: undefined } });
    expect(result).toMatchObject({ ...v3, pdfReady: null, description: null });
  });

  it('FR-002 rejects an incomplete report detail', () => {
    let error: unknown;
    api.getReport('rp2').subscribe({ error: (value: unknown) => (error = value) });
    http.expectOne(`${base}/rp2`).flush({ data: { missionCode: 'MS-TEST' } });
    expect(error).toBeInstanceOf(Error);
  });

  it.each([401, 403, 404, 500])('FR-006 propagates HTTP %i on report detail', (status) => {
    let error: { status?: number } | undefined;
    api.getReport('rp2').subscribe({ error: (value) => (error = value) });
    http.expectOne(`${base}/rp2`).flush(null, { status, statusText: 'Error' });
    expect(error?.status).toBe(status);
  });

  it('FR-002 uses sourceId on the server and maps both V3 types', () => {
    let result: ReportListResult | undefined;
    const filters = { sourceId: 'm1', page: 2 };
    api.listReports(filters).subscribe((r) => (result = r));
    const req = http.expectOne((r) => r.url === base);
    req.flush({ data: { items: [v3, { ...v3, id: 'rp3', type: 'closedticket', pdfReady: true }],
      pagination: { page: 2, pageSize: 10, totalItems: 12, totalPages: 2 } } });
    expect(req.request.params.get('sourceId')).toBe('m1');
    expect(req.request.params.get('page')).toBe('2');
    expect(result?.items).toMatchObject([v3, { type: 'closedticket', pdfReady: true }]);
  });

  it('FR-003 sends POST generate with format=pdf and returns the response file', async () => {
    const candidate = api as ReportsApi & { generateReportFile(id: string): Observable<ReportFile> };
    expect(candidate.generateReportFile).toBeTypeOf('function');
    const result = firstValueFrom(candidate.generateReportFile('rp2'));
    const req = http.expectOne((r) => r.url === `${base}/rp2/generate`);
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('format')).toBe('pdf');
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    req.flush(blob, { headers: { 'Content-Disposition': 'attachment; filename="BC-2.pdf"' } });
    expect(await result).toEqual({ blob, fileName: 'BC-2.pdf' });
    http.expectNone((r) => r.url.endsWith('/download'));
  });

  it('FR-006 decodes JSON errors returned as Blob for PDF requests', async () => {
    const result = firstValueFrom(api.downloadReportFile('rp2', 'pdf'));
    const assertion = expect(result).rejects.toMatchObject({
      status: 409, error: { errorCode: 'REPORT_PDF_NOT_GENERATED' },
    });
    http.expectOne((r) => r.url.endsWith('/download')).flush(
      new Blob([JSON.stringify({ errorCode: 'REPORT_PDF_NOT_GENERATED' })], { type: 'application/json' }),
      { status: 409, statusText: 'Conflict' },
    );
    await assertion;
  });

  it.each([
    ['REPORT_READ_ONLY', 409], ['REPORT_PDF_NOT_GENERATED', 409], ['REPORT_FORMAT_UNSUPPORTED', 400],
  ])('FR-006 localizes %s without the generic conflict/default', (errorCode, status) => {
    const message = businessErrorMessage(errorCode);
    expect(message).not.toBeNull();
    expect(describeHttpError(new HttpErrorResponse({ status, error: { errorCode } }), 'fallback')).toBe(message);
  });

  it('parses RFC 5987 file names', () => {
    expect(fileNameFromDisposition("attachment; filename=a.pdf; filename*=UTF-8''B%C3%A1o%20c%C3%A1o.pdf")).toBe('Báo cáo.pdf');
    expect(fileNameFromDisposition(null)).toBeNull();
  });

  it('loads regions from the paged regions endpoint', () => {
    let names: string[] = [];
    api.getRegions().subscribe((regions) => (names = regions.map((r) => r.name)));
    http.expectOne((r) => r.url === `${environment.apiBaseUrl}/regions`).flush({ success: true, data: { items: [{ id: 'r1', regionName: 'Hải Phòng', geomWkt: null }], pagination: {} } });
    expect(names).toEqual(['Hải Phòng']);
  });

  it('FR-005: requests type=Ward and filters out City/Province from getRegions()', () => {
    let regions: readonly { id: string; name: string }[] = [];
    api.getRegions().subscribe((res) => (regions = res));

    const req = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/regions`);
    expect(req.request.params.get('type')).toBe('Ward');
    req.flush({
      success: true,
      data: {
        items: [
          { id: 'c1', name: 'TP. Hồ Chí Minh', type: 'City' },
          { id: 'p1', name: 'Tỉnh Long An', type: 'Province' },
          { id: 'w1', name: 'Phường Đa Kao', type: 'Ward' },
        ],
        pagination: {},
      },
    });
    expect(regions).toEqual([{ id: 'w1', name: 'Phường Đa Kao' }]);
  });
});
