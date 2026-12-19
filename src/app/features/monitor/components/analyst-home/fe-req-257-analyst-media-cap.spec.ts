import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { Mission } from '../../../../models/missions.models';
import { AnomalyApi } from '../../../analyst-review/data-access/anomaly-api';
import { normalizeMission } from '../../../missions/data-access/missions-api';
import { AnalystMediaApi } from '../../data-access/analyst-media-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { OperationsDashboardApi } from '../../data-access/operations-dashboard-api';
import { AnalystHome } from './analyst-home';

const mission = (index: number): Mission =>
  normalizeMission({
    id: `m-${index}`,
    missionCode: `MS-${index}`,
    title: `Nhiệm vụ ${index}`,
    status: 'Completed',
    // Nhiệm vụ có chỉ số lớn hơn thì mới hơn.
    plannedStart: new Date(Date.UTC(2026, 10, 1) + index * 3_600_000).toISOString(),
    team: [
      {
        userId: 'u-analyst',
        status: 'Active',
        assignmentRole: 'Analyst',
        responseStatus: 'Accepted',
      },
    ],
  });

async function setup(missions: readonly Mission[]) {
  const list = vi.fn((missionId: string) =>
    of([
      {
        id: 'f-' + missionId,
        mediaType: 'image',
        reviewStatus: 'pending',
        time: '2026-12-19T03:00:00Z',
      },
    ]),
  );
  const empty = of({ items: [], totalCount: 0, pageIndex: 1, pageSize: 100, totalPages: 0 });
  await TestBed.configureTestingModule({
    imports: [AnalystHome],
    providers: [
      provideRouter([]),
      { provide: AnomalyApi, useValue: { listPending: () => empty, listReviewed: () => empty } },
      { provide: OperationsDashboardApi, useValue: { all: () => of([]) } },
      { provide: FIELD_MISSIONS_API, useValue: { my: () => of(missions) } },
      { provide: AnalystMediaApi, useValue: { list } },
      {
        provide: Auth,
        useValue: {
          user: signal({ id: 'u-analyst', fullName: 'Người thẩm định', role: 'Analyst' }),
        },
      },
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

describe('FE-REQ-257 FR-003 AnalystHome media mission cap', () => {
  it('loads media of the 25 most recent missions instead of failing the whole tab when there are 30', async () => {
    const { el, list } = await setup(Array.from({ length: 30 }, (_, i) => mission(i + 1)));

    expect(list).toHaveBeenCalledTimes(25);
    const called = list.mock.calls.map(([id]) => id);
    expect(called).toContain('m-30');
    expect(called).not.toContain('m-5');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.textContent).not.toContain('Có quá nhiều nhiệm vụ');
    expect(el.querySelector('.source-note')?.textContent).toContain('25/30 nhiệm vụ gần nhất');
  });

  it('shows no note when all missions fit within the cap', async () => {
    const { el, list } = await setup([mission(1), mission(2)]);

    expect(list).toHaveBeenCalledTimes(2);
    expect(el.querySelector('.source-note')).toBeNull();
  });
});
