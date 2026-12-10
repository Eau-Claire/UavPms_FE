import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { MissionMediaReviewApi, ReviewMedia } from './mission-media-review-api';

describe('FE-REQ-205 media contract', () => {
  let http: HttpTestingController;
  let api: MissionMediaReviewApi;
  const base = environment.apiBaseUrl;
  const writes = base + '/missions/m1/media/a1';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(MissionMediaReviewApi);
  });
  afterEach(() => http.verify());

  it('FR-001 reads zero-defect video and captured frame without conflating states', () => {
    let result: readonly ReviewMedia[] = [];
    api.list('m1').subscribe((rows) => { result = rows; });
    http.expectOne({ method: 'GET', url: base + '/inspections/mission/m1' }).flush({ success: true, data: [
      { id: 'a1', mediaType: 'Video', aiProcessingStatus: 'Failed', reviewStatus: 'Pending', detectedAnomalies: [] },
      { id: 'f1', mediaType: 'Image', parentMediaId: 'a1', timestampSeconds: 4.25 },
    ] });
    expect(result).toMatchObject([
      { id: 'a1', kind: 'video', aiProcessingStatus: 'Failed', reviewStatus: 'Pending', detectedCount: 0 },
      { id: 'f1', parentMediaId: 'a1', timestampSeconds: 4.25, detectedCount: null },
    ]);
  });

  it.each([401, 403, 404, 500])('FR-001 propagates HTTP %i instead of reporting an empty result', (status) => {
    const failure = vi.fn();
    const success = vi.fn();
    api.list('m1').subscribe({ next: success, error: failure });
    http.expectOne(base + '/inspections/mission/m1').flush({}, { status, statusText: 'Failed' });
    expect(failure.mock.calls[0]?.[0].status).toBe(status);
    expect(success).not.toHaveBeenCalled();
  });

  it('FR-002 uses mark-clean and does not swallow write failures', () => {
    const failure = vi.fn();
    api.markClean('m1', 'a1').subscribe({ error: failure });
    http.expectOne({ method: 'POST', url: writes + '/mark-clean' }).flush({}, { status: 409, statusText: 'Conflict' });
    expect(failure.mock.calls[0]?.[0].status).toBe(409);
  });

  it('FR-003 uploads JPEG and real timestamp in the published multipart fields', () => {
    api.capture('m1', 'a1', new Blob(['jpeg'], { type: 'image/jpeg' }), 4.25).subscribe();
    const req = http.expectOne({ method: 'POST', url: writes + '/captured-frames' });
    const body = req.request.body as FormData;
    expect(body.get('timestampSeconds')).toBe('4.25');
    expect((body.get('file') as File).type).toBe('image/jpeg');
    expect(body.has('frameTimeSeconds')).toBe(false);
    req.flush({ success: true });
  });

  it('FR-004 posts the existing category code and only the selected asset type', () => {
    api.createManual('m1', 'a1', { targetAssetType: 'Span', spanId: 's1', categoryCode: 'INS', severity: 'Normal', description: 'Phát hiện vỡ sứ' }).subscribe();
    const req = http.expectOne({ method: 'POST', url: writes + '/manual-anomalies' });
    expect(req.request.body).toEqual({ targetAssetType: 'Span', spanId: 's1', categoryCode: 'INS', severity: 'Normal', description: 'Phát hiện vỡ sứ' });
    req.flush({ success: true });
  });
});
