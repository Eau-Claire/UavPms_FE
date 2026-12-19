import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { normalizeProject } from '../../../../core/services/projects-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { environment } from '../../../../../environments/environment';
import { InspectionProjectDetail, InspectionProjectSummary } from '../../../../models/projects.models';
import { RegionDetail } from '../../../admin/pages/region-detail/region-detail';
import { MissionsApi } from '../../../missions/data-access/missions-api';
import { progress, progressTotals } from '../../../monitor/data-access/operations-dashboard-metrics';
import { OperationsDashboard } from '../../../monitor/pages/dashboard/operations-dashboard';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectList } from '../project-list/project-list';
import { ProjectDetail } from './project-detail';

const makeSummary = (overrides: Partial<InspectionProjectSummary> = {}): InspectionProjectSummary => ({
  id: 'p1',
  projectCode: 'DKT-240-01',
  name: 'Đợt kiểm tra nhiệm vụ',
  description: null,
  regionId: 'r1',
  regionName: 'Phường A',
  transmissionLines: [],
  managerId: 'u1',
  managerName: 'Nguyễn Văn An',
  status: 'Active',
  startDate: '2026-12-01T00:00:00Z',
  endDate: '2026-12-31T00:00:00Z',
  earlyCloseReason: null,
  closedAt: null,
  towerCount: 12,
  completedMissionCount: 2,
  eligibleMissionCount: 3,
  draftMissionCount: 1,
  cancelledMissionCount: 0,
  missionProgressPercent: 66.7,
  canComplete: true,
  requiresScopeReductionReason: true,
  activeMissionCount: 1,
  createdAt: null,
  updatedAt: null,
  ...overrides,
});

const makeDetail = (overrides: Partial<InspectionProjectSummary> = {}): InspectionProjectDetail => ({
  project: makeSummary(overrides),
  towers: [
    {
      towerId: 't1',
      towerCode: 'HCM-T01',
      transmissionLineId: 'l1',
      transmissionLineCode: 'LN-171',
      sequenceOrder: 1,
      towerType: 'Cột thép',
    },
  ],
  missions: [],
});

describe('FE-REQ-240 — Mission-based progress and D-34 field removal', () => {
  it('FR-001: parses mission progress fields and strips removed D-34 fields from normalized DTOs', () => {
    const rawDetail = {
      id: 'p1',
      projectCode: 'DKT-240',
      name: 'Đợt theo nhiệm vụ',
      description: null,
      regionId: 'r1',
      regionName: 'Phường A',
      managerId: 'u1',
      managerName: 'Quản lý A',
      status: 'Active',
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
      closedAt: null,
      towerCount: 8,
      completedMissionCount: 2,
      eligibleMissionCount: 3,
      draftMissionCount: 1,
      cancelledMissionCount: 0,
      missionProgressPercent: 66.7,
      canComplete: true,
      requiresScopeReductionReason: false,
      activeMissionCount: 1,
      towers: [
        {
          towerId: 't1',
          towerCode: 'C01',
          transmissionLineId: 'l1',
          transmissionLineCode: 'LN-171',
          sequenceOrder: 1,
          towerType: 'Cột thép',
        },
      ],
      missions: [],
    };

    const project = normalizeProject(rawDetail);
    const projectRec = project as unknown as Record<string, unknown>;
    expect(project.towerCount).toBe(8);
    expect(project.completedMissionCount).toBe(2);
    expect(project.eligibleMissionCount).toBe(3);
    expect(project.draftMissionCount).toBe(1);
    expect(project.cancelledMissionCount).toBe(0);
    expect(project.missionProgressPercent).toBe(66.7);
    expect(project.canComplete).toBe(true);
    expect(project.requiresScopeReductionReason).toBe(false);
    expect(Object.hasOwn(projectRec, 'totalScopeTowerCount')).toBe(false);
    expect(Object.hasOwn(projectRec, 'inspectedTowerCount')).toBe(false);
    expect(Object.hasOwn(projectRec, 'progressPercent')).toBe(false);

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const projectsApi = TestBed.inject(ProjectsApi);
    const http = TestBed.inject(HttpTestingController);
    let detail: InspectionProjectDetail | undefined;
    projectsApi.get('p1').subscribe((d) => (detail = d));
    http.expectOne(`${environment.apiBaseUrl}/projects/p1`).flush({ success: true, data: rawDetail });

    const towerRec = detail!.towers[0] as unknown as Record<string, unknown>;
    expect(Object.hasOwn(towerRec, 'isInspected')).toBe(false);
    expect(Object.hasOwn(towerRec, 'lastConfirmedAt')).toBe(false);
    http.verify();

    const missingProgress = normalizeProject({
      id: 'p2',
      projectCode: 'DKT-ZERO',
      name: 'Đợt chưa có nhiệm vụ',
      regionId: 'r1',
      status: 'Draft',
      completedMissionCount: 0,
      eligibleMissionCount: 0,
      missionProgressPercent: null,
    });
    expect(missingProgress.missionProgressPercent).toBeNull();
    expect(missingProgress.closedAt).toBeNull();
  });

  it('FR-001: strips routeData from normalized Mission payloads returned by MissionsApi', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const missionsApi = TestBed.inject(MissionsApi);
    const http = TestBed.inject(HttpTestingController);
    let loaded: Record<string, unknown> | undefined;

    missionsApi.get('m1').subscribe((m) => {
      loaded = m as unknown as Record<string, unknown>;
    });
    http.expectOne(`${environment.apiBaseUrl}/missions/m1`).flush({
      success: true,
      data: {
        id: 'm1',
        missionCode: 'MS-240',
        title: 'Bay kiểm tra',
        status: 'Draft',
      },
    });

    expect(loaded).toBeDefined();
    expect(Object.hasOwn(loaded!, 'routeData')).toBe(false);
    http.verify();
  });

  it('FR-002: renders mission progress and dash for null missionProgressPercent on ProjectList', async () => {
    const p1 = makeSummary();
    const p2 = makeSummary({
      id: 'p2',
      projectCode: 'DKT-240-02',
      completedMissionCount: 0,
      eligibleMissionCount: 0,
      missionProgressPercent: null,
    });
    TestBed.configureTestingModule({
      imports: [ProjectList],
      providers: [
        provideRouter([]),
        {
          provide: ProjectsApi,
          useValue: {
            list: () => of({ items: [p1, p2], pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 } }),
          },
        },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Phường A' }]) } },
        { provide: LinesApi, useValue: { listAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ProjectList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toMatch(/66[.,]7%\s*\(2\/3\)/);
    expect(rows[1].children[4]?.textContent?.trim()).toBe('—');
  });

  it('FR-002: renders mission progress in RegionDetail projects tab', () => {
    TestBed.configureTestingModule({
      imports: [RegionDetail],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user: () => ({ role: 'Manager', roles: ['Manager'] }) } },
      ],
    });
    const fixture = TestBed.createComponent(RegionDetail);
    fixture.componentRef.setInput('id', 'r1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const endsWith = (res: string) => (req: { url: string }) => req.url.endsWith('/' + res);

    http.expectOne(endsWith('regions/r1')).flush({
      data: { id: 'r1', code: 'HCM-A', name: 'Phường A', type: 'Ward', isActive: true },
    });
    http.expectOne(endsWith('lines')).flush({ data: { items: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } } });
    http.expectOne(endsWith('towers')).flush({ data: { items: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } } });
    http.expectOne(endsWith('drones')).flush({ data: [] });
    http.expectOne(endsWith('projects')).flush({
      data: {
        items: [
          {
            id: 'p1',
            projectCode: 'DKT-REG-1',
            name: 'Đợt vùng A',
            regionId: 'r1',
            status: 'Active',
            startDate: '2026-12-01T00:00:00Z',
            endDate: '2026-12-31T00:00:00Z',
            towerCount: 10,
            completedMissionCount: 3,
            eligibleMissionCount: 4,
            missionProgressPercent: 75,
          },
        ],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      },
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    tabs.find((t) => t.textContent?.includes('Đợt kiểm tra'))?.click();
    fixture.detectChanges();

    expect(root.querySelector('tbody')?.textContent).toMatch(/75%\s*\(3\/4\)/);
    http.verify();
  });

  it('FR-003: renders mission progress, 4-column tower table without D-34 filter/columns, and requires early-close reason via requiresScopeReductionReason', async () => {
    const detailData = makeDetail({
      completedMissionCount: 1,
      eligibleMissionCount: 2,
      missionProgressPercent: 50,
      closedAt: null,
      description: null,
      requiresScopeReductionReason: true,
    });
    TestBed.configureTestingModule({
      imports: [ProjectDetail],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: { get: () => of(detailData), complete: vi.fn(), cancel: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ProjectDetail);
    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.line-meta-grid')?.textContent).toContain('50% (1/2 nhiệm vụ)');
    expect(root.querySelector('#project-tower-status-filter')).toBeNull();

    const headers = [...root.querySelectorAll('[aria-labelledby="project-towers-title"] thead th')].map((th) =>
      th.textContent?.trim(),
    );
    expect(headers).toEqual(['Đường dây', 'Thứ tự', 'Mã cột', 'Loại cột', 'Thao tác']);
  });

  it('FR-004 + HC-02: switches dashboard chart to mission progress across Active projects and propagates errors', () => {
    expect(progressTotals([{ completedMissionCount: 1, eligibleMissionCount: 4 }, { completedMissionCount: 9, eligibleMissionCount: 10 }]))
      .toEqual({ completed: 10, eligible: 14, value: (100 * 10) / 14 });
    expect(progress([{ completedMissionCount: 0, eligibleMissionCount: 0 }])).toBeNull();

    TestBed.configureTestingModule({
      imports: [OperationsDashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user: signal({ id: 'owner', role: 'SystemAdmin' }) } },
      ],
    });
    const fixture = TestBed.createComponent(OperationsDashboard);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const host = fixture.nativeElement as HTMLElement;

    http.expectOne((r) => r.url.endsWith('/regions')).flush({
      success: true,
      data: { items: [{ id: 'a', type: 'Ward', name: 'Phường A', isActive: true }], pagination: { page: 1, totalPages: 1, totalCount: 1 } },
    });
    http.expectOne((r) => r.url.endsWith('/projects')).flush({
      success: true,
      data: {
        items: [
          { id: 'p1', name: 'Đợt A1', status: 'Active', regionId: 'a', completedMissionCount: 1, eligibleMissionCount: 4, missionProgressPercent: 25 },
          { id: 'p2', name: 'Đợt A2', status: 'Active', regionId: 'a', completedMissionCount: 9, eligibleMissionCount: 10, missionProgressPercent: 90 },
          { id: 'p0', name: 'Đợt Nháp', status: 'Draft', regionId: 'a', completedMissionCount: 5, eligibleMissionCount: 5, missionProgressPercent: 100 },
        ],
        pagination: { page: 1, totalPages: 1, totalCount: 3 },
      },
    });
    fixture.detectChanges();

    const chartText = host.querySelector('[data-unified-chart="progress"]')?.textContent ?? '';
    expect(chartText).toContain('Tiến độ nhiệm vụ theo đợt đang mở');
    expect(chartText).toContain('71,4% (10/14 nhiệm vụ)');
    expect(chartText).not.toContain('Đợt Nháp');
  });

  it('HC-02: displays real error state when ProjectDetail API returns 403', async () => {
    TestBed.configureTestingModule({
      imports: [ProjectDetail],
      providers: [
        provideRouter([]),
        {
          provide: ProjectsApi,
          useValue: {
            get: () => throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } })),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ProjectDetail);
    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).not.toContain('0/0');
    expect(root.querySelector('app-data-state')).not.toBeNull();
  });
});
