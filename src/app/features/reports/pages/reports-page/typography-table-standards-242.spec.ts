import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { PreMissionAssessment } from '../../../../models/pre-mission.models';
import { InspectionProjectDetail, InspectionProjectSummary } from '../../../../models/projects.models';
import { RegionDetail } from '../../../admin/pages/region-detail/region-detail';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { PreMissionApi } from '../../../pre-mission/data-access/pre-mission-api';
import { AssessmentList } from '../../../pre-mission/pages/assessment-list/assessment-list';
import { ProjectsApi } from '../../../projects/data-access/projects-api';
import { ProjectDetail } from '../../../projects/pages/project-detail/project-detail';
import { ProjectList } from '../../../projects/pages/project-list/project-list';
import { RegionManagement } from '../../../regions/pages/region-management/region-management';
import { ReportsApi } from '../../data-access/reports-api';
import { ReportsPage } from './reports-page';

const reportRow = {
  id: 'rep-242',
  title: 'Biên bản kiểm tra 110kV',
  code: 'BB-242',
  type: 'missionaudit',
  typeName: 'Biên bản nhiệm vụ bay',
  sourceId: 'm1',
  version: 1,
  pdfReady: true,
  hasSnapshot: true,
  region: { id: 'r1', name: 'Phường A' },
  createdAt: '2026-12-13T03:00:00Z',
};

const assessmentRow: PreMissionAssessment = {
  id: 'ast-242',
  assessmentCode: 'MF01-242',
  managerId: 'u1',
  regionId: 'r1',
  regionName: 'Phường A',
  status: 'Ready',
  plannedStart: '2026-12-13T11:30:00Z',
  plannedEnd: '2026-12-13T14:30:00Z',
  validUntil: '2026-12-14T11:30:00Z',
  completedMissionId: 'm-242',
  siteFeasibilityStatus: 'Passed',
  overallTechnicalHealth: 'Healthy',
  version: 1,
  towers: [],
  personnelCandidates: [],
  uavCandidates: [],
  site: { status: 'PASS' },
  personnel: { status: 'PASS' },
  uav: { status: 'PASS' },
  technical: { status: 'PASS' },
  findings: '',
  createdAt: '2026-12-13T01:00:00Z',
  updatedAt: null,
};

const projectRow: InspectionProjectSummary = {
  id: 'proj-242',
  projectCode: 'DKT-242',
  name: 'Đợt chuẩn bảng EVN',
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
  towerCount: 5,
  completedMissionCount: 1,
  eligibleMissionCount: 2,
  draftMissionCount: 0,
  cancelledMissionCount: 0,
  missionProgressPercent: 50,
  canComplete: true,
  requiresScopeReductionReason: false,
  activeMissionCount: 1,
  createdAt: null,
  updatedAt: null,
};

const projectDetailData: InspectionProjectDetail = {
  project: projectRow,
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
  missions: [
    {
      id: 'm1',
      missionCode: 'MS-242',
      title: 'Bay tuyến 171',
      status: 'InProgress',
      plannedStart: '2026-12-13T01:00:00Z',
      plannedEnd: '2026-12-13T04:00:00Z',
      createdAt: null,
    },
  ],
};

describe('FE-REQ-242 — Be Vietnam Pro typography and center-aligned semantic table columns', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-003 + FR-004: adds sticky Thao tác (Chi tiết) column and semantic .col-date/.col-num/.col-status/.col-action on ReportsPage', () => {
    TestBed.configureTestingModule({
      imports: [ReportsPage],
      providers: [
        provideRouter([]),
        {
          provide: ReportsApi,
          useValue: {
            listReports: () => of({ items: [reportRow], pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 } }),
            getRegions: () => of([{ id: 'r1', name: 'Phường A' }]),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
        { provide: ActivatedRoute, useValue: { queryParamMap: new BehaviorSubject(convertToParamMap({})) } },
      ],
    });
    const fixture = TestBed.createComponent(ReportsPage);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const headers = [...host.querySelectorAll('thead th')];
    expect(headers.map((th) => th.textContent?.trim())).toEqual([
      'Mã báo cáo',
      'Tiêu đề',
      'Loại báo cáo',
      'Phiên bản',
      'Tệp PDF',
      'Mã nguồn',
      'Khu vực',
      'Ngày lập',
      'Thao tác',
    ]);
    expect(headers[3].classList.contains('col-num')).toBe(true);
    expect(headers[4].classList.contains('col-status')).toBe(true);
    expect(headers[7].classList.contains('col-date')).toBe(true);
    expect(headers[8].classList.contains('col-action')).toBe(true);
    expect(headers[8].classList.contains('col-sticky-right')).toBe(true);

    const cells = [...host.querySelectorAll('tbody tr td')];
    expect(cells[3].classList.contains('col-num')).toBe(true);
    expect(cells[4].classList.contains('col-status')).toBe(true);
    expect(cells[7].classList.contains('col-date')).toBe(true);
    expect(cells[8].classList.contains('col-action')).toBe(true);
    expect(cells[8].classList.contains('col-sticky-right')).toBe(true);

    const detailLink = cells[8].querySelector('a.app-btn-action');
    expect(detailLink?.textContent?.trim()).toBe('Chi tiết');
    expect(detailLink?.getAttribute('href')).toBe('/reports/rep-242');
  });

  it('FR-003: applies .col-date, .col-status, .col-action consistently and widens date/mission columns on AssessmentList', () => {
    TestBed.configureTestingModule({
      imports: [AssessmentList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        {
          provide: PreMissionApi,
          useValue: {
            getRegions: () => of([]),
            list: () => of({ items: [assessmentRow], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, totalKnown: true }),
          },
        },
        {
          provide: NotificationsRealtime,
          useValue: {
            assessmentEvents$: new Subject(),
            connect: vi.fn(),
            joinAssessmentsList: vi.fn(),
            leaveAssessmentsList: vi.fn(),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), suppressTag: vi.fn(), action: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(AssessmentList);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const headers = [...host.querySelectorAll('thead th')];
    const cells = [...host.querySelectorAll('tbody tr td')];
    for (const dateIdx of [2, 8]) {
      expect(headers[dateIdx].classList.contains('col-date')).toBe(true);
      expect(cells[dateIdx].classList.contains('col-date')).toBe(true);
    }
    for (const statusIdx of [3, 4, 5, 6, 7, 9]) {
      expect(headers[statusIdx].classList.contains('col-status')).toBe(true);
      expect(cells[statusIdx].classList.contains('col-status')).toBe(true);
    }
    expect(headers[10].classList.contains('col-action')).toBe(true);
    expect(cells[10].classList.contains('col-action')).toBe(true);

    const cols = [...host.querySelectorAll('colgroup col')];
    expect(cols[2].getAttribute('style')).toContain('145px');
    expect(cols[9].getAttribute('style')).toContain('96px');
  });

  it('FR-003: applies .col-date, .col-num, .col-status, .col-action on ProjectList, ProjectDetail (no .col-center), and RegionDetail', async () => {
    TestBed.configureTestingModule({
      imports: [ProjectList],
      providers: [
        provideRouter([]),
        {
          provide: ProjectsApi,
          useValue: { list: () => of({ items: [projectRow], pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 } }) },
        },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Phường A' }]) } },
        { provide: LinesApi, useValue: { listAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const listFix = TestBed.createComponent(ProjectList);
    listFix.detectChanges();
    await listFix.whenStable();
    listFix.detectChanges();
    const listHost = listFix.nativeElement as HTMLElement;
    const listHeaders = [...listHost.querySelectorAll('thead th')];
    const listCells = [...listHost.querySelectorAll('tbody tr td')];
    expect(listHeaders[3].classList.contains('col-date')).toBe(true);
    expect(listCells[3].classList.contains('col-date')).toBe(true);
    expect(listHeaders[4].classList.contains('col-num')).toBe(true);
    expect(listCells[4].classList.contains('col-num')).toBe(true);
    expect(listHeaders[5].classList.contains('col-status')).toBe(true);
    expect(listCells[5].classList.contains('col-status')).toBe(true);
    expect(listHeaders[6].classList.contains('col-action')).toBe(true);
    expect(listCells[6].classList.contains('col-action')).toBe(true);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [ProjectDetail],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: { get: () => of(projectDetailData) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const detailFix = TestBed.createComponent(ProjectDetail);
    detailFix.componentRef.setInput('id', 'proj-242');
    detailFix.detectChanges();
    await detailFix.whenStable();
    detailFix.detectChanges();
    const detailHost = detailFix.nativeElement as HTMLElement;

    expect(detailHost.querySelector('.col-center')).toBeNull();
    expect(detailHost.querySelector('[aria-labelledby="project-towers-title"] thead th.col-num')?.textContent?.trim()).toBe('Thứ tự');
    expect(detailHost.querySelector('[aria-labelledby="project-towers-title"] tbody td.col-num')).not.toBeNull();

    const missionTab = [...detailHost.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) =>
      b.textContent?.includes('Nhiệm vụ thuộc đợt kiểm tra'),
    );
    missionTab?.click();
    detailFix.detectChanges();
    const missionHeaders = [...detailHost.querySelectorAll('[aria-labelledby="project-missions-title"] thead th')];
    const missionCells = [...detailHost.querySelectorAll('[aria-labelledby="project-missions-title"] tbody tr td')];
    expect(missionHeaders[2].classList.contains('col-date')).toBe(true);
    expect(missionCells[2].classList.contains('col-date')).toBe(true);
    expect(missionHeaders[3].classList.contains('col-status')).toBe(true);
    expect(missionCells[3].classList.contains('col-status')).toBe(true);
    expect(missionHeaders[4].classList.contains('col-action')).toBe(true);
    expect(missionCells[4].classList.contains('col-action')).toBe(true);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [RegionDetail],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user: () => ({ role: 'Manager', roles: ['Manager'] }) } },
      ],
    });
    const regFix = TestBed.createComponent(RegionDetail);
    regFix.componentRef.setInput('id', 'r1');
    regFix.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const endsWith = (res: string) => (req: { url: string }) => req.url.endsWith('/' + res);
    http.expectOne(endsWith('regions/r1')).flush({ data: { id: 'r1', code: 'HCM-A', name: 'Phường A', type: 'Ward', isActive: true } });
    http.expectOne(endsWith('lines')).flush({ data: { items: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } } });
    http.expectOne(endsWith('towers')).flush({ data: { items: [], pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } } });
    http.expectOne(endsWith('drones')).flush({ data: [] });
    http.expectOne(endsWith('projects')).flush({
      data: {
        items: [{ id: 'p1', projectCode: 'DKT-1', name: 'Đợt 1', regionId: 'r1', status: 'Active', completedMissionCount: 1, eligibleMissionCount: 2, missionProgressPercent: 50 }],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      },
    });
    regFix.detectChanges();
    const regHost = regFix.nativeElement as HTMLElement;
    const regProjTab = [...regHost.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) =>
      b.textContent?.includes('Đợt kiểm tra'),
    );
    regProjTab?.click();
    regFix.detectChanges();
    const regHeaders = [...regHost.querySelectorAll('thead th')];
    const regCells = [...regHost.querySelectorAll('tbody tr td')];
    expect(regHeaders[2].classList.contains('col-date')).toBe(true);
    expect(regCells[2].classList.contains('col-date')).toBe(true);
    expect(regHeaders[3].classList.contains('col-num')).toBe(true);
    expect(regCells[3].classList.contains('col-num')).toBe(true);
    expect(regHeaders[4].classList.contains('col-status')).toBe(true);
    expect(regCells[4].classList.contains('col-status')).toBe(true);
    expect(regHeaders[5].classList.contains('col-action')).toBe(true);
    expect(regCells[5].classList.contains('col-action')).toBe(true);
    http.verify();
  });

  it('FR-001: removes .font-mono from region code cell on RegionManagement', () => {
    TestBed.configureTestingModule({
      imports: [RegionManagement],
      providers: [
        provideRouter([]),
        {
          provide: RegionsApi,
          useValue: {
            listAll: () => of([{ id: 'r1', code: 'HCM-TD', name: 'Phường Thủ Đức', type: 'Ward', isActive: true }]),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(RegionManagement);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('tbody .font-mono')).toBeNull();
    expect(host.querySelector('tbody td:first-child .tabular-nums')?.textContent?.trim()).toBe('HCM-TD');
  });
});
