import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../core/auth/auth';
import { ToastService } from '../../../core/toast/toast.service';
import { PreMissionAssessment } from '../../../models/pre-mission.models';
import * as auditPresentation from '../../../shared/utils/audit-presentation';
import { StandaloneUpload } from '../../ai-analysis/pages/standalone-upload/standalone-upload';
import { MaintenanceApi, maintenanceErrorMessage } from '../../maintenance/data-access/maintenance-api';
import { ProofUpload } from '../../maintenance/components/proof-upload/proof-upload';
import { MissionsApi } from '../../missions/data-access/missions-api';
import { MissionCreate } from '../../missions/pages/mission-create/mission-create';
import { MissionDetail } from '../../missions/pages/mission-detail/mission-detail';
import { recentDefectPriorityRank } from '../../monitor/data-access/monitor-api';
import { NotificationsRealtime } from '../../notifications/data-access/notifications-realtime';
import { PreMissionApi } from '../../pre-mission/data-access/pre-mission-api';
import { AssessmentList } from '../../pre-mission/pages/assessment-list/assessment-list';
import { validateSystemSettingValue } from '../../system-settings/data-access/system-settings-api';
import { resolveTowerAnomalySeverity, TowerAnomalyWithSeverity } from './towers-api';

interface CompiledComponentMeta {
  readonly ɵcmp?: {
    readonly styles?: readonly string[];
  };
}

describe('FE-REQ-248 FR-003..FR-006 & FR-008 No hardcoded confidence/deadline/upload/settings & 247 judge minors', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-003: displays confidence percentage instead of guessing Khẩn cấp/Cao/Trung bình from 0..1 scores', () => {
    const baseAnomaly: TowerAnomalyWithSeverity = {
      id: 'a1',
      mediaId: 'm1',
      missionId: 'ms-1',
      validationStatus: 'Pending',
      aiSource: 'Cloud',
      detectedAt: '2026-12-01T00:00:00Z',
    };
    const highInput: TowerAnomalyWithSeverity = { ...baseAnomaly, severity: 0.92 };
    const high = resolveTowerAnomalySeverity(highInput);
    expect(high.label).toBe('Độ tin cậy 92%');
    expect(high.label).not.toMatch(/Khẩn cấp|Cao|Trung bình|Thấp/);

    const midInput: TowerAnomalyWithSeverity = { ...baseAnomaly, severity: 0.45 };
    const mid = resolveTowerAnomalySeverity(midInput);
    expect(mid.label).toBe('Độ tin cậy 45%');

    expect(
      recentDefectPriorityRank({
        id: 'd1',
        missionId: 'm1',
        missionName: 'Mission 1',
        defectType: 'Rust',
        detectedAt: '2026-12-01T00:00:00Z',
        severity: 0.9,
      }),
    ).toBe(0);
  });

  it('FR-004: leaves confirmationDeadline blank on MissionCreate and shows system default hint', () => {
    const assessment: PreMissionAssessment = {
      id: '11111111-1111-4111-8111-111111111111',
      assessmentCode: 'PMA-01',
      managerId: 'mgr-1',
      regionId: 'r-1',
      regionName: 'Phường A',
      plannedStart: '2099-01-01T01:00:00Z',
      plannedEnd: '2099-01-01T05:00:00Z',
      status: 'READY',
      overallTechnicalHealth: 'Healthy',
      siteFeasibilityStatus: 'Passed',
      validUntil: '2099-01-01T00:00:00Z',
      createdAt: '2026-12-01T00:00:00Z',
      version: 1,
      findings: '',
      completedMissionId: null,
      towers: [{ id: 't1', towerId: 't1', sequence: 1, towerCode: 'T-01' }],
      personnelCandidates: [],
      uavCandidates: [],
      site: { status: 'PASS' },
      personnel: { status: 'PASS' },
      uav: { status: 'PASS' },
      technical: { status: 'PASS' },
    };

    TestBed.configureTestingModule({
      imports: [MissionCreate],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({ assessmentId: '11111111-1111-4111-8111-111111111111' }) },
            queryParamMap: of(convertToParamMap({ assessmentId: '11111111-1111-4111-8111-111111111111' })),
          },
        },
        { provide: PreMissionApi, useValue: { get: () => of(assessment), list: () => of({ items: [assessment], pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 } }) } },
        { provide: MissionsApi, useValue: { createFromAssessment: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } },
      ],
    });

    const fixture = TestBed.createComponent(MissionCreate);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const deadlineInput = host.querySelector<HTMLInputElement>('input[formcontrolname="confirmationDeadline"]');
    expect(deadlineInput?.value).toBe('');
    expect(host.textContent).toContain('Bỏ trống để dùng hạn mặc định theo cấu hình hệ thống');
  });

  it('FR-005: removes hardcoded 50MB copy and hardcoded 50MB error messages from upload UI/error mapper', () => {
    TestBed.configureTestingModule({
      imports: [ProofUpload],
      providers: [{ provide: MaintenanceApi, useValue: { uploadProof: vi.fn() } }],
    });
    const proofFixture = TestBed.createComponent(ProofUpload);
    proofFixture.componentRef.setInput('ticketId', 't-1');
    proofFixture.detectChanges();
    expect((proofFixture.nativeElement as HTMLElement).textContent).not.toContain('50MB');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [StandaloneUpload],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Analyst' }) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });
    const standaloneFixture = TestBed.createComponent(StandaloneUpload);
    standaloneFixture.detectChanges();
    expect((standaloneFixture.nativeElement as HTMLElement).textContent).not.toContain('50MB');

    const msg413 = maintenanceErrorMessage(new HttpErrorResponse({ status: 413 }), 'Fallback');
    expect(msg413).not.toContain('50MB');

    const msgDynamic = maintenanceErrorMessage(
      new HttpErrorResponse({ status: 400, error: { message: 'File must not be empty and cannot exceed 25MB' } }),
      'Fallback',
    );
    expect(msgDynamic).not.toContain('50MB');
  });

  it('FR-006: aligns SystemSettingsApi validator bounds with BE SettingKeys.cs & SystemSettingRules.cs', () => {
    expect(validateSystemSettingValue({ key: 'Media:MaxUploadSizeMb', dataType: 'Int' }, '50')).toBeNull();
    expect(validateSystemSettingValue({ key: 'Media:MaxUploadSizeMb', dataType: 'Int' }, '51')).not.toBeNull();

    expect(validateSystemSettingValue({ key: 'Schedule:DefaultPlannedDurationHours', dataType: 'Int' }, '24')).toBeNull();
    expect(validateSystemSettingValue({ key: 'Schedule:DefaultPlannedDurationHours', dataType: 'Int' }, '25')).not.toBeNull();

    expect(validateSystemSettingValue({ key: 'Mission:CheckInGeofenceRadiusMeters', dataType: 'Double' }, '0')).not.toBeNull();
    expect(validateSystemSettingValue({ key: 'Mission:CheckInGeofenceRadiusMeters', dataType: 'Double' }, '10000')).toBeNull();
    expect(validateSystemSettingValue({ key: 'Mission:CheckInGeofenceRadiusMeters', dataType: 'Double' }, '10001')).not.toBeNull();

    expect(validateSystemSettingValue({ key: 'Defect:OtherNormalRiskScore', dataType: 'Double' }, '0.6')).toBeNull();
    expect(validateSystemSettingValue({ key: 'Defect:OtherNormalRiskScore', dataType: 'Double' }, '1.1')).not.toBeNull();

    expect(validateSystemSettingValue({ key: 'Assessment:MaxWindMetersPerSecond', dataType: 'Double' }, '60')).toBeNull();
    expect(validateSystemSettingValue({ key: 'Assessment:MaxWindMetersPerSecond', dataType: 'Double' }, '61')).not.toBeNull();

    expect(validateSystemSettingValue({ key: 'Otp:MaxAttempts', dataType: 'Int' }, '20')).toBeNull();
    expect(validateSystemSettingValue({ key: 'Otp:MaxAttempts', dataType: 'Int' }, '21')).not.toBeNull();
  });

  it('FR-008: applies the 5 JUDGE FE-REQ-247 minors (.preview-media-visual 16/9, remove .defect-image & hideDashboardAuditTable, 20 skeleton rows)', () => {
    const styles = ((MissionDetail as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).toMatch(/\.preview-media-visual[^{]*\{[^}]*aspect-ratio:\s*16\s*\/\s*9/s);
    expect(styles).not.toContain('.defect-image');
    expect('hideDashboardAuditTable' in auditPresentation).toBe(false);

    TestBed.configureTestingModule({
      imports: [AssessmentList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: PreMissionApi, useValue: { getRegions: () => of([]), list: () => of({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 1, totalKnown: true }) } },
        { provide: NotificationsRealtime, useValue: { assessmentEvents$: new Subject(), connect: vi.fn(), joinAssessmentsList: vi.fn(), leaveAssessmentsList: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), suppressTag: vi.fn(), action: vi.fn() } },
      ],
    });
    const assessmentFixture = TestBed.createComponent(AssessmentList);
    const internal = assessmentFixture.componentInstance as unknown as { skeletonRows: readonly number[] };
    expect(internal.skeletonRows).toHaveLength(20);
  });
});
