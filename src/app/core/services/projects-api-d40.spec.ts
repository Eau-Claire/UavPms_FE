import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { ProjectCreateRequest, ProjectUpsertRequest } from '../../models/projects.models';
import { normalizeProject, ProjectsApi } from './projects-api';

describe('ProjectsApi D-40 (FE-REQ-236)', () => {
  const url = `${environment.apiBaseUrl}/projects`;
  let api: ProjectsApi;
  let http: HttpTestingController;

  const projectDto = {
    id: 'p1',
    projectCode: 'DKT-2026-01',
    name: 'Đợt kiểm tra nhiều tuyến',
    description: null,
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    transmissionLines: [
      { id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' },
      { id: 'l2', lineCode: 'LN-HCM-TDUC-172', name: 'Đường dây 172' },
    ],
    managerId: 'u1',
    managerName: 'Quản lý A',
    status: 'Draft',
    startDate: '2026-12-01T00:00:00Z',
    endDate: '2026-12-31T00:00:00Z',
    earlyCloseReason: null,
    closedAt: null,
    towerCount: 5,
    activeMissionCount: 0,
    createdAt: '2026-11-30T00:00:00Z',
    updatedAt: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProjectsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('FR-001: create sends transmissionLineIds[] and omits towerIds and legacy transmissionLineId', () => {
    const payload = {
      projectCode: ' DKT-2026-09 ',
      name: ' Đợt kiểm tra 171-172 ',
      description: ' ',
      regionId: 'r1',
      transmissionLineIds: ['l1', 'l2'],
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
    } as unknown as ProjectCreateRequest;

    api.create(payload).subscribe();

    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      projectCode: 'DKT-2026-09',
      name: 'Đợt kiểm tra 171-172',
      description: undefined,
      regionId: 'r1',
      transmissionLineIds: ['l1', 'l2'],
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
    });
    expect(req.request.body).not.toHaveProperty('towerIds');
    expect(req.request.body).not.toHaveProperty('transmissionLineId');
    req.flush({ success: true, data: projectDto });
  });

  it('FR-002: update sends transmissionLineIds: null when preserving lines (never []) and sends full array when changing/adding', () => {
    const keepPayload = {
      projectCode: 'DKT-2026-01',
      name: 'Đợt cập nhật metadata',
      regionId: 'r1',
      transmissionLineIds: null,
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
    } as unknown as ProjectUpsertRequest;

    api.update('p1', keepPayload).subscribe();
    const keepReq = http.expectOne(`${url}/p1`);
    expect(keepReq.request.method).toBe('PUT');
    expect(keepReq.request.body).toEqual({
      projectCode: 'DKT-2026-01',
      name: 'Đợt cập nhật metadata',
      description: undefined,
      regionId: 'r1',
      transmissionLineIds: null,
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
    });
    keepReq.flush({ success: true, data: projectDto });

    const addPayload = {
      projectCode: 'DKT-2026-01',
      name: 'Đợt thêm tuyến',
      regionId: 'r1',
      transmissionLineIds: ['l1', 'l2'],
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
    } as unknown as ProjectUpsertRequest;

    api.update('p1', addPayload).subscribe();
    const addReq = http.expectOne(`${url}/p1`);
    expect(addReq.request.method).toBe('PUT');
    expect(addReq.request.body).toEqual({
      projectCode: 'DKT-2026-01',
      name: 'Đợt thêm tuyến',
      description: undefined,
      regionId: 'r1',
      transmissionLineIds: ['l1', 'l2'],
      startDate: '2026-12-01T00:00:00Z',
      endDate: '2026-12-31T00:00:00Z',
    });
    addReq.flush({ success: true, data: projectDto });
  });

  it('FR-003: normalizeProject reads transmissionLines[] and towerCount without inventing missing data', () => {
    const parsed = normalizeProject(projectDto) as unknown as Record<string, unknown>;
    expect(parsed['transmissionLines']).toEqual([
      { id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' },
      { id: 'l2', lineCode: 'LN-HCM-TDUC-172', name: 'Đường dây 172' },
    ]);
    expect(parsed['totalScopeTowerCount']).toBe(5);

    const minimal = normalizeProject({
      id: 'p-legacy',
      projectCode: 'DKT-OLD',
      name: 'Đợt 0 tuyến',
      regionId: 'r1',
      status: 'Active',
    }) as unknown as Record<string, unknown>;
    expect(minimal['transmissionLines']).toEqual([]);
    expect(minimal['totalScopeTowerCount']).toBeNull();
  });

  it('FR-003: removes legacy updateTowers and makeupTowers methods from ProjectsApi', () => {
    const apiRecord = api as unknown as Record<string, unknown>;
    expect(apiRecord['updateTowers']).toBeUndefined();
    expect(apiRecord['makeupTowers']).toBeUndefined();
  });

  it('FR-004 + HC-02: propagates 400, 401, 403, 404, 409 PROJECT_LINE_LOCKED/REGION_LOCKED, and 500 as real errors', () => {
    const cases: readonly { status: number; code: string }[] = [
      { status: 400, code: 'VALIDATION_ERROR' },
      { status: 400, code: 'PROJECT_LINE_INACTIVE' },
      { status: 400, code: 'PROJECT_LINE_REGION_MISMATCH' },
      { status: 400, code: 'PROJECT_SCOPE_REQUIRED' },
      { status: 401, code: 'UNAUTHORIZED' },
      { status: 403, code: 'REGION_OUTSIDE_MANAGER_SCOPE' },
      { status: 404, code: 'NOT_FOUND' },
      { status: 409, code: 'PROJECT_LINE_LOCKED' },
      { status: 409, code: 'PROJECT_REGION_LOCKED' },
      { status: 500, code: 'INTERNAL_ERROR' },
    ];

    for (const testCase of cases) {
      let received: HttpErrorResponse | undefined;
      api
        .update('p1', {
          projectCode: 'DKT-1',
          name: 'Đợt 1',
          regionId: 'r1',
          startDate: '2026-12-01T00:00:00Z',
          endDate: '2026-12-31T00:00:00Z',
        })
        .subscribe({ error: (err: HttpErrorResponse) => (received = err) });

      http
        .expectOne(`${url}/p1`)
        .flush(
          { success: false, errorCode: testCase.code, message: `${testCase.code}: Err` },
          { status: testCase.status, statusText: 'Err' },
        );

      expect(received?.status).toBe(testCase.status);
    }
  });
});
