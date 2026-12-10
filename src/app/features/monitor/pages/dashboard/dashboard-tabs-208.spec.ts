import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { AnomalyApi, normalizeAnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { normalizeMission } from '../../../missions/data-access/missions-api';
import { AnalystHome } from '../../components/analyst-home/analyst-home';
import { InspectorHome } from '../../components/inspector-home/inspector-home';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { MonitorApi } from '../../data-access/monitor-api';
import { OperationsDashboard } from './operations-dashboard';

function setup(component: typeof AnalystHome | typeof InspectorHome | typeof OperationsDashboard, role: string, onlyCompleted = false) {
  const team = [{ userId: 'owner', assignmentRole: role, status: 'Active', responseStatus: 'Accepted' }];
  const completed = normalizeMission({ id: 'complete', missionCode: 'MS-COMPLETE', status: 'Completed', actualCompleted: '2026-12-09T00:00:00Z', team });
  const upcoming = normalizeMission({ id: 'ready', missionCode: 'MS-READY', status: 'Ready', team });
  const flying = normalizeMission({ id: 'fly', missionCode: 'MS-FLY', status: 'InProgress', team });
  const pending = normalizeAnomalyItem({ id: 'one', categoryName: 'Dây dẫn', validationStatus: 'Pending', createdAt: '2026-12-09T02:00:00Z' });
  const empty = { items: [], totalCount: 0, totalPages: 0, pageIndex: 1, pageSize: 100 };
  TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { user: signal({ id: 'owner', role }) } },
      { provide: FIELD_MISSIONS_API, useValue: { my: () => of(onlyCompleted ? [completed] : [flying, upcoming, completed]) } },
      { provide: MonitorApi, useValue: { getRecentDefects: () => of(empty) } },
      { provide: AnomalyApi, useValue: { listPending: () => of({ ...empty, items: [pending], totalCount: 1, totalPages: 1 }), listReviewed: () => of(empty) } },
    ],
  });
  return TestBed.createComponent<unknown>(component);
}

function tabs(host: HTMLElement) {
  return Array.from(host.querySelectorAll<HTMLButtonElement>('.detail-tabs-card .detail-tab-bar [role="tab"]'));
}

function activePanels(host: HTMLElement) {
  return Array.from(host.querySelectorAll<HTMLElement>('.detail-tabs-card [role="tabpanel"]:not([hidden])'));
}

describe('FE-REQ-208 FR-009 dashboard system tabs', () => {
  it('Analyst shares one card, defaults to pending, and shows mission links when switching', async () => {
    const fixture = setup(AnalystHome, 'Analyst');
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const buttons = tabs(host);
    expect(host.querySelectorAll('.detail-tabs-card')).toHaveLength(1);
    expect(buttons.map(button => button.textContent?.trim())).toEqual([
      expect.stringContaining('Phát hiện chờ thẩm định (1)'),
      expect.stringContaining('Nhiệm vụ của tôi (3)'),
      expect.stringContaining('Khiếm khuyết gần đây (0)'),
    ]);
    expect(buttons[0].getAttribute('aria-selected')).toBe('true');
    expect(activePanels(host)).toHaveLength(1);
    expect(activePanels(host)[0].querySelector('a.app-btn-action')?.getAttribute('href')).toBe('/ai-review/one');
    buttons[1].click();
    fixture.detectChanges();
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
    expect(activePanels(host)).toHaveLength(1);
    expect(activePanels(host)[0].querySelector('a.app-btn-action[href="/missions/fly"]')).not.toBeNull();
  });

  it('Inspector defaults to the first populated tab and keeps empty groups inside the same card', async () => {
    const fixture = setup(InspectorHome, 'Inspector', true);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const buttons = tabs(host);
    expect(host.querySelectorAll('.detail-tabs-card')).toHaveLength(1);
    expect(buttons.map(button => button.textContent?.trim())).toEqual([
      expect.stringContaining('Đang triển khai (0)'),
      expect.stringContaining('Sắp bay (0)'),
      expect.stringContaining('Hoàn thành gần đây (1)'),
    ]);
    expect(buttons[2].getAttribute('aria-selected')).toBe('true');
    expect(activePanels(host)).toHaveLength(1);
    expect(activePanels(host)[0].querySelector('a.app-btn-action')?.getAttribute('href')).toBe('/missions/complete');
    buttons[0].click();
    fixture.detectChanges();
    expect(activePanels(host)[0].textContent).toContain('Không có nhiệm vụ đang triển khai.');
  });

  it('SystemAdmin has unboxed priority and lazy audit tabs; Manager does not see audit', () => {
    const fixture = setup(OperationsDashboard, 'SystemAdmin');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    const buttons = tabs(host);
    expect(buttons.map(button => button.textContent?.trim())).toEqual(['Việc ưu tiên', 'Nhật ký quản trị']);
    expect(buttons.every(button => button.classList.contains('detail-tab-btn') && !button.classList.contains('app-btn-secondary'))).toBe(true);
    expect(buttons[0].getAttribute('aria-selected')).toBe('true');
    http.expectNone(request => request.url.endsWith('/audit-logs'));
    buttons[1].click();
    fixture.detectChanges();
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
    http.expectOne(request => request.url.endsWith('/audit-logs')).flush({ success: true, data: { items: [], pagination: { page: 1, totalPages: 1 } } });
  });
});
