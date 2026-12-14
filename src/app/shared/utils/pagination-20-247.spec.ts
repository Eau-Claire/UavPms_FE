import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { Auth } from '../../core/auth/auth';
import { LinesApi } from '../../core/services/lines-api';
import { RegionsApi } from '../../core/services/regions-api';
import { ToastService } from '../../core/toast/toast.service';
import { AuditApi } from '../../features/audit/data-access/audit-api';
import { AuditLogViewer } from '../../features/audit/pages/audit-log-viewer/audit-log-viewer';
import { ActiveLearningGateway } from '../../features/analyst-review/active-learning/active-learning-gateway';
import { AnomalyApi } from '../../features/analyst-review/data-access/anomaly-api';
import { DetectionList } from '../../features/analyst-review/pages/detection-list/detection-list';
import { DroneManagementApi } from '../../features/drones/data-access/drone-management-api';
import { DroneManagement } from '../../features/drones/pages/drone-management/drone-management';
import { FieldReportsApi } from '../../features/field-reports/data-access/field-reports-api';
import { FieldReportList } from '../../features/field-reports/pages/field-report-list/field-report-list';
import { HISTORY_PAGE_SIZE } from '../../features/gis/data-access/gis-hierarchy';
import { MaintenanceApi } from '../../features/maintenance/data-access/maintenance-api';
import { MaintenanceList } from '../../features/maintenance/pages/maintenance-list/maintenance-list';
import { MissionsApi } from '../../features/missions/data-access/missions-api';
import { MissionTelemetryService } from '../../features/missions/data-access/mission-telemetry.service';
import { MissionDetail } from '../../features/missions/pages/mission-detail/mission-detail';
import { MissionList } from '../../features/missions/pages/mission-list/mission-list';
import { ActiveAlertsPanel } from '../../features/monitor/components/active-alerts-panel/active-alerts-panel';
import { InspectionFilters } from '../../features/monitor/components/inspection-filters/inspection-filters';
import { RecentDefectsTable } from '../../features/monitor/components/recent-defects-table/recent-defects-table';
import { RECENT_COMPLETED_LIMIT } from '../../features/monitor/data-access/field-dashboard';
import { MonitorApi } from '../../features/monitor/data-access/monitor-api';
import { InspectionHistory } from '../../features/monitor/pages/inspection-history/inspection-history';
import { NotificationsApi } from '../../features/notifications/data-access/notifications-api';
import { NotificationsRealtime } from '../../features/notifications/data-access/notifications-realtime';
import { PreMissionApi } from '../../features/pre-mission/data-access/pre-mission-api';
import { AssessmentList } from '../../features/pre-mission/pages/assessment-list/assessment-list';
import { ProjectsApi } from '../../features/projects/data-access/projects-api';
import { ProjectList } from '../../features/projects/pages/project-list/project-list';
import { RegionManagement } from '../../features/regions/pages/region-management/region-management';
import { ReportsApi } from '../../features/reports/data-access/reports-api';
import { ReportsPage } from '../../features/reports/pages/reports-page/reports-page';
import { LinesApi as TowersLinesApi } from '../../features/towers/data-access/lines-api';
import { RegionsApi as TowersRegionsApi } from '../../features/towers/data-access/regions-api';
import { TowersApi } from '../../features/towers/data-access/towers-api';
import { LineDetail } from '../../features/towers/pages/line-detail/line-detail';
import { LineList } from '../../features/towers/pages/line-list/line-list';
import { TowerList } from '../../features/towers/pages/tower-list/tower-list';
import { UsersApi } from '../../features/users/data-access/users-api';
import { UserManagement } from '../../features/users/pages/user-management/user-management';
import { Pagination } from '../components/pagination/pagination';
import { DEFAULT_PAGE_SIZE } from './index';

describe('FE-REQ-247 FR-001 / HC-04 unified DEFAULT_PAGE_SIZE = 20', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('exports DEFAULT_PAGE_SIZE === 20, sets HISTORY_PAGE_SIZE === 20, and defaults Pagination to 20', () => {
    expect(DEFAULT_PAGE_SIZE).toBe(20);
    expect(HISTORY_PAGE_SIZE).toBe(20);

    TestBed.configureTestingModule({ imports: [Pagination] });
    const fixture: ComponentFixture<Pagination> = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', 1);
    fixture.componentRef.setInput('totalPages', 1);
    fixture.detectChanges();
    expect(fixture.componentInstance.pageSize()).toBe(20);
  });

  it('keeps non-paginated Dashboard limits at 5 (RECENT_COMPLETED_LIMIT, ActiveAlertsPanel.defaultLimit)', () => {
    expect(RECENT_COMPLETED_LIMIT).toBe(5);

    TestBed.configureTestingModule({
      imports: [ActiveAlertsPanel],
      providers: [
        provideRouter([]),
        { provide: NotificationsApi, useValue: { markAsRead: vi.fn(), markAllAsRead: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ActiveAlertsPanel);
    fixture.componentRef.setInput('alerts', []);
    fixture.detectChanges();
    expect(fixture.componentInstance.defaultLimit).toBe(5);
  });

  it('sends pageSize=20 from ReportsApi, AnomalyApi, MonitorApi, PreMissionApi and DroneManagementApi', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(ReportsApi).listReports().subscribe();
    const reportsReq = http.expectOne((r) => r.url.endsWith('/reports'));
    expect(reportsReq.request.params.get('pageSize')).toBe('20');
    reportsReq.flush({ data: { items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } } });

    const anomalyApi = TestBed.inject(AnomalyApi);
    anomalyApi.listPending().subscribe();
    const pendingReq = http.expectOne((r) => r.url.endsWith('/anomalies/pending'));
    expect(pendingReq.request.params.get('pageSize')).toBe('20');
    pendingReq.flush({ data: { items: [], totalCount: 0, pageIndex: 1, pageSize: 20, totalPages: 0 } });

    let combinedPageSize = 0;
    anomalyApi.listReviewed('ALL_REVIEWED').subscribe((res) => (combinedPageSize = res.pageSize));
    const combinedReqs = http.match((r) => r.url.endsWith('/anomalies'));
    expect(combinedReqs).toHaveLength(3);
    for (const req of combinedReqs) {
      expect(req.request.params.get('pageSize')).toBe('100');
      req.flush({ data: { items: [], totalCount: 0, pageIndex: 1, pageSize: 100, totalPages: 0 } });
    }
    expect(combinedPageSize).toBe(20);

    anomalyApi.listAll().subscribe();
    const allReq = http.expectOne((r) => r.url.endsWith('/anomalies') && r.params.get('status') === 'ALL');
    expect(allReq.request.params.get('pageSize')).toBe('20');
    allReq.flush({ data: { items: [], totalCount: 0, pageIndex: 1, pageSize: 20, totalPages: 0 } });

    anomalyApi.listReviewed('Confirmed').subscribe();
    const reviewedReq = http.expectOne((r) => r.url.endsWith('/anomalies'));
    expect(reviewedReq.request.params.get('pageSize')).toBe('20');
    reviewedReq.flush({ data: { items: [], totalCount: 0, pageIndex: 1, pageSize: 20, totalPages: 0 } });

    anomalyApi.listConfirmed().subscribe();
    const confirmedReq = http.expectOne((r) => r.url.endsWith('/inspections'));
    expect(confirmedReq.request.params.get('pageSize')).toBe('20');
    confirmedReq.flush({ data: { items: [], totalCount: 0, pageIndex: 1, pageSize: 20, totalPages: 0 } });

    const monitorApi = TestBed.inject(MonitorApi);
    monitorApi.getDashboard().subscribe();
    http.expectOne(`${environment.apiBaseUrl}/monitor/summary`).flush({ success: true, data: {} });
    const dashDefectsReq = http.expectOne((r) => r.url.endsWith('/monitor/recent-defects'));
    expect(dashDefectsReq.request.params.get('pageSize')).toBe('20');
    dashDefectsReq.flush({ success: true, data: { items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 } } });
    http.expectOne(`${environment.apiBaseUrl}/monitor/defects-statistics`).flush({ success: true, data: { totalDefects: 0, byType: [] } });
    http.expectOne(`${environment.apiBaseUrl}/monitor/mission-status`).flush({ success: true, data: {} });
    http.expectOne(`${environment.apiBaseUrl}/monitor/alerts`).flush({ success: true, data: { items: [] } });

    monitorApi.getRecentDefects().subscribe();
    const recentReq = http.expectOne((r) => r.url.endsWith('/monitor/recent-defects'));
    expect(recentReq.request.params.get('pageSize')).toBe('20');
    recentReq.flush({ success: true, data: { items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 } } });

    TestBed.inject(PreMissionApi).list().subscribe();
    const preReq = http.expectOne((r) => r.url.endsWith('/pre-mission-assessments'));
    expect(preReq.request.params.get('pageSize')).toBe('20');
    preReq.flush({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } });

    TestBed.inject(DroneManagementApi).getTechnicalInspections('uav-1').subscribe();
    const uavInspReq = http.expectOne((r) => r.url.endsWith('/drones/uav-1/technical-inspections'));
    expect(uavInspReq.request.params.get('pageSize')).toBe('20');
    uavInspReq.flush({ data: [] });

    http.verify();
  });

  it('uses pageSize=20 fallback in RecentDefectsTable Pagination and InspectionFilters', () => {
    TestBed.configureTestingModule({
      imports: [RecentDefectsTable],
      providers: [provideRouter([])],
    });
    const tableFixture = TestBed.createComponent(RecentDefectsTable);
    tableFixture.componentRef.setInput('data', {
      items: [],
      page: 1,
      pageSize: 0,
      totalCount: 0,
      totalPages: 1,
    });
    tableFixture.detectChanges();
    const pager = tableFixture.debugElement.query(By.directive(Pagination)).componentInstance as Pagination;
    expect(pager.pageSize()).toBe(20);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [InspectionFilters],
      providers: [
        { provide: MissionsApi, useValue: { list: () => of({ items: [] }), my: () => of([]) } },
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });
    const filtersFixture = TestBed.createComponent(InspectionFilters);
    let lastPageSize = 0;
    filtersFixture.componentInstance.filtersChanged.subscribe((change) => {
      lastPageSize = change.filters.pageSize;
    });
    filtersFixture.detectChanges();
    filtersFixture.nativeElement.querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(lastPageSize).toBe(20);
  });

  it('requests pageSize=20 from paginated list pages (MissionList, AssessmentList, TowerList, LineList, ProjectList, ReportsPage, FieldReportList, MaintenanceList, AuditLogViewer, DetectionList, InspectionHistory)', () => {
    // MissionList
    const missionListSpy = vi.fn(() => of({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 1 }));
    TestBed.configureTestingModule({
      imports: [MissionList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: MissionsApi, useValue: { list: missionListSpy, my: () => of([]) } },
        { provide: RegionsApi, useValue: { getAll: () => of([]), listAll: () => of([]) } },
        { provide: NotificationsRealtime, useValue: { missionEvents$: new Subject(), connect: vi.fn() } },
      ],
    });
    TestBed.createComponent(MissionList).detectChanges();
    expect(missionListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // AssessmentList
    TestBed.resetTestingModule();
    const assessmentListSpy = vi.fn(() => of({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 1, totalKnown: true }));
    TestBed.configureTestingModule({
      imports: [AssessmentList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: PreMissionApi, useValue: { getRegions: () => of([]), list: assessmentListSpy } },
        { provide: NotificationsRealtime, useValue: { assessmentEvents$: new Subject(), connect: vi.fn(), joinAssessmentsList: vi.fn(), leaveAssessmentsList: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), suppressTag: vi.fn(), action: vi.fn() } },
      ],
    });
    TestBed.createComponent(AssessmentList).detectChanges();
    expect(assessmentListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // TowerList
    TestBed.resetTestingModule();
    const towerListSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [TowerList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: TowersApi, useValue: { list: towerListSpy } },
        { provide: TowersRegionsApi, useValue: { getAll: () => of([]) } },
        { provide: TowersLinesApi, useValue: { listAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });
    TestBed.createComponent(TowerList).detectChanges();
    expect(towerListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // LineList
    TestBed.resetTestingModule();
    const lineListSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [LineList],
      providers: [
        provideRouter([]),
        { provide: TowersLinesApi, useValue: { list: lineListSpy } },
        { provide: TowersRegionsApi, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    TestBed.createComponent(LineList).detectChanges();
    expect(lineListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // ProjectList
    TestBed.resetTestingModule();
    const projectListSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [ProjectList],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: { list: projectListSpy } },
        { provide: RegionsApi, useValue: { getAll: () => of([]), listAll: () => of([]) } },
      ],
    });
    TestBed.createComponent(ProjectList).detectChanges();
    expect(projectListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // ReportsPage
    TestBed.resetTestingModule();
    const reportsListSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [ReportsPage],
      providers: [
        provideRouter([]),
        { provide: ReportsApi, useValue: { listReports: reportsListSpy, getRegions: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });
    TestBed.createComponent(ReportsPage).detectChanges();
    expect(reportsListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // FieldReportList
    TestBed.resetTestingModule();
    const fieldListSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [FieldReportList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Inspector' }) } },
        { provide: FieldReportsApi, useValue: { list: fieldListSpy } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });
    TestBed.createComponent(FieldReportList).detectChanges();
    expect(fieldListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // MaintenanceList
    TestBed.resetTestingModule();
    const maintListSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [MaintenanceList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: MaintenanceApi, useValue: { list: maintListSpy, mine: () => of([]), technicians: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    TestBed.createComponent(MaintenanceList).detectChanges();
    expect(maintListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // AuditLogViewer
    TestBed.resetTestingModule();
    const auditListSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [AuditLogViewer],
      providers: [
        provideRouter([]),
        { provide: AuditApi, useValue: { list: auditListSpy } },
      ],
    });
    TestBed.createComponent(AuditLogViewer).detectChanges();
    expect(auditListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // DetectionList
    TestBed.resetTestingModule();
    const pendingListSpy = vi.fn(() => of({ items: [], totalCount: 0, pageIndex: 1, pageSize: 20, totalPages: 1 }));
    TestBed.configureTestingModule({
      imports: [DetectionList],
      providers: [
        provideRouter([]),
        { provide: AnomalyApi, useValue: { listPending: pendingListSpy, listReviewed: pendingListSpy } },
        { provide: ActiveLearningGateway, useValue: { enabled: false, isLocalMode: false, statusFor: () => null, learningStatusFor: () => null } },
        { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
      ],
    });
    TestBed.createComponent(DetectionList).detectChanges();
    expect(pendingListSpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));

    // InspectionHistory
    TestBed.resetTestingModule();
    const inspHistorySpy = vi.fn(() => of({ items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 1 }));
    TestBed.configureTestingModule({
      imports: [InspectionHistory],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: MonitorApi, useValue: { getInspections: inspHistorySpy } },
        { provide: MissionsApi, useValue: { list: () => of({ items: [] }), my: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    TestBed.createComponent(InspectionHistory).detectChanges();
    expect(inspHistorySpy).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));
  });

  it('renders 20 rows on page 1 for LineDetail, DroneManagement, RegionManagement, UserManagement and defaults MissionDetail resultPageSize to 20', async () => {
    TestBed.resetTestingModule();
    const towers22 = Array.from({ length: 22 }, (_, i) => ({
      id: `t-${i + 1}`,
      regionId: 'r1',
      towerCode: `C-${i + 1}`,
      latitude: 10,
      longitude: 106,
      sequenceOrder: i + 1,
      isActive: true,
    }));
    TestBed.configureTestingModule({
      imports: [LineDetail],
      providers: [
        provideRouter([]),
        {
          provide: TowersLinesApi,
          useValue: {
            get: () =>
              of({
                line: {
                  id: 'l1',
                  regionId: 'r1',
                  regionName: 'Khu vực A',
                  lineCode: 'LN-1',
                  name: 'Tuyến 1',
                  voltageKv: 110,
                  description: null,
                  isActive: true,
                  towerCount: 22,
                  activeSpanCount: 21,
                  createdAt: null,
                  updatedAt: null,
                },
                towers: towers22,
                spans: [],
              }),
            listSpans: () => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }),
          },
        },
        { provide: TowersRegionsApi, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const lineDetailFixture = TestBed.createComponent(LineDetail);
    lineDetailFixture.componentRef.setInput('id', 'l1');
    lineDetailFixture.detectChanges();
    await lineDetailFixture.whenStable();
    lineDetailFixture.detectChanges();
    expect(lineDetailFixture.nativeElement.querySelectorAll('#line-panel-towers tbody tr')).toHaveLength(20);

    // DroneManagement renders 20 rows on page 1
    TestBed.resetTestingModule();
    const drones22 = Array.from({ length: 22 }, (_, i) => ({
      id: `d-${i + 1}`,
      code: `UAV-${i + 1}`,
      name: `Drone ${i + 1}`,
      model: 'M350',
      category: 'Hexacopter',
      serialNumber: `SN-${i + 1}`,
      assignedRegionId: 'r1',
      assignedRegionName: 'Phường A',
      operationalStatus: 'Available',
      technicalHealth: 'Healthy',
      flightEnduranceMinutes: 40,
      operationalRangeKm: 15,
      cameraPayloadInfo: 'Cam',
      batteryLevel: 90,
      activeFlightController: null,
      isActive: true,
    }));
    TestBed.configureTestingModule({
      imports: [DroneManagement],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: DroneManagementApi, useValue: { getDrones: () => of(drones22), getRegions: () => of([]) } },
      ],
    });
    const droneFixture = TestBed.createComponent(DroneManagement);
    droneFixture.detectChanges();
    expect(droneFixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(20);

    // RegionManagement renders 20 rows on page 1
    TestBed.resetTestingModule();
    const wards22 = Array.from({ length: 22 }, (_, i) => ({
      id: `r-${i + 1}`,
      code: `W-${i + 1}`,
      name: `Phường ${i + 1}`,
      type: 'Ward' as const,
      parentId: 'city-1',
      isActive: true,
    }));
    TestBed.configureTestingModule({
      imports: [RegionManagement],
      providers: [
        provideRouter([]),
        { provide: RegionsApi, useValue: { listAll: () => of(wards22) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const regionFixture = TestBed.createComponent(RegionManagement);
    regionFixture.detectChanges();
    expect(regionFixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(20);

    // UserManagement renders 20 rows on page 1
    TestBed.resetTestingModule();
    const users22 = Array.from({ length: 22 }, (_, i) => ({
      id: `u-${i + 1}`,
      username: `user${i + 1}`,
      fullName: `Người dùng ${i + 1}`,
      email: `user${i + 1}@evn.vn`,
      phone: '',
      role: 'Inspector' as const,
      status: 'Active' as const,
      createdAt: '2026-12-01T00:00:00Z',
    }));
    TestBed.configureTestingModule({
      imports: [UserManagement],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'admin-1', role: 'SystemAdmin' }) } },
        { provide: UsersApi, useValue: { getAll: () => of(users22), getAssignable: () => of([]), listUserRegions: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const userFixture = TestBed.createComponent(UserManagement);
    userFixture.detectChanges();
    expect(userFixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(20);

    // MissionDetail resultPageSize === 20
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'm-1' }, queryParamMap: { get: () => null } }, paramMap: of(new Map()), queryParamMap: of(new Map()) } },
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }), roles: signal(['Manager']), session: signal(null) } },
        { provide: MissionsApi, useValue: { get: () => new Subject() } },
        { provide: LinesApi, useValue: { getSpansForTowerLine: () => of([]) } },
        { provide: UsersApi, useValue: { getAssignable: () => of([]) } },
        { provide: NotificationsRealtime, useValue: { notifications$: new Subject(), status$: new Subject(), aiAnalysisStatus$: new Subject(), missionEvents$: new Subject(), resync$: new Subject(), maintenanceEvents$: new Subject(), connect: vi.fn(), joinMission: vi.fn(), leaveMission: vi.fn() } },
        { provide: MissionTelemetryService, useValue: { telemetry: signal(null), status: signal('disconnected'), errorMessage: signal(null), connect: vi.fn(), disconnect: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });
    const missionDetailFixture = TestBed.createComponent(MissionDetail);
    const mdInternal = missionDetailFixture.componentInstance as unknown as { resultPageSize: () => number };
    expect(mdInternal.resultPageSize()).toBe(20);
  });
});
