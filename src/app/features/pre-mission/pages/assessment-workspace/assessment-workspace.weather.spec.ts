import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { normalizeAssessment, PreMissionApi } from '../../data-access/pre-mission-api';
import { AssessmentWorkspace } from './assessment-workspace';

const ID = '11111111-1111-4111-8111-111111111111';

const readyDto = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  assessmentCode: 'PMA-W-01',
  regionId: '',
  regionName: 'Khu vực thử nghiệm',
  status: 'Ready',
  validUntil: '2099-01-01T00:00:00Z',
  site: { status: 'PASS' },
  personnel: { status: 'PASS' },
  uav: { status: 'PASS' },
  technical: { status: 'PASS' },
  ...extra,
});

function setup() {
  const api = {
    get: vi.fn(() => of(normalizeAssessment(readyDto()))),
    getRegionTowers: vi.fn(() => of([])),
    reEvaluate: vi.fn(() => of(normalizeAssessment(readyDto({ weather: { isSafe: true, windSpeedMs: 3 } })))),
  };
  TestBed.configureTestingModule({
    imports: [AssessmentWorkspace],
    providers: [
      provideRouter([]),
      { provide: PreMissionApi, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: ID }), queryParamMap: convertToParamMap({}) } } },
      { provide: Auth, useValue: { user: signal({ id: 'm1', email: 'm@syn.local', fullName: 'Manager', role: 'Manager', mustChangePassword: false }) } },
      { provide: NotificationsRealtime, useValue: { assessmentEvents$: new Subject(), joinAssessment: vi.fn(), leaveAssessment: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(AssessmentWorkspace);
  fixture.detectChanges();
  return { fixture, api };
}

describe('AssessmentWorkspace weather Fail-Closed', () => {
  it('shows "Chưa đạt" and hides create-mission when BE returns no weather', () => {
    const { fixture } = setup();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.tab-status.is-fail')?.textContent).toContain('Chưa đạt');
    expect(root.textContent).not.toContain('Tạo nhiệm vụ bay');
    expect(root.querySelector('[data-testid="weather-block-note"]')).not.toBeNull();
  });

  it('shows the METEO_FORECAST FAIL row on the site tab', () => {
    const { fixture } = setup();
    (fixture.componentInstance as unknown as { setTab(tab: string): void }).setTab('site');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="weather-missing-warning"]')).not.toBeNull();
    expect(root.textContent).toContain('Dự báo thời tiết khung giờ bay');
  });

  it('unlocks create-mission after re-evaluate returns a safe forecast', () => {
    const { fixture, api } = setup();
    (fixture.componentInstance as unknown as { reevaluate(): void }).reevaluate();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(api.reEvaluate).toHaveBeenCalled();
    expect(root.querySelector('.tab-status.is-pass')?.textContent).toContain('Đạt');
    expect(root.textContent).toContain('Tạo nhiệm vụ bay');
  });

  const v21Findings = (peak: number | null, reason: string | null) =>
    JSON.stringify({
      weather: {
        source: 'Open-Meteo',
        windowStartUtc: '2026-11-30T09:07:00Z',
        windowEndUtc: '2026-12-03T12:07:00Z',
        forecastTimeUtc: '2026-12-03T08:00:00+00:00',
        peakWindMetersPerSecond: peak,
        limitMetersPerSecond: 12,
        reason,
      },
    });

  it('renders BE v2.1 findings.weather as Đạt and unlocks create-mission', () => {
    const { fixture, api } = setup();
    api.get.mockReturnValue(of(normalizeAssessment(readyDto({ findings: v21Findings(4.23, null) }))));
    const fresh = TestBed.createComponent(AssessmentWorkspace);
    fresh.detectChanges();
    (fresh.componentInstance as unknown as { setTab(tab: string): void }).setTab('site');
    fresh.detectChanges();
    const root = fresh.nativeElement as HTMLElement;
    expect(root.textContent).toContain('4.23 m/s');
    expect(root.textContent).toContain('≤ 12 m/s');
    expect(root.querySelector('.tab-status.is-pass')?.textContent).toContain('Đạt');
    expect(root.textContent).toContain('Tạo nhiệm vụ bay');
    expect(root.textContent).not.toContain('Nguồn & Đối chiếu');
    expect(fixture).toBeTruthy();
  });

  it.each([
    ['above the limit', 13.5, null],
    ['BE error reason', null, 'Không thể lấy dữ liệu thời tiết'],
  ])('keeps create-mission locked for v2.1 weather %s', (_label, peak, reason) => {
    const { api } = setup();
    api.get.mockReturnValue(of(normalizeAssessment(readyDto({ findings: v21Findings(peak, reason) }))));
    const fresh = TestBed.createComponent(AssessmentWorkspace);
    fresh.detectChanges();
    (fresh.componentInstance as unknown as { setTab(tab: string): void }).setTab('site');
    fresh.detectChanges();
    const root = fresh.nativeElement as HTMLElement;
    expect(root.querySelector('.tab-status.is-fail')?.textContent).toContain('Chưa đạt');
    expect(root.textContent).not.toContain('Tạo nhiệm vụ bay');
    if (reason) expect(root.textContent).toContain(reason);
  });
});
