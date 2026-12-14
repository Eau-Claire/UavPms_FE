import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { MissionDetail } from '../../../missions/pages/mission-detail/mission-detail';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi, ReviewMedia } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

interface CompiledComponentMeta {
  readonly ɵcmp?: {
    readonly styles?: readonly string[];
  };
}

describe('FE-REQ-247 FR-004 / HC-03 fixed-size media card preview frames', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-004: clips .media-catalog-preview and anchors child img/video with position: absolute; inset: 0; object-fit: cover', () => {
    const styles = ((MissionMediaReview as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).toMatch(/\.media-catalog-preview[^{]*\{[^}]*position:\s*relative[^}]*overflow:\s*hidden/s);
    expect(styles).toMatch(/\.media-catalog-preview[^{]*img[^{]*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*width:\s*100%[^}]*height:\s*100%[^}]*object-fit:\s*cover/s);
    expect(styles).toMatch(/\.media-catalog-preview[^{]*video[^{]*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*width:\s*100%[^}]*height:\s*100%[^}]*object-fit:\s*cover/s);
  });

  it('FR-004: clips .preview-media-visual and .defect-image in MissionDetail and anchors child img/video with inset: 0 and object-fit: cover', () => {
    const styles = ((MissionDetail as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).toMatch(/\.preview-media-visual[^{]*\{[^}]*overflow:\s*hidden/s);
    expect(styles).toMatch(/\.defect-image[^{]*\{[^}]*overflow:\s*hidden/s);
    expect(styles).toMatch(/\.preview-media-visual[^{]*img[^{]*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*width:\s*100%[^}]*height:\s*100%[^}]*object-fit:\s*cover/s);
    expect(styles).toMatch(/\.defect-image[^{]*img[^{]*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*width:\s*100%[^}]*height:\s*100%[^}]*object-fit:\s*cover/s);
  });

  it('HC-03: preserves video duration badge and broken image fallback inside MissionMediaReview catalog', () => {
    const rows: readonly ReviewMedia[] = [
      {
        id: 'img-1',
        kind: 'image',
        fileUrl: '/portrait-image.jpg',
        aiProcessingStatus: 'Completed',
        reviewStatus: 'Pending',
        parentMediaId: null,
        timestampSeconds: null,
        detectedCount: 0,
        towerCode: 'VT-01',
      },
      {
        id: 'vid-1',
        kind: 'video',
        fileUrl: '/clip.mp4',
        aiProcessingStatus: 'Completed',
        reviewStatus: 'Pending',
        parentMediaId: null,
        timestampSeconds: null,
        detectedCount: 0,
      },
    ];

    TestBed.configureTestingModule({
      imports: [MissionMediaReview],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            parent: { snapshot: { paramMap: convertToParamMap({ id: 'm-1' }) } },
            snapshot: {
              data: { embeddedMediaReview: true, mediaCatalog: true },
              paramMap: convertToParamMap({ id: 'm-1' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'Analyst' }) } },
        {
          provide: MissionMediaReviewApi,
          useValue: {
            list: vi.fn(() => of(rows)),
            markClean: vi.fn(() => of(null)),
            capture: vi.fn(() => of(null)),
            createManual: vi.fn(() => of(null)),
            categories: vi.fn(() => of([])),
          },
        },
        { provide: AnomalyApi, useValue: { getMissionTargets: () => of([]), getMissionSpans: () => of([]) } },
      ],
    });

    const fixture = TestBed.createComponent(MissionMediaReview);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const video = host.querySelector<HTMLVideoElement>('.media-catalog-preview video');
    expect(video).not.toBeNull();
    Object.defineProperty(video!, 'duration', { configurable: true, value: 75 });
    video!.dispatchEvent(new Event('loadedmetadata'));
    fixture.detectChanges();

    expect(host.querySelector('.media-video-duration')?.textContent?.trim()).toBe('01:15');
    const img = host.querySelector<HTMLImageElement>('.media-catalog-preview img');
    expect(img).not.toBeNull();
    img!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(host.querySelector('.media-catalog-preview')?.textContent).toContain('Chưa có ảnh xem trước');
  });
});
