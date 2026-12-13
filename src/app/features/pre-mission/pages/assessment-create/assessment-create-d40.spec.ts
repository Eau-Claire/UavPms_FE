import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LinesApi } from '../../../../core/services/lines-api';
import { ProjectsApi } from '../../../../core/services/projects-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { AssessmentTowerOption } from '../../../../models/pre-mission.models';
import { InspectionProjectDetail } from '../../../../models/projects.models';
import { businessErrorMessage } from '../../../../shared/errors/business-error-messages';
import { MissionTargetSelection } from '../../../missions/data-access/mission-target-selection';
import { PreMissionApi } from '../../data-access/pre-mission-api';
import { AssessmentCreate } from './assessment-create';

function makeTower(overrides: Partial<AssessmentTowerOption> = {}): AssessmentTowerOption {
  return {
    id: 't1',
    regionId: 'r1',
    towerCode: 'T-171-01',
    latitude: 10.84,
    longitude: 106.79,
    towerType: 'Cột thép',
    ...overrides,
  };
}

const ACTIVE_PROJECTS = [
  {
    id: 'p-multi',
    projectCode: 'DKT-D40-MULTI',
    name: 'Đợt nhiều tuyến',
    description: null,
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    transmissionLines: [
      { id: 'l1', lineCode: 'LN-171', name: 'Đường dây 171' },
      { id: 'l2', lineCode: 'LN-172', name: 'Đường dây 172' },
    ],
    managerId: 'm1',
    managerName: 'Manager',
    status: 'Active',
    startDate: '2099-12-01T00:00:00Z',
    endDate: '2099-12-30T00:00:00Z',
    earlyCloseReason: null,
    closedAt: null,
    towerCount: 5,
    completedMissionCount: 0,
    eligibleMissionCount: 0,
    draftMissionCount: 0,
    cancelledMissionCount: 0,
    missionProgressPercent: null,
    canComplete: true,
    requiresScopeReductionReason: false,
    activeMissionCount: 0,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'p-zero',
    projectCode: 'DKT-D40-ZERO',
    name: 'Đợt 0 tuyến',
    description: null,
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    transmissionLines: [],
    managerId: 'm1',
    managerName: 'Manager',
    status: 'Active',
    startDate: '2099-12-01T00:00:00Z',
    endDate: '2099-12-30T00:00:00Z',
    earlyCloseReason: null,
    closedAt: null,
    towerCount: 0,
    completedMissionCount: 0,
    eligibleMissionCount: 0,
    draftMissionCount: 0,
    cancelledMissionCount: 0,
    missionProgressPercent: null,
    canComplete: true,
    requiresScopeReductionReason: false,
    activeMissionCount: 0,
    createdAt: null,
    updatedAt: null,
  },
];

const MULTI_PROJECT_DETAIL: InspectionProjectDetail = {
  project: ACTIVE_PROJECTS[0],
  towers: [
    {
      towerId: 't1',
      towerCode: 'T-171-01',
      transmissionLineId: 'l1',
      transmissionLineCode: 'LN-171',
      sequenceOrder: 1,
      towerType: 'Cột thép',
    },
    {
      towerId: 't2',
      towerCode: 'T-171-02',
      transmissionLineId: 'l1',
      transmissionLineCode: 'LN-171',
      sequenceOrder: 2,
      towerType: 'Cột thép',
    },
    // Giả lập cột seq 3 ngừng hoạt động đã bị BE loại khỏi danh sách cột hoạt động.
    {
      towerId: 't4',
      towerCode: 'T-171-04',
      transmissionLineId: 'l1',
      transmissionLineCode: 'LN-171',
      sequenceOrder: 4,
      towerType: 'Cột thép',
    },
    {
      towerId: 't201',
      towerCode: 'T-172-01',
      transmissionLineId: 'l2',
      transmissionLineCode: 'LN-172',
      sequenceOrder: 1,
      towerType: 'Cột thép',
    },
    {
      towerId: 't202',
      towerCode: 'T-172-02',
      transmissionLineId: 'l2',
      transmissionLineCode: 'LN-172',
      sequenceOrder: 2,
      towerType: 'Cột thép',
    },
  ],
  missions: [],
};

const ZERO_PROJECT_DETAIL: InspectionProjectDetail = {
  project: ACTIVE_PROJECTS[1],
  towers: [],
  missions: [],
};

describe('AssessmentCreate FE-REQ-237 (D-40 multi-line & contiguous range)', () => {
  afterEach(() => vi.useRealTimers());

  function setup(detailOverride?: InspectionProjectDetail) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-12-08T02:20:00Z'));

    const api = {
      getRegions: vi.fn(() => of([])),
      getRegionTowers: vi.fn(() =>
        of([
          makeTower({ id: 't1', towerCode: 'T-171-01', latitude: 10.8401, longitude: 106.7901 }),
          makeTower({ id: 't2', towerCode: 'T-171-02', latitude: 10.8411, longitude: 106.7911 }),
          makeTower({ id: 't4', towerCode: 'T-171-04', latitude: 10.8431, longitude: 106.7931 }),
          makeTower({ id: 't201', towerCode: 'T-172-01', latitude: 10.8501, longitude: 106.8001 }),
          makeTower({ id: 't202', towerCode: 'T-172-02', latitude: 10.8511, longitude: 106.8011 }),
          makeTower({ id: 't-outside', towerCode: 'T-OUT-999', latitude: 10.8601, longitude: 106.8101 }),
        ]),
      ),
      get: vi.fn(),
      reEvaluate: vi.fn(),
      create: vi.fn((request: Record<string, unknown>) => of({ id: 'pma-1', ...request })),
    };

    const projectsApi = {
      listActive: vi.fn(() => of(ACTIVE_PROJECTS)),
      get: vi.fn((id: string) =>
        of(detailOverride ?? (id === 'p-zero' ? ZERO_PROJECT_DETAIL : MULTI_PROJECT_DETAIL)),
      ),
    };

    const linesApi = {
      listAllSpans: vi.fn(() => of([])),
    };

    TestBed.configureTestingModule({
      imports: [AssessmentCreate],
      providers: [
        provideRouter([]),
        { provide: PreMissionApi, useValue: api },
        { provide: ProjectsApi, useValue: projectsApi },
        { provide: LinesApi, useValue: linesApi },
        { provide: MissionTargetSelection, useValue: { selected: signal([]), clear: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(AssessmentCreate);
    fixture.detectChanges();
    return {
      fixture,
      root: fixture.nativeElement as HTMLElement,
      component: fixture.componentInstance,
      api,
      projectsApi,
      navigate,
    };
  }

  function selectProject(root: HTMLElement, fixture: { detectChanges: () => void }, projectId: string) {
    const select = root.querySelector<HTMLSelectElement>('#projectId')!;
    select.value = projectId;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function selectLine(root: HTMLElement, fixture: { detectChanges: () => void }, lineId: string) {
    const select = root.querySelector<HTMLSelectElement>('#assessment-line')!;
    select.value = lineId;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('FR-001 shows project lineCode and name options for multi-line project, hides outside lines, and clears selected towers on line switch', () => {
    const { fixture, root } = setup();
    selectProject(root, fixture, 'p-multi');

    const lineOptions = [...root.querySelectorAll<HTMLOptionElement>('#assessment-line option')];
    expect(lineOptions.map((o) => o.value)).toEqual(['', 'l1', 'l2']);
    expect(lineOptions[1].textContent).toContain('LN-171 — Đường dây 171');
    expect(lineOptions[2].textContent).toContain('LN-172 — Đường dây 172');

    selectLine(root, fixture, 'l1');
    expect(root.querySelectorAll('.tower-pick-list input')).toHaveLength(3);
    expect(root.querySelector('.tower-pick-list')?.textContent).not.toContain('T-OUT-999');

    root.querySelectorAll<HTMLInputElement>('.tower-pick-list input')[0].click();
    fixture.detectChanges();
    expect(root.querySelectorAll<HTMLInputElement>('.tower-pick-list input:checked')).toHaveLength(1);

    selectLine(root, fixture, 'l2');
    expect(root.querySelectorAll<HTMLInputElement>('.tower-pick-list input:checked')).toHaveLength(0);
    expect(root.querySelectorAll('.tower-pick-list input')).toHaveLength(2);
  });

  it('FR-001 surfaces missing-line state and blocks submit when project has 0 transmission lines', () => {
    const { fixture, root, api } = setup();
    selectProject(root, fixture, 'p-zero');

    expect(root.textContent).toContain('chưa được gán đường dây');
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('FR-002 submits a single tower or contiguous range across inactive gap, and blocks removing a middle tower or mixed-line selection', () => {
    const { fixture, root, api, component } = setup();
    selectProject(root, fixture, 'p-multi');
    selectLine(root, fixture, 'l1');

    // 1. Chọn đúng 1 cột [t1] và gửi thành công
    const checkboxes = () => [...root.querySelectorAll<HTMLInputElement>('.tower-pick-list input')];
    checkboxes()[0].click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ towerIds: ['t1'] }));

    // 2. Chọn 2 đầu mút t1 (seq 1) và t4 (seq 4) -> tự lấp đầy [t1, t2, t4] (không đứt vì t3 ngừng hoạt động)
    checkboxes()[2].click();
    fixture.detectChanges();
    expect(checkboxes().map((cb) => cb.checked)).toEqual([true, true, true]);

    // 3. Cố bỏ cột giữa t2 -> bị chặn với thông báo liền kề và giữ nguyên [t1, t2, t4]
    checkboxes()[1].click();
    fixture.detectChanges();
    expect(checkboxes().map((cb) => cb.checked)).toEqual([true, true, true]);
    expect(root.textContent).toContain('liên tiếp');

    // 4. Nếu state bị ép chứa cột trộn tuyến hoặc bỏ qua cột hoạt động ở giữa, submit phải chặn và không gọi API
    api.create.mockClear();
    (component as unknown as { selectedTowerIds: { set: (v: readonly string[]) => void } }).selectedTowerIds.set([
      't1',
      't4',
    ]);
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'TOWER_OUTSIDE_PROJECT_LINE'],
    [400, 'TOWERS_NOT_CONTIGUOUS'],
    [409, 'PROJECT_LINE_REQUIRED'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [500, 'INTERNAL_ERROR'],
  ])('FR-004, HC-02 handles HTTP %i %s without clearing form or navigating', (status, errorCode) => {
    const { fixture, root, api, navigate } = setup();
    selectProject(root, fixture, 'p-multi');
    selectLine(root, fixture, 'l1');
    root.querySelectorAll<HTMLInputElement>('.tower-pick-list input')[0].click();
    fixture.detectChanges();

    api.create.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status, error: { errorCode, message: `${errorCode}: raw` } })),
    );
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(navigate).not.toHaveBeenCalled();
    expect(root.querySelectorAll<HTMLInputElement>('.tower-pick-list input:checked')).toHaveLength(1);
    const toast = TestBed.inject(ToastService).toasts().find((item) => item.type === 'error');
    const mapped = businessErrorMessage(errorCode);
    if (mapped) {
      expect(mapped).not.toBeNull();
      expect(toast?.message).toContain(mapped);
    } else {
      expect(toast?.message).toBeTruthy();
    }
    expect(toast?.message).not.toContain(`${errorCode}: raw`);
    if (errorCode === 'TOWER_OUTSIDE_PROJECT_LINE' || errorCode === 'TOWERS_NOT_CONTIGUOUS') {
      expect(businessErrorMessage(errorCode)).not.toBeNull();
    }
  });
});
