import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

describe('FE-REQ-205 detection-review media workspace', () => {
  function setup(role = 'Analyst') {
    const rows = [
      { id: 'a1', kind: 'image', aiProcessingStatus: 'Failed', reviewStatus: 'Pending', detectedCount: 0 },
      { id: 'v1', kind: 'video', fileUrl: '/sample.mp4', reviewStatus: 'Pending', detectedCount: 0 },
      { id: 'f1', kind: 'image', parentMediaId: 'v1', timestampSeconds: 4.25, reviewStatus: 'Pending' },
    ];
    const api = {
      list: vi.fn(() => of(rows)),
      markClean: vi.fn(() => of(null)),
      capture: vi.fn(() => of(null)),
      createManual: vi.fn(() => of(null)),
      categories: vi.fn(() => of([{ code: 'INS', name: 'Vỡ sứ' }])),
    };
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ missionId: 'm1' }) } } },
      { provide: Auth, useValue: { user: () => ({ role }) } },
      { provide: MissionMediaReviewApi, useValue: api },
      { provide: AnomalyApi, useValue: { getMissionTargets: () => of([{ towerId: 't1', towerCode: 'C1' }]), getMissionSpans: () => of([{ spanId: 's1', spanCode: 'K1' }]) } },
    ] });
    const fixture = TestBed.createComponent(MissionMediaReview);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = (label: string) => Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === label);
    return { fixture, host, button, api };
  }

  it('FR-001 shows an image with zero defects and its independent AI/review labels; lists captured frames', () => {
    const { host } = setup();
    expect(host.querySelectorAll('[data-media-id]')).toHaveLength(3);
    const image = host.querySelector('[data-selected-media-id=a1]');
    expect(image?.textContent).toContain('0 khiếm khuyết');
    expect(image?.textContent).toContain('AI thất bại');
    expect(image?.textContent).toContain('Chờ thẩm định');
    expect(host.querySelector('[data-media-id=f1]')?.textContent).toContain('Khung hình đã chụp');
  });

  it.each(['Analyst', 'SystemAdmin'])('FR-002 allows %s to mark clean and refresh the list', (role) => {
    const { button, api } = setup(role);
    expect(button('Đánh dấu đạt')).toBeDefined();
    button('Đánh dấu đạt')?.click();
    expect(api.markClean).toHaveBeenCalledWith('m1', 'a1');
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('FR-002 hides all writes for a Manager', () => {
    const { host } = setup('Manager');
    expect(host.querySelectorAll('[data-media-id]')).toHaveLength(3);
    expect(host.querySelectorAll('[data-review-action]')).toHaveLength(0);
  });

  it('FR-003 reports unready video and a tainted canvas without submitting either', async () => {
    const { host, fixture, api } = setup();
    host.querySelector<HTMLButtonElement>('[data-media-id=v1]')!.click();
    fixture.detectChanges();
    const row = host.querySelector('.media-viewer')!;
    const video = row.querySelector('video')!;
    const capture = Array.from(row.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Chụp khung hình')!;
    capture.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.textContent).toContain('Video chưa sẵn sàng');
    Object.defineProperties(video, { readyState: { value: 2 }, videoWidth: { value: 32 }, videoHeight: { value: 24 }, currentTime: { value: 4.25 } });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(() => { throw new DOMException('Tainted', 'SecurityError'); });
    try {
      capture.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(host.textContent).toContain('CORS');
      expect(api.capture).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('FR-003 captures JPEG 0.92 and shows the server error from the POST', async () => {
    const { host, fixture, api } = setup();
    api.capture.mockImplementation(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    host.querySelector<HTMLButtonElement>('[data-media-id=v1]')!.click();
    fixture.detectChanges();
    const row = host.querySelector('.media-viewer')!;
    const video = row.querySelector('video')!;
    Object.defineProperties(video, { readyState: { value: 2 }, videoWidth: { value: 32 }, videoHeight: { value: 24 }, currentTime: { value: 4.25 } });
    const jpeg = new Blob(['jpeg'], { type: 'image/jpeg' });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    const encode = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(jpeg));
    try {
      Array.from(row.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Chụp khung hình')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(encode).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92);
      expect(api.capture).toHaveBeenCalledWith('m1', 'v1', jpeg, 4.25);
      expect(host.querySelector('[role=alert]')?.textContent).toContain('500');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('FR-004 submits one span and the selected category after switching away from tower', () => {
    const { host, fixture, button, api } = setup();
    button('Tạo khiếm khuyết thủ công')?.click();
    fixture.detectChanges();
    const select = (name: string, val: string) => {
      const control = host.querySelector<HTMLSelectElement>('select[name=' + name + ']')!;
      control.value = val;
      control.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    select('assetId', 't1');
    select('assetType', 'Span');
    select('assetId', 's1');
    select('categoryCode', 'INS');
    select('severity', 'Normal');
    const desc = host.querySelector<HTMLTextAreaElement>('textarea[name=description]')!;
    desc.value = 'Phát hiện vỡ sứ';
    desc.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    host.querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(api.createManual).toHaveBeenCalledWith('m1', 'a1', { targetAssetType: 'Span', spanId: 's1', categoryCode: 'INS', severity: 'Normal', description: 'Phát hiện vỡ sứ' });
  });
});
