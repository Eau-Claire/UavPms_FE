import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Auth } from '../../../../core/auth/auth';
import { RegionDetail } from './region-detail';

const endsWith = (resource: string) => (request: { url: string }) => request.url.endsWith('/' + resource);

function setup(role: string) {
  TestBed.configureTestingModule({
    imports: [RegionDetail],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { user: () => ({ role, roles: [role] }) } },
    ],
  });
  const fixture = TestBed.createComponent(RegionDetail);
  fixture.componentRef.setInput('id', 'reg-1');
  fixture.detectChanges();
  return {
    fixture,
    root: fixture.nativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RegionDetail horizontal tabs', () => {
  it('renders tabbed tables with list columns, search, 20-row pagination, and .app-btn-action Chi tiết links for Manager', () => {
    const { http, fixture, root } = setup('Manager');
    http.expectOne(endsWith('regions/reg-1')).flush({
      data: { id: 'reg-1', code: 'HCM-BT', name: 'Phường Bình Thạnh', type: 'Ward', isActive: true, description: 'Mô tả vùng' },
    });
    http.expectOne(endsWith('lines')).flush({
      data: {
        items: [
          {
            id: 'l1',
            regionId: 'reg-1',
            regionName: 'Phường Bình Thạnh',
            lineCode: 'LN-BT-01',
            name: 'Đường dây 110kV Bình Thạnh',
            voltageKv: 110,
            towerCount: 12,
            activeSpanCount: 11,
            isActive: true,
          },
        ],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      },
    });
    http.expectOne(endsWith('towers')).flush({
      data: {
        items: Array.from({ length: 22 }, (_, idx) => ({
          id: `t-${idx + 1}`,
          regionId: 'reg-1',
          towerCode: `BT-T-${idx + 1}`,
          transmissionLineId: 'l1',
          transmissionLineCode: 'LN-BT-01',
          sequenceOrder: idx + 1,
          towerType: 'Cột thép đơn thân',
          address: 'Bình Thạnh',
          latitude: null,
          longitude: null,
          isActive: true,
        })),
        pagination: { page: 1, pageSize: 100, totalItems: 22, totalPages: 1 },
      },
    });
    http.expectOne(endsWith('drones')).flush({
      data: [
        {
          id: 'd1',
          code: 'UAV-BT-01',
          name: 'Matrice 350',
          model: 'DJI M350',
          serialNumber: 'SN-350',
          operationalStatus: 'Available',
          technicalHealth: 'Healthy',
          isActive: true,
        },
      ],
    });
    http.expectOne(endsWith('projects')).flush({
      data: {
        items: [
          {
            id: 'p1',
            projectCode: 'DKT-2026-BT',
            name: 'Kiểm tra định kỳ Bình Thạnh',
            regionId: 'reg-1',
            status: 'Draft',
            startDate: '2026-12-01T00:00:00Z',
            endDate: '2026-12-30T00:00:00Z',
            towerCount: 12,
            completedMissionCount: 3,
            eligibleMissionCount: 6,
            missionProgressPercent: 50,
          },
        ],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      },
    });
    fixture.detectChanges();

    const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.map((t) => t.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Đường dây (1)',
      'Vị trí cột (22)',
      'Thiết bị UAV (1)',
      'Đợt kiểm tra (1)',
    ]);

    // Tab 1: Đường dây
    expect(root.querySelector('#region-panel-lines')?.textContent).toContain('LN-BT-01');
    const lineDetailLink = root.querySelector<HTMLAnchorElement>('#region-panel-lines a.app-btn-action');
    expect(lineDetailLink?.textContent?.trim()).toBe('Chi tiết');
    expect(lineDetailLink?.getAttribute('href')).toBe('/lines/l1');

    // Tab 2: Vị trí cột — default 20 rows per page + search filter
    root.querySelector<HTMLButtonElement>('#region-tab-towers')?.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('#region-panel-towers tbody tr').length).toBe(20);
    const searchInput = root.querySelector<HTMLInputElement>('#region-asset-search')!;
    searchInput.value = 'BT-T-12';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('#region-panel-towers tbody tr').length).toBe(1);
    expect(root.querySelector('#region-panel-towers a.app-btn-action')?.getAttribute('href')).toBe('/towers/t-12');

    // Tab 3: Thiết bị UAV
    root.querySelector<HTMLButtonElement>('#region-tab-drones')?.click();
    fixture.detectChanges();
    expect(root.querySelector('#region-panel-drones')?.textContent).toContain('UAV-BT-01');
    expect(root.querySelector('#region-panel-drones')?.textContent).toContain('SN-350');
    expect(root.querySelector('#region-panel-drones a.app-btn-action')?.getAttribute('href')).toBe('/drones/d1');

    // Tab 4: Đợt kiểm tra
    root.querySelector<HTMLButtonElement>('#region-tab-projects')?.click();
    fixture.detectChanges();
    expect(root.querySelector('#region-panel-projects')?.textContent).toContain('DKT-2026-BT');
    expect(root.querySelector('#region-panel-projects a.app-btn-action')?.getAttribute('href')).toBe('/projects/p1/edit');
  });

  it('hides Chi tiết link on Đường dây tab and omits Đợt kiểm tra tab for Inspector', () => {
    const { http, fixture, root } = setup('Inspector');
    http.expectOne(endsWith('regions/reg-1')).flush({
      data: { id: 'reg-1', code: 'HCM-BT', name: 'Phường Bình Thạnh', type: 'Ward', isActive: true },
    });
    http.expectOne(endsWith('lines')).flush({
      data: {
        items: [{ id: 'l1', regionId: 'reg-1', regionName: 'Phường Bình Thạnh', lineCode: 'LN-BT-01', name: 'Tuyến 1', voltageKv: 110, isActive: true }],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      },
    });
    http.expectOne(endsWith('towers')).flush({ data: { items: [] } });
    http.expectOne(endsWith('drones')).flush({ data: [] });
    http.expectNone(endsWith('projects'));
    fixture.detectChanges();

    expect(root.querySelector('#region-tab-projects')).toBeNull();
    expect(root.querySelector('#region-panel-lines a.app-btn-action')).toBeNull();
  });
});
