import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AiAnalysisApi, AiDetection, AnalysisSessionResult } from './ai-analysis-api';

describe('AiAnalysisApi', () => {
  let api: AiAnalysisApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AiAnalysisApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts standalone upload with multipart/form-data to /ai-analysis/upload', () => {
    const file = new File(['mock image content'], 'insulator-test.jpg', { type: 'image/jpeg' });

    api
      .uploadStandaloneAnalysis({
        files: [file],
        analysisType: 'DefectDetection',
        notes: 'Test defect detection note',
      })
      .subscribe();

    const req = http.expectOne(`${environment.apiBaseUrl}/ai-analysis/upload`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);

    const formData = req.request.body as FormData;
    expect(formData.get('analysisType')).toBe('DefectDetection');
    expect(formData.get('notes')).toBe('Test defect detection note');

    req.flush({
      success: true,
      message: 'Upload and analysis initiated successfully',
      data: {
        id: 'analysis-12345',
        status: 'Processing',
        analysisType: 'DefectDetection',
      },
    });
  });

  it('retrieves and normalizes analysis result by ID', () => {
    let result: AnalysisSessionResult | undefined;
    const testId = 'analysis-12345';

    api.getAnalysisResult(testId).subscribe((res) => (result = res));

    const req = http.expectOne(`${environment.apiBaseUrl}/ai-analysis/${testId}`);
    expect(req.request.method).toBe('GET');

    req.flush({
      success: true,
      data: {
        id: testId,
        status: 'Completed',
        analysisType: 'AssetConditionAssessment',
        notes: 'Evaluation complete',
        createdAt: '2026-08-27T20:00:00Z',
        detections: [
          {
            id: 'det-1',
            label: 'Crack',
            confidence: 0.95,
          },
        ],
      },
    });

    expect(result).toBeDefined();
    expect(result?.id).toBe(testId);
    expect(result?.status).toBe('Completed');
    expect(result?.analysisType).toBe('AssetConditionAssessment');
    expect(result?.notes).toBe('Evaluation complete');
    expect(result?.detections).toHaveLength(1);
  });

  it('calls GET /missions/{missionId}/detections, flattens nested anomalies, and parses boundingBox & metadata', () => {
    let detections: readonly AiDetection[] = [];

    api.getMissionDetections('m-1', ['media-1']).subscribe((res) => (detections = res));

    const req = http.expectOne(`${environment.apiBaseUrl}/missions/m-1/detections`);
    expect(req.request.method).toBe('GET');

    req.flush({
      success: true,
      data: [
        {
          id: 'det-flat',
          mediaId: 'media-1',
          title: 'Tổ chim trên xà cột',
          categoryCode: 'BIRD_NEST',
          confidence: 0.91,
          boundingBoxJson: '{"x":0.1,"y":0.2,"width":0.3,"height":0.4}',
        },
        {
          runId: 'run-nested',
          mediaId: 'media-1',
          executionLocation: 'Cloud',
          anomalies: [
            {
              id: 'det-nested',
              defectType: 'Sứ cách điện vỡ',
              code: 'BROKEN_INSULATOR',
              confidenceScore: 84,
              bbox: { left: 15, top: 25, w: 20, h: 30 },
            },
          ],
        },
      ],
    });

    expect(detections).toHaveLength(2);
    expect(detections[0]).toEqual(
      expect.objectContaining({
        id: 'det-flat',
        title: 'Tổ chim trên xà cột',
        categoryCode: 'BIRD_NEST',
        confidence: 91,
        boundingBox: { x: 10, y: 20, width: 30, height: 40 },
      }),
    );
    expect(detections[1]).toEqual(
      expect.objectContaining({
        id: 'det-nested',
        mediaId: 'media-1',
        title: 'Sứ cách điện vỡ',
        categoryCode: 'BROKEN_INSULATOR',
        confidence: 84,
        boundingBox: { x: 15, y: 25, width: 20, height: 30 },
      }),
    );
  });

  it('strictly filters detections by mediaId and never leaks old detections or empty run wrappers', () => {
    let filtered: readonly AiDetection[] = [];

    api.getMissionDetections('m-1', ['media-new']).subscribe((res) => (filtered = res));

    http.expectOne(`${environment.apiBaseUrl}/missions/m-1/detections`).flush({
      success: true,
      data: [
        { id: 'old-1', mediaId: 'media-old', title: 'Lỗi ngày 27/11', confidence: 0.77 },
        { id: 'no-media', title: 'Bản ghi thiếu mediaId', confidence: 0.65 },
        { runId: 'empty-run', mediaId: 'media-new', executionLocation: 'Cloud', status: 'Completed' },
      ],
    });

    expect(filtered).toEqual([]);
  });
});
