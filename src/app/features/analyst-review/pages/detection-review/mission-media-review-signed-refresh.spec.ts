import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi, ReviewMedia } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

describe('FE-REQ-224 mission-media-review signed URL refresh & video resume', () => {
  const vidSig1 =
    'https://uav-minio.duckdns.org/uav-media/vid.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=sig1';
  const vidSig2 =
    'https://uav-minio.duckdns.org/uav-media/vid.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=sig2';
  const imgSig1 =
    'https://uav-minio.duckdns.org/uav-media/img.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=img1';
  const imgSig2 =
    'https://uav-minio.duckdns.org/uav-media/img.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=img2';

  function setup(responses: Array<() => ReturnType<MissionMediaReviewApi['list']>>) {
    let callIdx = 0;
    const api = {
      list: vi.fn(() => {
        const idx = Math.min(callIdx++, responses.length - 1);
        return responses[idx]();
      }),
      markClean: vi.fn(() => of(null)),
      capture: vi.fn(() => of(null)),
      createManual: vi.fn(() => of(null)),
      categories: vi.fn(() => of([])),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ missionId: 'm1' }) } } },
        { provide: Auth, useValue: { user: () => ({ role: 'Analyst' }) } },
        { provide: MissionMediaReviewApi, useValue: api },
        {
          provide: AnomalyApi,
          useValue: { getMissionTargets: () => of([]), getMissionSpans: () => of([]) },
        },
      ],
    });

    const fixture = TestBed.createComponent(MissionMediaReview);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return { fixture, host, api };
  }

  it('FR-001..003 refreshes expired video URL once via GET and restores seek position & play state on loadedmetadata', () => {
    const initialRows: readonly ReviewMedia[] = [
      { id: 'v1', kind: 'video', fileUrl: vidSig1, aiProcessingStatus: 'Completed', reviewStatus: 'Pending', parentMediaId: null, timestampSeconds: null, detectedCount: 0 },
    ];
    const refreshedRows: readonly ReviewMedia[] = [
      { id: 'v1', kind: 'video', fileUrl: vidSig2, aiProcessingStatus: 'Completed', reviewStatus: 'Pending', parentMediaId: null, timestampSeconds: null, detectedCount: 0 },
    ];
    const { fixture, host, api } = setup([() => of(initialRows), () => of(refreshedRows)]);

    const video = host.querySelector('video')!;
    expect(video.getAttribute('src')).toBe(vidSig1);

    let time = 18.5;
    Object.defineProperties(video, {
      currentTime: {
        configurable: true,
        get: () => time,
        set: (v: number) => {
          time = v;
        },
      },
      duration: { configurable: true, value: 90 },
      paused: { configurable: true, value: false },
    });
    const playSpy = vi.spyOn(video, 'play').mockResolvedValue(undefined);

    video.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(api.list).toHaveBeenCalledTimes(2);
    expect(video.getAttribute('src')).toBe(vidSig2);

    // Simulate browser resetting currentTime upon src change, then loadedmetadata firing
    time = 0;
    video.dispatchEvent(new Event('loadedmetadata'));
    fixture.detectChanges();

    expect(time).toBe(18.5);
    expect(playSpy).toHaveBeenCalled();
  });

  it('FR-002 caps retry at 1 when URL did not change and refreshes expired image URL once', () => {
    const rows1: readonly ReviewMedia[] = [
      { id: 'i1', kind: 'image', fileUrl: imgSig1, aiProcessingStatus: 'Completed', reviewStatus: 'Pending', parentMediaId: null, timestampSeconds: null, detectedCount: 0 },
    ];
    const rows2: readonly ReviewMedia[] = [
      { id: 'i1', kind: 'image', fileUrl: imgSig2, aiProcessingStatus: 'Completed', reviewStatus: 'Pending', parentMediaId: null, timestampSeconds: null, detectedCount: 0 },
    ];
    const { fixture, host, api } = setup([() => of(rows1), () => of(rows2)]);

    const img = host.querySelector<HTMLImageElement>('.media-stage img')!;
    expect(img.getAttribute('src')).toBe(imgSig1);

    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(img.getAttribute('src')).toBe(imgSig2);

    // Second error on new URL tries once more if refresh is allowed? Wait: if same call array repeats rows2 -> imgSig2 stays unchanged -> capped!
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(3);

    // Subsequent error with SAME unchanged imgSig2 MUST NOT loop
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(3);
  });

  it('FR-004 halts retries immediately and surfaces error when refresh GET returns 403', () => {
    const initialRows: readonly ReviewMedia[] = [
      { id: 'v1', kind: 'video', fileUrl: vidSig1, aiProcessingStatus: 'Completed', reviewStatus: 'Pending', parentMediaId: null, timestampSeconds: null, detectedCount: 0 },
    ];
    const { fixture, host, api } = setup([
      () => of(initialRows),
      () => throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })),
    ]);

    const video = host.querySelector('video')!;
    video.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('HTTP 403');

    // Further error events after 403 MUST NOT trigger another GET
    video.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);
  });
});
