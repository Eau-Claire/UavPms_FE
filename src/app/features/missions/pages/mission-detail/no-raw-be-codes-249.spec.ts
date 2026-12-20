import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import {
  AppstoreOutline,
  ArrowLeftOutline,
  AuditOutline,
  CheckCircleOutline,
  EnvironmentOutline,
  FilterOutline,
  ReloadOutline,
  SafetyCertificateOutline,
  SearchOutline,
  ToolOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { TowerHistory } from '../../../../models/assets.models';
import { FieldReportPage } from '../../../../models/field-reports.models';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { Mission } from '../../../../models/missions.models';
import { AiDetection } from '../../../ai-analysis/data-access/ai-analysis-api';
import {
  AiAnalysisSessionStore,
  StandaloneMediaPreview,
} from '../../../ai-analysis/data-access/ai-analysis-session-store';
import { StandaloneUpload } from '../../../ai-analysis/pages/standalone-upload/standalone-upload';
import { AnomalyApi } from '../../../analyst-review/data-access/anomaly-api';
import { MissionMediaReviewApi } from '../../../analyst-review/data-access/mission-media-review-api';
import { MissionMediaReview } from '../../../analyst-review/pages/detection-review/mission-media-review';
import { FieldReportsApi } from '../../../field-reports/data-access/field-reports-api';
import { FieldReportList } from '../../../field-reports/pages/field-report-list/field-report-list';
import { RegionsApi } from '../../../../core/services/regions-api';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { MaintenanceDetail } from '../../../maintenance/pages/maintenance-detail/maintenance-detail';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { LinesApi as TowerLinesApi } from '../../../towers/data-access/lines-api';
import { RegionsApi as TowerRegionsApi } from '../../../towers/data-access/regions-api';
import { TowersApi } from '../../../towers/data-access/towers-api';
import { TowerDetail } from '../../../towers/pages/tower-detail/tower-detail';
import { UsersApi } from '../../../users/data-access/users-api';
import { priorityLabel } from '../../../../shared/status/status';
import { maintenanceStatusLabel, towerInspectionStatusLabel } from '../../data-access/mission-access';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionDetail } from './mission-detail';

describe('FE-REQ-249 FR-002 & FR-008: Eliminates raw BE enum/code strings and invented fallbacks', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-002 (B-28 / BUG-2): renders Vietnamese defect labels in MissionMediaReview and puts code + #id in title', () => {
    const api = {
      list: vi.fn(() =>
        of([
          {
            id: 'med-1',
            kind: 'video',
            fileUrl: '/survey.mp4',
            aiProcessingStatus: 'Completed',
            reviewStatus: 'HasAnomalies',
            parentMediaId: null,
            timestampSeconds: null,
            detectedCount: 2,
            detections: [
              { id: '39d880e8-1111-2222-3333-444455556666', code: 'FOREIGN_OBJECT', name: null },
              { id: '5cecfdcb-1111-2222-3333-444455556666', code: 'BROKEN_INSULATOR', name: 'Bát cách điện vỡ' },
            ],
          },
        ]),
      ),
      markClean: vi.fn(() => of(null)),
      capture: vi.fn(() => of(null)),
      createManual: vi.fn(() => of(null)),
      categories: vi.fn(() => of([])),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ missionId: 'm1' }) } } },
        { provide: Auth, useValue: { user: () => ({ role: 'Analyst' }) } },
        { provide: MissionMediaReviewApi, useValue: api },
        {
          provide: AnomalyApi,
          useValue: { getMissionTargets: () => of([]), getMissionSpans: () => of([]) },
        },
      ],
    });
    const fixture = TestBed.createComponent(MissionMediaReview);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const links = Array.from(host.querySelectorAll<HTMLAnchorElement>('.media-result-links a'));
    expect(links).toHaveLength(2);
    expect(links[0].textContent?.trim()).toBe('Vật thể lạ');
    expect(links[0].getAttribute('title')).toContain('FOREIGN_OBJECT');
    expect(links[0].getAttribute('title')).toContain('#39d880e8');
    expect(links[0].textContent).not.toContain('FOREIGN_OBJECT');
    expect(links[0].textContent).not.toContain('#39d880e8');

    expect(links[1].textContent?.trim()).toBe('Bát cách điện vỡ');
    expect(links[1].textContent).not.toContain('BROKEN_INSULATOR');
    expect(links[1].textContent).not.toContain('#5cecfdcb');
  });

  it('FR-002 & FR-008: translates BE statuses without "Trạng thái máy chủ:", translates media.kind, removes "Chờ kiểm tra", and avoids new Date() confirmedAt', async () => {
    const realtime = {
      status$: new Subject(),
      aiAnalysisStatus$: new Subject(),
      missionEvents$: new Subject(),
      notifications$: new Subject(),
      resync$: new Subject(),
      maintenanceEvents$: new Subject(),
      connect: vi.fn(),
      joinMission: vi.fn(),
      leaveMission: vi.fn(),
    };
    const mission: Mission = {
      id: 'm-249-raw',
      missionCode: 'MS-249',
      title: 'Kiểm tra tuyến 110kV',
      assignedToUserId: 'u-insp',
      assignedToUsername: 'Phi công A',
      droneCode: 'UAV-01',
      status: 'InProgress',
      description: '',
      managerId: 'u-mgr',
      createdByFullName: 'Quản lý A',
      managerUsername: 'mgr@evn.vn',
      createdAt: '2026-12-14T00:00:00Z',
      updatedAt: null,
      confirmedAt: null,
      targets: [
        { id: 'tar-1', towerId: 't1', towerCode: 'C1', sequence: 1, inspectionStatus: '', latitude: 10.8, longitude: 106.7 },
        { id: 'tar-2', towerId: 't2', towerCode: 'C2', sequence: 2, inspectionStatus: '', latitude: 10.81, longitude: 106.71 },
      ],
      team: [],
    };
    const missionsApi = {
      get: () => of(mission),
      getAssignmentsOverview: () =>
        of({
          missionId: 'm-249-raw',
          totalRequiredCount: 1,
          confirmedCount: 1,
          allConfirmed: true,
          assignments: [],
        }),
      getMissionDetections: () => of([]),
      getMissionMediaReviewStatuses: () =>
        of({
          statuses: new Map([
            ['f1', 'skipped'],
            ['f2', 'hasanomalies'],
            ['f3', 'weird_unknown_state'],
          ]),
          hasIncompleteRows: false,
          files: [
            {
              id: 'f1',
              kind: 'image',
              fileUrl: '/f1.jpg',
              validationStatus: 'skipped',
              aiProcessingStatus: 'Skipped',
              reviewStatus: 'Pending',
              capturedAt: null,
              createdAt: '2026-12-14T00:00:00Z',
              detectedCount: 0,
            },
            {
              id: 'f2',
              kind: 'video',
              fileUrl: '/f2.mp4',
              validationStatus: 'hasanomalies',
              aiProcessingStatus: 'Completed',
              reviewStatus: 'HasAnomalies',
              capturedAt: null,
              createdAt: '2026-12-14T00:00:00Z',
              detectedCount: 1,
            },
            {
              id: 'f3',
              kind: 'image',
              fileUrl: '/f3.jpg',
              validationStatus: 'weird_unknown_state',
              aiProcessingStatus: 'Completed',
              reviewStatus: 'Pending',
              capturedAt: null,
              createdAt: '2026-12-14T00:00:00Z',
              detectedCount: 0,
            },
          ],
        }),
      getMissionMaintenanceTasks: () => of([]),
      getMissionActivities: () => of([]),
    };
    const managerUser: AuthUser = {
      id: 'u-mgr',
      email: 'mgr@evn.vn',
      fullName: 'Quản lý A',
      role: 'Manager',
      mustChangePassword: false,
    };

    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'm-249-raw' }),
              queryParamMap: convertToParamMap({ tab: 'overview' }),
            },
            queryParamMap: new BehaviorSubject(convertToParamMap({ tab: 'overview' })),
          },
        },
        { provide: Auth, useValue: { user: signal(managerUser), session: signal(null) } },
        { provide: UsersApi, useValue: { getAll: () => of([]), getAssignable: () => of([]), getGeographicScopes: () => of({ userId: 'u-mgr', regions: [] }) } },
        { provide: NotificationsRealtime, useValue: realtime },
        { provide: MissionsApi, useValue: missionsApi },
      ],
    });
    const fixture: ComponentFixture<MissionDetail> = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    // FR-008: Overview must NOT display invented "Chờ kiểm tra"
    expect(host.textContent).not.toContain('Chờ kiểm tra');
    // FR-008: loadAssignmentsOverview must NOT invent confirmedAt timestamp via new Date()
    const internal = fixture.componentInstance as unknown as {
      mission: () => Mission | null;
      setTab: (tab: string) => void;
    };
    expect(internal.mission()?.confirmedAt).toBeNull();

    // Switch to towers tab -> must not render Trạng thái kiểm tra / Chờ kiểm tra
    internal.setTab('towers');
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Trạng thái kiểm tra');
    expect(host.textContent).not.toContain('Chờ kiểm tra');

    // Switch to processing tab -> saved media status must translate cleanly without "Trạng thái máy chủ:"
    internal.setTab('processing');
    fixture.detectChanges();
    const savedStatuses = Array.from(host.querySelectorAll('.mission-saved-media-status')).map(
      (el) => el.textContent?.trim() ?? '',
    );
    expect(host.textContent).not.toContain('Trạng thái máy chủ:');
    // Bu 2026-12-20: tab Xử lý chỉ giữ tiến trình; thẻ tệp đã lưu chỉ còn ở Thẩm định tư liệu.
    expect(savedStatuses).toEqual([]);
  });

  it('FR-002: translates raw categoryCode across FieldReportList, MaintenanceDetail, TowerDetail, and StandaloneUpload', async () => {
    // 1. FieldReportList
    const frPage: FieldReportPage = {
      items: [
        {
          id: 'fr-1',
          reportCode: 'FR-001',
          targetAssetType: 'Tower',
          towerId: 'tw-1',
          towerCode: 'VT01',
          spanId: null,
          spanCode: null,
          transmissionLineId: 'l-1',
          transmissionLineCode: 'DZ110',
          regionId: 'r-1',
          regionName: 'Phường 1',
          categoryCode: 'FOREIGN_OBJECT',
          categoryName: '',
          severity: 'Normal',
          description: 'Dị vật bám sứ.',
          validationStatus: 'Pending',
          reporterId: 'u-1',
          reporterName: 'A',
          sourceTicketId: null,
          mediaUrls: [],
          createdAt: '2026-12-14T00:00:00Z',
        },
      ],
      pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
    };
    TestBed.configureTestingModule({
      imports: [FieldReportList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: FieldReportsApi, useValue: { list: () => of(frPage) } },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn(), info: vi.fn() } },
      ],
    });
    const frFix = TestBed.createComponent(FieldReportList);
    frFix.detectChanges();
    await frFix.whenStable();
    const frHost = frFix.nativeElement as HTMLElement;
    expect(frHost.textContent).toContain('Vật thể lạ');
    expect(frHost.textContent).not.toContain('FOREIGN_OBJECT');
    TestBed.resetTestingModule();

    // 2. MaintenanceDetail
    const mTicket: MaintenanceTicket = {
      id: 't1',
      ticketCode: 'TKT-1',
      anomalyId: 'a1',
      managerId: 'm1',
      status: 'Open',
      priority: 'High',
      description: 'Xử lý',
      createdAt: '2026-12-14T00:00:00Z',
      anomaly: {
        id: 'a1',
        validationStatus: 'Confirmed',
        missionId: 'ms1',
        categoryCode: 'BROKEN_INSULATOR',
        categoryName: undefined,
        isEmergencyClass: false,
      },
      proofs: [],
    };
    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline]),
        { provide: MaintenanceApi, useValue: { get: () => of(mTicket), technicians: () => of([]) } },
        { provide: Auth, useValue: { user: () => ({ id: 'm1', role: 'Manager' }) } },
        {
          provide: NotificationsRealtime,
          useValue: {
            connect: vi.fn(),
            joinMaintenance: vi.fn(),
            leaveMaintenance: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
            maintenanceEvents$: new Subject().asObservable(),
            notifications$: new Subject().asObservable(),
            status$: new Subject().asObservable(),
            disconnect: vi.fn(),
          },
        },
      ],
    });
    const mdFix = TestBed.createComponent(MaintenanceDetail);
    mdFix.componentRef.setInput('id', 't1');
    mdFix.detectChanges();
    const mdHost = mdFix.nativeElement as HTMLElement;
    expect(mdHost.textContent).toContain('Vỡ bát cách điện');
    expect(mdHost.textContent).not.toContain('BROKEN_INSULATOR');
    TestBed.resetTestingModule();

    // 3. TowerDetail / AssetHistoryTabs
    const tHistory: TowerHistory = {
      tower: { id: 'tw1', regionId: 'r1', regionName: 'TP.HCM', towerCode: 'VT01', latitude: 10.8, longitude: 106.7 },
      anomalies: [
        {
          id: 'a1',
          mediaId: 'm1',
          missionId: 'ms1',
          categoryCode: 'BIRD_NEST',
          categoryName: '',
          validationStatus: 'Pending',
          aiSource: 'yolo',
          detectedAt: '2026-12-14T00:00:00Z',
        },
      ],
      maintenanceHistory: [],
      stats: { totalAnomalies: 1, pendingAnomalies: 1, confirmedAnomalies: 0, openAnomalies: 1, totalTickets: 0, openTickets: 0, inProgressTickets: 0, activeTickets: 0 },
      anomaliesPagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
      maintenancePagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
    };
    TestBed.configureTestingModule({
      imports: [TowerDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([AppstoreOutline, ArrowLeftOutline, AuditOutline, EnvironmentOutline, FilterOutline, ReloadOutline, SearchOutline]),
        { provide: TowersApi, useValue: { history: () => of(tHistory), update: vi.fn(), setStatus: vi.fn() } },
        { provide: TowerRegionsApi, useValue: { getAll: () => of([]) } },
        { provide: TowerLinesApi, useValue: { listAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'Analyst' }) } },
      ],
    });
    const tdFix = TestBed.createComponent(TowerDetail);
    tdFix.componentRef.setInput('id', 'tw1');
    tdFix.detectChanges();
    await tdFix.whenStable();
    tdFix.detectChanges();
    const tdHost = tdFix.nativeElement as HTMLElement;
    expect(tdHost.textContent).toContain('Tổ chim');
    expect(tdHost.textContent).not.toContain('BIRD_NEST');
    TestBed.resetTestingModule();

    // 4. StandaloneUpload
    TestBed.configureTestingModule({
      imports: [StandaloneUpload],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        AiAnalysisSessionStore,
        {
          provide: Auth,
          useValue: { user: signal({ id: 'u1', email: 'm@evn.vn', fullName: 'An', role: 'Manager', mustChangePassword: false }) },
        },
      ],
    });
    const store = TestBed.inject(AiAnalysisSessionStore);
    const preview: StandaloneMediaPreview = {
      id: 'm1',
      file: new File(['x'], 't.jpg', { type: 'image/jpeg' }),
      name: 't.jpg',
      sizeFormatted: '1 MB',
      previewUrl: 'blob:1',
      thumbnailUrl: 'blob:1',
      resolution: '1920x1080',
      fps: '-',
      duration: '-',
      durationSeconds: 0,
      kind: 'image',
      status: 'Hoàn tất',
      progress: 100,
    };
    const detection: AiDetection = {
      id: 'd1',
      title: 'Tổ chim',
      categoryCode: 'WEIRD_CUSTOM_BE_ENUM',
      description: 'Mô tả',
      mediaType: 'image',
      timestampSeconds: null,
      timestampLabel: 'Ảnh đơn lẻ',
      frameIndex: 1,
      gps: '10.8, 106.7',
      tower: 'VT01',
      missionName: 'Độc lập',
      imageUrl: 'blob:1',
      severityWeight: 2,
      isEmergency: false,
      status: 'Pending',
      detectedAt: '2026-12-14T00:00:00Z',
    };
    store.setFiles([preview]);
    store.setDetections([detection]);
    store.selectDetection(detection);
    store.setWorkflowStage('inspected');
    const suFix = TestBed.createComponent(StandaloneUpload);
    suFix.detectChanges();
    const suHost = suFix.nativeElement as HTMLElement;
    expect(suHost.textContent).not.toContain('WEIRD_CUSTOM_BE_ENUM');
    expect(suHost.textContent).toContain('Khiếm khuyết khác');
  });

  it('FR-008 (HC-03): status helpers return — when empty/null instead of inventing labels', () => {
    expect(towerInspectionStatusLabel('')).toBe('—');
    expect(towerInspectionStatusLabel(null)).toBe('—');
    expect(maintenanceStatusLabel('')).toBe('—');
    expect(maintenanceStatusLabel(null)).toBe('—');
    expect(priorityLabel(null)).toBe('—');
    expect(priorityLabel('')).toBe('—');
  });
});
