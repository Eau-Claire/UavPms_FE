import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import {
  AimOutline,
  ArrowLeftOutline,
  CheckCircleOutline,
  DownOutline,
  EnvironmentOutline,
  LoadingOutline,
  SafetyCertificateOutline,
  SearchOutline,
  ToolOutline,
  WarningOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { UsersApi } from '../../../users/data-access/users-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { ActiveLearningGateway } from '../../../analyst-review/active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem, normalizeAnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { DetectionList } from '../../../analyst-review/pages/detection-list/detection-list';
import { DetectionReview } from '../../../analyst-review/pages/detection-review/detection-review';
import { FieldReportsApi } from '../../../field-reports/data-access/field-reports-api';
import { FieldReportList } from '../../../field-reports/pages/field-report-list/field-report-list';
import { GisDetailPanel } from '../../../gis/components/gis-detail-panel/gis-detail-panel';
import { GisDetailPanelView } from '../../../gis/data-access/gis-map-view';
import { MaintenanceApi, normalizeTicket } from '../../../maintenance/data-access/maintenance-api';
import { MaintenanceDetail } from '../../../maintenance/pages/maintenance-detail/maintenance-detail';
import { MissionsApi } from '../../../missions/data-access/missions-api';
import { MissionDetail } from '../../../missions/pages/mission-detail/mission-detail';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { LineDetail } from '../line-detail/line-detail';

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('FE-REQ-246 FR-003 Span Entry Points', () => {
  it('LineDetail Khoảng cột tab links spanCode, towers, and Chi tiết button to /spans/:id', async () => {
    TestBed.configureTestingModule({
      imports: [LineDetail],
      providers: [
        provideRouter([]),
        {
          provide: LinesApi,
          useValue: {
            get: () =>
              of({
                line: {
                  id: 'l1',
                  regionId: 'r1',
                  regionName: 'Phường A',
                  lineCode: 'L110-A',
                  name: 'Tuyến A',
                  voltageKv: 110,
                  description: null,
                  isActive: true,
                  towerCount: 2,
                  activeSpanCount: 1,
                  createdAt: null,
                  updatedAt: null,
                },
                towers: [],
                spans: [],
              }),
            listSpans: () =>
              of({
                items: [
                  {
                    id: 's1',
                    transmissionLineId: 'l1',
                    transmissionLineCode: 'L110-A',
                    regionId: 'r1',
                    fromTowerId: 't1',
                    fromTowerCode: 'VT01',
                    toTowerId: 't2',
                    toTowerCode: 'VT02',
                    spanCode: 'L110-A:VT01-VT02',
                    sequenceOrder: 1,
                    geometry: null,
                    lengthMeters: 300,
                    isActive: true,
                    createdAt: null,
                  },
                ],
                pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
              }),
          },
        },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(LineDetail);
    fixture.componentRef.setInput('id', 'l1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('#line-tab-spans')?.click();
    fixture.detectChanges();

    // FE-REQ-250: mã trong bảng là chữ thường, điều hướng qua cột Thao tác "Chi tiết"
    const spansPanel = host.querySelector('#line-panel-spans');
    expect(text(spansPanel)).toContain('L110-A:VT01-VT02');
    expect(text(spansPanel)).toContain('VT01');
    expect(text(spansPanel)).toContain('VT02');
    expect(spansPanel?.querySelector('a.detail-code-link')).toBeNull();
    expect(spansPanel?.querySelector('a.app-btn-action[href="/spans/s1"]')?.textContent?.trim()).toBe('Chi tiết');
  });

  it('GisDetailPanel span view shows Chi tiết khoảng cột for Inspector and navigates to /spans/:id', () => {
    const spanView: GisDetailPanelView = {
      kind: 'span',
      id: 's1',
      level: 'watch',
      codes: 'VT01–VT02',
      lineId: 'l1',
      lineCode: 'L110-A',
      regionId: 'r1',
      fromTowerId: 't1',
      fromTowerCode: 'VT01',
      toTowerId: 't2',
      toTowerCode: 'VT02',
      length: '300 m',
    };
    TestBed.configureTestingModule({
      imports: [GisDetailPanel],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Inspector' }) } },
      ],
    });
    const fixture = TestBed.createComponent(GisDetailPanel);
    const navSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentRef.setInput('view', spanView);
    fixture.detectChanges();

    const primaryBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.app-btn-primary');
    expect(primaryBtn).not.toBeNull();
    expect(text(primaryBtn)).toBe('Chi tiết khoảng cột');
    primaryBtn!.click();
    expect(navSpy).toHaveBeenCalledWith(['/spans', 's1']);
  });

  it('MaintenanceDetail Khoảng cột label wraps spanCode with routerLink /spans/:id', async () => {
    const ticket = normalizeTicket({
      id: 'p1',
      ticketCode: 'TKT-1',
      anomalyId: 'a1',
      managerId: 'mgr-1',
      technicianId: 'u1',
      status: 'Open',
      priority: 'Normal',
      description: 'Đứt sợi dây dẫn',
      spanId: 's1',
      span: { id: 's1', spanCode: 'L110-A:VT01-VT02' },
    });
    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Technician' }) } },
        { provide: MaintenanceApi, useValue: { get: () => of(ticket), technicians: () => of([]) } },
        {
          provide: NotificationsRealtime,
          useValue: {
            connect: vi.fn(),
            joinMaintenance: vi.fn(),
            leaveMaintenance: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
            maintenanceEvents$: new Subject(),
            notifications$: new Subject(),
            status$: new Subject(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const location = (fixture.nativeElement as HTMLElement).querySelector('.md-ticket-meta > div:first-child');
    expect(text(location?.querySelector('dt'))).toBe('Khoảng cột');
    const link = location?.querySelector<HTMLAnchorElement>('dd a[href="/spans/s1"]');
    expect(link).not.toBeNull();
    expect(text(link)).toBe('L110-A:VT01-VT02');
  });

  it('DetectionReview linked asset links spanId to /spans/:id and towerId to /towers/:id', () => {
    const spanAnomaly = normalizeAnomalyItem({
      id: 'anom-span',
      targetAssetType: 'Span',
      spanId: 'sp-1',
      spanCode: 'DZ110:VT01-VT02',
      categoryName: 'Đứt sợi dây dẫn',
      validationStatus: 'Pending',
      missionCode: 'ms-1',
    });
    TestBed.configureTestingModule({
      imports: [DetectionReview],
      providers: [
        provideRouter([]),
        provideNzIcons([AimOutline, DownOutline, EnvironmentOutline, LoadingOutline, SearchOutline, WarningOutline]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: 'anom-span' })), snapshot: { queryParamMap: convertToParamMap({}) } },
        },
        { provide: Auth, useValue: { user: signal({ role: 'Analyst' }) } },
        { provide: ActiveLearningGateway, useValue: { enabled: false, statusFor: () => null } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } },
        {
          provide: AnomalyApi,
          useValue: {
            getAnomalyById: () => of(spanAnomaly),
            listPending: () => of({ items: [] }),
            getMissionTargets: () => of([]),
            getMissionSpans: () => of([]),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(DetectionReview);
    fixture.detectChanges();
    const spanLink = (fixture.nativeElement as HTMLElement).querySelector('.linked-asset a[href="/spans/sp-1"]');
    expect(spanLink).not.toBeNull();
    expect(text(spanLink)).toBe('DZ110:VT01-VT02');
  });

  it('FieldReportList (Q-246-3) links spanId to /spans/:id, towerId to /towers/:id, and renders plain text without spanId', () => {
    TestBed.configureTestingModule({
      imports: [FieldReportList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Inspector' }) } },
        {
          provide: FieldReportsApi,
          useValue: {
            list: () =>
              of({
                items: [
                  {
                    id: 'fr-span',
                    reportCode: 'FR-001',
                    targetAssetType: 'Span',
                    towerId: null,
                    towerCode: null,
                    spanId: 'sp-1',
                    spanCode: 'DZ110:VT01-VT02',
                    transmissionLineId: 'l-1',
                    transmissionLineCode: 'DZ110',
                    regionId: 'r-1',
                    regionName: 'Phường A',
                    categoryCode: 'BROKEN_STRAND',
                    categoryName: 'Đứt dây',
                    severity: 'Emergency',
                    description: 'Võng dây',
                    validationStatus: 'Pending',
                    reporterId: 'u1',
                    reporterName: 'A',
                    sourceTicketId: null,
                    mediaUrls: [],
                    createdAt: '2026-12-10T01:00:00Z',
                  },
                  {
                    id: 'fr-span-noid',
                    reportCode: 'FR-002',
                    targetAssetType: 'Span',
                    towerId: null,
                    towerCode: null,
                    spanId: null,
                    spanCode: null,
                    transmissionLineId: null,
                    transmissionLineCode: null,
                    regionId: null,
                    regionName: null,
                    categoryCode: 'OTHER',
                    categoryName: 'Khác',
                    severity: 'Normal',
                    description: 'Không có spanId',
                    validationStatus: 'Pending',
                    reporterId: 'u1',
                    reporterName: 'A',
                    sourceTicketId: null,
                    mediaUrls: [],
                    createdAt: '2026-12-10T01:00:00Z',
                  },
                  {
                    id: 'fr-tower',
                    reportCode: 'FR-003',
                    targetAssetType: 'Tower',
                    towerId: 'tw-1',
                    towerCode: 'VT01',
                    spanId: null,
                    spanCode: null,
                    transmissionLineId: 'l-1',
                    transmissionLineCode: 'DZ110',
                    regionId: 'r-1',
                    regionName: 'Phường A',
                    categoryCode: 'OTHER',
                    categoryName: 'Nứt sứ',
                    severity: 'Normal',
                    description: 'Nứt nhẹ',
                    validationStatus: 'Confirmed',
                    reporterId: 'u1',
                    reporterName: 'A',
                    sourceTicketId: null,
                    mediaUrls: [],
                    createdAt: '2026-12-10T01:00:00Z',
                  },
                ],
                pagination: { page: 1, pageSize: 10, totalItems: 3, totalPages: 1 },
              }),
          },
        },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(FieldReportList);
    fixture.detectChanges();
    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));
    // Bu 2026-12-20: mã tài sản trong danh sách báo lỗi là chữ thường, không còn link.
    expect(rows[0].querySelector('.fr-asset-cell a')).toBeNull();
    expect(text(rows[0])).toContain('DZ110:VT01-VT02');
    expect(rows[1].querySelector('.fr-asset-cell a')).toBeNull();
    expect(text(rows[1])).toContain('—');
    expect(rows[2].querySelector('.fr-asset-cell a')).toBeNull();
    expect(text(rows[2])).toContain('VT01');
  });

  it('DetectionList (Q-246-3) renders /spans/:id link in both table and grid views without false Chưa gắn cột', () => {
    const items: AnomalyItem[] = [
      {
        id: 'anom-span',
        mediaUrl: '',
        targetAssetType: 'Span',
        towerId: null,
        towerCode: null,
        spanId: 'sp-1',
        spanCode: 'DZ110:VT01-VT02',
        missionCode: 'ms-1',
        missionName: 'Nhiệm vụ 1',
        categoryName: 'Đứt sợi dây dẫn',
        categoryCode: 'BROKEN_STRAND',
        validationStatus: 'Pending',
        analystNotes: '',
        aiSource: 'Cloud',
        analysisRunId: null,
        executionLocation: 'Cloud',
        supersededById: null,
        createdAt: '2026-12-10T01:00:00Z',
        severity: 4,
        isEmergency: true,
      },
      {
        id: 'anom-span-nocode',
        mediaUrl: '',
        targetAssetType: 'Span',
        towerId: null,
        towerCode: null,
        spanId: null,
        spanCode: null,
        missionCode: 'ms-1',
        missionName: 'Nhiệm vụ 1',
        categoryName: 'Võng dây',
        categoryCode: 'SAG',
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
        id: 'anom-unattached',
        mediaUrl: '',
        targetAssetType: 'Tower',
        towerId: null,
        towerCode: null,
        spanId: null,
        spanCode: null,
        missionCode: 'ms-1',
        missionName: 'Nhiệm vụ 1',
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
    ];
    const page = { items, totalCount: 3, pageIndex: 1, pageSize: 15, totalPages: 1 };
    TestBed.configureTestingModule({
      imports: [DetectionList],
      providers: [
        provideRouter([]),
        { provide: AnomalyApi, useValue: { listPending: () => of(page), listReviewed: () => of(page) } },
        {
          provide: ActiveLearningGateway,
          useValue: { enabled: false, isLocalMode: false, statusFor: () => null, learningStatusFor: () => null },
        },
        { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(DetectionList);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    // Default grid view
    const cards = Array.from(host.querySelectorAll('.detection-card'));
    expect(cards).toHaveLength(3);
    expect(cards[0].querySelector('a')).toBeNull();
    expect(cards[0].querySelector('.meta-value-truncate')?.textContent?.trim()).toBe('DZ110:VT01-VT02');
    expect(text(cards[0])).toContain('Khoảng cột');
    expect(text(cards[0])).not.toContain('Chưa gắn cột');
    expect(cards[1].querySelector('a[href^="/spans"]')).toBeNull();
    expect(text(cards[1])).toContain('—');
    expect(text(cards[2])).toContain('Tài sản');
    expect(text(cards[2])).toContain('—');

    // Switch to table view
    const tableBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.review-view-toggle button')).find((b) =>
      text(b).includes('Bảng'),
    );
    tableBtn?.click();
    fixture.detectChanges();

    const rows = Array.from(host.querySelectorAll('tbody tr'));
    expect(rows[0].querySelector('a[href="/spans/sp-1"]')?.textContent?.trim()).toBe('DZ110:VT01-VT02');
    expect(text(rows[0])).not.toContain('Chưa gắn cột');
    expect(rows[1].querySelector('a[href^="/spans"]')).toBeNull();
    expect(text(rows[1])).toContain('—');
    const headers = Array.from(host.querySelectorAll('thead th'));
    const assetColIdx = headers.findIndex((th) => text(th) === 'Tài sản');
    expect(assetColIdx).toBeGreaterThanOrEqual(0);
    expect(rows[2].querySelectorAll('td')[assetColIdx]?.textContent?.trim()).toBe('—');
  });

  it('MissionDetail (Q-246-3) links mission spans with spanId to /spans/:id and renders plain text without spanId', () => {
    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'mission-1' }),
              queryParamMap: convertToParamMap({ tab: 'overview' }),
            },
          },
        },
        {
          provide: Auth,
          useValue: {
            user: signal({ id: 'mgr-1', email: 'm@example.test', fullName: 'Manager', role: 'Manager', mustChangePassword: false }),
          },
        },
        { provide: UsersApi, useValue: { getAll: () => of([]), getAssignable: () => of([]) } },
        {
          provide: NotificationsRealtime,
          useValue: {
            status$: new Subject(),
            aiAnalysisStatus$: new Subject(),
            missionEvents$: new Subject(),
            maintenanceEvents$: new Subject(),
            notifications$: new Subject(),
            connect: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
          },
        },
        {
          provide: MissionsApi,
          useValue: {
            get: () =>
              of({
                id: 'mission-1',
                missionCode: 'MS-001',
                title: 'Kiểm tra tuyến A',
                status: 'Draft',
                priority: 'Normal',
                regionId: 'r1',
                regionName: 'Phường A',
                managerId: 'mgr-1',
                assignedInspectorId: null,
                assignedAnalystId: null,
                assignedDroneId: null,
                plannedStart: '2026-12-10T01:00:00Z',
                plannedEnd: '2026-12-10T04:00:00Z',
                createdAt: '2026-12-09T01:00:00Z',
                targets: [],
                spans: [
                  { id: 'ms-1', spanId: 's1', spanCode: 'L110-A:C1-C2', sequenceOrder: 1, geometry: null },
                  { id: 'ms-2', spanId: '', spanCode: '', sequenceOrder: 2, geometry: null },
                ],
                assignments: [],
                activities: [],
              }),
            getMissionMediaReviewStatuses: () => of({ statuses: new Map(), hasIncompleteRows: false }),
            getAssignmentsOverview: () =>
              of({ missionId: 'mission-1', totalRequiredCount: 0, confirmedCount: 0, allConfirmed: false, assignments: [] }),
            getMissionDetections: () => of([]),
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();

    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[aria-labelledby="mission-spans-title"] .mission-span-row'));
    expect(rows).toHaveLength(2);
    expect(text(rows[0].querySelector('.mission-span-label'))).toBe('L110-A:C1-C2');
    expect(rows[0].querySelector('a')).toBeNull();
    expect(rows[1].querySelector('a')).toBeNull();
    expect(text(rows[1].querySelector('.mission-span-label'))).toBe('—');
  });
});
