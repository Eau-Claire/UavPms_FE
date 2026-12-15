import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { InspectionProjectSummary, ProjectPage } from '../../../../models/projects.models';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectList } from './project-list';

const project: InspectionProjectSummary = {
  id: 'p1', projectCode: 'DA-2026-01', name: 'Dự án thử nghiệm', description: null, regionId: 'r1', regionName: 'Khu vực A',
  managerId: null, managerName: null, status: 'Active', startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-31T00:00:00Z',
  earlyCloseReason: null, closedAt: null, towerCount: 4, completedMissionCount: 1, eligibleMissionCount: 4,
  draftMissionCount: 0, cancelledMissionCount: 0, missionProgressPercent: 25, canComplete: true, requiresScopeReductionReason: true,
  activeMissionCount: 0, createdAt: null, updatedAt: null,
};
const page: ProjectPage = { items: [project], pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 } };

interface Harness {
  loadError(): string;
}

describe('ProjectList (FE-REQ-202)', () => {
  let fixture: ComponentFixture<ProjectList>;
  let api: Record<'list', ReturnType<typeof vi.fn>>;

  const setup = async () => {
    TestBed.configureTestingModule({
      imports: [ProjectList],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: api },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Khu vực A' }]) } },
        { provide: LinesApi, useValue: { listAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(ProjectList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const harness = () => fixture.componentInstance as unknown as Harness;

  beforeEach(() => {
    api = { list: vi.fn().mockReturnValue(of(page)) };
  });

  it('HC-04: loads page 1 and shows status as semantic text with only a "Chi tiết" action (Quiet Chrome)', async () => {
    await setup();
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('DA-2026-01');
    expect(root.textContent).toContain('Đang triển khai');
    const actions = [...root.querySelectorAll('tbody .col-sticky-right')].map((cell) => cell.textContent?.trim());
    expect(actions).toEqual(['Chi tiết']);
  });

  it('FE-REQ-216: opens a draft in the edit form', async () => {
    api.list.mockReturnValue(of({ ...page, items: [{ ...project, status: 'Draft' }] }));
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('tbody .app-btn-action')?.getAttribute('href')).toBe('/projects/p1/edit');
  });

  it('shows the real 403 error instead of an empty table', async () => {
    api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })));
    await setup();
    expect(harness().loadError()).not.toBe('');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Chưa tải được danh sách đợt kiểm tra.');
  });

  it('FR-001 (FE-REQ-211): clicking Tạo đợt kiểm tra navigates to /projects/new without opening modal', async () => {
    await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;
    const createBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Tạo đợt kiểm tra',
    )!;
    createBtn.click();
    expect(navigate).toHaveBeenCalledWith(['/projects/new']);
    expect(root.querySelector('app-project-form-dialog')).toBeNull();
  });
});
