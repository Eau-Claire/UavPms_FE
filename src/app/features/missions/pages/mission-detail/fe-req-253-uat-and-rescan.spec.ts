import { provideHttpClient, HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { LinesApi } from '../../../../core/services/lines-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { Mission, MissionBackendDetection } from '../../../../models/missions.models';
import { InspectionProjectDetail } from '../../../../models/projects.models';
import { statusLabel } from '../../../../shared/status/status';
import { ActiveLearningGateway } from '../../../analyst-review/active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { DetectionList } from '../../../analyst-review/pages/detection-list/detection-list';
import { DroneManagementApi } from '../../../drones/data-access/drone-management-api';
import { DroneManagement } from '../../../drones/pages/drone-management/drone-management';
import { GisDetailPanel } from '../../../gis/components/gis-detail-panel/gis-detail-panel';
import { GisTabAnomalyItem } from '../../../gis/data-access/gis-api';
import { GisTowerPopover } from '../../../gis/data-access/gis-map-view';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { MaintenanceList } from '../../../maintenance/pages/maintenance-list/maintenance-list';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { NotificationsStore } from '../../../notifications/data-access/notifications-store';
import { PreMissionApi } from '../../../pre-mission/data-access/pre-mission-api';
import { AssessmentList } from '../../../pre-mission/pages/assessment-list/assessment-list';
import { ProjectsApi } from '../../../projects/data-access/projects-api';
import { ProjectDetail } from '../../../projects/pages/project-detail/project-detail';
import { SYSTEM_SETTING_GROUP_LABELS } from '../../../system-settings/data-access/system-settings-api';
import { AssetHistoryTabs } from '../../../towers/components/asset-history-tabs/asset-history-tabs';
import { UsersApi } from '../../../users/data-access/users-api';
import { MissionTelemetryService } from '../../data-access/mission-telemetry.service';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionList } from '../mission-list/mission-list';
import { MissionDetail } from './mission-detail';

const managerUser: AuthUser = {
  id: 'u-mgr',
  email: 'mgr@evn.vn',
  fullName: 'Quản Lý',
  role: 'Manager',
  mustChangePassword: false,
};

const analystUser: AuthUser = {
  id: 'u-ana',
  email: 'ana@evn.vn',
  fullName: 'Chuyên Viên Phân Tích',
  role: 'Analyst',
  mustChangePassword: false,
};

const missionFixture: Mission = {
  id: 'm-253',
  missionCode: 'MS-20261212014416123-563',
  title: 'Kiểm tra tuyến KCC',
  assignedToUserId: 'u-insp',
  assignedToUsername: 'Nguyễn Phi Công',
  droneCode: 'UAV-01',
  status: 'Completed',
  description: '',
  managerId: 'u-mgr',
  createdByFullName: 'Quản Lý',
  managerUsername: 'mgr@evn.vn',
  createdAt: '2026-12-12T01:44:16Z',
  updatedAt: null,
  targets: [
    {
      id: 'mt-1',
      towerId: 't-1',
      towerCode: 'SPC_TD_01_001',
      sequence: 1,
      inspectionStatus: 'Inspected',
      latitude: 10.8,
      longitude: 106.7,
    },
  ],
  spans: [
    {
      id: 'ms-1',
      spanId: 's-1',
      spanCode: 'LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001',
      fromTowerCode: 'SPC_TD_01_002',
      toTowerCode: 'SPC_TD_01_001',
      sequenceOrder: 1,
      geometry: null,
    },
  ],
  team: [
    {
      id: 'assign-ana-1',
      userId: analystUser.id,
      userName: 'ana',
      userFullName: analystUser.fullName,
      assignmentRole: 'ANALYST',
      status: 'Active',
      responseStatus: 'ACCEPTED',
      checkedInAt: null,
    },
  ],
};

function setupMissionDetail(detections: readonly MissionBackendDetection[], tab = 'results') {
  TestBed.configureTestingModule({
    imports: [MissionDetail],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            paramMap: convertToParamMap({ id: missionFixture.id }),
            queryParamMap: convertToParamMap({ tab }),
          },
          paramMap: of(convertToParamMap({ id: missionFixture.id })),
          queryParamMap: of(convertToParamMap({ tab })),
        },
      },
      { provide: Auth, useValue: { user: signal(analystUser), isAuthenticated: signal(true), hasRole: () => true } },
      {
        provide: MissionsApi,
        useValue: {
          get: () => of(missionFixture),
          getAssignmentsOverview: () =>
            of({
              missionId: missionFixture.id,
              totalRequiredCount: 0,
              confirmedCount: 0,
              allConfirmed: true,
              assignments: [],
            }),
          getMissionMediaReviewStatuses: () =>
            of({ statuses: new Map(), aiProcessingStatuses: new Map(), files: [] }),
          getMissionDetections: () => of(detections),
          getMissionMaintenanceTasks: () => of([]),
          getMissionActivities: () => of([]),
          getDroneTelemetryIds: () => of([]),
        },
      },
      { provide: LinesApi, useValue: { getSpansForTowerLine: () => of([]) } },
      { provide: UsersApi, useValue: { getAll: () => of([]), getAssignable: () => of([]) } },
      {
        provide: NotificationsStore,
        useValue: {
          refresh: vi.fn(),
          markReadByReference: vi.fn(),
        },
      },
      {
        provide: NotificationsRealtime,
        useValue: {
          aiAnalysisStatus$: of(),
          missionEvents$: of(),
          resync$: of(),
          maintenanceEvents$: of(),
          notifications$: of(),
          connect: vi.fn(),
          joinMission: vi.fn(),
          leaveMission: vi.fn(),
        },
      },
      {
        provide: MissionTelemetryService,
        useValue: {
          connected: signal(false),
          telemetry: signal(null),
          errorMessage: signal(''),
          connect: vi.fn(),
          disconnect: vi.fn(),
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(MissionDetail);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement };
}

describe('FE-REQ-253 — UAT & UI-252 rescan red fixes', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  describe('FR-001 — MissionsApi.getMissionDetections standard route (W-02)', () => {
    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
    });

    it('calls GET /missions/{id}/ai-analysis/detections and flattens nested detections without inventing missing fields', () => {
      const api = TestBed.inject(MissionsApi);
      const http = TestBed.inject(HttpTestingController);
      let result: readonly MissionBackendDetection[] = [];

      api.getMissionDetections('m-253').subscribe((items) => {
        result = items;
      });

      const req = http.expectOne(`${environment.apiBaseUrl}/missions/m-253/ai-analysis/detections`);
      expect(req.request.method).toBe('GET');
      req.flush({
        success: true,
        data: [
          {
            mediaId: 'med-1',
            missionId: 'm-253',
            mediaType: 'video',
            fileUrl: 'https://minio.local/video.mp4?sig=1',
            detections: [
              {
                id: 'det-span',
                mediaId: 'med-1',
                categoryCode: 'CORROSION',
                categoryName: 'Rỉ sét dây dẫn',
                severityWeight: 5,
                isEmergencyClass: true,
                timestamp: 75,
                frameIndex: 120,
                imageUrl: 'https://minio.local/frame.jpg?sig=2',
                cropUrl: 'https://minio.local/crop.jpg?sig=3',
                gps: { lat: 10.8123, lng: 106.7456 },
                targetAssetType: 'Span',
                towerId: null,
                spanId: 's-1',
                validationStatus: 'Pending',
                analystNotes: '',
                boundingBox: { x: 10, y: 20, width: 30, height: 40 },
                createdAt: '2026-12-12T02:00:00Z',
                validatedAt: null,
              },
            ],
          },
        ],
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'det-span',
        missionId: 'm-253',
        mediaId: 'med-1',
        title: 'Rỉ sét dây dẫn',
        isEmergency: true,
        status: 'Pending',
        timestampSeconds: 75,
        timestampLabel: '01:15',
        boundingBox: { x: 10, y: 20, width: 30, height: 40 },
        latitude: 10.8123,
        longitude: 106.7456,
      });
      expect((result[0] as unknown as Record<string, unknown>)['spanId']).toBe('s-1');
      expect((result[0] as unknown as Record<string, unknown>)['targetAssetType']).toBe('Span');
      expect(result[0].tower).toBeUndefined();
      expect(result[0].description).toBeUndefined();
      http.verify();
    });

    it.each([401, 403, 404, 500])('propagates HTTP %s instead of swallowing as empty array', (status) => {
      const api = TestBed.inject(MissionsApi);
      const http = TestBed.inject(HttpTestingController);
      let caughtStatus: number | null = null;

      api.getMissionDetections('m-253').subscribe({
        next: () => {
          throw new Error('Expected error to be propagated');
        },
        error: (err: unknown) => {
          caughtStatus = err instanceof HttpErrorResponse ? err.status : null;
        },
      });

      http
        .expectOne(`${environment.apiBaseUrl}/missions/m-253/ai-analysis/detections`)
        .flush({ message: 'Failed' }, { status, statusText: 'Error' });

      expect(caughtStatus).toBe(status);
      http.verify();
    });
  });

  describe('FR-001 & FR-002 & FR-003 — MissionDetail detections & spans panel', () => {
    const detections: MissionBackendDetection[] = [
      {
        id: 'd-span',
        missionId: 'm-253',
        mediaId: 'med-1',
        title: 'Đứt sợi dây dẫn',
        categoryCode: 'BROKEN',
        severityWeight: 5,
        isEmergency: true,
        status: 'Pending',
        timestampSeconds: 65,
        timestampLabel: '01:05',
        imageUrl: 'https://minio.local/frame.jpg',
        sourceUrl: 'https://minio.local/video.mp4',
        boundingBox: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
        detectedAt: '2026-12-12T03:00:00Z',
        ...({ targetAssetType: 'Span', spanId: 's-1', tower: 'Cột chưa xác định' } as Partial<MissionBackendDetection>),
      },
      {
        id: 'd-tower',
        missionId: 'm-253',
        mediaId: 'med-2',
        title: 'Nứt sứ',
        categoryCode: 'CRACK',
        severityWeight: 2,
        isEmergency: false,
        status: 'InReview',
        detectedAt: '2026-12-12T02:00:00Z',
        towerId: 't-1',
      },
      {
        id: 'd-none',
        missionId: 'm-253',
        mediaId: 'med-3',
        title: 'Phát hiện chưa gắn tài sản',
        categoryCode: 'OTHER',
        severityWeight: 1,
        isEmergency: false,
        status: 'Approved',
        tower: 'Cột chưa xác định',
        detectedAt: '2026-12-12T01:00:00Z',
      },
    ];

    it('renders Khoảng cột / Cột điện / Tài sản — correctly, keeps emergency/bbox/video time, and uses Chờ thẩm định', () => {
      const { fixture, host } = setupMissionDetail(detections);
      const cards = Array.from(host.querySelectorAll('.detection-card'));
      // Bu 2026-12-20: không còn tab Tất cả; mặc định Chưa duyệt, thẻ Approved nằm ở tab Xác nhận (Bu thống nhất từ Xác nhận/Từ chối).
      expect(cards).toHaveLength(2);

      const spanCardText = cards[0].textContent ?? '';
      expect(spanCardText).toContain('Khoảng cột');
      expect(spanCardText).toContain('LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001');
      expect(spanCardText).not.toContain('Cột chưa xác định');
      expect(spanCardText).not.toContain('Chưa gắn cột');
      expect(spanCardText).toContain('Chờ thẩm định');
      expect(spanCardText).toContain('Khẩn cấp');
      expect(spanCardText).toContain('01:05');

      const towerCardText = cards[1].textContent ?? '';
      expect(towerCardText).toContain('Cột điện');
      expect(towerCardText).toContain('SPC_TD_01_001');
      expect(towerCardText).toContain('Chờ thẩm định');

      Array.from(host.querySelectorAll<HTMLButtonElement>('.review-status-tabs button[role="tab"]'))
        .find((btn) => btn.textContent?.includes('Xác nhận'))
        ?.click();
      fixture.detectChanges();
      const noneCardText = host.querySelector('.detection-card')?.textContent ?? '';
      expect(noneCardText).toContain('Tài sản');
      expect(noneCardText).toContain('—');
      expect(noneCardText).not.toContain('Cột chưa xác định');
      expect(noneCardText).not.toContain('Chưa gắn cột');
    });

    it('preserves status and emergency filters FE-side on loaded detections', () => {
      const { fixture, host } = setupMissionDetail(detections);
      const internal = fixture.componentInstance as unknown as {
        resultPriorityFilter: { set(v: string): void };
        resultStatusFilter: { set(v: string): void };
      };

      internal.resultPriorityFilter.set('emergency');
      fixture.detectChanges();
      expect(host.querySelectorAll('.detection-card')).toHaveLength(1);

      internal.resultPriorityFilter.set('');
      internal.resultStatusFilter.set('Approved');
      fixture.detectChanges();
      expect(host.querySelectorAll('.detection-card')).toHaveLength(1);
      expect(host.querySelector('.detection-card')?.textContent).toContain('Phát hiện chưa gắn tài sản');
    });

    it('removes Chi tiết link from Khoảng cột (N) list while keeping selectable row button (FR-003)', () => {
      const { fixture, host } = setupMissionDetail([], 'overview');
      const spansPanel = host.querySelector('[aria-labelledby="mission-spans-title"]');
      expect(spansPanel).not.toBeNull();
      expect(spansPanel?.querySelectorAll('a')).toHaveLength(0);
      expect(spansPanel?.textContent).not.toContain('Chi tiết');

      const btn = spansPanel?.querySelector<HTMLButtonElement>('.mission-span-waypoint');
      expect(btn).not.toBeNull();
      btn?.click();
      fixture.detectChanges();
      expect(btn?.getAttribute('aria-pressed')).toBe('true');
    });
  });

  describe('FR-002 — Unified Chờ thẩm định label across detection screens', () => {
    it('keeps general statusLabel("PENDING") as Chờ duyệt for field reports / other flows', () => {
      expect(statusLabel('PENDING')).toBe('Chờ duyệt');
    });

    it('renders Chờ thẩm định for Pending and InReview in DetectionList', () => {
      const items: AnomalyItem[] = [
        {
          id: 'a-pending',
          mediaUrl: '',
          towerId: 't-1',
          towerCode: 'VT01',
          missionCode: 'MS-1',
          missionName: 'M1',
          categoryName: 'Nứt sứ',
          categoryCode: 'CRACK',
          validationStatus: 'Pending',
          analystNotes: '',
          aiSource: 'Cloud',
          analysisRunId: null,
          executionLocation: 'Cloud',
          supersededById: null,
          createdAt: '2026-12-10T01:00:00Z',
          severity: 2,
          isEmergency: false,
        },
        {
          id: 'a-inreview',
          mediaUrl: '',
          towerId: 't-1',
          towerCode: 'VT01',
          missionCode: 'MS-1',
          missionName: 'M1',
          categoryName: 'Rỉ sét',
          categoryCode: 'RUST',
          validationStatus: 'InReview',
          analystNotes: '',
          aiSource: 'Cloud',
          analysisRunId: null,
          executionLocation: 'Cloud',
          supersededById: null,
          createdAt: '2026-12-10T01:00:00Z',
          severity: 2,
          isEmergency: false,
        },
      ];
      const page = { items, totalCount: 2, pageIndex: 1, pageSize: 20, totalPages: 1 };
      TestBed.configureTestingModule({
        imports: [DetectionList],
        providers: [
          provideRouter([]),
          { provide: AnomalyApi, useValue: { listPending: () => of(page), listReviewed: () => of(page) } },
          {
            provide: ActiveLearningGateway,
            useValue: { enabled: false, isLocalMode: false, statusFor: () => null, learningStatusFor: () => null },
          },
          { provide: Auth, useValue: { user: signal(analystUser), isAuthenticated: signal(true), hasRole: () => true } },
        ],
      });
      const fixture = TestBed.createComponent(DetectionList);
      fixture.detectChanges();
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('Chờ thẩm định');
      expect(text).not.toContain('Đang thẩm định');
      expect(text).not.toContain('Chờ duyệt');
    });

    it('renders Chờ thẩm định for InReview anomaly in GisDetailPanel', () => {
      const towerView: GisTowerPopover = {
        kind: 'tower',
        id: 't1',
        code: 'VT-01',
        lineId: 'l1',
        lineCode: 'DZ-110-01',
        placeId: 'w1',
        placeLabel: 'Phường A',
        coordinatesLabel: '10.78, 106.70',
        towerType: 'Cột thép',
        level: 'watch',
      };
      const anomalies: GisTabAnomalyItem[] = [
        {
          id: 'a-1',
          categoryName: 'Rỉ sét nhẹ',
          status: 'InReview',
          isEmergency: false,
          detectedAt: '2026-12-13T10:00:00Z',
        },
      ];
      TestBed.configureTestingModule({
        imports: [GisDetailPanel],
        providers: [
          provideRouter([]),
          { provide: Auth, useValue: { user: signal(analystUser), isAuthenticated: signal(true), hasRole: () => true } },
        ],
      });
      const fixture = TestBed.createComponent(GisDetailPanel);
      fixture.componentRef.setInput('view', towerView);
      fixture.componentRef.setInput('activeTab', 'issues');
      fixture.componentRef.setInput('anomalies', anomalies);
      fixture.componentRef.setInput('tickets', []);
      fixture.detectChanges();
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('Chờ thẩm định');
      expect(text).not.toContain('Đang thẩm định');
    });
  });

  describe('FR-004 & FR-006 — DroneManagement label & plain-text code column', () => {
    it('renders plain text code in column 1 and labels form input Mã UAV without (Drone Code)', () => {
      TestBed.configureTestingModule({
        imports: [DroneManagement],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          {
            provide: DroneManagementApi,
            useValue: {
              getDrones: () =>
                of([
                  {
                    id: 'd-1',
                    code: 'PILOT-UAV01',
                    name: 'UAV 1',
                    model: 'M350',
                    operationalStatus: 'Available',
                    technicalHealth: 'Healthy',
                    createdAt: '2026-12-10T00:00:00Z',
                  },
                ]),
              getRegions: () => of([]),
            },
          },
          { provide: Auth, useValue: { user: signal(managerUser) } },
        ],
      });
      const fixture = TestBed.createComponent(DroneManagement);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      const codeCell = host.querySelector('tbody tr td.management-code-cell');
      expect(codeCell?.textContent?.trim()).toBe('PILOT-UAV01');
      expect(codeCell?.querySelector('a')).toBeNull();
      expect(host.querySelector('tbody tr a.app-btn-action[href="/drones/d-1"]')?.textContent?.trim()).toBe('Chi tiết');

      (fixture.componentInstance as unknown as { openCreate(): void }).openCreate();
      fixture.detectChanges();
      const label = host.querySelector('label[for="drone-code"]')?.textContent ?? '';
      expect(label).toContain('Mã UAV');
      expect(label).not.toContain('Drone Code');
    });
  });

  describe('FR-005 — SystemSettings PreMission group label', () => {
    it('uses Ngưỡng kiểm tra tiền bay instead of Ngưỡng Pre-Mission', () => {
      expect(SYSTEM_SETTING_GROUP_LABELS.PreMission).toBe('Ngưỡng kiểm tra tiền bay');
    });
  });

  describe('FR-007 — ProjectDetail towers tab plain-text code + Chi tiết action', () => {
    it('renders plain text tower code and Chi tiết link in last column', () => {
      const detail: InspectionProjectDetail = {
        project: {
          id: 'p1',
          projectCode: 'DKT-01',
          name: 'Đợt kiểm tra',
          description: '',
          regionId: 'r1',
          regionName: 'Phường A',
          managerId: 'u1',
          managerName: 'An',
          status: 'Active',
          startDate: '2026-12-01T00:00:00Z',
          endDate: '2026-12-31T00:00:00Z',
          earlyCloseReason: null,
          closedAt: null,
          towerCount: 1,
          completedMissionCount: 0,
          eligibleMissionCount: 0,
          draftMissionCount: 0,
          cancelledMissionCount: 0,
          missionProgressPercent: 0,
          canComplete: false,
          requiresScopeReductionReason: false,
          activeMissionCount: 0,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: null,
          transmissionLines: [],
        },
        towers: [
          {
            towerId: 't1',
            towerCode: 'PILOT-T01',
            transmissionLineId: 'l1',
            transmissionLineCode: 'LN-110-01',
            sequenceOrder: 1,
            towerType: 'Cột thép',
          },
        ],
        missions: [],
      };
      TestBed.configureTestingModule({
        imports: [ProjectDetail],
        providers: [
          provideRouter([]),
          {
            provide: ProjectsApi,
            useValue: {
              get: () => of(detail),
              getDetail: () => of(detail),
              getById: () => of(detail),
            },
          },
          { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } },
        ],
      });
      const fixture = TestBed.createComponent(ProjectDetail);
      fixture.componentRef.setInput('id', 'p1');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const towerRow = host.querySelector('[aria-labelledby="project-towers-title"] tbody tr');
      expect(towerRow?.querySelector('a.code-link')).toBeNull();
      expect(towerRow?.querySelector('td:nth-child(3)')?.textContent?.trim()).toBe('PILOT-T01');
      expect(towerRow?.querySelector('a.app-btn-action[href="/towers/t1"]')?.textContent?.trim()).toBe('Chi tiết');
    });
  });

  describe('FR-008 — Long codes wrap instead of truncating with ellipsis', () => {
    it('uses .cell-code-wrap (not .cell-truncate) in AssessmentList, MissionList, MaintenanceList, and AssetHistoryTabs', () => {
      TestBed.configureTestingModule({
        imports: [AssessmentList, MissionList, MaintenanceList, AssetHistoryTabs],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          {
            provide: Auth,
            useValue: {
              user: signal(managerUser),
              roles: signal([managerUser.role]),
              session: signal({ user: managerUser, accessToken: 'tok', expiresAt: Date.now() + 60_000 }),
              isAuthenticated: signal(true),
              hasRole: () => true,
            },
          },
          {
            provide: PreMissionApi,
            useValue: {
              getRegions: () => of([]),
              list: () =>
                of({
                  items: [
                    {
                      id: 'pm-1',
                      assessmentCode: 'PMA-50500000-LONG-CODE',
                      regionName: 'Phường A',
                      plannedStart: '2026-12-12T01:00:00Z',
                      status: 'Ready',
                      environmentReady: true,
                      teamReady: true,
                      droneReady: true,
                      technicalReady: true,
                    },
                  ],
                  totalCount: 1,
                  pageIndex: 1,
                  pageSize: 20,
                  totalPages: 1,
                }),
            },
          },
          {
            provide: MissionsApi,
            useValue: {
              list: () =>
                of({
                  items: [missionFixture],
                  totalCount: 1,
                  pageIndex: 1,
                  pageSize: 20,
                  totalPages: 1,
                }),
            },
          },
          {
            provide: MaintenanceApi,
            useValue: {
              technicians: () => of([]),
              list: () =>
                of({
                  items: [
                    {
                      id: 'tk-1',
                      ticketCode: 'TKT-20261213-5345',
                      description: 'Sửa sứ cách điện',
                      priority: 'High',
                      status: 'Open',
                      createdAt: '2026-12-13T00:00:00Z',
                    },
                  ],
                  totalCount: 1,
                  pageIndex: 1,
                  pageSize: 20,
                  totalPages: 1,
                }),
              getMyTasks: () => of({ items: [], totalCount: 0, pageIndex: 1, pageSize: 20, totalPages: 1 }),
            },
          },
        ],
      });

      const assessmentFixture = TestBed.createComponent(AssessmentList);
      assessmentFixture.detectChanges();
      const assessmentCode = (assessmentFixture.nativeElement as HTMLElement).querySelector('tbody tr td:first-child span');
      expect(assessmentCode?.classList.contains('cell-code-wrap')).toBe(true);
      expect(assessmentCode?.classList.contains('cell-truncate')).toBe(false);

      const missionFixtureComp = TestBed.createComponent(MissionList);
      missionFixtureComp.detectChanges();
      const missionCode = (missionFixtureComp.nativeElement as HTMLElement).querySelector('tbody tr td:first-child span');
      expect(missionCode?.classList.contains('cell-code-wrap')).toBe(true);
      expect(missionCode?.classList.contains('cell-truncate')).toBe(false);

      const maintenanceFixture = TestBed.createComponent(MaintenanceList);
      maintenanceFixture.detectChanges();
      const maintenanceCode = (maintenanceFixture.nativeElement as HTMLElement).querySelector('tbody tr td:first-child span');
      expect(maintenanceCode?.classList.contains('cell-code-wrap')).toBe(true);
      expect(maintenanceCode?.classList.contains('cell-truncate')).toBe(false);

      const historyFixture = TestBed.createComponent(AssetHistoryTabs);
      const emptyPage = { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 };
      historyFixture.componentRef.setInput('assetLabel', 'Cột VT01');
      historyFixture.componentRef.setInput('activeTab', 'maintenance');
      historyFixture.componentRef.setInput('anomaliesPagination', emptyPage);
      historyFixture.componentRef.setInput('maintenancePagination', { ...emptyPage, totalItems: 1 });
      historyFixture.componentRef.setInput('maintenanceHistory', [
        {
          id: 'tk-1',
          ticketCode: 'TKT-20261213-5345',
          description: 'Sửa sứ',
          priority: 'High',
          status: 'Open',
          dueDate: null,
          resolvedAt: null,
          proofs: [],
        },
      ]);
      historyFixture.detectChanges();
      const historyCode = (historyFixture.nativeElement as HTMLElement).querySelector('#span-panel-maintenance tbody tr td:first-child span');
      expect(historyCode?.classList.contains('cell-code-wrap')).toBe(true);
      expect(historyCode?.classList.contains('cell-truncate')).toBe(false);
    });
  });
});
