import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyApi, normalizeAnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { AnalystMediaApi } from '../../data-access/analyst-media-api';
import { OperationsDashboardApi } from '../../data-access/operations-dashboard-api';
import { AnalystHome } from './analyst-home';

const item = (id: string, validationStatus: string, isEmergency = false, day = 1, categoryCode = 'NEST') =>
  normalizeAnomalyItem({ id, validationStatus, isEmergency, createdAt: `2026-12-0${day}T00:00:00Z`, categoryCode, categoryName: categoryCode, analysisRunId: 'ai-run', aiSource: 'YOLO' });
const pending = [item('ordinary', 'Pending'), item('emergency-recent', 'InReview', true, 3)];
const first = { items: pending, pageIndex: 1, pageSize: 2, totalPages: 2, totalCount: 4 };
const second = { ...first, items: [item('emergency-old', 'Pending', true), item('emergency-middle', 'Pending', true, 2)], pageIndex: 2 };

async function setup(failPending = false, emptyReviewed = false) {
  const listPending = vi.fn(({ pageIndex }: { pageIndex: number }) => pageIndex === 2 && failPending
    ? throwError(() => ({ status: 500 })) : of(pageIndex === 1 ? first : second));
  const cohorts = {
    Confirmed: [item('c', 'Confirmed'), item('not-reviewed', 'Pending')],
    Resolved: [item('r', 'Resolved')],
    Rejected: [item('x', 'Rejected', false, 1, 'WIRE')],
  };
  const listReviewed = vi.fn((status: string) => {
    const items = emptyReviewed ? [] : cohorts[status as keyof typeof cohorts] ?? [];
    return of({ items, pageIndex: 1, pageSize: 100, totalPages: items.length ? 1 : 0, totalCount: items.length });
  });
  await TestBed.configureTestingModule({
    imports: [AnalystHome],
    providers: [
      provideRouter([]),
      { provide: AnomalyApi, useValue: { listPending, listReviewed } },
      { provide: AnalystMediaApi, useValue: { list: () => of([]) } },
      { provide: OperationsDashboardApi, useValue: { all: () => of([]) } },
      { provide: FIELD_MISSIONS_API, useValue: { my: () => of([]) } },
      { provide: Auth, useValue: { user: signal({ id: 'me', fullName: 'Phân tích', role: 'Analyst' }) } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(AnalystHome);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return { el, listPending, listReviewed, metric: (key: string) => el.querySelector(`[data-unified-kpi="${key}"]`)?.textContent };
}

describe('FE-REQ-218 Analyst dashboard', () => {
  it('counts and sorts the entire pending cohort, then links to the first emergency', async () => {
    const { el, listPending, metric } = await setup();
    expect(listPending).toHaveBeenCalledWith(expect.objectContaining({ pageIndex: 2 }));
    expect(el.querySelector('[data-unified-chart="pending-severity"]')?.textContent).toContain('4');
    expect(metric('emergency')).toMatch(/3/);
    const queue = el.querySelector('[role="tabpanel"]');
    expect([...queue?.querySelectorAll('tbody a.app-btn-action') ?? []].map((link) => link.getAttribute('href'))).toEqual([
      '/ai-review/emergency-old', '/ai-review/emergency-middle', '/ai-review/emergency-recent',
    ]);
  });

  it('uses confirmed plus resolved over reviewed outcomes, not pending or FPR', async () => {
    const { el, listReviewed, metric } = await setup();
    expect(listReviewed.mock.calls.map(([status]) => status).sort()).toEqual(['Confirmed', 'Rejected', 'Resolved']);
    expect(metric('confirmation')).toMatch(/66,7\s*%/);
    expect(el.querySelector('[data-unified-chart="review-outcomes"] [data-bar="WIRE"]')?.textContent).toContain('1');
    expect(el.textContent).not.toMatch(/FPR|precision/i);
  });

  it('does not show partial pending counts on a failed page and keeps empty reviewed ratio unavailable', async () => {
    const { el, metric } = await setup(true, true);
    expect(el.querySelector('[data-unified-chart="pending-severity"]')?.textContent).toContain('—');
    expect(metric('emergency')).toContain('—');
    expect(metric('confirmation')).toContain('—');
    expect(el.textContent).toContain('Thử lại');
  });
});
