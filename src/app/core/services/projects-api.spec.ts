import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import {
  InspectionProjectDetail,
  InspectionProjectSummary,
  ProjectPage,
} from '../../models/projects.models';
import { normalizeProject, ProjectsApi } from './projects-api';

describe('ProjectsApi (FE-REQ-202, BE-REQ-202)', () => {
  const url = `${environment.apiBaseUrl}/projects`;
  let api: ProjectsApi;
  let http: HttpTestingController;

  const projectDto = {
    id: 'p1',
    projectCode: 'DA-2026-01',
    name: 'Dự án thử nghiệm',
    description: null,
    regionId: 'r1',
    regionName: 'Khu vực A',
    managerId: 'u1',
    managerName: 'Quản lý A',
    status: 'Active',
    startDate: '2026-12-01T00:00:00Z',
    endDate: '2026-12-31T00:00:00Z',
    earlyCloseReason: null,
    closedAt: null,
    totalScopeTowerCount: 4,
    inspectedTowerCount: 1,
    progressPercent: 25,
    activeMissionCount: 1,
    createdAt: '2026-11-30T00:00:00Z',
    updatedAt: null,
  };
  const page = (items: unknown[], current: number, totalPages: number) => ({
    success: true,
    data: {
      items,
      pagination: { page: current, pageSize: 100, totalItems: items.length, totalPages },
    },
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProjectsApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('HC-04: lists projects with 1-based page/pageSize and filters', () => {
    let result: ProjectPage | undefined;
    api
      .list({ page: 1, pageSize: 10, regionId: 'r1', status: 'Draft', search: ' DA ' })
      .subscribe((v) => (result = v));
    const req = http.expectOne((r) => r.url === url);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('10');
    expect(req.request.params.get('regionId')).toBe('r1');
    expect(req.request.params.get('status')).toBe('Draft');
    expect(req.request.params.get('search')).toBe('DA');
    req.flush({
      success: true,
      data: {
        items: [projectDto],
        pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
      },
    });
    expect(result?.items[0].projectCode).toBe('DA-2026-01');
    expect(result?.items[0].progressPercent).toBe(25);
    expect(result?.pagination.totalItems).toBe(1);
  });

  it('keeps missing fields as null instead of inventing values', () => {
    const project = normalizeProject({
      id: 'p2',
      projectCode: 'DA-2',
      name: 'X',
      regionId: 'r1',
      status: 'Draft',
    });
    expect(project.progressPercent).toBeNull();
    expect(project.startDate).toBeNull();
    expect(project.managerName).toBeNull();
    expect(normalizeProject(null).status).toBe('');
  });

  it('listActive walks every page and keeps only Active projects for the MF01 picker', () => {
    let result: readonly InspectionProjectSummary[] = [];
    api.listActive().subscribe((v) => (result = v));
    const first = http.expectOne((r) => r.url === url && r.params.get('page') === '1');
    expect(first.request.params.get('status')).toBe('Active');
    first.flush(page([projectDto, { ...projectDto, id: 'p-draft', status: 'Draft' }], 1, 2));
    http
      .expectOne((r) => r.url === url && r.params.get('page') === '2')
      .flush(page([{ ...projectDto, id: 'p3' }], 2, 2));
    expect(result.map((p) => p.id)).toEqual(['p1', 'p3']);
  });

  it('reads detail with scope towers and missions', () => {
    let detail: InspectionProjectDetail | undefined;
    api.get('p1').subscribe((v) => (detail = v));
    http.expectOne(`${url}/p1`).flush({
      success: true,
      data: {
        ...projectDto,
        towers: [
          {
            towerId: 't1',
            towerCode: 'T01',
            transmissionLineId: 'l1',
            transmissionLineCode: 'L110-A',
            sequenceOrder: 1,
            towerType: 'Thép',
            isInspected: true,
            lastConfirmedAt: null,
          },
        ],
        missions: [
          {
            id: 'm1',
            missionCode: 'MS-1',
            title: 'Bay 1',
            status: 'Scheduled',
            plannedStart: null,
            plannedEnd: null,
            createdAt: null,
          },
        ],
      },
    });
    expect(detail?.project.id).toBe('p1');
    expect(detail?.towers[0].isInspected).toBe(true);
    expect(detail?.missions[0].missionCode).toBe('MS-1');
  });

  it('sends trimmed body on create, includes scope only when present', () => {
    api
      .create({
        projectCode: ' DA-3 ',
        name: ' Dự án 3 ',
        description: ' ',
        regionId: 'r1',
        startDate: '2026-12-01T00:00:00Z',
        endDate: '2026-12-31T00:00:00Z',
        transmissionLineIds: ['l1'],
      })
      .subscribe();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      projectCode: 'DA-3',
      name: 'Dự án 3',
      description: undefined,
      regionId: 'r1',
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
      transmissionLineIds: ['l1'],
    });
    req.flush({ success: true, data: projectDto });
  });

  it('PUT /projects/{id}/towers sends both arrays; complete sends earlyCloseReason only when given', () => {
    api.updateTowers('p1', { transmissionLineIds: ['l2'], towerIds: ['t1'] }).subscribe();
    const towers = http.expectOne(`${url}/p1/towers`);
    expect(towers.request.method).toBe('PUT');
    expect(towers.request.body).toEqual({ transmissionLineIds: ['l2'], towerIds: ['t1'] });
    towers.flush({ success: true, data: { ...projectDto, towers: [], missions: [] } });

    api.complete('p1', '  Hết ngân sách đợt này  ').subscribe();
    const early = http.expectOne(`${url}/p1/complete`);
    expect(early.request.body).toEqual({ earlyCloseReason: 'Hết ngân sách đợt này' });
    early.flush({ success: true, data: projectDto });

    api.complete('p1').subscribe();
    const full = http.expectOne(`${url}/p1/complete`);
    expect(full.request.body).toEqual({});
    full.flush({ success: true, data: projectDto });
  });

  it('propagates 401/403/404/409/500 as real errors (never an empty list)', () => {
    for (const status of [401, 403, 404, 409, 500]) {
      let received: HttpErrorResponse | undefined;
      let emitted = false;
      api
        .list({ page: 1, pageSize: 10 })
        .subscribe({
          next: () => (emitted = true),
          error: (e: HttpErrorResponse) => (received = e),
        });
      http
        .expectOne((r) => r.url === url)
        .flush({ errorCode: 'PROJECT_HAS_ACTIVE_MISSIONS' }, { status, statusText: 'Err' });
      expect(emitted).toBe(false);
      expect(received?.status).toBe(status);
    }
  });
});
