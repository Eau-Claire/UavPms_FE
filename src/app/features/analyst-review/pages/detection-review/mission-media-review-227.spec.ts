import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../../../../app.routes';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi, ReviewMedia } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

const image: ReviewMedia = {
  id: 'image-1', kind: 'image', fileUrl: '/image.jpg', aiProcessingStatus: 'Completed',
  reviewStatus: 'Pending', parentMediaId: null, timestampSeconds: null, detectedCount: 2,
};
const video: ReviewMedia = { ...image, id: 'video-2', kind: 'video', fileUrl: '/survey.mp4' };

function setup(role: string, mediaId: string) {
  const query = new BehaviorSubject(convertToParamMap({ mediaId }));
  const api = {
    list: vi.fn(() => of([image, video])),
    capture: vi.fn(),
    markClean: vi.fn(),
    categories: () => of([{ code: 'INS', name: 'Vỡ sứ' }]),
    createManual: vi.fn(() => of({ success: true })),
  };
  TestBed.configureTestingModule({ providers: [
    provideRouter([]),
    { provide: ActivatedRoute, useValue: {
      snapshot: { paramMap: convertToParamMap({ missionId: 'm1' }), data: { embeddedMediaReview: true } },
      queryParamMap: query,
    } },
    { provide: Auth, useValue: { user: () => ({ role }) } },
    { provide: MissionMediaReviewApi, useValue: api },
    { provide: AnomalyApi, useValue: {
      getMissionTargets: () => of([{ towerId: 't1', towerCode: 'C1' }]),
      getMissionSpans: () => of([]),
    } },
  ] });
  vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(MissionMediaReview);
  fixture.detectChanges();
  return { fixture, api, query, host: fixture.nativeElement as HTMLElement };
}

describe('FE-REQ-227 mission media workbench', () => {
  it('lazy-loads the review tab within the mission without removing the existing route', () => {
    const shell = routes.find((route) => route.path === '' && route.children);
    const mission = shell?.children?.find((route) => route.path === 'missions/:id');
    const review = mission?.children?.find((route) => route.path === 'media-review');
    expect(review?.loadComponent).toBeTypeOf('function');
    expect(review?.canActivate?.length).toBeGreaterThan(0);
    expect(shell?.children?.some((route) => route.path === 'ai-review/mission/:missionId')).toBe(true);
  });

  it('opens the exact second media, hides duplicate heading, and never selects a different file for an invalid link', () => {
    const { fixture, host, query } = setup('Analyst', 'video-2');
    expect(host.querySelector('h1')).toBeNull();
    expect(host.querySelector('[data-selected-media-id=video-2]')).not.toBeNull();
    expect(host.textContent).toContain('Chụp khung hình');
    query.next(convertToParamMap({ mediaId: 'missing' }));
    fixture.detectChanges();
    expect(host.querySelector('[data-selected-media-id]')).toBeNull();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Không tìm thấy tệp');
  });

  it('keeps Inspector read-only on a video already analyzed by AI', () => {
    const { host, api } = setup('Inspector', 'video-2');
    expect(host.querySelector('[data-selected-media-id=video-2]')).not.toBeNull();
    expect(host.querySelectorAll('[data-review-action]')).toHaveLength(0);
    expect(api.capture).not.toHaveBeenCalled();
    expect(api.createManual).not.toHaveBeenCalled();
  });

  it('after capturing from a completed video, opens the frame returned by the API', async () => {
    const { fixture, api, host } = setup('SystemAdmin', 'video-2');
    const element = host.querySelector('video')!;
    expect(element).not.toBeNull();
    Object.defineProperties(element, {
      readyState: { value: 2 }, videoWidth: { value: 32 },
      videoHeight: { value: 24 }, currentTime: { value: 2.5 },
    });
    const frame: ReviewMedia = { ...image, id: 'f3', parentMediaId: video.id, timestampSeconds: 2.5 };
    api.list.mockReturnValue(of([image, video, frame]));
    api.capture.mockReturnValue(of({ success: true, data: { id: frame.id } }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['jpeg'], { type: 'image/jpeg' })));
    try {
      const capture = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Chụp khung hình');
      capture?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(api.capture).toHaveBeenCalledWith('m1', video.id, expect.any(Blob), 2.5);
      expect(host.querySelector('[data-selected-media-id=f3]')).not.toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('saves a manually drawn normalized box with the defect type on a completed image', () => {
    const { fixture, api, host } = setup('Analyst', 'image-1');
    const manual = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Tạo khiếm khuyết thủ công');
    manual?.click();
    fixture.detectChanges();
    const canvas = host.querySelector<HTMLElement>('[data-review-box-canvas]');
    expect(canvas).not.toBeNull();
    const picture = canvas!.querySelector('img')!;
    Object.defineProperty(picture, 'naturalWidth', { value: 100 });
    vi.spyOn(canvas!, 'getBoundingClientRect').mockReturnValue({ left: 20, top: 30, width: 100, height: 80 } as DOMRect);
    canvas!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 30, clientY: 46 }));
    canvas!.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 60, clientY: 78 }));
    fixture.detectChanges();
    for (const [name, value] of [['assetId', 't1'], ['categoryCode', 'INS'], ['severity', 'Normal']]) {
      const select = host.querySelector<HTMLSelectElement>('select[name=' + name + ']')!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }
    const textarea = host.querySelector('textarea')!;
    textarea.value = 'Vỡ sứ tại vị trí đã khoanh';
    textarea.dispatchEvent(new Event('input'));
    host.querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(api.createManual).toHaveBeenCalledWith('m1', 'image-1', expect.objectContaining({
      categoryCode: 'INS', towerId: 't1',
      boundingBox: JSON.stringify({ x: 0.1, y: 0.2, width: 0.3, height: 0.4 }),
    }));
  });
});
