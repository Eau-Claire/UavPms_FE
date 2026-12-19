import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { Mission } from '../../../../models/missions.models';
import { AnomalyApi } from '../../../analyst-review/data-access/anomaly-api';
import { normalizeMission } from '../../../missions/data-access/missions-api';
import { AnalystMedia, AnalystMediaApi } from '../../data-access/analyst-media-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { OperationsDashboardApi } from '../../data-access/operations-dashboard-api';
import { AnalystHome } from './analyst-home';

const analystMission = (id: string, missionCode: string): Mission =>
  normalizeMission({
    id,
    missionCode,
    title: `Nhiệm vụ ${missionCode}`,
    status: 'InProgress',
    team: [{ userId: 'u-analyst', status: 'Active', assignmentRole: 'Analyst', responseStatus: 'Accepted' }],
  });

const pendingMedia = (id: string): readonly AnalystMedia[] => [
  { id, mediaType: 'image', reviewStatus: 'pending', time: '2026-12-19T03:00:00Z' },
];

async function setup(missions: readonly Mission[], mediaHandler: AnalystMediaApi['list']) {
  const my = vi.fn(() => of(missions));
  const list = vi.fn(mediaHandler);
  const anomalyApi = {
    listPending: vi.fn().mockReturnValue(of({ items: [], totalCount: 0, pageIndex: 1, pageSize: 100, totalPages: 0 })),
    listReviewed: vi.fn().mockReturnValue(of({ items: [], totalCount: 0, pageIndex: 1, pageSize: 100, totalPages: 0 })),
  };
  await TestBed.configureTestingModule({
    imports: [AnalystHome],
    providers: [
      provideRouter([]),
      { provide: AnomalyApi, useValue: anomalyApi },
      { provide: OperationsDashboardApi, useValue: { all: () => of([]) } },
      { provide: FIELD_MISSIONS_API, useValue: { my } },
      { provide: AnalystMediaApi, useValue: { list } },
      { provide: Auth, useValue: { user: signal({ id: 'u-analyst', fullName: 'Người thẩm định', role: 'Analyst' }) } },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(AnalystHome);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  el.querySelector<HTMLButtonElement>('[data-dashboard-view="materials"]')?.click();
  fixture.detectChanges();
  return { el, list };
}

describe('FE-REQ-257/b AnalystHome per-mission media error isolation (FR-003)', () => {
  it('keeps media from healthy missions and shows failed count + HTTP 403 when 1 of 2 missions fails', async () => {
    const missions = [
      analystMission('m-ok', 'MS-OK-01'),
      analystMission('m-403', 'MS-403-02'),
    ];
    const { el, list } = await setup(missions, (missionId) =>
      missionId === 'm-403'
        ? throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' }))
        : of(pendingMedia('file-ok')),
    );

    expect(list).toHaveBeenCalledTimes(2);
    const links = [...el.querySelectorAll('[role="tabpanel"] tbody a.app-btn-action')]
      .map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/ai-review/mission/m-ok']);

    const alertText = el.querySelector('[role="alert"]')?.textContent ?? '';
    expect(alertText).toMatch(/1\/2 nhiệm vụ/);
    expect(alertText).toContain('403');
    expect(el.querySelector('[data-unified-kpi="pending-materials"] .metric')?.textContent).toBe('—');
  });

  it('shows detailed error via describeHttpError and HTTP status when all missions fail with 500', async () => {
    const missions = [
      analystMission('m-1', 'MS-500-01'),
      analystMission('m-2', 'MS-500-02'),
    ];
    const { el } = await setup(missions, () =>
      throwError(() => new HttpErrorResponse({
        status: 500,
        statusText: 'Internal Server Error',
        error: { message: 'Lỗi máy chủ khi truy vấn tư liệu bay.' },
      })),
    );

    const alertText = el.querySelector('[role="alert"]')?.textContent ?? '';
    expect(alertText).toMatch(/2\/2 nhiệm vụ/);
    expect(alertText).toContain('500');
    expect(alertText).toContain('Lỗi máy chủ khi truy vấn tư liệu bay.');
    expect(el.querySelector('[role="tabpanel"] tbody')).toBeNull();
    expect(el.querySelector('[data-unified-kpi="pending-materials"] .metric')?.textContent).toBe('—');
  });

  it('includes HTTP 500 status even when backend returns no Vietnamese message', async () => {
    const missions = [analystMission('m-1', 'MS-500-01')];
    const { el } = await setup(missions, () =>
      throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Internal Server Error' })),
    );

    const alertText = el.querySelector('[role="alert"]')?.textContent ?? '';
    expect(alertText).toMatch(/1\/1 nhiệm vụ/);
    expect(alertText).toContain('500');
    expect(alertText).toContain('Không thể tải đầy đủ tư liệu chờ thẩm định.');
  });
});
