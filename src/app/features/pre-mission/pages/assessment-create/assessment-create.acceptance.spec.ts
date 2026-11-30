import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../../../core/toast/toast.service';
import { AssessmentTowerOption, PreMissionAssessment, SelectablePreMissionDrone } from '../../../../models/pre-mission.models';
import { MissionTargetSelection } from '../../../missions/data-access/mission-target-selection';
import { PreMissionApi } from '../../data-access/pre-mission-api';
import { AssessmentCreate } from './assessment-create';

function makeTower(overrides: Partial<AssessmentTowerOption> = {}): AssessmentTowerOption {
  return {
    id: 'syn-t1',
    regionId: 'r1',
    towerCode: 'SYN-01',
    latitude: 10.5,
    longitude: 106.5,
    poleType: 'Cột thép',
    ...overrides,
  };
}

function makeDrones(): readonly SelectablePreMissionDrone[] {
  return [
    {
      id: 'drone-ready-1',
      regionId: 'r1',
      code: 'SYN-UAV-READY',
      name: 'Drone Sẵn sàng',
      model: 'SYN-M350',
      readiness: 'Ready',
      operationalStatus: 'Available',
      technicalHealth: 'Healthy',
    },
    {
      id: 'drone-maint-2',
      regionId: 'r1',
      code: 'SYN-UAV-MAINT',
      name: 'Drone Bảo trì',
      model: 'SYN-M300',
      readiness: 'MaintenanceRequired',
      operationalStatus: 'Maintenance',
      technicalHealth: 'Critical',
    },
    {
      id: 'drone-other-region',
      regionId: 'r2',
      code: 'SYN-UAV-OTHER',
      name: 'Drone khác vùng',
      model: 'SYN-M350',
      readiness: 'Ready',
      operationalStatus: 'Available',
      technicalHealth: 'Healthy',
    },
  ];
}

function setupCreate(createResult?: ReturnType<typeof of> | ReturnType<typeof throwError>, edit?: Partial<PreMissionAssessment>) {
  const api = {
    getRegions: vi.fn(() => of([{ id: 'r1', name: 'Khu vực thử nghiệm' }])),
    getRegionTowers: vi.fn(() => of([makeTower()])),
    getRegionDrones: vi.fn(() => of(makeDrones())),
    get: vi.fn(() => of(edit)),
    reEvaluate: vi.fn(() => of(edit)),
    create: vi.fn(() => createResult ?? of({ id: 'pma-created' })),
  };

  TestBed.configureTestingModule({
    imports: [AssessmentCreate],
    providers: [
      provideRouter([]),
      { provide: PreMissionApi, useValue: api },
      { provide: MissionTargetSelection, useValue: { selected: signal([]), clear: vi.fn() } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(edit ? { editId: edit.id } : {}) } } },
    ],
  });

  const router = TestBed.inject(Router);
  vi.spyOn(router, 'navigate').mockResolvedValue(true);

  const fixture = TestBed.createComponent(AssessmentCreate);
  fixture.detectChanges();
  return { fixture, api };
}

describe('AssessmentCreate Acceptance (FE-REQ-101)', () => {
  it('shows the same validation error again after its toast closes', () => {
    const { fixture } = setupCreate();
    const toast = TestBed.inject(ToastService);
    fixture.componentInstance['submit']();
    fixture.detectChanges();
    const first = toast.toasts()[0];
    expect(first?.type).toBe('error');

    toast.dismiss(first.id);
    fixture.componentInstance['submit']();
    fixture.detectChanges();
    expect(toast.toasts()).toHaveLength(1);
    expect(toast.toasts()[0].message).toBe(first.message);
  });

  it('prefills the saved scope and sends only supported updates to re-evaluate', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const { fixture, api } = setupCreate(undefined, {
      id, regionId: 'r1', status: 'Ready', assessmentCode: 'PMA-01',
      plannedStart: '2099-11-28T01:00:00Z', plannedEnd: '2099-11-28T05:00:00Z',
      inspectorCount: 2, analystCount: 3, technicianCount: 1, maxDronesLimit: 2,
      towers: [{ id: 'row-1', towerId: 'syn-t1', towerCode: 'SYN-01', sequence: 1 }],
      selectedDroneIds: ['drone-ready-1'], site: { status: 'PASS', reason: 'Điều kiện phù hợp.' },
    });
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector<HTMLSelectElement>('#regionId')?.value).toBe('r1');
    expect(el.querySelector<HTMLInputElement>('#plannedStart')?.disabled).toBe(true);
    expect(el.querySelector<HTMLInputElement>('#maxDronesLimit')?.value).toBe('2');
    expect(el.querySelector<HTMLInputElement>('[data-testid="drone-option-drone-ready-1"]')?.checked).toBe(true);
    expect(el.textContent).toContain('Điều kiện phù hợp.');

    el.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    expect(api.reEvaluate).toHaveBeenCalledWith(id, {
      inspectorCount: 2, analystCount: 3, technicianCount: 1,
    });
    expect(api.create).not.toHaveBeenCalled();
  });

  it('replaces a saved UAV that is no longer ready', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const { fixture, api } = setupCreate(undefined, {
      id, regionId: 'r1', status: 'Ready',
      plannedStart: '2099-11-28T01:00:00Z', plannedEnd: '2099-11-28T05:00:00Z',
      towers: [], selectedDroneIds: ['drone-maint-2'], site: { status: 'PASS' },
    });
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLInputElement>('[data-testid="drone-option-drone-maint-2"]')?.click();
    el.querySelector<HTMLInputElement>('[data-testid="drone-option-drone-ready-1"]')?.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    expect(api.reEvaluate).toHaveBeenCalledWith(id, {
      inspectorCount: 1, analystCount: 1, technicianCount: 1, droneIds: ['drone-ready-1'],
    });
  });
  it('FR-003 & FR-004: only allows selecting Ready drones, submits 3 role headcounts without user picker, and has zero BIST controls', () => {
    const { fixture, api } = setupCreate();
    const el = fixture.nativeElement as HTMLElement;

    // Không có bước/form kiểm tra kỹ thuật BIST trên màn tạo Pre-Mission
    expect(el.querySelector('[data-testid="bist-manual-form"]')).toBeNull();
    expect(el.querySelector('[data-testid="fc-connect-btn"]')).toBeNull();

    // Chọn khu vực để tải cột & drone
    const regionSelect = el.querySelector<HTMLSelectElement>('#regionId')!;
    regionSelect.value = 'r1';
    regionSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // Chỉ cho chọn Drone Đạt chuẩn; Drone Cần bảo trì bị vô hiệu hóa
    const readyCheckbox = el.querySelector<HTMLInputElement>('[data-testid="drone-option-drone-ready-1"]');
    const maintCheckbox = el.querySelector<HTMLInputElement>('[data-testid="drone-option-drone-maint-2"]');
    expect(readyCheckbox).not.toBeNull();
    expect(maintCheckbox).not.toBeNull();
    expect(readyCheckbox!.disabled).toBe(false);
    expect(maintCheckbox!.disabled).toBe(true);
    expect(el.querySelector('[data-testid="drone-option-drone-other-region"]')).toBeNull();
    expect(el.textContent).toContain('Đạt chuẩn');
    expect(el.textContent).toContain('Cần bảo trì');

    // Chọn cột và Drone sẵn sàng
    el.querySelector<HTMLInputElement>('.tower-pick-item input[type="checkbox"]')!.click();
    readyCheckbox!.click();

    // Nhập số lượng 3 role (Reactive Form, không chọn UserId đích danh)
    const inspectorInput = el.querySelector<HTMLInputElement>('#inspectorCount')!;
    const analystInput = el.querySelector<HTMLInputElement>('#analystCount')!;
    const technicianInput = el.querySelector<HTMLInputElement>('#technicianCount')!;
    inspectorInput.value = '2';
    inspectorInput.dispatchEvent(new Event('input'));
    analystInput.value = '1';
    analystInput.dispatchEvent(new Event('input'));
    technicianInput.value = '2';
    technicianInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    expect(api.create).toHaveBeenCalledTimes(1);
    const payload = (api.create.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(payload['inspectorCount']).toBe(2);
    expect(payload['analystCount']).toBe(1);
    expect(payload['technicianCount']).toBe(2);
    expect(payload['droneIds']).toEqual(['drone-ready-1']);
  });

  it('preserves form input and shows a shared error toast for rejected submissions', () => {
    const { fixture } = setupCreate(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { errorCode: 'DRONE_NOT_READY', message: 'DRONE_NOT_READY: internal-debug' },
          }),
      ),
    );
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('N/A');

    const regionSelect = el.querySelector<HTMLSelectElement>('#regionId')!;
    regionSelect.value = 'r1';
    regionSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    el.querySelector<HTMLInputElement>('.tower-pick-item input[type="checkbox"]')!.click();
    el.querySelector<HTMLInputElement>('[data-testid="drone-option-drone-ready-1"]')!.click();
    const inspectorInput = el.querySelector<HTMLInputElement>('#inspectorCount')!;
    inspectorInput.value = '3';
    inspectorInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    const feedback = TestBed.inject(ToastService).toasts().find((toast) => toast.type === 'error');
    expect(feedback?.message).toContain('Đạt chuẩn');
    expect(feedback?.message).not.toContain('internal-debug');
    expect(inspectorInput.value).toBe('3');
  });
});
