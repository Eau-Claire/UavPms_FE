import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { InspectionProjectDetail } from '../../../../models/projects.models';
import { businessErrorMessage } from '../../../../shared/errors/business-error-messages';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectDetail } from './project-detail';

const detail = (status: string, progressPercent: number | null): InspectionProjectDetail => ({
  project: {
    id: 'p1', projectCode: 'DA-2026-01', name: 'Dự án thử nghiệm', description: null, regionId: 'r1', regionName: 'Khu vực A',
    managerId: null, managerName: null, status, startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-31T00:00:00Z',
    earlyCloseReason: null, closedAt: null, totalScopeTowerCount: 2, inspectedTowerCount: 1, progressPercent,
    activeMissionCount: 1, createdAt: null, updatedAt: null,
  },
  towers: [
    { towerId: 't1', towerCode: 'C1', transmissionLineId: 'l1', transmissionLineCode: 'L110-A', sequenceOrder: 1, towerType: null, isInspected: true, lastConfirmedAt: null },
    { towerId: 't2', towerCode: 'C2', transmissionLineId: 'l1', transmissionLineCode: 'L110-A', sequenceOrder: 2, towerType: null, isInspected: false, lastConfirmedAt: null },
  ],
  missions: [{ id: 'm1', missionCode: 'MS-1', title: 'Bay 1', status: 'Scheduled', plannedStart: null, plannedEnd: null, createdAt: null }],
});
const emptyMakeup = { items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } };
const conflict = (errorCode: string) =>
  throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode, message: `${errorCode}: raw` } }));

interface Harness {
  confirmActivate(): void;
  confirmComplete(reason: string): void;
  confirmCancel(reason: string): void;
  toggleScopeLine(lineId: string, event: Event): void;
  saveScope(): void;
  actionError(): string;
  scopeError(): string;
  needsEarlyCloseReason(): boolean;
  notFound(): boolean;
  error(): string;
}

describe('ProjectDetail (FE-REQ-202)', () => {
  let fixture: ComponentFixture<ProjectDetail>;
  let api: Record<'get' | 'makeupTowers' | 'activate' | 'complete' | 'cancel' | 'updateTowers' | 'update', ReturnType<typeof vi.fn>>;

  const setup = async () => {
    TestBed.configureTestingModule({
      imports: [ProjectDetail],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: api },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        {
          provide: LinesApi,
          useValue: {
            listAll: () => of([
              { id: 'l1', regionId: 'r1', lineCode: 'L110-A', name: 'Tuyến A' },
              { id: 'l2', regionId: 'r1', lineCode: 'L110-B', name: 'Tuyến B' },
              { id: 'l9', regionId: 'r9', lineCode: 'L110-Z', name: 'Khác vùng' },
            ]),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(ProjectDetail);
    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const harness = () => fixture.componentInstance as unknown as Harness;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    api = {
      get: vi.fn().mockReturnValue(of(detail('Draft', 0))),
      makeupTowers: vi.fn().mockReturnValue(of(emptyMakeup)),
      activate: vi.fn().mockReturnValue(of(detail('Active', 0).project)),
      complete: vi.fn().mockReturnValue(of(detail('Completed', 50).project)),
      cancel: vi.fn().mockReturnValue(of(detail('Cancelled', 0).project)),
      updateTowers: vi.fn().mockReturnValue(of(detail('Draft', 0))),
      update: vi.fn().mockReturnValue(of(detail('Draft', 0).project)),
    };
  });

  it('shows info, scope towers, missions; Draft offers edit/activate/cancel only', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    expect(text()).toContain('DA-2026-01');
    expect(text()).toContain('Bản nháp');
    const buttons = [...root.querySelectorAll('.head-actions button')].map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['Hủy đợt kiểm tra', 'Chỉnh sửa', 'Kích hoạt']);
    expect(text()).not.toContain('Lưu phạm vi');
    expect(text()).not.toContain('L110-B');

    const missionTab = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) =>
      tab.textContent?.includes('Nhiệm vụ thuộc đợt kiểm tra'),
    );
    missionTab?.click();
    fixture.detectChanges();
    expect(text()).toContain('MS-1');
  });

  it('FR-014 shows Chưa kiểm tra in the makeup table', async () => {
    api.makeupTowers.mockReturnValue(of({
      ...emptyMakeup, pagination: { ...emptyMakeup.pagination, totalItems: 1 },
      items: [{ towerId: 't1', towerCode: 'C1', lastStatus: 'Pending' }],
    }));
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const makeupTab = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) =>
      tab.textContent?.includes('Cột chờ bay bù'),
    );
    makeupTab?.click();
    fixture.detectChanges();
    const row = root.querySelector<HTMLTableRowElement>('[aria-labelledby="project-makeup-title"] tbody tr');
    expect(row?.cells?.[3]?.textContent?.trim()).toBe('Chưa kiểm tra');
  });

  it('shows the mapped 409 PROJECT_HAS_ACTIVE_MISSIONS when cancel is rejected', async () => {
    api.get.mockReturnValue(of(detail('Active', 50)));
    api.cancel.mockReturnValue(conflict('PROJECT_HAS_ACTIVE_MISSIONS'));
    await setup();
    harness().confirmCancel('Thay đổi kế hoạch kiểm tra');
    expect(harness().actionError()).toBe(businessErrorMessage('PROJECT_HAS_ACTIVE_MISSIONS'));
    expect(harness().actionError()).not.toContain('raw');
  });

  it('requires an early-close reason below 100% and sends it on complete', async () => {
    api.get.mockReturnValue(of(detail('Active', 50)));
    await setup();
    expect(harness().needsEarlyCloseReason()).toBe(true);
    harness().confirmComplete('Hết thời gian của đợt kiểm tra');
    expect(api.complete).toHaveBeenCalledWith('p1', 'Hết thời gian của đợt kiểm tra');
  });

  it('completes at 100% without a reason', async () => {
    api.get.mockReturnValue(of(detail('Active', 100)));
    await setup();
    expect(harness().needsEarlyCloseReason()).toBe(false);
    harness().confirmComplete('');
    expect(api.complete).toHaveBeenCalledWith('p1', undefined);
  });

  it('treats 404 (outside region or deleted) as not found', async () => {
    api.get.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    await setup();
    expect(harness().notFound()).toBe(true);
    expect(text()).toContain('Không tìm thấy đợt kiểm tra');
  });

  it('shows a real error for 403 instead of an empty page', async () => {
    api.get.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })));
    await setup();
    expect(harness().notFound()).toBe(false);
    expect(harness().error()).not.toBe('');
  });

  it('FR-001 (FE-REQ-211): clicking Chỉnh sửa navigates to /projects/:id/edit without modal', async () => {
    await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;
    const editBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('.head-actions button')).find(
      (btn) => btn.textContent?.trim() === 'Chỉnh sửa',
    )!;
    editBtn.click();
    expect(navigate).toHaveBeenCalledWith(['/projects', 'p1', 'edit']);
    expect(root.querySelector('app-project-form-dialog')).toBeNull();
  });
});
