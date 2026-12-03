import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { DroneManagement } from './drone-management';
import { DroneManagementApi } from '../../data-access/drone-management-api';
import { UavRecord } from '../../../../models/drone-management.models';
import { Auth } from '../../../../core/auth/auth';

interface DroneManagementApiMock {
  getDrones: ReturnType<typeof vi.fn>;
  getRegions: ReturnType<typeof vi.fn>;
  createDrone: ReturnType<typeof vi.fn>;
  pairFlightController: ReturnType<typeof vi.fn>;
  submitUavInspection: ReturnType<typeof vi.fn>;
}

interface DroneManagementHarness {
  drones(): readonly UavRecord[];
  stats(): { total: number; available: number; maintenance: number; healthy: number; critical: number };
  search: { set(value: string): void };
  statusFilter: { set(value: string): void };
  healthFilter: { set(value: string): void };
  filteredDrones(): readonly UavRecord[];
  openCreate(): void;
}

describe('DroneManagement Component', () => {
  let component: DroneManagement;
  let harness: DroneManagementHarness;
  let fixture: ComponentFixture<DroneManagement>;
  let apiMock: DroneManagementApiMock;
  const authUser = signal<{ id: string; role: string; roles?: readonly string[] } | null>({ id: 'u1', role: 'Manager' });

  const mockDrones: UavRecord[] = [
    {
      id: 'd-001',
      code: 'UAV-001',
      name: 'Surveyor Hexa',
      model: 'M350 RTK',
      category: 'Hexacopter',
      serialNumber: 'SN-001',
      assignedRegionId: 'reg-cpc',
      assignedRegionName: 'EVN CPC',
      operationalStatus: 'Available',
      technicalHealth: 'Healthy',
      flightEnduranceMinutes: 45,
      operationalRangeKm: 20,
      cameraPayloadInfo: 'Zenmuse H20T',
      batteryLevel: 98,
      activeFlightController: {
        id: 'fc-1',
        droneId: 'd-001',
        flightControllerUid: 'BF-F405-A1B2C3D4',
        boardIdentifier: 'SPEEDYBEEF405V3',
        firmwareName: 'Betaflight',
        firmwareVersion: '4.5.1',
        pairedAt: new Date().toISOString(),
        isActive: true,
      },
      lastTechnicalInspection: { id: 'i-ready', status: 'Passed', health: 'Healthy', validUntil: '2099-01-01T00:00:00Z', metricCount: 8 },
      createdAt: new Date().toISOString(),
    },
    {
      id: 'd-002',
      code: 'UAV-002',
      name: 'Line Inspector',
      model: 'M300 RTK',
      category: 'Quadcopter',
      serialNumber: 'SN-002',
      operationalStatus: 'Maintenance',
      technicalHealth: 'Critical',
      flightEnduranceMinutes: 30,
      operationalRangeKm: 12,
      cameraPayloadInfo: 'H20 Optical',
      batteryLevel: 25,
      lastTechnicalInspection: { id: 'i-failed', status: 'Failed', health: 'Critical', metricCount: 8 },
      createdAt: new Date().toISOString(),
    },
  ];

  beforeEach(async () => {
    apiMock = {
      getDrones: vi.fn().mockReturnValue(of(mockDrones)),
      getRegions: vi.fn().mockReturnValue(of([
        { id: 'reg-cpc', name: 'EVN CPC' },
        { id: 'reg-spc', name: 'EVN SPC' },
      ])),
      createDrone: vi.fn().mockReturnValue(of(mockDrones[0])),
      pairFlightController: vi.fn(),
      submitUavInspection: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [DroneManagement],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DroneManagementApi, useValue: apiMock },
        { provide: Auth, useValue: { user: authUser } },
      ],
    }).compileComponents();

    authUser.set({ id: 'u1', role: 'Manager' });
    fixture = TestBed.createComponent(DroneManagement);
    component = fixture.componentInstance;
    harness = component as unknown as DroneManagementHarness;
    fixture.detectChanges();
  });

  it('should create and load drones list', () => {
    expect(component).toBeTruthy();
    expect(apiMock.getDrones).toHaveBeenCalled();
    expect(harness.drones().length).toBe(2);
    const table = (fixture.nativeElement as HTMLElement).querySelector('table');
    expect(table?.textContent).toContain('Đạt chuẩn');
    expect(table?.textContent).toContain('Cần bảo trì');
    expect(table?.textContent).not.toContain('Đạt chuẩn / Sẵn sàng');
  });

  it('should compute KPI statistics properly', () => {
    const stats = harness.stats();
    expect(stats.total).toBe(2);
    expect(stats.available).toBe(1);
    expect(stats.maintenance).toBe(1);
    expect(stats.healthy).toBe(1);
    expect(stats.critical).toBe(1);
  });

  /** Điền các field bắt buộc của form tạo UAV (form mở ra là trống). */
  const fillRequiredCreateFields = (root: HTMLElement): void => {
    const values: Record<string, string> = {
      'drone-code': 'UAV-TEST-01',
      'drone-name': 'UAV kiểm thử',
      'drone-model': 'Model kiểm thử',
      'drone-endurance': '30',
      'drone-range': '10',
    };
    for (const [id, value] of Object.entries(values)) {
      const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  };

  it('opens the create form empty without sample data', () => {
    harness.openCreate();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const dialogText = root.querySelector('.modal-dialog')?.textContent ?? '';
    expect(dialogText).not.toContain('Zenmuse H20T');
    for (const id of ['drone-code', 'drone-name', 'drone-model', 'drone-endurance', 'drone-range']) {
      expect(root.querySelector<HTMLInputElement>(`#${id}`)?.value).toBe('');
    }
    expect(root.querySelector<HTMLInputElement>('#drone-model')?.value).not.toBe('Matrice 350 RTK');
  });

  it('creates an unchecked UAV without a manual health field or a BIST request', () => {
    for (const role of ['Manager', 'Technician', 'SystemAdmin']) {
      apiMock.createDrone.mockClear();
      authUser.set({ id: 'u-create', role });
      harness.openCreate();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      fillRequiredCreateFields(root);
      expect(root.querySelector('.modal-dialog [formControlName="technicalHealth"]')).toBeNull();
      const toggle = root.querySelector<HTMLInputElement>('.create-inspection-toggle input');
      expect(toggle?.checked ?? null).toBe(role === 'Manager' ? null : false);
      root.querySelector<HTMLButtonElement>('.modal-dialog button[type="submit"]')!.click();
      fixture.detectChanges();
      expect(apiMock.createDrone).toHaveBeenCalledOnce();
      expect(apiMock.createDrone.mock.calls[0][0]).not.toHaveProperty('technicalHealth');
      expect(apiMock.pairFlightController).not.toHaveBeenCalled();
      expect(apiMock.submitUavInspection).not.toHaveBeenCalled();
    }
  });

  it('creates, pairs and submits in order and retries a failed BIST without duplicating the UAV', () => {
    authUser.set({ id: 'u-create', role: 'Technician' });
    apiMock.createDrone.mockReturnValue(of({ ...mockDrones[0], id: 'new-uav', activeFlightController: null }));
    const paired = new Subject<UavRecord['activeFlightController']>();
    apiMock.pairFlightController.mockReturnValue(paired);
    apiMock.submitUavInspection
      .mockReturnValueOnce(throwError(() => new Error('inspection failed')))
      .mockReturnValueOnce(of({ id: 'new-inspection', status: 'Incomplete', health: 'Critical', metricCount: 1 }));

    harness.openCreate();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    fillRequiredCreateFields(root);
    root.querySelector<HTMLInputElement>('.create-inspection-toggle input')!.click();
    fixture.detectChanges();
    for (const [id, value] of [['create-fc-uid', 'SYN-FC-NEW'], ['create-batteryPercent', '85']]) {
      const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    const submit = root.querySelector<HTMLButtonElement>('.modal-dialog button[type="submit"]')!;
    submit.click();
    expect(apiMock.createDrone).toHaveBeenCalledOnce();
    expect(apiMock.pairFlightController).toHaveBeenCalledWith('new-uav', expect.objectContaining({ flightControllerUid: 'SYN-FC-NEW' }));
    expect(apiMock.submitUavInspection).not.toHaveBeenCalled();
    paired.next({ id: 'fc-2', droneId: 'new-uav', flightControllerUid: 'SYN-FC-NEW', pairedAt: '', isActive: true });
    paired.complete();
    fixture.detectChanges();
    expect(root.querySelector('.modal-dialog [role="alert"]')?.textContent).toContain('Không thể lưu biên bản');
    expect(root.querySelector<HTMLInputElement>('#create-batteryPercent')?.value).toBe('85');

    submit.click();
    fixture.detectChanges();
    expect(apiMock.createDrone).toHaveBeenCalledOnce();
    expect(apiMock.pairFlightController).toHaveBeenCalledOnce();
    expect(apiMock.submitUavInspection).toHaveBeenCalledTimes(2);
    expect(root.querySelector('.modal-dialog')).toBeNull();
  });

  it('should filter drones by search keyword', () => {
    harness.search.set('UAV-001');
    expect(harness.filteredDrones().length).toBe(1);
    expect(harness.filteredDrones()[0].code).toBe('UAV-001');
  });

  it('should filter drones by operational status', () => {
    harness.statusFilter.set('Maintenance');
    expect(harness.filteredDrones().length).toBe(1);
    expect(harness.filteredDrones()[0].code).toBe('UAV-002');
  });

  const buttonTitles = (): string[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).map((b) => b.getAttribute('title') ?? b.textContent?.trim() ?? '');

  it('routes detail actions directly and keeps only the create modal on the list page', () => {
    const titles = buttonTitles();
    expect(titles.some((t) => t.includes('Thêm UAV mới'))).toBe(true);
    expect(titles).not.toContain('Xóa UAV');
    expect(titles).not.toContain('Chỉnh sửa thông số UAV');
    expect(titles).not.toContain('Kiểm định kỹ thuật an toàn (Checklist)');

    const detailLink = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a[aria-label="Chi tiết UAV-001"]',
    );
    expect(detailLink?.getAttribute('href')).toBe('/drones/d-001');
  });

  it('lets technicians create a UAV without rendering duplicate edit, delete, FC or inspection actions', () => {
    authUser.set({ id: 'u2', role: 'Technician' });
    fixture.detectChanges();
    const titles = buttonTitles();
    expect(titles.some((title) => title.includes('Thêm UAV mới'))).toBe(true);
    expect(titles).not.toContain('Chỉnh sửa thông số UAV');
    expect(titles).not.toContain('Kiểm định kỹ thuật an toàn (Checklist)');
    expect(titles).not.toContain('Xóa UAV');
  });

  it('uses API Region options in the create modal for a multi-role Technician', () => {
    authUser.set({ id: 'u4', role: 'Inspector', roles: ['Inspector', 'Technician'] });
    harness.openCreate();
    fixture.detectChanges();

    const regionSelect = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#drone-region');
    expect(regionSelect).not.toBeNull();
    expect(regionSelect?.tagName).toBe('SELECT');
    expect(Array.from(regionSelect?.options ?? []).map((option) => option.textContent?.trim())).toEqual([
      'Chưa phân vùng',
      'EVN CPC',
      'EVN SPC',
    ]);
    expect((fixture.nativeElement as HTMLElement).querySelector('input#drone-region')).toBeNull();

    fillRequiredCreateFields(fixture.nativeElement as HTMLElement);
    regionSelect!.value = 'reg-spc';
    regionSelect!.dispatchEvent(new Event('change'));
    regionSelect!.closest('form')?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();

    expect(apiMock.createDrone).toHaveBeenCalledWith(
      expect.objectContaining({ assignedRegionId: 'reg-spc' }),
    );
  });

  it('keeps inspectors and analysts read-only', () => {
    for (const role of ['Inspector', 'Analyst']) {
      authUser.set({ id: 'u3', role });
      fixture.detectChanges();
      const titles = buttonTitles();
      expect(titles).not.toContain('Chỉnh sửa thông số UAV');
      expect(titles).not.toContain('Xóa UAV');
      expect(titles.some((t) => t.includes('Thêm UAV mới'))).toBe(false);
      expect((fixture.nativeElement as HTMLElement).querySelector('a[aria-label^="Chi tiết"]')).not.toBeNull();
    }
  });

  it('should filter drones by technical health', () => {
    harness.healthFilter.set('Critical');
    expect(harness.filteredDrones().length).toBe(1);
    expect(harness.filteredDrones()[0].technicalHealth).toBe('Critical');
  });

  it('loads with includeInactive and filters active vs inactive drones cleanly', () => {
    expect(apiMock.getDrones).toHaveBeenCalledWith({ includeInactive: true });
    apiMock.getDrones.mockReturnValueOnce(of([
      ...mockDrones,
      { ...mockDrones[1], id: 'd-003', code: 'UAV-INACTIVE', isActive: false },
    ]));
    (component as unknown as { loadDrones(): void }).loadDrones();
    fixture.detectChanges();

    const activeSelect = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
      'select[aria-label="Lọc theo trạng thái hoạt động UAV"]',
    )!;
    activeSelect.value = 'inactive';
    activeSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(harness.filteredDrones().map((d) => d.code)).toEqual(['UAV-INACTIVE']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ngừng hoạt động');
  });
});
