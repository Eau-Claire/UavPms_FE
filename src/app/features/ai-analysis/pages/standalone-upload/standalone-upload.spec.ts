import { HttpResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { environment } from '../../../../../environments/environment';
import { AuthUser } from '../../../../models/auth.models';
import { AiDetection } from '../../data-access/ai-analysis-api';
import { AiAnalysisSessionStore, StandaloneMediaPreview } from '../../data-access/ai-analysis-session-store';
import { StandaloneUpload } from './standalone-upload';

describe('StandaloneUpload', () => {
  let fixture: ComponentFixture<StandaloneUpload>;
  let store: AiAnalysisSessionStore;
  let http: HttpTestingController;

  const managerUser: AuthUser = {
    id: 'u-1',
    email: 'manager@evn.vn',
    fullName: 'Nguyễn Nhật An',
    role: 'Manager',
    mustChangePassword: false,
  };

  const makePreview = (): StandaloneMediaPreview => ({
    id: 'media-1',
    file: new File(['img'], 'tower-check.jpg', { type: 'image/jpeg' }),
    name: 'tower-check.jpg',
    sizeFormatted: '240 KB',
    previewUrl: 'blob:mock-preview',
    thumbnailUrl: 'blob:mock-preview',
    resolution: '1920 x 1080',
    fps: '-',
    duration: '-',
    durationSeconds: 0,
    kind: 'image',
    status: 'Sẵn sàng kiểm tra',
    progress: 0,
  });

  const makeDetection = (): AiDetection => ({
    id: 'det-1',
    title: 'Bát cách điện nứt',
    confidence: 45,
    categoryCode: 'INSULATOR_CRACK',
    description: 'Phát hiện vết nứt bề mặt bát sứ.',
    mediaType: 'image',
    timestampSeconds: null,
    timestampLabel: 'Frame 1',
    frameIndex: 1,
    gps: '10.80, 106.70',
    tower: 'T-01',
    missionName: 'Phân tích độc lập',
    imageUrl: 'blob:mock-preview',
    severityWeight: 4,
    isEmergency: false,
    status: 'Pending',
    detectedAt: '2026-11-29T10:00:00Z',
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StandaloneUpload],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user: signal(managerUser) } },
      ],
    });
    store = TestBed.inject(AiAnalysisSessionStore);
    http = TestBed.inject(HttpTestingController);
    store.resetSession();
  });

  afterEach(() => {
    store.resetSession();
    fixture?.destroy();
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('omits the confidence slider and inspection type dropdown from the UI', () => {
    store.setFiles([makePreview()]);
    store.setWorkflowStage('ready');

    fixture = TestBed.createComponent(StandaloneUpload);
    fixture.detectChanges();

    const readyEl = fixture.nativeElement as HTMLElement;
    expect(readyEl.querySelector('#analysisTypeSelect')).toBeNull();
    expect(readyEl.textContent).not.toContain('Loại kiểm tra kỹ thuật');
    expect(readyEl.textContent).not.toContain('Chế độ kiểm tra');

    store.setUploadResult({
      id: 'session-1',
      status: 'Completed',
      analysisType: 'DefectDetection',
      createdAt: '2026-11-29T10:00:00Z',
      filesCount: 1,
      detections: [makeDetection()],
    });
    store.setDetections([makeDetection()]);
    store.setWorkflowStage('inspected');
    fixture.detectChanges();

    expect(readyEl.querySelector('#confSlider')).toBeNull();
    expect(readyEl.textContent).not.toContain('Ngưỡng độ tin cậy');
    expect(readyEl.textContent).toContain('Bát cách điện nứt');
  });

  it('preserves active upload/polling and inspected results when navigating away and back', () => {
    vi.useFakeTimers();
    store.setFiles([makePreview()]);
    store.setWorkflowStage('ready');

    fixture = TestBed.createComponent(StandaloneUpload);
    fixture.detectChanges();

    const submitBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => (b.textContent ?? '').includes('Tải lên & xử lý dữ liệu'));
    expect(submitBtn).toBeTruthy();
    submitBtn!.click();
    fixture.detectChanges();

    const uploadReq = http.expectOne(`${environment.apiBaseUrl}/ai-analysis/upload`);
    uploadReq.event(
      new HttpResponse({
        status: 200,
        body: {
          success: true,
          data: {
            id: 'batch-persist',
            missionId: 'mission-persist',
            status: 'Queued',
            runs: [{ runId: 'job-persist', mediaId: 'm-1', status: 'Queued' }],
            detections: [],
          },
        },
      }),
    );

    // Rời khỏi trang (destroy component): vòng polling trên root store vẫn sống ở 40%
    fixture.destroy();
    expect(store.workflowStage()).toBe('processing');
    expect(store.progressPercent()).toBe(40);

    // Tạo lại component khi người dùng quay lại /ai-analysis/upload
    fixture = TestBed.createComponent(StandaloneUpload);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('40%');

    // Polling theo runId hoàn tất sau khi component được mở lại và tải danh sách detections
    vi.advanceTimersByTime(1500);
    http
      .expectOne(`${environment.apiBaseUrl}/ai-analysis/job-persist`)
      .flush({ success: true, data: { id: 'job-persist', missionId: 'mission-persist', mediaId: 'm-1', status: 'Completed' } });
    http
      .expectOne(`${environment.apiBaseUrl}/missions/mission-persist/detections`)
      .flush({ success: true, data: [{ ...makeDetection(), mediaId: 'm-1' }] });
    fixture.detectChanges();

    expect(store.progressPercent()).toBe(100);
    expect(store.workflowStage()).toBe('inspected');
    const inspectedText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(inspectedText).toContain('Bát cách điện nứt');
    expect(inspectedText).toContain('Bình thường');
    expect(inspectedText).not.toContain('(theo dõi định kỳ)');
    expect(inspectedText).not.toContain('Thẩm định sơ bộ kết quả phát hiện AI');

    // Rời trang một lần nữa và quay lại: kết quả vẫn được giữ nguyên
    fixture.destroy();
    fixture = TestBed.createComponent(StandaloneUpload);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Mã phiên: job-persist');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Bát cách điện nứt');
  });

  it('renders concise empty detection state without hardcoded scan template text', () => {
    store.setFiles([makePreview()]);
    store.setUploadResult({
      id: 'session-clean',
      status: 'Completed',
      analysisType: 'DefectDetection',
      createdAt: '2026-11-29T10:00:00Z',
      filesCount: 1,
      detections: [],
    });
    store.setDetections([]);
    store.setWorkflowStage('inspected');

    fixture = TestBed.createComponent(StandaloneUpload);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Không phát hiện khuyết tật');
    expect(text).toContain('Tải ảnh khác');
    expect(text).not.toContain('Thông tin quét kỹ thuật');
    expect(text).not.toContain('Khuyết tật bị ẩn bởi bộ lọc');
  });
});
