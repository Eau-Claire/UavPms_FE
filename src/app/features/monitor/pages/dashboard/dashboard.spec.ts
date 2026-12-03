import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { AnomalyApi } from '../../../analyst-review/data-access/anomaly-api';
import { DroneManagementApi } from '../../../drones/data-access/drone-management-api';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { PreMissionApi } from '../../../pre-mission/data-access/pre-mission-api';
import { MonitorApi } from '../../data-access/monitor-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { MonitorStore } from '../../data-access/monitor-store';
import { Dashboard } from './dashboard';

interface SetupOverrides {
  assessments?: Observable<unknown>;
  drones?: Observable<unknown>;
  maintenance?: Observable<unknown>;
  pendingAnomalies?: Observable<unknown>;
}

async function setup(role: string, overrides: SetupOverrides = {}) {
  const store = {
    startDashboardPolling: vi.fn(),
    loadDashboard: vi.fn(),
    loading: signal(false),
    dashboard: signal({
      summary: {
        inProgressMissions: 1,
        pendingMissions: 2,
        completedMissions: 4,
        totalDefects: 6,
        criticalDefects: 1,
      },
      missionStatus: [],
      defectStatistics: [],
      recentDefects: null,
      alerts: [],
    }),
    error: signal<string | null>(null),
    summary: signal({
      inProgressMissions: 1,
      pendingMissions: 2,
      completedMissions: 4,
      totalDefects: 6,
      criticalDefects: 1,
    }),
    missionStatus: signal([]),
    defectStatistics: signal([]),
    recentDefects: signal(null),
  };
  TestBed.configureTestingModule({
    imports: [Dashboard],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { user: signal({ id: 'u1', email: 'u@evn.vn', fullName: 'Người dùng', role, mustChangePassword: false }) } },
      { provide: MonitorApi, useValue: { getAlerts: () => of([]), getRecentDefects: () => of({ items: [], page: 1, pageSize: 5, totalCount: 0, totalPages: 1 }) } },
      { provide: FIELD_MISSIONS_API, useValue: { my: () => of([]) } },
      {
        provide: AnomalyApi,
        useValue: {
          listPending: () =>
            overrides.pendingAnomalies ?? of({ items: [], totalCount: 0, pageIndex: 1, pageSize: 5, totalPages: 1 }),
          pendingCount: signal(0),
        },
      },
      {
        provide: MaintenanceApi,
        useValue: {
          mine: () => of([]),
          list: () => overrides.maintenance ?? of({ items: [], totalCount: 0, pageIndex: 0, pageSize: 50 }),
        },
      },
      {
        provide: PreMissionApi,
        useValue: {
          list: () => overrides.assessments ?? of({ items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 }),
        },
      },
      { provide: DroneManagementApi, useValue: { getDrones: () => overrides.drones ?? of([]) } },
    ],
  });
  TestBed.overrideComponent(Dashboard, { set: { providers: [{ provide: MonitorStore, useValue: store }] } });
  await TestBed.compileComponents();
  const fixture = TestBed.createComponent(Dashboard);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, store, toast: TestBed.inject(ToastService) };
}

describe('Dashboard role routing', () => {
  it('keeps the system dashboard without auto-refresh text for managers', async () => {
    const { el, store } = await setup('Manager');
    expect(store.startDashboardPolling).toHaveBeenCalledTimes(1);
    expect(el.querySelector('h1')?.textContent).toContain('Tổng quan vận hành');
    expect(el.textContent).not.toContain('tự làm mới');
    expect(el.querySelector('.dashboard-ops-page')).not.toBeNull();
    expect(el.querySelector('app-inspector-home')).toBeNull();
  });

  it('updates other KPIs independently and surfaces an error toast when one KPI API returns 403', async () => {
    const { el, toast } = await setup('Manager', {
      assessments: of({
        items: [{ status: 'Ready' }, { status: 'NotReady' }],
        totalCount: 2,
        page: 1,
        pageSize: 50,
        totalPages: 1,
      }),
      drones: of([{ operationalStatus: 'Available' }, { operationalStatus: 'Maintenance' }, { operationalStatus: 'Available' }]),
      maintenance: of({
        items: [{ status: 'Open' }, { status: 'Closed' }],
        totalCount: 2,
        pageIndex: 0,
        pageSize: 50,
      }),
      pendingAnomalies: throwError(() => ({ status: 403, error: { message: 'Forbidden' } })),
    });

    const cards = Array.from(el.querySelectorAll('.dash-kpi-card'));
    const textOf = (label: string) => cards.find((c) => c.textContent?.includes(label))?.textContent ?? '';
    expect(textOf('Tiền bay sẵn sàng')).toContain('1');
    expect(textOf('Tổng hồ sơ: 2')).toBeTruthy();
    expect(textOf('Đội bay UAV sẵn sàng')).toContain('2');
    expect(textOf('Phiếu bảo trì đang mở')).toContain('1');
    expect(textOf('Khuyết tật chờ thẩm định')).toContain('—');
    expect(toast.toasts().some((t) => t.type === 'error')).toBe(true);
  });

  it.each([
    ['Inspector', 'app-inspector-home'],
    ['Pilot', 'app-inspector-home'],
    ['Analyst', 'app-analyst-home'],
    ['Technician', 'app-technician-home'],
    ['MaintenanceTechnician', 'app-technician-home'],
  ])('shows the personal home for %s without polling system-wide stats', async (role, selector) => {
    const { el, store } = await setup(role);
    expect(el.querySelector(selector)).not.toBeNull();
    expect(store.startDashboardPolling).not.toHaveBeenCalled();
    expect(el.textContent).not.toContain('Tổng quan hệ thống');
  });
});
