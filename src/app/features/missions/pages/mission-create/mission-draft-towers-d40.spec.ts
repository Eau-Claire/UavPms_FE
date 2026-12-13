import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import {
  ArrowLeftOutline,
  LoadingOutline,
  SendOutline,
  SyncOutline,
  UnorderedListOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DraftMission, Mission, MissionStatus } from '../../../../models/missions.models';
import { PreMissionAssessment } from '../../../../models/pre-mission.models';
import { ToastService } from '../../../../core/toast/toast.service';
import { businessErrorMessage } from '../../../../shared/errors/business-error-messages';
import { PreMissionApi } from '../../../pre-mission/data-access/pre-mission-api';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionCreate } from './mission-create';

const ASSESSMENT_ID = '11111111-1111-4111-8111-111111111111';
const MISSION_ID = '22222222-2222-4222-8222-222222222222';
const BOUNDARY_WKT = 'POLYGON((106.79 10.84, 106.80 10.84, 106.80 10.85, 106.79 10.85, 106.79 10.84))';

function makeAssessment(): PreMissionAssessment {
  return {
    id: ASSESSMENT_ID,
    assessmentCode: 'PMA-D40-01',
    managerId: 'm1',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    plannedStart: '2099-01-01T01:00:00Z',
    plannedEnd: '2099-01-01T05:00:00Z',
    status: 'READY',
    overallTechnicalHealth: 'Healthy',
    siteFeasibilityStatus: 'Passed',
    validUntil: '2099-01-01T00:00:00Z',
    version: 1,
    findings: '',
    completedMissionId: MISSION_ID,
    towers: [
      { id: 'at-1', towerId: 't1', sequence: 1, towerCode: 'T-171-01', towerType: 'Cột thép' },
      { id: 'at-2', towerId: 't2', sequence: 2, towerCode: 'T-171-02', towerType: 'Cột thép' },
      { id: 'at-4', towerId: 't4', sequence: 3, towerCode: 'T-171-04', towerType: 'Cột thép' },
    ],
    personnelCandidates: [
      {
        id: 'u-insp',
        candidateId: 'c1',
        name: 'Inspector A',
        role: 'INSPECTOR',
        rawRole: 'Inspector',
        isEligible: true,
        eligibilityStatus: 'Eligible',
        availabilityStatus: 'Available',
        findings: '',
      },
      {
        id: 'u-ana',
        candidateId: 'c2',
        name: 'Analyst B',
        role: 'ANALYST',
        rawRole: 'Analyst',
        isEligible: true,
        eligibilityStatus: 'Eligible',
        availabilityStatus: 'Available',
        findings: '',
      },
      {
        id: 'u-tech',
        candidateId: 'c3',
        name: 'Technician C',
        role: 'TECHNICIAN',
        rawRole: 'Technician',
        isEligible: true,
        eligibilityStatus: 'Eligible',
        availabilityStatus: 'Available',
        findings: '',
      },
    ],
    uavCandidates: [
      {
        id: 'd1',
        candidateId: 'dc1',
        code: 'UAV-01',
        model: 'M300',
        isEligible: true,
        operationalStatus: 'Available',
        technicalHealth: 'Healthy',
        batteryLevel: 100,
      },
    ],
    site: { status: 'PASS' },
    personnel: { status: 'PASS' },
    uav: { status: 'PASS' },
    technical: { status: 'PASS' },
    createdAt: '2026-12-13T00:00:00Z',
  };
}

function makeDraft(): DraftMission {
  return {
    missionId: MISSION_ID,
    missionCode: 'MS-DRAFT-D40',
    assessmentId: ASSESSMENT_ID,
    title: 'Nhiệm vụ nháp D40',
    description: 'Kiểm tra dải cột nháp',
    personnel: [
      { userId: 'u-insp', role: 'INSPECTOR', isRequired: true },
      { userId: 'u-ana', role: 'ANALYST', isRequired: true },
      { userId: 'u-tech', role: 'TECHNICIAN', isRequired: true },
    ],
    droneIds: ['d1'],
    priority: 'NORMAL',
    objective: 'PERIODIC_INSPECTION',
    priorityDefects: [],
    emergencyReason: null,
    isImmediate: false,
    confirmationDeadline: null,
    managerInstructions: 'Giữ nguyên dải nếu không sửa',
  };
}

function makeMission(
  targetIds: readonly string[] = ['t1', 't2'],
  status: MissionStatus = 'Draft',
): Mission {
  const codeById: Record<string, string> = {
    t1: 'T-171-01',
    t2: 'T-171-02',
    t4: 'T-171-04',
  };
  return {
    id: MISSION_ID,
    missionCode: 'MS-DRAFT-D40',
    title: 'Nhiệm vụ nháp D40',
    routeData: '',
    assignedToUserId: 'u-insp',
    assignedToUsername: 'inspector@example.test',
    droneCode: 'UAV-01',
    status,
    description: 'Kiểm tra dải cột nháp',
    managerId: 'm1',
    managerUsername: 'manager@example.test',
    createdAt: '2026-12-13T00:00:00Z',
    updatedAt: null,
    priority: 'NORMAL',
    objective: 'PERIODIC_INSPECTION',
    priorityDefects: [],
    isImmediate: false,
    missionType: 'Planned',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    boundaryWkt: BOUNDARY_WKT,
    targets: targetIds.map((towerId, idx) => ({
      id: `mt-${towerId}`,
      towerId,
      towerCode: codeById[towerId] ?? towerId,
      sequence: idx + 1,
      inspectionStatus: 'Pending',
    })),
    team: [],
  };
}

const backendError = (status: number, errorCode: string) =>
  new HttpErrorResponse({ status, error: { errorCode, message: `${errorCode}: detail` } });

describe('MissionCreate FE-REQ-237 (D-40 Draft tower range via PUT /missions/{id}/towers)', () => {
  function setup(options?: {
    mission?: Mission;
    getDraftImpl?: () => Observable<DraftMission>;
    confirmTowersImpl?: () => Observable<unknown>;
    updateDraftImpl?: () => Observable<DraftMission>;
    dispatchDraftImpl?: () => Observable<unknown>;
  }) {
    const assessment = makeAssessment();
    const draft = makeDraft();
    const callOrder: string[] = [];

    const getDraft = vi.fn(options?.getDraftImpl ?? (() => of(draft)));
    const getMission = vi.fn(() => of(options?.mission ?? makeMission(['t1', 't2'])));
    const confirmTowers = vi.fn(() => {
      callOrder.push('PUT /towers');
      return (options?.confirmTowersImpl ?? (() => of({ success: true })))();
    });
    const updateDraft = vi.fn(() => {
      callOrder.push('PUT /draft');
      return (options?.updateDraftImpl ?? (() => of(draft)))();
    });
    const dispatchDraft = vi.fn(() => {
      callOrder.push('POST /dispatch');
      return (options?.dispatchDraftImpl ?? (() => of({ id: MISSION_ID, status: 'PendingAcceptance' })))();
    });

    TestBed.configureTestingModule({
      imports: [MissionCreate],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline, UnorderedListOutline, SyncOutline, SendOutline, LoadingOutline]),
        {
          provide: PreMissionApi,
          useValue: {
            get: vi.fn(() => of(assessment)),
            list: vi.fn(() => of({ items: [assessment], page: 1, pageSize: 100, totalCount: 1, totalPages: 1 })),
            reEvaluate: vi.fn(),
            createMission: vi.fn(),
          },
        },
        {
          provide: MissionsApi,
          useValue: {
            get: getMission,
            getDraft,
            confirmTowers,
            updateDraft,
            dispatchDraft,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ editMissionId: MISSION_ID }) } },
        },
      ],
    });

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture: ComponentFixture<MissionCreate> = TestBed.createComponent(MissionCreate);
    fixture.detectChanges();

    return {
      fixture,
      root: fixture.nativeElement as HTMLElement,
      component: fixture.componentInstance,
      getDraft,
      getMission,
      confirmTowers,
      updateDraft,
      dispatchDraft,
      navigate,
      callOrder,
    };
  }

  function towerCheckboxes(root: HTMLElement): HTMLInputElement[] {
    return [...root.querySelectorAll<HTMLInputElement>('input[data-draft-tower-id]')];
  }

  it('FR-003 loads saved targets from GET /missions/{id} and skips PUT /towers when range is unchanged', () => {
    const { root, fixture, getMission, confirmTowers, updateDraft } = setup({
      mission: makeMission(['t1', 't2']),
    });

    expect(getMission).toHaveBeenCalledWith(MISSION_ID);
    expect(towerCheckboxes(root).map((c) => [c.dataset['draftTowerId'], c.checked])).toEqual([
      ['t1', true],
      ['t2', true],
      ['t4', false],
    ]);

    const saveBtn = [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Lưu bản nháp'),
    )!;
    saveBtn.click();
    fixture.detectChanges();

    expect(confirmTowers).not.toHaveBeenCalled();
    expect(updateDraft).toHaveBeenCalledTimes(1);
  });

  it('FR-003 enforces contiguous tower range, sends PUT /towers before PUT /draft and POST /dispatch, and reloads saved range', () => {
    const { root, fixture, confirmTowers, updateDraft, dispatchDraft, callOrder, navigate } = setup({
      mission: makeMission(['t1', 't2']),
    });

    // Mở rộng sang [t1, t2, t4]
    towerCheckboxes(root)[2].click();
    fixture.detectChanges();
    expect(towerCheckboxes(root).map((c) => c.checked)).toEqual([true, true, true]);

    // Cố bỏ cột giữa t2 -> chặn
    towerCheckboxes(root)[1].click();
    fixture.detectChanges();
    expect(towerCheckboxes(root).map((c) => c.checked)).toEqual([true, true, true]);
    expect(root.textContent).toContain('liên tiếp');

    // Gửi xác nhận: PUT /towers -> PUT /draft -> POST /dispatch
    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    submitBtn.click();
    fixture.detectChanges();

    expect(confirmTowers).toHaveBeenCalledWith(MISSION_ID, {
      boundaryWkt: BOUNDARY_WKT,
      towerIds: ['t1', 't2', 't4'],
    });
    expect(callOrder).toEqual(['PUT /towers', 'PUT /draft', 'POST /dispatch']);
    expect(updateDraft).toHaveBeenCalledTimes(1);
    expect(dispatchDraft).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/missions', MISSION_ID]);

    // Tải lại màn sửa với targets đã lưu ['t1', 't2', 't4'] -> khôi phục đúng 3 cột
    TestBed.resetTestingModule();
    const reloaded = setup({ mission: makeMission(['t1', 't2', 't4']) });
    expect(towerCheckboxes(reloaded.root).map((c) => c.checked)).toEqual([true, true, true]);
  });

  it('FR-003 blocks saving when 0 towers are selected without calling PUT /towers or PUT /draft', () => {
    const { root, fixture, confirmTowers, updateDraft, dispatchDraft } = setup({
      mission: makeMission(['t1']),
    });

    towerCheckboxes(root)[0].click();
    fixture.detectChanges();
    expect(towerCheckboxes(root).filter((c) => c.checked)).toHaveLength(0);

    const saveBtn = [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Lưu bản nháp'),
    )!;
    saveBtn.click();
    fixture.detectChanges();

    expect(confirmTowers).not.toHaveBeenCalled();
    expect(updateDraft).not.toHaveBeenCalled();
    expect(dispatchDraft).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'TOWER_OUTSIDE_PROJECT_LINE'],
    [400, 'TOWERS_NOT_CONTIGUOUS'],
    [400, 'SCOPE_REASSESSMENT_REQUIRED'],
    [403, 'TOWER_OUTSIDE_REGION_OR_SCOPE'],
    [409, 'MISSION_LOCKED_AFTER_DISPATCH'],
    [401, 'UNAUTHORIZED'],
    [404, 'NOT_FOUND'],
    [500, 'INTERNAL_ERROR'],
  ])(
    'FR-004 (Q2) halts before PUT /draft and Dispatch when PUT /towers returns %i %s',
    (status, errorCode) => {
      const { root, fixture, confirmTowers, updateDraft, dispatchDraft } = setup({
        mission: makeMission(['t1', 't2']),
        confirmTowersImpl: () => throwError(() => backendError(status, errorCode)),
      });

      const titleInput = root.querySelector<HTMLInputElement>('#mission-title')!;
      titleInput.value = 'Tiêu đề chưa lưu';
      titleInput.dispatchEvent(new Event('input'));
      towerCheckboxes(root)[2].click();
      fixture.detectChanges();

      root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      fixture.detectChanges();

      expect(confirmTowers).toHaveBeenCalledTimes(1);
      expect(updateDraft).not.toHaveBeenCalled();
      expect(dispatchDraft).not.toHaveBeenCalled();
      expect(titleInput.value).toBe('Tiêu đề chưa lưu');
      expect(towerCheckboxes(root).map((c) => c.checked)).toEqual([true, true, true]);
      const mapped = businessErrorMessage(errorCode);
      const toast = TestBed.inject(ToastService).toasts().find((item) => item.type === 'error');
      if (mapped) expect(toast?.message).toContain(mapped);
      else expect(toast?.message).toBeTruthy();
    },
  );

  it('FR-004 (Q2 partial failure) preserves unsaved metadata, reports towers saved while draft failed, does not Dispatch, and retry skips PUT /towers', () => {
    let failDraftOnce = true;
    const { root, fixture, confirmTowers, updateDraft, dispatchDraft, callOrder } = setup({
      mission: makeMission(['t1', 't2']),
      updateDraftImpl: () => {
        if (failDraftOnce) {
          failDraftOnce = false;
          return throwError(() => backendError(500, 'INTERNAL_ERROR'));
        }
        return of(makeDraft());
      },
    });

    const titleInput = root.querySelector<HTMLInputElement>('#mission-title')!;
    titleInput.value = 'Tiêu đề mới sau khi đổi dải';
    titleInput.dispatchEvent(new Event('input'));
    towerCheckboxes(root)[2].click();
    fixture.detectChanges();

    // Lần 1: PUT /towers OK, PUT /draft FAIL -> giữ metadata, không Dispatch, báo rõ đã lưu dải cột nhưng chưa lưu thông tin nháp
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(confirmTowers).toHaveBeenCalledTimes(1);
    expect(updateDraft).toHaveBeenCalledTimes(1);
    expect(dispatchDraft).not.toHaveBeenCalled();
    expect(titleInput.value).toBe('Tiêu đề mới sau khi đổi dải');
    const toast = TestBed.inject(ToastService).toasts().find((item) => item.type === 'error');
    expect(toast?.message).toContain('dải cột đã được lưu');
    expect(toast?.message).toContain('chưa lưu');

    // Lần 2 (retry không đổi dải): chỉ gửi PUT /draft -> POST /dispatch, bỏ qua PUT /towers
    callOrder.length = 0;
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(confirmTowers).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['PUT /draft', 'POST /dispatch']);
  });

  it('FR-004 locks draft tower editing and surfaces BE state message when mission is no longer Draft', () => {
    const { root, updateDraft, dispatchDraft, confirmTowers } = setup({
      mission: makeMission(['t1', 't2'], 'PendingAcceptance'),
    });

    expect(towerCheckboxes(root).every((cb) => cb.disabled)).toBe(true);
    expect(root.textContent).toContain('không còn ở trạng thái bản nháp');
    expect(confirmTowers).not.toHaveBeenCalled();
    expect(updateDraft).not.toHaveBeenCalled();
    expect(dispatchDraft).not.toHaveBeenCalled();
  });
});
