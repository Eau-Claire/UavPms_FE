import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { InspectionProjectSummary, ProjectPage } from '../../../../models/projects.models';
import { businessErrorMessage } from '../../../../shared/errors/business-error-messages';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectList } from './project-list';

const project: InspectionProjectSummary = {
  id: 'p1', projectCode: 'DA-2026-01', name: 'Dự án thử nghiệm', description: null, regionId: 'r1', regionName: 'Khu vực A',
  managerId: null, managerName: null, status: 'Active', startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-31T00:00:00Z',
  earlyCloseReason: null, closedAt: null, totalScopeTowerCount: 4, inspectedTowerCount: 1, progressPercent: 25,
  activeMissionCount: 0, createdAt: null, updatedAt: null,
};
const page: ProjectPage = { items: [project], pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 } };

interface Harness {
  create(request: unknown): void;
  formError(): string;
  loadError(): string;
}

describe('ProjectList (FE-REQ-202)', () => {
  let fixture: ComponentFixture<ProjectList>;
  let api: Record<'list' | 'create', ReturnType<typeof vi.fn>>;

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
    api = { list: vi.fn().mockReturnValue(of(page)), create: vi.fn().mockReturnValue(of({ ...project, id: 'p9', status: 'Draft' })) };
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

  it('shows the real 403 error instead of an empty table', async () => {
    api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })));
    await setup();
    expect(harness().loadError()).not.toBe('');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Chưa tải được danh sách đợt kiểm tra.');
  });

  it('creates a project and opens its detail page', async () => {
    await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    harness().create({ projectCode: 'DA-9', name: 'X', regionId: 'r1', startDate: 'a', endDate: 'b' });
    expect(navigate).toHaveBeenCalledWith(['/projects', 'p9']);
  });

  it('shows the mapped 409 PROJECT_DATE_RANGE_CONFLICT message in the form', async () => {
    api.create.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode: 'PROJECT_DATE_RANGE_CONFLICT', message: 'raw' } })),
    );
    await setup();
    harness().create({ projectCode: 'DA-9', name: 'X', regionId: 'r1', startDate: 'a', endDate: 'b' });
    expect(harness().formError()).toContain(businessErrorMessage('PROJECT_DATE_RANGE_CONFLICT')!);
  });
});
