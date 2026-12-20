import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { Mission } from '../../../../models/missions.models';
import { AnomalyApi, normalizeAnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { normalizeMission } from '../../../missions/data-access/missions-api';
import { AnalystMedia, AnalystMediaApi } from '../../data-access/analyst-media-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { DashboardRow, OperationsDashboardApi } from '../../data-access/operations-dashboard-api';
import { AnalystHome } from './analyst-home';
import { UnifiedDashboardShell } from '../unified-dashboard-shell/unified-dashboard-shell';

const mission = (id: string, userId: string, status = 'PendingAcceptance', responseStatus = 'Pending') =>
  normalizeMission({
    id, title: id, status,
    team: [{ userId, status: 'Active', assignmentRole: 'Analyst', responseStatus }],
  });

const anomalies = Array.from({ length: 17 }, (_, i) => normalizeAnomalyItem({
  id: `an-${i}`, categoryName: `Ăn mòn ${i}`, towerCode: `T-0${i}`, confidenceScore: 0.9,
  validationStatus: 'Pending', isEmergency: true, createdAt: '2026-10-31T01:00:00Z',
}));

const REPORT: DashboardRow = {
  id: 'field1', validationStatus: 'InReview', categoryName: 'Phát hiện hiện trường', severity: 'Normal',
};

const MEDIA: readonly AnalystMedia[] = [{ id: 'file-a', mediaType: 'image', reviewStatus: 'pending', time: null }];

async function setup(missions: readonly Mission[] = [], mediaError = false) {
  const my = vi.fn(() => of(missions));
  const media = vi.fn<AnalystMediaApi['list']>(() => mediaError ? throwError(() => new Error('Tư liệu thiếu trạng thái.')) : of(MEDIA));
  const reports = vi.fn((_path: string, filter: { status: string }) =>
    of(filter.status === 'InReview' ? [REPORT] : []));
  const anomalyApi = {
    listPending: vi.fn().mockReturnValue(of({ items: anomalies, totalCount: 17, pageIndex: 1, pageSize: 100, totalPages: 1 })),
    listReviewed: vi.fn().mockReturnValue(of({ items: [], totalCount: 0, pageIndex: 1, pageSize: 100, totalPages: 0 })),
  };
  await TestBed.configureTestingModule({
    imports: [AnalystHome],
    providers: [
      provideRouter([]),
      { provide: AnomalyApi, useValue: anomalyApi },
      { provide: OperationsDashboardApi, useValue: { all: reports } },
      { provide: FIELD_MISSIONS_API, useValue: { my } },
      { provide: AnalystMediaApi, useValue: { list: media } },
      { provide: Auth, useValue: { user: signal({ id: 'u-analyst', fullName: 'Người thẩm định', role: 'Analyst' }) } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(AnalystHome);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const select = (id: string) => {
    el.querySelector<HTMLButtonElement>(`[data-dashboard-view="${id}"]`)?.click();
    fixture.detectChanges();
  };
  return { el, fixture, anomalyApi, my, media, reports, select };
}

describe('AnalystHome', () => {
  it('shows the entire emergency count and the top five exact review links', async () => {
    const { el, anomalyApi } = await setup();
    expect(anomalyApi.listPending).toHaveBeenCalledWith({ pageIndex: 1, pageSize: 100, strictDashboard: true });
    // Bu 2026-12-20: bỏ dòng phụ dưới tiêu đề ở cả 5 vai trò.
    expect(el.querySelector('.dashboard-context p')).toBeNull();
    expect(el.querySelector('[data-dashboard-view="emergency"]')?.textContent).toContain('(17)');
    const links = [...el.querySelectorAll('[role="tabpanel"] tbody a.app-btn-action')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/ai-review/an-0', '/ai-review/an-1', '/ai-review/an-10', '/ai-review/an-11', '/ai-review/an-12']);
    expect(el.querySelector('footer a')?.getAttribute('href')).toBe('/ai-review?status=Pending&priority=emergency');
    expect(el.querySelector('footer')?.textContent).toContain('Hiển thị 5 / 17 mục cần xử lý');
  });

  it('does not render legacy emergency routing, recent defects or historical missions', async () => {
    const { el } = await setup([mission('history', 'u-analyst', 'Completed', 'Accepted')]);
    expect(el.querySelector('a[href="/emergency-alerts"]')).toBeNull();
    expect(el.querySelector('app-recent-defects-table')).toBeNull();
    expect(el.querySelector('a[href="/missions/history"]')).toBeNull();
  });

  it('lists only my pending Analyst assignments and links directly to the mission', async () => {
    const { el, my } = await setup([
      mission('mine', 'u-analyst'),
      mission('accepted', 'u-analyst', 'PendingAcceptance', 'Accepted'),
      mission('other', 'another-user'),
    ]);
    expect(my).toHaveBeenCalledOnce();
    // Bu 2026-12-20: không còn tab chờ xác nhận; nút góc phải mở thẳng nhiệm vụ cần xác nhận.
    expect(el.querySelector('[data-dashboard-view="awaiting"]')).toBeNull();
    const cta = el.querySelector('.dashboard-context a.primary');
    expect(cta?.textContent?.trim()).toBe('Yêu cầu xác nhận');
    expect(cta?.getAttribute('href')).toBe('/missions/mine');
  });

  it('renders three real KPIs and no confirmation button when there are no assigned missions', async () => {
    const { el } = await setup();
    // Bu 2026-12-20: bỏ KPI Chờ tôi xác nhận (thường chỉ 1 nhiệm vụ; đã có nút Yêu cầu xác nhận).
    expect(el.querySelectorAll('[data-unified-kpi]')).toHaveLength(3);
    expect(el.querySelector('[data-unified-kpi="awaiting"]')).toBeNull();
    expect(el.querySelector('[data-unified-kpi="confirmation"] .metric')?.textContent).toBe('—');
    expect(el.querySelector('.dashboard-context a.primary')).toBeNull();
  });

  it('loads media just for assigned active missions, dedupes rows and preserves media/report links', async () => {
    const { el, media, reports, select } = await setup([
      mission('active', 'u-analyst', 'InProgress', 'Accepted'),
      mission('active', 'u-analyst', 'InProgress', 'Accepted'),
      mission('other', 'someone-else', 'InProgress', 'Accepted'),
      mission('dead', 'u-analyst', 'Cancelled', 'Accepted'),
    ]);
    expect(media.mock.calls).toEqual([['active']]);
    expect(reports.mock.calls).toEqual([['/field-reports', { status: 'Pending' }], ['/field-reports', { status: 'InReview' }]]);
    expect(el.querySelector('[data-unified-kpi="pending-materials"] .metric')?.textContent).toBe('2');
    select('materials');
    expect([...el.querySelectorAll('[role="tabpanel"] tbody a')].map((a) => a.getAttribute('href')))
      .toEqual(['/ai-review/mission/active', '/ai-review/field1']);
  });

  it('opens the materials tab from the KPI instead of an unrelated field-report filter', async () => {
    const { el, fixture } = await setup([mission('active', 'u-analyst', 'InProgress', 'Accepted')]);
    const kpi = el.querySelector<HTMLButtonElement>('[data-unified-kpi="pending-materials"] button.kpi-tab-link');
    expect(kpi).not.toBeNull();
    expect(el.querySelector('[data-unified-kpi="pending-materials"] a')).toBeNull();
    kpi!.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-dashboard-view="materials"]')?.getAttribute('aria-selected')).toBe('true');
  });

  it('does not subtract invalid review metadata into a verified materials count', async () => {
    const { el, select } = await setup([mission('active', 'u-analyst', 'InProgress', 'Accepted')], true);
    select('materials');
    expect(el.querySelector('[data-unified-kpi="pending-materials"] .metric')?.textContent).toBe('—');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Thử lại');
  });

  it('surfaces HTTP failure rather than 0 after refreshing cached missions and field reports', async () => {
    const { el, fixture, my, reports, select } = await setup([mission('active', 'u-analyst', 'InProgress', 'Accepted')]);
    expect(el.querySelector('[data-unified-kpi="pending-materials"] .metric')?.textContent).toBe('2');
    my.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    reports.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 0 })));
    // Không còn nút Làm mới; làm mới qua sự kiện refresh của khung (nút Thử lại dùng cùng sự kiện).
    fixture.debugElement.query(By.directive(UnifiedDashboardShell)).componentInstance.refresh.emit();
    fixture.detectChanges();
    select('materials');
    expect(el.querySelector('[data-unified-kpi="pending-materials"] .metric')?.textContent).toBe('—');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Thử lại');
    expect(el.querySelector('[role="tabpanel"]')?.textContent).not.toContain('Không có đầu việc tồn đọng trong ca');
  });
});
