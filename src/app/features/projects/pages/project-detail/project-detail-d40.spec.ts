import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../../../core/toast/toast.service';
import { InspectionProjectDetail } from '../../../../models/projects.models';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectDetail } from './project-detail';

function makeDetail(
  status: 'Draft' | 'Active' | 'Completed' | 'Cancelled',
  lineIds: readonly string[],
): InspectionProjectDetail {
  const transmissionLines = lineIds.map((id) => ({
    id,
    lineCode: id === 'l2' ? 'LN-HCM-TDUC-172' : 'LN-HCM-TDUC-171',
    name: id === 'l2' ? 'Đường dây 172' : 'Đường dây 171',
  }));
  const project = {
    id: 'p1',
    projectCode: 'DKT-2026-01',
    name: 'Đợt kiểm tra nhiều tuyến',
    description: null,
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    transmissionLines,
    managerId: 'u1',
    managerName: 'Nguyễn Văn An',
    status,
    startDate: '2026-12-01T00:00:00Z',
    endDate: '2026-12-31T00:00:00Z',
    earlyCloseReason: null,
    closedAt: null,
    towerCount: lineIds.length,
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
  } as unknown as InspectionProjectDetail['project'];

  return {
    project,
    towers: lineIds.map((lineId, idx) => ({
      towerId: `t${idx + 1}`,
      towerCode: `HCM-TNP-T0${idx + 1}`,
      transmissionLineId: lineId,
      transmissionLineCode: lineId === 'l2' ? 'LN-HCM-TDUC-172' : 'LN-HCM-TDUC-171',
      sequenceOrder: idx + 1,
      towerType: 'Cột thép',
    })),
    missions: [],
  };
}

describe('ProjectDetail D-40 (FE-REQ-236)', () => {
  let fixture: ComponentFixture<ProjectDetail>;
  let api: Record<'get' | 'activate' | 'complete' | 'cancel', ReturnType<typeof vi.fn>>;

  async function setup(): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [ProjectDetail],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: api },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(ProjectDetail);
    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    api = {
      get: vi.fn().mockReturnValue(of(makeDetail('Active', ['l1', 'l2']))),
      activate: vi.fn(),
      complete: vi.fn(),
      cancel: vi.fn(),
    };
  });

  it('FR-003: displays all assigned transmissionLines[], keeps scope towers read-only, and removes makeup tab', async () => {
    const root = await setup();
    expect(root.textContent).toContain('LN-HCM-TDUC-171');
    expect(root.textContent).toContain('Đường dây 171');
    expect(root.textContent).toContain('LN-HCM-TDUC-172');
    expect(root.textContent).toContain('Đường dây 172');
    expect(root.textContent).toContain('HCM-TNP-T01');

    const tabs = [...root.querySelectorAll('[role="tab"]')].map((el) => el.textContent?.trim() ?? '');
    expect(tabs).toHaveLength(2);
    expect(tabs.some((t) => t.includes('Cột chờ bay bù'))).toBe(false);
    expect(root.textContent).not.toContain('Gán đường dây');
  });

  it('FR-002 + FR-003: shows legacy line assignment CTA for Draft/Active without lines and hides it when Completed/Cancelled', async () => {
    api.get.mockReturnValue(of(makeDetail('Active', [])));
    const root = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(root.textContent).toContain('Chưa gán đường dây');
    const assignBtn = [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Gán đường dây'),
    );
    expect(assignBtn).toBeDefined();
    assignBtn!.click();
    expect(navigate).toHaveBeenCalledWith(['/projects', 'p1', 'edit']);

    TestBed.resetTestingModule();
    api.get.mockReturnValue(of(makeDetail('Completed', [])));
    const closedRoot = await setup();
    const closedAssignBtn = [...closedRoot.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Gán đường dây'),
    );
    expect(closedAssignBtn).toBeUndefined();
  });
});
