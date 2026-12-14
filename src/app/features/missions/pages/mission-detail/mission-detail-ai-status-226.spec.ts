import { HttpEventType, HttpResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MissionDetail } from './mission-detail';

function setup() {
  const events = new Subject();
  const item = {
    id: 'draft',
    file: new File(['media'], 'inspection.jpg'),
    progress: 0,
  };
  const page = Object.assign(Object.create(MissionDetail.prototype), {
    api: { uploadMedia: () => events, getMissionMediaReviewStatuses: vi.fn() },
    mission: () => ({ id: 'mission' }),
    destroyRef: { destroyed: false, onDestroy: () => () => undefined },
    processingQueue: signal([item]),
    mediaQueue: signal([item]),
    mediaReviewStatuses: signal(new Map()),
    persistedMediaReview: signal(null),
    mediaStatusLoadError: signal(''),
    uploadMessage: signal(''),
    uploadBusy: signal(false),
    uploadProgress: signal(0),
    isAiProcessing: signal(false),
    isAiProcessingComplete: signal(false),
    aiPipelineStep: signal(0),
    aiPipelineFailedStep: signal(0),
    aiPipelineStatusText: signal(''),
    aiStatusEvents: new Map(),
    activeMediaId: signal(''),
    lightboxMedia: signal(null),
    isUploadLockedByProcessing: () => false,
    canUpload: () => true,
    isUploadClosed: () => false,
    isLinearUploadBlocked: () => false,
    revokeUrls: vi.fn(),
    clearUploadDraft: vi.fn(),
    setTab: vi.fn(),
    loadDetections: vi.fn(),
    errorMessage: () => 'Lỗi máy chủ',
    toast: { warning: vi.fn(), error: vi.fn(), info: vi.fn() },
  });
  const snapshot = (status: string | undefined, items = [item]) => {
    page.processingQueue.set(items);
    page.api.getMissionMediaReviewStatuses.mockReturnValueOnce(of({
      statuses: new Map([['media-1', 'pendingreview']]),
      files: [{ id: 'media-1', aiProcessingStatus: status, reviewStatus: 'Clean' }],
    }));
    page.loadMediaReviewStatuses('mission');
  };
  return { page, events, item, snapshot };
}

describe('FE-REQ-226: trạng thái upload và AI', () => {
  it('chờ HTTP thật sau upload 100% và hiện lỗi nếu request thất bại', () => {
    const { page, events, item } = setup();
    page.uploadSelectedMedia();
    events.next({ type: HttpEventType.UploadProgress, loaded: item.file.size, total: item.file.size });
    expect(page.uploadMessage()).toContain('Đang chờ máy chủ xác nhận');
    expect(page.processingQueue()[0].accepted).toBeFalsy();
    events.error(new Error('timeout'));
    expect(page.processingQueue()[0].status).toBe('Tải lên lỗi');
    expect(page.aiPipelineFailedStep()).toBe(1);
    expect(page.isAiProcessingComplete()).toBe(false);
  });

  it('chỉ báo đã nhận tệp sau HTTP response, chưa báo AI xong', () => {
    const { page, events } = setup();
    page.uploadSelectedMedia();
    events.next(new HttpResponse({ body: { accepted: true, mediaId: 'media-1' } }));
    events.complete();
    expect(page.processingQueue()[0].accepted).toBe(true);
    expect(page.processingQueue()[0].aiPhase).toBe('waiting');
    expect(page.isAiProcessingComplete()).toBe(false);
  });

  it('phản hồi từ chối không chuyển sang theo dõi AI', () => {
    const { page, events } = setup();
    page.uploadSelectedMedia();
    events.next(new HttpResponse({ body: { accepted: false } }));
    events.complete();
    expect(page.processingQueue()[0].accepted).toBe(false);
    expect(page.isAiProcessing()).toBe(false);
    expect(page.aiPipelineFailedStep()).toBe(1);
  });

  it.each([
    ['Queued', 'waiting', false],
    ['Processing', 'processing', false],
    ['Completed', 'completed', true],
    ['Failed', 'failed', false],
    ['Skipped', 'skipped', false],
    [undefined, 'unknown', false],
  ])('PendingReview + %s không thay thế trạng thái AI', (status, phase, isComplete) => {
    const { item, page, snapshot } = setup();
    const entry = Object.assign(item, { accepted: true, mediaId: 'media-1', aiPhase: 'waiting' });
    snapshot(status, [entry]);
    expect(page.processingQueue()[0].aiPhase).toBe(phase);
    expect(page.isAiProcessingComplete()).toBe(isComplete);
    if (phase === 'failed') expect(page.aiPipelineFailedStep()).toBe(3);
    expect(page.persistedMediaReview().files[0].reviewStatus).toBe('Clean');
  });

  it('lượt hỗn hợp không báo thành công; bản ghi chờ cũ không ghi đè lỗi', () => {
    const { item, page, snapshot } = setup();
    const failed = Object.assign(item, { accepted: true, mediaId: 'media-1', aiPhase: 'failed' });
    const completed = { ...item, id: 'other', mediaId: 'media-2', aiPhase: 'completed' };
    snapshot('Queued', [failed, completed]);
    expect(page.processingQueue().map((entry: { aiPhase: string }) => entry.aiPhase)).toEqual(['failed', 'completed']);
    expect(page.isAiProcessingComplete()).toBe(false);
  });
});
