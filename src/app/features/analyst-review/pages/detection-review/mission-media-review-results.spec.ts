import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { MissionMediaReview } from './mission-media-review';

describe('Mission media result links', () => {
  it('opens the exact thẩm định result of the chosen media using BE identifiers', async () => {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { user: () => ({ role: 'Analyst' }) } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ missionId: 'm1' }) } } },
    ] });
    const fixture = TestBed.createComponent(MissionMediaReview);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((request) => request.url.endsWith('/inspections/mission/m1')).flush({
      success: true,
      data: [
        { id: 'photo', mediaType: 'Image', detectedAnomalies: [
          { id: 'anomaly-photo', defectType: 'BIRD_NEST', categoryName: 'Tổ chim' },
          { defectType: 'NO_ID' },
        ] },
        { id: 'clip', mediaType: 'Video', detectedAnomalies: [{ id: 'anomaly-video', defectType: 'FOREIGN_OBJECT' }] },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const links = () => Array.from(host.querySelectorAll<HTMLAnchorElement>('.media-result-links a'));
    const href = (link: HTMLAnchorElement) => new URL(link.href);
    expect(links().map(t => t.textContent?.trim())).toEqual(['Tổ chim']);
    expect(links()[0].getAttribute('title')).toContain('BIRD_NEST');
    expect(href(links()[0]).pathname).toBe('/ai-review/anomaly-photo');
    expect(href(links()[0]).searchParams.get('returnUrl')).toBe('/ai-review/mission/m1?mediaId=photo');
    host.querySelector<HTMLButtonElement>('[data-media-id="clip"]')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(links()).toHaveLength(1);
    expect(href(links()[0]).pathname).toBe('/ai-review/anomaly-video');
    http.verify();
  });
});
