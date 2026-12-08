import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import type { FeatureCollection, Point } from 'geojson';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import type { RegionLookup } from '../../../../models/assets.models';
import type {
  GisDataSnapshot,
  GisTabTicketItem,
  GisTowerTabHistory,
} from '../../data-access/gis-api';
import { GisApi } from '../../data-access/gis-api';
import { GisMonitoring } from './gis-monitoring';

interface Wave1AHarness {
  onMapFeatureClick(kind: 'ward' | 'line' | 'span' | 'tower', id: string): void;
  selectedTarget(): { kind: string; id: string } | null;
  regionNodeFeatures(): FeatureCollection<Point>;
  wardOptions(): readonly { id: string; name: string }[];
  wardFilter(): string;
  fitToCoordinates(coordinates: readonly (readonly [number, number])[]): void;
  flyToCoordinate(coordinate: readonly [number, number], zoom: number): void;
  closePanel(): void;
}

const REGIONS: RegionLookup[] = [
  { id: 'c1', name: 'TP. Hồ Chí Minh', code: 'HCM', type: 'City', parentId: null, isActive: true },
  { id: 'w1', name: 'Phường Bến Nghé', code: 'HCM-Q1-BN', type: 'Ward', parentId: 'c1', isActive: true },
  { id: 'cm1', name: 'Xã Long Hòa', code: 'HCM-CG-LH', type: 'Commune', parentId: 'c1', isActive: true },
  { id: 'w-off', name: 'Phường Cũ', code: 'HCM-OLD', type: 'Ward', parentId: 'c1', isActive: false },
];

function snapshot(): GisDataSnapshot {
  return {
    towers: [
      {
        id: 't1',
        towerCode: 'VT01',
        regionId: 'w1',
        transmissionLineId: 'l1',
        sequenceOrder: 1,
        towerType: 'Cột thép đơn thân',
        latitude: 10.78123,
        longitude: 106.70051,
      },
      {
        id: 't2',
        towerCode: 'VT02',
        regionId: 'cm1',
        transmissionLineId: 'l1',
        sequenceOrder: 2,
        towerType: 'Cột bê tông',
        latitude: 10.785,
        longitude: 106.705,
      },
      {
        id: 't3',
        towerCode: 'VT03',
        regionId: 'w-off',
        transmissionLineId: 'l2',
        sequenceOrder: 1,
        latitude: 10.79,
        longitude: 106.71,
      },
    ],
    lines: [
      { id: 'l1', regionId: 'w1', lineCode: 'DZ-110-HCM-182', name: 'Đường dây 182', voltageKv: 110 },
      { id: 'l2', regionId: 'w-off', lineCode: 'DZ-220-HCM-099', name: 'Đường dây 099', voltageKv: 220 },
    ],
    spans: [
      {
        id: 's1',
        transmissionLineId: 'l1',
        fromTowerId: 't1',
        toTowerId: 't2',
        spanCode: 'DZ-110-HCM-182:VT01-VT02',
        sequenceOrder: 1,
        lengthMeters: 320,
        openAnomalyCount: 1,
        maxSeverity: 4.5,
        coordinates: [
          [106.70051, 10.78123],
          [106.705, 10.785],
        ],
      },
    ],
    anomalies: [
      {
        id: 'a1',
        anomalyId: 'a1',
        towerId: 't1',
        towerCode: 'VT01',
        category: 'Nứt sứ',
        severity: 4.5,
        latitude: 10.78123,
        longitude: 106.70051,
        status: 'Confirmed',
        detectedAt: '2026-12-01T00:00:00Z',
        targetAssetType: 'Tower',
        transmissionLineId: 'l1',
      },
      {
        id: 'a2',
        anomalyId: 'a2',
        spanId: 's1',
        spanCode: 'DZ-110-HCM-182:VT01-VT02',
        towerCode: '',
        category: 'Võng dây',
        severity: 4.5,
        latitude: 10.783,
        longitude: 106.702,
        status: 'Pending',
        detectedAt: '2026-12-02T00:00:00Z',
        targetAssetType: 'Span',
        transmissionLineId: 'l1',
      },
    ],
    alerts: [],
  };
}

describe('GisMonitoring FE-REQ-210-ux-ui-wave-1a', () => {
  let fixture: ComponentFixture<GisMonitoring>;
  let api: {
    spatialQuery: ReturnType<typeof vi.fn>;
    getAllGisData: ReturnType<typeof vi.fn>;
    getRegions: ReturnType<typeof vi.fn>;
    getDefectCategories: ReturnType<typeof vi.fn>;
    getWardDroneCount: ReturnType<typeof vi.fn>;
    getTowerHistory: ReturnType<typeof vi.fn>;
    getMaintenanceTickets: ReturnType<typeof vi.fn>;
  };

  function setup(options: {
    role?: string;
    regions?: RegionLookup[];
    data?: GisDataSnapshot;
    droneCountError?: unknown;
    history?: GisTowerTabHistory;
    tickets?: readonly GisTabTicketItem[];
  } = {}) {
    api = {
      spatialQuery: vi.fn().mockReturnValue(of([])),
      getAllGisData: vi.fn().mockReturnValue(of(options.data ?? snapshot())),
      getRegions: vi.fn().mockReturnValue(of(options.regions ?? REGIONS)),
      getDefectCategories: vi.fn().mockReturnValue(of([{ categoryName: 'Nứt sứ', isEmergencyClass: true }])),
      getWardDroneCount: vi
        .fn()
        .mockReturnValue(options.droneCountError ? throwError(() => options.droneCountError) : of(4)),
      getTowerHistory: vi.fn().mockReturnValue(
        of(
          options.history ?? {
            anomalies: [
              {
                id: 'a1',
                categoryName: 'Nứt sứ',
                status: 'Confirmed',
                isEmergency: true,
                detectedAt: '2026-12-01T10:00:00Z',
              },
            ],
            tickets: [
              {
                id: 'tk1',
                ticketCode: 'TKT-001',
                anomalyId: 'a1',
                towerId: 't1',
                status: 'InProgress',
                priority: 'Emergency',
                description: 'Thay bát sứ cột VT01',
                createdAt: '2026-12-02T00:00:00Z',
                dueDate: '2026-12-05T00:00:00Z',
              },
            ],
          },
        ),
      ),
      getMaintenanceTickets: vi.fn().mockReturnValue(
        of(
          options.tickets ?? [
            {
              id: 'tk2',
              ticketCode: 'TKT-002',
              anomalyId: 'a2',
              spanId: 's1',
              status: 'Open',
              priority: 'Emergency',
              description: 'Xử lý võng dây',
              createdAt: '2026-12-03T00:00:00Z',
            },
            {
              id: 'tk-other',
              ticketCode: 'TKT-999',
              anomalyId: 'a-other',
              towerId: 't3',
              status: 'Open',
              priority: 'Low',
              description: 'Phiếu ngoài tuyến l1',
              createdAt: '2026-12-03T00:00:00Z',
            },
          ],
        ),
      ),
    };

    TestBed.configureTestingModule({
      imports: [GisMonitoring],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: {}, queryParamMap: convertToParamMap({}), params: {} },
            queryParamMap: of(convertToParamMap({})),
            queryParams: of({}),
          },
        },
        { provide: GisApi, useValue: api },
        { provide: ToastService, useValue: { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() } },
        {
          provide: Auth,
          useValue: { user: signal({ id: 'u1', email: 'mgr@evn.vn', role: options.role ?? 'Manager' }) },
        },
      ],
    });

    fixture = TestBed.createComponent(GisMonitoring);
    const component = fixture.componentInstance as unknown as Wave1AHarness;
    const fit = vi.spyOn(component, 'fitToCoordinates');
    const fly = vi.spyOn(component, 'flyToCoordinate');
    fixture.detectChanges();
    return {
      component,
      root: fixture.nativeElement as HTMLElement,
      fit,
      fly,
    };
  }

  const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  beforeEach(() => localStorage.clear());

  it('FR-001: markers and ward dropdown render real names for Commune and inactive regions (no —)', () => {
    const { component, root } = setup();
    const labels = component.regionNodeFeatures().features.map((f) => f.properties?.['label']);
    expect(labels).toHaveLength(3);
    expect(labels).not.toContain('—');

    const optionTexts = Array.from(root.querySelectorAll<HTMLOptionElement>('#gis-filter-ward option')).map(
      (opt) => text(opt),
    );
    expect(optionTexts).toEqual(['Tất cả', 'Phường Bến Nghé', 'Phường Cũ', 'Xã Long Hòa']);
  });

  it('FR-001: ward dropdown never renders duplicate — rows when multiple regionIds are missing from lookup', () => {
    const base = snapshot();
    const { root } = setup({
      regions: [{ id: 'w1', name: 'Phường Bến Nghé', type: 'Ward' }],
      data: {
        ...base,
        towers: [
          ...base.towers,
          { id: 'tx1', towerCode: 'VT10', regionId: 'missing-1', latitude: 10.75, longitude: 106.7 },
          { id: 'tx2', towerCode: 'VT11', regionId: 'missing-2', latitude: 10.76, longitude: 106.7 },
        ],
        lines: [
          ...base.lines,
          { id: 'lx1', regionId: 'missing-3', lineCode: 'DZ-999', name: 'Đường dây thiếu vùng' },
        ],
      },
    });
    const optionTexts = Array.from(root.querySelectorAll<HTMLOptionElement>('#gis-filter-ward option')).map(
      (opt) => text(opt),
    );
    expect(optionTexts.filter((item) => item === '—')).toHaveLength(0);
    expect(optionTexts).toEqual(['Tất cả', 'Phường Bến Nghé']);
  });

  it('FR-004: GIS search placeholder specifies searchable fields without ellipsis', () => {
    const { root } = setup();
    const input = root.querySelector<HTMLInputElement>('#gis-search')!;
    expect(input.getAttribute('placeholder')).toBe('Tìm theo mã, tên đường dây, mã cột hoặc phường');
  });

  it('FR-005: Right Panel is closed initially and floating popover never renders; tower click opens Tab 1 details', () => {
    const { component, root } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(root.querySelector('app-gis-detail-panel')).toBeNull();
    expect(root.querySelector('.gis-popover')).toBeNull();

    component.onMapFeatureClick('tower', 't1');
    fixture.detectChanges();

    expect(root.querySelector('.gis-popover')).toBeNull();
    const panel = root.querySelector('app-gis-detail-panel')!;
    expect(panel).not.toBeNull();

    const body = text(panel);
    expect(body).toContain('VT01');
    expect(body).toContain('DZ-110-HCM-182');
    expect(body).toContain('P. Bến Nghé');
    expect(body).toContain('10.78123, 106.70051');
    expect(body).toContain('Cột thép đơn thân');

    const btn = Array.from(panel.querySelectorAll('button')).find((b) => text(b) === 'Chi tiết cột')!;
    expect(btn).toBeDefined();
    btn.click();
    expect(navigate).toHaveBeenCalledWith(['/towers', 't1']);
  });

  it('FR-005: line, span, and ward selections render Tab 1 info, UAV count, and RBAC detail buttons', () => {
    const { component, root } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.onMapFeatureClick('line', 'l1');
    fixture.detectChanges();
    let panel = root.querySelector('app-gis-detail-panel')!;
    expect(text(panel)).toContain('DZ-110-HCM-182');
    expect(text(panel)).toContain('Đường dây 182');
    expect(text(panel)).toContain('110 kV');
    expect(text(panel)).toContain('320 m');
    const lineBtn = Array.from(panel.querySelectorAll('button')).find((b) => text(b) === 'Chi tiết đường dây')!;
    lineBtn.click();
    expect(navigate).toHaveBeenCalledWith(['/lines', 'l1'], {});

    component.onMapFeatureClick('span', 's1');
    fixture.detectChanges();
    panel = root.querySelector('app-gis-detail-panel')!;
    expect(text(panel)).toContain('VT01–VT02');
    expect(text(panel)).toContain('320 m');

    component.onMapFeatureClick('ward', 'w1');
    fixture.detectChanges();
    panel = root.querySelector('app-gis-detail-panel')!;
    expect(api.getWardDroneCount).toHaveBeenCalledWith('w1');
    expect(text(panel)).toContain('Phường Bến Nghé');
    expect(text(panel)).toContain('4');
    const wardBtn = Array.from(panel.querySelectorAll('button')).find((b) => text(b) === 'Chi tiết khu vực')!;
    wardBtn.click();
    expect(navigate).toHaveBeenCalledWith(['/towers'], { queryParams: { regionId: 'w1' } });
  });

  it('FR-005: ward UAV API 500 error surfaces explicit error instead of 0', () => {
    const { component, root } = setup({ droneCountError: { status: 500 } });
    component.onMapFeatureClick('ward', 'w1');
    fixture.detectChanges();
    const panel = root.querySelector('app-gis-detail-panel')!;
    expect(text(panel)).toContain('Không tải được số UAV');
  });

  it('FR-006: Tab 2 lazy-loads only on click and clears stale data when switching A -> B', () => {
    const { component, root } = setup();

    component.onMapFeatureClick('tower', 't1');
    fixture.detectChanges();
    expect(api.getTowerHistory).not.toHaveBeenCalled();
    expect(api.getMaintenanceTickets).not.toHaveBeenCalled();

    const tabs = () => Array.from(root.querySelectorAll<HTMLButtonElement>('app-gis-detail-panel [role="tab"]'));
    expect(tabs().map((t) => text(t))).toEqual(['Thông tin', 'Khiếm khuyết & Bảo trì']);

    const pendingA = new Subject<GisTowerTabHistory>();
    const pendingB = new Subject<GisTowerTabHistory>();
    api.getTowerHistory.mockReturnValueOnce(pendingA).mockReturnValueOnce(pendingB);

    tabs()[1].click();
    fixture.detectChanges();
    expect(api.getTowerHistory).toHaveBeenCalledWith('t1');

    // Switch A -> B before A completes, then emit late response for A -> must be ignored!
    component.onMapFeatureClick('tower', 't3');
    fixture.detectChanges();
    expect(api.getTowerHistory).toHaveBeenCalledWith('t3');

    pendingA.next({
      anomalies: [{ id: 'stale-a', categoryName: 'Lỗi cũ của A', status: 'Pending', isEmergency: false }],
      tickets: [
        {
          id: 'tk-stale',
          ticketCode: 'TKT-STALE-A',
          anomalyId: 'stale-a',
          status: 'Open',
          priority: 'High',
          description: 'Phiếu cũ của A',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
    });
    fixture.detectChanges();
    expect(text(root.querySelector('app-gis-detail-panel'))).not.toContain('TKT-STALE-A');
    expect(text(root.querySelector('app-gis-detail-panel'))).not.toContain('Lỗi cũ của A');

    pendingB.next({
      anomalies: [{ id: 'b1', categoryName: 'Rỉ sét của B', status: 'Pending', isEmergency: false }],
      tickets: [
        {
          id: 'tk-b',
          ticketCode: 'TKT-FOR-B',
          anomalyId: 'b1',
          status: 'Open',
          priority: 'High',
          description: 'Phiếu của B',
          createdAt: '2026-12-04T00:00:00Z',
        },
      ],
    });
    fixture.detectChanges();

    const panelText = text(root.querySelector('app-gis-detail-panel'));
    expect(panelText).toContain('Rỉ sét của B');
    expect(panelText).toContain('TKT-FOR-B');
  });

  it('FR-006: Tab 2 on Line filters tickets to line scope and surfaces 500 errors without swallowing', () => {
    const { component, root } = setup();
    component.onMapFeatureClick('line', 'l1');
    fixture.detectChanges();
    const tab2 = root.querySelectorAll<HTMLButtonElement>('app-gis-detail-panel [role="tab"]')[1];
    tab2.click();
    fixture.detectChanges();

    const panelText = text(root.querySelector('app-gis-detail-panel'));
    expect(api.getMaintenanceTickets).toHaveBeenCalledTimes(1);
    expect(panelText).toContain('TKT-002');
    expect(panelText).not.toContain('TKT-999');

    api.getTowerHistory.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    component.onMapFeatureClick('tower', 't1');
    fixture.detectChanges();
    expect(text(root.querySelector('app-gis-detail-panel'))).toContain('Không tải được');
  });

  it('FR-005 (review vòng 2): Header tối giản Quay lại/Đóng .app-btn-secondary, nút chính .app-btn-primary và lùi cấp cha / toàn bộ khu vực', () => {
    const { component, root, fit } = setup();
    component.onMapFeatureClick('ward', 'w1');
    fixture.detectChanges();

    let panel = root.querySelector('app-gis-detail-panel')!;
    expect(panel.querySelector('.gis-detail-title')).toBeNull();
    expect(component.wardFilter()).toBe('w1');

    let headButtons = Array.from(panel.querySelectorAll<HTMLButtonElement>('.gis-detail-head button'));
    expect(headButtons).toHaveLength(2);
    expect(text(headButtons[0])).toBe('Quay lại');
    expect(headButtons[0].disabled).toBe(false);
    expect(headButtons[0].classList.contains('app-btn-secondary')).toBe(true);
    expect(text(headButtons[1])).toBe('Đóng');
    expect(headButtons[1].classList.contains('app-btn-secondary')).toBe(true);
    expect(headButtons[1].querySelector('[nz-icon]')).toBeNull();

    // Bấm Quay lại ở cấp Khu vực (không có stack trước) -> quay ra xem toàn bộ các khu vực.
    fit.mockClear();
    headButtons[0].click();
    fixture.detectChanges();
    expect(component.wardFilter()).toBe('');
    expect(component.selectedTarget()).toBeNull();
    expect(fit).toHaveBeenCalledTimes(1);

    // Mở trực tiếp Cột t1 (stack rỗng) -> Quay lại lùi: Cột t1 -> Đường dây l1 -> Khu vực w1 -> Toàn bộ.
    component.onMapFeatureClick('tower', 't1');
    fixture.detectChanges();
    panel = root.querySelector('app-gis-detail-panel')!;
    const primaryButtons = panel.querySelectorAll<HTMLButtonElement>('button.app-btn-primary');
    expect(primaryButtons).toHaveLength(1);
    expect(text(primaryButtons[0])).toBe('Chi tiết cột');
    expect(panel.querySelector('button[nz-button]')).toBeNull();

    headButtons = Array.from(panel.querySelectorAll<HTMLButtonElement>('.gis-detail-head button'));
    expect(headButtons[0].disabled).toBe(false);
    headButtons[0].click();
    fixture.detectChanges();
    expect(component.selectedTarget()).toEqual({ kind: 'line', id: 'l1' });

    root.querySelector<HTMLButtonElement>('app-gis-detail-panel .gis-detail-head button')!.click();
    fixture.detectChanges();
    expect(component.selectedTarget()).toEqual({ kind: 'ward', id: 'w1' });

    root.querySelector<HTMLButtonElement>('app-gis-detail-panel .gis-detail-head button')!.click();
    fixture.detectChanges();
    expect(component.wardFilter()).toBe('');
    expect(component.selectedTarget()).toBeNull();
  });

  it('FR-005 (review vòng 2): Collapsible dropdown Khu vực/Đường dây & liên kết Khoảng cột zoom bản đồ và đẩy stack Quay lại', () => {
    const { component, root, fit, fly } = setup();
    const byText = (selector: string, label: string) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).find((btn) =>
        text(btn).includes(label),
      );

    component.onMapFeatureClick('ward', 'w1');
    fixture.detectChanges();
    fit.mockClear();
    fly.mockClear();

    const wardLinesTrigger = byText('app-gis-detail-panel .gis-nav-trigger', 'Đường dây (1)')!;
    expect(wardLinesTrigger).toBeDefined();
    expect(byText('app-gis-detail-panel .gis-nav-trigger', 'Vị trí cột (1)')).toBeDefined();
    expect(wardLinesTrigger.getAttribute('aria-expanded')).toBe('false');

    wardLinesTrigger.click();
    fixture.detectChanges();
    expect(wardLinesTrigger.getAttribute('aria-expanded')).toBe('true');

    const lineNavBtn = byText('app-gis-detail-panel .gis-nav-item', 'DZ-110-HCM-182')!;
    lineNavBtn.click();
    fixture.detectChanges();

    expect(component.selectedTarget()).toEqual({ kind: 'line', id: 'l1' });
    expect(fit).toHaveBeenCalledTimes(1);

    const backBtn = byText('app-gis-detail-panel .gis-detail-head button', 'Quay lại')!;
    expect(backBtn.disabled).toBe(false);

    const lineTowersTrigger = byText('app-gis-detail-panel .gis-nav-trigger', 'Vị trí cột (2)')!;
    expect(byText('app-gis-detail-panel .gis-nav-trigger', 'Khoảng cột (1)')).toBeDefined();
    lineTowersTrigger.click();
    fixture.detectChanges();

    const orderedTowers = Array.from(
      root.querySelectorAll<HTMLButtonElement>('#gis-nav-line-towers .gis-nav-item'),
    ).map((btn) => text(btn));
    expect(orderedTowers[0]).toContain('VT01');
    expect(orderedTowers[1]).toContain('VT02');

    byText('#gis-nav-line-towers .gis-nav-item', 'VT02')!.click();
    fixture.detectChanges();
    expect(component.selectedTarget()).toEqual({ kind: 'tower', id: 't2' });
    expect(fly).toHaveBeenCalledWith([106.705, 10.785], expect.any(Number));

    backBtn.click();
    fixture.detectChanges();
    expect(component.selectedTarget()).toEqual({ kind: 'line', id: 'l1' });

    byText('app-gis-detail-panel .gis-detail-head button', 'Quay lại')!.click();
    fixture.detectChanges();
    expect(component.selectedTarget()).toEqual({ kind: 'ward', id: 'w1' });

    byText('app-gis-detail-panel .gis-detail-head button', 'Quay lại')!.click();
    fixture.detectChanges();
    expect(component.selectedTarget()).toBeNull();
    expect(component.wardFilter()).toBe('');

    component.onMapFeatureClick('span', 's1');
    fixture.detectChanges();
    fly.mockClear();
    byText('app-gis-detail-panel .gis-inline-nav-btn', 'VT01')!.click();
    fixture.detectChanges();
    expect(component.selectedTarget()).toEqual({ kind: 'tower', id: 't1' });
    expect(fly).toHaveBeenCalledWith([106.70051, 10.78123], expect.any(Number));
  });

  it('FR-006 (review vòng 2): Tab 2 hiện thẳng danh sách clickable mở trang chi tiết theo RBAC', () => {
    const { component, root } = setup({ role: 'Manager' });
    component.onMapFeatureClick('tower', 't1');
    fixture.detectChanges();

    const tab2 = root.querySelectorAll<HTMLButtonElement>('app-gis-detail-panel [role="tab"]')[1];
    tab2.click();
    fixture.detectChanges();

    const panel = root.querySelector('app-gis-detail-panel')!;
    expect(panel.querySelectorAll('.gis-nav-trigger')).toHaveLength(0);
    expect(panel.querySelector('a.gis-detail-item[href="/ai-review/a1"]')).not.toBeNull();
    expect(panel.querySelector('a.gis-detail-item[href="/maintenance/tk1"]')).not.toBeNull();

    TestBed.resetTestingModule();
    const guest = setup({ role: 'Guest' });
    guest.component.onMapFeatureClick('tower', 't1');
    fixture.detectChanges();
    guest.root.querySelectorAll<HTMLButtonElement>('app-gis-detail-panel [role="tab"]')[1].click();
    fixture.detectChanges();

    const guestPanel = guest.root.querySelector('app-gis-detail-panel')!;
    expect(guestPanel.querySelector('a.gis-detail-item')).toBeNull();
    expect(text(guestPanel)).toContain('Nứt sứ');
    expect(text(guestPanel)).toContain('TKT-001');
  });
});
