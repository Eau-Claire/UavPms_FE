import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssessmentTowerOption, PreMissionAssessment } from '../../../../models/pre-mission.models';
import { businessErrorMessage } from '../../../../shared/errors/business-error-messages';
import { LocalMapMode } from '../../../../shared/gis/local-gis';
import { MissionTargetSelection } from '../../../missions/data-access/mission-target-selection';
import { ProjectsApi } from '../../../../core/services/projects-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { PreMissionApi } from '../../data-access/pre-mission-api';
import {
  addCalendarDays,
  AssessmentCreate,
  toVietnamIsoDate,
} from './assessment-create';

function makeTower(overrides: Partial<AssessmentTowerOption> = {}): AssessmentTowerOption {
  return {
    id: 'syn-t1',
    regionId: 'r1',
    towerCode: 'SYN-01',
    latitude: 10.5,
    longitude: 106.5,
    towerType: 'Cột thép',
    ...overrides,
  };
}

const ACTIVE_PROJECTS = [
  { id: 'p1', projectCode: 'DA-01', name: 'Dự án khu vực 1', regionId: 'r1', regionName: 'Vùng 1', startDate: '2099-12-01T00:00:00Z', endDate: '2099-12-30T00:00:00Z', status: 'Active' },
  { id: 'p2', projectCode: 'DA-02', name: 'Dự án khu vực 2', regionId: 'r2', regionName: 'Vùng 2', status: 'Active' },
];

describe('AssessmentCreate local-only GIS (FE-REQ-004 PR-1b2)', () => {
  afterEach(() => vi.useRealTimers());

  const createComponent = (edit?: Partial<PreMissionAssessment>, projectStatus?: number) => {
    const api = {
      getRegions: vi.fn(() => of([{ id: 'r1', name: 'Khu vực thử nghiệm' }])),
      getRegionTowers: vi.fn(() => of([makeTower(), makeTower({ id: 'outside', towerCode: 'OUTSIDE' })])),
      get: vi.fn(() => of(edit)),
      reEvaluate: vi.fn(() => of(edit)),
      create: vi.fn((request: { id?: string }) => of({ id: 'pma-created', ...request })),
    };
    const projectsApi = {
      listActive: vi.fn(() => of(ACTIVE_PROJECTS)),
      get: vi.fn(() => projectStatus
        ? throwError(() => new HttpErrorResponse({ status: projectStatus }))
        : of({
        project: ACTIVE_PROJECTS[0],
        towers: [{ towerId: 'syn-t1', transmissionLineId: 'l1', transmissionLineCode: 'LN-SYN' }],
      })),
    };

    TestBed.configureTestingModule({
      imports: [AssessmentCreate],
      providers: [
        provideRouter([]),
        { provide: PreMissionApi, useValue: api },
        { provide: ProjectsApi, useValue: projectsApi },
        {
          provide: MissionTargetSelection,
          useValue: { selected: signal([]), clear: vi.fn() },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(edit?.id ? { editId: edit.id } : {}) },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(AssessmentCreate);
    fixture.detectChanges();
    return {
      fixture,
      api,
      projectsApi,
      instance: fixture.componentInstance as unknown as Record<string, unknown>,
    };
  };

  function field(root: HTMLElement, id: string): HTMLInputElement {
    return root.querySelector<HTMLInputElement>(`#${id}`)!;
  }

  function enter(root: HTMLElement, id: string, value: string): void {
    const input = field(root, id);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function setClock(utc: string): void {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(utc));
  }

  it.each([
    ['2099-12-08T02:20:00Z', '08/12/2099', '10:00', '12:00'],
    ['2099-12-08T09:20:00Z', '08/12/2099', '16:50', '18:50'],
    ['2099-12-08T15:15:00Z', '08/12/2099', '22:45', '23:30'],
    ['2099-12-08T16:00:00Z', '09/12/2099', '08:00', '17:00'],
  ])('FR-001/002 prefills Vietnamese date and times silently at %s', (now, date, start, end) => {
    setClock(now);
    const { fixture } = createComponent();
    const root = fixture.nativeElement as HTMLElement;
    expect(field(root, 'plannedStart').value).toBe(date);
    expect(field(root, 'plannedEnd').value).toBe(date);
    expect(field(root, 'plannedStartTime').type).toBe('time');
    expect(field(root, 'plannedStartTime').value).toBe(start);
    expect(field(root, 'plannedEndTime').value).toBe(end);
    expect(root.textContent).not.toMatch(/gợi ý/i);
  });

  it('FR-002 preserves today when selected manually after 23:00 and requests valid hours', () => {
    setClock('2099-12-08T16:00:00Z');
    const { fixture } = createComponent();
    const root = fixture.nativeElement as HTMLElement;
    enter(root, 'plannedStart', '08/12/2099');
    fixture.detectChanges();
    expect(field(root, 'plannedStart').value).toBe('08/12/2099');
    expect(field(root, 'plannedStartTime').value).toBe('');
    expect(root.textContent).toContain('Vui lòng nhập giờ hợp lệ hoặc chọn ngày khác.');
  });

  it('FR-003/004 converts midnight, blocks invalid windows, and saves exact project boundaries', () => {
    setClock('2099-11-30T14:00:00Z');
    const { fixture, api, instance } = createComponent();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;
    const projectSelect = root.querySelector<HTMLSelectElement>('#projectId')!;
    projectSelect.value = 'p1';
    projectSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelector<HTMLSelectElement>('#assessment-line')?.value).toBe('l1');
    root.querySelector<HTMLInputElement>('.tower-pick-list input')!.click();

    enter(root, 'plannedStart', '01/12/2099');
    enter(root, 'plannedStartTime', '00:30');
    enter(root, 'plannedEndTime', '01:30');
    fixture.detectChanges();
    (instance['submit'] as () => void)();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Khung giờ dự kiến phải nằm trong thời gian của Đợt kiểm tra.');

    enter(root, 'plannedStartTime', '07:00');
    enter(root, 'plannedEndTime', '07:00');
    fixture.detectChanges();
    (instance['submit'] as () => void)();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Thời điểm kết thúc phải sau thời điểm bắt đầu.');

    enter(root, 'plannedEnd', '02/12/2099');
    enter(root, 'plannedEndTime', '00:30');
    fixture.detectChanges();
    (instance['submit'] as () => void)();
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      plannedStart: '2099-12-01T00:00:00.000Z',
      plannedEnd: '2099-12-01T17:30:00.000Z',
    }));
  });

  it('FR-004 blocks a same-day schedule ending at the current time', () => {
    setClock('2099-12-08T02:20:00Z');
    const { fixture, api, instance } = createComponent();
    const root = fixture.nativeElement as HTMLElement;
    const projectSelect = root.querySelector<HTMLSelectElement>('#projectId')!;
    projectSelect.value = 'p1';
    projectSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    enter(root, 'plannedStartTime', '09:00');
    enter(root, 'plannedEndTime', '09:20');
    (instance['submit'] as () => void)();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Thời điểm kết thúc phải ở tương lai.');
  });

  it.each([401, 403, 404, 500])('HC-02 surfaces edit project lookup error %s and prevents re-evaluate', (status) => {
    const { fixture, api, projectsApi, instance } = createComponent({
      id: '11111111-1111-4111-8111-111111111111',
      projectId: 'p1',
      regionId: 'r1',
      status: 'Ready',
      plannedStart: '2099-12-08T01:00:00Z',
      plannedEnd: '2099-12-08T06:00:00Z',
      towers: [{ id: 'row-1', towerId: 'syn-t1', towerCode: 'SYN-01', sequence: 1 }],
      site: { status: 'PASS' },
    }, status);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    (instance['submit'] as () => void)();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(projectsApi.get).toHaveBeenCalledWith('p1');
    expect(root.querySelector('#assessment-project-window-error[role="alert"]')?.textContent?.trim()).not.toBe('');
    expect(root.querySelector('#assessment-project-window-error')).not.toBeNull();
    expect(api.reEvaluate).not.toHaveBeenCalled();
  });

  it('uses the local schematic fallback without exposing a map mode switch', () => {
    const { fixture, instance } = createComponent();
    const currentMapType = instance['currentMapType'] as () => LocalMapMode;

    // Trong môi trường jsdom không có WebGL, createLocalGisMap tự hạ cấp an toàn sang schematic.
    expect(currentMapType()).toBe('schematic');

    expect((fixture.nativeElement as HTMLElement).querySelector('.map-type-btn')).toBeNull();
  });

  it('lets all four quota inputs stay blank or large until blur and resets nonpositive values to one', () => {
    const { fixture } = createComponent();
    const root = fixture.nativeElement as HTMLElement;
    for (const id of ['inspectorCount', 'analystCount', 'technicianCount', 'maxDronesLimit']) {
      const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
      for (const value of ['', '123', '0', '-3']) {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(input.value).toBe(value);
        input.dispatchEvent(new Event('blur'));
        fixture.detectChanges();
        expect(input.value).toBe(value === '123' ? '123' : '1');
      }
    }
  });

  it('filters malformed coordinates safely without dropping valid synthetic towers or logging', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { instance } = createComponent();
    const towersSignal = instance['towers'] as { set: (v: readonly AssessmentTowerOption[]) => void };
    const getValidTowers = (instance['getValidTowers'] as () => AssessmentTowerOption[]).bind(instance);

    const towers = [
      makeTower({ id: 'syn-1', towerCode: 'SYN-01', latitude: 10.25, longitude: 106.25 }),
      makeTower({ id: 'bad-nan', towerCode: 'BAD-NAN', latitude: Number.NaN, longitude: 106.25 }),
      makeTower({ id: 'bad-null', towerCode: 'BAD-NULL', latitude: null as unknown as number, longitude: 106.25 }),
      makeTower({ id: 'bad-range', towerCode: 'BAD-RANGE', latitude: 999, longitude: 106.25 }),
      makeTower({ id: 'syn-2', towerCode: 'SYN-02', latitude: 11.25, longitude: 107.25 }),
      makeTower({ id: 'other-line', towerCode: 'OTHER', latitude: 12.25, longitude: 108.25 }),
    ];
    towersSignal.set(towers);
    const projectTowers = instance['projectTowers'] as {
      set: (rows: readonly { towerId: string; transmissionLineId: string }[]) => void;
    };
    projectTowers.set(towers.map((tower) => ({
      towerId: tower.id,
      transmissionLineId: tower.id === 'other-line' ? 'l2' : 'l1',
    })));
    (instance['selectedLineId'] as { set: (id: string) => void }).set('l1');

    const valid = getValidTowers();
    expect(valid.map((t) => t.id)).toEqual(['syn-1', 'syn-2']);
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('keeps PMTiles when synthetic towers fall outside PMTiles coverage', () => {
    const { instance } = createComponent();
    const towersSignal = instance['towers'] as { set: (v: readonly AssessmentTowerOption[]) => void };
    const setMapType = (instance['setMapType'] as (mode: LocalMapMode) => void).bind(instance);
    const renderMap = (instance['renderMap'] as (fit?: boolean) => void).bind(instance);
    const currentMapType = instance['currentMapType'] as () => LocalMapMode;

    setMapType('pmtiles');
    towersSignal.set([makeTower({ id: 'syn-north', towerCode: 'SYN-N1', latitude: 21.0, longitude: 105.5 })]);
    renderMap(false);

    // FE-REQ-206 FR-001 supersede FE-REQ-004: điểm ngoài vùng phủ không làm tụt cả bản đồ (Human Owner duyệt 2026-12-07, Q6).
    expect(currentMapType()).toBe('pmtiles');
  });

  it('builds marker DOM elements with textContent and aria-label without HTML injection', () => {
    const { instance } = createComponent();
    const createMarkerEl = (
      instance['createTowerMarkerElement'] as (tower: AssessmentTowerOption, seq: number | null) => HTMLButtonElement
    ).bind(instance);

    const el = createMarkerEl(makeTower({ towerCode: '<img src=x>', towerType: 'Thép' }), 2);
    expect(el.tagName).toBe('BUTTON');
    expect(el.getAttribute('aria-label')).toContain('Thứ tự #2: <img src=x>');
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toBe('2');
  });

  it('prevents Enter key inside form inputs and selects from submitting the form', () => {
    const { fixture, instance } = createComponent();
    const submitSpy = vi.spyOn(instance as { submit: () => void }, 'submit');
    const root = fixture.nativeElement as HTMLElement;

    const projectSelect = root.querySelector<HTMLSelectElement>('#projectId')!;
    const selectEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    projectSelect.dispatchEvent(selectEnter);
    expect(selectEnter.defaultPrevented).toBe(true);

    const quotaInput = root.querySelector<HTMLInputElement>('#inspectorCount')!;
    const inputEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    quotaInput.dispatchEvent(inputEnter);
    expect(inputEnter.defaultPrevented).toBe(true);

    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('allows same-day date-only range and validates past, reversed, and invalid dates', () => {
    const { fixture } = createComponent();
    const root = fixture.nativeElement as HTMLElement;
    const startInput = root.querySelector<HTMLInputElement>('#plannedStart')!;
    const endInput = root.querySelector<HTMLInputElement>('#plannedEnd')!;

    startInput.value = '10/12/2099';
    startInput.dispatchEvent(new Event('input'));
    endInput.value = '10/12/2099';
    endInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Ngày kết thúc không được trước ngày bắt đầu.');
    expect(root.textContent).not.toContain('Ngày bắt đầu không được ở trong quá khứ.');

    endInput.value = '09/12/2099';
    endInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.textContent).toContain('Ngày kết thúc không được trước ngày bắt đầu.');

    startInput.value = '01/01/2020';
    startInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.textContent).toContain('Ngày bắt đầu không được ở trong quá khứ.');

    startInput.value = '31/02/2099';
    startInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.textContent).toContain('Ngày bắt đầu không hợp lệ (dd/mm/yyyy).');
  });

  it('FR-005 blocks re-evaluation when the saved assessment has no tower scope', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const { fixture, api, instance } = createComponent({
      id,
      regionId: 'r1',
      status: 'Ready',
      assessmentCode: 'PMA-09',
      projectId: 'p1',
      plannedStart: '2099-11-28T00:00:00Z',
      plannedEnd: '2099-11-28T16:59:59Z',
      towers: [],
      site: { status: 'PASS' },
    });

    const root = fixture.nativeElement as HTMLElement;
    const alerts = [...root.querySelectorAll('[role="alert"]')].map((alert) => alert.textContent).join(' ');
    expect(alerts).toContain('Không xác định được một Đường dây');

    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submitBtn.disabled).toBe(true);

    (instance['submit'] as () => void)();
    fixture.detectChanges();
    expect(api.reEvaluate).not.toHaveBeenCalled();
  });

  it('locks plannedEnd within 7 days of plannedStart via picker [max], validation, and auto-clamping', () => {
    const { fixture, api, instance } = createComponent();
    const root = fixture.nativeElement as HTMLElement;

    const projectSelect = root.querySelector<HTMLSelectElement>('#projectId')!;
    projectSelect.value = 'p1';
    projectSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const towerCheckbox = root.querySelector<HTMLInputElement>('.tower-pick-list input[type="checkbox"]')!;
    towerCheckbox.click();
    fixture.detectChanges();

    const startInput = root.querySelector<HTMLInputElement>('#plannedStart')!;
    const endInput = root.querySelector<HTMLInputElement>('#plannedEnd')!;
    const endWrapper = endInput.closest('app-date-input')!;
    const endNativePicker = endWrapper.querySelector<HTMLInputElement>('input[type="date"]')!;

    startInput.value = '10/12/2099';
    startInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(endNativePicker.getAttribute('min')).toBe('2099-12-10');
    expect(endNativePicker.getAttribute('max')).toBe('2099-12-17');

    endInput.value = '17/12/2099';
    endInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Ngày kết thúc dự kiến không được vượt quá 7 ngày kể từ ngày bắt đầu.');

    endInput.value = '18/12/2099';
    endInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.textContent).toContain('Ngày kết thúc dự kiến không được vượt quá 7 ngày kể từ ngày bắt đầu.');
    const form = instance['form'] as { invalid: boolean; hasError: (code: string) => boolean };
    expect(form.invalid).toBe(true);
    expect(form.hasError('endExceedsMaxRange')).toBe(true);
    const submitBtn = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    submitBtn.click();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();

    // Khi đổi ngày bắt đầu, ngày kết thúc ngoài khung [start, start + 7] được tự co lại trong giới hạn 7 ngày.
    startInput.value = '05/12/2099';
    startInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(endInput.value).toBe('12/12/2099');
    expect(root.textContent).not.toContain('Ngày kết thúc dự kiến không được vượt quá 7 ngày kể từ ngày bắt đầu.');

    startInput.value = '15/12/2099';
    startInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(endInput.value).toBe('15/12/2099');
  });

  it('FR-001: lists Active projects across regions without a region picker', () => {
    const { fixture, projectsApi } = createComponent();
    const root = fixture.nativeElement as HTMLElement;
    expect(projectsApi.listActive).toHaveBeenCalledWith();
    expect(root.querySelector('#regionId')).toBeNull();
    const options = [...root.querySelectorAll<HTMLOptionElement>('#projectId option')];
    expect(options.map((option) => option.value)).toEqual(['', 'p1', 'p2']);
    expect(options[1].textContent).toContain('DA-01 · Dự án khu vực 1 · Vùng 1');
  });

  it('FR-002..004: shows project dates, selects a line within scope and submits project, region and towers', () => {
    const now = new Date('2099-12-08T02:20:00Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    const { fixture, api, projectsApi } = createComponent();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;
    expect(api.getRegionTowers).not.toHaveBeenCalled();
    const projectSelect = root.querySelector<HTMLSelectElement>('#projectId')!;
    projectSelect.value = 'p1';
    projectSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(projectsApi.get).toHaveBeenCalledWith('p1');
    expect(root.textContent).toContain('01/12/2099');
    expect(root.textContent).toContain('30/12/2099');
    expect(root.querySelector('.tower-pick-list')?.textContent).not.toContain('OUTSIDE');
    expect(root.querySelectorAll('.tower-pick-list input')).toHaveLength(1);
    expect(root.querySelector<HTMLSelectElement>('#assessment-line')?.value).toBe('l1');
    root.querySelector<HTMLInputElement>('.tower-pick-list input')!.click();
    fixture.detectChanges();

    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      projectId: 'p1',
      regionId: 'r1',
      plannedStart: '2099-12-08T03:00:00.000Z',
      plannedEnd: '2099-12-08T05:00:00.000Z',
      towerIds: ['syn-t1'],
    }));
  });

  it('FE-REQ-216: fills a contiguous selection in asset order and rejects removing a middle tower', () => {
    const { instance } = createComponent();
    const rows = [1, 2, 3].map((i) => makeTower({ id: String(i), towerCode: 'T' + i }));
    (instance['towers'] as { set(v: readonly AssessmentTowerOption[]): void }).set([...rows].reverse());
    (instance['projectTowers'] as { set(v: readonly Record<string, unknown>[]): void }).set(
      [...rows].reverse().map((t) => ({ towerId: t.id, transmissionLineId: 'l1', sequenceOrder: Number(t.id) })),
    );
    (instance['selectedLineId'] as { set(v: string): void }).set('l1');
    const toggle = (id: string) => (instance['toggleTower'] as (id: string) => void).call(instance, id);
    const selected = instance['selectedTowerIds'] as () => readonly string[];
    toggle('3');
    toggle('1');
    expect(selected()).toEqual(['1', '2', '3']);
    toggle('2');
    expect(selected()).toEqual(['1', '2', '3']);
    toggle('1');
    expect(selected()).toEqual(['2', '3']);
  });

  it('FE-REQ-202: surfaces a project load failure instead of an empty picker', () => {
    TestBed.overrideProvider(ProjectsApi, {
      useValue: {
        listActive: vi.fn(() =>
          throwError(() => new HttpErrorResponse({ status: 403, error: { errorCode: 'FORBIDDEN' } })),
        ),
      },
    });
    const { fixture } = createComponent();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('#projectId ~ .error-msg[role="alert"]');
    expect(alert?.textContent?.trim()).toBeTruthy();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Tải lại đợt kiểm tra');
  });

  it('FE-REQ-202: shows the mapped message for 409 PROJECT_NOT_ACTIVE', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-12-08T02:20:00Z'));
    const { fixture, api } = createComponent();
    api.create.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode: 'PROJECT_NOT_ACTIVE', message: 'PROJECT_NOT_ACTIVE: raw' } })),
    );
    const root = fixture.nativeElement as HTMLElement;
    const projectSelect = root.querySelector<HTMLSelectElement>('#projectId')!;
    projectSelect.value = 'p1';
    projectSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    root.querySelector<HTMLInputElement>('.tower-pick-list input[type="checkbox"]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();

    const toast = TestBed.inject(ToastService).toasts().find((item) => item.type === 'error');
    expect(toast?.message).toContain(businessErrorMessage('PROJECT_NOT_ACTIVE')!);
    expect(toast?.message).not.toContain('raw');
  });
});

describe('AssessmentCreate Vietnam calendar helpers', () => {
  it('preserves the calendar day when converting from UTC+7', () => {
    expect(toVietnamIsoDate('2026-12-04T16:59:59.000Z')).toBe('2026-12-04');
    expect(toVietnamIsoDate('2026-12-04T00:00:00.000Z')).toBe('2026-12-04');
    expect(addCalendarDays('28/12/2099', 7)).toBe('2100-01-04');
  });
});
