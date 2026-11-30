import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { PreMissionAssessment } from '../../../../models/pre-mission.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { PreMissionApi } from '../../data-access/pre-mission-api';
import { AssessmentWorkspace } from './assessment-workspace';

const ID = '11111111-1111-4111-8111-111111111111';

function makeAssessment(overrides: Partial<PreMissionAssessment> = {}): PreMissionAssessment {
  return {
    id: ID,
    assessmentCode: 'PMA-SYN-01',
    managerId: 'mgr-1',
    regionId: 'r1',
    regionName: 'Khu vực thử nghiệm',
    plannedStart: '2026-11-28T01:00:00Z',
    plannedEnd: '2026-11-28T05:00:00Z',
    status: 'NotReady',
    overallTechnicalHealth: 'Critical',
    siteFeasibilityStatus: 'Passed',
    validUntil: '2099-12-05T01:00:00Z',
    version: 1,
    findings: JSON.stringify({ inspectorCount: 2, analystCount: 1, technicianCount: 1 }),
    inspectorCount: 2,
    analystCount: 1,
    technicianCount: 1,
    completedMissionId: null,
    towers: [],
    personnelCandidates: [],
    uavCandidates: [
      {
        id: 'd-ready',
        candidateId: 'c1',
        code: 'SYN-UAV-01',
        model: 'SYN-M350',
        isEligible: true,
        operationalStatus: 'Available',
        technicalHealth: 'Healthy',
        readiness: 'Ready',
        batteryLevel: 95,
        isAvailable: true,
        technicalEligibility: 'ELIGIBLE',
      },
      {
        id: 'd-maint',
        candidateId: 'c2',
        code: 'SYN-UAV-02',
        model: 'SYN-M300',
        isEligible: false,
        operationalStatus: 'Maintenance',
        technicalHealth: 'Critical',
        readiness: 'MaintenanceRequired',
        batteryLevel: 40,
        isAvailable: false,
        technicalEligibility: 'CRITICAL',
      },
    ],
    site: { status: 'PASS' },
    personnel: { status: 'PASS' },
    uav: { status: 'FAIL' },
    technical: { status: 'FAIL' },
    createdAt: '2026-11-27T01:30:00Z',
    ...overrides,
  };
}

function setupWorkspace(
  reEvaluateResult?: ReturnType<typeof of> | ReturnType<typeof throwError>,
  assessmentOverrides: Partial<PreMissionAssessment> = {},
) {
  TestBed.resetTestingModule();
  const api = {
    get: vi.fn(() => of(makeAssessment(assessmentOverrides))),
    getRegionTowers: vi.fn(() => of([])),
    reEvaluate: vi.fn(() => reEvaluateResult ?? of(makeAssessment({ status: 'Ready' }))),
    cancel: vi.fn(() => of(makeAssessment({ status: 'Cancelled' }))),
    getRealtimeWeather: vi.fn(() =>
      of({
        temperatureC: 30,
        humidityPercent: 65,
        windSpeedMs: 3,
        windGustMs: 5,
        windDirectionDeg: 180,
        weatherCode: 1,
        observedAt: '2026-11-27T01:00:00Z',
        source: 'Synthetic weather',
        stationLabel: 'Trạm thử nghiệm',
        isSafeToFly: true,
        warningLevel: 'low',
      }),
    ),
  };

  TestBed.configureTestingModule({
    imports: [AssessmentWorkspace],
    providers: [
      provideRouter([]),
      { provide: PreMissionApi, useValue: api },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap({ id: ID }), queryParamMap: convertToParamMap({}) } },
      },
      {
        provide: Auth,
        useValue: {
          user: signal({
            id: 'mgr-1',
            email: 'mgr@syn.local',
            fullName: 'Manager Synthetic',
            role: 'Manager',
            mustChangePassword: false,
          }),
        },
      },
      {
        provide: NotificationsRealtime,
        useValue: {
          assessmentEvents$: new Subject(),
          joinAssessment: vi.fn(),
          leaveAssessment: vi.fn(),
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(AssessmentWorkspace);
  fixture.detectChanges();
  return { fixture, api };
}

describe('AssessmentWorkspace Acceptance (FE-REQ-101)', () => {
  it('shows readiness warnings in the shared toast without a dismissible banner', () => {
    const { fixture } = setupWorkspace();
    expect(TestBed.inject(ToastService).toasts().some((toast) => toast.type === 'warning')).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.ws-banner-stack')).toBeNull();
  });

  it('uses concise UAV health labels and links to UAV detail', () => {
    const { fixture } = setupWorkspace();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="tab-uav"]')?.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Đạt chuẩn');
    expect(el.textContent).toContain('Cần bảo trì');
    expect(el.querySelector('a[href="/drones/d-maint"]')).not.toBeNull();
  });

  it('never shows green for a Healthy candidate with missing FC or an invalid inspection', () => {
    const [ready] = makeAssessment().uavCandidates;
    const { fixture } = setupWorkspace(undefined, {
      uavCandidates: [
        { ...ready, isEligible: false, reasonCode: 'NO_VALID_TECHNICAL_INSPECTION' },
        { ...ready, id: 'd-no-fc', code: 'UAV-NO-FC', isEligible: false, reasonCode: 'FLIGHT_CONTROLLER_NOT_PAIRED' },
      ],
    });
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="tab-uav"]')?.click();
    fixture.detectChanges();
    const rows = [...el.querySelectorAll('tbody tr')];
    expect(rows[0]?.textContent).toContain('Chưa kiểm định');
    expect(rows[1]?.textContent).toContain('Chưa ghép FC');
    for (const row of rows) {
      expect(row.textContent).toContain('Chưa đủ');
      expect(row.textContent).not.toContain('Đạt chuẩn');
    }
  });

  it('opens the assessment edit form without showing the inline headcount summary', () => {
    const { fixture } = setupWorkspace();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('28/11/2026 08:00');
    expect(el.textContent).not.toContain('Định mức nhân sự');
    expect(el.textContent).not.toContain('Giới hạn UAV');
    const headerEdit = el.querySelector<HTMLAnchorElement>('[data-testid="header-edit-assessment-btn"]');
    expect(headerEdit?.textContent?.trim()).toBe('Chỉnh sửa');
    expect(headerEdit?.getAttribute('href')).toBe('/pre-mission/new?editId=' + ID);

    el.querySelector<HTMLButtonElement>('[data-testid="tab-personnel"]')?.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="role-headcount-summary"]')).toBeNull();
    const link = el.querySelector<HTMLAnchorElement>('[data-testid="edit-headcount-btn"]');
    expect(link?.textContent?.trim()).toBe('Chỉnh sửa');
    expect(link?.getAttribute('href')).toBe('/pre-mission/new?editId=' + ID);
  });

  it('reports re-evaluation errors in Vietnamese through the shared toast', () => {
    const { fixture, api } = setupWorkspace(throwError(() => new HttpErrorResponse({
      status: 409,
      error: { errorCode: 'DRONE_NOT_READY', message: 'DRONE_NOT_READY: raw-trace' },
    })));
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="re-evaluate-btn"]')?.click();
    fixture.detectChanges();

    expect(api.reEvaluate).toHaveBeenCalledWith(ID);
    const error = TestBed.inject(ToastService).toasts().find((toast) => toast.type === 'error');
    expect(error?.message).toContain('chưa Đạt chuẩn');
    expect(el.querySelector('.app-error-banner')).toBeNull();
  });

  it('hides the bottom action footer and edit buttons when expired or cancelled', () => {
    const expired = setupWorkspace(undefined, { status: 'Expired', validUntil: '2020-01-01T00:00:00Z' });
    const expiredEl = expired.fixture.nativeElement as HTMLElement;
    expect(expiredEl.querySelector('footer.ws-footer')).toBeNull();
    expect(expiredEl.querySelector('[data-testid="header-edit-assessment-btn"]')).toBeNull();
    expect(expiredEl.textContent).not.toContain('Hủy đánh giá');
    expect(expiredEl.textContent).not.toContain('Đánh giá lại');
    expect(expiredEl.textContent).not.toContain('Tạo nhiệm vụ bay');
    expired.fixture.destroy();

    const cancelled = setupWorkspace(undefined, { status: 'Cancelled' });
    const cancelledEl = cancelled.fixture.nativeElement as HTMLElement;
    expect(cancelledEl.querySelector('footer.ws-footer')).toBeNull();
    expect(cancelledEl.querySelector('[data-testid="header-edit-assessment-btn"]')).toBeNull();
    cancelled.fixture.destroy();
  });

  it('shows mission hyperlink when completedMissionId is present and fallback text when null', () => {
    const withMission = setupWorkspace(undefined, {
      status: 'Completed',
      completedMissionId: 'mission-99',
      completedMissionCode: 'MS-2026-099',
      completedMissionTitle: 'Kiểm tra tuyến 110kV',
    });
    const link = (withMission.fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      '[data-testid="completed-mission-link"]',
    );
    expect(link?.getAttribute('href')).toBe('/missions/mission-99');
    expect(link?.textContent?.trim()).toBe('MS-2026-099 · Kiểm tra tuyến 110kV');
    withMission.fixture.destroy();

    const withoutMission = setupWorkspace(undefined, { completedMissionId: null });
    const withoutEl = withoutMission.fixture.nativeElement as HTMLElement;
    expect(withoutEl.querySelector('[data-testid="completed-mission-link"]')).toBeNull();
    expect(withoutEl.textContent).toContain('Chưa tạo nhiệm vụ');
    withoutMission.fixture.destroy();
  });

  it('displays creator full name and role without parenthetical suffixes and falls back cleanly without N/A when omitted', () => {
    const named = setupWorkspace(undefined, {
      createdByName: 'Nguyen Nhat An (Manager)',
      createdByRole: 'Manager',
    });
    const namedText = (named.fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(namedText).toContain('Nguyen Nhat An · Quản lý vận hành');
    expect(namedText).not.toContain('(Manager)');
    named.fixture.destroy();

    const omitted = setupWorkspace(undefined, {
      managerId: '00000000-0000-4000-8000-000000000099',
      createdByName: null,
      createdByRole: null,
    });
    const omittedText = (omitted.fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(omittedText).toContain('Quản lý vận hành');
    expect(omittedText).not.toContain('N/A');
    omitted.fixture.destroy();
  });
});
