import { HttpEventType, HttpResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ToastService } from '../../../core/toast/toast.service';
import { AiDetection } from './ai-analysis-api';
import {
  AiAnalysisSessionStore,
  StandaloneMediaPreview,
  computePollingPhaseProgress,
  computeUploadPhaseProgress,
} from './ai-analysis-session-store';

describe('AiAnalysisSessionStore', () => {
  let store: AiAnalysisSessionStore;
  let http: HttpTestingController;
  let toast: ToastService;
  const uploadUrl = `${environment.apiBaseUrl}/ai-analysis/upload`;
  const resultBaseUrl = `${environment.apiBaseUrl}/ai-analysis`;

  const makePreview = (): StandaloneMediaPreview => ({
    id: 'media-1',
    file: new File(['mock content'], 'tower-defect.jpg', { type: 'image/jpeg' }),
    name: 'tower-defect.jpg',
    sizeFormatted: '1.2 MB',
    previewUrl: 'blob:mock-url',
    thumbnailUrl: 'blob:mock-url',
    resolution: '1920 x 1080',
    fps: '-',
    duration: '-',
    durationSeconds: 0,
    kind: 'image',
    status: 'Sẵn sàng kiểm tra',
    progress: 0,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AiAnalysisSessionStore],
    });
    store = TestBed.inject(AiAnalysisSessionStore);
    http = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
    store.resetSession();
  });

  afterEach(() => {
    store.resetSession();
    toast.clear();
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('initializes with default idle stage and image mode', () => {
    expect(store.workflowMode()).toBe('image');
    expect(store.workflowStage()).toBe('idle');
    expect(store.selectedFiles()).toHaveLength(0);
    expect(store.currentMedia()).toBeNull();
    expect(store.allDetections()).toHaveLength(0);
  });

  it('keeps state across tab switches and shows 100% of detections regardless of low confidence', () => {
    store.setFiles([makePreview()]);
    store.setWorkflowStage('inspected');

    const highConfDetection: AiDetection = {
      id: 'det-1',
      title: 'Bát cách điện vỡ',
      confidence: 82,
      categoryCode: 'BROKEN_INSULATOR',
      description: 'Phát hiện nứt vỡ bát cách điện',
      mediaType: 'image',
      timestampSeconds: null,
      timestampLabel: 'Ảnh đơn lẻ',
      frameIndex: 1,
      gps: '10.8, 106.7',
      tower: 'HCM-TB-T02',
      missionName: 'Phân tích độc lập',
      imageUrl: 'blob:mock-url',
      severityWeight: 4,
      isEmergency: true,
      status: 'Pending',
      detectedAt: '2026-11-22T16:10:00Z',
    };
    const lowConfDetection: AiDetection = {
      ...highConfDetection,
      id: 'det-2',
      title: 'Ăn mòn nhẹ',
      confidence: 35,
      categoryCode: 'CORROSION',
      isEmergency: false,
    };

    store.setDetections([highConfDetection, lowConfDetection]);

    expect(store.workflowStage()).toBe('inspected');
    expect(store.selectedFiles()).toHaveLength(1);
    expect(store.currentMedia()?.name).toBe('tower-defect.jpg');
    expect(store.allDetections()).toHaveLength(2);
    expect(store.filteredDetections()).toHaveLength(2);

    store.setSelectedCategoryFilter('CORROSION');
    expect(store.filteredDetections()).toHaveLength(1);
    expect(store.filteredDetections()[0].id).toBe('det-2');
  });

  it('bounds upload progress to 0..40 and polling progress to 40..95', () => {
    expect(computeUploadPhaseProgress(0, 0)).toBe(0);
    expect(computeUploadPhaseProgress(50, 100)).toBe(20);
    expect(computeUploadPhaseProgress(100, 100)).toBe(40);

    expect(computePollingPhaseProgress(1, 10)).toBe(46);
    expect(computePollingPhaseProgress(5, 10)).toBe(68);
    expect(computePollingPhaseProgress(10, 10)).toBe(95);
    expect(computePollingPhaseProgress(20, 10)).toBe(95);
  });

  it('caps progress at 40..95 until BE returns completed analysis and only then sets 100%', () => {
    vi.useFakeTimers();
    store.setFiles([makePreview()]);
    store.startAnalysis('Kiểm tra xà cột 01');

    const uploadReq = http.expectOne(uploadUrl);
    uploadReq.event({ type: HttpEventType.UploadProgress, loaded: 50, total: 100 });
    expect(store.progressPercent()).toBe(20);
    expect(store.workflowStage()).toBe('processing');

    uploadReq.event(
      new HttpResponse({
        status: 202,
        body: { success: true, data: { id: 'job-async-1', status: 'Processing' } },
      }),
    );

    expect(store.progressPercent()).toBe(40);
    expect(store.workflowStage()).toBe('processing');
    expect(store.processingStep()).toBe(2);

    vi.advanceTimersByTime(1500);
    const poll1 = http.expectOne(`${resultBaseUrl}/job-async-1`);
    poll1.flush({ success: true, data: { id: 'job-async-1', status: 'Processing', detections: [] } });
    expect(store.progressPercent()).toBe(43);
    expect(store.workflowStage()).toBe('processing');

    vi.advanceTimersByTime(1500);
    const poll2 = http.expectOne(`${resultBaseUrl}/job-async-1`);
    poll2.flush({
      success: true,
      data: {
        id: 'job-async-1',
        status: 'Completed',
        detections: [{ id: 'd-real', title: 'Sứ vỡ', confidence: 0.41 }],
      },
    });

    expect(store.progressPercent()).toBe(100);
    expect(store.processingStep()).toBe(4);
    expect(store.workflowStage()).toBe('inspected');
    expect(store.allDetections()).toHaveLength(1);
    expect(store.allDetections()[0].title).toBe('Sứ vỡ');
  });

  it('stops without setting 100% and shows an error toast when polling times out', () => {
    vi.useFakeTimers();
    const errorToastSpy = vi.spyOn(toast, 'error');
    store.setFiles([makePreview()]);
    store.startAnalysis();

    http
      .expectOne(uploadUrl)
      .flush({ success: true, data: { id: 'job-timeout', status: 'Processing' } });

    expect(store.progressPercent()).toBe(40);

    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(1500);
      const pollReq = http.expectOne(`${resultBaseUrl}/job-timeout`);
      pollReq.flush({ success: true, data: { id: 'job-timeout', status: 'Processing', detections: [] } });
    }

    expect(store.progressPercent()).toBe(0);
    expect(store.workflowStage()).toBe('ready');
    expect(store.uploadError()).toContain('Quá thời gian chờ phân tích AI');
    expect(errorToastSpy).toHaveBeenCalledWith('Quá thời gian chờ phân tích AI. Vui lòng thử lại sau.');
  });

  it('polls runs[0].runId instead of batch id and fetches detections from mission endpoint on Completed', () => {
    vi.useFakeTimers();
    store.setFiles([makePreview()]);
    store.startAnalysis();

    http.expectOne(uploadUrl).flush({
      success: true,
      data: {
        id: 'batch-1',
        batchId: 'batch-1',
        missionId: 'mission-1',
        status: 'Queued',
        runs: [{ runId: 'run-1', mediaId: 'media-1', status: 'Queued' }],
        detections: [],
      },
    });

    expect(store.progressPercent()).toBe(40);
    expect(store.workflowStage()).toBe('processing');

    vi.advanceTimersByTime(1500);
    http.expectNone(`${resultBaseUrl}/batch-1`);
    const pollReq = http.expectOne(`${resultBaseUrl}/run-1`);
    pollReq.flush({
      success: true,
      data: {
        id: 'run-1',
        missionId: 'mission-1',
        mediaId: 'media-1',
        status: 'Completed',
      },
    });

    const detectionsReq = http.expectOne(`${environment.apiBaseUrl}/missions/mission-1/detections`);
    detectionsReq.flush({
      success: true,
      data: [
        {
          id: 'd-own',
          mediaId: 'media-1',
          title: 'Tổ chim trên xà cột',
          categoryCode: 'BIRD_NEST',
          confidence: 0.88,
          boundingBox: { x: 12, y: 18, width: 24, height: 30 },
        },
        { id: 'd-other', mediaId: 'media-other', title: 'Rỉ sét cũ', confidence: 0.91 },
        { id: 'd-nomedia', title: 'Thiếu mediaId', confidence: 0.72 },
      ],
    });

    expect(store.progressPercent()).toBe(100);
    expect(store.workflowStage()).toBe('inspected');
    expect(store.allDetections()).toHaveLength(1);
    expect(store.allDetections()[0]).toEqual(
      expect.objectContaining({
        id: 'd-own',
        title: 'Tổ chim trên xà cột',
        categoryCode: 'BIRD_NEST',
        confidence: 88,
        boundingBox: { x: 12, y: 18, width: 24, height: 30 },
      }),
    );
  });

  it('fails immediately without retrying when GET /ai-analysis/{runId} returns 404', () => {
    vi.useFakeTimers();
    const errorToastSpy = vi.spyOn(toast, 'error');
    store.setFiles([makePreview()]);
    store.startAnalysis();

    http.expectOne(uploadUrl).flush({
      success: true,
      data: {
        id: 'batch-404',
        runs: [{ runId: 'run-missing', mediaId: 'media-1', status: 'Queued' }],
      },
    });

    vi.advanceTimersByTime(1500);
    http
      .expectOne(`${resultBaseUrl}/run-missing`)
      .flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });

    expect(store.progressPercent()).toBe(0);
    expect(store.workflowStage()).toBe('ready');
    expect(store.uploadError()).toContain('HTTP 404');
    expect(errorToastSpy).toHaveBeenCalledWith('Không tìm thấy phiên phân tích AI trên máy chủ (HTTP 404).');
  });

  it('does not swallow 403 FORBIDDEN from getMissionDetections as empty clean state', () => {
    vi.useFakeTimers();
    const errorToastSpy = vi.spyOn(toast, 'error');
    const forbiddenMsg =
      'CHỈ CHUYÊN VIÊN PHÂN TÍCH (ANALYST) ĐƯỢC PHÂN CÔNG TRONG NHIỆM VỤ MỚI CÓ QUYỀN XEM KẾT QUẢ KHUYẾT TẬT';
    store.setFiles([makePreview()]);
    store.startAnalysis();

    http.expectOne(uploadUrl).flush({
      success: true,
      data: {
        id: 'batch-403',
        missionId: 'mission-403',
        runs: [{ runId: 'run-403', mediaId: 'media-1', status: 'Queued' }],
      },
    });

    vi.advanceTimersByTime(1500);
    http.expectOne(`${resultBaseUrl}/run-403`).flush({
      success: true,
      data: { id: 'run-403', missionId: 'mission-403', mediaId: 'media-1', status: 'Completed' },
    });

    http
      .expectOne(`${environment.apiBaseUrl}/missions/mission-403/detections`)
      .flush(
        { success: false, errorCode: 'FORBIDDEN', message: forbiddenMsg },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(store.workflowStage()).not.toBe('inspected');
    expect(store.workflowStage()).toBe('ready');
    expect(store.progressPercent()).toBe(0);
    expect(store.uploadSuccessResult()).toBeNull();
    expect(store.uploadError()).toContain('(403)');
    expect(store.uploadError()).toContain(forbiddenMsg);
    expect(errorToastSpy).toHaveBeenCalledWith(`Không có quyền xem kết quả khuyết tật (403): ${forbiddenMsg}`);
  });

  it('transitions to inspected clean state only when getMissionDetections returns 200 OK with empty []', () => {
    vi.useFakeTimers();
    const errorToastSpy = vi.spyOn(toast, 'error');
    store.setFiles([makePreview()]);
    store.startAnalysis();

    http.expectOne(uploadUrl).flush({
      success: true,
      data: {
        id: 'batch-clean',
        missionId: 'mission-clean',
        runs: [{ runId: 'run-clean', mediaId: 'media-1', status: 'Queued' }],
      },
    });

    vi.advanceTimersByTime(1500);
    http.expectOne(`${resultBaseUrl}/run-clean`).flush({
      success: true,
      data: { id: 'run-clean', missionId: 'mission-clean', mediaId: 'media-1', status: 'Completed' },
    });

    http
      .expectOne(`${environment.apiBaseUrl}/missions/mission-clean/detections`)
      .flush({ success: true, data: [] });

    expect(store.workflowStage()).toBe('inspected');
    expect(store.progressPercent()).toBe(100);
    expect(store.allDetections()).toEqual([]);
    expect(store.uploadError()).toBeNull();
    expect(errorToastSpy).not.toHaveBeenCalled();
  });
});
