import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi, ReviewMedia } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

interface CompiledComponentMeta {
  readonly ɵcmp?: {
    readonly styles?: readonly string[];
  };
}

const PRESIGNED_VIDEO_URL =
  'https://uav-minio.duckdns.org/uav-media/clip.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=sig1';

const imgPending = {
  id: 'img-1',
  kind: 'image',
  fileUrl: '/img-1.jpg',
  aiProcessingStatus: 'Completed',
  reviewStatus: 'Pending',
  parentMediaId: null,
  timestampSeconds: null,
  detectedCount: 0,
  towerCode: 'VT-09',
} as ReviewMedia;

const videoPending = {
  id: 'vid-2',
  kind: 'video',
  fileUrl: '/clip.mp4',
  aiProcessingStatus: 'Completed',
  reviewStatus: 'Pending',
  parentMediaId: null,
  timestampSeconds: null,
  detectedCount: 0,
  fileName: 'DJI_0002.mp4',
} as ReviewMedia;

const frameWithAnomalies = {
  id: 'frm-3',
  kind: 'image',
  fileUrl: '/frame-3.jpg',
  aiProcessingStatus: 'Completed',
  reviewStatus: 'HasAnomalies',
  parentMediaId: 'vid-2',
  timestampSeconds: 12,
  detectedCount: 2,
  fileName: 'IMG_0099.jpg',
} as ReviewMedia;

const imgClean: ReviewMedia = {
  id: 'img-4',
  kind: 'image',
  fileUrl: '/img-4.jpg',
  aiProcessingStatus: 'Completed',
  reviewStatus: 'Clean',
  parentMediaId: null,
  timestampSeconds: null,
  detectedCount: 0,
};

const defaultRows: readonly ReviewMedia[] = [imgPending, videoPending, frameWithAnomalies, imgClean];

function setup(options: {
  responses?: (() => ReturnType<MissionMediaReviewApi['list']>)[];
  role?: string;
  data?: Record<string, boolean>;
  mediaId?: string;
} = {}) {
  let callIndex = 0;
  const responses = options.responses ?? [() => of(defaultRows)];
  const api = {
    list: vi.fn(() => {
      const idx = Math.min(callIndex++, responses.length - 1);
      return responses[idx]();
    }),
    markClean: vi.fn(() => of(null)),
    capture: vi.fn(() => of(null)),
    createManual: vi.fn(() => of(null)),
    categories: vi.fn(() => of([])),
  };

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: Auth, useValue: { user: () => ({ role: options.role ?? 'Analyst' }) } },
      { provide: MissionMediaReviewApi, useValue: api },
      {
        provide: AnomalyApi,
        useValue: { getMissionTargets: () => of([]), getMissionSpans: () => of([]) },
      },
      {
        provide: ActivatedRoute,
        useValue: {
          parent: { snapshot: { paramMap: convertToParamMap({ id: 'mission-1' }) } },
          snapshot: {
            data: options.data ?? { embeddedMediaReview: true, mediaCatalog: true },
            paramMap: convertToParamMap({ id: 'mission-1', mediaId: options.mediaId }),
            queryParamMap: convertToParamMap({}),
          },
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(MissionMediaReview);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, api };
}

describe('FE-REQ-245 MissionMediaReview catalog parity & video card preview', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-001 (A1): renders 4 status tabs with counts, roving tabindex, and Arrow/Home/End keyboard navigation', () => {
    const { fixture, host } = setup();
    const tablist = host.querySelector('.review-status-tabs[role="tablist"]');
    expect(tablist).not.toBeNull();

    // Bu 2026-12-20: bỏ tab Tất cả; mặc định mở Chờ thẩm định.
    const tabs = Array.from(tablist!.querySelectorAll<HTMLButtonElement>('button[role="tab"]'));
    expect(tabs).toHaveLength(3);
    expect(tabs.map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Chờ thẩm định 2',
      'Có khiếm khuyết 1',
      'Đạt 1',
    ]);
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(2);

    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('tabindex')).toBe('0');
    expect(tabs.slice(1).every((tab) => tab.getAttribute('aria-selected') === 'false')).toBe(true);
    expect(tabs.slice(1).every((tab) => tab.getAttribute('tabindex') === '-1')).toBe(true);

    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('tabindex')).toBe('0');
    expect(tabs[0].getAttribute('tabindex')).toBe('-1');
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(1);

    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    fixture.detectChanges();
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
    expect(tabs[2].getAttribute('tabindex')).toBe('0');
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(1);

    tabs[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('tabindex')).toBe('0');
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(1);

    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('tabindex')).toBe('0');
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(2);
  });

  it('FR-001 (A1): provides .app-filter-bar controls, client search by towerCode/fileName, clear/refresh, and .app-data-table view', () => {
    const { fixture, host, api } = setup({
      responses: [() => of(defaultRows), () => of(defaultRows)],
    });

    const filterBar = host.querySelector('.app-filter-bar');
    expect(filterBar).not.toBeNull();

    const searchInput = filterBar!.querySelector<HTMLInputElement>('input[type="search"]');
    const kindSelect = filterBar!.querySelector<HTMLSelectElement>('select');
    const segmentedBtns = Array.from(
      filterBar!.querySelectorAll<HTMLButtonElement>('.app-segmented .app-segmented-item'),
    );
    const clearBtn = Array.from(filterBar!.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Xóa lọc',
    );
    const refreshBtn = Array.from(filterBar!.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Làm mới',
    );

    expect(searchInput).not.toBeNull();
    expect(kindSelect).not.toBeNull();
    expect(Array.from(kindSelect!.options).map((o) => o.value)).toEqual(['all', 'video', 'image', 'frame']);
    expect(segmentedBtns.map((b) => b.textContent?.trim())).toEqual(['Lưới', 'Bảng']);
    expect(clearBtn?.disabled).toBe(true);
    expect(refreshBtn).not.toBeNull();

    searchInput!.value = 'VT-09';
    searchInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(clearBtn?.disabled).toBe(false);
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(1);
    expect(host.querySelector('a[data-media-id="img-1"]')).not.toBeNull();

    // Tìm theo tên tệp trong tab đang mở (mặc định Chờ thẩm định).
    searchInput!.value = 'DJI_0002';
    searchInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(1);
    expect(host.querySelector('a[data-media-id="vid-2"]')).not.toBeNull();

    clearBtn!.click();
    fixture.detectChanges();
    expect(searchInput!.value).toBe('');
    expect(clearBtn?.disabled).toBe(true);
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(2);

    kindSelect!.value = 'video';
    kindSelect!.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(clearBtn?.disabled).toBe(false);
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(1);
    expect(host.querySelector('a[data-media-id="vid-2"]')).not.toBeNull();

    clearBtn!.click();
    fixture.detectChanges();
    expect(kindSelect!.value).toBe('all');
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(2);

    refreshBtn!.click();
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);

    const tableBtn = segmentedBtns.find((b) => b.textContent?.trim() === 'Bảng');
    tableBtn!.click();
    fixture.detectChanges();

    const table = host.querySelector('.app-table-card table.app-data-table');
    expect(table).not.toBeNull();
    expect(table!.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(table!.querySelector('td.col-status')).not.toBeNull();
    expect(table!.querySelector('td.col-num')).not.toBeNull();
    expect(table!.querySelector('td.col-action a.app-btn-action')).not.toBeNull();
  });

  it('FR-002 (A2): renders muted metadata-only <video> preview in grid and formats duration mm:ss on loadedmetadata', () => {
    const { fixture, host } = setup();
    expect(host.querySelector('[aria-label="Trình xem tư liệu"]')).toBeNull();

    const video = host.querySelector<HTMLVideoElement>('.media-catalog-card .media-catalog-preview video');
    expect(video).not.toBeNull();
    expect(video!.getAttribute('src')).toBe('/clip.mp4');
    expect(video!.getAttribute('preload')).toBe('metadata');
    expect(video!.hasAttribute('playsinline')).toBe(true);
    expect(video!.muted).toBe(true);
    expect(video!.hasAttribute('controls')).toBe(false);
    expect(video!.hasAttribute('autoplay')).toBe(false);
    expect(host.querySelector('.media-video-duration')).toBeNull();

    Object.defineProperty(video!, 'duration', { configurable: true, value: 75 });
    video!.dispatchEvent(new Event('loadedmetadata'));
    fixture.detectChanges();

    const durationEl = host.querySelector('.media-video-duration');
    expect(durationEl?.textContent?.trim()).toBe('01:15');
  });

  it('FR-002 (A2): removes <video> and shows static Video label when refresh cannot recover (same URL) without blocking catalog', () => {
    const presignedVideo: ReviewMedia = { ...videoPending, fileUrl: PRESIGNED_VIDEO_URL };
    const rows: readonly ReviewMedia[] = [imgPending, presignedVideo];
    const { fixture, host, api } = setup({
      responses: [() => of(rows), () => of(rows)],
    });

    const videoCard = Array.from(host.querySelectorAll('.media-catalog-card')).find((card) =>
      Boolean(card.querySelector('a[data-media-id="vid-2"]')),
    );
    expect(videoCard).toBeTruthy();

    const video = videoCard!.querySelector('video');
    expect(video).not.toBeNull();
    video!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(api.list).toHaveBeenCalledTimes(2);

    // Refresh returned the identical URL: second error cannot recover -> fallback to static "Video".
    const videoAfterRefresh = videoCard!.querySelector('video');
    videoAfterRefresh?.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(videoCard!.querySelector('video')).toBeNull();
    expect(videoCard!.querySelector('.media-catalog-preview')?.textContent?.trim()).toBe('Video');
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(2);
  });

  it('FR-002 (A2) + HC-02: removes <video> and stops refresh on 403 while keeping catalog visible', () => {
    const presignedVideo: ReviewMedia = { ...videoPending, fileUrl: PRESIGNED_VIDEO_URL };
    const rows: readonly ReviewMedia[] = [imgPending, presignedVideo];
    const { fixture, host, api } = setup({
      responses: [
        () => of(rows),
        () => throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })),
      ],
    });

    const videoCard = Array.from(host.querySelectorAll('.media-catalog-card')).find((card) =>
      Boolean(card.querySelector('a[data-media-id="vid-2"]')),
    );
    expect(videoCard).toBeTruthy();

    const video = videoCard!.querySelector('video');
    expect(video).not.toBeNull();
    video!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(api.list).toHaveBeenCalledTimes(2);
    expect(videoCard!.querySelector('video')).toBeNull();
    expect(videoCard!.querySelector('.media-catalog-preview')?.textContent?.trim()).toBe('Video');
    expect(host.querySelectorAll('.media-catalog-card')).toHaveLength(2);
  });

  it.each([401, 403, 404, 500])('HC-02: surfaces [role="alert"] and never empty-list text on HTTP %i', (status) => {
    const { host } = setup({
      responses: [() => throwError(() => new HttpErrorResponse({ status, error: { message: `Fail ${status}` } }))],
    });

    const alert = host.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain(`HTTP ${status}`);
    expect(host.textContent).not.toContain('Chưa có tệp khảo sát');
  });

  it('HC-04: hides all [data-review-action] controls for Manager in catalog and per-file views', () => {
    const catalog = setup({ role: 'Manager' });
    expect(catalog.host.querySelector('[data-review-action]')).toBeNull();

    const fileView = setup({ role: 'Manager', data: { mediaReviewFile: true }, mediaId: 'img-1' });
    expect(fileView.host.querySelector('[data-review-action]')).toBeNull();
  });

  it('FR-005 + HC-03: uses :focus:not(:focus-visible) on .review-status-tabs and avoids var(--font-mono) on .media-number', () => {
    const styles = ((MissionMediaReview as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).toMatch(/\.review-status-tabs[^}]*:focus:not\(:focus-visible\)/);
    expect(styles).toMatch(/\.review-status-tabs[^}]*:focus-visible/);
    expect(styles).not.toMatch(/\.media-number(?:\[_ngcontent-[^\]]+\])?\s*\{[^}]*var\(--font-mono\)/);
  });
});
