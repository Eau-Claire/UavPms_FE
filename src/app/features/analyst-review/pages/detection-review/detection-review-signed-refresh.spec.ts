import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import {
  AimOutline,
  DownOutline,
  EnvironmentOutline,
  LoadingOutline,
  SearchOutline,
  WarningOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem, normalizeAnomalyItem } from '../../data-access/anomaly-api';
import { DetectionReview } from './detection-review';

describe('FE-REQ-224 detection-review signed media refresh & FR-004 UI errors', () => {
  const vidSig1 =
    'https://uav-minio.duckdns.org/uav-media/vid.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=s1';
  const vidSig2 =
    'https://uav-minio.duckdns.org/uav-media/vid.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=s2';

  function itemWithVideo(videoUrl: string): AnomalyItem {
    return normalizeAnomalyItem({
      id: 'anomaly-1',
      categoryName: 'Sứ nứt',
      missionCode: 'MS-224',
      validationStatus: 'Confirmed',
      mediaUrls: [{ id: 'm-1', mediaType: 'video', url: videoUrl }],
    });
  }

  function setup(responses: (() => Observable<AnomalyItem | null>)[]) {
    let idx = 0;
    const api = {
      getAnomalyById: vi.fn(() => responses[Math.min(idx++, responses.length - 1)]()),
      listPending: vi.fn(() => of({ items: [] })),
      validate: vi.fn(() => of(undefined)),
      getMissionTargets: vi.fn(() => of([])),
      assignTower: vi.fn(),
    };
    const toast = {
      error: vi.fn(),
      success: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [DetectionReview],
      providers: [
        provideRouter([]),
        provideNzIcons([AimOutline, DownOutline, EnvironmentOutline, LoadingOutline, SearchOutline, WarningOutline]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'anomaly-1' })),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        { provide: Auth, useValue: { user: signal({ role: 'Analyst' }) } },
        { provide: ToastService, useValue: toast },
        { provide: ActiveLearningGateway, useValue: { enabled: true, statusFor: () => null } },
        { provide: AnomalyApi, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(DetectionReview);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement, api, toast };
  }

  it('FR-002 & FR-003 refreshes expired video URL once and restores currentTime on loadedmetadata', async () => {
    const { fixture, host, api } = setup([
      () => of(itemWithVideo(vidSig1)),
      () => of(itemWithVideo(vidSig2)),
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const video = () => host.querySelector<HTMLVideoElement>('video.review-video-player')!;
    expect(video().getAttribute('src')).toBe(vidSig1);

    Object.defineProperty(video(), 'duration', { value: 20, configurable: true });
    Object.defineProperty(video(), 'paused', { value: true, configurable: true });
    video().currentTime = 3.5;

    video().dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getAnomalyById).toHaveBeenCalledTimes(2);
    expect(video().getAttribute('src')).toBe(vidSig2);

    Object.defineProperty(video(), 'duration', { value: 20, configurable: true });
    video().dispatchEvent(new Event('loadedmetadata'));
    expect(video().currentTime).toBeCloseTo(3.5, 2);
  });

  it.each([401, 403])(
    'FR-004 displays alert banner + toast and permanently halts retries when refresh returns %i',
    async (status) => {
      const { fixture, host, api, toast } = setup([
        () => of(itemWithVideo(vidSig1)),
        () => throwError(() => new HttpErrorResponse({ status })),
      ]);
      await fixture.whenStable();
      fixture.detectChanges();

      const video = host.querySelector<HTMLVideoElement>('video.review-video-player')!;
      video.dispatchEvent(new Event('error'));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api.getAnomalyById).toHaveBeenCalledTimes(2);
      const alert = host.querySelector<HTMLElement>('.review-error-banner[role="alert"]');
      expect(alert).toBeTruthy();
      expect((alert?.textContent ?? '').trim().length).toBeGreaterThan(0);
      expect(toast.error).toHaveBeenCalledOnce();

      video.dispatchEvent(new Event('error'));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(api.getAnomalyById).toHaveBeenCalledTimes(2);
    },
  );
});
