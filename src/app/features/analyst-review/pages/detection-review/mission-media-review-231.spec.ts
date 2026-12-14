import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../../../../app.routes';
import { Auth } from '../../../../core/auth/auth';
import { MissionMediaReviewApi, ReviewMedia } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

const photo: ReviewMedia = {
  id: 'photo-1', kind: 'image', fileUrl: '/photo.jpg', aiProcessingStatus: 'Completed',
  reviewStatus: 'Pending', parentMediaId: null, timestampSeconds: null, detectedCount: 0,
};
const video: ReviewMedia = { ...photo, id: 'video-2', kind: 'video', fileUrl: '/clip.mp4' };

function setup(data: Record<string, boolean>, role = 'Analyst', mediaId?: string) {
  const parent = { snapshot: { paramMap: convertToParamMap({ id: 'mission-1' }) } };
  const api = { list: vi.fn(() => of([photo, video])), capture: vi.fn(), createManual: vi.fn() };
  TestBed.configureTestingModule({ providers: [
    provideRouter([]),
    { provide: Auth, useValue: { user: () => ({ role }) } },
    { provide: MissionMediaReviewApi, useValue: api },
    { provide: ActivatedRoute, useValue: {
      parent,
      snapshot: { data, paramMap: convertToParamMap({ id: 'mission-1', mediaId }), queryParamMap: convertToParamMap({}) },
    } },
  ] });
  const fixture = TestBed.createComponent(MissionMediaReview);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, api };
}

describe('FE-REQ-231 catalog and per-file review', () => {
  it('registers the catalog and a guarded standalone per-file route', () => {
    const shell = routes.find((route) => route.path === '' && route.children);
    const mission = shell?.children?.find((route) => route.path === 'missions/:id');
    const catalog = mission?.children?.find((route) => route.path === 'media-review');
    const file = shell?.children?.find((route) => route.path === 'missions/:id/media-review/:mediaId');
    expect(catalog?.data?.['mediaCatalog']).toBe(true);
    expect(file?.canActivate?.length).toBeGreaterThan(0);
    expect(file?.canDeactivate?.length).toBeGreaterThan(0);
  });

  it('starts in a grid, switches to a table and links exact IDs without mounting a player', () => {
    const { fixture, host } = setup({ embeddedMediaReview: true, mediaCatalog: true });
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(2);
    expect(host.querySelector('[aria-label="Trình xem tư liệu"], video[controls]')).toBeNull();
    const link = host.querySelector<HTMLAnchorElement>('a[data-media-id="video-2"]');
    expect(link?.getAttribute('href')).toBe('/missions/mission-1/media-review/video-2');
    Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Bảng')?.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('table tbody tr')).toHaveLength(2);
    expect(host.querySelector('.media-catalog-card')).toBeNull();
  });

  it('opens the exact video with manual actions and a link back to the catalog', () => {
    const { host, api } = setup({ mediaReviewFile: true }, 'Analyst', 'video-2');
    expect(api.list).toHaveBeenCalledWith('mission-1');
    expect(host.querySelector('[data-selected-media-id="video-2"]')).not.toBeNull();
    expect(host.textContent).toContain('Chụp khung hình');
    expect(host.querySelector('a[data-back-to-media]')?.getAttribute('href')).toBe('/missions/mission-1/media-review');
  });

  it('does not open another file for a bad ID', () => {
    const { host } = setup({ mediaReviewFile: true }, 'Analyst', 'missing');
    expect(host.querySelector('[data-selected-media-id]')).toBeNull();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Không tìm thấy tệp');
  });

  it('keeps the dedicated video page read-only for Manager', () => {
    const { host, api } = setup({ mediaReviewFile: true }, 'Manager', 'video-2');
    expect(host.querySelector('video')).not.toBeNull();
    expect(host.querySelector('[data-review-action]')).toBeNull();
    expect(api.capture).not.toHaveBeenCalled();
  });
});
