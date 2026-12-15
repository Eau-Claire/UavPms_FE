import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { PreMissionAssessment } from '../../../../models/pre-mission.models';
import { PreMissionApi } from '../../../pre-mission/data-access/pre-mission-api';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionCreate } from './mission-create';

const ASSESSMENT_ID = '11111111-1111-4111-8111-111111111111';
const DRAFT_ID = '22222222-2222-4222-8222-222222222222';

const readyAssessment = (overrides: Partial<PreMissionAssessment> = {}): PreMissionAssessment => ({
  id: ASSESSMENT_ID,
  assessmentCode: 'PMA-11111111',
  managerId: 'm1',
  regionId: 'r1',
  regionName: 'Hải Phòng',
  plannedStart: '2099-01-01T01:00:00Z',
  plannedEnd: '2099-01-01T05:00:00Z',
  status: 'READY',
  overallTechnicalHealth: 'Healthy',
  siteFeasibilityStatus: 'Passed',
  validUntil: '2099-01-01T00:00:00Z',
  version: 1,
  findings: '',
  completedMissionId: null,
  towers: [{ id: 't-row', towerId: 't1', sequence: 1, towerCode: 'HP-001' }],
  personnelCandidates: [
    {
      id: 'u-insp',
      candidateId: 'c1',
      name: 'Inspector A',
      role: 'INSPECTOR',
      rawRole: 'Inspector',
      isEligible: true,
      eligibilityStatus: 'Eligible',
      availabilityStatus: 'Available',
      findings: '',
    },
    {
      id: 'u-ana',
      candidateId: 'c2',
      name: 'Analyst B',
      role: 'ANALYST',
      rawRole: 'Analyst',
      isEligible: true,
      eligibilityStatus: 'Eligible',
      availabilityStatus: 'Available',
      findings: '',
    },
    {
      id: 'u-tech',
      candidateId: 'c3',
      name: 'Technician C',
      role: 'TECHNICIAN',
      rawRole: 'Technician',
      isEligible: true,
      eligibilityStatus: 'Eligible',
      availabilityStatus: 'Available',
      findings: '',
    },
    {
      id: 'u-bad',
      candidateId: 'c4',
      name: 'Busy D',
      role: 'TECHNICIAN',
      rawRole: 'Technician',
      isEligible: false,
      eligibilityStatus: 'Eligible',
      availabilityStatus: 'Conflict',
      findings: '',
    },
  ],
  uavCandidates: [
    {
      id: 'd1',
      candidateId: 'dc1',
      code: 'UAV-01',
      model: 'M300',
      isEligible: true,
      operationalStatus: 'Available',
      technicalHealth: 'Healthy',
      batteryLevel: 100,
    },
    {
      id: 'd2',
      candidateId: 'dc2',
      code: 'UAV-02',
      model: 'M300',
      isEligible: true,
      operationalStatus: 'Available',
      technicalHealth: 'Warning',
      batteryLevel: 80,
    },
    {
      id: 'd3',
      candidateId: 'dc3',
      code: 'UAV-03',
      model: 'M30',
      isEligible: false,
      operationalStatus: 'Available',
      technicalHealth: 'Healthy',
      batteryLevel: 90,
      reasonCode: 'NO_VALID_TECHNICAL_INSPECTION',
    },
  ],
  site: { status: 'PASS' },
  personnel: { status: 'PASS' },
  uav: { status: 'PASS' },
  technical: { status: 'PASS' },
  createdAt: '2026-10-01T00:00:00Z',
  ...overrides,
});

const draft = { id: DRAFT_ID, status: 'Draft' };
const sent = { id: DRAFT_ID, status: 'PendingAcceptance' };

describe('MissionCreate D-28 FR-001', () => {
  function setup() {
    const assessment = readyAssessment();
    const create = vi.fn().mockReturnValue(of(draft));
    const dispatch = vi.fn().mockReturnValue(of(sent));
    TestBed.configureTestingModule({
      imports: [MissionCreate],
      providers: [
        provideRouter([]),
        {
          provide: PreMissionApi,
          useValue: {
            createMission: create,
            get: vi.fn(() => of(assessment)),
            list: vi.fn(() => of({ items: [assessment] })),
          },
        },
        { provide: MissionsApi, useValue: { dispatchDraft: dispatch } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ assessmentId: ASSESSMENT_ID }) } },
        },
      ],
    });
    TestBed.overrideComponent(MissionCreate, { set: { template: '' } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(MissionCreate);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component['form'].patchValue({ title: 'Kiểm tra tuyến dây' });
    return { component, create, dispatch, navigate };
  }

  it('creates a Draft then dispatches its ID once despite repeated submission', () => {
    const { component, create, dispatch, navigate } = setup();
    const pending = new Subject<typeof draft>();
    create.mockReturnValue(pending);
    component['submit']();
    component['submit']();
    expect(create).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
    pending.next(draft);
    pending.complete();
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(DRAFT_ID, null);
    expect(navigate).toHaveBeenCalledWith(['/missions', DRAFT_ID], { queryParams: { created: 'true' } });
  });

  it('opens the saved Draft after rejected Dispatch and retries only the same ID', () => {
    const { component, create, dispatch, navigate } = setup();
    dispatch.mockReturnValueOnce(throwError(() => new HttpErrorResponse({
      status: 409,
      error: { errorCode: 'RESOURCE_BOOKING_CONFLICT', message: 'conflict' },
    })));
    component['submit']();
    expect(component['error']()).toContain('trùng khung giờ');
    expect(navigate).toHaveBeenCalledWith(['/missions', DRAFT_ID]);
    component['submit']();
    expect(create).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls.map(([id]) => id)).toEqual([DRAFT_ID, DRAFT_ID]);
  });

  it('saving a Draft does not dispatch', () => {
    const { component, create, dispatch, navigate } = setup();
    component['saveDraft']();
    expect(create).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/missions', DRAFT_ID]);
  });

  it('passes a UTC ISO string ending in Z to dispatchDraft when the user enters a confirmation deadline', () => {
    const { component, create, dispatch } = setup();
    component['form'].patchValue({ confirmationDeadline: '2098-12-31T10:00' });
    create.mockReturnValue(of(draft));
    component['submit']();
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(DRAFT_ID, expect.stringMatching(/Z$/));
  });
});
