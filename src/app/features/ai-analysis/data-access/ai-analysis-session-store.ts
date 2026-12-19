import { HttpErrorResponse, HttpEvent, HttpEventType, HttpResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ToastService } from '../../../core/toast/toast.service';
import { unwrapApiData } from '../../../models/api.models';
import { describeHttpError } from '../../../shared/errors/business-error-messages';
import {
  AiAnalysisApi,
  AiDetection,
  AnalysisSessionResult,
  AnalysisType,
  VideoTimelineMarker,
  captureVideoFrameAtTime,
  extractCropDataUrl,
  normalizeDetectionItem,
} from './ai-analysis-api';

export type AnalysisWorkflowMode = 'image' | 'video';
export type StandaloneWorkflowStage = 'idle' | 'ready' | 'processing' | 'inspected';

export interface StandaloneMediaPreview {
  readonly id: string;
  readonly file: File;
  readonly name: string;
  readonly sizeFormatted: string;
  readonly previewUrl: string;
  readonly thumbnailUrl: string;
  readonly resolution: string;
  readonly fps: string;
  readonly duration: string;
  readonly durationSeconds: number;
  readonly kind: 'image' | 'video';
  readonly status: string;
  readonly progress: number;
}

const DEFAULT_ANALYSIS_TYPE = 'DefectDetection' as const;
const POLL_MAX_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 1500;

/** Tính phần trăm giai đoạn tải tệp HTTP lên máy chủ (tối đa 40%). */
export const computeUploadPhaseProgress = (loaded: number, total: number): number => {
  if (total <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, loaded / total));
  return Math.round(ratio * 40);
};

/** Tính phần trăm giai đoạn chờ AI phân tích qua polling (từ 40% đến tối đa 95%). */
export const computePollingPhaseProgress = (pollCount: number, maxPolls: number): number => {
  if (maxPolls <= 0) return 40;
  const ratio = Math.max(0, Math.min(1, pollCount / maxPolls));
  return Math.min(95, 40 + Math.round(ratio * 55));
};

@Injectable({
  providedIn: 'root',
})
export class AiAnalysisSessionStore {
  private readonly api = inject(AiAnalysisApi);
  private readonly toast = inject(ToastService);

  // Trạng thái phiên bền vững khi người dùng chuyển trang hoặc chuyển tab
  readonly workflowMode = signal<AnalysisWorkflowMode>('image');
  readonly workflowStage = signal<StandaloneWorkflowStage>('idle');

  // Hàng đợi tệp media
  readonly selectedFiles = signal<readonly StandaloneMediaPreview[]>([]);
  readonly activeMediaId = signal<string>('');

  readonly currentMedia = computed<StandaloneMediaPreview | null>(() => {
    const list = this.selectedFiles();
    if (!list.length) return null;
    return list.find((item) => item.id === this.activeMediaId()) ?? list[0];
  });

  // Trạng thái tải lên & tiến trình AI (lưu ở root store để không mất khi chuyển trang)
  readonly uploading = signal<boolean>(false);
  readonly progressPercent = signal<number>(0);
  readonly uploadError = signal<string | null>(null);
  readonly processingStep = signal<number>(1);
  readonly processingMessage = signal<string>('Đang tải tệp lên máy chủ...');

  // Kết quả & thẩm định tạm thời (hiển thị 100% khiếm khuyết BE trả về, chỉ lọc theo loại nếu chọn)
  readonly allDetections = signal<readonly AiDetection[]>([]);
  readonly selectedCategoryFilter = signal<string>('ALL');
  readonly selectedDetection = signal<AiDetection | null>(null);
  readonly showBoundingBoxes = signal<boolean>(true);
  readonly reviewNotes = signal<string>('');
  readonly reviewFeedback = signal<string>('');

  readonly uploadSuccessResult = signal<AnalysisSessionResult | null>(null);
  readonly formNotes = signal<string>('');

  // Trạng thái trình phát video
  readonly isVideoPlaying = signal<boolean>(false);
  readonly videoCurrentTime = signal<number>(0);
  readonly videoDuration = signal<number>(0);
  readonly videoHoveredMarker = signal<VideoTimelineMarker | null>(null);

  readonly filteredDetections = computed<readonly AiDetection[]>(() => {
    const cat = this.selectedCategoryFilter();
    if (cat === 'ALL') return this.allDetections();
    return this.allDetections().filter((det) => det.categoryCode === cat || det.title === cat);
  });

  readonly videoTimelineMarkers = computed<readonly VideoTimelineMarker[]>(() => {
    const duration = this.videoDuration() || this.currentMedia()?.durationSeconds || 60;
    return this.filteredDetections()
      .filter((d) => d.timestampSeconds !== null && d.timestampSeconds <= duration)
      .map((d) => {
        const ts = d.timestampSeconds!;
        const pct = Math.min(100, Math.max(0, (ts / duration) * 100));
        return {
          id: `marker-${d.id}`,
          detectionId: d.id,
          timestampSeconds: ts,
          timestampLabel: d.timestampLabel,
          percent: pct,
          title: d.title,
          isEmergency: d.isEmergency,
        };
      });
  });

  readonly availableCategories = computed<readonly string[]>(() => {
    const set = new Set<string>();
    this.allDetections().forEach((d) => {
      if (d.title) set.add(d.title);
    });
    return Array.from(set);
  });

  private activeSubscription: Subscription | null = null;
  private pollingTimer: ReturnType<typeof setTimeout> | null = null;
  private pollCount = 0;
  private runToken = 0;

  setWorkflowMode(mode: AnalysisWorkflowMode): void {
    if (this.workflowMode() === mode) return;
    this.workflowMode.set(mode);
    if (this.workflowStage() === 'ready' || this.workflowStage() === 'inspected') {
      this.clearFiles();
    }
  }

  setWorkflowStage(stage: StandaloneWorkflowStage): void {
    this.workflowStage.set(stage);
  }

  setFiles(files: readonly StandaloneMediaPreview[]): void {
    this.selectedFiles.set(files);
    if (!this.activeMediaId() && files.length > 0) {
      this.activeMediaId.set(files[0].id);
    }
  }

  updateMedia(id: string, patch: Partial<StandaloneMediaPreview>): void {
    this.selectedFiles.update((list) =>
      list.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
  }

  selectMedia(id: string): void {
    this.activeMediaId.set(id);
    const media = this.selectedFiles().find((m) => m.id === id);
    if (media && media.durationSeconds > 0) {
      this.videoDuration.set(media.durationSeconds);
    }
  }

  removeFile(id: string): void {
    const removed = this.selectedFiles().find((m) => m.id === id);
    if (removed) {
      try {
        URL.revokeObjectURL(removed.previewUrl);
      } catch {
        // Bỏ qua nếu URL không còn hợp lệ
      }
    }
    const remaining = this.selectedFiles().filter((m) => m.id !== id);
    this.selectedFiles.set(remaining);
    if (this.activeMediaId() === id) {
      this.activeMediaId.set(remaining[0]?.id ?? '');
    }
    if (!remaining.length) {
      this.workflowStage.set('idle');
    }
  }

  clearFiles(): void {
    this.cancelActiveAnalysis();
    this.selectedFiles().forEach((m) => {
      try {
        URL.revokeObjectURL(m.previewUrl);
      } catch {
        // Bỏ qua nếu URL không còn hợp lệ
      }
    });
    this.selectedFiles.set([]);
    this.activeMediaId.set('');
    this.workflowStage.set('idle');
    this.uploadSuccessResult.set(null);
    this.allDetections.set([]);
    this.selectedCategoryFilter.set('ALL');
    this.selectedDetection.set(null);
    this.reviewNotes.set('');
    this.reviewFeedback.set('');
  }

  setDetections(detections: readonly AiDetection[]): void {
    this.allDetections.set(detections);
    if (detections.length > 0) {
      this.selectedDetection.set(detections[0]);
    } else {
      this.selectedDetection.set(null);
    }
  }

  selectDetection(detection: AiDetection | null): void {
    this.selectedDetection.set(detection);
    if (detection) {
      this.reviewNotes.set(detection.analystNotes ?? '');
      this.reviewFeedback.set('');
    }
  }

  updateDetection(updated: AiDetection): void {
    this.selectedDetection.set(updated);
    this.allDetections.update((list) =>
      list.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  setSelectedCategoryFilter(cat: string): void {
    this.selectedCategoryFilter.set(cat);
  }

  toggleBoundingBoxes(): void {
    this.showBoundingBoxes.update((v) => !v);
  }

  setReviewNotes(notes: string): void {
    this.reviewNotes.set(notes);
  }

  setReviewFeedback(feedback: string): void {
    this.reviewFeedback.set(feedback);
  }

  setUploadResult(result: AnalysisSessionResult | null): void {
    this.uploadSuccessResult.set(result);
  }

  /** Hủy mọi tiến trình tải lên / polling đang chạy và đưa thanh tiến trình về trạng thái nghỉ. */
  cancelActiveAnalysis(): void {
    this.runToken++;
    if (this.pollingTimer) {
      clearTimeout(this.pollingTimer);
      this.pollingTimer = null;
    }
    this.activeSubscription?.unsubscribe();
    this.activeSubscription = null;
    this.pollCount = 0;
    this.uploading.set(false);
    this.progressPercent.set(0);
    this.processingStep.set(1);
    this.processingMessage.set('Đang tải tệp lên máy chủ...');
    this.uploadError.set(null);
  }

  /** Bắt đầu tải lên và theo dõi phân tích AI trên root store để không bị gián đoạn khi rời trang. */
  startAnalysis(notes?: string): void {
    const files = this.selectedFiles().map((item) => item.file);
    if (!files.length) {
      this.uploadError.set('Vui lòng chọn ít nhất một tệp hình ảnh hoặc video để kiểm tra.');
      return;
    }

    this.cancelActiveAnalysis();
    const currentRun = this.runToken;
    const resolvedNotes = notes ?? this.formNotes();
    this.formNotes.set(resolvedNotes);

    this.uploading.set(true);
    this.progressPercent.set(0);
    this.processingStep.set(1);
    this.processingMessage.set('Đang tải tệp lên máy chủ...');
    this.uploadError.set(null);
    this.uploadSuccessResult.set(null);
    this.allDetections.set([]);
    this.selectedDetection.set(null);
    this.workflowStage.set('processing');

    const isVideo = this.workflowMode() === 'video';
    const userMediaUrl = this.currentMedia()?.previewUrl || '';

    this.activeSubscription = this.api
      .uploadStandaloneAnalysis({
        files,
        analysisType: DEFAULT_ANALYSIS_TYPE,
        notes: resolvedNotes,
      })
      .subscribe({
        next: (event: HttpEvent<unknown>) => {
          if (currentRun !== this.runToken) return;

          if (event.type === HttpEventType.UploadProgress) {
            this.progressPercent.set(computeUploadPhaseProgress(event.loaded, event.total ?? 0));
            return;
          }

          if (event instanceof HttpResponse) {
            this.handleUploadResponse(event.body, files.length, resolvedNotes, isVideo, userMediaUrl, currentRun);
          }
        },
        error: (err: unknown) => {
          const detail = describeHttpError(
            err,
            'Không thể kết nối dịch vụ xử lý dữ liệu AI. Vui lòng thử lại sau.',
          );
          const message =
            err instanceof HttpErrorResponse && err.status === 403
              ? `Không có quyền tải dữ liệu phân tích AI (403): ${detail}`
              : detail;
          this.failAnalysis(currentRun, message);
        },
      });
  }

  resetSession(): void {
    this.clearFiles();
    this.formNotes.set('');
  }

  private handleUploadResponse(
    rawBody: unknown,
    filesCount: number,
    notes: string,
    isVideo: boolean,
    userMediaUrl: string,
    runToken: number,
  ): void {
    if (runToken !== this.runToken) return;

    const data = unwrapApiData<Record<string, unknown>>(rawBody);
    const runContext = this.extractRunContext(data, rawBody);
    const runId = runContext.runId;
    const rawDetections = this.extractRawDetections(data, rawBody);
    const detections = rawDetections.map((d, idx) => normalizeDetectionItem(d, idx, userMediaUrl));

    const rawStatusStr = typeof data?.['status'] === 'string' ? data['status'].trim() : '';
    const rawStatus = rawStatusStr.toLowerCase();
    if (rawStatus === 'failed' || rawStatus === 'error') {
      this.failAnalysis(runToken, 'Quá trình phân tích AI thất bại. Vui lòng thử lại.');
      return;
    }

    const isCompletedNow = rawStatus === 'completed' || rawStatus === 'finished' || rawStatus === 'success';
    if (detections.length > 0 || isCompletedNow) {
      const createdAtRaw = typeof data?.['createdAt'] === 'string' ? data['createdAt'] : '';
      const analysisTypeRaw = typeof data?.['analysisType'] === 'string' ? data['analysisType'].trim() : '';
      const result: AnalysisSessionResult = {
        id: runId,
        missionId: runContext.missionId || undefined,
        mediaId: runContext.mediaIds[0] || undefined,
        status: rawStatusStr,
        analysisType: analysisTypeRaw as AnalysisType,
        notes,
        createdAt: createdAtRaw,
        filesCount,
        detections,
        raw: rawBody,
      };
      this.completeAnalysis(result, isVideo, userMediaUrl, runToken);
      return;
    }

    if (!runId) {
      this.failAnalysis(runToken, 'Máy chủ không trả về mã phiên phân tích AI.');
      return;
    }

    // Tải tệp HTTP xong mới đạt 40%; phần 40% -> 95% dành cho polling kết quả AI theo runId.
    this.progressPercent.set(40);
    this.processingStep.set(2);
    this.processingMessage.set('Máy chủ đang nhận diện khiếm khuyết thiết bị bằng AI...');
    this.startPollingAnalysisResult(runId, runContext.missionId, runContext.mediaIds, isVideo, userMediaUrl, runToken);
  }

  private startPollingAnalysisResult(
    runId: string,
    missionId: string,
    mediaIds: readonly string[],
    isVideo: boolean,
    userMediaUrl: string,
    runToken: number,
  ): void {
    this.pollCount = 0;

    const runPoll = () => {
      if (runToken !== this.runToken) return;

      this.pollCount++;
      this.progressPercent.set(computePollingPhaseProgress(this.pollCount, POLL_MAX_ATTEMPTS));
      this.processingMessage.set(`Đang phân tích và xử lý mô hình AI (lần ${this.pollCount}/${POLL_MAX_ATTEMPTS})...`);

      this.activeSubscription = this.api.getAnalysisResult(runId).subscribe({
        next: (res) => {
          if (runToken !== this.runToken) return;

          const status = (res.status || '').trim().toLowerCase();
          if (status === 'processing' || status === 'running') {
            this.processingStep.set(3);
          }
          if (status === 'failed' || status === 'error') {
            this.failAnalysis(runToken, res.errorMessage || 'Quá trình phân tích AI thất bại. Vui lòng thử lại.');
            return;
          }

          const hasDetections = Boolean(res.detections && res.detections.length > 0);
          const isFinished = status === 'completed' || status === 'finished' || status === 'success';
          if (hasDetections || isFinished) {
            const resolvedMissionId = res.missionId || missionId;
            const targetMediaIds = Array.from(
              new Set([...mediaIds, ...(res.mediaId ? [res.mediaId] : [])].filter(Boolean)),
            );
            // GET /ai-analysis/{runId} chỉ trả metadata; lấy khiếm khuyết thật ở GET /missions/{missionId}/detections.
            if (!hasDetections && resolvedMissionId) {
              this.activeSubscription = this.api
                .getMissionDetections(resolvedMissionId, targetMediaIds, userMediaUrl)
                .subscribe({
                  next: (fetchedDetections) => {
                    if (runToken !== this.runToken) return;
                    this.completeAnalysis({ ...res, detections: fetchedDetections }, isVideo, userMediaUrl, runToken);
                  },
                  error: (err: unknown) => {
                    if (runToken !== this.runToken) return;
                    const detail = describeHttpError(err, 'Không thể tải danh sách khiếm khuyết từ máy chủ.');
                    const message =
                      err instanceof HttpErrorResponse && err.status === 403
                        ? `Không có quyền xem kết quả khiếm khuyết (403): ${detail}`
                        : detail;
                    this.failAnalysis(runToken, message);
                  },
                });
              return;
            }
            this.completeAnalysis(res, isVideo, userMediaUrl, runToken);
            return;
          }

          if (this.pollCount < POLL_MAX_ATTEMPTS) {
            this.pollingTimer = setTimeout(runPoll, POLL_INTERVAL_MS);
          } else {
            this.failAnalysis(runToken, 'Quá thời gian chờ phân tích AI. Vui lòng thử lại sau.');
          }
        },
        error: (err: unknown) => {
          if (runToken !== this.runToken) return;

          if (err instanceof HttpErrorResponse && err.status === 401) {
            this.failAnalysis(runToken, describeHttpError(err, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'));
            return;
          }

          if (err instanceof HttpErrorResponse && err.status === 403) {
            const detail = describeHttpError(
              err,
              'Vai trò tài khoản hiện tại chưa được cấp quyền truy cập API phân tích AI.',
            );
            this.failAnalysis(runToken, `Không có quyền xem tiến trình phân tích AI (403): ${detail}`);
            return;
          }

          if (err instanceof HttpErrorResponse && err.status === 404) {
            this.failAnalysis(runToken, 'Không tìm thấy phiên phân tích AI trên máy chủ (HTTP 404).');
            return;
          }

          if (this.pollCount < POLL_MAX_ATTEMPTS) {
            this.pollingTimer = setTimeout(runPoll, POLL_INTERVAL_MS);
          } else {
            this.failAnalysis(
              runToken,
              describeHttpError(err, 'Không thể kiểm tra tiến trình phân tích AI. Vui lòng thử lại sau.'),
            );
          }
        },
      });
    };

    this.pollingTimer = setTimeout(runPoll, POLL_INTERVAL_MS);
  }

  private completeAnalysis(
    result: AnalysisSessionResult,
    isVideo: boolean,
    userMediaUrl: string,
    runToken: number,
  ): void {
    if (runToken !== this.runToken) return;

    if (this.pollingTimer) {
      clearTimeout(this.pollingTimer);
      this.pollingTimer = null;
    }
    this.uploading.set(false);
    this.progressPercent.set(100);
    this.processingStep.set(4);
    this.processingMessage.set('Hoàn tất phân tích dữ liệu.');
    this.setUploadResult(result);
    void this.applyDetectionsWithCrops(result.detections, isVideo, userMediaUrl, runToken);
  }

  private failAnalysis(runToken: number, message: string): void {
    if (runToken !== this.runToken) return;

    if (this.pollingTimer) {
      clearTimeout(this.pollingTimer);
      this.pollingTimer = null;
    }
    this.uploading.set(false);
    this.progressPercent.set(0);
    this.processingStep.set(1);
    this.uploadError.set(message);
    this.workflowStage.set('ready');
    this.toast.error(message);
  }

  private async applyDetectionsWithCrops(
    rawDetections: readonly AiDetection[],
    isVideo: boolean,
    mediaUrl: string,
    runToken: number,
  ): Promise<void> {
    if (runToken !== this.runToken) return;

    this.setWorkflowStage('inspected');
    this.setDetections(rawDetections);

    const updatedDetections = await Promise.all(
      rawDetections.map(async (det) => {
        try {
          if (isVideo && det.timestampSeconds !== null && mediaUrl) {
            const frameUrl = await captureVideoFrameAtTime(mediaUrl, det.timestampSeconds);
            const cropUrl = det.boundingBox ? await extractCropDataUrl(frameUrl, det.boundingBox) : frameUrl;
            return {
              ...det,
              imageUrl: frameUrl,
              sourceUrl: mediaUrl,
              cropImageUrl: cropUrl,
            };
          }
          if (!isVideo && mediaUrl && det.boundingBox) {
            const cropUrl =
              !det.cropImageUrl || det.cropImageUrl === det.imageUrl || det.cropImageUrl === mediaUrl
                ? await extractCropDataUrl(mediaUrl, det.boundingBox)
                : det.cropImageUrl;
            return {
              ...det,
              imageUrl: mediaUrl,
              sourceUrl: mediaUrl,
              cropImageUrl: cropUrl,
            };
          }
        } catch {
          // Giữ nguyên dữ liệu detection gốc nếu trình duyệt không trích xuất được khung ảnh
        }
        return det;
      }),
    );

    if (runToken !== this.runToken) return;
    this.setDetections(updatedDetections);
  }

  private extractRunContext(
    data: unknown,
    rawBody: unknown,
  ): { readonly runId: string; readonly missionId: string; readonly mediaIds: readonly string[] } {
    const pickRecord = (value: unknown): Record<string, unknown> | null =>
      value && typeof value === 'object' ? (value as Record<string, unknown>) : null;

    const dataObj = pickRecord(data);
    const rawObj = pickRecord(rawBody);
    const runsSource = dataObj?.['runs'] ?? rawObj?.['runs'];
    const runs = Array.isArray(runsSource) ? runsSource : [];
    const firstRun = runs.length > 0 ? pickRecord(runs[0]) : null;

    const explicitRunId = firstRun?.['runId'] ?? firstRun?.['id'];
    const runId = explicitRunId ? String(explicitRunId) : this.extractServerId(data, rawBody);

    const mediaIds: string[] = [];
    for (const entry of runs) {
      const entryRec = pickRecord(entry);
      const id = entryRec?.['mediaId'];
      if (id && !mediaIds.includes(String(id))) {
        mediaIds.push(String(id));
      }
    }
    const fallbackMediaId = dataObj?.['mediaId'] ?? rawObj?.['mediaId'];
    if (fallbackMediaId && !mediaIds.includes(String(fallbackMediaId))) {
      mediaIds.push(String(fallbackMediaId));
    }

    const missionIdRaw = dataObj?.['missionId'] ?? rawObj?.['missionId'];

    return {
      runId,
      missionId: missionIdRaw ? String(missionIdRaw) : '',
      mediaIds,
    };
  }

  private extractServerId(data: unknown, rawBody: unknown): string {
    if (typeof data === 'string' && data.length > 0) return data;
    if (data && typeof data === 'object') {
      const obj = data as Record<string, unknown>;
      const directId =
        obj['id'] ?? obj['sessionId'] ?? obj['analysisId'] ?? obj['uploadId'] ?? obj['jobId'];
      if (directId) return String(directId);
      if (obj['data']) return this.extractServerId(obj['data'], rawBody);
    }
    if (rawBody && typeof rawBody === 'object') {
      const rawObj = rawBody as Record<string, unknown>;
      const rawId =
        rawObj['id'] ?? rawObj['sessionId'] ?? rawObj['analysisId'] ?? rawObj['uploadId'];
      if (rawId) return String(rawId);
    }
    return '';
  }

  private extractRawDetections(data: unknown, rawBody: unknown): readonly unknown[] {
    const check = (src: unknown): readonly unknown[] | null => {
      if (!src || typeof src !== 'object') return null;
      const obj = src as Record<string, unknown>;
      const list =
        obj['detections'] ?? obj['items'] ?? obj['results'] ?? obj['anomalies'] ?? obj['defects'] ?? obj['predictions'];
      if (Array.isArray(list)) return list;
      return null;
    };

    return check(data) ?? check(rawBody) ?? [];
  }
}
