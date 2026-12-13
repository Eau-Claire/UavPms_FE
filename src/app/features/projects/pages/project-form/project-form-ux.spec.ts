import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectDetail } from '../../../../models/projects.models';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectScopeApi, ProjectScopeSnapshot } from '../../data-access/project-scope-api';
import { PROJECT_SCOPE_MAP_FACTORY, ProjectForm } from './project-form';

const mockEnableGestures = vi.fn();
const mockMapListeners = new Map<string, ((event?: unknown) => void)[]>();

function createFakeMap(): MapLibreMap {
  return {
    cooperativeGestures: { enable: mockEnableGestures },
    on: vi.fn((event: string, handler: (event?: unknown) => void) => {
      const list = mockMapListeners.get(event) ?? [];
      list.push(handler);
      mockMapListeners.set(event, list);
    }),
    getSource: vi.fn(() => undefined),
    addSource: vi.fn(),
    getLayer: vi.fn(() => undefined),
    addLayer: vi.fn(),
    setStyle: vi.fn(),
    resize: vi.fn(),
    fitBounds: vi.fn(),
    setCenter: vi.fn(),
    setZoom: vi.fn(),
    remove: vi.fn(),
  } as unknown as MapLibreMap;
}

const REGIONS: readonly RegionLookup[] = [
  { id: 'r1', name: 'Phường Tăng Nhơn Phú', code: 'HCM-TNP', type: 'Ward' },
];

const LINES: readonly TransmissionLineSummary[] = [
  {
    id: 'l1',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-171',
    name: 'Đường dây 171',
    voltageKv: 110,
    description: null,
    isActive: true,
    towerCount: 2,
    activeSpanCount: 1,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'l2',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-172',
    name: 'Đường dây 172',
    voltageKv: 110,
    description: null,
    isActive: true,
    towerCount: 1,
    activeSpanCount: 0,
    createdAt: null,
    updatedAt: null,
  },
];

const EMPTY_SCOPE: ProjectScopeSnapshot = { towers: [], spans: [] };

function makeProjectDetail(status: 'Draft' | 'Active'): InspectionProjectDetail {
  return {
    project: {
      id: 'p1',
      projectCode: 'DKT-2026-01',
      name: 'Đợt kiểm tra Khu CNC',
      description: 'Kiểm tra định kỳ Q4',
      regionId: 'r1',
      regionName: 'Phường Tăng Nhơn Phú',
      managerId: 'u1',
      managerName: 'An Nguyen',
      status,
      startDate: '2026-12-10T00:00:00Z',
      endDate: '2026-12-20T16:59:59Z',
      earlyCloseReason: null,
      closedAt: null,
      towerCount: 1,
      completedMissionCount: 0,
      eligibleMissionCount: 0,
      draftMissionCount: 0,
      cancelledMissionCount: 0,
      missionProgressPercent: null,
      canComplete: true,
      requiresScopeReductionReason: false,
      activeMissionCount: 0,
      createdAt: null,
      updatedAt: null,
    },
    towers: [
      {
        towerId: 't1',
        towerCode: 'T1',
        transmissionLineId: 'l1',
        transmissionLineCode: 'LN-HCM-TDUC-171',
        sequenceOrder: 1,
        towerType: 'Cột thép',
      },
    ],
    missions: [],
  };
}

describe('ProjectForm UX Pilot (FE-REQ-215-ux-pilot-projects)', () => {
  let fixture: ComponentFixture<ProjectForm>;
  let projectsApi: Record<'get' | 'create' | 'update' | 'updateTowers', ReturnType<typeof vi.fn>>;

  async function setup(projectId?: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [ProjectForm],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: projectsApi },
        { provide: ProjectScopeApi, useValue: { getRegionScope: () => of(EMPTY_SCOPE) } },
        { provide: RegionsApi, useValue: { getAll: () => of(REGIONS) } },
        { provide: LinesApi, useValue: { listAll: () => of(LINES) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: PROJECT_SCOPE_MAP_FACTORY, useValue: () => createFakeMap() },
      ],
    });
    fixture = TestBed.createComponent(ProjectForm);
    if (projectId) fixture.componentRef.setInput('id', projectId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    mockEnableGestures.mockClear();
    mockMapListeners.clear();
    projectsApi = {
      get: vi.fn().mockReturnValue(of(makeProjectDetail('Active'))),
      create: vi.fn(),
      update: vi.fn(),
      updateTowers: vi.fn(),
    };
  });

  it('FR-005 (Q3): enables cooperativeGestures on local map and shows Vietnamese hint when wheel scroll is prevented', async () => {
    const root = await setup();
    expect(mockEnableGestures).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.map-gesture-hint')).toBeNull();

    const listeners = mockMapListeners.get('cooperativegestureprevented') ?? [];
    expect(listeners.length).toBeGreaterThan(0);
    listeners[0]({ gestureType: 'wheel_zoom' });
    fixture.detectChanges();

    const hint = root.querySelector('.map-gesture-hint');
    expect(hint).not.toBeNull();
    expect(hint?.textContent).toContain('Giữ Ctrl + cuộn chuột');
  });

  it('FR-007 (V2-01): renders 1-line Active banner without lock/closed badges on locked fields or persisted lines', async () => {
    const root = await setup('p1');
    const banner = root.querySelector('.active-edit-banner');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('Ngày kết thúc dự kiến');
    expect(banner?.textContent).toContain('Đường dây');

    expect(root.querySelectorAll('.field-lock-badge')).toHaveLength(0);
    expect(root.querySelectorAll('.line-locked-badge')).toHaveLength(0);
  });

  it('FR-007: hides Active banner and Đã chốt badges when editing Draft project', async () => {
    projectsApi.get.mockReturnValue(of(makeProjectDetail('Draft')));
    const root = await setup('p1');
    expect(root.querySelector('.active-edit-banner')).toBeNull();
    expect(root.querySelector('.line-locked-badge')).toBeNull();
  });

  it('FR-008: keeps Hủy bỏ on the left and orders Lưu bản nháp before the primary Tạo đợt kiểm tra', async () => {
    const root = await setup();
    const footer = root.querySelector('.card-footer-actions')!;
    const children = [...footer.children];
    expect(children).toHaveLength(2);
    expect(children[0].classList.contains('app-btn-secondary')).toBe(true);
    expect(children[0].textContent?.trim()).toBe('Hủy bỏ');
    const draftActions = [...children[1].querySelectorAll('button')];
    expect(draftActions).toHaveLength(2);
    expect(draftActions[0].classList.contains('app-btn-secondary')).toBe(true);
    expect(draftActions[0].textContent?.trim()).toBe('Lưu bản nháp');
    expect(draftActions[1].classList.contains('app-btn-primary')).toBe(true);
    expect(draftActions[1].textContent?.trim()).toBe('Tạo đợt kiểm tra');
  });
});
