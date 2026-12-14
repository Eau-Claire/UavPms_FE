import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { AnomalyApi, normalizeAnomalyItem } from '../../../analyst-review/data-access/anomaly-api';
import { DroneManagementApi } from '../../../drones/data-access/drone-management-api';
import { MaintenanceApi, normalizeTicket } from '../../../maintenance/data-access/maintenance-api';
import { MissionsApi, normalizeMission } from '../../../missions/data-access/missions-api';
import { AnalystHome } from '../../components/analyst-home/analyst-home';
import { InspectorHome } from '../../components/inspector-home/inspector-home';
import { TechnicianHome } from '../../components/technician-home/technician-home';
import { AnalystMediaApi } from '../../data-access/analyst-media-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { OperationsDashboardApi } from '../../data-access/operations-dashboard-api';

const inspectorId = 'u-insp-244';
const analystId = 'u-ana-244';
const techId = 'u-tech-244';

describe('FE-REQ-244 — 5-role dashboard alignment with authoritative backend fields', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('FR-001 (InspectorHome): maps technicalHealth Unknown to Chưa kiểm định and skips missions without droneId cleanly', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-13T03:00:00Z'));
    const team = [{ id: 'a1', userId: inspectorId, assignmentRole: 'Inspector', status: 'Active', responseStatus: 'Accepted' }];
    const withUav = normalizeMission({
      id: 'm-uav',
      missionCode: 'MS-UAV',
      status: 'InProgress',
      plannedStart: '2026-12-13T02:00:00Z',
      plannedEnd: '2026-12-13T05:00:00Z',
      droneId: 'd-unknown',
      team,
    });
    const noUav = normalizeMission({
      id: 'm-no-uav',
      missionCode: 'MS-NO-UAV',
      status: 'InProgress',
      plannedStart: '2026-12-13T02:30:00Z',
      plannedEnd: '2026-12-13T06:00:00Z',
      droneId: null,
      team,
    });

    TestBed.configureTestingModule({
      imports: [InspectorHome],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: FIELD_MISSIONS_API, useValue: { my: () => of([withUav, noUav]) } },
        {
          provide: MissionsApi,
          useValue: {
            get: (id: string) => of(id === 'm-uav' ? withUav : noUav),
            getMissionMediaReviewStatuses: () => of({ files: [], statuses: new Map(), hasIncompleteRows: false, totalCount: 0 }),
          },
        },
        {
          provide: DroneManagementApi,
          useValue: {
            getDrone: (id: string) => of({ id, code: 'UAV-UNK', operationalStatus: 'Available', technicalHealth: 'Unknown' }),
          },
        },
        { provide: Auth, useValue: { user: signal({ id: inspectorId, role: 'Inspector', fullName: 'Phi công' }) } },
      ],
    });

    const fixture = TestBed.createComponent(InspectorHome);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('[data-unified-kpi="uav-ready"]')?.textContent).toContain('0');
    expect(page.querySelector('[data-unified-kpi="uav-ready"]')?.textContent).toContain('Trong 1 UAV chính được giao');
    expect(page.querySelector('[data-chart-marker="primary-uav"]')?.textContent).toContain('Chưa kiểm định');
    expect(page.querySelector('[data-chart-marker="primary-uav"]')?.textContent).not.toContain('—');
  });

  it('FR-001 (InspectorHome): shows 0/0 UAV when no operational missions have droneId assigned yet', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-13T03:00:00Z'));
    const team = [{ id: 'a1', userId: inspectorId, assignmentRole: 'Inspector', status: 'Active', responseStatus: 'Accepted' }];
    const noUav = normalizeMission({
      id: 'm-none',
      missionCode: 'MS-NONE',
      status: 'InProgress',
      plannedStart: '2026-12-13T02:00:00Z',
      plannedEnd: '2026-12-13T05:00:00Z',
      droneId: null,
      team,
    });

    TestBed.configureTestingModule({
      imports: [InspectorHome],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: FIELD_MISSIONS_API, useValue: { my: () => of([noUav]) } },
        {
          provide: MissionsApi,
          useValue: {
            get: () => of(noUav),
            getMissionMediaReviewStatuses: () => of({ files: [], statuses: new Map(), hasIncompleteRows: false, totalCount: 0 }),
          },
        },
        { provide: DroneManagementApi, useValue: { getDrone: vi.fn() } },
        { provide: Auth, useValue: { user: signal({ id: inspectorId, role: 'Inspector', fullName: 'Phi công' }) } },
      ],
    });

    const fixture = TestBed.createComponent(InspectorHome);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('[data-unified-kpi="uav-ready"]')?.textContent).toContain('0');
    expect(page.querySelector('[data-unified-kpi="uav-ready"]')?.textContent).toContain('Trong 0 UAV chính được giao');
  });

  it('FR-002 (AnalystHome): includes Completed mission pending media and omits zero-count Không xác định bar', async () => {
    const completedMission = normalizeMission({
      id: 'm-done',
      missionCode: 'MS-DONE',
      status: 'Completed',
      team: [{ id: 'a1', userId: analystId, assignmentRole: 'Analyst', status: 'Active', responseStatus: 'Accepted' }],
    });
    const defect = normalizeAnomalyItem({
      id: 'anom-1',
      validationStatus: 'Pending',
      isEmergency: false,
      createdAt: '2026-12-13T01:00:00Z',
      categoryCode: 'WIRE',
      categoryName: 'Đứt dây',
    });

    TestBed.configureTestingModule({
      imports: [AnalystHome],
      providers: [
        provideRouter([]),
        {
          provide: AnomalyApi,
          useValue: {
            listPending: () => of({ items: [defect], pageIndex: 1, pageSize: 100, totalPages: 1, totalCount: 1 }),
            listReviewed: () => of({ items: [], pageIndex: 1, pageSize: 100, totalPages: 0, totalCount: 0 }),
          },
        },
        {
          provide: AnalystMediaApi,
          useValue: {
            list: (missionId: string) =>
              of(
                missionId === 'm-done'
                  ? [{ id: 'med-1', mediaType: 'Image', reviewStatus: 'pending', time: '2026-12-13T02:00:00Z' }]
                  : [],
              ),
          },
        },
        { provide: OperationsDashboardApi, useValue: { all: () => of([]) } },
        { provide: FIELD_MISSIONS_API, useValue: { my: () => of([completedMission]) } },
        { provide: Auth, useValue: { user: signal({ id: analystId, fullName: 'Phân tích', role: 'Analyst' }) } },
      ],
    });

    const fixture = TestBed.createComponent(AnalystHome);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('[data-unified-kpi="pending-materials"]')?.textContent).toContain('1');
    const severityText = page.querySelector('[data-unified-chart="pending-severity"]')?.textContent ?? '';
    expect(severityText).not.toContain('Không xác định');

    const materialsTab = page.querySelector<HTMLButtonElement>('[data-dashboard-view="materials"]');
    materialsTab?.click();
    fixture.detectChanges();
    expect(page.querySelector('[role="tabpanel"]')?.textContent).toContain('MS-DONE');
  });

  it('FR-003 (TechnicianHome): falls back from tower.towerCode to span.spanCode before showing dash', async () => {
    const rawSpanTicket = normalizeTicket({
      id: 'tk-span',
      ticketCode: 'PBT-SPAN-1',
      anomalyId: 'a1',
      managerId: 'mgr',
      technicianId: techId,
      status: 'Assigned',
      priority: 'Emergency',
      description: 'Xử lý dây dẫn',
      dueDate: '2099-12-14T00:00:00Z',
      createdAt: '2026-12-13T00:00:00Z',
      tower: null,
      span: { id: 's1', spanCode: 'LN-171:T01-T02' },
    });
    const rows: readonly MaintenanceTicket[] = [rawSpanTicket];

    TestBed.configureTestingModule({
      imports: [TechnicianHome],
      providers: [
        provideRouter([]),
        { provide: MaintenanceApi, useValue: { mine: () => of(rows) } },
        { provide: DroneManagementApi, useValue: { getDrones: () => of([]) } },
        { provide: FIELD_MISSIONS_API, useValue: { my: () => of([]) } },
        { provide: Auth, useValue: { user: signal({ id: techId, fullName: 'Kỹ thuật', role: 'Technician' }) } },
      ],
    });

    const fixture = TestBed.createComponent(TechnicianHome);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('[role="tabpanel"]')?.textContent).toContain('LN-171:T01-T02');
  });

  it('FR-004 + HC-01: keeps uav-ready as dash with retry when GET /drones/{id} fails 500 without swallowing to 0', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-13T03:00:00Z'));
    const team = [{ id: 'a1', userId: inspectorId, assignmentRole: 'Inspector', status: 'Active', responseStatus: 'Accepted' }];
    const withUav = normalizeMission({
      id: 'm-err',
      missionCode: 'MS-ERR',
      status: 'InProgress',
      plannedStart: '2026-12-13T02:00:00Z',
      plannedEnd: '2026-12-13T05:00:00Z',
      droneId: 'd-fail',
      team,
    });

    TestBed.configureTestingModule({
      imports: [InspectorHome],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: FIELD_MISSIONS_API, useValue: { my: () => of([withUav]) } },
        {
          provide: MissionsApi,
          useValue: {
            get: () => of(withUav),
            getMissionMediaReviewStatuses: () => of({ files: [], statuses: new Map(), hasIncompleteRows: false, totalCount: 0 }),
          },
        },
        {
          provide: DroneManagementApi,
          useValue: {
            getDrone: () => throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Server Error' })),
          },
        },
        { provide: Auth, useValue: { user: signal({ id: inspectorId, role: 'Inspector', fullName: 'Phi công' }) } },
      ],
    });

    const fixture = TestBed.createComponent(InspectorHome);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('[data-unified-kpi="uav-ready"]')?.textContent).toContain('—');
    expect(page.querySelector('[role="alert"] button')?.textContent).toContain('Thử lại');
  });
});
