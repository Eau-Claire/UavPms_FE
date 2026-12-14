import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectDetail } from '../../../../models/projects.models';
import { businessErrorMessage } from '../../../../shared/errors/business-error-messages';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectScopeApi, ProjectScopeSnapshot } from '../../data-access/project-scope-api';
import { ProjectForm } from './project-form';

const REGIONS: readonly RegionLookup[] = [
  { id: 'r1', name: 'Phường Tăng Nhơn Phú', code: 'HCM-TNP', type: 'Ward' },
  { id: 'r2', name: 'Phường An Phú', code: 'HCM-AP', type: 'Ward' },
];

const LINES: readonly TransmissionLineSummary[] = [
  {
    id: 'l1',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-171',
    name: 'Đường dây 171',
    voltageKv: 110,
    description: null,
    isActive: true,
    towerCount: 2,
    activeSpanCount: 1,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'l2',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-172',
    name: 'Đường dây 172',
    voltageKv: 110,
    description: null,
    isActive: true,
    towerCount: 1,
    activeSpanCount: 0,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'l-other',
    regionId: 'r2',
    regionName: 'Phường An Phú',
    lineCode: 'LN-HCM-TDUC-AP',
    name: 'Đường dây An Phú',
    voltageKv: 110,
    description: null,
    isActive: true,
    towerCount: 1,
    activeSpanCount: 0,
    createdAt: null,
    updatedAt: null,
  },
];

const SCOPE_R1: ProjectScopeSnapshot = {
  towers: [
    {
      id: 't1',
      towerCode: 'HCM-TNP-171-T01',
      transmissionLineId: 'l1',
      sequenceOrder: 1,
      towerType: 'Cột thép néo góc',
      address: 'Đầu trục D1',
      latitude: 10.8522,
      longitude: 106.7865,
    },
    {
      id: 't2',
      towerCode: 'HCM-TNP-171-T02',
      transmissionLineId: 'l1',
      sequenceOrder: 2,
      towerType: 'Cột thép đỡ thẳng',
      address: 'Trục D1',
      latitude: 10.8529,
      longitude: 106.7902,
    },
    {
      id: 't3',
      towerCode: 'HCM-TNP-172-T01',
      transmissionLineId: 'l2',
      sequenceOrder: 1,
      towerType: 'Cột thép đơn thân',
      address: 'Trục D2',
      latitude: 10.8458,
      longitude: 106.7882,
    },
  ],
  spans: [
    {
      id: 's1',
      transmissionLineId: 'l1',
      coordinates: [
        [106.7865, 10.8522],
        [106.7902, 10.8529],
      ],
    },
  ],
};

function projectDetail(
  status: 'Draft' | 'Active' | 'Completed' | 'Cancelled',
  options: { towerIds?: string[]; hasMission?: boolean } = {},
): InspectionProjectDetail {
  const towerIds = options.towerIds ?? ['t1', 't2'];
  return {
    project: {
      id: 'p1',
      projectCode: 'DKT-2026-01',
      name: 'Đợt kiểm tra Khu CNC',
      description: 'Kiểm tra định kỳ Q4',
      regionId: 'r1',
      regionName: 'Phường Tăng Nhơn Phú',
      managerId: 'u1',
      managerName: 'An Nguyen',
      status,
      startDate: '2026-12-10T00:00:00Z',
      endDate: '2026-12-20T16:59:59Z',
      earlyCloseReason: null,
      closedAt: null,
      towerCount: towerIds.length,
      completedMissionCount: 0,
      eligibleMissionCount: options.hasMission ? 1 : 0,
      draftMissionCount: 0,
      cancelledMissionCount: 0,
      missionProgressPercent: options.hasMission ? 0 : null,
      canComplete: true,
      requiresScopeReductionReason: false,
      activeMissionCount: options.hasMission ? 1 : 0,
      createdAt: '2026-12-08T00:00:00Z',
      updatedAt: null,
    },
    towers: towerIds.map((towerId, idx) => ({
      towerId,
      towerCode: towerId.toUpperCase(),
      transmissionLineId: towerId === 't3' ? 'l2' : 'l1',
      transmissionLineCode: towerId === 't3' ? 'LN-HCM-TDUC-172' : 'LN-HCM-TDUC-171',
      sequenceOrder: idx + 1,
      towerType: 'Cột thép',
    })),
    missions: options.hasMission
      ? [
          {
            id: 'm1',
            missionCode: 'MS-01',
            title: 'Nhiệm vụ 1',
            status: 'Scheduled',
            plannedStart: null,
            plannedEnd: null,
            createdAt: null,
          },
        ]
      : [],
  };
}

describe('ProjectForm (FE-REQ-211-project-create-edit-page)', () => {
  let fixture: ComponentFixture<ProjectForm>;
  let projectsApi: Record<'get' | 'create' | 'update' | 'updateTowers' | 'activate', ReturnType<typeof vi.fn>>;
  let scopeApi: Record<'getRegionScope', ReturnType<typeof vi.fn>>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  async function setup(projectId?: string) {
    TestBed.configureTestingModule({
      imports: [ProjectForm],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: projectsApi },
        { provide: ProjectScopeApi, useValue: scopeApi },
        { provide: RegionsApi, useValue: { getAll: () => of(REGIONS) } },
        { provide: LinesApi, useValue: { listAll: () => of(LINES) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(ProjectForm);
    if (projectId) fixture.componentRef.setInput('id', projectId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function setInput(root: HTMLElement, selector: string, value: string): void {
    const el = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function selectRegion(root: HTMLElement, regionId: string): void {
    const select = root.querySelector<HTMLSelectElement>('#project-region')!;
    select.value = regionId;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    projectsApi = {
      get: vi.fn().mockReturnValue(of(projectDetail('Draft'))),
      create: vi.fn().mockReturnValue(of(projectDetail('Draft').project)),
      update: vi.fn().mockReturnValue(of(projectDetail('Draft').project)),
      updateTowers: vi.fn().mockReturnValue(of(projectDetail('Draft'))),
      activate: vi.fn().mockReturnValue(of(projectDetail('Active').project)),
    };
    scopeApi = {
      getRegionScope: vi.fn().mockReturnValue(of(SCOPE_R1)),
    };
    toast = { success: vi.fn(), error: vi.fn() };
  });

  it('FR-002 + HC-04: renders 2-column layout with local scope map, EVN terminology, and .app-btn-primary / .app-btn-secondary', async () => {
    const root = await setup();
    expect(root.querySelector('#project-scope-map')).not.toBeNull();
    expect(root.textContent).toContain('Đợt kiểm tra');
    expect(root.textContent).toContain('Đường dây');
    expect(root.textContent).toContain('Vị trí cột');
    expect(root.textContent).toContain('Bản đồ phạm vi');

    const submit = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.classList.contains('app-btn-primary')).toBe(true);
    const cancel = root.querySelector<HTMLElement>('a.app-btn-secondary');
    expect(cancel).not.toBeNull();
  });

  it('FR-002: lists only region lines with tower counts and supports selecting and clearing all lines', async () => {
    const root = await setup();
    selectRegion(root, 'r1');
    const scope = root.querySelector('input[data-line-id="l1"]')!.closest('label')!;
    expect(scope.textContent).toContain('2 cột');
    expect(root.querySelector('[data-tower-id]')).toBeNull();
    expect(root.querySelector('input[data-line-id="l-other"]')).toBeNull();

    const buttons = [...root.querySelectorAll('button')];
    buttons.find((button) => button.textContent?.trim() === 'Chọn tất cả')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('input[data-line-id]:checked')).toHaveLength(2);
    buttons.find((button) => button.textContent?.trim() === 'Bỏ chọn')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('input[data-line-id]:checked')).toHaveLength(0);
  });

  it('FR-005: suggests an editable project code on create and preserves the existing code on edit', async () => {
    const root = await setup();
    const input = root.querySelector<HTMLInputElement>('#project-code')!;
    expect(input.value).toMatch(/^DKT-[0-9]{8}-[A-Z0-9]{4}$/);
    setInput(root, '#project-code', 'DKT-MANUAL');
    fixture.detectChanges();
    expect(input.value).toBe('DKT-MANUAL');

    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector<HTMLInputElement>('#project-code')!.value).toBe('DKT-2026-01');
  });

  it('FR-004: creates a project with transmissionLineIds only for scope', async () => {
    const root = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    setInput(root, '#project-code', 'DKT-2026-09');
    setInput(root, '#project-name', 'Đợt kiểm tra Khu CNC');
    selectRegion(root, 'r1');
    setInput(root, '#project-start', '10/12/2026');
    setInput(root, '#project-end', '20/12/2026');

    expect(scopeApi.getRegionScope).toHaveBeenCalledWith('r1');
    expect(root.textContent).toContain('LN-HCM-TDUC-171');
    expect(root.textContent).not.toContain('LN-HCM-TDUC-AP');

    const lineCheckbox = root.querySelector<HTMLInputElement>('input[data-line-id="l1"]')!;
    lineCheckbox.checked = true;
    lineCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(root.textContent).toContain('Đã chọn 1 đường dây · 2 vị trí cột');

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        projectCode: 'DKT-2026-09',
        name: 'Đợt kiểm tra Khu CNC',
        regionId: 'r1',
        transmissionLineIds: ['l1'],
      }),
    );
    expect(projectsApi.create.mock.calls[0][0]).not.toHaveProperty('towerIds');
    expect(projectsApi.activate).toHaveBeenCalledExactlyOnceWith('p1');
    expect(navigate).toHaveBeenCalledWith(['/projects', 'p1']);
  });

  it('FE-REQ-216: saves and updates the same draft without leaving the form', async () => {
    const root = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    setInput(root, '#project-name', 'Đợt kiểm tra');
    selectRegion(root, 'r1');
    setInput(root, '#project-start', '10/12/2026');
    setInput(root, '#project-end', '20/12/2026');
    const draftButton = () => [...root.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === 'Lưu bản nháp')!;
    expect(draftButton()).toBeDefined();
    draftButton().click();
    fixture.detectChanges();
    expect(root.querySelector('.page-title-row')?.textContent).toContain('Bản nháp');
    expect(toast.success).toHaveBeenCalledWith('Đã lưu bản nháp đợt kiểm tra.');
    draftButton().click();
    expect(projectsApi.create).toHaveBeenCalledTimes(1);
    expect(projectsApi.update).toHaveBeenCalledWith('p1', expect.any(Object));
    expect(projectsApi.activate).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalledWith(['/projects', 'p1']);
  });

  it('FR-004: validates end date >= start date and surfaces 409 PROJECT_DATE_RANGE_CONFLICT on create', async () => {
    const root = await setup();
    setInput(root, '#project-code', 'DKT-2026-09');
    setInput(root, '#project-name', 'Đợt kiểm tra');
    selectRegion(root, 'r1');
    setInput(root, '#project-start', '20/12/2026');
    setInput(root, '#project-end', '10/12/2026');

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
    expect(projectsApi.create).not.toHaveBeenCalled();

    setInput(root, '#project-start', '10/12/2026');
    setInput(root, '#project-end', '20/12/2026');
    projectsApi.create.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { errorCode: 'PROJECT_DATE_RANGE_CONFLICT', message: 'raw' },
          }),
      ),
    );
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(root.textContent).toContain(businessErrorMessage('PROJECT_DATE_RANGE_CONFLICT')!);
  });

  it('FR-003 + FR-004: edit mode disables region when Active or has missions, sends transmissionLineIds: null when scope unchanged', async () => {
    projectsApi.get.mockReturnValue(of(projectDetail('Active', { towerIds: ['t1'], hasMission: true })));
    const root = await setup('p1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const regionSelect = root.querySelector<HTMLSelectElement>('#project-region')!;
    expect(regionSelect.disabled).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[data-line-id="l1"]')!.checked).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[data-line-id="l2"]')!.checked).toBe(false);

    setInput(root, '#project-name', 'Đợt kiểm tra Khu CNC (Cập nhật)');
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.update).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({
        name: 'Đợt kiểm tra Khu CNC (Cập nhật)',
        regionId: 'r1',
        transmissionLineIds: null,
      }),
    );
    expect(projectsApi.updateTowers).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/projects', 'p1']);
  });

  it('FR-004: edit mode sends changed line scope via PUT and surfaces 409 PROJECT_REGION_LOCKED', async () => {
    projectsApi.get.mockReturnValue(of(projectDetail('Draft', { towerIds: ['t1', 't2'] })));
    projectsApi.update.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { errorCode: 'PROJECT_REGION_LOCKED', message: 'raw' },
          }),
      ),
    );
    const root = await setup('p1');

    const lineCheckbox = root.querySelector<HTMLInputElement>('input[data-line-id="l2"]')!;
    lineCheckbox.checked = true;
    lineCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.update).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ transmissionLineIds: ['l1', 'l2'] }),
    );
    expect(projectsApi.updateTowers).not.toHaveBeenCalled();
    expect(root.textContent).toContain(businessErrorMessage('PROJECT_REGION_LOCKED')!);
  });

  it('FR-012 locks persisted Active fields and lines while allowing new lines via PUT', async () => {
    projectsApi.get.mockReturnValue(of(projectDetail('Active', { towerIds: ['t1'] })));
    const root = await setup('p1');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    for (const selector of ['#project-code', '#project-region', '#project-start', '[data-line-id="l1"]']) {
      expect(root.querySelector<HTMLInputElement>(selector)?.disabled).toBe(true);
    }
    root.querySelector<HTMLInputElement>('[data-line-id="l2"]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    expect(projectsApi.update).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ transmissionLineIds: ['l1', 'l2'] }),
    );
    expect(projectsApi.update.mock.calls[0][1]).not.toHaveProperty('towerIds');
    expect(projectsApi.updateTowers).not.toHaveBeenCalled();
  });

  it('FR-013 rejects a shorter Active window entered manually', async () => {
    projectsApi.get.mockReturnValue(of(projectDetail('Active', { towerIds: ['t1'] })));
    const root = await setup('p1');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    setInput(root, '#project-end', '19/12/2026');
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
    expect(projectsApi.update).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Ngày kết thúc không được sớm hơn ngày đã lưu');
  });

  it('FR-003: hides save button and shows non-editable state when project is Completed', async () => {
    projectsApi.get.mockReturnValue(of(projectDetail('Completed')));
    const root = await setup('p1');

    expect(root.querySelector('button[type="submit"]')).toBeNull();
    expect(root.textContent).toContain('không thể chỉnh sửa');
  });
});
