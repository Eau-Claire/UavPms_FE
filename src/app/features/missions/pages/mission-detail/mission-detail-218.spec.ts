import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { Mission, MissionAssignment, MissionSavedMedia } from '../../../../models/missions.models';
import { BUSINESS_ERROR_MESSAGES } from '../../../../shared/errors/business-error-messages';
import {
  AiAnalysisStatusChangedEvent,
  NotificationsRealtime,
} from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { MISSION_CONFIRMATIONS } from '../../data-access/mission-confirmations';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionDetail } from './mission-detail';

const inspectorAssignment: MissionAssignment = {
  id: 'a-1',
  userId: 'inspector-1',
  userName: 'Inspector A',
  assignmentRole: 'INSPECTOR',
  status: 'Active',
  responseStatus: 'ACCEPTED',
  isRequired: true,
};

const inspectorUser: AuthUser = {
  id: 'inspector-1',
  email: 'inspector@evn.vn',
  fullName: 'Phi công A',
  role: 'Inspector',
  mustChangePassword: false,
};

const makeMission = (status: string): Mission => ({
  id: 'mission-218',
  missionCode: 'MS-218',
  title: 'Kiểm tra tuyến sau hoàn thành',
  routeData: '',
  assignedToUserId: 'inspector-1',
  assignedToUsername: 'Phi công A',
  droneCode: 'UAV-01',
  status,
  description: '',
  managerId: 'manager-1',
  managerUsername: 'Manager',
  createdAt: '2026-12-11T00:00:00Z',
  updatedAt: null,
  targets: [
    {
      id: 'target-1',
      towerId: 'tower-1',
      towerCode: 'HP-001',
      sequence: 1,
      inspectionStatus: status === 'Completed' ? 'Inspected' : 'Pending',
      latitude: 10.7769,
      longitude: 106.7009,
    },
  ],
  team: [inspectorAssignment],
});

const savedMediaFixture: MissionSavedMedia = {
  id: 'media-1',
  kind: 'image',
  fileUrl: '/uploads/missions/mission-218/tower-01.jpg',
  validationStatus: 'pendingreview',
  aiProcessingStatus: 'Completed',
  reviewStatus: 'Pending',
  capturedAt: '2026-12-11T00:55:00Z',
  createdAt: '2026-12-11T01:00:00Z',
  detectedCount: 1,
};

describe('FE-REQ-222 — block original media upload after Complete', () => {
  let fixture: ComponentFixture<MissionDetail> | undefined;

  afterEach(() => {
    TestBed.inject(ToastService).clear();
    fixture?.destroy();
    fixture = undefined;
    vi.restoreAllMocks();
  });

  function setupComponent(
    getMissionImpl: () => Observable<Mission>,
    uploadMediaImpl: () => Observable<never>,
    requestedTab = 'upload',
  ) {
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        value: vi.fn(() => 'blob:mock-218'),
        writable: true,
        configurable: true,
      });
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-218');
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: vi.fn(),
        writable: true,
        configurable: true,
      });
    }

    const getSpy = vi.fn(getMissionImpl);
    const uploadMediaSpy = vi.fn(uploadMediaImpl);
    const reviewStatusesSpy = vi.fn(() =>
      of({
        statuses: new Map([['media-1', 'Pending']]),
        hasIncompleteRows: false,
        files: [savedMediaFixture],
      }),
    );

    TestBed.configureTestingModule({
      imports: [MissionDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'mission-218' }),
              queryParamMap: convertToParamMap({ tab: requestedTab }),
            },
          },
        },
        {
          provide: Auth,
          useValue: { user: signal(inspectorUser) },
        },
        {
          provide: UsersApi,
          useValue: { getAll: () => of([]), getAssignable: () => of([]) },
        },
        {
          provide: NotificationsRealtime,
          useValue: {
            status$: new Subject(),
            aiAnalysisStatus$: new Subject<AiAnalysisStatusChangedEvent>(),
            missionEvents$: new Subject(),
            notifications$: new Subject(),
            connect: vi.fn(),
            joinMission: vi.fn(),
            leaveMission: vi.fn(),
          },
        },
        {
          provide: MissionsApi,
          useValue: {
            get: getSpy,
            getAssignmentsOverview: () =>
              of({
                missionId: 'mission-218',
                totalRequiredCount: 1,
                confirmedCount: 1,
                allConfirmed: true,
                assignments: [inspectorAssignment],
              }),
            getMissionDetections: () => of([]),
            getMissionMediaReviewStatuses: reviewStatusesSpy,
            getMissionMaintenanceTasks: () => of([]),
            getMissionActivities: () => of([]),
            uploadMedia: uploadMediaSpy,
          },
        },
      ],
    });

    const toast = TestBed.inject(ToastService);
    const errorToastSpy = vi.spyOn(toast, 'error');
    const successToastSpy = vi.spyOn(toast, 'success');

    fixture = TestBed.createComponent(MissionDetail);
    fixture.detectChanges();

    return { getSpy, uploadMediaSpy, reviewStatusesSpy, errorToastSpy, successToastSpy };
  }

  it('FR-001 warns clearly before Complete that original photos/videos cannot be uploaded afterward', () => {
    expect(MISSION_CONFIRMATIONS.complete.message).toContain('không thể tải thêm ảnh/video');
  });

  it('FR-002 & FR-004 hide upload tab/dropzone in Completed while keeping saved media readable', () => {
    const { uploadMediaSpy, reviewStatusesSpy } = setupComponent(
      () => of(makeMission('Completed')),
      () => throwError(() => new HttpErrorResponse({ status: 409 })),
    );

    const host = fixture!.nativeElement as HTMLElement;
    const tabTexts = Array.from(host.querySelectorAll('.mission-tabs button')).map((btn) =>
      (btn.textContent ?? '').trim(),
    );

    expect(tabTexts).not.toContain('Tải dữ liệu');
    expect(tabTexts).not.toContain('Xử lý dữ liệu');
    expect(host.querySelector('section.mission-tab-upload')).toBeNull();
    expect(host.querySelector('input[type="file"]')).toBeNull();
    expect(uploadMediaSpy).not.toHaveBeenCalled();
    expect(reviewStatusesSpy).toHaveBeenCalledWith('mission-218');
  });

  it('FR-003 maps MISSION_ORIGINAL_MEDIA_CLOSED in shared business error dictionary', () => {
    const text = BUSINESS_ERROR_MESSAGES['MISSION_ORIGINAL_MEDIA_CLOSED'];
    expect(text).toBeTruthy();
    expect(text).toContain('hoàn thành');
  });

  it('FR-003 on 409 MISSION_ORIGINAL_MEDIA_CLOSED surfaces error, reloads Mission to Completed, hides upload tab, and emits no success toast', () => {
    let callCount = 0;
    const { getSpy, uploadMediaSpy, errorToastSpy, successToastSpy } = setupComponent(
      () => {
        callCount += 1;
        return of(makeMission(callCount === 1 ? 'InProgress' : 'Completed'));
      },
      () =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: {
                success: false,
                errorCode: 'MISSION_ORIGINAL_MEDIA_CLOSED',
                message: 'Original media upload is closed after mission completion.',
              },
            }),
        ),
    );

    const host = fixture!.nativeElement as HTMLElement;
    const fileInput = host.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(fileInput).toBeTruthy();

    const file = new File(['mock-bytes'], 'tower-after-complete.jpg', { type: 'image/jpeg' });
    Object.defineProperty(fileInput!, 'files', { value: [file], configurable: true });
    fileInput!.dispatchEvent(new Event('change'));
    fixture!.detectChanges();

    const submitBtn = Array.from(host.querySelectorAll('button')).find((btn) =>
      (btn.textContent ?? '').includes('Bắt đầu gửi phân tích'),
    );
    expect(submitBtn).toBeTruthy();
    submitBtn!.click();
    fixture!.detectChanges();

    expect(uploadMediaSpy).toHaveBeenCalledOnce();
    expect(successToastSpy).not.toHaveBeenCalled();
    expect(errorToastSpy).toHaveBeenCalledWith(expect.stringContaining('hoàn thành'));
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(host.querySelector('section.mission-tab-upload')).toBeNull();
  });
});
