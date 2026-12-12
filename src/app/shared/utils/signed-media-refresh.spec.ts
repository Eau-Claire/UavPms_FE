import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import { trustedMediaUrl } from './trusted-media-url';
import {
  SignedMediaRefreshGuard,
  captureVideoResumeState,
  isAuthDeniedStatus,
  isPresignedMediaUrl,
  restoreVideoResumeState,
} from './signed-media-refresh';

describe('FE-REQ-224 signed media refresh helpers', () => {
  it('FR-001 preserves AWS SigV4 query parameters in trustedMediaUrl and detects presigned URLs accurately', () => {
    const signed =
      'https://uav-minio.duckdns.org/uav-media/2026/12/flight.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=deadbeef';
    expect(trustedMediaUrl(signed)).toBe(signed);
    expect(isPresignedMediaUrl(signed)).toBe(true);
    expect(isPresignedMediaUrl('/images/defect-preview-frame.png')).toBe(false);
    expect(isPresignedMediaUrl('blob:http://localhost:5173/abc')).toBe(false);
    expect(isPresignedMediaUrl(null)).toBe(false);
  });

  it('FR-002 enforces single-flight and max 1 retry per expired URL, resetting when a fresh URL arrives', () => {
    const guard = new SignedMediaRefreshGuard();
    const urlV1 = 'https://uav-minio.duckdns.org/uav-media/a.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=s1';
    const urlV2 = 'https://uav-minio.duckdns.org/uav-media/a.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=s2';

    expect(guard.beginRefresh('media-1', urlV1)).toBe(true);
    // In-flight guard blocks concurrent duplicate refresh
    expect(guard.beginRefresh('media-1', urlV1)).toBe(false);
    guard.completeRefresh('media-1');

    // Same broken URL cannot loop infinitely
    expect(guard.beginRefresh('media-1', urlV1)).toBe(false);

    // Distinct fresh URL gets its own single retry budget
    expect(guard.beginRefresh('media-1', urlV2)).toBe(true);
    guard.completeRefresh('media-1');
  });

  it('FR-004 identifies 401/403 responses and halts all future retries once marked denied', () => {
    expect(isAuthDeniedStatus(new HttpErrorResponse({ status: 401 }))).toBe(true);
    expect(isAuthDeniedStatus(new HttpErrorResponse({ status: 403 }))).toBe(true);
    expect(isAuthDeniedStatus({ status: 403 })).toBe(true);
    expect(isAuthDeniedStatus(new HttpErrorResponse({ status: 404 }))).toBe(false);

    const guard = new SignedMediaRefreshGuard();
    guard.markDenied();
    expect(guard.denied).toBe(true);
    expect(
      guard.beginRefresh('media-1', 'https://uav-minio.duckdns.org/uav-media/a.jpg?X-Amz-Signature=s3'),
    ).toBe(false);
  });

  it('FR-003 captures currentTime + playing state and restores clamped seek position on loadedmetadata', () => {
    const video = document.createElement('video');
    let time = 24.5;
    Object.defineProperties(video, {
      currentTime: {
        configurable: true,
        get: () => time,
        set: (v: number) => {
          time = v;
        },
      },
      duration: { configurable: true, value: 60 },
      paused: { configurable: true, value: false },
    });
    const playSpy = vi.spyOn(video, 'play').mockResolvedValue(undefined);

    const saved = captureVideoResumeState(video);
    expect(saved).toEqual({ currentTime: 24.5, wasPlaying: true });

    time = 0;
    restoreVideoResumeState(video, saved);
    expect(time).toBe(24.5);
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Pause mode restores seek without auto-play and clamps past duration
    const playSpy2 = vi.fn().mockResolvedValue(undefined);
    const pausedVideo = document.createElement('video');
    let pausedTime = 0;
    Object.defineProperties(pausedVideo, {
      currentTime: {
        configurable: true,
        get: () => pausedTime,
        set: (v: number) => {
          pausedTime = v;
        },
      },
      duration: { configurable: true, value: 15 },
      paused: { configurable: true, value: true },
      play: { configurable: true, value: playSpy2 },
    });
    restoreVideoResumeState(pausedVideo, { currentTime: 30, wasPlaying: false });
    expect(pausedTime).toBe(15);
    expect(playSpy2).not.toHaveBeenCalled();
  });
});
