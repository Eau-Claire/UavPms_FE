import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyApi, normalizeAnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { MonitorApi } from '../../data-access/monitor-api';
import { AnalystHome } from './analyst-home';

const item = (id: string, validationStatus: string, isEmergency = false, day = 1, categoryCode = 'NEST') =>
  normalizeAnomalyItem({ id, validationStatus, isEmergency, createdAt: `2026-12-0${day}T00:00:00Z`, categoryCode, categoryName: categoryCode });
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
  const my = vi.fn(() => of([{ id: 'cached-mission', title: 'Nhiệm vụ cũ', status: 'Ready' }]));
  const recent = vi.fn(() => of({
    items: [{ id: 'd1', missionId: 'm1', missionName: 'Tuyến cũ', defectType: 'Ăn mòn', detectedAt: '2026-10-30T00:00:00Z' }],
    page: 1, pageSize: 5, totalCount: 1, totalPages: 1,
  }));
  await TestBed.configureTestingModule({
    imports: [AnalystHome],
    providers: [
      provideRouter([]),
      { provide: AnomalyApi, useValue: { listPending, listReviewed } },
      { provide: MonitorApi, useValue: { getRecentDefects: recent } },
      { provide: FIELD_MISSIONS_API, useValue: { my } },
      { provide: Auth, useValue: { user: signal({ id: 'me', fullName: 'Phân tích', role: 'Analyst' }) } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(AnalystHome);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  return { el, my, recent, fixture, listPending, listReviewed, metric: (key: string) => el.querySelector(`[data-kpi="${key}"]`)?.textContent };
}

describe('FE-REQ-218 Analyst retry after cached success', () => {
  it('shows errors and retry after failing to refresh cached missions and recent defects', async () => {
    const { el, my, recent, fixture } = await setup();
    const missions = el.querySelector('[aria-labelledby="analyst-missions-title"]');
    const defects = el.querySelector('[aria-labelledby="analyst-defects-title"]');
    expect(missions?.textContent).toContain('Nhiệm vụ cũ');
    expect(defects?.textContent).toContain('Tuyến cũ');
    my.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    recent.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 0 })));
    el.querySelector<HTMLButtonElement>('.role-context button')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    for (const panel of [missions, defects]) {
      expect(panel?.querySelector('[aria-live="assertive"]')).not.toBeNull();
      expect(panel?.textContent).toContain('Thử lại');
    }
  });
});