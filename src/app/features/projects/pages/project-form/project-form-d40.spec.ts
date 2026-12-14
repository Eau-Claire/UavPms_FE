import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectDetail } from '../../../../models/projects.models';
import { businessErrorMessage } from '../../../../shared/errors/business-error-messages';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectScopeApi, ProjectScopeSnapshot } from '../../data-access/project-scope-api';
import { PROJECT_SCOPE_MAP_FACTORY, ProjectForm } from './project-form';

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
    towerCount: 3,
    activeSpanCount: 2,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'l-inactive',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-999',
    name: 'Đường dây ngừng hoạt động',
    voltageKv: 110,
    description: null,
    isActive: false,
    towerCount: 2,
    activeSpanCount: 1,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'l-r2',
    regionId: 'r2',
    regionName: 'Phường An Phú',
    lineCode: 'LN-HCM-AP-201',
    name: 'Đường dây An Phú',
    voltageKv: 110,
    description: null,
    isActive: true,
    towerCount: 4,
    activeSpanCount: 3,
    createdAt: null,
    updatedAt: null,
  },
];

const EMPTY_SCOPE: ProjectScopeSnapshot = { towers: [], spans: [] };

function makeDetail(
  status: 'Draft' | 'Active' | 'Completed' | 'Cancelled',
  options: { lineIds?: readonly string[]; hasMission?: boolean; withTowers?: boolean } = {},
): InspectionProjectDetail {
  const lineIds = options.lineIds ?? ['l1'];
  const includeTowers = options.withTowers ?? lineIds.length > 0;
  const transmissionLines = lineIds.map((id) => ({
    id,
    lineCode: id === 'l2' ? 'LN-HCM-TDUC-172' : 'LN-HCM-TDUC-171',
    name: id === 'l2' ? 'Đường dây 172' : 'Đường dây 171',
  }));
  const project = {
    id: 'p1',
    projectCode: 'DKT-2026-01',
    name: 'Đợt kiểm tra Khu CNC',
    description: 'Kiểm tra định kỳ Q4',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    transmissionLines,
    managerId: 'u1',
    managerName: 'An Nguyen',
    status,
    startDate: '2026-12-10T00:00:00Z',
    endDate: '2026-12-20T16:59:59Z',
    earlyCloseReason: null,
    closedAt: null,
    towerCount: includeTowers ? lineIds.length * 2 : 0,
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
  } as unknown as InspectionProjectDetail['project'];

  return {
    project,
    towers: includeTowers
      ? lineIds.map((lineId, idx) => ({
          towerId: `t${idx + 1}`,
          towerCode: `HCM-TNP-T0${idx + 1}`,
          transmissionLineId: lineId,
          transmissionLineCode: lineId === 'l2' ? 'LN-HCM-TDUC-172' : 'LN-HCM-TDUC-171',
          sequenceOrder: idx + 1,
          towerType: 'Cột thép',
        }))
      : [],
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

describe('ProjectForm D-40 (FE-REQ-236)', () => {
  let fixture: ComponentFixture<ProjectForm>;
  let projectsApi: Record<'get' | 'create' | 'update' | 'activate', ReturnType<typeof vi.fn>>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  async function setup(projectId?: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [ProjectForm],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: projectsApi },
        { provide: ProjectScopeApi, useValue: { getRegionScope: () => of(EMPTY_SCOPE) } },
        { provide: RegionsApi, useValue: { getAll: () => of(REGIONS) } },
        { provide: LinesApi, useValue: { listAll: () => of(LINES) } },
        { provide: ToastService, useValue: toast },
        { provide: PROJECT_SCOPE_MAP_FACTORY, useValue: () => null },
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

  function toggleLine(root: HTMLElement, lineId: string, checked = true): void {
    const input = root.querySelector<HTMLInputElement>(`input[data-line-id="${lineId}"]`)!;
    input.checked = checked;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    projectsApi = {
      get: vi.fn().mockReturnValue(of(makeDetail('Draft'))),
      create: vi.fn().mockReturnValue(of(makeDetail('Draft').project)),
      update: vi.fn().mockReturnValue(of(makeDetail('Draft').project)),
      activate: vi.fn().mockReturnValue(of(makeDetail('Active').project)),
    };
    toast = { success: vi.fn(), error: vi.fn() };
  });

  it('FR-001: hides inactive lines, selects multiple same-region lines, clears on region switch, and POSTs transmissionLineIds[]', async () => {
    const root = await setup();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    selectRegion(root, 'r1');
    expect(root.querySelector('input[data-line-id="l1"]')).not.toBeNull();
    expect(root.querySelector('input[data-line-id="l2"]')).not.toBeNull();
    expect(root.querySelector('input[data-line-id="l-inactive"]')).toBeNull();
    expect(root.querySelector('input[data-line-id="l-r2"]')).toBeNull();

    toggleLine(root, 'l1', true);
    toggleLine(root, 'l2', true);
    expect(root.querySelectorAll('input[data-line-id]:checked')).toHaveLength(2);

    selectRegion(root, 'r2');
    expect(root.querySelectorAll('input[data-line-id]:checked')).toHaveLength(0);

    setInput(root, '#project-code', 'DKT-2026-20');
    setInput(root, '#project-name', 'Đợt An Phú');
    setInput(root, '#project-start', '10/12/2026');
    setInput(root, '#project-end', '20/12/2026');
    toggleLine(root, 'l-r2', true);

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ transmissionLineIds: ['l-r2'] }),
    );
    const body = projectsApi.create.mock.calls[0][0] as Record<string, unknown>;
    expect(body).not.toHaveProperty('towerIds');
    expect(body).not.toHaveProperty('transmissionLineId');
  });

  it('FR-002: reads initial lines from transmissionLines[], allows Draft without missions to replace lines and keeps region unlocked', async () => {
    // Không có towers[] để chứng minh Form đọc từ project.transmissionLines[].
    projectsApi.get.mockReturnValue(of(makeDetail('Draft', { lineIds: ['l1'], hasMission: false, withTowers: false })));
    const root = await setup('p1');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(root.querySelector<HTMLSelectElement>('#project-region')!.disabled).toBe(false);
    expect(root.querySelector<HTMLInputElement>('input[data-line-id="l1"]')!.checked).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[data-line-id="l1"]')!.disabled).toBe(false);

    toggleLine(root, 'l1', false);
    toggleLine(root, 'l2', true);

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.update).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ transmissionLineIds: ['l2'] }),
    );
  });

  it('FR-002: sends transmissionLineIds: null (never []) when line set is unchanged on edit', async () => {
    projectsApi.get.mockReturnValue(of(makeDetail('Active', { lineIds: ['l1'], hasMission: true })));
    const root = await setup('p1');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    setInput(root, '#project-name', 'Đợt đổi tên');
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.update).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ name: 'Đợt đổi tên', transmissionLineIds: null }),
    );
  });

  it('FR-002: Active locks persisted lines, allows adding new lines via PUT, and allows 0-line legacy project to add lines', async () => {
    projectsApi.get.mockReturnValue(of(makeDetail('Active', { lineIds: ['l1'] })));
    const root = await setup('p1');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(root.querySelector<HTMLInputElement>('input[data-line-id="l1"]')!.disabled).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[data-line-id="l2"]')!.disabled).toBe(false);

    toggleLine(root, 'l2', true);
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.update).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ transmissionLineIds: ['l1', 'l2'] }),
    );

    TestBed.resetTestingModule();
    projectsApi.get.mockReturnValue(of(makeDetail('Active', { lineIds: [], withTowers: false })));
    const legacyRoot = await setup('p1');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(legacyRoot.querySelector<HTMLInputElement>('input[data-line-id="l1"]')!.disabled).toBe(false);
    toggleLine(legacyRoot, 'l1', true);
    legacyRoot.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(projectsApi.update).toHaveBeenLastCalledWith(
      'p1',
      expect.objectContaining({ transmissionLineIds: ['l1'] }),
    );
  });

  it('FR-004 + HC-02: surfaces 409 PROJECT_LINE_LOCKED and keeps form without success toast', async () => {
    projectsApi.get.mockReturnValue(of(makeDetail('Active', { lineIds: ['l1'] })));
    projectsApi.update.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { errorCode: 'PROJECT_LINE_LOCKED', message: 'PROJECT_LINE_LOCKED: raw' },
          }),
      ),
    );
    const root = await setup('p1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    toggleLine(root, 'l2', true);
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(root.textContent).toContain(businessErrorMessage('PROJECT_LINE_LOCKED')!);
    expect(toast.success).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(root.querySelector('#project-name')).not.toBeNull();
  });

  it('FR-004 + HC-02: maps 400/401/403/404/409/500 errors cleanly and keeps Completed/Cancelled read-only', async () => {
    const errors: readonly { status: number; code: string }[] = [
      { status: 400, code: 'VALIDATION_ERROR' },
      { status: 400, code: 'PROJECT_LINE_INACTIVE' },
      { status: 400, code: 'PROJECT_LINE_REGION_MISMATCH' },
      { status: 401, code: 'AUTHENTICATION_REQUIRED' },
      { status: 403, code: 'REGION_OUTSIDE_MANAGER_SCOPE' },
      { status: 404, code: 'NOT_FOUND' },
      { status: 409, code: 'PROJECT_REGION_LOCKED' },
      { status: 500, code: 'INTERNAL_ERROR' },
    ];

    for (const item of errors) {
      TestBed.resetTestingModule();
      projectsApi = {
        get: vi.fn().mockReturnValue(of(makeDetail('Draft'))),
        create: vi.fn().mockReturnValue(
          throwError(
            () =>
              new HttpErrorResponse({
                status: item.status,
                error: { errorCode: item.code, message: `${item.code}: raw` },
              }),
          ),
        ),
        update: vi.fn(),
        activate: vi.fn(),
      };
      toast = { success: vi.fn(), error: vi.fn() };

      const root = await setup();
      setInput(root, '#project-code', 'DKT-ERR');
      setInput(root, '#project-name', 'Đợt lỗi');
      selectRegion(root, 'r1');
      setInput(root, '#project-start', '10/12/2026');
      setInput(root, '#project-end', '20/12/2026');
      toggleLine(root, 'l1', true);

      root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      fixture.detectChanges();

      const expected = businessErrorMessage(item.code);
      if (expected) expect(root.textContent).toContain(expected);
      else expect(root.querySelector('.app-error-banner')?.textContent?.trim().length).toBeGreaterThan(0);
      expect(toast.success).not.toHaveBeenCalled();
    }

    TestBed.resetTestingModule();
    projectsApi.get.mockReturnValue(of(makeDetail('Cancelled', { lineIds: [], withTowers: false })));
    const cancelledRoot = await setup('p1');
    expect(cancelledRoot.querySelector('button[type="submit"]')).toBeNull();
    expect(cancelledRoot.textContent).toContain('không thể chỉnh sửa');
  });
});
