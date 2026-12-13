import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../../../core/toast/toast.service';
import { DraftMission, Mission } from '../../../../models/missions.models';
import { PreMissionAssessment } from '../../../../models/pre-mission.models';
import { PreMissionApi } from '../../../pre-mission/data-access/pre-mission-api';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionCreate } from './mission-create';

const ASSESSMENT_ID = '11111111-1111-4111-8111-111111111111';
const MISSION_ID = '22222222-2222-4222-8222-222222222222';
const PROJECT_ID = '33333333-3333-4333-8333-333333333333';
const REGION_ID = '44444444-4444-4444-8444-444444444444';

function makeAssessment(): PreMissionAssessment {
  return {
    id: ASSESSMENT_ID,
    assessmentCode: 'PMA-D40-FIX',
    projectId: PROJECT_ID,
    regionId: REGION_ID,
    regionName: 'Phường Tăng Nhơn Phú',
    plannedStart: '2099-01-01T08:00:00Z',
    plannedEnd: '2099-01-01T10:00:00Z',
    validUntil: '2099-01-01T07:00:00Z',
    status: 'READY',
    overallTechnicalHealth: 'Healthy',
    completedMissionId: MISSION_ID,
    site: { status: 'PASS', reason: null, evaluatedAt: null },
    personnel: { status: 'PASS', reason: null, evaluatedAt: null },
    uav: { status: 'PASS', reason: null, evaluatedAt: null },
    technical: { status: 'PASS', reason: null, evaluatedAt: null },
    towers: [
      { id: 'at1', towerId: 't1', sequence: 1, towerCode: 'T-171-01' },
      { id: 'at2', towerId: 't2', sequence: 2, towerCode: 'T-171-02' },
      { id: 'at3', towerId: 't3', sequence: 3, towerCode: 'T-171-03' },
    ],
    personnelCandidates: [
      {
        id: 'u1',
        candidateId: 'c1',
        name: 'Insp 1',
        role: 'INSPECTOR',
        rawRole: 'Inspector',
        isEligible: true,
        eligibilityStatus: 'Eligible',
        availabilityStatus: 'Available',
        findings: '',
      },
      {
        id: 'u2',
        candidateId: 'c2',
        name: 'Ana 1',
        role: 'ANALYST',
        rawRole: 'Analyst',
        isEligible: true,
        eligibilityStatus: 'Eligible',
        availabilityStatus: 'Available',
        findings: '',
      },
      {
        id: 'u3',
        candidateId: 'c3',
        name: 'Tech 1',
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
        batteryLevel: 90,
      },
    ],
    findings: '',
    managerId: 'mgr1',
    siteFeasibilityStatus: 'Passed',
    version: 1,
    createdAt: '2026-12-13T00:00:00Z',
  };
}

function makeDraft(): DraftMission {
  return {
    missionId: MISSION_ID,
    missionCode: 'MS-DRAFT-FIX',
    assessmentId: ASSESSMENT_ID,
    title: 'Nhiệm vụ nháp D40 FIX',
    description: 'Kiểm tra tuyến 1',
    personnel: [
      { userId: 'u1', role: 'INSPECTOR', isRequired: true },
      { userId: 'u2', role: 'ANALYST', isRequired: true },
      { userId: 'u3', role: 'TECHNICIAN', isRequired: true },
    ],
    droneIds: ['d1'],
    priority: 'NORMAL',
    objective: 'PERIODIC_INSPECTION',
    priorityDefects: [],
    emergencyReason: null,
    isImmediate: false,
    confirmationDeadline: null,
    managerInstructions: null,
  };
}

function makeMission(
  targetIds: readonly string[],
  overrides: Partial<Mission & { readonly targetsComplete?: boolean }> = {},
): Mission & { readonly targetsComplete?: boolean } {
  return {
    id: MISSION_ID,
    missionCode: 'MS-DRAFT-FIX',
    title: 'Nhiệm vụ nháp D40 FIX',
    routeData: '',
    assignedToUserId: 'u1',
    assignedToUsername: 'insp1',
    droneCode: 'UAV-01',
    status: 'Draft',
    description: '',
    managerId: 'mgr1',
    managerUsername: 'mgr1',
    createdAt: '2026-12-13T00:00:00Z',
    updatedAt: null,
    regionId: REGION_ID,
    boundaryWkt: 'POLYGON((0 0,1 0,1 1,0 1,0 0))',
    targets: targetIds.map((towerId, idx) => ({
      id: `mt-${idx + 1}`,
      towerId,
      towerCode: `T-${towerId}`,
      sequence: idx + 1,
      inspectionStatus: 'Pending',
    })),
    targetsComplete: true,
    ...overrides,
  };
}

function setup(
  mission: Mission & { readonly targetsComplete?: boolean },
  options: {
    confirmTowers?: ReturnType<typeof vi.fn>;
    updateDraft?: ReturnType<typeof vi.fn>;
    dispatchDraft?: ReturnType<typeof vi.fn>;
  } = {},
) {
  const assessment = makeAssessment();
  const draft = makeDraft();
  const confirmTowers = options.confirmTowers ?? vi.fn(() => of(null));
  const updateDraft = options.updateDraft ?? vi.fn(() => of(draft));
  const dispatchDraft = options.dispatchDraft ?? vi.fn(() => of(mission));
  const getMission = vi.fn(() => of(mission));

  TestBed.configureTestingModule({
    imports: [MissionCreate],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: PreMissionApi,
        useValue: {
          list: vi.fn(() => of({ items: [assessment], totalCount: 1, page: 1, pageSize: 100 })),
          get: vi.fn(() => of(assessment)),
          reEvaluate: vi.fn(() => of(assessment)),
        },
      },
      {
        provide: MissionsApi,
        useValue: {
          getDraft: vi.fn(() => of(draft)),
          get: getMission,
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
    schemas: [NO_ERRORS_SCHEMA],
  });

  const router = TestBed.inject(Router);
  vi.spyOn(router, 'navigate').mockResolvedValue(true);
  const toast = TestBed.inject(ToastService);
  toast.clear();

  const fixture = TestBed.createComponent(MissionCreate);
  fixture.detectChanges();

  return {
    fixture,
    root: fixture.nativeElement as HTMLElement,
    toast,
    confirmTowers,
    updateDraft,
    dispatchDraft,
    getMission,
  };
}

function checkedTowerIds(root: HTMLElement): string[] {
  return Array.from(root.querySelectorAll<HTMLInputElement>('input[data-draft-tower-id]'))
    .filter((input) => input.checked)
    .map((input) => input.getAttribute('data-draft-tower-id') ?? '');
}

describe('FE-REQ-237 FIX — Mission Draft B-1 & Status regression', () => {
  it('B-1: blocks save/submit and does NOT fallback to assessment.towers when targetsComplete=false', () => {
    const { fixture, root, toast, confirmTowers, updateDraft, dispatchDraft } = setup(
      makeMission([], { targetsComplete: false }),
    );

    expect(checkedTowerIds(root)).toEqual([]);
    expect(root.textContent).toContain('Chưa tải được dải cột của nhiệm vụ');

    const saveBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Lưu bản nháp'),
    );
    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(saveBtn?.disabled).toBe(true);
    expect(submitBtn?.disabled).toBe(true);

    (fixture.componentInstance as unknown as { saveDraft: () => void }).saveDraft();
    (fixture.componentInstance as unknown as { submit: () => void }).submit();
    fixture.detectChanges();

    expect(confirmTowers).not.toHaveBeenCalled();
    expect(updateDraft).not.toHaveBeenCalled();
    expect(dispatchDraft).not.toHaveBeenCalled();
    expect(toast.toasts().some((t) => t.type === 'success')).toBe(false);
  });

  it('B-1: blocks save/submit and does NOT fallback when targets is empty', () => {
    const { fixture, root, confirmTowers, updateDraft, dispatchDraft } = setup(makeMission([]));

    expect(checkedTowerIds(root)).toEqual([]);
    expect(root.textContent).toContain('Chưa tải được dải cột của nhiệm vụ');

    (fixture.componentInstance as unknown as { saveDraft: () => void }).saveDraft();
    (fixture.componentInstance as unknown as { submit: () => void }).submit();
    fixture.detectChanges();

    expect(confirmTowers).not.toHaveBeenCalled();
    expect(updateDraft).not.toHaveBeenCalled();
    expect(dispatchDraft).not.toHaveBeenCalled();
  });

  it('B-1: blocks save/submit when targets contain towers outside MF01 scope', () => {
    const { fixture, root, confirmTowers, updateDraft, dispatchDraft } = setup(
      makeMission(['t1', 't-outside']),
    );

    expect(checkedTowerIds(root)).toEqual([]);
    expect(root.textContent).toContain('Chưa tải được dải cột của nhiệm vụ');

    (fixture.componentInstance as unknown as { submit: () => void }).submit();
    fixture.detectChanges();

    expect(confirmTowers).not.toHaveBeenCalled();
    expect(updateDraft).not.toHaveBeenCalled();
    expect(dispatchDraft).not.toHaveBeenCalled();
  });

  it('Status: locks editing and blocks save/submit when mission.status is missing (no Draft fallback)', () => {
    const { fixture, root, toast, confirmTowers, updateDraft, dispatchDraft } = setup(
      makeMission(['t1', 't2'], { status: '' as Mission['status'] }),
    );

    const checkboxes = Array.from(
      root.querySelectorAll<HTMLInputElement>('input[data-draft-tower-id]'),
    );
    expect(checkboxes.every((c) => c.disabled)).toBe(true);

    const saveBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Lưu bản nháp'),
    );
    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(saveBtn?.disabled).toBe(true);
    expect(submitBtn?.disabled).toBe(true);

    const allText = `${root.textContent ?? ''} ${toast.toasts().map((t) => t.message).join(' ')}`;
    expect(allText).toContain('Chưa xác minh được trạng thái');

    (fixture.componentInstance as unknown as { submit: () => void }).submit();
    fixture.detectChanges();
    expect(confirmTowers).not.toHaveBeenCalled();
    expect(updateDraft).not.toHaveBeenCalled();
    expect(dispatchDraft).not.toHaveBeenCalled();
  });

  it('Q2+Status: locks editing, reports range saved, and does NOT dispatch when PUT /draft returns 409 INVALID_MISSION_STATE after PUT /towers succeeded', () => {
    const confirmTowers = vi.fn(() => of(null));
    const updateDraft = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { code: 'INVALID_MISSION_STATE', message: 'Mission is no longer Draft' },
          }),
      ),
    );
    const dispatchDraft = vi.fn(() => of(makeMission(['t1', 't2', 't3'])));
    const { fixture, root, toast } = setup(makeMission(['t1', 't2']), {
      confirmTowers,
      updateDraft,
      dispatchDraft,
    });

    const t3 = root.querySelector<HTMLInputElement>('input[data-draft-tower-id="t3"]');
    t3!.click();
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { submit: () => void }).submit();
    fixture.detectChanges();

    expect(confirmTowers).toHaveBeenCalledTimes(1);
    expect(updateDraft).toHaveBeenCalledTimes(1);
    expect(dispatchDraft).not.toHaveBeenCalled();

    const errorMsgs = toast.toasts().filter((t) => t.type === 'error').map((t) => t.message).join(' ');
    expect(errorMsgs).toContain('Phạm vi dải cột đã được lưu');
    expect(toast.toasts().some((t) => t.type === 'success')).toBe(false);

    const checkboxes = Array.from(
      root.querySelectorAll<HTMLInputElement>('input[data-draft-tower-id]'),
    );
    expect(checkboxes.every((c) => c.disabled)).toBe(true);
    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submitBtn?.disabled).toBe(true);
  });
});
